import { readFileSync } from "node:fs";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../shared/output-locale.js";
import { reportLocaleFallback } from "../shared/plan-templates.js";
import { resolveOutputResourceIfExists } from "../shared/template-resolution.js";
import { load } from "../shared/yaml.js";
import type { ReviewViewpoint } from "./types.js";

const COMMON_VIEWPOINTS_PATH = "docs/ja/specdojo/defaults/pm-review-viewpoints.yaml";

type ViewpointText = Pick<ReviewViewpoint, "id" | "title" | "check">;

function viewpointTexts(path: string): Map<string, ViewpointText> {
  const doc = load(readFileSync(path, "utf8")) as { viewpoints?: ViewpointText[] } | null;
  return new Map((doc?.viewpoints ?? []).map((viewpoint) => [viewpoint.id, viewpoint]));
}

/**
 * Replace the title and check of the common viewpoints with the text of `locale`. The settings
 * used for judging (roles, evaluation, rubric, document kinds) keep the default-language file as
 * their only source, so a translation can never change a verdict. A viewpoint whose text the
 * project has overridden keeps the project's own words.
 */
export function localizedViewpoints(
  viewpoints: ReadonlyMap<string, ReviewViewpoint>,
  locale: OutputLocale,
): Map<string, ReviewViewpoint> {
  if (locale === DEFAULT_OUTPUT_LOCALE || viewpoints.size === 0) return new Map(viewpoints);
  const translation = resolveOutputResourceIfExists(COMMON_VIEWPOINTS_PATH, locale);
  if (!translation) return new Map(viewpoints);
  if (translation.fallback) {
    reportLocaleFallback(translation.path, locale, translation.locale);
    return new Map(viewpoints);
  }
  const source = resolveOutputResourceIfExists(COMMON_VIEWPOINTS_PATH, DEFAULT_OUTPUT_LOCALE);
  const common = source ? viewpointTexts(source.path) : new Map<string, ViewpointText>();
  const translated = viewpointTexts(translation.path);
  return new Map(
    [...viewpoints].map(([id, viewpoint]) => {
      const original = common.get(id);
      const text = translated.get(id);
      const isCommonText =
        original?.title === viewpoint.title && original?.check === viewpoint.check;
      return [
        id,
        text && isCommonText ? { ...viewpoint, title: text.title, check: text.check } : viewpoint,
      ];
    }),
  );
}
