import { readFileSync } from "node:fs";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../shared/output-locale.js";
import { reportLocaleFallback } from "../shared/plan-templates.js";
import { resolveOutputResourceIfExists } from "../shared/template-resolution.js";
import { load } from "../shared/yaml.js";
import type { GradeRubricLevel, ReviewViewpoint, ReviewViewpointsDoc } from "./types.js";

const COMMON_VIEWPOINTS_PATH = "docs/ja/specdojo/defaults/pm-review-viewpoints.yaml";

type ViewpointText = Pick<ReviewViewpoint, "id" | "title" | "check" | "evidence">;
type LevelText = Pick<GradeRubricLevel, "level" | "name" | "description">;
type CommonTexts = { viewpoints: Map<string, ViewpointText>; levels: Map<number, LevelText> };

function commonTexts(path: string): CommonTexts {
  const doc = load(readFileSync(path, "utf8")) as {
    viewpoints?: ViewpointText[];
    grade_rubric?: { levels?: LevelText[] };
  } | null;
  return {
    viewpoints: new Map((doc?.viewpoints ?? []).map((viewpoint) => [viewpoint.id, viewpoint])),
    levels: new Map((doc?.grade_rubric?.levels ?? []).map((level) => [level.level, level])),
  };
}

/** The common texts in the default language and in `locale`; undefined when nothing is translated. */
function translationOf(
  locale: OutputLocale,
): { source: CommonTexts; translated: CommonTexts } | undefined {
  if (locale === DEFAULT_OUTPUT_LOCALE) return undefined;
  const translation = resolveOutputResourceIfExists(COMMON_VIEWPOINTS_PATH, locale);
  if (!translation) return undefined;
  if (translation.fallback) {
    reportLocaleFallback(translation.path, locale, translation.locale);
    return undefined;
  }
  const source = resolveOutputResourceIfExists(COMMON_VIEWPOINTS_PATH, DEFAULT_OUTPUT_LOCALE);
  if (!source) return undefined;
  return { source: commonTexts(source.path), translated: commonTexts(translation.path) };
}

/**
 * Replace the title, check, and evidence of the common viewpoints with the text of `locale`. The settings
 * used for judging (roles, evaluation, rubric, document kinds) keep the default-language file as
 * their only source, so a translation can never change a verdict. A viewpoint whose text the
 * project has overridden keeps the project's own words.
 */
export function localizedViewpoints(
  viewpoints: ReadonlyMap<string, ReviewViewpoint>,
  locale: OutputLocale,
): Map<string, ReviewViewpoint> {
  const texts = viewpoints.size > 0 ? translationOf(locale) : undefined;
  if (!texts) return new Map(viewpoints);
  return new Map(
    [...viewpoints].map(([id, viewpoint]) => {
      const original = texts.source.viewpoints.get(id);
      const text = texts.translated.viewpoints.get(id);
      const isCommonText =
        original?.title === viewpoint.title && original?.check === viewpoint.check;
      if (!text || !isCommonText) return [id, viewpoint];
      const evidence = original?.evidence === viewpoint.evidence ? text.evidence : undefined;
      return [
        id,
        { ...viewpoint, title: text.title, check: text.check, ...(evidence ? { evidence } : {}) },
      ];
    }),
  );
}

/** `localizedViewpoints` for a whole document, with the names and descriptions of the rubric levels. */
export function localizedViewpointsDoc(
  doc: ReviewViewpointsDoc,
  locale: OutputLocale | undefined,
): ReviewViewpointsDoc {
  const texts = translationOf(locale ?? DEFAULT_OUTPUT_LOCALE);
  if (!locale || !texts) return doc;
  const viewpoints = localizedViewpoints(
    new Map((doc.viewpoints ?? []).map((viewpoint) => [viewpoint.id, viewpoint])),
    locale,
  );
  const levels = doc.grade_rubric?.levels.map((level) => {
    const original = texts.source.levels.get(level.level);
    const text = texts.translated.levels.get(level.level);
    const isCommonText =
      original?.name === level.name && original?.description === level.description;
    return text && isCommonText
      ? { ...level, name: text.name, description: text.description }
      : level;
  });
  return {
    ...doc,
    ...(doc.viewpoints ? { viewpoints: [...viewpoints.values()] } : {}),
    ...(doc.grade_rubric && levels ? { grade_rubric: { ...doc.grade_rubric, levels } } : {}),
  };
}
