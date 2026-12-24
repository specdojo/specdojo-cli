import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  ensureGitattributes,
  formatGitattributesReport,
  mergeGitattributes,
} from "../../../src/shared/specdojo-gitattributes.js";

const GITATTRIBUTES_HEADER = "# 改行をそろえる（specdojo init / config init が追記）";

describe("mergeGitattributes", () => {
  it("creates the LF default with CRLF exceptions for Windows scripts", () => {
    const actual = mergeGitattributes("");

    expect(actual.content).toBe(
      [
        GITATTRIBUTES_HEADER,
        "* text=auto eol=lf",
        "*.cmd text eol=crlf",
        "*.bat text eol=crlf",
        "*.ps1 text eol=crlf",
        "",
      ].join("\n"),
    );
  });

  it("keeps an existing rule for the same pattern and the file's CRLF line ending", () => {
    const actual = mergeGitattributes("* -text\r\n*.png binary\r\n");

    expect(actual.skipped).toEqual(["* text=auto eol=lf"]);
    expect(actual.added).toEqual([
      "*.cmd text eol=crlf",
      "*.bat text eol=crlf",
      "*.ps1 text eol=crlf",
    ]);
    expect(actual.content.startsWith("* -text\r\n*.png binary\r\n\r\n")).toBe(true);
    expect(actual.content).not.toMatch(/[^\r]\n/);
  });

  it.each(["", "\uFEFF"])("puts a new * line before the existing rules (prefix %j)", (bom) => {
    const actual = mergeGitattributes(`${bom}*.sln text eol=crlf\n*.ps1 -text\n`, "en");

    expect(actual.content).toBe(
      [
        `${bom}# Normalize line endings (added by specdojo init / config init)`,
        "* text=auto eol=lf",
        "*.cmd text eol=crlf",
        "*.bat text eol=crlf",
        "",
        "*.sln text eol=crlf",
        "*.ps1 -text",
        "",
      ].join("\n"),
    );
    expect(mergeGitattributes(actual.content).added).toEqual([]);
  });

  it("changes nothing when every pattern is already set", () => {
    const existing = "* text=auto\n*.cmd text eol=crlf\n*.bat -text\n*.ps1 text\n";

    expect(mergeGitattributes(existing)).toEqual({
      content: existing,
      added: [],
      skipped: [
        "* text=auto eol=lf",
        "*.cmd text eol=crlf",
        "*.bat text eol=crlf",
        "*.ps1 text eol=crlf",
      ],
    });
  });
});

describe("ensureGitattributes", () => {
  let repo: string;
  beforeEach(() => {
    repo = mkdtempSync(path.join(tmpdir(), "specdojo-gitattributes-"));
  });
  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it("writes nothing in dry-run and reports the planned lines", () => {
    const result = ensureGitattributes(repo, { dryRun: true });

    expect(existsSync(path.join(repo, ".gitattributes"))).toBe(false);
    expect(formatGitattributesReport(result, true)).toContain("Would create (dry-run)");
  });

  it("adds to an existing file and suggests renormalizing", () => {
    writeFileSync(path.join(repo, ".gitattributes"), "*.png binary\n", "utf8");

    const result = ensureGitattributes(repo, { dryRun: false });

    expect(readFileSync(path.join(repo, ".gitattributes"), "utf8")).toContain("* text=auto eol=lf");
    expect(formatGitattributesReport(result, false)).toContain("git add --renormalize .");
  });
});
