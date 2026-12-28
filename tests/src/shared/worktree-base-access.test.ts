import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertWorktreeBaseWritable,
  worktreeBaseProblem,
  type WorktreeBaseProbe,
} from "../../../src/shared/worktree-base-access.js";

const BASE = resolve("/home/alice/it's/repo-worktrees");
const QUOTED_BASE = `'${BASE.replaceAll("'", "'\\''")}'`;
const CHOWN = 'sudo chown "$(id -u):$(id -g)"';

/** Directories that exist, with the owner and whether the current user (uid 1000) can write. */
function probe(directories: Record<string, { owner: number; writable: boolean }>) {
  const entry = (path: string) => directories[path];
  return {
    exists: (path) => entry(path) !== undefined,
    writable: (path) => entry(path)?.writable ?? false,
    ownerId: (path) => entry(path)?.owner ?? -1,
    userId: 1000,
  } satisfies WorktreeBaseProbe;
}

describe("worktreeBaseProblem", () => {
  it("accepts a writable base, and a missing base under a writable parent", () => {
    const writable = { owner: 1000, writable: true };
    expect(worktreeBaseProblem(BASE, { probe: probe({ [BASE]: writable }) })).toBeUndefined();
    expect(
      worktreeBaseProblem(BASE, { probe: probe({ [resolve(BASE, "..")]: writable }) }),
    ).toBeUndefined();
  });

  it("names Docker and the chown command for a base owned by root", () => {
    const options = {
      locale: "en" as const,
      target: resolve(BASE, "task"),
      probe: probe({ [BASE]: { owner: 0, writable: false } }),
    };
    const problem = worktreeBaseProblem(BASE, options);

    expect(problem?.cause).toContain("owned by root");
    expect(problem?.cause).toContain("Dev Container");
    expect(problem?.fix).toBe(`${CHOWN} ${QUOTED_BASE}`);
    expect(worktreeBaseProblem(BASE, { ...options, locale: "ja" })?.cause).toContain(
      "持ち主が root",
    );
    expect(() => assertWorktreeBaseWritable(BASE, options)).toThrow(`${CHOWN} ${QUOTED_BASE}`);
  });

  it("checks the nearest existing directory of the target", () => {
    const sync = resolve(BASE, ".sync");
    const problem = worktreeBaseProblem(BASE, {
      target: resolve(sync, "repository", "register"),
      probe: probe({
        [BASE]: { owner: 1000, writable: true },
        [sync]: { owner: 0, writable: false },
      }),
    });
    expect(problem?.cause).toContain(sync);
  });

  it("does not name Docker when another user owns the base", () => {
    const problem = worktreeBaseProblem(BASE, {
      probe: probe({ [BASE]: { owner: 1001, writable: false } }),
    });
    expect(problem?.cause).toContain("uid 1001");
    expect(problem?.cause).not.toContain("Dev Container");
  });

  it("suggests chmod when the user already owns the base", () => {
    const problem = worktreeBaseProblem(BASE, {
      probe: probe({ [BASE]: { owner: 1000, writable: false } }),
    });
    expect(problem?.fix).toBe(`chmod u+rwx ${QUOTED_BASE}`);
  });

  it("never suggests taking over a directory above the base", () => {
    const parent = resolve("/srv");
    const base = resolve(parent, "worktrees");
    const problem = worktreeBaseProblem(base, {
      probe: probe({ [parent]: { owner: 0, writable: false } }),
    });
    expect(problem?.fix).toBe(`sudo mkdir -p '${base}' && ${CHOWN} '${base}'`);
  });

  it.each(["en", "ja"] as const)(
    "names neither root nor sudo where the user has no uid, as on Windows (%s)",
    (locale) => {
      for (const directory of [BASE, resolve(BASE, "..")]) {
        const options = {
          locale,
          probe: { ...probe({ [directory]: { owner: 0, writable: false } }), userId: undefined },
        };
        const problem = worktreeBaseProblem(BASE, options);
        expect(problem?.fix).toBeUndefined();
        expect(problem?.cause).toContain(directory);
        expect(problem?.hint).toContain(directory);

        const message = `${problem?.cause} ${problem?.hint}`;
        expect(message).not.toMatch(/root|sudo|chown|chmod|Docker/u);
        expect(() => assertWorktreeBaseWritable(BASE, options)).toThrow(message);
      }
    },
  );
});
