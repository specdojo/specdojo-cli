// 見張り（`orchestrator watch-scan`）が見つけた止まりを、理由の種類に分ける規則。
// 手当て（PJR-3M4M）と診断（PJR-YNQG）は、ここで決めた種類と詳細を入口にする。
import type { OutputLocale } from "../shared/output-locale.js";
import { execTranslator } from "./messages/index.js";

export type StallTargetKind = "schedule-task" | "register-item" | "queue";

export type StallCategory =
  | "usage_limit"
  | "load_timeout"
  | "needs_target_sync"
  | "needs_decision"
  | "interrupted"
  | "unknown";

/** 分類の材料の 1 つ。`source` は repository 相対のパス、または記録の種類を表す名前。 */
export type StallText = { source: string; text: string };

export type StallObservation = {
  kind: StallTargetKind;
  id: string;
  /** 止まって見える状態（`blocked`・`doing`・`waiting`・`review`・`stopped` など）。 */
  state: string;
  /** その状態に入った記録の時刻。同じ止まりを見分ける鍵に使う。 */
  since: string;
  actor?: string;
  /** 状態に入った記録の文言。分類ではログより先に見る。 */
  message?: StallText;
  /** event の meta の値（`limit_kind` など）。 */
  meta?: Record<string, string>;
  /** run のログなど、message で分けられないときに見る材料。 */
  logs: StallText[];
  /** 実行中のロックがなく、更新が `--stale-after` より古い実行中の状態。 */
  interrupted?: boolean;
  /** pipeline の段も limit の印も持たない block（人やオーケストレーターが手で止めたもの）。 */
  manual?: boolean;
};

export type StallBasis = { source: string; excerpt: string };

export type StallClassification = {
  category: StallCategory;
  detail: string;
  basis: StallBasis;
  nextAction: string;
};

/** 次にすべきことの文の鍵。見張りの記録に残した文を、報告の言語で書き直すときの候補にも使う。 */
export const NEXT_ACTION_KEYS = [
  "watch.next.usageLimit",
  "watch.next.loadTimeout",
  "watch.next.targetSync",
  "watch.next.protectedConfig",
  "watch.next.gitState",
  "watch.next.outOfCommitScope",
  "watch.next.kataRule",
  "watch.next.mergeConflict",
  "watch.next.targetDirty",
  "watch.next.executorIncomplete",
  "watch.next.validationFailure",
  "watch.next.interrupted",
  "watch.next.reviewPending",
  "watch.next.manualBlock",
  "watch.next.queueStepFailed",
  "watch.next.unknown",
] as const;
type NextActionKey = (typeof NEXT_ACTION_KEYS)[number];

type Classified = Omit<StallClassification, "nextAction"> & { nextAction: NextActionKey };

type Rule = {
  category: StallCategory;
  detail: string;
  pattern: RegExp;
  nextAction: NextActionKey;
  /** run のログには当てない。テストの名前や出力の文言で誤って分けないため。 */
  messageOnly?: boolean;
};

const USAGE_LIMIT_KINDS = new Set(["rate_limit", "session_limit", "quota_exhausted"]);
const LOAD_LIMIT_KINDS = new Set(["overloaded", "timeout", "oom"]);
const EXCERPT_MAX_LENGTH = 200;

// 理由が具体的に分かる規則。上の規則ほど優先する。判断が要るもの・統合先の同期を、
// 負荷の時間切れより先に置く。両方が出ていれば、流し直しで直らない方を採って止めたままにする。
const SPECIFIC_RULES: readonly Rule[] = [
  {
    category: "usage_limit",
    detail: "usage_limit",
    pattern:
      /\b(?:rate_limit|session_limit|quota_exhausted) reached\b|rate limit reached|usage limit|\b5-hour limit\b|\bsession limit\b|RESOURCE_EXHAUSTED|too many requests/iu,
    nextAction: "watch.next.usageLimit",
    messageOnly: true,
  },
  {
    category: "needs_decision",
    detail: "protected_config",
    pattern: /agent-config-write|protected configuration changes/iu,
    nextAction: "watch.next.protectedConfig",
  },
  {
    category: "needs_decision",
    detail: "git_state",
    pattern: /agent-git-state-write|Git state changes detected/iu,
    nextAction: "watch.next.gitState",
  },
  {
    category: "needs_decision",
    detail: "out_of_commit_scope",
    pattern:
      /commit-scope: (?:skipped non-target changes|integration blocked|commit blocked)|\buncommitted=\d+|not committable/iu,
    nextAction: "watch.next.outOfCommitScope",
  },
  {
    category: "needs_decision",
    detail: "kata_rule",
    pattern:
      /sidebar kata menus|covers all non-deprecated rulebooks|enum coverage|catalog-validate: ERROR/iu,
    nextAction: "watch.next.kataRule",
  },
  {
    category: "needs_decision",
    detail: "merge_conflict",
    pattern: /\bCONFLICT \(|Merge conflict in/u,
    nextAction: "watch.next.mergeConflict",
  },
  {
    category: "needs_decision",
    detail: "integration_target_dirty",
    pattern: /Staged changes in integration target/iu,
    nextAction: "watch.next.targetDirty",
  },
  {
    category: "needs_target_sync",
    detail: "target_ahead",
    pattern:
      /unknown option '--|unknown command '|non-fast-forward|is behind|not up to date with|needs? (?:a )?rebase/iu,
    nextAction: "watch.next.targetSync",
  },
  {
    category: "load_timeout",
    detail: "load_timeout",
    pattern: /^timed out: yes$|Test timed out in \d+ ?ms|Hook timed out in \d+ ?ms/mu,
    nextAction: "watch.next.loadTimeout",
  },
  {
    category: "load_timeout",
    detail: "load_timeout",
    pattern: /\bETIMEDOUT\b|overloaded|over capacity/iu,
    nextAction: "watch.next.loadTimeout",
    messageOnly: true,
  },
  {
    category: "load_timeout",
    detail: "git_index_lock",
    pattern: /index\.lock/u,
    nextAction: "watch.next.loadTimeout",
  },
];

// 種類までは分からないが、どの段で止まったかは分かる文言。具体的な規則がどの材料にも
// 当たらなかったときだけ使い、記録を読んで決める「判断が要るもの」に入れる。
const GENERIC_RULES: readonly Rule[] = [
  {
    category: "needs_decision",
    detail: "executor_incomplete",
    pattern: /executor reported incomplete|result is incomplete/iu,
    nextAction: "watch.next.executorIncomplete",
  },
  {
    category: "needs_decision",
    detail: "validation_failure",
    pattern:
      /parent validation failed|executor validation failed|reporter output invalid|reporter result rendering failed|git commit failed/iu,
    nextAction: "watch.next.validationFailure",
  },
];

function excerptOf(text: string, match: RegExpExecArray): string {
  const start = text.lastIndexOf("\n", match.index) + 1;
  const endIndex = text.indexOf("\n", match.index + match[0].length);
  const line = text.slice(start, endIndex === -1 ? undefined : endIndex).trim();
  return line.length > EXCERPT_MAX_LENGTH ? `${line.slice(0, EXCERPT_MAX_LENGTH)}…` : line;
}

function matchRule(rule: Rule, text: StallText): Classified | undefined {
  const match = rule.pattern.exec(text.text);
  if (!match) return undefined;
  return {
    category: rule.category,
    detail: rule.detail,
    basis: { source: text.source, excerpt: excerptOf(text.text, match) },
    nextAction: rule.nextAction,
  };
}

/**
 * 状態に入った記録の文言を先に見て、当たらなければ run のログを見る。文言は 1 つの理由を
 * 述べるので文言ごとに最初の規則を採り、ログはどのファイルに出たかより規則の順を優先する
 * （判断が要る失敗と時間切れが別のログに出ていれば、判断が要る方を採る）。
 */
function firstMatch(
  rules: readonly Rule[],
  messages: readonly StallText[],
  logs: readonly StallText[],
): Classified | undefined {
  for (const text of messages) {
    for (const rule of rules) {
      const matched = matchRule(rule, text);
      if (matched) return matched;
    }
  }
  for (const rule of rules) {
    if (rule.messageOnly) continue;
    for (const text of logs) {
      const matched = matchRule(rule, text);
      if (matched) return matched;
    }
  }
  return undefined;
}

function fromLimitMeta(observation: StallObservation): Classified | undefined {
  const kind = observation.meta?.limit_kind;
  if (!kind) return undefined;
  const resumeAt = observation.meta?.limit_resume_at;
  const basis = {
    source: observation.message?.source ?? "event meta",
    excerpt: `limit_kind=${kind}${resumeAt ? ` limit_resume_at=${resumeAt}` : ""}`,
  };
  if (USAGE_LIMIT_KINDS.has(kind)) {
    return { category: "usage_limit", detail: kind, basis, nextAction: "watch.next.usageLimit" };
  }
  if (LOAD_LIMIT_KINDS.has(kind)) {
    return { category: "load_timeout", detail: kind, basis, nextAction: "watch.next.loadTimeout" };
  }
  return undefined;
}

/**
 * 止まりを理由の種類に分ける。見る順は、limit の meta、状態に入った記録の文言、run のログ。
 * 具体的な規則がどれにも当たらなければ、段だけ分かる規則、最後に `unknown` とする。
 */
export function classifyStall(
  observation: StallObservation,
  locale?: OutputLocale,
): StallClassification {
  const classified = classify(observation);
  return { ...classified, nextAction: execTranslator(locale)(classified.nextAction) };
}

function classify(observation: StallObservation): Classified {
  if (observation.interrupted) {
    return {
      category: "interrupted",
      detail: `stale_${observation.state}`,
      basis: {
        source: observation.message?.source ?? observation.kind,
        excerpt: `state=${observation.state} since=${observation.since}`,
      },
      nextAction: "watch.next.interrupted",
    };
  }
  if (observation.kind === "register-item" && observation.state === "review") {
    return {
      category: "needs_decision",
      detail: "review_pending",
      basis: {
        source: observation.message?.source ?? "register event",
        excerpt: observation.message?.text.split("\n")[0]?.trim() || "status=review",
      },
      nextAction: "watch.next.reviewPending",
    };
  }
  const messages = observation.message ? [observation.message] : [];
  const classified =
    fromLimitMeta(observation) ??
    firstMatch(SPECIFIC_RULES, messages, observation.logs) ??
    firstMatch(GENERIC_RULES, messages, observation.logs);
  if (classified) return classified;
  const fallbackBasis = {
    source: observation.message?.source ?? observation.kind,
    excerpt: observation.message?.text.split("\n")[0]?.trim().slice(0, EXCERPT_MAX_LENGTH) || "-",
  };
  if (observation.manual) {
    return {
      category: "needs_decision",
      detail: "manual_block",
      basis: fallbackBasis,
      nextAction: "watch.next.manualBlock",
    };
  }
  if (observation.kind === "queue" && observation.state === "stopped") {
    return {
      category: "needs_decision",
      detail: "queue_step_failed",
      basis: fallbackBasis,
      nextAction: "watch.next.queueStepFailed",
    };
  }
  return {
    category: "unknown",
    detail: "unknown",
    basis: {
      source: observation.message?.source ?? observation.kind,
      excerpt: observation.message?.text.split("\n")[0]?.trim().slice(0, EXCERPT_MAX_LENGTH) || "-",
    },
    nextAction: "watch.next.unknown",
  };
}

export function stallCategoryLabel(category: StallCategory, locale?: OutputLocale): string {
  return execTranslator(locale)(`watch.category.${category}`);
}
