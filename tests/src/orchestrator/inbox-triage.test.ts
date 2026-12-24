import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { load } from "js-yaml";
import { parseRoutineDoc } from "../../../src/routine/definition.js";
import {
  buildInboxTriagePrompt,
  parseInboxTriageProposal,
  pathsChangedByAgent,
  resolveInboxTriageAgent,
} from "../../../src/orchestrator/inbox-triage.js";
import type { MemberRoster } from "../../../src/shared/specdojo-config.js";
import type { RegisterInboxEntry } from "../../../src/register/inbox.js";

// 受信箱の仕分け（PJR-H9JD）: agent の案のうち、許す操作（question・handoff の起票と優先度の案）
// だけを通し、人に残す操作（autopilot・状態遷移・成果物と src の変更）をコマンドの側で拒否する。

const wrap = (value: unknown): string =>
  `考えた結果です。\n<inbox-triage>${JSON.stringify(value)}</inbox-triage>\n`;

const valid = {
  id: "PJR-AB12",
  priority_proposal: "high",
  note: "受け手の作業が止まっている",
  questions: [{ title: "期限を確かめる", description: "12/17 で足りるか" }],
  handoffs: [],
};

function rejected(value: unknown): string {
  const result = parseInboxTriageProposal(wrap(value), "PJR-AB12");
  if (result.ok) throw new Error("expected the proposal to be rejected");
  return result.reason;
}

describe("parseInboxTriageProposal", () => {
  it("許す操作だけの案を読む", () => {
    expect(parseInboxTriageProposal(wrap(valid), "PJR-AB12")).toEqual({
      ok: true,
      proposal: {
        id: "PJR-AB12",
        priorityProposal: "high",
        note: "受け手の作業が止まっている",
        questions: [{ title: "期限を確かめる", description: "12/17 で足りるか" }],
        handoffs: [],
      },
    });
  });

  it("最後の <inbox-triage> を読み、優先度の案は省ける", () => {
    const output = `${wrap({ ...valid, note: "古い案" })}${wrap({ id: "PJR-AB12", note: "新しい案" })}`;
    expect(parseInboxTriageProposal(output, "PJR-AB12")).toEqual({
      ok: true,
      proposal: { id: "PJR-AB12", note: "新しい案", questions: [], handoffs: [] },
    });
  });

  it("autopilot の付与を拒否する", () => {
    expect(rejected({ ...valid, autopilot: "approved" })).toContain("autopilot の付与は人に残す");
  });

  it("状態遷移（close など）と priority そのものの変更を拒否する", () => {
    for (const key of ["status", "close", "transition", "reopen", "priority"]) {
      expect(rejected({ ...valid, [key]: "done" })).toContain(
        "状態遷移・priority の変更は人に残す",
      );
    }
  });

  it("成果物と src の変更・コマンドの実行を拒否する", () => {
    for (const key of ["edits", "files", "src", "patch", "commands", "exec"]) {
      expect(rejected({ ...valid, [key]: [{ path: "src/index.ts" }] })).toContain(
        "成果物と src の変更・コマンドの実行は許さない",
      );
    }
  });

  it("起票する項目の中に紛れた人に残す操作や知らない項目も拒否する", () => {
    expect(
      rejected({ ...valid, questions: [{ title: "t", description: "d", autopilot: "approved" }] }),
    ).toContain("questions[0].autopilot は autopilot の付与は人に残す");
    expect(
      rejected({ ...valid, handoffs: [{ title: "t", description: "d", type: "todo" }] }),
    ).toContain("handoffs[0].type is not an allowed field");
    expect(rejected({ ...valid, labels: ["x"] })).toContain("labels is not an allowed operation");
  });

  it("別の項目の案・不正な優先度・多すぎる起票・理由の無い案を拒否する", () => {
    expect(rejected({ ...valid, id: "PJR-CD34" })).toContain("not PJR-AB12");
    expect(rejected({ ...valid, priority_proposal: "urgent" })).toContain("priority_proposal");
    const four = Array.from({ length: 4 }, (_, index) => ({
      title: `t${index}`,
      description: "d",
    }));
    expect(rejected({ ...valid, questions: four })).toContain("at most 3");
    expect(rejected({ ...valid, note: " " })).toContain("note must be");
    expect(rejected({ ...valid, questions: [{ title: "a\nb", description: "d" }] })).toContain(
      "one line",
    );
  });

  it("<inbox-triage> が無い出力や壊れた JSON を拒否する", () => {
    expect(parseInboxTriageProposal("案はありません", "PJR-AB12")).toEqual({
      ok: false,
      reason: "no <inbox-triage> block in the agent output",
    });
    const broken = parseInboxTriageProposal("<inbox-triage>{</inbox-triage>", "PJR-AB12");
    expect(broken.ok).toBe(false);
  });
});

describe("pathsChangedByAgent", () => {
  it("agent の実行中に新たに変わったパスだけを返す", () => {
    expect(pathsChangedByAgent(["docs/a.md"], ["docs/a.md", "src/index.ts", "docs/b.md"])).toEqual([
      "src/index.ts",
      "docs/b.md",
    ]);
    expect(pathsChangedByAgent(["docs/a.md"], ["docs/a.md"])).toEqual([]);
  });
});

describe("resolveInboxTriageAgent", () => {
  const roster: MemberRoster = {
    version: 1,
    members: [
      { nickname: "po", display_name: "PO", email: null, roles: [], type: "human" },
      {
        nickname: "reviewer",
        display_name: "R",
        email: null,
        roles: [],
        type: "agent",
        mode: "review",
      },
      {
        nickname: "editor",
        display_name: "E",
        email: null,
        roles: [],
        type: "agent",
        mode: "edit",
      },
      {
        nickname: "off",
        display_name: "O",
        email: null,
        roles: [],
        type: "agent",
        mode: "review",
        disabled: true,
      },
    ],
  };

  it("読み取り専用（mode: review）の agent だけを許す", () => {
    expect(resolveInboxTriageAgent(roster, "reviewer").nickname).toBe("reviewer");
    expect(() => resolveInboxTriageAgent(roster, "editor")).toThrow(/mode: review/u);
    expect(() => resolveInboxTriageAgent(roster, "po")).toThrow(/must be an agent/u);
    expect(() => resolveInboxTriageAgent(roster, "off")).toThrow(/disabled/u);
    expect(() => resolveInboxTriageAgent(null, "reviewer")).toThrow(/must be an agent/u);
  });
});

describe("配布する routine の例", () => {
  it("specdojo action で inbox-triage を起こし、既定では止めてある", () => {
    const fileName = "rtn-orchestrator-inbox-triage.yaml";
    const raw = load(readFileSync(join("templates/routines", fileName), "utf8"));
    const { doc, errors } = parseRoutineDoc(raw, fileName);
    expect(errors).toEqual([]);
    expect(doc).toMatchObject({
      enabled: false,
      action: { kind: "specdojo", args: expect.arrayContaining(["orchestrator", "inbox-triage"]) },
    });
  });
});

describe("buildInboxTriagePrompt", () => {
  it("許す操作と人に残す操作、案の形を agent に伝える", () => {
    const entry = {
      view: { id: "PJR-AB12", item: {}, source: "ticket" },
      origins: ["prj-0002"],
    } as unknown as RegisterInboxEntry;
    const prompt = buildInboxTriagePrompt(entry, "# PJR-AB12 本文");
    expect(prompt).toContain("prj-0002");
    expect(prompt).toContain("autopilot の付与、状態遷移");
    expect(prompt).toContain('<inbox-triage>{"id":"PJR-AB12"');
    expect(prompt).toContain("<ticket>\n# PJR-AB12 本文\n</ticket>");

    const english = buildInboxTriagePrompt(entry, "# PJR-AB12 Body", "en");
    expect(english).not.toMatch(/[\u3000-\u30ff\u3400-\u9fff]/u);
    expect(english).not.toMatch(/\{(?:origins|id|open|close|max)\}/);
    const example = /<inbox-triage>(\{.*\})<\/inbox-triage>/.exec(english)![1]!;
    expect(parseInboxTriageProposal(`<inbox-triage>${example}</inbox-triage>`, "PJR-AB12").ok).toBe(
      true,
    );
  });
});
