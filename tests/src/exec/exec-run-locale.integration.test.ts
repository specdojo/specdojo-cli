import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { Command } from "commander";
import { describe, expect, it, vi } from "vitest";
import { registerWatchScanCommand } from "../../../src/commands/watch-scan.js";
import {
  captureAgentGitStateSnapshot,
  describeAgentGitStateChanges,
} from "../../../src/exec/agent-git-state.js";
import { describeAgentProtectedConfigChanges } from "../../../src/exec/agent-protected-config.js";
import { listRunRecords } from "../../../src/exec/run-records.js";
import {
  CONVENTIONS_MARKERS,
  CONVENTIONS_MARKERS_LITERAL,
  enableProductRepositories,
  EXECUTION_REL,
  execWorktreePath,
  git,
  readRootResult,
  REAL_REPO_ROOT,
  runExec,
  SCHEDULE_REL,
  useRegisterPipelineE2eHooks,
  withRepo,
} from "./register-pipeline-e2e-fixture.js";

// PJR-JBHR: `output_locale: en` で実行の段と見張りの朝報告を CLI の経路で流し、画面と文書に
// CLI が作る日本語の文が残らないことを確かめる。日本語の側は exec-run-locale.test.ts の期待値と
// register-pipeline-e2e*.integration.test.ts が確かめる。

useRegisterPipelineE2eHooks();

const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/u;

// agent が返す文はデータなので、偽の agent の日本語を ASCII に置き換える。
const AGENT_TEXTS = [
  ["pipeline-artifact.md を更新した。", "Updated pipeline-artifact.md."],
  ["全テスト成功。", "All tests passed."],
  ["register 項目を pipeline 経由で処理した。", "Processed the item through the pipeline."],
  ["文書を更新した。", "Updated the document."],
  ["plan と executor evidence だけを根拠に結果を構成した。", "Used the plan and the evidence."],
] as const;

function japaneseLines(text: string): string[] {
  return text.split("\n").filter((line) => JAPANESE_RE.test(line));
}

function useEnglish(root: string): void {
  const configPath = join(root, ".specdojo", "specdojo.config.json");
  const config = JSON.parse(readFileSync(configPath, "utf8")) as Record<string, unknown>;
  writeFileSync(configPath, `${JSON.stringify({ ...config, output_locale: "en" }, null, 2)}\n`);
  const agentPath = join(root, "fake-agent.mjs");
  let agent = readFileSync(agentPath, "utf8");
  for (const [from, to] of AGENT_TEXTS) {
    expect(agent).toContain(from);
    agent = agent.replaceAll(from, to);
  }
  // 偽の agent が英語の規約だけを受け付けるようにし、日本語の規約が渡れば実行が失敗するようにする。
  expect(agent).toContain(CONVENTIONS_MARKERS_LITERAL);
  agent = agent.replace(CONVENTIONS_MARKERS_LITERAL, JSON.stringify([CONVENTIONS_MARKERS.en]));
  // 最上位の新規ファイルの引き継ぎも通す。
  agent = agent.replace(
    'if (nickname === "exec-multi-repo") {',
    '$&\n    writeFileSync("root-note.txt", "note\\n", "utf8");',
  );
  writeFileSync(agentPath, agent);
  // fixture のリポジトリは日本語の雛形の写しを持つため、英語の雛形も同じように置く。
  const templates = "docs/en/specdojo/exec-templates";
  cpSync(join(REAL_REPO_ROOT, templates), join(root, templates), { recursive: true });
  git(root, "add", templates);
  git(root, "commit", "--quiet", "-a", "-m", "use English output");
}

function captureOutput(): string[] {
  const output: string[] = [];
  for (const stream of [process.stdout, process.stderr])
    vi.spyOn(stream, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
  return output;
}

function runArgs(executor: string, worktreeBase: string): string[] {
  return [
    "run",
    "--project",
    "test",
    "--register",
    "PJR-AB12",
    "--executor-by",
    executor,
    "--reporter-by",
    "report-1",
    "--worktree",
    "--worktree-base",
    worktreeBase,
  ];
}

describe("exec run with output_locale en", () => {
  it(
    "integrates several repositories without Japanese on the screen or in the result",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const products = enableProductRepositories(root);
        try {
          useEnglish(root);
          const output = captureOutput();
          await runExec(runArgs("exec-multi-repo", worktreeBase));

          expect(process.exitCode ?? 0).toBe(0);
          const result = readRootResult(root);
          expect(result).toContain("## 1. Work done");
          expect(result).toMatch(/^## \d+\. Traceability$/mu);
          expect(result).toContain("Files added at the repository root: `root-note.txt`");
          expect(japaneseLines(result)).toEqual([]);
          const [plan] = listRunRecords(join(root, EXECUTION_REL), "plan");
          expect(readFileSync(plan!, "utf8")).toContain("## 1. What to do in this task");
          expect(japaneseLines(output.join(""))).toEqual([]);
        } finally {
          rmSync(products.app1, { recursive: true, force: true });
          rmSync(products.app2, { recursive: true, force: true });
        }
      });
    },
  );

  it(
    "hands off a blocked change to protected settings in English",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        useEnglish(root);
        const output = captureOutput();
        await runExec(runArgs("exec-codex-protected-write", worktreeBase));

        expect(process.exitCode).toBe(1);
        const worktree = execWorktreePath(root);
        expect(worktree).not.toBeNull();
        const [file] = listRunRecords(join(worktree!, EXECUTION_REL), "result");
        const result = readFileSync(file!, "utf8");
        const handoff = result.slice(result.indexOf("specdojo:agent-protection-handoff"));
        expect(handoff).toContain("- Target paths: `package.json`");
        expect(handoff).toContain("Proposed diff:");
        // executor が止まった result の残りは、英語の雛形のまま。
        expect(result).toContain("_TODO_: Write a summary of the work done.");
        expect(japaneseLines(handoff.split("\n## ")[0]!)).toEqual([]);
        expect(japaneseLines(output.join(""))).toEqual([]);
      });
    },
  );

  it.each(["ja", "en"] as const)("describes blocked changes in %s", async (locale) => {
    await withRepo(({ root }) => {
      const before = captureAgentGitStateSnapshot(root);
      git(root, "config", "--local", "specdojo.probe", "value");
      const state = describeAgentGitStateChanges(root, before, ["HEAD", "local-config"], locale);
      writeFileSync(join(root, "new-config.json"), "{}\n");
      const diff = describeAgentProtectedConfigChanges(
        root,
        ["new-config.json", "package.json"],
        locale,
      );

      expect(state).toContain("+ specdojo.probe");
      expect(diff).toContain("+++ b/new-config.json");
      if (locale === "en") {
        expect(japaneseLines(`${state}\n${diff}`)).toEqual([]);
        return;
      }
      expect(state).toContain("local-config（値は資格情報を含みうるため出力しない。キー名のみ）:");
      expect(diff).toContain("# new-config.json: 新規ファイル（未追跡）の内容");
    });
  });
});

describe("orchestrator watch-scan with output_locale en", () => {
  it("writes the screen, the records and the morning report without Japanese", async () => {
    await withRepo(async ({ root }) => {
      useEnglish(root);
      writeFileSync(
        join(root, "diagnoser.mjs"),
        'for await (const _ of process.stdin) {}\nprocess.stdout.write("Check the setting.\\n");\n',
      );
      writeFileSync(join(root, "playbook.md"), "# Playbook\n");
      const configPath = join(root, ".specdojo", "specdojo.config.json");
      const config = JSON.parse(readFileSync(configPath, "utf8")) as {
        projects: { test: Record<string, unknown> };
      };
      config.projects.test.playbook_path = "../../../../playbook.md";
      writeFileSync(configPath, JSON.stringify(config));
      writeFileSync(
        join(root, ".specdojo", "agent-members.yaml"),
        "version: 1\nmembers:\n  - nickname: diagnoser\n    display_name: Diagnoser\n    type: agent\n    provider: custom\n    mode: review\n    roles: [DEV]\n    capabilities: []\n    proficiency: normal\n    priority: 1\n",
      );
      writeFileSync(
        join(root, ".specdojo", "exec-defaults.yaml"),
        `watch:\n  diagnosis: { by: diagnoser, timeout_seconds: 20 }\nproviders:\n  custom:\n    command_template: 'node "${join(root, "diagnoser.mjs")}" {nickname} {mode}'\n`,
      );
      writeFileSync(
        join(root, SCHEDULE_REL, "sch-track-night.yaml"),
        'kind: track\nid: test:sch-track-night\ntype: project\nstatus: draft\nversion: 1\nproject_id: test\ntrack: night\ntasks:\n  - local_id: check\n    phase_suffix: "010"\n    name: Check\n    duration_days: 1\n    depends_on: []\n    owner: DEV\n',
      );
      const events = join(root, EXECUTION_REL, "exec", "events");
      mkdirSync(events, { recursive: true });
      for (const [type, ts, msg] of [
        ["claim", "2026-11-27T12:00:00Z", "claim"],
        ["block", "2026-11-27T12:01:00Z", "parent validation failed: typecheck"],
      ])
        writeFileSync(
          join(events, `${type}.json`),
          JSON.stringify({ v: 1, ts, type, task_id: "T-NIGHT-check-010", by: "executor", msg }),
        );

      const output = captureOutput();
      const scan = async (): Promise<void> => {
        const program = new Command();
        program.exitOverride();
        registerWatchScanCommand(program.command("orchestrator"));
        await program.parseAsync(["orchestrator", "watch-scan", "--project", "test"], {
          from: "user",
        });
      };
      await scan();
      await scan();

      const reports = join(root, EXECUTION_REL, "reports", "watch-scan");
      const report = readFileSync(join(reports, readdirSync(reports)[0]!), "utf8");
      expect(report).toContain("### 2.1. Needs a decision");
      expect(report.match(/^## 7\. /gmu)).toHaveLength(1);
      expect(report).toContain(">     Check the setting.");
      expect(japaneseLines(report)).toEqual([]);
      expect(japaneseLines(output.join(""))).toEqual([]);

      const records = join(root, EXECUTION_REL, "watch");
      expect(existsSync(records)).toBe(true);
      const recorded = readdirSync(records, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"))
        .join("\n");
      expect(recorded).toContain('"next_action"');
      expect(japaneseLines(recorded)).toEqual([]);
    });
  });
});
