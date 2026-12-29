#!/usr/bin/env node
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

export const DEFAULT_BASE_BRANCH = "main";
export const DEVELOP_BRANCH = "develop";
export const DEFAULT_REMOTE = "origin";
export const PAGES_WORKFLOW_FILE = "deploy.yml";
export const PAGES_WORKFLOW_NAME = "Deploy VitePress site to GitHub Pages";

/**
 * 公開の候補を進める前に、統合ブランチの先頭の commit で成功していなければならない workflow の名前。
 * main の検査は取り込んだ後にしか分からず、Onboarding は main では動かないため、ここで確かめる。
 */
export const DEVELOP_REQUIRED_WORKFLOWS = ["ci", "Onboarding"];

/**
 * CLI が画面で案内する文書サイトのページ（`src/shared/docs-site.ts` の `docsSiteUrl` の引数と、
 * `SPECDOJO_CONFIG_REFERENCE_URL`）。npm の承認の前に、新しい版の案内の先が開けることを確かめる。
 * `src` と食い違うと `tests/tools/release-publish.test.ts` が落ちる。
 */
export const DOCS_SITE_BASE_URL = "https://docs.specdojo.org";
export const DOCS_SITE_LOCALES = ["ja", "en"];
export const DOCS_SITE_GUIDED_DOCUMENTS = [
  "guides/environment-setup-guide",
  "guides/kata-guide",
  "guides/quick-start-guide",
  "guides/register-operation-guide",
  "guides/remote-host-development-guide",
  "references/command-reference-setup",
];
/** どの設定でも英語版だけを案内する文書。 */
export const DOCS_SITE_ENGLISH_ONLY_DOCUMENTS = ["references/specdojo-config-reference"];

/** 案内の URL を確かめる回数（待つ間隔は pollIntervalMs）。Pages の配信の切り替わりを待つ。 */
export const DOCS_URL_CHECK_ATTEMPTS = 30;
const DOCS_URL_TIMEOUT_MS = 15000;

/** `npm stage` は 11.15.0 からあるため、手元の npm の版によらず npx で起動する。 */
export const NPM_CLI_ARGS = ["-y", "npm@^11.15.0"];

/** GitHub は 1 回の push のタグが 3 つを超えると push のイベントを作らず、公開の workflow が起動しない。 */
export const MAX_TAGS_PER_PUSH = 3;

/**
 * npm の自動の確認が終わる前の承認（E409）をやり直す間隔と回数。
 * npm は 2FA を通した後に E409 を返すため、短い間隔で繰り返すと利用者の操作が増える。確認は数分で終わり、
 * npm は 2FA を 5 分間省ける場合があるため、5 分より短い 3 分おきに 5 回までとする。
 */
export const APPROVAL_RETRY_INTERVAL_MS = 180000;
export const MAX_APPROVAL_RETRIES = 5;

/**
 * 公開の対象。承認は approvalGroup の小さい組から進め、組の全 package が npm の latest に
 * 反映されてから次の組へ進む。specdojo の `update` は `npx @specdojo/update@latest` を呼ぶため、
 * @specdojo/update を先に公開する。
 */
export const RELEASE_PACKAGES = [
  {
    name: "@specdojo/update",
    packageJsonPath: "packages/update/package.json",
    tagPrefix: "update-v",
    workflowFile: "publish-update.yml",
    workflowName: "Publish @specdojo/update to npm",
    required: false,
    approvalGroup: 1,
  },
  {
    name: "specdojo",
    packageJsonPath: "package.json",
    tagPrefix: "v",
    workflowFile: "publish-specdojo.yml",
    workflowName: "Publish specdojo to npm",
    required: true,
    approvalGroup: 2,
  },
  {
    name: "@specdojo/docs-site",
    packageJsonPath: "packages/docs-site/package.json",
    tagPrefix: "docs-site-v",
    workflowFile: "publish-docs-site.yml",
    workflowName: "Publish @specdojo/docs-site to npm",
    required: false,
    approvalGroup: 2,
  },
  {
    name: "@specdojo/docs-lint",
    packageJsonPath: "packages/docs-lint/package.json",
    tagPrefix: "docs-lint-v",
    workflowFile: "publish-docs-lint.yml",
    workflowName: "Publish @specdojo/docs-lint to npm",
    required: false,
    approvalGroup: 2,
  },
];

const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const ANSI_ESCAPE_PATTERN = /\u001b\[[0-9;]*[A-Za-z]/g;

/** --phase に指定できる値。省略時は続けて最後まで進む。 */
export const RELEASE_PHASES = ["merge", "publish"];

/** 実行する段の説明。phases は、その段を含む --phase の値。 */
const RELEASE_STEPS = [
  {
    phases: ["merge", "publish"],
    lines: [
      "  1. package.json の版・PR の元のブランチ（develop、project/<id>/develop、release/<版>、hotfix/<版>）・clean 状態の確認",
    ],
  },
  {
    phases: ["merge"],
    lines: [
      "     PR がまだ取り込まれていないときは、統合ブランチの先頭の commit の ci と Onboarding の成功も確かめる",
      "     失敗・取り消し・未完了があるとき、見つからないときは、PR へ進まずに止まる",
    ],
  },
  {
    phases: ["merge"],
    lines: ["  2. main への PR 作成（既存の open / merged PR があれば再利用）"],
  },
  {
    phases: ["merge"],
    lines: [
      "  3. gh pr view --json statusCheckRollup で CI 完了を待機（CodeQL 等の止めない扱いの確認は除外）",
    ],
  },
  {
    phases: ["merge"],
    lines: [
      "  4. merge commit での PR マージ（gh pr merge --merge --match-head-commit <確かめた commit>）",
      "     ci・Onboarding と PR の CI を確かめた commit が食い違うとき、その後に PR の先頭が進んだときは、マージせずに止まる",
    ],
  },
  {
    phases: ["merge", "publish"],
    lines: [
      "  5. main の merge commit の検査の完了を待機（止めない扱いの確認は PR と同じ）",
      "     失敗・取り消しがあるとき、検査が 1 件も見つからないときは、タグを打たずに止まる",
    ],
  },
  {
    phases: ["publish"],
    lines: ["  6. main の merge commit への軽量タグ作成と push（版を上げた package のみ）"],
  },
  {
    phases: ["publish"],
    lines: ["  7. 公開 workflow の完了待機とログからの stage-id 抽出・表示"],
  },
  {
    phases: ["publish"],
    lines: [
      "  8. 文書サイト（GitHub Pages）の公開の成功と、CLI が案内する日英の URL が開けることの確認",
      "     公開が失敗・取り消しのとき、待っても終わらないとき、URL が開けないときは、npm の承認へ進まずに止まる",
    ],
  },
  {
    phases: ["publish"],
    lines: [
      "  9. npm の承認の起動と、latest が新しい版になるまでの待機、npm provenance の検証",
      "     @specdojo/update が対象なら先に承認し、latest に反映されてからほかの package を承認する。",
      "     npm の自動の確認が終わっていない package は後回しにし、3 分おきに 5 回まで承認をやり直す。",
      "     端末でない、stage-id が取れない、ほかの理由で承認に失敗した場合は、承認コマンドを表示して反映を待つ",
    ],
  },
];

export function formatUsage(phase = null) {
  return [
    "使い方: node tools/release/publish.mjs --version <版> [--phase <merge|publish>] [--body <PR本文ファイル>] [--develop-branch <ブランチ>] [--yes] [--dry-run] [--help]",
    "",
    "specdojo のリリースの PR 作成から公開後の確認までを順に進めます。",
    "npm の公開承認（npm stage approve）も同じ端末で起動します。利用者は npm の login と 2FA の操作だけを行います。",
    "途中で止まった場合は、同じコマンドをそのまま再実行すると済んだ段を飛ばして再開できます。",
    "",
    "オプション:",
    "  --version <版>    公開する specdojo の版（例: 0.14.0。先頭の v は省略可）",
    "  --phase <段>      merge: PR の作成から main への取り込みと main の検査の確認まで（タグは打たない）",
    "                    publish: 取り込み済みの版のタグの push から公開後の確認まで（--body は不要）",
    "                    省略時は続けて最後まで進む",
    "  --body <ファイル> PR の本文を読み込む Markdown ファイル（PR 新規作成時に必須）",
    "  --develop-branch <ブランチ>",
    "                    PR の head にする統合ブランチ。省略時は現在のブランチが develop か",
    "                    project/<id>/develop（<id> は .specdojo/specdojo.config.json の projects）か",
    "                    release/<版>（<版> は --version と同じ。公開の準備用）か",
    "                    hotfix/<版>（<版> は --version と同じ。パッチのリリース用）なら受け付ける",
    "  --yes, -y         各段の実行前確認を省略する（npm の 2FA は省略しない）",
    "  --dry-run         GitHub・npm 等の状態を読み取り、実行予定を表示する（変更しない）",
    "  --help, -h        このヘルプを表示する",
    "",
    phase ? `実行する段（--phase ${phase}）:` : "実行する段:",
    ...RELEASE_STEPS.filter((step) => !phase || step.phases.includes(phase)).flatMap(
      (step) => step.lines,
    ),
  ].join("\n");
}

function parsePhase(raw) {
  const value = String(raw ?? "").trim();
  if (!RELEASE_PHASES.includes(value)) {
    throw new Error(
      `--phase の値が不正です: "${value}"（使える値: ${RELEASE_PHASES.join("、")}）。省略すると最後まで進みます。`,
    );
  }
  return value;
}

export function normalizeVersion(raw) {
  const trimmed = String(raw ?? "").trim();
  const normalized = trimmed.startsWith("v") ? trimmed.slice(1) : trimmed;
  if (!SEMVER_PATTERN.test(normalized)) {
    throw new Error(`--version の形式が不正です: "${trimmed}"（例: 0.14.0）`);
  }
  return normalized;
}

export function parseArgs(argv) {
  const options = {
    version: null,
    phase: null,
    body: null,
    developBranch: null,
    yes: false,
    dryRun: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--yes" || arg === "-y") {
      options.yes = true;
    } else if (arg === "--dry-run") {
      options.dryRun = true;
    } else if (arg === "--version") {
      const value = argv[i + 1];
      if (!value || value.startsWith("-")) {
        throw new Error("--version には版を指定してください。");
      }
      options.version = normalizeVersion(value);
      i += 1;
    } else if (arg.startsWith("--version=")) {
      options.version = normalizeVersion(arg.slice("--version=".length));
    } else if (arg === "--phase") {
      options.phase = parsePhase(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith("--phase=")) {
      options.phase = parsePhase(arg.slice("--phase=".length));
    } else if (arg === "--body") {
      const value = argv[i + 1];
      if (!value || value.startsWith("-")) {
        throw new Error("--body にはファイルパスを指定してください。");
      }
      options.body = value;
      i += 1;
    } else if (arg.startsWith("--body=")) {
      const value = arg.slice("--body=".length).trim();
      if (!value) {
        throw new Error("--body にはファイルパスを指定してください。");
      }
      options.body = value;
    } else if (arg === "--develop-branch") {
      const value = argv[i + 1];
      if (!value || value.startsWith("-")) {
        throw new Error("--develop-branch にはブランチ名を指定してください。");
      }
      options.developBranch = value;
      i += 1;
    } else if (arg.startsWith("--develop-branch=")) {
      const value = arg.slice("--develop-branch=".length).trim();
      if (!value) {
        throw new Error("--develop-branch にはブランチ名を指定してください。");
      }
      options.developBranch = value;
    } else {
      throw new Error(`不明な引数です: ${arg}`);
    }
  }

  if (!options.help && !options.version) {
    throw new Error("--version <版> を指定してください（--help で使い方を確認できます）。");
  }

  return options;
}

/**
 * リリースの PR の head にする統合ブランチを決める。
 * 指定があれば現在のブランチと一致することだけを確かめる。指定がなければ、分けた後の
 * リポジトリの `develop` と、project ごとに統合ブランチを持つリポジトリの
 * `project/<id>/develop`（`<id>` は設定の projects にある ID）を受け付ける。
 * パッチは `main` から切った `hotfix/<版>` から出す。版の取り違えを防ぐため、リリースする版と
 * 一致する名前だけを受け付ける（PJR-VKB5）。公開の準備のために `develop` から切った
 * `release/<版>` も、同じ理由で版が一致する名前だけを受け付ける（PJR-VKDS）。
 */
export function resolveDevelopBranch({
  currentBranch,
  requested = null,
  projectIds = [],
  version = null,
}) {
  if (requested) {
    if (currentBranch !== requested) {
      throw new Error(
        `現在のブランチは ${currentBranch} です。${requested} に切り替えてから実行してください。`,
      );
    }
    return requested;
  }
  const accepted = [
    DEVELOP_BRANCH,
    ...[...projectIds].sort().map((id) => `project/${id}/${DEVELOP_BRANCH}`),
    ...(version ? [`release/${version}`, `hotfix/${version}`] : []),
  ];
  if (accepted.includes(currentBranch)) {
    return currentBranch;
  }
  throw new Error(
    `現在のブランチ ${currentBranch} は統合ブランチではありません。${accepted.join("、")} のいずれかに切り替えるか、--develop-branch で指定してください。`,
  );
}

export function formatCommand(command, args = []) {
  const quote = (token) => {
    if (/^[A-Za-z0-9_./:@=+-]+$/.test(token)) {
      return token;
    }
    return JSON.stringify(token);
  };
  return [command, ...args].map(quote).join(" ");
}

export function parseRemoteTags(lsRemoteOutput) {
  const direct = new Map();
  const peeled = new Map();

  for (const rawLine of String(lsRemoteOutput ?? "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = /^([0-9a-f]{7,40})\s+refs\/tags\/(.+)$/.exec(line);
    if (!match) continue;
    const [, sha, refName] = match;
    if (refName.endsWith("^{}")) {
      peeled.set(refName.slice(0, -3), sha);
    } else {
      direct.set(refName, sha);
    }
  }

  const result = new Map(direct);
  for (const [tag, sha] of peeled.entries()) {
    result.set(tag, sha);
  }
  return result;
}

export function resolveReleasePackages({
  packageVersions,
  remoteTags,
  mergeCommit = null,
  targetVersion,
}) {
  const rootVersion = packageVersions["specdojo"];
  if (!rootVersion) {
    throw new Error("package.json から specdojo の版を読み取れませんでした。");
  }
  if (rootVersion !== targetVersion) {
    throw new Error(
      `package.json の版（${rootVersion}）が --version（${targetVersion}）と一致しません。`,
    );
  }

  return RELEASE_PACKAGES.map((pkg) => {
    const version = packageVersions[pkg.name];
    if (!version) {
      throw new Error(`${pkg.packageJsonPath} から ${pkg.name} の版を読み取れませんでした。`);
    }
    const tag = `${pkg.tagPrefix}${version}`;
    const existingSha = remoteTags.get(tag) ?? null;

    if (!existingSha) {
      return {
        ...pkg,
        version,
        tag,
        include: true,
        tagState: "missing",
        existingSha: null,
        reason: "未作成のタグのため今回の公開対象",
      };
    }

    if (mergeCommit && existingSha === mergeCommit) {
      return {
        ...pkg,
        version,
        tag,
        include: true,
        tagState: "at-merge-commit",
        existingSha,
        reason: "今回の merge commit に付与済み（再開対象）",
      };
    }

    if (pkg.required) {
      throw new Error(
        `タグ ${tag} は既に別の commit（${existingSha}）に存在します。版またはタグを確認してください。`,
      );
    }

    return {
      ...pkg,
      version,
      tag,
      include: false,
      tagState: "at-other-commit",
      existingSha,
      reason: "既存リリースのタグが既にあるため対象外",
    };
  });
}

export function isNonBlockingCheck(check) {
  const name = String(check?.name ?? "");
  const workflow = String(check?.workflow ?? "");
  const combined = `${workflow} ${name}`;

  if (/\bcodeql\b/i.test(combined)) {
    return true;
  }
  if (/^analyze\s*\(/i.test(name.trim())) {
    return true;
  }
  if (/warn on ready document evidence changes/i.test(workflow)) {
    return true;
  }
  if (/trace[- ]touched/i.test(combined) || /warn when a change touches/i.test(name)) {
    return true;
  }
  if (/\(report only\)/i.test(name)) {
    return true;
  }
  return false;
}

/**
 * `gh pr view --json statusCheckRollup` の要素を、判定に使う形（name・workflow・state・bucket・link）にする。
 * `gh pr checks --json` は gh 2.48 より前に無いため、Debian の gh 2.46 でも使える statusCheckRollup から読む。
 */
export function checksFromStatusRollup(rollup) {
  const checks = [];
  for (const item of rollup ?? []) {
    if (!item || typeof item !== "object") continue;
    if (item.__typename === "StatusContext" || ("context" in item && !("conclusion" in item))) {
      const state = String(item.state ?? "").toUpperCase();
      let bucket = "pending";
      if (state === "SUCCESS") bucket = "pass";
      else if (state === "FAILURE" || state === "ERROR") bucket = "fail";
      checks.push({
        name: String(item.context ?? ""),
        workflow: "",
        state,
        bucket,
        link: String(item.targetUrl ?? ""),
      });
      continue;
    }
    const status = String(item.status ?? "").toUpperCase();
    const conclusion = String(item.conclusion ?? "").toUpperCase();
    let bucket = "pending";
    let state = status || "PENDING";
    if (status === "COMPLETED") {
      state = conclusion;
      if (conclusion === "SUCCESS" || conclusion === "NEUTRAL") bucket = "pass";
      else if (conclusion === "SKIPPED") bucket = "skipping";
      else if (conclusion === "CANCELLED") bucket = "cancel";
      else bucket = "fail";
    }
    checks.push({
      name: String(item.name ?? ""),
      workflow: String(item.workflowName ?? ""),
      state,
      bucket,
      link: String(item.detailsUrl ?? ""),
    });
  }
  return checks;
}

/**
 * workflow の実行と、その job（`gh run view --json jobs`）を、判定に使う形にする。
 * job がまだ無い・登録されていない段や、job の結果に出ない失敗（起動の失敗など）は、実行そのものを 1 件として
 * 数える。job だけを見ると、後の job が登録される前に通ったとみなすためである。
 */
export function checksFromWorkflowRuns(runs) {
  const isCompleted = (item) => String(item?.status ?? "").toLowerCase() === "completed";
  return (runs ?? []).flatMap((run) => {
    const workflowName = String(run?.workflowName ?? "");
    const toChecks = (items) =>
      checksFromStatusRollup(
        items.map((item) => ({
          __typename: "CheckRun",
          name: item.name,
          workflowName,
          status: item.status,
          conclusion: item.conclusion,
          detailsUrl: item.url,
        })),
      );
    const jobChecks = toChecks(run?.jobs ?? []);
    const [runCheck] = toChecks([{ ...run, name: workflowName }]);
    const explained = isCompleted(run)
      ? jobChecks.length > 0 &&
        (classifyCheckOutcome(runCheck) !== "failed" ||
          jobChecks.some((check) => classifyCheckOutcome(check) === "failed"))
      : jobChecks.some((check) => classifyCheckOutcome(check) === "pending");
    return explained ? jobChecks : [...jobChecks, runCheck];
  });
}

function classifyCheckOutcome(check) {
  const bucket = String(check?.bucket ?? "").toLowerCase();
  if (bucket === "pass" || bucket === "skipping") return "passed";
  if (bucket === "fail" || bucket === "cancel") return "failed";
  if (bucket === "pending") return "pending";

  const state = String(check?.state ?? "").toUpperCase();
  if (state === "SUCCESS" || state === "NEUTRAL" || state === "SKIPPED") return "passed";
  if (
    state === "FAILURE" ||
    state === "ERROR" ||
    state === "CANCELLED" ||
    state === "TIMED_OUT" ||
    state === "ACTION_REQUIRED" ||
    state === "STARTUP_FAILURE"
  ) {
    return "failed";
  }
  return "pending";
}

export function evaluatePrChecks(checks) {
  const blockingPending = [];
  const blockingFailed = [];
  const blockingPassed = [];
  const nonBlocking = [];

  for (const check of checks ?? []) {
    const outcome = classifyCheckOutcome(check);
    const entry = { ...check, outcome };
    if (isNonBlockingCheck(check)) {
      nonBlocking.push(entry);
      continue;
    }
    if (outcome === "pending") {
      blockingPending.push(entry);
    } else if (outcome === "failed") {
      blockingFailed.push(entry);
    } else {
      blockingPassed.push(entry);
    }
  }

  let status = "passed";
  if (blockingPending.length > 0) {
    status = "pending";
  } else if (blockingFailed.length > 0) {
    status = "failed";
  }

  return {
    status,
    blockingPending,
    blockingFailed,
    blockingPassed,
    nonBlocking,
  };
}

export function extractStageId(logText) {
  const plain = String(logText ?? "").replace(ANSI_ESCAPE_PATTERN, "");
  for (const line of plain.split(/\r?\n/)) {
    const match = /staged with id[:\s]+["'`]?([A-Za-z0-9._-]+)["'`]?/i.exec(line);
    if (match?.[1]) {
      return match[1];
    }
  }
  return null;
}

/** 承認の失敗が、npm の自動の確認が終わっていないこと（E409）によるものかを判定する。 */
export function isAutomatedReviewPending(stderr) {
  const plain = String(stderr ?? "")
    .replace(ANSI_ESCAPE_PATTERN, "")
    .replace(/^npm (?:error|ERR!)/gm, " ")
    .replace(/\s+/g, " ");
  return /\bE409\b/.test(plain) && /automated review has(?:n['’]t| not) finished/i.test(plain);
}

export function selectWorkflowRun(runs, { tag, mergeCommit = null }) {
  const list = Array.isArray(runs) ? runs : [];
  const sortDesc = (a, b) => {
    const timeA = Date.parse(a?.createdAt ?? "") || 0;
    const timeB = Date.parse(b?.createdAt ?? "") || 0;
    if (timeB !== timeA) return timeB - timeA;
    return Number(b?.databaseId ?? 0) - Number(a?.databaseId ?? 0);
  };

  const byTag = list.filter((run) => run?.headBranch === tag).sort(sortDesc);
  if (byTag.length > 0) {
    return byTag[0];
  }

  if (mergeCommit) {
    const bySha = list.filter((run) => run?.headSha === mergeCommit).sort(sortDesc);
    if (bySha.length > 0) {
      return bySha[0];
    }
  }

  return null;
}

/**
 * 統合ブランチの先頭の commit で、必須の workflow がすべて成功しているかを判定する。
 * workflow ごとに、その commit・ブランチの最も新しい実行だけを見る（流し直した結果を正とする）。
 * 成功は conclusion が success のときだけで、取り消し・スキップ・未完了・実行なしはどれも problems に入れる。
 */
export function evaluateDevelopGate(runs, { branch, sha, workflows = DEVELOP_REQUIRED_WORKFLOWS }) {
  const list = (Array.isArray(runs) ? runs : []).filter(
    (run) => run?.headBranch === branch && run?.headSha === sha,
  );
  const problems = [];
  for (const workflow of workflows) {
    const [latest] = list
      .filter((run) => run?.workflowName === workflow)
      .sort((a, b) => {
        const timeDiff =
          (Date.parse(b?.createdAt ?? "") || 0) - (Date.parse(a?.createdAt ?? "") || 0);
        return timeDiff || Number(b?.databaseId ?? 0) - Number(a?.databaseId ?? 0);
      });
    if (!latest) {
      problems.push({ workflow, state: "missing", detail: "実行が見つかりません", url: "" });
      continue;
    }
    const status = String(latest.status ?? "").toLowerCase();
    const conclusion = String(latest.conclusion ?? "").toLowerCase();
    const url = String(latest.url ?? "");
    if (status !== "completed") {
      problems.push({ workflow, state: "pending", detail: `未完了（status=${status}）`, url });
    } else if (conclusion !== "success") {
      problems.push({
        workflow,
        state: "failed",
        detail: `成功していません（conclusion=${conclusion || "なし"}）`,
        url,
      });
    }
  }
  return { passed: problems.length === 0, problems };
}

/** npm の承認の前に開けることを確かめる、文書サイトの URL の一覧。 */
export function docsSiteCheckUrls() {
  const urlOf = (locale, document) => `${DOCS_SITE_BASE_URL}/${locale}/specdojo/${document}.html`;
  return [
    ...DOCS_SITE_LOCALES.flatMap((locale) =>
      DOCS_SITE_GUIDED_DOCUMENTS.map((document) => urlOf(locale, document)),
    ),
    ...DOCS_SITE_ENGLISH_ONLY_DOCUMENTS.map((document) => urlOf("en", document)),
  ];
}

/** URL が開けるか（転送を辿って 200 が返るか）を確かめる。開けない理由は status か error に入れる。 */
export async function defaultCheckUrl(url) {
  try {
    const response = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(DOCS_URL_TIMEOUT_MS),
    });
    await response.body?.cancel();
    return { ok: response.status === 200, status: response.status, error: "" };
  } catch (error) {
    return { ok: false, status: null, error: String(error?.message ?? error) };
  }
}

export function defaultExecCommand(command, args, { cwd, allowFailure = false } = {}) {
  try {
    const stdout = execFileSync(command, args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { status: 0, stdout: String(stdout ?? ""), stderr: "" };
  } catch (error) {
    const status = typeof error?.status === "number" ? error.status : 1;
    const stdout = error?.stdout ? String(error.stdout) : "";
    const stderr = error?.stderr ? String(error.stderr) : String(error?.message ?? error);
    if (allowFailure) {
      return { status, stdout, stderr };
    }
    const detail = stderr.trim() || stdout.trim() || `exit code ${status}`;
    throw new Error(`コマンド失敗: ${formatCommand(command, args)}\n${detail}`);
  }
}

/**
 * 端末の入出力をつないでコマンドを起動する。login と 2FA の入力は子プロセスが直接受け取り、
 * このスクリプトは読まず、残さない。
 * captureStderr を指定すると、標準エラーを端末へ流しながら、失敗の理由の判定のために返す。
 * npm は 2FA の入力に標準入力と標準出力を使うため、標準エラーを分けても操作は変わらない。
 */
export function defaultRunInteractive(command, args, { cwd, captureStderr = false } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd,
      stdio: ["inherit", "inherit", captureStderr ? "pipe" : "inherit"],
    });
    let stderr = "";
    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (chunk) => {
      stderr += chunk;
      process.stderr.write(chunk);
    });
    child.on("error", () => resolve({ status: 1, stderr }));
    child.on("close", (code) => resolve({ status: code ?? 1, stderr }));
  });
}

export async function defaultConfirm(message) {
  // 端末でない標準入力（エディタの埋め込みのシェルなど）では答えを受け取れず、黙って中断になる。
  if (!process.stdin.isTTY) {
    throw new Error(
      `確認の入力を受け取れません（標準入力が端末ではありません）: ${message}\n` +
        "端末で流すか、--yes を付けて確認を飛ばしてください。",
    );
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(`${message} [y/N]: `);
    const normalized = answer.trim().toLowerCase();
    return normalized === "y" || normalized === "yes";
  } finally {
    rl.close();
  }
}

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseJsonOrThrow(raw, context) {
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`${context} の JSON 解析に失敗しました: ${error?.message ?? error}`);
  }
}

function readPackageVersions(cwd, readFile) {
  const versions = {};
  for (const pkg of RELEASE_PACKAGES) {
    const fullPath = path.resolve(cwd, pkg.packageJsonPath);
    const parsed = parseJsonOrThrow(readFile(fullPath), pkg.packageJsonPath);
    versions[pkg.name] = parsed.version;
  }
  return versions;
}

export function classifyWorktreeChanges(output, config) {
  if (!config?.projects || typeof config.projects !== "object") {
    throw new Error("設定の projects が不正です。");
  }
  const roots = Object.values(config.projects).flatMap((project) => {
    if (typeof project?.base_path !== "string" || !project.base_path) {
      throw new Error("設定の project に base_path がありません。");
    }
    const execution = project.execution_path ?? "execution";
    if (typeof execution !== "string" || !execution) throw new Error("execution_path が不正です。");
    return ["watch", "reports"].map(
      (dir) => path.posix.normalize(`${project.base_path}/${execution}/${dir}`) + "/",
    );
  });
  const records = output.split("\0");
  const ignored = [];
  const blocking = [];
  for (let i = 0; i < records.length; i += 1) {
    const record = records[i];
    if (!record) continue;
    if (record.length < 4 || record[2] !== " ") throw new Error("git status の出力が不正です。");
    const paths = [record.slice(3)];
    if (/[RC]/.test(record.slice(0, 2))) {
      const original = records[++i];
      if (!original) throw new Error("git status の rename 出力が不正です。");
      paths.push(original);
    }
    const isIgnored = paths.every((file) => roots.some((root) => file.startsWith(root)));
    (isIgnored ? ignored : blocking).push(...paths);
  }
  return { ignored, blocking };
}

function queryNpmLatest(pkgName, execCommand, cwd) {
  const result = execCommand("npm", ["view", pkgName, "dist-tags.latest"], {
    cwd,
    allowFailure: true,
  });
  if (result.status !== 0) {
    return null;
  }
  const latest = result.stdout.trim();
  return latest || null;
}

function formatNpmCli(args) {
  return ["npx", ...NPM_CLI_ARGS, ...args].join(" ");
}

function formatPackageList(packages) {
  return packages.map((pkg) => `${pkg.name}@${pkg.version}`).join(", ");
}

/** 対象の package を、承認する順の組に分ける。 */
export function groupByApprovalOrder(packages) {
  const groups = new Map();
  for (const pkg of packages) {
    groups.set(pkg.approvalGroup, [...(groups.get(pkg.approvalGroup) ?? []), pkg]);
  }
  return [...groups.entries()].sort(([a], [b]) => a - b).map(([, members]) => members);
}

/** GitHub が push のイベントを作る数までにタグを分ける。 */
export function chunkTags(tags) {
  const chunks = [];
  for (let i = 0; i < tags.length; i += MAX_TAGS_PER_PUSH) {
    chunks.push(tags.slice(i, i + MAX_TAGS_PER_PUSH));
  }
  return chunks;
}

function findMatchingPrs(prs, targetTitle) {
  const openPr = prs.find((pr) => String(pr?.state ?? "").toUpperCase() === "OPEN") ?? null;
  const mergedPr =
    prs.find(
      (pr) =>
        String(pr?.state ?? "").toUpperCase() === "MERGED" &&
        String(pr?.title ?? "").trim() === targetTitle,
    ) ?? null;
  return { openPr, mergedPr };
}

export async function runPublish(options, deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  const execCommand = deps.execCommand ?? defaultExecCommand;
  const readFile = deps.readFile ?? ((filePath) => readFileSync(filePath, "utf8"));
  const fileExists = deps.fileExists ?? existsSync;
  const confirm = deps.confirm ?? defaultConfirm;
  const runInteractive = deps.runInteractive ?? defaultRunInteractive;
  const isInteractive =
    deps.isInteractive ?? (() => Boolean(process.stdin.isTTY && process.stdout.isTTY));
  const sleep = deps.sleep ?? defaultSleep;
  const checkUrl = deps.checkUrl ?? defaultCheckUrl;
  const urlCheckAttempts = deps.urlCheckAttempts ?? DOCS_URL_CHECK_ATTEMPTS;
  const log = deps.log ?? ((msg) => console.log(msg));
  const warn = deps.warn ?? ((msg) => console.warn(msg));
  const pollIntervalMs = deps.pollIntervalMs ?? 10000;
  const maxPollAttempts = deps.maxPollAttempts ?? 180;
  const checksGraceAttempts = deps.checksGraceAttempts ?? 6;
  const approvalRetryPolls =
    deps.approvalRetryPolls ??
    Math.ceil(APPROVAL_RETRY_INTERVAL_MS / Math.max(pollIntervalMs, 1000));
  const maxApprovalRetries = deps.maxApprovalRetries ?? MAX_APPROVAL_RETRIES;
  const baseBranch = deps.baseBranch ?? DEFAULT_BASE_BRANCH;
  const remote = deps.remote ?? DEFAULT_REMOTE;

  const { version, body, yes, dryRun } = options;
  const phase = options.phase ?? null;
  const prTitle = `release: v${version}`;

  /** 前半・後半のどちらかを流すコマンドを、今回の指定を引き継いで組み立てる。 */
  const formatPhaseCommand = (targetPhase) => {
    const args = ["tools/release/publish.mjs", "--version", version, "--phase", targetPhase];
    if (options.developBranch) args.push("--develop-branch", options.developBranch);
    const bodyArg =
      targetPhase === "publish" ? "" : ` --body ${body ? formatCommand(body) : "<PR本文ファイル>"}`;
    return `${formatCommand("node", args)}${bodyArg}`;
  };

  const warnNonBlockingChecks = (evaluation) => {
    for (const nb of evaluation.nonBlocking) {
      if (nb.outcome !== "passed") {
        warn(`  [non-blocking] ${nb.workflow || nb.name}: ${nb.name} (${nb.outcome})`);
      }
    }
  };
  const formatFailedChecks = (evaluation) =>
    evaluation.blockingFailed
      .map(
        (c) =>
          `  - ${c.workflow ? `${c.workflow} / ` : ""}${c.name} (${c.state ?? c.bucket})${c.link ? ` ${c.link}` : ""}`,
      )
      .join("\n");

  const askProceed = async (stepLabel) => {
    if (yes || dryRun) return;
    const ok = await confirm(stepLabel);
    if (!ok) {
      throw new Error(`利用者により中断されました: ${stepLabel}`);
    }
  };

  // --- 段 1: package.json の版・ブランチ・clean 状態の確認 ---
  const currentBranch = execCommand("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
    cwd,
  }).stdout.trim();
  const config = parseJsonOrThrow(
    readFile(path.resolve(cwd, ".specdojo/specdojo.config.json")),
    "設定",
  );
  const developBranch = resolveDevelopBranch({
    currentBranch,
    requested: options.developBranch ?? deps.developBranch ?? null,
    projectIds: Object.keys(config?.projects ?? {}),
    version,
  });
  log(`[1/9] 事前確認（version=${version}, branch=${developBranch}）`);
  const packageVersions = readPackageVersions(cwd, readFile);
  const statusOutput = execCommand(
    "git",
    ["status", "--porcelain", "-z", "--untracked-files=all"],
    { cwd },
  ).stdout;
  const changes = classifyWorktreeChanges(statusOutput, config);
  if (changes.ignored.length) {
    log(
      `clean 確認から ${changes.ignored.length} ファイルを除外しました: ${changes.ignored.join(", ")}`,
    );
  }
  if (changes.blocking.length) {
    throw new Error(
      `作業ツリーに未コミットの変更があります。clean な状態にしてから実行してください。\n${changes.blocking.join("\n")}`,
    );
  }

  const remoteTagsOutput = execCommand("git", ["ls-remote", "--tags", remote], { cwd }).stdout;
  const remoteTags = parseRemoteTags(remoteTagsOutput);

  const prListResult = execCommand(
    "gh",
    [
      "pr",
      "list",
      "--base",
      baseBranch,
      "--head",
      developBranch,
      "--state",
      "all",
      "--limit",
      "20",
      "--json",
      "number,url,state,title,mergeCommit,headRefOid",
    ],
    // --phase publish は取り込み済みかをこの結果で決めるため、読めないときは dry-run でも止める。
    { cwd, allowFailure: dryRun && phase !== "publish" },
  );
  const prs =
    prListResult.status === 0 && prListResult.stdout.trim()
      ? parseJsonOrThrow(prListResult.stdout, "gh pr list")
      : [];
  const { openPr, mergedPr } = findMatchingPrs(prs, prTitle);

  let prNumber = mergedPr?.number ?? openPr?.number ?? null;
  let prUrl = mergedPr?.url ?? openPr?.url ?? null;
  let isMerged = Boolean(mergedPr);
  let mergeCommit = mergedPr?.mergeCommit?.oid ?? null;

  if (phase === "publish") {
    if (!isMerged) {
      throw new Error(
        `"${prTitle}" の PR はまだ ${baseBranch} に取り込まれていません。先に次のコマンドを流してください。\n  ${formatPhaseCommand("merge")}`,
      );
    }
    log(`  PR #${prNumber}（${prUrl}）は取り込み済みです（mergeCommit: ${mergeCommit}）。`);
  }

  const resolvedPackages = resolveReleasePackages({
    packageVersions,
    remoteTags,
    mergeCommit,
    targetVersion: version,
  });
  const targetPackages = resolvedPackages.filter((pkg) => pkg.include);
  const skippedPackages = resolvedPackages.filter((pkg) => !pkg.include);

  for (const pkg of targetPackages) {
    log(`  公開対象: ${pkg.name}@${pkg.version}（タグ: ${pkg.tag} / ${pkg.reason}）`);
  }
  for (const pkg of skippedPackages) {
    log(`  対象外:   ${pkg.name}@${pkg.version}（タグ: ${pkg.tag} / ${pkg.reason}）`);
  }

  // 検査が落ちた統合ブランチに公開の候補を重ねないよう、PR へ進む前に先頭の commit の検査を確かめる。
  // 待たずに止める。検査の完了を待つ間に統合ブランチが進むと、確かめた commit と PR の中身がずれるためである。
  let gateSha = null;
  if (!isMerged) {
    const headArgs = ["ls-remote", remote, `refs/heads/${developBranch}`];
    const gateRunsArgs = (sha) => [
      "run",
      "list",
      "--branch",
      developBranch,
      "--commit",
      sha,
      "--event",
      "push",
      "--json",
      "databaseId,workflowName,status,conclusion,headBranch,headSha,url,createdAt",
      "--limit",
      "100",
    ];
    const required = DEVELOP_REQUIRED_WORKFLOWS.join("・");
    if (dryRun) {
      log(`  [dry-run] ${formatCommand("git", headArgs)}`);
      log(
        `  [dry-run] ${formatCommand("gh", gateRunsArgs("<先頭の commit>"))}（${required} の成功を確認。失敗・取り消し・未完了なら止まる）`,
      );
    } else {
      const headSha =
        /^([0-9a-f]{7,40})\s/.exec(execCommand("git", headArgs, { cwd }).stdout.trim())?.[1] ??
        null;
      if (!headSha) {
        throw new Error(
          `${remote} に ${developBranch} が見つかりません。push してから実行してください。`,
        );
      }
      const gate = evaluateDevelopGate(
        parseJsonOrThrow(
          execCommand("gh", gateRunsArgs(headSha), { cwd }).stdout || "[]",
          "gh run list",
        ),
        { branch: developBranch, sha: headSha },
      );
      if (!gate.passed) {
        throw new Error(
          `${developBranch} の先頭の commit（${headSha}）の検査が成功していないため、公開の候補を進めずに止めました:\n${gate.problems
            .map((p) => `  - ${p.workflow}: ${p.detail}${p.url ? ` ${p.url}` : ""}`)
            .join(
              "\n",
            )}\n未完了なら終わるのを待ち、失敗・取り消しなら直すか GitHub で流し直して成功させてから、同じコマンドで再開できます。`,
        );
      }
      gateSha = headSha;
      log(`  ${developBranch} の先頭の commit（${headSha}）の ${required} は成功しています。`);
    }
  }

  if (phase !== "publish") {
    // --- 段 2: PR の作成（既にあれば使う） ---
    log("[2/9] PR の作成");
    if (isMerged) {
      log(`  既存の PR #${prNumber}（${prUrl}）はマージ済みです（mergeCommit: ${mergeCommit}）。`);
    } else if (openPr) {
      log(`  既存の open PR #${prNumber}（${prUrl}）を再利用します。`);
    } else {
      if (!body && !dryRun) {
        throw new Error("新規に PR を作成するには --body <PR本文ファイル> が必要です。");
      }
      if (body && !fileExists(path.resolve(cwd, body))) {
        throw new Error(`PR 本文ファイルが見つかりません: ${body}`);
      }
      const createArgs = [
        "pr",
        "create",
        "--base",
        baseBranch,
        "--head",
        developBranch,
        "--title",
        prTitle,
        "--body-file",
        body ?? "<PR本文ファイル>",
      ];
      if (dryRun) {
        log(`  [dry-run] ${formatCommand("gh", createArgs)}`);
      } else {
        await askProceed(`PR "${prTitle}"（${developBranch} -> ${baseBranch}）を作成しますか？`);
        const createRes = execCommand("gh", createArgs, { cwd });
        const createdUrl = createRes.stdout.trim().split(/\r?\n/).pop()?.trim() ?? "";
        const viewArgs = [
          "pr",
          "view",
          createdUrl || developBranch,
          "--json",
          "number,url,state,title",
        ];
        const viewed = parseJsonOrThrow(execCommand("gh", viewArgs, { cwd }).stdout, "gh pr view");
        prNumber = viewed.number;
        prUrl = viewed.url;
        log(`  作成しました: PR #${prNumber}（${prUrl}）`);
      }
    }

    // --- 段 3: statusCheckRollup で CI を待機 ---
    log("[3/9] PR の CI 確認");
    /** PR の CI の通過を確かめた時点の、PR の先頭の commit。 */
    let checkedSha = null;
    if (isMerged) {
      log("  PR はマージ済みのため CI 確認をスキップします。");
    } else {
      const prRef = prNumber ? String(prNumber) : "<PR番号>";
      const checksArgs = ["pr", "view", prRef, "--json", "headRefOid,statusCheckRollup"];
      if (dryRun) {
        log(
          `  [dry-run] ${formatCommand("gh", checksArgs)}（CodeQL 等の止めない扱いの確認を除いて完了まで待機）`,
        );
      } else {
        await askProceed(`PR #${prNumber} の CI 完了を待ちますか？`);
        let checksDone = false;
        for (let attempt = 1; attempt <= maxPollAttempts; attempt += 1) {
          const res = execCommand("gh", checksArgs, { cwd, allowFailure: true });
          const raw = res.stdout.trim();
          if (!raw) {
            if (attempt <= checksGraceAttempts) {
              log(`  CI の登録を待機中... (${attempt}/${checksGraceAttempts})`);
              await sleep(pollIntervalMs);
              continue;
            }
            // 出力が無いと確かめた commit が分からないため、検査が無いとはみなさない。
            throw new Error(
              `PR の CI の結果（gh pr view --json headRefOid,statusCheckRollup）の取得に失敗しました: ${res.stderr.trim() || "出力がありません"}`,
            );
          }
          const viewed = parseJsonOrThrow(raw, "gh pr view --json headRefOid,statusCheckRollup");
          const checks = checksFromStatusRollup(viewed.statusCheckRollup);
          if (checks.length === 0 && attempt <= checksGraceAttempts) {
            log(`  CI の開始を待機中... (${attempt}/${checksGraceAttempts})`);
            await sleep(pollIntervalMs);
            continue;
          }
          const evaluation = evaluatePrChecks(checks);
          if (evaluation.status === "pending") {
            const names = evaluation.blockingPending.map((c) => c.name).join(", ");
            log(`  CI 実行中（待機: ${names}）... (${attempt}/${maxPollAttempts})`);
            await sleep(pollIntervalMs);
            continue;
          }
          warnNonBlockingChecks(evaluation);
          if (evaluation.status === "failed") {
            throw new Error(
              `PR #${prNumber} の必須チェックが失敗しました:\n${formatFailedChecks(evaluation)}`,
            );
          }
          log(`  必須チェックがすべて通過しました（${evaluation.blockingPassed.length} 件）。`);
          checkedSha = viewed.headRefOid ?? null;
          checksDone = true;
          break;
        }
        if (!checksDone) {
          throw new Error(
            `PR #${prNumber} の CI 待機がタイムアウトしました。同じコマンドで再開できます。`,
          );
        }
      }
    }

    // --- 段 4: merge commit での merge ---
    log("[4/9] PR のマージ（merge commit）");
    if (isMerged) {
      log(`  マージ済みのためスキップします（mergeCommit: ${mergeCommit}）。`);
    } else {
      const prRef = prNumber ? String(prNumber) : "<PR番号>";
      const mergeArgs = [
        "pr",
        "merge",
        prRef,
        "--merge",
        "--match-head-commit",
        gateSha ?? "<確かめた commit>",
      ];
      const retryHint = `${developBranch} を push 済みの状態にし、先頭の commit の ${DEVELOP_REQUIRED_WORKFLOWS.join("・")} の成功を待ってから、同じコマンドを流してください。`;
      if (dryRun) {
        log(`  [dry-run] ${formatCommand("gh", mergeArgs)}`);
      } else {
        if (checkedSha !== gateSha) {
          throw new Error(
            `PR #${prNumber} の CI を確かめた commit（${checkedSha ?? "不明"}）が、${DEVELOP_REQUIRED_WORKFLOWS.join("・")} の成功を確かめた commit（${gateSha}）と一致しないため、マージせずに止めました。\n${retryHint}`,
          );
        }
        await askProceed(`PR #${prNumber} を merge commit で ${baseBranch} にマージしますか？`);
        // 確かめた後に PR の先頭が進んだ場合は、--match-head-commit により GitHub がマージを拒む。
        const mergeRes = execCommand("gh", mergeArgs, { cwd, allowFailure: true });
        if (mergeRes.status !== 0) {
          throw new Error(
            `PR #${prNumber} をマージできませんでした（指定した commit: ${gateSha}）:\n${mergeRes.stderr.trim() || mergeRes.stdout.trim()}\n確かめた後に PR の先頭が進んだ場合は、${retryHint}`,
          );
        }
        const viewed = parseJsonOrThrow(
          execCommand("gh", ["pr", "view", String(prNumber), "--json", "state,mergeCommit"], {
            cwd,
          }).stdout,
          "gh pr view",
        );
        mergeCommit = viewed?.mergeCommit?.oid ?? null;
        if (!mergeCommit) {
          throw new Error(`PR #${prNumber} の mergeCommit SHA を取得できませんでした。`);
        }
        isMerged = true;
        log(`  マージしました（mergeCommit: ${mergeCommit}）。`);
      }
    }
  }

  // --- 段 5: 取り込んだ commit の main の検査を待つ ---
  log(`[5/9] ${baseBranch} の検査の確認`);
  const packagesNeedingTag = targetPackages.filter((pkg) => pkg.tagState !== "at-merge-commit");
  const mainRunsArgs = [
    "run",
    "list",
    "--commit",
    mergeCommit ?? "<merge-commit>",
    "--branch",
    baseBranch,
    "--event",
    "push",
    "--json",
    "databaseId,workflowName,status,conclusion,headBranch,headSha,url",
    "--limit",
    "100",
  ];

  /** 検査を読む。まだ 1 件も無いか、読み取りに失敗したときは checks を空にし、理由を error に入れる。 */
  const readMainChecks = () => {
    const listRes = execCommand("gh", mainRunsArgs, { cwd, allowFailure: true });
    if (listRes.status !== 0) return { checks: [], error: listRes.stderr.trim() };
    // タグの push や、同じ commit に進んだほかのブランチの workflow は main の検査に数えない。
    const runs = parseJsonOrThrow(listRes.stdout, "gh run list").filter(
      (run) => run?.headBranch === baseBranch && run?.headSha === mergeCommit,
    );
    const runsWithJobs = [];
    for (const run of runs) {
      const viewRes = execCommand("gh", ["run", "view", String(run.databaseId), "--json", "jobs"], {
        cwd,
        allowFailure: true,
      });
      if (viewRes.status !== 0) return { checks: [], error: viewRes.stderr.trim() };
      runsWithJobs.push({ ...run, jobs: parseJsonOrThrow(viewRes.stdout, "gh run view").jobs });
    }
    return { checks: checksFromWorkflowRuns(runsWithJobs), error: "" };
  };

  const waitForMainChecks = async () => {
    if (!mergeCommit) {
      throw new Error(`PR #${prNumber} の mergeCommit SHA を取得できませんでした。`);
    }
    let missingCount = 0;
    for (let attempt = 1; attempt <= maxPollAttempts; attempt += 1) {
      const { checks, error } = readMainChecks();
      const evaluation = evaluatePrChecks(checks);
      if (evaluation.status === "pending") {
        missingCount = 0;
        const names = evaluation.blockingPending.map((c) => c.name).join(", ");
        log(`  ${baseBranch} の検査を実行中（待機: ${names}）... (${attempt}/${maxPollAttempts})`);
        await sleep(pollIntervalMs);
        continue;
      }
      if (evaluation.status === "failed") {
        warnNonBlockingChecks(evaluation);
        throw new Error(
          `${baseBranch} の検査が失敗または取り消しになったため、タグを打たずに止めました（commit: ${mergeCommit}）:\n${formatFailedChecks(evaluation)}\n一時的な失敗なら GitHub で検査を流し直してから、同じコマンドで再開できます。`,
        );
      }
      // 止めない扱いの検査しか無いときも、通ったとはみなさない。
      if (evaluation.blockingPassed.length === 0) {
        missingCount += 1;
        if (missingCount > checksGraceAttempts) {
          throw new Error(
            error
              ? `${baseBranch} の検査の取得に失敗しました: ${error}\n同じコマンドで再開できます。`
              : `${baseBranch} の検査が見つからないため、タグを打たずに止めました（commit: ${mergeCommit}）。GitHub の Actions を確かめてください。同じコマンドで再開できます。`,
          );
        }
        log(`  ${baseBranch} の検査の登録を待機中... (${missingCount}/${checksGraceAttempts})`);
        await sleep(pollIntervalMs);
        continue;
      }
      warnNonBlockingChecks(evaluation);
      log(
        `  ${baseBranch} の検査がすべて通過しました（${evaluation.blockingPassed.length} 件、commit: ${mergeCommit}）。`,
      );
      return;
    }
    throw new Error(
      `${baseBranch} の検査の待機がタイムアウトしました。同じコマンドで再開できます。`,
    );
  };

  if (phase !== "merge" && packagesNeedingTag.length === 0) {
    log("  対象タグはすべて push 済みのためスキップします。");
  } else if (dryRun) {
    log(
      `  [dry-run] ${formatCommand("gh", mainRunsArgs)}（止めない扱いの確認を除いて完了まで待機）`,
    );
  } else {
    await askProceed(`${baseBranch} の検査の完了を待ちますか？`);
    await waitForMainChecks();
  }

  if (phase === "merge") {
    if (dryRun) {
      log("dry-run を完了しました（変更は行っていません）。");
    } else {
      log(
        `v${version} の ${baseBranch} への取り込みと検査の確認まで完了しました（この段ではタグを打ちません）。`,
      );
      log(`公開へ進むときは、次のコマンドを流してください。\n  ${formatPhaseCommand("publish")}`);
    }
    return {
      version,
      dryRun,
      prNumber,
      prUrl,
      mergeCommit,
      targetPackages,
      skippedPackages,
      stageIds: {},
      provenance: {},
      pagesRun: null,
    };
  }

  // --- 段 6: main の merge commit へのタグの作成と push ---
  log("[6/9] タグの作成と push");
  if (packagesNeedingTag.length === 0) {
    log("  対象タグはすべて origin に push 済みのためスキップします。");
  } else {
    const commitRef = mergeCommit ?? "<merge-commit>";
    const tagsToPush = packagesNeedingTag.map((pkg) => pkg.tag);
    if (dryRun) {
      log(`  [dry-run] ${formatCommand("git", ["fetch", remote, baseBranch, "--tags"])}`);
      for (const tag of tagsToPush) {
        log(`  [dry-run] ${formatCommand("git", ["tag", tag, commitRef])}`);
      }
      for (const tags of chunkTags(tagsToPush)) {
        log(`  [dry-run] ${formatCommand("git", ["push", remote, ...tags])}`);
      }
    } else {
      await askProceed(
        `merge commit（${mergeCommit}）にタグ ${tagsToPush.join(", ")} を作成して ${remote} へ push しますか？`,
      );
      execCommand("git", ["fetch", remote, baseBranch, "--tags"], { cwd });
      for (const tag of tagsToPush) {
        const localVerify = execCommand(
          "git",
          ["rev-parse", "--verify", "--quiet", `refs/tags/${tag}^{commit}`],
          { cwd, allowFailure: true },
        );
        const localSha = localVerify.status === 0 ? localVerify.stdout.trim() : "";
        if (localSha && localSha !== mergeCommit) {
          throw new Error(
            `ローカルタグ ${tag} は別の commit（${localSha}）を指しています（期待: ${mergeCommit}）。`,
          );
        }
        if (!localSha) {
          execCommand("git", ["tag", tag, mergeCommit], { cwd });
        }
      }
      for (const tags of chunkTags(tagsToPush)) {
        execCommand("git", ["push", remote, ...tags], { cwd });
      }
      log(`  タグを push しました: ${tagsToPush.join(", ")}`);
    }
  }

  // --- 段 7: 公開の workflow の完了待機と stage-id の表示 ---
  log("[7/9] 公開 workflow の待機と stage-id の取得");
  const npmLatestByPackage = new Map();
  for (const pkg of targetPackages) {
    npmLatestByPackage.set(pkg.name, queryNpmLatest(pkg.name, execCommand, cwd));
  }
  const unpublishedPackages = targetPackages.filter(
    (pkg) => npmLatestByPackage.get(pkg.name) !== pkg.version,
  );
  const stageIds = new Map();

  if (unpublishedPackages.length === 0) {
    log("  対象 package はすべて npm の latest が新しい版のためスキップします。");
  } else if (dryRun) {
    for (const pkg of unpublishedPackages) {
      log(
        `  [dry-run] ${formatCommand("gh", [
          "run",
          "list",
          "--workflow",
          pkg.workflowFile,
          "--json",
          "databaseId,status,conclusion,headBranch,headSha,url,event,createdAt",
          "--limit",
          "10",
        ])}（${pkg.tag} の完了を待機）`,
      );
      log(
        `  [dry-run] ${formatCommand("gh", ["run", "view", "<run-id>", "--log"])}（stage-id を抽出）`,
      );
    }
  } else {
    await askProceed(
      `公開 workflow（${unpublishedPackages.map((p) => p.workflowName).join(", ")}）の完了を待ちますか？`,
    );
    for (const pkg of unpublishedPackages) {
      let completedRun = null;
      for (let attempt = 1; attempt <= maxPollAttempts; attempt += 1) {
        const listRes = execCommand(
          "gh",
          [
            "run",
            "list",
            "--workflow",
            pkg.workflowFile,
            "--json",
            "databaseId,status,conclusion,headBranch,headSha,url,event,createdAt",
            "--limit",
            "10",
          ],
          { cwd },
        );
        const runs = parseJsonOrThrow(listRes.stdout, `gh run list (${pkg.workflowFile})`);
        const matched = selectWorkflowRun(runs, { tag: pkg.tag, mergeCommit });
        if (!matched) {
          log(
            `  ${pkg.workflowName}（${pkg.tag}）の起動を待機中... (${attempt}/${maxPollAttempts})`,
          );
          await sleep(pollIntervalMs);
          continue;
        }
        if (matched.status !== "completed") {
          log(
            `  ${pkg.workflowName} 実行中（status=${matched.status}, run=${matched.databaseId}）... (${attempt}/${maxPollAttempts})`,
          );
          await sleep(pollIntervalMs);
          continue;
        }
        completedRun = matched;
        break;
      }

      if (!completedRun) {
        throw new Error(
          `${pkg.workflowName}（${pkg.tag}）の待機がタイムアウトしました。同じコマンドで再開できます。`,
        );
      }
      if (completedRun.conclusion !== "success") {
        throw new Error(
          `${pkg.workflowName} が失敗しました（conclusion=${completedRun.conclusion}）: ${completedRun.url}`,
        );
      }

      const logRes = execCommand("gh", ["run", "view", String(completedRun.databaseId), "--log"], {
        cwd,
      });
      const stageId = extractStageId(logRes.stdout);
      stageIds.set(pkg.name, stageId);

      log(`  [stage] ${pkg.name}@${pkg.version}（run: ${completedRun.url}）`);
      if (stageId) {
        log(`    stage-id: ${stageId}`);
      } else {
        warn(
          `    ログから stage-id を自動抽出できませんでした。${formatNpmCli(["stage", "list", pkg.name])} で確認してください。`,
        );
      }
    }
  }

  // --- 段 8: 文書サイトの公開の成功と、案内の URL が開けることの確かめ ---
  // npm の新しい版が案内する文書が先に公開されているように、承認の前に確かめる。
  log("[8/9] 文書サイト（GitHub Pages）の公開と案内の URL の確認");
  const rootTag = `v${version}`;
  const pagesRunsArgs = [
    "run",
    "list",
    "--workflow",
    PAGES_WORKFLOW_FILE,
    "--json",
    "databaseId,status,conclusion,headBranch,headSha,url,event,createdAt",
    "--limit",
    "10",
  ];
  const docsUrls = docsSiteCheckUrls();
  let pagesRun = null;

  if (dryRun) {
    log(`  [dry-run] ${formatCommand("gh", pagesRunsArgs)}（${rootTag} の deploy の成功を待機）`);
    for (const url of docsUrls) {
      log(`  [dry-run] GET ${url}（200 になるまで待機）`);
    }
  } else {
    await askProceed("文書サイトの公開の完了を待ち、案内の URL が開けることを確かめますか？");
    for (let attempt = 1; attempt <= maxPollAttempts; attempt += 1) {
      const listRes = execCommand("gh", pagesRunsArgs, { cwd });
      const runs = parseJsonOrThrow(listRes.stdout, `gh run list (${PAGES_WORKFLOW_FILE})`);
      const matched = selectWorkflowRun(runs, { tag: rootTag, mergeCommit });
      if (!matched) {
        log(
          `  ${PAGES_WORKFLOW_NAME}（${rootTag}）の起動を待機中... (${attempt}/${maxPollAttempts})`,
        );
        await sleep(pollIntervalMs);
        continue;
      }
      if (matched.status !== "completed") {
        log(
          `  ${PAGES_WORKFLOW_NAME} 実行中（status=${matched.status}, run=${matched.databaseId}）... (${attempt}/${maxPollAttempts})`,
        );
        await sleep(pollIntervalMs);
        continue;
      }
      pagesRun = matched;
      break;
    }

    if (!pagesRun) {
      throw new Error(
        `${PAGES_WORKFLOW_NAME}（${rootTag}）が待っても終わらないため、npm の承認へ進まずに止めました。GitHub の Actions を確かめてください。同じコマンドで再開できます。`,
      );
    }
    if (pagesRun.conclusion !== "success") {
      throw new Error(
        `${PAGES_WORKFLOW_NAME} が成功しなかったため、npm の承認へ進まずに止めました（conclusion=${pagesRun.conclusion}）: ${pagesRun.url}\nGitHub で流し直して成功させてから、同じコマンドで再開できます。`,
      );
    }
    log(`  [ok] ${PAGES_WORKFLOW_NAME}: success（${pagesRun.url}）`);

    let unopened = docsUrls.map((url) => ({ url, reason: "" }));
    for (let attempt = 1; attempt <= urlCheckAttempts; attempt += 1) {
      const next = [];
      for (const { url } of unopened) {
        const result = await checkUrl(url);
        if (!result.ok) {
          next.push({ url, reason: result.error || `HTTP ${result.status ?? "不明"}` });
        }
      }
      unopened = next;
      if (unopened.length === 0 || attempt === urlCheckAttempts) break;
      log(`  案内の URL の公開待ち: ${unopened.length} 件 ... (${attempt}/${urlCheckAttempts})`);
      await sleep(pollIntervalMs);
    }
    if (unopened.length > 0) {
      throw new Error(
        `CLI が案内する文書サイトの URL が開けないため、npm の承認へ進まずに止めました:\n${unopened
          .map(({ url, reason }) => `  - ${url}（${reason}）`)
          .join(
            "\n",
          )}\nページの名前や置き場を変えていないかを確かめてください。同じコマンドで再開できます。`,
      );
    }
    log(`  [ok] 案内の URL ${docsUrls.length} 件が開けました（日本語・英語）。`);
  }

  // --- 段 9: 承認を起動し、npm の latest が新しい版になるのを待ち、provenance を確かめる ---
  log("[9/9] npm 公開の承認と latest への反映、provenance の確認");
  const approvalGroups = groupByApprovalOrder(unpublishedPackages);
  let loginAttempted = false;

  const isPublished = (pkg) => queryNpmLatest(pkg.name, execCommand, cwd) === pkg.version;

  const ensureNpmLogin = async () => {
    const whoami = execCommand("npx", [...NPM_CLI_ARGS, "whoami"], { cwd, allowFailure: true });
    if (whoami.status === 0) return true;
    if (loginAttempted) return false;
    loginAttempted = true;
    log("  npm に login していないため、この端末で login します。");
    return (await runInteractive("npx", [...NPM_CLI_ARGS, "login"], { cwd })).status === 0;
  };

  const formatApproveCommand = (pkg) =>
    formatNpmCli(["stage", "approve", stageIds.get(pkg.name) ?? "<stage-id>"]);

  /**
   * 承認を起動する。結果は approved（承認した）、reviewing（npm の自動の確認が終わっておらず、
   * やり直せる）、manual（起動しない・失敗したため、手動の承認が要る。reason に理由を入れる）のどれか。
   */
  const launchApproval = async (pkg) => {
    const manual = (reason) => ({ state: "manual", reason });
    const stageId = stageIds.get(pkg.name);
    if (!stageId) return manual("stage-id を取得できていません");
    if (!isInteractive()) return manual("標準入出力が端末ではありません");
    if (!(await ensureNpmLogin())) return manual("npm に login できませんでした");
    log(`  ${pkg.name}@${pkg.version} を承認します。2FA の操作を行ってください。`);
    const { status, stderr } = await runInteractive(
      "npx",
      [...NPM_CLI_ARGS, "stage", "approve", stageId],
      { cwd, captureStderr: true },
    );
    if (status === 0) return { state: "approved" };
    if (isAutomatedReviewPending(stderr)) return { state: "reviewing" };
    return manual(`承認のコマンドが失敗しました（exit code ${status}）`);
  };

  const warnManualApproval = (pkg, reason) => {
    warn(
      [
        `  ${pkg.name}@${pkg.version} の承認をスクリプトから完了できませんでした: ${reason}`,
        "  別の端末または npmjs.com で 2FA を通して承認してください（承認済みなら操作は不要です）。反映を待って続けます。",
        `    ${formatNpmCli(["login"])}`,
        ...(stageIds.get(pkg.name) ? [] : [`    ${formatNpmCli(["stage", "list", pkg.name])}`]),
        `    ${formatApproveCommand(pkg)}`,
      ].join("\n"),
    );
  };

  if (unpublishedPackages.length === 0) {
    log("  対象 package はすべて npm に反映済みのためスキップします。");
  } else {
    log(`  承認の順番: ${approvalGroups.map(formatPackageList).join(" → ")}`);
    await askProceed("npm の承認へ進み、latest が新しい版に更新されるまで待機しますか？");
  }
  for (const group of approvalGroups) {
    if (dryRun) {
      for (const pkg of group) {
        log(`  [dry-run] ${formatNpmCli(["stage", "approve", "<stage-id>"])}（${pkg.name}）`);
      }
      for (const pkg of group) {
        log(
          `  [dry-run] ${formatCommand("npm", ["view", pkg.name, "dist-tags.latest"])}（${pkg.version} になるまで待機）`,
        );
      }
      continue;
    }

    let remaining = [];
    /** 承認を試みた package の、最後の結果（approved・reviewing・manual）。 */
    const approvalStates = new Map();
    let retries = 0;
    const inState = (state) => remaining.filter((pkg) => approvalStates.get(pkg.name) === state);
    const approve = async (pkg) => {
      let result = await launchApproval(pkg);
      if (result.state === "reviewing" && retries >= maxApprovalRetries) {
        result = {
          state: "manual",
          reason: `npm の自動の確認が終わらず、承認のやり直しの上限（${maxApprovalRetries} 回）に達しました`,
        };
      }
      approvalStates.set(pkg.name, result.state);
      if (result.state === "manual") {
        warnManualApproval(pkg, result.reason);
      } else if (result.state === "reviewing") {
        log(
          `  ${pkg.name}@${pkg.version} は npm の自動の確認が終わっていないため、後で自動で承認をやり直します。`,
        );
      }
    };
    for (const pkg of group) {
      // workflow やほかの package の承認を待つ間に、npmjs.com などで先に承認されることがある。
      if (isPublished(pkg)) {
        log(`  [ok] ${pkg.name}@${pkg.version} は npm の latest に反映済みです。`);
        continue;
      }
      remaining.push(pkg);
      await approve(pkg);
    }
    let pollsUntilRetry = approvalRetryPolls;
    for (let attempt = 1; attempt <= maxPollAttempts && remaining.length > 0; attempt += 1) {
      remaining = remaining.filter((pkg) => {
        if (!isPublished(pkg)) return true;
        log(`  [ok] ${pkg.name}@${pkg.version} が npm の latest に反映されました。`);
        return false;
      });
      if (remaining.length === 0) break;
      if (inState("reviewing").length > 0 && pollsUntilRetry <= 0) {
        retries += 1;
        log(`  承認をやり直します（${retries}/${maxApprovalRetries} 回目）。`);
        for (const pkg of inState("reviewing")) {
          // 前の package の 2FA を待つ間に、npmjs.com などで先に承認されることがある。
          if (!isPublished(pkg)) await approve(pkg);
        }
        // 承認の後の反映を待てるように、待つ回数を数え直す。やり直しは上限までなので必ず終わる。
        attempt = 1;
        pollsUntilRetry = approvalRetryPolls;
      }
      log(`  npm 反映待ち: ${formatPackageList(remaining)} ... (${attempt}/${maxPollAttempts})`);
      const reviewing = inState("reviewing");
      if (reviewing.length > 0) {
        const seconds = Math.ceil((pollsUntilRetry * pollIntervalMs) / 1000);
        log(
          `    自動の確認待ち: ${formatPackageList(reviewing)}（約 ${seconds} 秒後に自動で承認をやり直します。手動の承認は不要です。やり直しで 2FA を求められたら操作してください）`,
        );
      }
      for (const pkg of inState("manual")) {
        log(
          `    手動の承認が必要（承認済みなら不要）: ${pkg.name}@${pkg.version}: ${formatApproveCommand(pkg)}`,
        );
      }
      pollsUntilRetry -= 1;
      await sleep(pollIntervalMs);
    }
    if (remaining.length > 0) {
      throw new Error(
        `npm の反映待ちがタイムアウトしました（未反映: ${formatPackageList(remaining)}）。同じコマンドで再開できます。`,
      );
    }
  }

  const provenanceByPackage = new Map();

  if (dryRun) {
    for (const pkg of targetPackages) {
      log(
        `  [dry-run] ${formatCommand("npm", [
          "view",
          `${pkg.name}@${pkg.version}`,
          "dist.attestations.provenance.predicateType",
        ])}`,
      );
    }
  } else {
    for (const pkg of targetPackages) {
      const res = execCommand(
        "npm",
        ["view", `${pkg.name}@${pkg.version}`, "dist.attestations.provenance.predicateType"],
        { cwd },
      );
      const predicateType = res.stdout.trim();
      if (!predicateType) {
        throw new Error(
          `${pkg.name}@${pkg.version} の provenance（dist.attestations.provenance.predicateType）が空です。`,
        );
      }
      provenanceByPackage.set(pkg.name, predicateType);
      log(`  [ok] ${pkg.name}@${pkg.version} provenance: ${predicateType}`);
    }
  }

  log(
    dryRun
      ? "dry-run を完了しました（変更は行っていません）。"
      : `リリース v${version} の確認まで完了しました。`,
  );

  return {
    version,
    dryRun,
    prNumber,
    prUrl,
    mergeCommit,
    targetPackages,
    skippedPackages,
    stageIds: Object.fromEntries(stageIds),
    provenance: Object.fromEntries(provenanceByPackage),
    pagesRun,
  };
}

export async function main(argv = process.argv.slice(2), deps = {}) {
  const log = deps.log ?? ((msg) => console.log(msg));
  const options = parseArgs(argv);
  if (options.help) {
    log(formatUsage(options.phase));
    return { help: true };
  }
  return runPublish(options, deps);
}

const isEntrypoint =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isEntrypoint) {
  main().catch((error) => {
    console.error(`エラー: ${error?.message ?? error}`);
    process.exit(1);
  });
}
