import type * as NodeFs from "node:fs";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  productBranchRecord,
  productBranchRecords,
  recordedProductBranch,
  reserveProductBranch,
} from "../../../src/exec/product-branch-records.js";
import { gitOutput } from "../../../src/shared/git.js";

const fsHooks = vi.hoisted(() => ({ hardLinks: true }));
vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof NodeFs>();
  return {
    ...actual,
    linkSync: (...args: Parameters<typeof actual.linkSync>) => {
      if (!fsHooks.hardLinks) {
        throw Object.assign(new Error("EPERM: operation not permitted, link"), { code: "EPERM" });
      }
      actual.linkSync(...args);
    },
  };
});

// PJR-JQYA: 記録の置き場の事情 1 件で、同じプロダクトを使うほかの run まで止めない。
describe("product branch records", () => {
  let repo: string;
  let directory: string;
  let stderr: string[];

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), "specdojo-product-records-"));
    directory = join(repo, ".git", "specdojo", "product-branches");
    gitOutput(repo, ["init", "-q", "-b", "main"]);
    gitOutput(repo, ["commit", "-q", "--allow-empty", "-m", "base"]);
    stderr = [];
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      stderr.push(String(chunk));
      return true;
    });
  });

  afterEach(() => {
    fsHooks.hardLinks = true;
    vi.restoreAllMocks();
    rmSync(repo, { recursive: true, force: true });
  });

  it("reserves a branch on a file system without hard links", () => {
    fsHooks.hardLinks = false;

    reserveProductBranch(repo, "prj:PJR-AAAA", "feature/a", "main");

    expect(recordedProductBranch(repo, "prj:PJR-AAAA")).toBe("feature/a");
    expect(() => reserveProductBranch(repo, "prj:PJR-BBBB", "feature/a", "main")).toThrow(
      /reserved for prj:PJR-AAAA/,
    );
    expect(readdirSync(directory).filter((name) => name.endsWith(".tmp"))).toEqual([]);
  });

  it("skips a broken record of another branch and names the file once", () => {
    reserveProductBranch(repo, "prj:PJR-AAAA", "feature/a", "main");
    writeFileSync(join(directory, "broken.json"), "{");

    expect(productBranchRecords(repo).map((record) => record.branch)).toEqual(["feature/a"]);
    reserveProductBranch(repo, "prj:PJR-BBBB", "feature/b", "main");

    expect(recordedProductBranch(repo, "prj:PJR-BBBB")).toBe("feature/b");
    expect(stderr.filter((line) => line.includes("broken.json"))).toHaveLength(1);
  });

  it("stops when the record of the requested branch itself is broken", () => {
    reserveProductBranch(repo, "prj:PJR-AAAA", "feature/a", "main");
    const [name] = readdirSync(directory);
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, name!), "{");

    expect(() => productBranchRecord(repo, "feature/a")).toThrow(name);
    expect(() => reserveProductBranch(repo, "prj:PJR-BBBB", "feature/a", "main")).toThrow(name);
  });
});
