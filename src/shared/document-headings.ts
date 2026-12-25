// plan・result・review の文書の見出しの、日本語と英語の対応の表（PJR-3FVP）。見出しの語はここだけに持つ。
// - `docs/<locale>/specdojo/exec-templates` の雛形の見出しは、この表の語に従う
//   （tests/src/shared/document-headings.test.ts が確かめる）。雛形を訳すときは、先にここへ語を足す。
// - CLI が足す章の見出しもここから引く。
// - runner が文書を読むときは `documentHeadingPattern` を使い、設定によらずどの言語の見出しも受ける。
// 個票の見出しは src/register/ticket-headings.ts が持つ。
import { OUTPUT_LOCALES, type OutputLocale } from "./output-locale.js";

// i18n-exempt: 雛形と読み取りが共有する見出しの対応の表。言語ごとの文の表も、ここから見出しを引く。
export const DOCUMENT_HEADINGS = {
  // plan の章
  phasePurpose: { ja: "このフェーズで行うこと", en: "What to do in this phase" },
  taskPurpose: { ja: "このタスクで行うこと", en: "What to do in this task" },
  runPurpose: { ja: "このRunで行うこと", en: "What to do in this run" },
  jobRun: { ja: "job run", en: "Job run" },
  targetItem: { ja: "対象項目", en: "Target item" },
  targetDeliverable: { ja: "対象成果物", en: "Target deliverable" },
  targetDeliverableAndKata: { ja: "対象成果物と型", en: "Target deliverable and kata" },
  targetAndReferences: { ja: "対象と参照", en: "Target and references" },
  sourceAndEditTargets: {
    ja: "根拠となる成果物と編集対象",
    en: "Source deliverables and edit targets",
  },
  newKata: { ja: "新しく作る型", en: "New kata to create" },
  checkTargets: { ja: "確認対象", en: "What to check" },
  gradeResult: { ja: "評価結果", en: "Grade result" },
  doneCriteria: { ja: "完了条件", en: "Done criteria" },
  approach: { ja: "進め方", en: "Approach" },
  decisionSteps: { ja: "判断手順", en: "Decision steps" },
  reviewDecisionSteps: { ja: "review の判断手順", en: "Decision steps for the review" },
  completionSteps: { ja: "完了手順", en: "Completion steps" },
  failureConditions: { ja: "異常終了の条件", en: "When to exit with an error" },
  ownerRolePoints: {
    ja: "owner ロールとしての記述ポイント",
    en: "Points to write from the owner role",
  },
  implementationEvidence: { ja: "実装エビデンス", en: "Implementation evidence" },
  evidenceAndMissingDependencies: {
    ja: "実装エビデンスと未作成の依存",
    en: "Implementation evidence and missing dependencies",
  },
  evidenceRole: { ja: "根拠の位置づけ", en: "Role of the evidence" },
  completionGoals: { ja: "完了の狙い", en: "Completion goals" },
  finalQualityCheck: { ja: "仕上げの品質チェック", en: "Final quality check" },
  documentsToCheck: { ja: "対象の文書", en: "Documents to check" },
  conditionTable: { ja: "条件の表", en: "Condition table" },
  checkItems: { ja: "確かめること", en: "What to confirm" },
  fixOrLeave: { ja: "直すか、残すかの決め方", en: "How to decide whether to fix or leave" },
  resultRecord: { ja: "result への記録", en: "What to record in the result" },
  gradeFindings: {
    ja: "grade result から展開された finding",
    en: "Findings expanded from the grade result",
  },
  kataCauseFindings: {
    ja: "成果物から届いた Kata が原因の finding",
    en: "Findings from deliverables whose cause is the kata",
  },
  readyExample: {
    ja: "同種の ready 文書を手本にする",
    en: "Follow a ready document of the same kind",
  },
  existingWork: {
    ja: "既存物の評価と作り直しの判断",
    en: "Evaluate existing work and decide whether to rebuild it",
  },
  existingText: { ja: "既存記述の扱い", en: "How to treat existing text" },
  rationaleRecord: { ja: "判断根拠の記録", en: "Record the rationale" },
  insufficientRevisionBasis: {
    ja: "見直しの根拠が不足する場合",
    en: "When there is not enough basis for a revision",
  },
  missingRecipe: {
    ja: "recipe が存在しない・内容が薄い場合",
    en: "When the recipe is missing or thin",
  },
  missingKata: {
    ja: "必要な型が存在しない・内容が薄い場合",
    en: "When a required kata is missing or thin",
  },
  referenceScope: { ja: "参照範囲", en: "Reference scope" },
  draftPermission: {
    ja: "調査・下書きと具体化の許可",
    en: "Permission to research, draft, and make details concrete",
  },
  noUnfoundedDetail: {
    ja: "根拠のない具体化の禁止",
    en: "Do not make details concrete without a basis",
  },
  commonConventions: {
    ja: "共通: 記法・成果物規約",
    en: "Common: notation and deliverable conventions",
  },
  editConventions: {
    ja: "edit: 成果物の編集規約",
    en: "edit: conventions for editing deliverables",
  },

  // CLI が plan に足す章
  ticketInput: { ja: "個票の入力（前提）", en: "Ticket inputs (premises)" },
  ticketConditions: { ja: "個票の追加完了条件", en: "Additional done criteria of the ticket" },
  autopilotConstraints: { ja: "夜間 autopilot の制約", en: "Constraints of the night autopilot" },
  projectContext: { ja: "プロジェクトコンテキスト", en: "Project context" },
  finalizeChecklist: { ja: "人による確定のチェック表", en: "Checklist for a person to finalize" },
  planningUnit: { ja: "作業単位と既存カタログ", en: "Unit of work and existing catalogs" },
  planningKata: { ja: "参照する型", en: "Kata to follow" },
  catalogPlanning: {
    ja: "判定・生成手順と完了条件",
    en: "Assessment and generation steps, and done criteria",
  },
  strategyPlanning: {
    ja: "scope・intent の宣言と完了条件",
    en: "Declaration of scope and intent, and done criteria",
  },
  jobCommand: { ja: "決定論的コマンド", en: "Deterministic command" },
  scopeWaits: { ja: "変更範囲による実行待ち", en: "Waits caused by the change scope" },
  resumeNotes: { ja: "再開の指示", en: "Resume instructions" },
  resumedGrade: {
    ja: "再開の前に runner が確認した評価結果",
    en: "Grade result checked by the runner before the resume",
  },
  embeddedReferences: { ja: "参照先の本文", en: "Content of the referenced files" },

  // result・review result の章
  work: { ja: "実施内容", en: "Work done" },
  changedFiles: { ja: "変更ファイル", en: "Changed files" },
  handoff: { ja: "申し送り", en: "Handoff" },
  approachWithKata: { ja: "進め方と型の適用", en: "Approach and use of kata" },
  condenseRecords: { ja: "修正・保持の記録", en: "Records of changes and kept text" },
  consolidated: {
    ja: "正本へ集約した記述",
    en: "Text consolidated into the source of truth",
  },
  replacedDuplicates: {
    ja: "要約・参照へ置き換えた重複",
    en: "Duplicates replaced with a summary or a reference",
  },
  keptDuplicates: { ja: "意図的に残した重複", en: "Duplicates kept on purpose" },
  preservationCheck: { ja: "維持確認", en: "Check that nothing was lost" },
  fixedInconsistencies: { ja: "直した食い違い", en: "Inconsistencies fixed" },
  outOfScopeFixes: { ja: "対象外の文書で直すもの", en: "Fixes needed in other documents" },
  questionCandidates: { ja: "question に上げる候補", en: "Candidates for a question" },
  unverifiedScope: { ja: "確かめられなかった範囲", en: "Scope that could not be checked" },
  finalizeBasis: { ja: "実施基準", en: "Basis of the work" },
  confirmationChecklist: { ja: "確認チェックリスト", en: "Confirmation checklist" },
  kataCheck: { ja: "型の確認", en: "Kata check" },
  finalizeTargets: { ja: "確定対象", en: "Targets to finalize" },
  finalizeDecision: { ja: "確定判断", en: "Finalization decision" },
  remarks: { ja: "備考", en: "Remarks" },
  gradeCheck: { ja: "評価結果の確認", en: "Grade result check" },
  rationale: { ja: "判断根拠", en: "Rationale" },
  improvements: {
    ja: "未充足事項・改善指示",
    en: "Unmet items and improvement instructions",
  },
  approachCheck: { ja: "approach に応じた確認", en: "Checks for the approach" },
  decision: { ja: "decision", en: "decision" },
  traceability: { ja: "トレーサビリティ", en: "Traceability" },
  rootNewFiles: { ja: "最上位に追加したファイル", en: "Files added at the repository root" },
  protection: {
    ja: "保護機構による block の申し送り",
    en: "Handoff of a block by the protection mechanism",
  },
} as const satisfies Record<string, Readonly<Record<OutputLocale, string>>>;

export type DocumentHeadingKey = keyof typeof DOCUMENT_HEADINGS;

export function documentHeading(key: DocumentHeadingKey, locale: OutputLocale): string {
  return DOCUMENT_HEADINGS[key][locale];
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/gu, "\\$&");
}

/** Regular expression source that matches any of the headings in every language. */
export function documentHeadingPattern(...keys: DocumentHeadingKey[]): string {
  const names = keys.flatMap((key) =>
    OUTPUT_LOCALES.map((locale) => escapeRegExp(DOCUMENT_HEADINGS[key][locale])),
  );
  return `(?:${[...new Set(names)].join("|")})`;
}
