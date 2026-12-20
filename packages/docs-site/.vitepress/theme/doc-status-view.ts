// 本文の前に出す文書の status の、組み立て側（config.mts）と表示側（DocStatus.vue）で共有する形と文言。
// ブラウザーでも動くため、Node.js の API を使わない（PJR-N351）。

export const DOC_STATUSES = ["draft", "ready", "deprecated"] as const;
export type DocStatusValue = (typeof DOC_STATUSES)[number];

export type DocStatusLocale = "ja" | "en";

export type DocStatus = {
  status: DocStatusValue;
  locale: DocStatusLocale;
  // status の意味を説明する節へのリンク。解決できないときは付けない。
  meaningHref?: string;
};

// status の意味の説明の置き場。見出しを変えたら、ここも合わせる（テストで確かめる）。
export const DOC_STATUS_MEANING = {
  docId: "specdojo:document-metadata-standard",
  heading: "2.5. status の意味",
} as const;

type DocStatusLabels = {
  meaningLink: string;
  summaries: Record<DocStatusValue, string>;
};

const LABELS: Record<DocStatusLocale, DocStatusLabels> = {
  ja: {
    meaningLink: "status の意味",
    summaries: {
      draft: "確定前の下書き。使う前に内容を確かめる",
      ready: "人が内容を確認して確定した",
      deprecated: "運用を終えた。参照せず後継・代替へ移る",
    },
  },
  en: {
    meaningLink: "What status means",
    summaries: {
      draft: "Draft, not yet confirmed. Check the content before relying on it",
      ready: "Confirmed by a person after review",
      deprecated: "No longer in use. Do not refer to it; move to its successor",
    },
  },
};

export function docStatusLabels(locale: DocStatusLocale): DocStatusLabels {
  return LABELS[locale];
}

// 型（rulebook・recipe・sample・template）・標準・ガイドなど、`<locale>/specdojo/` 配下のページ。
const KATA_PAGE_RE = /^(ja|en)\/specdojo\//;

// ページの frontmatter の `specdojo.status` を読む。対象外のページや status の無いページでは undefined。
// テンプレートの `frontmatter_template` の中の status（生成物の値）は読まない。
export function readDocStatus(
  frontmatter: Record<string, unknown> | undefined,
  relativePath: string,
): { status: DocStatusValue; locale: DocStatusLocale } | undefined {
  const match = KATA_PAGE_RE.exec(relativePath.replace(/\\/g, "/"));
  if (!match) return undefined;
  const specdojo = frontmatter?.specdojo;
  if (!specdojo || typeof specdojo !== "object" || Array.isArray(specdojo)) return undefined;
  const status = (specdojo as { status?: unknown }).status;
  if (typeof status !== "string") return undefined;
  const trimmed = status.trim();
  if (!(DOC_STATUSES as readonly string[]).includes(trimmed)) return undefined;
  return { status: trimmed as DocStatusValue, locale: match[1] as DocStatusLocale };
}

// VitePress（@mdit-vue/shared）の既定の見出しアンカーと同じ規則。
const rControl = /[\u0000-\u001f]/g;
const rSpecial = /[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'“”‘’<>,.?/]+/g;
const rCombining = /[\u0300-\u036F]/g;

export function headingAnchor(heading: string): string {
  return heading
    .normalize("NFKD")
    .replace(rCombining, "")
    .replace(rControl, "")
    .replace(rSpecial, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/^(\d)/, "_$1")
    .toLowerCase();
}

// 説明の文書の href（自ページなら空文字）に節のアンカーを付ける。
export function docStatusMeaningHref(documentHref: string): string {
  return `${documentHref}#${headingAnchor(DOC_STATUS_MEANING.heading)}`;
}
