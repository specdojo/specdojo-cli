import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ReviewViewpoint, ReviewViewpointsDoc } from "../../../src/review/types.js";
import {
  localizedViewpoints,
  localizedViewpointsDoc,
} from "../../../src/review/viewpoints-locale.js";
import { load } from "../../../src/shared/yaml.js";

const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/u;

function documentOf(locale: "ja" | "en"): ReviewViewpointsDoc & { viewpoints: ReviewViewpoint[] } {
  const path = `docs/${locale}/specdojo/defaults/pm-review-viewpoints.yaml`;
  return load(readFileSync(path, "utf8")) as ReviewViewpointsDoc & {
    viewpoints: ReviewViewpoint[];
  };
}

const viewpointsOf = (locale: "ja" | "en"): ReviewViewpoint[] => documentOf(locale).viewpoints;

const common = (): Map<string, ReviewViewpoint> =>
  new Map(viewpointsOf("ja").map((viewpoint) => [viewpoint.id, viewpoint]));

describe("review viewpoints in output_locale", () => {
  it("has an English title, check, and evidence for every common viewpoint, and nothing else", () => {
    const english = viewpointsOf("en");

    expect(english.map(({ id }) => id)).toEqual(viewpointsOf("ja").map(({ id }) => id));
    for (const viewpoint of english) {
      expect(Object.keys(viewpoint)).toEqual(["id", "title", "check", "evidence"]);
      expect(`${viewpoint.title}${viewpoint.check}${viewpoint.evidence}`).not.toMatch(JAPANESE_RE);
    }
  });

  it("replaces only the text and keeps the settings used for judging", () => {
    const viewpoints = common();
    const english = localizedViewpoints(viewpoints, "en");

    expect([...english.keys()]).toEqual([...viewpoints.keys()]);
    for (const [id, viewpoint] of english) {
      expect(viewpoint.title).not.toBe(viewpoints.get(id)!.title);
      const text = { title: "", check: "", evidence: "" };
      expect({ ...viewpoint, ...text }).toEqual({ ...viewpoints.get(id)!, ...text });
    }
    expect(localizedViewpoints(viewpoints, "ja")).toEqual(viewpoints);
  });

  it("translates the rubric levels but not the values used for judging", () => {
    const japanese = documentOf("ja");
    const english = localizedViewpointsDoc(japanese, "en");
    const values = (doc: ReviewViewpointsDoc): unknown => ({
      ...doc.grade_rubric,
      levels: doc.grade_rubric!.levels.map((level) => ({ ...level, name: "", description: "" })),
    });

    expect(values(english)).toEqual(values(japanese));
    for (const level of english.grade_rubric!.levels) {
      expect(`${level.name}${level.description}`).not.toMatch(JAPANESE_RE);
    }
    expect(localizedViewpointsDoc(japanese, "ja")).toBe(japanese);

    const own = structuredClone(japanese);
    own.grade_rubric!.levels[0]!.description = "Project text";
    expect(localizedViewpointsDoc(own, "en").grade_rubric!.levels[0]).toEqual(
      own.grade_rubric!.levels[0],
    );
  });

  it("keeps a viewpoint whose text the project wrote itself", () => {
    const viewpoints = common();
    const [id, original] = [...viewpoints][0]!;
    viewpoints.set(id, { ...original, check: "Project text" });
    const own = { ...original, id: "vp-own", title: "Own", check: "Own check" };
    viewpoints.set("vp-own", own);

    const english = localizedViewpoints(viewpoints, "en");

    expect(english.get(id)).toEqual({ ...original, check: "Project text" });
    expect(english.get("vp-own")).toEqual(own);
  });
});
