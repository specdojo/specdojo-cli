import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../shared/output-locale.js";
import { REGISTER_COMMIT_LINE_MAX, truncateCommitText } from "./commit-message.js";
import type { RegisterEventChange } from "./events.js";
import { registerTranslator } from "./messages/index.js";

// `register update --commit` の既定の題名。`update <題名>` では同じ項目の commit が区別できないため、
// 変えた章と欄の名前を題名より前に置き、長いときは題名の側から切る。

/** 名前を並べるときに、後ろの項目の題へ残す長さ。 */
const TITLE_ROOM = 20;

/** 変えた章の名前に続けて、変えた欄の名前を返す。同じ名前（概要の章と欄など）は 1 つにする。 */
export function registerUpdatedNames(
  sections: readonly string[],
  changes: readonly RegisterEventChange[],
  locale: OutputLocale = DEFAULT_OUTPUT_LOCALE,
): string[] {
  const translate = registerTranslator(locale);
  // `section` の差分は行や追記の説明なので、章の名前は `sections` から取る。
  const fields = changes.flatMap(({ field }) =>
    field === "section" ? [] : [translate(`commit.field.${field}`)],
  );
  return [...new Set([...sections, ...fields])];
}

// 全部が入らなければ後ろから省いて件数を書く。先頭の 1 つも入らなければ、その名前を切る。
function fitNames(names: readonly string[], room: number, locale: OutputLocale): string {
  const translate = registerTranslator(locale);
  const shown = (first: readonly string[]): string => {
    const joined = first.join(translate("commit.nameSeparator"));
    const rest = names.length - first.length;
    return rest === 0 ? joined : translate("commit.moreNames", { names: joined, count: rest });
  };
  for (let count = names.length; count > 0; count -= 1) {
    const text = shown(names.slice(0, count));
    if (text.length <= room) return text;
  }
  const around = shown([""]).length;
  return shown([truncateCommitText(names[0]!, Math.max(1, room - around))]);
}

function subject(
  prefix: string,
  names: readonly string[],
  tail: string,
  tailRoom: number,
  locale: OutputLocale,
): string {
  const translate = registerTranslator(locale);
  const fixed = prefix.length + translate("commit.update", { changes: "", title: "" }).length;
  const changes = fitNames(names, REGISTER_COMMIT_LINE_MAX - fixed - tailRoom, locale);
  return truncateCommitText(
    `${prefix}${translate("commit.update", { changes, title: tail })}`,
    REGISTER_COMMIT_LINE_MAX,
  );
}

/** 1 件の update の題名。 */
export function registerUpdateSubject(params: {
  id: string;
  title: string;
  names: readonly string[];
  locale?: OutputLocale;
}): string {
  const title = params.title.replace(/\s+/g, " ").trim() || params.id;
  return subject(
    `docs(register ${params.id}): `,
    params.names,
    title,
    Math.min(title.length, TITLE_ROOM),
    params.locale ?? DEFAULT_OUTPUT_LOCALE,
  );
}

/** 複数の項目をまとめた update の題名。ID は本文にも並ぶ。 */
export function registerBatchUpdateSubject(params: {
  ids: readonly string[];
  names: readonly string[];
  locale?: OutputLocale;
}): string {
  // `register log` は題名の ID が 1 つだけだとその項目の commit とみなすため、2 つは残す。
  const kept = `${params.ids.slice(0, 2).join(", ")}…`;
  return subject(
    "docs(register): ",
    params.names,
    params.ids.join(", "),
    kept.length,
    params.locale ?? DEFAULT_OUTPUT_LOCALE,
  );
}
