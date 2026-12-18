// PJR-HWRM: derived_from of another project in the same repository is looked up in its
// integration branch and register sync branch. `register build` only warns about another
// project's item it cannot find; `register add` / `register update` `--from` still reject it.
import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveRegisterPaths } from "../../../src/register/core.js";
import { validateDerivedFrom, validateDerivedFromDocs } from "../../../src/register/derivation.js";
import { gitOutput, gitResult } from "../../../src/shared/git.js";
import type * as GitModule from "../../../src/shared/git.js";

vi.mock("../../../src/shared/git.js", async (importOriginal) => ({
  ...(await importOriginal<typeof GitModule>()),
  gitOutput: vi.fn(),
  gitResult: vi.fn(),
}));

const SYNC_REF = "refs/heads/project/prj-sync/sync/register";

function ticket(id: string, derivedFrom: string[] = []): string {
  return `---
specdojo:
  id: prj-test:${id.toLowerCase()}-test
  type: project
  status: draft
  rulebook: specdojo:pjr-rulebook
  part_of: [prj-test:pjr-index]
  item_type: todo
  item_status: open
  priority: medium
${derivedFrom.length ? `  derived_from: ${JSON.stringify(derivedFrom)}\n` : ""}---

# ${id} Test

## 1. 概要

Test.
`;
}

function withRegister<T>(fn: (directory: string) => T): T {
  const cwd = process.cwd();
  const root = mkdtempSync(join(tmpdir(), "specdojo-derivation-"));
  mkdirSync(join(root, ".specdojo"));
  mkdirSync(join(root, "register"));
  writeFileSync(
    join(root, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      current_project: "prj-test",
      projects: {
        "prj-test": { project_register_path: "register" },
        "prj-sync": {
          project_register_path: "sync",
          integration_branch: "project/prj-sync/develop",
          sync: { enabled: true },
        },
      },
    }),
  );
  process.chdir(root);
  try {
    return fn("register");
  } finally {
    process.chdir(cwd);
    rmSync(root, { recursive: true, force: true });
  }
}

/** Every candidate ref exists; `prj-sync` has PJR-CD34 only on its register sync branch. */
function mockSyncOnlyItem(): void {
  vi.mocked(gitResult).mockReturnValue({ status: 0 } as ReturnType<typeof gitResult>);
  vi.mocked(gitOutput).mockImplementation((_root, args) =>
    args[0] === "ls-tree" && args[3] === SYNC_REF ? "sync/pjr-cd34-source.md" : "",
  );
}

function stderrText(spy: { mock: { calls: unknown[][] } }): string {
  return spy.mock.calls.map((call) => String(call[0])).join("");
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("derived_from of another project in the same repository", () => {
  it("finds an item that is only on the register sync branch", () =>
    withRegister((dir) => {
      mockSyncOnlyItem();
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      expect(() =>
        validateDerivedFrom({
          projectId: "prj-test",
          itemId: "PJR-AB12",
          derivedFrom: ["prj-sync:PJR-CD34"],
        }),
      ).not.toThrow();
      writeFileSync(join(dir, "pjr-ab12-test.md"), ticket("PJR-AB12", ["prj-sync:PJR-CD34"]));
      expect(validateDerivedFromDocs(resolveRegisterPaths({ project: "prj-test" }))).toEqual([]);
      expect(stderrText(stderr)).not.toContain("WARN");
    }));

  it("warns and continues in build when the item is nowhere, but --from rejects it", () =>
    withRegister((dir) => {
      mockSyncOnlyItem();
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      writeFileSync(join(dir, "pjr-ab12-test.md"), ticket("PJR-AB12", ["prj-sync:PJR-ZZ99"]));
      expect(validateDerivedFromDocs(resolveRegisterPaths({ project: "prj-test" }))).toEqual([]);
      expect(stderrText(stderr)).toContain(
        "WARN: PJR-AB12: derived_from item not found: prj-sync:PJR-ZZ99 (searched configured project prj-sync)",
      );
      expect(() =>
        validateDerivedFrom({
          projectId: "prj-test",
          itemId: "PJR-EF56",
          derivedFrom: ["prj-sync:PJR-ZZ99"],
        }),
      ).toThrow("Derived-from item not found: prj-sync:PJR-ZZ99");
    }));

  it("warns in build but rejects --from when no register ref of the project exists", () =>
    withRegister((dir) => {
      vi.mocked(gitResult).mockReturnValue({ status: 1 } as ReturnType<typeof gitResult>);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      writeFileSync(join(dir, "pjr-ab12-test.md"), ticket("PJR-AB12", ["prj-sync:PJR-CD34"]));
      expect(validateDerivedFromDocs(resolveRegisterPaths({ project: "prj-test" }))).toEqual([]);
      expect(stderrText(stderr)).toContain(
        "WARN: PJR-AB12: cannot verify derived_from prj-sync:PJR-CD34 in project prj-sync: none of",
      );
      expect(() =>
        validateDerivedFrom({
          projectId: "prj-test",
          itemId: "PJR-EF56",
          derivedFrom: ["prj-sync:PJR-CD34"],
        }),
      ).toThrow("Cannot verify derived_from item in project prj-sync: none of");
    }));

  it("keeps a project that is not configured as a build error, while a configured one only warns", () =>
    withRegister((dir) => {
      mockSyncOnlyItem();
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      writeFileSync(
        join(dir, "pjr-ab12-test.md"),
        ticket("PJR-AB12", ["prj-sync:PJR-ZZ99", "prj-typo:PJR-CD34"]),
      );
      const errors = validateDerivedFromDocs(resolveRegisterPaths({ project: "prj-test" }));
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain("Cannot verify derived_from item: unknown project prj-typo");
      expect(stderrText(stderr)).toContain(
        "WARN: PJR-AB12: derived_from item not found: prj-sync:PJR-ZZ99",
      );
      expect(() =>
        validateDerivedFrom({
          projectId: "prj-test",
          itemId: "PJR-EF56",
          derivedFrom: ["prj-typo:PJR-CD34"],
        }),
      ).toThrow("unknown project prj-typo");
    }));

  it("keeps an item of the same project that is not found as a build error", () =>
    withRegister((dir) => {
      writeFileSync(join(dir, "pjr-ab12-test.md"), ticket("PJR-AB12", ["PJR-ZZ99"]));
      const errors = validateDerivedFromDocs(resolveRegisterPaths({ project: "prj-test" }));
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain("Derived-from item not found: PJR-ZZ99");
    }));
});
