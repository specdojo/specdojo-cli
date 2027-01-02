import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { gitEnvironment } from "../../../src/shared/git.js";
import {
  BRIEF_CAUTION_KINDS,
  briefCautions,
  collectBriefFacts,
  decideBrief,
  decideBriefStage,
  emptyBriefFacts,
  formatBriefText,
  type BriefFacts,
  type BriefReport,
} from "../../../src/orchestrator/brief.js";
import {
  setupStepAction,
  type ProjectSetupRemaining,
} from "../../../src/orchestrator/brief-setup.js";
import { buildValidator, formatErrors } from "../../helpers/schema.js";

// PJR-EW25: `orchestrator brief` の段階・注意・次の一手の判定（集めた事実だけから決める部分）。

const validate = buildValidator("docs/specdojo/schemas/v1/orchestrator-brief.schema.yaml");

function expectValid(report: BriefReport): void {
  expect(validate(report), formatErrors(validate.errors)).toBe(true);
}

/** 段階 3（運用中）で注意の無い、手元だけの project の事実。各テストは必要な所だけを変える。 */
function operating(overrides: Partial<BriefFacts> = {}): BriefFacts {
  return {
    ...emptyBriefFacts(),
    configFound: true,
    projectIds: ["prj-0001"],
    projectId: "prj-0001",
    integrationBranch: "project/prj-0001/develop",
    branchExists: true,
    registerConfigured: true,
    registerIndexPath: "docs/ja/projects/prj-0001/controls/project-register/generated/pjr-index.md",
    registerScaffolded: true,
    registerItemCount: 3,
    sync: { enabled: false },
    distributedFiles: { count: 0, unchanged: 0, edited: 0, unknown: 0 },
    nickname: "indie",
    ...overrides,
  };
}

describe("decideBriefStage", () => {
  it("returns 0 when the config file is missing", () => {
    expect(decideBriefStage(emptyBriefFacts())).toBe("unconfigured");
  });

  it("returns 0 when projects is empty", () => {
    expect(decideBriefStage({ ...emptyBriefFacts(), configFound: true, projectIds: [] })).toBe(
      "unconfigured",
    );
  });

  it("returns 0 when the config cannot be loaded, even with a branch and items", () => {
    expect(decideBriefStage(operating({ configError: "register_sync was removed" }))).toBe(
      "unconfigured",
    );
  });

  it("returns 0 for a project that is not in the config", () => {
    expect(decideBriefStage(operating({ projectId: undefined, unknownProject: "prj-0009" }))).toBe(
      "unconfigured",
    );
  });

  it("returns 1 when the integration branch is neither local nor remote-tracking", () => {
    expect(decideBriefStage(operating({ branchExists: false }))).toBe("no-branch");
  });

  it("returns 2 when the register has no item or is not set up", () => {
    expect(decideBriefStage(operating({ registerItemCount: 0 }))).toBe("empty-register");
    expect(
      decideBriefStage(operating({ registerConfigured: false, registerItemCount: undefined })),
    ).toBe("empty-register");
  });

  it("returns 3 otherwise", () => {
    expect(decideBriefStage(operating())).toBe("operating");
  });
});

describe("decideBrief next step", () => {
  it("stage 0 without a config asks for the project and runs init", () => {
    const report = decideBrief(emptyBriefFacts());

    expect(report.project).toBeNull();
    expect(report.stage).toEqual({ number: 0, key: "unconfigured", label: "not configured" });
    expect(report.next).toMatchObject({
      source: "stage",
      command: "npx specdojo init --project <project-id> --name <name>",
    });
    expectValid(report);
  });

  it("stage 0 with a config error returns the error caution and points at doctor", () => {
    const report = decideBrief({
      ...emptyBriefFacts(),
      configFound: true,
      projectIds: ["prj-0001"],
      configError: "Invalid .specdojo/specdojo.config.json: register_sync was removed",
    });

    expect(report.stage.number).toBe(0);
    expect(report.cautions[0]).toMatchObject({
      kind: "config-error",
      command: "npx specdojo doctor",
    });
    expect(report.cautions[0]!.message).toContain("register_sync was removed");
    expect(report.next.command).toBe("npx specdojo doctor");
    expectValid(report);
  });

  it("stage 0 for an unknown project lists the declared projects", () => {
    const report = decideBrief(operating({ projectId: undefined, unknownProject: "prj-0009" }));

    expect(report.next.command).toBe("npx specdojo project list");
    expect(report.next.message).toContain("prj-0009");
    expectValid(report);
  });

  it.each([
    ["main", "project add"],
    ["topic", "project add"],
    [undefined, "project add"],
    ["develop", "config init"],
  ])("stage 0 with empty projects on %s guides %s", (currentBranch, command) => {
    const report = decideBrief({ ...emptyBriefFacts(), configFound: true, currentBranch });

    expect(report.next.command).toBe(
      `npx specdojo ${command} --project <project-id> --name <name>`,
    );
    expectValid(report);
  });

  it("stage 1 creates the integration branch", () => {
    const report = decideBrief(
      operating({ branchExists: false, integrationBranch: "project/prj-0001/main" }),
    );

    expect(report.stage).toMatchObject({ number: 1, key: "no-branch" });
    expect(report.next).toMatchObject({
      source: "stage",
      command: "git switch -c project/prj-0001/main",
    });
    expect(
      decideBrief(operating({ branchExists: false, branchStartPoint: "main" })).next.command,
    ).toMatch(/^git switch -c \S+ main$/u);
    expectValid(report);
  });

  it("stage 1 asks for the first commit when there is none to branch from", () => {
    const report = decideBrief(
      operating({ branchExists: false, noCommit: true, integrationBranch: "develop" }),
    );

    expect(report.stage).toMatchObject({ number: 1, key: "no-branch" });
    expect(report.next.message).toContain("develop");
    expect(report.next.command).toContain("git commit");
    expect(report.next.command).not.toContain("git switch");
    expectValid(report);
  });

  it.each([
    { name: "documents on main", excluded: true },
    { name: "no documents", documentRoots: [] },
    { name: "main as the integration branch", integrationBranch: "main" },
    { name: "develop", currentBranch: "develop", integrationBranch: "develop" },
    { name: "another branch", currentBranch: "setup" },
  ])("stage 1 leaves the documents out of the first commit only on main ($name)", (row) => {
    const { name: _name, excluded = false, ...overrides } = row;
    const report = decideBrief(
      operating({
        branchExists: false,
        noCommit: true,
        currentBranch: "main",
        documentRoots: ["docs/ja/projects/prj-0001"],
        ...overrides,
      }),
    );

    expect(report.next.command).toBe(
      `git add .${excluded ? ' ":(exclude)docs/ja/projects/prj-0001"' : ""} && git commit -m "chore: initialize SpecDojo project"`,
    );
    expect(report.next.message.includes("project documents are left out")).toBe(excluded);
    expectValid(report);
  });

  it("stage 2 scaffolds a missing register, then files the first item", () => {
    const unscaffolded = decideBrief(
      operating({ registerScaffolded: false, registerItemCount: 0 }),
    );
    expect(unscaffolded.stage).toMatchObject({ number: 2, key: "empty-register" });
    expect(unscaffolded.next.command).toBe("npx specdojo register scaffold --project prj-0001");

    const unset = decideBrief(
      operating({ registerConfigured: false, registerItemCount: undefined }),
    );
    expect(unset.next.message).toContain("project_register_path");

    const empty = decideBrief(operating({ registerItemCount: 0 }));
    expect(empty.next.command).toBe(
      "npx specdojo register add --project prj-0001 --type todo --title <title> --by indie",
    );
    for (const report of [unscaffolded, unset, empty]) expectValid(report);
  });

  it("stage 2 asks to decide on a remote and sync while sync is not in the config", () => {
    const withoutRemote = decideBrief(
      operating({ registerItemCount: 0, sync: undefined, hasRemote: false }),
    );
    expect(withoutRemote.stage).toMatchObject({ number: 2, key: "empty-register" });
    expect(withoutRemote.next.message).toContain("before filing the first item");
    expect(withoutRemote.next.message).toContain("projects.prj-0001.sync");
    expect(withoutRemote.next.command).toBe("git remote add origin <url>");

    const withRemote = decideBrief(
      operating({ registerItemCount: 0, sync: undefined, hasRemote: true }),
    );
    expect(withRemote.next.message).toBe(withoutRemote.next.message);
    expect(withRemote.next.command).toBe("npx specdojo config show --project prj-0001");
    for (const report of [withoutRemote, withRemote]) expectValid(report);
  });

  it("stage 2 with sync enabled prepares the remote, then the sync branch, then files", () => {
    const enabled = {
      enabled: true,
      remote: "origin",
      remoteExists: true,
      branch: "project/prj-0001/sync/register",
      branchExists: true,
    } as const;
    const next = (sync: BriefFacts["sync"]) => {
      const report = decideBrief(operating({ registerItemCount: 0, sync }));
      expect(report.stage.number).toBe(2);
      expectValid(report);
      return report.next;
    };

    expect(
      next({ ...enabled, remote: "upstream", remoteExists: false, branchExists: false }).command,
    ).toBe("git remote add upstream <url>");

    const withoutBranch = next({ ...enabled, branchExists: false });
    expect(withoutBranch.command).toBe("npx specdojo register branch-push --project prj-0001");
    expect(withoutBranch.message).toContain("project/prj-0001/sync/register");
    expect(withoutBranch.message).toContain("project/prj-0001/develop");

    expect(next(enabled).command).toContain("npx specdojo register add --project prj-0001");
  });

  it("stage 2 with sync disabled files the first item without mentioning sync", () => {
    const { next } = decideBrief(operating({ registerItemCount: 0, sync: { enabled: false } }));
    expect(next.command).toContain("npx specdojo register add --project prj-0001");
    expect(next.message).not.toContain("sync");
  });

  it("stage 3 says nothing about a missing sync setting", () => {
    const report = decideBrief(operating({ sync: undefined }));
    expect(report.stage.number).toBe(3);
    expect(report.cautions).toEqual([]);
    expect(report.next.message).not.toContain("sync");
    expect(report.next.command).toBe("npx specdojo register changes --project prj-0001");
  });

  it("stage 3 without cautions reads register changes", () => {
    const report = decideBrief(operating());

    expect(report.stage).toMatchObject({ number: 3, key: "operating" });
    expect(report.cautions).toEqual([]);
    expect(report.next).toEqual({
      source: "stage",
      message: "no cautions; read what changed in the register and pick the next item",
      command: "npx specdojo register changes --project prj-0001",
    });
    expectValid(report);
  });

  it("stage 3 takes the first caution as the next step", () => {
    const report = decideBrief(
      operating({
        openHandoffs: [{ id: "PJR-HAND", title: "引き継ぎ" }],
        review: [{ id: "PJR-REVW", title: "見る" }],
      }),
    );

    expect(report.next).toEqual({
      source: "caution",
      kind: "open-handoff",
      message: report.cautions[0]!.message,
      command: "npx specdojo register close --project prj-0001 --id PJR-HAND --by indie",
    });
    expectValid(report);
  });
});

describe("briefCautions", () => {
  it("lists every kind in the fixed order with one command each", () => {
    const facts = operating({
      configError: "broken",
      nickname: undefined,
      setup: { total: 2, remaining: [{ projectId: "prj-0002", step: "prepare", missing: "x" }] },
      openHandoffs: [{ id: "PJR-HAND", title: "引き継ぎ" }],
      messages: { unread: 1, awaitingReply: 2, expired: 3 },
      inboxCount: 2,
      notices: [{ id: "sync-branches", title: "同期ブランチへ移る" }],
      review: [{ id: "PJR-REVW", title: "見る" }],
      waiting: [
        { id: "PJR-WAI1", title: "待つ 1" },
        { id: "PJR-WAI2", title: "待つ 2" },
      ],
      distributedFiles: { count: 3, unchanged: 1, edited: 1, unknown: 1 },
      missingRepos: [{ name: "cli", path: "../cli" }],
      missingExecSettings: [".specdojo/exec-defaults.yaml", ".specdojo/agent-members.yaml"],
    });

    const cautions = briefCautions(facts);

    expect(cautions.map((caution) => caution.kind)).toEqual([...BRIEF_CAUTION_KINDS]);
    expect(cautions.map((caution) => caution.command)).toEqual([
      "npx specdojo doctor",
      "npx specdojo config set-user --nickname <nickname>",
      "npx specdojo project prepare --project prj-0002",
      "npx specdojo register close --project prj-0001 --id PJR-HAND --by <nickname>",
      "npx specdojo orchestrator message read --project prj-0001",
      "npx specdojo register build --project prj-0001",
      "npx specdojo notice apply --project prj-0001 --dry-run",
      "docs/ja/projects/prj-0001/controls/project-register/generated/pjr-index.md",
      "npx specdojo register build --project prj-0001",
      "npx specdojo update --files-only --apply-unmodified",
      "npx specdojo config show --project prj-0001",
      "npx specdojo init --exec --provider <name> --project prj-0001",
    ]);
    expect(cautions.find((caution) => caution.kind === "inbox")?.count).toBe(2);
    expect(cautions.find((caution) => caution.kind === "waiting")).toMatchObject({
      count: 2,
      message: "2 item(s) waiting: PJR-WAI1, PJR-WAI2",
    });
    expect(cautions.find((caution) => caution.kind === "missing-repo")?.message).toBe(
      "product repository cli is missing at ../cli",
    );
    expectValid(decideBrief(facts));
  });

  it("shows the message counts even at zero, and a caution only when something is left", () => {
    const counts = { unread: 0, awaitingReply: 0, expired: 0 };
    const quiet = decideBrief(operating({ messages: counts }));
    expect(quiet.messages).toEqual({ unread: 0, awaiting_reply: 0, expired: 0 });
    expect(quiet.cautions).toEqual([]);
    expectValid(quiet);

    const report = decideBrief(operating({ messages: { ...counts, awaitingReply: 1 } }));
    expect(report.next).toMatchObject({
      kind: "messages",
      command: "npx specdojo orchestrator message list --project prj-0001",
    });
    expect(formatBriefText(report)).toContain(
      "\nmessages: 0 unread, 1 awaiting your reply, 0 expired without an answer\n",
    );
    expectValid(report);
  });

  it("keeps going with a caution when the message inbox cannot be read", () => {
    const report = decideBrief(operating({ messagesError: "EACCES" }));
    expect(report.messages).toBeUndefined();
    expect(report.cautions).toEqual([
      expect.objectContaining({ kind: "messages", message: expect.stringContaining("EACCES") }),
    ]);
    expectValid(report);
  });

  it("asks for the nickname when the local config has none", () => {
    expect(briefCautions(operating({ nickname: undefined }))).toEqual([
      expect.objectContaining({ kind: "missing-nickname" }),
    ]);
  });

  it("suggests reviewing each distributed file when none is unchanged", () => {
    const [caution] = briefCautions(
      operating({ distributedFiles: { count: 1, unchanged: 0, edited: 1, unknown: 0 } }),
    );
    expect(caution).toMatchObject({
      kind: "distributed-files",
      command: "npx specdojo update --files-only",
    });
  });

  it("counts new distributed files and points at --apply-unmodified, which adds them", () => {
    const [caution] = briefCautions(
      operating({ distributedFiles: { count: 2, unchanged: 0, edited: 0, added: 2, unknown: 0 } }),
    );
    expect(caution).toMatchObject({
      kind: "distributed-files",
      command: "npx specdojo update --files-only --apply-unmodified",
      count: 2,
    });
    expect(caution.message).toContain("2 new and not yet added");
  });

  it("points review cautions at generated/pjr-index.md instead of register build", () => {
    const [withPath] = briefCautions(
      operating({
        review: [{ id: "PJR-REVW", title: "確認待ち" }],
      }),
    );
    expect(withPath).toMatchObject({
      kind: "review",
      command: "docs/ja/projects/prj-0001/controls/project-register/generated/pjr-index.md",
    });
    expect(withPath!.command).not.toContain("register build");

    const [fallback] = briefCautions(
      operating({
        registerIndexPath: undefined,
        review: [{ id: "PJR-REVW", title: "確認待ち" }],
      }),
    );
    expect(fallback).toMatchObject({
      kind: "review",
      command: "generated/pjr-index.md",
    });
  });

  it("emits nothing for zero counts and empty lists", () => {
    expect(briefCautions(operating())).toEqual([]);
  });
});

describe("remaining preparation of a coordinator", () => {
  const remaining: ProjectSetupRemaining[] = [
    { projectId: "prj-0001", step: "prepare", missing: "integration branch" },
    {
      projectId: "prj-0002",
      step: "sync",
      remote: "origin",
      branch: "project/prj-0002/sync/register",
      integrationBranch: "project/prj-0002/develop",
    },
  ];

  it.each([{ branchExists: false }, { registerItemCount: 0 }, {}])(
    "counts the projects and comes before the first item (%o)",
    (overrides) => {
      const report = decideBrief(operating({ ...overrides, setup: { total: 3, remaining } }));

      expect(report.cautions[0]).toMatchObject({
        kind: "project-setup",
        count: 2,
        items: [
          { id: "prj-0001", title: "integration branch" },
          { id: "prj-0002", title: "sync branches" },
        ],
      });
      expect(report.cautions[0]!.message).toContain("2 of 3 declared project(s)");
      expect(report.next.command).toBe("npx specdojo project prepare --project prj-0001");
      expectValid(report);
    },
  );

  it("says nothing once every project is ready", () => {
    const report = decideBrief(
      operating({ registerItemCount: 0, setup: { total: 3, remaining: [] } }),
    );

    expect(report.cautions).toEqual([]);
    expect(report.next.command).toContain("npx specdojo register add");
  });

  it("asks for the user's commit on main, without the project documents", () => {
    const config = {
      projectId: "prj-0000",
      step: "config",
      initial: true,
      base: "main",
      excluded: ["docs/ja/projects/prj-0000"],
      syncUndecided: ["prj-0001"],
    } as const;
    const first = setupStepAction({ ...config, excluded: [...config.excluded], syncUndecided: [] });
    expect(first.command).toBe(
      'git add . ":(exclude)docs/ja/projects/prj-0000" && git commit -m "chore: initialize SpecDojo project"',
    );
    expect(first.message).not.toContain("sync");

    const undecided = setupStepAction({ ...config, excluded: [], syncUndecided: ["prj-0001"] });
    expect(undecided.message).toContain("whether to use sync for prj-0001");
    expect(undecided.command).toMatch(/^git add \. && git commit/u);

    const later = setupStepAction({ ...config, initial: false, excluded: [], syncUndecided: [] });
    expect(later.message).toContain("on a branch cut from main");
    expect(later.command).not.toContain("git commit");
  });
});

describe("collectBriefFacts before the first commit", () => {
  it.each([
    { branch: "main", projects: {}, command: "npx specdojo project add " },
    { branch: "develop", projects: {}, command: "npx specdojo config init " },
    { branch: "main", projects: { "prj-0001": {} }, command: "git add . && " },
    {
      branch: "main",
      projects: { "prj-0001": {} },
      documents: true,
      command: 'git add . ":(exclude)docs/prj-0001" && ',
    },
    {
      branch: "main",
      projects: { "prj-0001": { integration_branch: "main" } },
      documents: true,
      command: "git add . && ",
    },
  ])("reads the branch and the documents: $branch -> $command", async (row) => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-brief-first-commit-"));
    try {
      const init = spawnSync("git", ["init", "-b", row.branch], {
        cwd: root,
        encoding: "utf8",
        env: gitEnvironment(),
      });
      expect(init.status, init.stderr).toBe(0);
      mkdirSync(join(root, ".specdojo"));
      if (row.documents) mkdirSync(join(root, "docs/prj-0001"), { recursive: true });
      const projects = Object.fromEntries(
        Object.entries(row.projects).map(([id, entry]) => [
          id,
          { base_path: `docs/${id}`, ...entry },
        ]),
      );
      writeFileSync(
        join(root, ".specdojo/specdojo.config.json"),
        JSON.stringify({ version: 1, projects }),
      );

      const { next } = decideBrief(await collectBriefFacts({ rootDir: root }));
      expect(next.command.startsWith(row.command), next.command).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("collectBriefFacts for a coordinator", () => {
  it("does not rewrite the Git index while it checks the config", async () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-brief-index-"));
    const git = (...args: string[]): void => {
      const result = spawnSync("git", args, {
        cwd: root,
        encoding: "utf8",
        env: gitEnvironment(),
      });
      expect(result.status, result.stderr).toBe(0);
    };
    try {
      git("init", "-b", "main");
      mkdirSync(join(root, ".specdojo"));
      const config = join(root, ".specdojo/specdojo.config.json");
      writeFileSync(
        config,
        JSON.stringify({
          version: 1,
          current_project: "prj-0000",
          projects: {
            "prj-0000": { base_path: "docs/prj-0000", coordinator: { manages: ["prj-0001"] } },
            "prj-0001": {
              base_path: "docs/prj-0001",
              coordinated_by: { project: "prj-0000" },
            },
          },
        }),
      );
      git("add", ".");
      git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-m", "init");
      // 中身が同じで時刻だけ違うと、素の `git status` は index を書き直す。
      utimesSync(config, new Date(0), new Date(0));
      const index = join(root, ".git/index");
      const before = readFileSync(index);

      const facts = await collectBriefFacts({ rootDir: root });

      expect(facts.setup?.total).toBe(2);
      expect(readFileSync(index).equals(before)).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("collectBriefFacts nickname check", () => {
  it.each(["no-config", "no-project", "no-members-path", "missing-file"])(
    "keeps the saved nickname before a human roster exists (%s)",
    async (state) => {
      const root = mkdtempSync(join(tmpdir(), "specdojo-brief-no-roster-"));
      try {
        // 空の .git だけではブランチ確認が not-a-repository の再試行（計17秒）に入る。
        // commit の無い有効なリポジトリで、段階1のブランチ確認まで通す。
        const init = spawnSync("git", ["init", "-b", "main"], {
          cwd: root,
          encoding: "utf8",
          env: gitEnvironment(),
        });
        expect(init.status, init.stderr).toBe(0);
        mkdirSync(join(root, ".specdojo"));
        if (state !== "no-config") {
          writeFileSync(
            join(root, ".specdojo/specdojo.config.json"),
            JSON.stringify({
              version: 1,
              projects:
                state === "no-project"
                  ? {}
                  : {
                      "prj-0001": {
                        base_path: "docs/ja/projects/prj-0001",
                        ...(state === "missing-file" ? { members_path: "pm-members.yaml" } : {}),
                      },
                    },
            }),
          );
        }
        writeFileSync(
          join(root, ".specdojo/specdojo.local.config.json"),
          JSON.stringify({ version: 1, user: { nickname: "alice" } }),
        );

        const facts = await collectBriefFacts({ rootDir: root });
        const report = decideBrief(facts);
        expect(facts.nickname).toBe("alice");
        expect(report.stage.number).toBe(state === "no-config" || state === "no-project" ? 0 : 1);
        expect(report.cautions.map((caution) => caution.kind)).not.toContain("missing-nickname");
        expect(report.cautions.map((caution) => caution.kind)).not.toContain("config-error");
        expectValid(report);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
  );

  it("rejects an agent nickname in local config and reports only human nicknames", async () => {
    const parent = mkdtempSync(join(tmpdir(), "specdojo-brief-nick-"));
    try {
      const root = join(parent, "repo");
      mkdirSync(join(root, ".git"), { recursive: true });
      mkdirSync(join(root, ".specdojo"), { recursive: true });
      mkdirSync(join(root, "docs/ja/projects/prj-0001/030-project-management"), {
        recursive: true,
      });
      writeFileSync(
        join(root, ".specdojo/specdojo.config.json"),
        `${JSON.stringify({
          version: 1,
          current_project: "prj-0001",
          projects: {
            "prj-0001": {
              base_path: "docs/ja/projects/prj-0001",
              members_path: "030-project-management/pm-members.yaml",
            },
          },
        })}\n`,
        "utf8",
      );
      writeFileSync(
        join(root, "docs/ja/projects/prj-0001/030-project-management/pm-members.yaml"),
        [
          "id: prj-0001:pm-members",
          "type: project",
          "status: draft",
          "title: Members",
          "rulebook: specdojo:pm-members-rulebook",
          "version: 1",
          "project_id: prj-0001",
          "members:",
          "  - nickname: indie",
          "    display_name: Indie",
          "    email: null",
          "    roles: [PO]",
          "    type: human",
          "",
        ].join("\n"),
        "utf8",
      );
      writeFileSync(
        join(root, ".specdojo/agent-members.yaml"),
        [
          "version: 1",
          "members:",
          "  - nickname: claude-edit",
          "    display_name: Claude",
          "    email: null",
          "    roles: [DEV]",
          "    type: agent",
          "    provider: claude",
          "    capabilities: []",
          "    proficiency: normal",
          "    priority: 1",
          "    mode: edit",
          "    command: claude -p",
          "",
        ].join("\n"),
        "utf8",
      );
      writeFileSync(
        join(root, ".specdojo/specdojo.local.config.json"),
        `${JSON.stringify({ version: 1, user: { nickname: "claude-edit" } })}\n`,
        "utf8",
      );

      const facts = await collectBriefFacts({ rootDir: root });
      const report = decideBrief(facts);

      expect(facts.nickname).toBeUndefined();
      expect(report.stage.number).toBe(0);
      expect(report.cautions.map((caution) => caution.kind)).toContain("config-error");
      expect(report.cautions.map((caution) => caution.kind)).toContain("missing-nickname");
      const configError = report.cautions.find((caution) => caution.kind === "config-error")!;
      expect(configError.message).toContain("human member roster (members_path): indie");
      expect(configError.message.split(": ").at(-1)).not.toContain("claude-edit");
      expectValid(report);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });
});

describe("formatBriefText", () => {
  it("shows the stage, each caution with its command, and the next step", () => {
    const report = decideBrief(operating({ inboxCount: 1 }));

    expect(formatBriefText(report)).toBe(
      [
        "project: prj-0001",
        "stage: 3 operating (operating)",
        "cautions:",
        "  [inbox] 1 item(s) from other projects are not triaged yet (generated/pjr-inbox.md)",
        "    -> npx specdojo register build --project prj-0001",
        "next: 1 item(s) from other projects are not triaged yet (generated/pjr-inbox.md)",
        "  -> npx specdojo register build --project prj-0001",
        "",
      ].join("\n"),
    );
  });

  it("shows none and a dash when nothing is resolved", () => {
    const text = formatBriefText(decideBrief({ ...emptyBriefFacts(), nickname: "indie" }));
    expect(text).toContain("project: -\n");
    expect(text).toContain("cautions: none\n");
  });
});

describe("orchestrator-brief.schema.yaml", () => {
  it("rejects a stage number that does not match its key", () => {
    const report = decideBrief(operating());
    expect(validate({ ...report, stage: { ...report.stage, number: 1 } })).toBe(false);
  });

  it("rejects an unknown caution kind", () => {
    const report = decideBrief(operating());
    expect(validate({ ...report, cautions: [{ kind: "other", message: "m", command: "c" }] })).toBe(
      false,
    );
  });
});
