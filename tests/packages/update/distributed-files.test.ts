import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  readDistributedFiles as readWithCli,
  recordDistributedFiles as recordWithCli,
} from "../../../src/shared/distributed-files.js";
import {
  DISTRIBUTED_FILES_PATH,
  hashContent,
  readDistributedFiles,
  recordDistributedFiles,
} from "../../../packages/update/src/distributed-files.js";

let repo: string;

beforeEach(() => {
  repo = mkdtempSync(path.join(tmpdir(), "specdojo-update-distributed-"));
  mkdirSync(path.join(repo, ".agents"), { recursive: true });
  writeFileSync(path.join(repo, ".agents/a.md"), "a\n", "utf8");
  writeFileSync(path.join(repo, ".agents/b.md"), "b\n", "utf8");
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

function recordText(): string {
  return readFileSync(path.join(repo, DISTRIBUTED_FILES_PATH), "utf8");
}

describe("distributed-files (the same format as the main CLI)", () => {
  it("writes the same file as the main CLI for the same files", async () => {
    expect(await recordDistributedFiles(repo, [".agents/b.md", ".agents/a.md"], "0.19.0")).toBe(
      true,
    );
    const written = recordText();
    rmSync(path.join(repo, DISTRIBUTED_FILES_PATH));
    await recordWithCli(repo, [".agents/a.md", ".agents/b.md"], "0.19.0");

    expect(recordText()).toBe(written);
    expect(readDistributedFiles(repo)).toEqual(readWithCli(repo));
    expect(readDistributedFiles(repo).files[".agents/a.md"]).toEqual({
      sha256: hashContent("a\n"),
      specdojo_version: "0.19.0",
    });
  });

  it("keeps the first version for unchanged content and records changed content", async () => {
    await recordWithCli(repo, [".agents/a.md"], "0.18.0");

    expect(await recordDistributedFiles(repo, [".agents/a.md"], "0.19.0")).toBe(false);
    writeFileSync(path.join(repo, ".agents/a.md"), "edited\n", "utf8");
    expect(
      await recordDistributedFiles(repo, [".agents/a.md", ".agents/missing.md"], "0.19.0"),
    ).toBe(true);
    expect(readWithCli(repo).files).toEqual({
      ".agents/a.md": { sha256: hashContent("edited\n"), specdojo_version: "0.19.0" },
    });
  });

  it("reads a missing or broken record as empty and skips malformed entries", () => {
    expect(readDistributedFiles(repo)).toEqual({ version: 1, files: {} });
    mkdirSync(path.join(repo, ".specdojo"), { recursive: true });
    writeFileSync(path.join(repo, DISTRIBUTED_FILES_PATH), "{", "utf8");
    expect(readDistributedFiles(repo)).toEqual({ version: 1, files: {} });
    writeFileSync(
      path.join(repo, DISTRIBUTED_FILES_PATH),
      JSON.stringify({ version: 1, files: { a: { sha256: "x", specdojo_version: "1" } } }),
      "utf8",
    );
    expect(readDistributedFiles(repo)).toEqual({ version: 1, files: {} });
  });
});
