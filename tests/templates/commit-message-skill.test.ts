import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { withProductCommitSubjectPrompt } from "../../src/exec/product-commit-subject.js";
import { productCommitBodyPromptSection } from "../../src/exec/task-repos.js";

const SKILL = "templates/agent-skills/specdojo-commit-message/SKILL.md";

// executor への指示と skill の同じ決まりの対。どちらかの文を変えると落ちる。
// 落ちたら、もう一方の文も同じ意味に直してから、この表を合わせる。
const SUBJECT_RULES: [prompt: string, skill: string][] = [
  ["states what this run actually changed", "この commit で変えたことを書く"],
  ["Write only the description.", "`commit_subjects` には要約だけを書く"],
  ["within 70 characters and do not end it with a period", "70 文字以内を目安"],
  ["do not know this project's task tracking", "題名と本文に、登録簿の ID、個票・plan・result"],
  ["Use the language given for the repository", "直近の commit に"],
  [
    "a commit hook may reject another form",
    "commitlint の設定、`CONTRIBUTING.md`）があれば、この skill より優先する",
  ],
];
const BODY_RULES: [prompt: string, skill: string][] = [
  ["Explain why the change was needed", "なぜ変えたかを先に書き"],
  ["If you rejected an alternative", "別の案を採らなかったときは"],
  ["do not write a `Refs:` line", "executor は書かない（runner が足す）"],
  ["Use the language given for the repository", "直近の commit に"],
  ["lines up to 100 characters", "1 行は 100 文字以内にし"],
  ["Do not repeat the subject line", "題名を繰り返さない"],
];
// 書き方でなく報告欄の形の指示。skill には書かない。
const REPORT_FORMAT = "- Omit the entry for a repository you did not change.";

const RERUN_RULE = ["do not reuse an earlier subject", "前と同じ題名を使わない"] as const;

const subjectPrompt = withProductCommitSubjectPrompt("", [
  { name: "app", previousSubjects: ["feat: a"] },
]);
const bodyPrompt = productCommitBodyPromptSection([{ name: "app" }]);

describe("specdojo-commit-message skill and the executor prompt", () => {
  const skill = readFileSync(SKILL, "utf8");

  it.each([
    ["subject", subjectPrompt, SUBJECT_RULES],
    ["body", bodyPrompt, BODY_RULES],
  ] as const)("states the same %s rules", (_kind, prompt, rules) => {
    for (const [inPrompt, inSkill] of rules) {
      expect(prompt).toContain(inPrompt);
      expect(skill).toContain(inSkill);
    }
    const uncovered = prompt
      .split("\n")
      .filter((line) => line.startsWith("- ") && !line.startsWith(REPORT_FORMAT))
      .filter((line) => !rules.some(([inPrompt]) => line.includes(inPrompt)));
    expect(uncovered).toEqual([]);
  });

  it("states the same rule for reruns", () => {
    expect(subjectPrompt).toContain(RERUN_RULE[0]);
    expect(skill).toContain(RERUN_RULE[1]);
  });
});
