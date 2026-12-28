import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { generateSpecTrace } from "../../../src/trace/specs-generate.js";

const docsRoot = path.resolve(import.meta.dirname, "../../../docs/ja/specdojo");
const configPath = "docs/ja/specs/trace/trc-requirements-to-specs.yaml";

// コマンドリファレンスの設定の例が読む要求文書と仕様の文書。
const requirementDocument = `---
specdojo:
  id: req-2026-r1
  type: project
  status: ready
---

# 要求一覧

| ID      | 要求                             |
| ------- | -------------------------------- |
| REQ-001 | レジ会計を 90 秒以内で完了する   |
| REQ-002 | 在庫引当をリアルタイムで更新する |
| REQ-003 | キャンペーン値引きを適用する     |
| REQ-004 | 監査証跡を 7 年保持する          |
| REQ-101 | 仕入れの提案を出す               |
| REQ-102 | 売れ筋を分析する                 |
`;

const specDocuments: Array<[id: string, directory: string, status: string, body: string]> = [
  ["bes-pos-operation", "sales", "ready", "`@req:req-2026-r1:REQ-001`"],
  ["sf-pos-checkout", "sales", "ready", "`@req:req-2026-r1:REQ-001`"],
  ["bes-stock-allocation", "sales", "ready", "`@req:req-2026-r1:REQ-002`"],
  ["ifx-msg-stock", "sales", "draft", "`@req:req-2026-r1:REQ-002`\n\n_UNDECIDED_: 再送条件"],
  ["sf-discount-apply", "sales", "ready", "`@req:req-2026-r1:REQ-003`"],
  ["bes-product-master", "sales", "draft", "商品マスタ"],
  ["bes-audit-log", "common", "draft", "監査ログ"],
];

describe("trc-requirements-to-specs-sample", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "specdojo-trace-sample-"));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  async function write(relative: string, content: string): Promise<void> {
    const target = path.join(root, relative);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content, "utf8");
  }

  it("matches the document generated from the config example in the command reference", async () => {
    const reference = await readFile(
      path.join(docsRoot, "references", "command-reference-deliverables.md"),
      "utf8",
    );
    const section = reference.slice(reference.indexOf("### 6.1. trace specs"));
    const config = /```yaml\r?\n([\s\S]*?)```/.exec(section)?.[1] ?? "";
    await write(configPath, config);
    await write("docs/ja/specs/req-2026-r1.md", requirementDocument);
    for (const [id, directory, status, body] of specDocuments) {
      const relations = body.includes("@req:")
        ? "  relations:\n    satisfies:\n      - req-2026-r1\n"
        : "";
      await write(
        `docs/ja/specs/${directory}/${id}.md`,
        `---\nspecdojo:\n  id: ${id}\n  type: spec\n  status: ${status}\n${relations}---\n\n# ${id}\n\n${body}\n`,
      );
    }

    const outcome = await generateSpecTrace({ root, configPath, check: true, failOn: [] });

    const sample = await readFile(
      path.join(docsRoot, "samples", "trc-requirements-to-specs-sample.md"),
      "utf8",
    );
    // sample の `id` と `status` は型としての値（`status` は型の確定で変わる）で、生成の結果とは別に決まる。
    const sampleStatus = /^ {2}status: (?:draft|ready)$/m.exec(sample)?.[0] ?? "";
    expect(sampleStatus).not.toBe("");
    expect(
      outcome.content
        .replace(
          "id: trc-requirements-to-specs\n",
          "id: specdojo:trc-requirements-to-specs-sample\n",
        )
        .replace(/^ {2}status: draft$/m, sampleStatus),
    ).toBe(sample.replace(/\r\n/g, "\n"));
  });
});
