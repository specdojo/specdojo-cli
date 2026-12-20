import { existsSync, readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DISTRIBUTED_FILES_PATH,
  hashContent,
  packageVersionAt,
  readDistributedFiles,
  recordDistributedFiles,
  recordedOrigin,
  retainDistributedFile,
  retainedReview,
  recordMatchingDistributedFiles,
} from "../../../src/shared/distributed-files.js";
import { classifyCopy } from "../../../src/update/scaffold-drift.js";
import { writeFiles } from "../update/update-fixture.js";

let repoRoot: string;

beforeEach(async () => {
  repoRoot = await mkdtemp(path.join(tmpdir(), "specdojo-distributed-"));
});

afterEach(async () => {
  await rm(repoRoot, { recursive: true, force: true });
});

function recordText(): string {
  return readFileSync(path.join(repoRoot, DISTRIBUTED_FILES_PATH), "utf8");
}

describe("recordDistributedFiles", () => {
  it("writes the hash and version of each file in path order", async () => {
    await writeFiles(repoRoot, { "b.md": "b\n", "a/x.md": "x\n" });

    expect(await recordDistributedFiles(repoRoot, ["b.md", "a/x.md", "missing.md"], "0.19.0")).toBe(
      true,
    );

    expect(JSON.parse(recordText())).toEqual({
      version: 1,
      files: {
        "a/x.md": { sha256: hashContent("x\n"), specdojo_version: "0.19.0" },
        "b.md": { sha256: hashContent("b\n"), specdojo_version: "0.19.0" },
      },
    });
    expect(Object.keys(JSON.parse(recordText()).files)).toEqual(["a/x.md", "b.md"]);
  });

  it("keeps the first version for the same content and does not rewrite the file", async () => {
    await writeFiles(repoRoot, { "a.md": "a\n" });
    await recordDistributedFiles(repoRoot, ["a.md"], "0.19.0");

    expect(await recordDistributedFiles(repoRoot, ["a.md"], "0.20.0")).toBe(false);
    expect(readDistributedFiles(repoRoot).files["a.md"]?.specdojo_version).toBe("0.19.0");

    await writeFiles(repoRoot, { "a.md": "a v2\n" });
    expect(await recordDistributedFiles(repoRoot, ["a.md"], "0.20.0")).toBe(true);
    expect(readDistributedFiles(repoRoot).files["a.md"]).toEqual({
      sha256: hashContent("a v2\n"),
      specdojo_version: "0.20.0",
    });
  });

  it("writes nothing for an empty list", async () => {
    expect(await recordDistributedFiles(repoRoot, [], "0.19.0")).toBe(false);
    expect(existsSync(path.join(repoRoot, DISTRIBUTED_FILES_PATH))).toBe(false);
  });
});

describe("recordMatchingDistributedFiles", () => {
  it("records only the copies identical to the distributed content", async () => {
    await writeFiles(repoRoot, {
      "same.md": "same\n",
      "edited.md": "edited\n",
      "source/same-source.md": "from source\n",
      "copied.md": "from source\n",
    });

    await recordMatchingDistributedFiles(
      repoRoot,
      [
        { relPath: "same.md", content: "same\n" },
        { relPath: "edited.md", content: "original\n" },
        { relPath: "copied.md", sourcePath: path.join(repoRoot, "source/same-source.md") },
        { relPath: "absent.md", content: "absent\n" },
      ],
      "0.19.0",
    );

    expect(Object.keys(readDistributedFiles(repoRoot).files)).toEqual(["copied.md", "same.md"]);
  });
});

describe("readDistributedFiles / recordedOrigin / classifyCopy", () => {
  it("treats a missing or broken record as empty", async () => {
    expect(readDistributedFiles(repoRoot)).toEqual({ version: 1, files: {} });
    await writeFiles(repoRoot, { [DISTRIBUTED_FILES_PATH]: "{ broken" });
    expect(readDistributedFiles(repoRoot)).toEqual({ version: 1, files: {} });
  });

  it("tells unchanged and edited copies apart and falls back without a record", async () => {
    await writeFiles(repoRoot, { "a.md": "v1\n" });
    await recordDistributedFiles(repoRoot, ["a.md"], "0.19.0");
    const record = readDistributedFiles(repoRoot);

    expect(recordedOrigin(record, "a.md", "v1\n")).toBe("unmodified");
    expect(recordedOrigin(record, "a.md", "v1 edited\n")).toBe("modified");
    expect(recordedOrigin(record, "b.md", "v1\n")).toBeUndefined();

    // 記録を正とし、前の版の原本との比較より優先する。
    expect(classifyCopy("a.md", "other\n", "v1\n", record)).toBe("stale");
    expect(classifyCopy("a.md", "v1 edited\n", "v1 edited\n", record)).toBe("modified");
    // 記録が無いときは前の版の原本と比べ、それも無ければ unknown。
    expect(classifyCopy("b.md", "x\n", "x\n", record)).toBe("stale");
    expect(classifyCopy("b.md", undefined, "x\n", record)).toBe("unknown");
  });

  it("reads the package version or falls back to unknown", async () => {
    await writeFiles(repoRoot, { "package.json": '{"version":"0.19.0"}' });
    expect(packageVersionAt(repoRoot)).toBe("0.19.0");
    expect(packageVersionAt(path.join(repoRoot, "none"))).toBe("unknown");
  });
});

describe("retained decisions", () => {
  it("preserves decisions while recording unrelated copies and clears them when explicitly distributed", async () => {
    await writeFiles(repoRoot, { "a.md": "local", "b.md": "b" });
    await retainDistributedFile(repoRoot, "a.md", "local", "source", "0.19.0", "shared");
    await recordDistributedFiles(repoRoot, ["b.md"], "0.20.0");
    expect(retainedReview(readDistributedFiles(repoRoot), "a.md", "local", "source")).toBe("");
    expect(
      await retainDistributedFile(repoRoot, "a.md", "local", "source", "0.19.0", "shared"),
    ).toBe(false);
    await recordDistributedFiles(repoRoot, ["a.md"], "0.20.0");
    expect(readDistributedFiles(repoRoot).retained).toBeUndefined();
  });

  it("ignores malformed decisions without losing legacy distribution records", async () => {
    await writeFiles(repoRoot, {
      [DISTRIBUTED_FILES_PATH]: JSON.stringify({
        version: 1,
        files: { "a.md": { sha256: hashContent("a"), specdojo_version: "0.18.0" } },
        retained: {
          "a.md": {
            local_sha256: null,
            source_sha256: "broken",
            reason: "ignored",
            specdojo_version: "0.19.0",
          },
        },
      }),
    });
    expect(readDistributedFiles(repoRoot)).toEqual({
      version: 1,
      files: { "a.md": { sha256: hashContent("a"), specdojo_version: "0.18.0" } },
    });
    await expect(
      retainDistributedFile(repoRoot, "a.md", "a", "source", "0.19.0", " "),
    ).rejects.toThrow("reason");
  });
});
