import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { REGISTER_TEMPLATE_ROOTS } from "../../../src/register/core.js";
import { resolveSpecdojoTemplatePath } from "../../../src/shared/template-resolution.js";

describe("register templates under kata_locale", () => {
  let temporaryRoot: string;

  beforeEach(() => {
    temporaryRoot = mkdtempSync(join(tmpdir(), "specdojo-register-locale-"));
  });

  afterEach(() => {
    rmSync(temporaryRoot, { recursive: true, force: true });
  });

  function writeAt(relativePath: string, content: string): string {
    const absolutePath = join(temporaryRoot, relativePath);
    mkdirSync(join(absolutePath, ".."), { recursive: true });
    writeFileSync(absolutePath, content, "utf8");
    return absolutePath;
  }

  it("keeps the Japanese ticket template when en is selected", () => {
    writeAt(
      ".specdojo/specdojo.config.json",
      JSON.stringify({ version: 1, kata_locale: "en", projects: {} }),
    );
    const japanese = writeAt("docs/ja/specdojo/templates/pjr-todo-template.md", "# ja\n");
    const english = writeAt("docs/en/specdojo/templates/pjr-todo-template.md", "# en\n");
    const roots = { repositoryRoot: temporaryRoot, packageRoot: temporaryRoot };

    expect(resolveSpecdojoTemplatePath("pjr-todo-template.md", roots)).toBe(english);
    expect(
      resolveSpecdojoTemplatePath("pjr-todo-template.md", { ...roots, ...REGISTER_TEMPLATE_ROOTS }),
    ).toBe(japanese);
  });
});
