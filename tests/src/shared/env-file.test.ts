import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { envFileNames } from "../../../src/shared/env-file.js";

describe("envFileNames", () => {
  let directory: string;
  let file: string;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "specdojo-env-file-"));
    file = join(directory, ".env");
  });

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it.each(["\n", "\r\n"])("lists each name once and leaves the environment alone (%j)", (eol) => {
    const lines = [
      "# COMMENTED=1",
      "",
      "FIXTURE_PLAIN=a",
      "export FIXTURE_EXPORTED = 'b' # note",
      "FIXTURE_COLON: c",
      "FIXTURE_EMPTY=",
      "FIXTURE_PLAIN=d",
      "not an entry",
    ];
    writeFileSync(file, lines.join(eol), "utf8");
    const before = { ...process.env };

    expect(envFileNames(file)).toEqual([
      "FIXTURE_PLAIN",
      "FIXTURE_EXPORTED",
      "FIXTURE_COLON",
      "FIXTURE_EMPTY",
    ]);
    expect({ ...process.env }).toEqual(before);
  });

  it.each(["'", '"', "`"])("does not take a line inside a value quoted by %s for a name", (q) => {
    writeFileSync(file, `FIXTURE_KEY=${q}first\nINSIDE=value\nlast${q}\nFIXTURE_NEXT=1\n`, "utf8");
    expect(envFileNames(file)).toEqual(["FIXTURE_KEY", "FIXTURE_NEXT"]);
  });

  it("still finds the next name after a quote that is not closed", () => {
    writeFileSync(file, 'FIXTURE_OPEN="first\nFIXTURE_NEXT="1"\n', "utf8");
    expect(envFileNames(file)).toEqual(["FIXTURE_OPEN", "FIXTURE_NEXT"]);
  });

  it("is empty when the file is missing or is a directory", () => {
    expect(envFileNames(file)).toEqual([]);
    mkdirSync(file);
    expect(envFileNames(file)).toEqual([]);
  });
});
