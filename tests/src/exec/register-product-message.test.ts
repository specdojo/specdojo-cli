import { describe, expect, it } from "vitest";
import {
  COMMIT_BODY_MAX_LINE_LENGTH,
  formatProductCommitBody,
  planRerunCommit,
  registerProductMessage,
} from "../../../src/exec/register-product-message.js";
import { validateCommitMessageTemplate } from "../../../src/shared/commit-message-template.js";

const base = {
  projectId: "prj-0001",
  item: { id: "PJR-Z7GX", title: "Add feature", type: "todo" },
  ticketPath: "tickets/pjr-z7gx-product-messages.md",
  product: {
    name: "app",
    repoRoot: ".",
    path: ".",
    branch: "exec/prj-0001-PJR-Z7GX",
    integrationBranch: "develop",
    created: true,
  },
  kind: "commit" as const,
};
const trailer = "Refs: prj-0001:PJR-Z7GX";
const repo = { name: "app", path: "../app" };
const defaultMerge = `Merge branch 'exec/prj-0001-PJR-Z7GX' into develop\n\n${trailer}`;

describe("registerProductMessage", () => {
  // PJR-7VTQ: 設定が無いときは Conventional Commits の題と、git の標準の merge の題になる。
  it("uses the conventional subject and Git's merge subject without configuration", () => {
    expect(registerProductMessage({ ...base })).toBe(`feat: Add feature\n\n${trailer}`);
    expect(registerProductMessage({ ...base, repoConfig: repo })).toBe(
      `feat: Add feature\n\n${trailer}`,
    );
    expect(registerProductMessage({ ...base, kind: "merge" })).toBe(defaultMerge);
  });

  it("keeps the scope of the item in the default subject", () => {
    expect(registerProductMessage({ ...base, item: { ...base.item, commitScope: "api" } })).toBe(
      `feat(api): Add feature\n\n${trailer}`,
    );
  });

  it.each(["commit", "merge"] as const)(
    "restores the earlier %s message with the documented settings",
    (kind) => {
      const legacy = "exec(register {id}): {title}";
      expect(
        registerProductMessage({
          ...base,
          kind,
          repoConfig: {
            ...repo,
            commit_subject_template: legacy,
            merge_message_template: legacy,
            commit_body: false,
          },
          body: "Reason.",
        }),
      ).toBe(`exec(register PJR-Z7GX): Add feature\n\n${trailer}`);
    },
  );

  it.each([
    ["", "todo", "feat: PJR-Z7GX"],
    ["  \n ", "unknown-type", "chore: PJR-Z7GX"],
  ])("never renders an empty title or type (%j, %s)", (title, type, subject) => {
    expect(registerProductMessage({ ...base, item: { ...base.item, title, type } })).toBe(
      `${subject}\n\n${trailer}`,
    );
  });

  it("keeps the subject unchanged for the first run", () => {
    expect(
      registerProductMessage({
        ...base,
        priorCommitCount: 0,
        repoConfig: { ...repo, commit_subject_template: "{type}({scope}): {title}" },
      }),
    ).toBe(`feat: Add feature\n\n${trailer}`);
  });

  it("distinguishes the subject of a rerun and keeps the trailer", () => {
    const first = registerProductMessage({ ...base, priorCommitCount: 0 });
    const second = registerProductMessage({ ...base, priorCommitCount: 1 });

    expect(second).toBe(`feat: Add feature (run 2)\n\n${trailer}`);
    expect(second).not.toBe(first);
  });

  it("clips the title instead of the run number of a long subject", () => {
    const subject = registerProductMessage({
      ...base,
      item: { ...base.item, title: "x".repeat(200) },
      priorCommitCount: 2,
    }).split("\n")[0];

    expect(subject).toHaveLength(100);
    expect(subject?.endsWith("… (run 3)")).toBe(true);
  });

  it("does not add a run number to merge messages", () => {
    expect(registerProductMessage({ ...base, kind: "merge", priorCommitCount: 3 })).toBe(
      defaultMerge,
    );
  });

  it("expands all variables, taking type and scope from the item", () => {
    expect(
      registerProductMessage({
        ...base,
        item: { ...base.item, commitType: "fix", commitScope: "api" },
        projectConfig: { commit_types: { todo: "docs" } },
        repoConfig: {
          ...repo,
          commit_subject_template:
            "{type}({scope}): {title} {id} {project} {topic} {branch} {target}",
        },
      }),
    ).toBe(
      "fix(api): Add feature PJR-Z7GX prj-0001 product-messages exec/prj-0001-PJR-Z7GX develop\n\n" +
        trailer,
    );
  });

  it("removes the scope parentheses and uses the repository type mapping", () => {
    expect(
      registerProductMessage({
        ...base,
        projectConfig: { commit_types: { todo: "docs" } },
        repoConfig: {
          ...repo,
          commit_types: { todo: "chore" },
          commit_subject_template: "{type}({scope}): {title}",
        },
      }),
    ).toBe(`chore: Add feature\n\n${trailer}`);
  });

  it("uses the project type mapping when no repository mapping exists", () => {
    expect(
      registerProductMessage({
        ...base,
        projectConfig: { commit_types: { todo: "docs" } },
        repoConfig: { ...repo, commit_subject_template: "{type}: {title}" },
      }),
    ).toBe(`docs: Add feature\n\n${trailer}`);
  });

  it("keeps the default merge independent of a configured commit template", () => {
    expect(
      registerProductMessage({
        ...base,
        kind: "merge",
        repoConfig: { ...repo, commit_subject_template: "{type}: {title}" },
      }),
    ).toBe(defaultMerge);
  });

  it("keeps a merge body and moves a supplied Refs trailer to the end exactly once", () => {
    expect(
      registerProductMessage({
        ...base,
        kind: "merge",
        repoConfig: {
          ...repo,
          merge_message_template:
            "Merge branch '{branch}' into {target}\n\nRefs: {project}:{id}\n\nTopic: {topic}",
        },
      }),
    ).toBe(
      `Merge branch 'exec/prj-0001-PJR-Z7GX' into develop\n\n\nTopic: product-messages\n\n${trailer}`,
    );
  });

  it.each(["commit", "merge"] as const)(
    "limits the %s subject to 100 characters and preserves Refs",
    (kind) => {
      const message = registerProductMessage({
        ...base,
        kind,
        item: { ...base.item, title: "x".repeat(150) },
        repoConfig: {
          ...repo,
          commit_subject_template: "{type}: {title}",
          merge_message_template: "{title}\n\nbody",
        },
      });
      expect(message.split("\n")[0]).toHaveLength(100);
      expect(message.split("\n")[0]).toMatch(/…$/);
      expect(message.endsWith(`\n\n${trailer}`)).toBe(true);
      if (kind === "merge") expect(message).toContain("\n\nbody\n\n");
    },
  );

  it("flattens commit subjects and does not re-expand placeholders in titles", () => {
    expect(
      registerProductMessage({
        ...base,
        item: { ...base.item, title: "Keep {unknown}\nand {id}" },
        repoConfig: { ...repo, commit_subject_template: "{type}:\n{title}" },
      }),
    ).toBe(`feat: Keep {unknown} and {id}\n\n${trailer}`);
  });

  it("rejects unknown variables at expansion as well as configuration validation", () => {
    expect(() =>
      registerProductMessage({
        ...base,
        repoConfig: { ...repo, commit_subject_template: "{unknown}" },
      }),
    ).toThrow("unknown variable {unknown}");
  });

  it("rejects a template that renders an empty subject when scope is absent", () => {
    expect(() =>
      registerProductMessage({
        ...base,
        repoConfig: { ...repo, commit_subject_template: "({scope})" },
      }),
    ).toThrow("empty subject");
  });

  it("uses the item ID when a topic filename is unavailable", () => {
    expect(
      registerProductMessage({
        ...base,
        ticketPath: undefined,
        repoConfig: { ...repo, commit_subject_template: "{topic}: {title}" },
      }),
    ).toBe(`pjr-z7gx: Add feature\n\n${trailer}`);
  });
});

// PJR-3KWM: executor の報告の本文は、commit_body のリポジトリの commit だけで 1 行目と Refs の間に入る。
describe("registerProductMessage commit body", () => {
  const bodyRepo = { ...repo, commit_subject_template: "{type}: {title}", commit_body: true };
  const body = "Explain why the feature is needed.\n\n- Add the feature";

  it("puts the body between the subject and the Refs trailer when enabled", () => {
    expect(registerProductMessage({ ...base, repoConfig: bodyRepo, body })).toBe(
      `feat: Add feature\n\n${body}\n\n${trailer}`,
    );
  });

  it("puts the body in by default (PJR-7VTQ) and leaves it out with commit_body: false", () => {
    expect(registerProductMessage({ ...base, body })).toBe(
      `feat: Add feature\n\n${body}\n\n${trailer}`,
    );
    expect(registerProductMessage({ ...base, repoConfig: repo, body })).toBe(
      `feat: Add feature\n\n${body}\n\n${trailer}`,
    );
    expect(
      registerProductMessage({ ...base, repoConfig: { ...repo, commit_body: false }, body }),
    ).toBe(`feat: Add feature\n\n${trailer}`);
  });

  it.each([undefined, "", "  \n\n", "Refs: prj-0001:PJR-Z7GX"])(
    "keeps the legacy shape when the executor wrote no usable body (%j)",
    (missing) => {
      expect(registerProductMessage({ ...base, repoConfig: bodyRepo, body: missing })).toBe(
        `feat: Add feature\n\n${trailer}`,
      );
    },
  );

  it("does not put the body into merge messages", () => {
    expect(registerProductMessage({ ...base, kind: "merge", repoConfig: bodyRepo, body })).toBe(
      defaultMerge,
    );
  });

  it("removes Refs lines from the body and leaves exactly one trailer at the end", () => {
    const message = registerProductMessage({
      ...base,
      repoConfig: bodyRepo,
      body: `Reason.\nRefs: other:PJR-0000\n${trailer}\n  refs: lower`,
      priorCommitCount: 1,
    });
    expect(message).toBe(`feat: Add feature (run 2)\n\nReason.\n\n${trailer}`);
    expect(message.match(/^Refs:/gmu)).toHaveLength(1);
  });

  it("keeps the body with the earlier subject template", () => {
    expect(
      registerProductMessage({
        ...base,
        repoConfig: { ...repo, commit_subject_template: "exec(register {id}): {title}" },
        body,
      }),
    ).toBe(`exec(register PJR-Z7GX): Add feature\n\n${body}\n\n${trailer}`);
  });
});

// PJR-AHZK: rerun_commit: fixup は流し直しの 1 行目を `fixup! <最初の commit の 1 行目>` にする。
describe("rerun_commit", () => {
  it("makes a fixup! subject, keeping the body and the trailer", () => {
    expect(
      registerProductMessage({
        ...base,
        repoConfig: { ...repo, commit_body: true, rerun_commit: "fixup" },
        priorCommitCount: 2,
        fixupOf: "feat: Add feature",
        body: "Reason.",
      }),
    ).toBe(`fixup! feat: Add feature\n\nReason.\n\n${trailer}`);
  });

  it("does not clip a long fixup! subject, so autosquash still matches it", () => {
    const subject = `feat: ${"x".repeat(95)}`;
    const message = registerProductMessage({ ...base, priorCommitCount: 1, fixupOf: subject });
    expect(message.split("\n")[0]).toBe(`fixup! ${subject}`);
  });

  it("does not use fixupOf for merge messages", () => {
    expect(registerProductMessage({ ...base, kind: "merge", fixupOf: "feat: Add feature" })).toBe(
      defaultMerge,
    );
  });

  it.each([
    [undefined, 0, "x", { shape: "first" }],
    [undefined, 1, "x", { shape: "numbered", priorCommitCount: 1 }],
    ["numbered", 1, "x", { shape: "numbered", priorCommitCount: 1 }],
    ["fixup", 0, null, { shape: "first" }],
    ["fixup", 2, "x", { shape: "fixup", priorCommitCount: 2, fixupOf: "x" }],
  ] as const)("plans %s with %i earlier commits", (rerun, count, firstSubject, expected) => {
    expect(
      planRerunCommit({
        repoConfig: rerun ? { rerun_commit: rerun } : {},
        priorCommitCount: count,
        firstSubject,
      }),
    ).toEqual(expected);
  });

  it("falls back to the numbered shape with a reason when the first commit is missing", () => {
    const plan = planRerunCommit({
      repoConfig: { rerun_commit: "fixup" },
      priorCommitCount: 1,
      firstSubject: null,
    });
    expect(plan).toMatchObject({ shape: "numbered", priorCommitCount: 1 });
    expect(plan.shape === "numbered" ? plan.fallbackReason : "").toContain("no first commit");
  });
});

describe("formatProductCommitBody", () => {
  it("trims trailing spaces, collapses blank runs, and drops leading and trailing blank lines", () => {
    expect(formatProductCommitBody("\n\n first  \r\n\r\n\r\n\tsecond\t\n\n")).toBe(
      " first\n\n  second",
    );
  });

  it("wraps long lines at spaces within the commitlint line length", () => {
    const words = Array.from({ length: 40 }, (_, index) => `word${index}`).join(" ");
    const lines = formatProductCommitBody(words).split("\n");
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(COMMIT_BODY_MAX_LINE_LENGTH);
    expect(lines.join(" ")).toBe(words);
  });

  it("hard-wraps text without spaces, such as Japanese, at the line length", () => {
    const text = "あ".repeat(250);
    const lines = formatProductCommitBody(text).split("\n");
    expect(lines.map((line) => line.length)).toEqual([100, 100, 50]);
  });

  it("aligns wrapped lines of a list item under its text", () => {
    const item = `- ${Array.from({ length: 30 }, () => "change").join(" ")}`;
    const lines = formatProductCommitBody(item).split("\n");
    expect(lines[0]?.startsWith("- change")).toBe(true);
    for (const line of lines.slice(1)) expect(line).toMatch(/^ {2}\S/u);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(COMMIT_BODY_MAX_LINE_LENGTH);
  });

  it("does not split a surrogate pair", () => {
    const lines = formatProductCommitBody("😀".repeat(60)).split("\n");
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(COMMIT_BODY_MAX_LINE_LENGTH);
      expect(line).not.toMatch(/[\ud800-\udbff]$/u);
    }
    expect(lines.join("")).toBe("😀".repeat(60));
  });

  it("returns an empty string when only Refs lines remain", () => {
    expect(formatProductCommitBody("Refs: prj-0001:PJR-Z7GX\n\n")).toBe("");
  });
});

describe("validateCommitMessageTemplate", () => {
  it.each(["{unknown}", "{title", "title}", "{{title}}", "{}", "", " ", null, false, 1, "a\0b"])(
    "rejects invalid template %j",
    (value) => {
      expect(
        validateCommitMessageTemplate(value, "repos[0].commit_subject_template").length,
      ).toBeGreaterThan(0);
    },
  );
});
