import { describe, expect, it } from "vitest";
import {
  formatBeforeUpdateNotices,
  noticeBatchItem,
  type Notice,
  type NoticeProject,
} from "../../../src/notice/notice.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";
import { dump } from "../../../src/shared/yaml.js";

const GOLDEN = "../../fixtures/notice-locale";
const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u;

// お知らせの本文は訳さないため ASCII にし、CLI が付ける文だけを比べる。段の形はひととおり通す。
const NOTICE: Notice = {
  id: "sample-move",
  title: "Move the old directory",
  versions: { min: "0.14.0" },
  applies_when: { any: [{ path_exists: "old" }] },
  summary: "Records remain for {project_id}.",
  steps: [
    "Check a | b.",
    {
      when: "before_install",
      version: "installed",
      description: "Take the branch in.",
      run: ["register", "branch-merge", "--project", "{project_id}"],
    },
    { when: "after_install", version: "target", run: ["register", "build"] },
    {
      when: "before_install",
      description: "Rewrite the settings.",
      edit_config: [
        { require_missing: { key: "new.key", message: "exists" } },
        { move: { from: "old.key", to: "new.key" } },
        { copy: { from: "a.key", to: "b.key" } },
        { delete: "c.key" },
      ],
    },
    { when: "before_install", manual: "Commit the change." },
    { when: "after_install", manual: "Restart the agent." },
  ],
  verification: ["`exec validate --project {project_id}` passes."],
  todo: { title: "Move the old directory", done_criteria: ["Commit the result."] },
} as Notice;

const PROJECT: NoticeProject = {
  repoRoot: "/repo",
  projectId: "prj-0001",
  project: { base_path: "docs/prj-0001", execution_path: "execution" },
};

function renderAll(locale?: OutputLocale): string {
  return [
    dump(noticeBatchItem(NOTICE, PROJECT, "0.14.0", locale), { lineWidth: -1 }),
    formatBeforeUpdateNotices([{ project: PROJECT, notice: NOTICE }], "0.13.0", "0.14.0", locale),
  ].join("\n");
}

// ja.snap は、文を表へ移す前の実装で作った。日本語の文面を意図して変えるとき以外は作り直さない。
describe("notice language", () => {
  it("keeps the Japanese output", async () => {
    await expect(renderAll()).toMatchFileSnapshot(`${GOLDEN}/ja.snap`);
  });

  it("leaves no Japanese in English", async () => {
    const output = renderAll("en");

    expect(output.split("\n").filter((line) => JAPANESE_RE.test(line))).toEqual([]);
    expect(output).toContain("Done criteria: |");
    await expect(output).toMatchFileSnapshot(`${GOLDEN}/en.snap`);
  });
});
