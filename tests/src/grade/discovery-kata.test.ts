import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { discoverGradeTargets } from "../../../src/grade/target-discovery.js";

let root: string;

function write(rel: string, content: string): void {
  const path = join(root, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function kataDocument(dir: string, id: string, extra = ""): void {
  write(
    `docs/ja/specdojo/${dir}/${id}.md`,
    `---\nspecdojo:\n  id: specdojo:${id}\n${extra}---\n\n# T\n`,
  );
}

describe("discoverGradeTargets with kata and kind", () => {
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-grade-discovery-kata-"));
    kataDocument("rulebooks", "abc-rulebook", "  sample: specdojo:abc-sample\n");
    kataDocument("samples", "abc-sample");
    kataDocument("rulebooks", "xyz-rulebook", "  sample: specdojo:xyz-sample\n");
    kataDocument("samples", "xyz-sample");
  });
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("selects only the documents of the named kata", () => {
    const actual = discoverGradeTargets({ target: "kata", kata: ["abc"] }, root);

    expect(actual).toEqual([
      join(root, "docs/ja/specdojo/rulebooks/abc-rulebook.md"),
      join(root, "docs/ja/specdojo/samples/abc-sample.md"),
    ]);
  });

  it("narrows the named kata to the given kind", () => {
    const actual = discoverGradeTargets({ target: "kata", kata: ["abc"], kind: "sample" }, root);

    expect(actual).toEqual([join(root, "docs/ja/specdojo/samples/abc-sample.md")]);
  });

  it("selects every kata document of the given kind without a kata name", () => {
    const actual = discoverGradeTargets({ target: "kata", kind: "rulebook" }, root);

    expect(actual).toEqual([
      join(root, "docs/ja/specdojo/rulebooks/abc-rulebook.md"),
      join(root, "docs/ja/specdojo/rulebooks/xyz-rulebook.md"),
    ]);
  });

  it("rejects an unknown kata name", () => {
    expect(() => discoverGradeTargets({ target: "kata", kata: ["nope"] }, root)).toThrow(
      /Unknown kata: nope/,
    );
  });

  it("rejects --kata combined with --path", () => {
    expect(() =>
      discoverGradeTargets({ target: "kata", kata: ["abc"], paths: ["x.md"] }, root),
    ).toThrow(/Use either --path or --kata/);
  });

  it("rejects --kind and --kata for a deliverable target", () => {
    expect(() => discoverGradeTargets({ target: "deliverable", kind: "sample" }, root)).toThrow(
      /--kind is only valid for kata/,
    );
    expect(() => discoverGradeTargets({ target: "deliverable", kata: ["abc"] }, root)).toThrow(
      /--kata is only valid for kata/,
    );
  });
});
