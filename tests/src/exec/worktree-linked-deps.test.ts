import {
  constants,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type * as GitModule from "../../../src/shared/git.js";
import { gitOutput } from "../../../src/shared/git.js";
import {
  inheritLinkedDependenciesSetting,
  installWorktreeDependencies,
} from "../../../src/exec/worktree.js";
import type { CopyFileFn } from "../../../src/exec/worktree-linked-deps.js";

vi.mock("../../../src/shared/git.js", async (original) => ({
  ...(await original<typeof GitModule>()),
  gitOutput: vi.fn(),
}));

const directories: string[] = [];

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

const PUBLISHED = ["package.json", "dist/specdojo.js", "docs/ja/specdojo/x.md"];

// 本体の作業ツリー（main）の node_modules/specdojo は link 先（dev）への link。worktree の
// npm ci は公開版（古い中身）を入れる。
function fixture(options: { devDependencies?: string[] } = {}) {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), "worktree-linked-deps-")));
  directories.push(parent);
  const main = join(parent, "main");
  const worktree = join(parent, "worktree");
  const dev = join(parent, "specdojo-cli");
  for (const root of [main, worktree]) write(join(root, "package.json"), "{}");
  const dependencies = Object.fromEntries(
    (options.devDependencies ?? ["ajv"]).map((name) => [name, "*"]),
  );
  write(join(dev, "package.json"), JSON.stringify({ name: "specdojo", dependencies }));
  write(join(dev, "dist/specdojo.js"), "dev build\n");
  write(join(dev, "docs/ja/specdojo/x.md"), "dev docs\n");
  write(join(dev, "src/unpublished.ts"), "not packed\n");
  mkdirSync(join(main, "node_modules"), { recursive: true });
  symlinkSync(dev, join(main, "node_modules/specdojo"), "junction");
  vi.mocked(gitOutput).mockReturnValue("package-lock.json\0");
  const npmCi = vi.fn(async (packageDir: string) => {
    write(join(packageDir, "node_modules/specdojo/package.json"), '{"name":"specdojo"}');
    write(join(packageDir, "node_modules/specdojo/dist/specdojo.js"), "published\n");
    write(join(packageDir, "node_modules/specdojo/old.js"), "published only\n");
    write(join(packageDir, "node_modules/specdojo/node_modules/nested/index.js"), "nested\n");
    write(join(packageDir, "node_modules/ajv/package.json"), '{"name":"ajv"}');
  });
  const listPackFiles = vi.fn(async () => [...PUBLISHED]);
  const lines: string[] = [];
  return {
    main,
    worktree,
    dev,
    npmCi,
    listPackFiles,
    lines,
    log: (line: string) => lines.push(line),
  };
}

afterEach(() => {
  for (const root of directories.splice(0)) rmSync(root, { recursive: true, force: true });
  vi.clearAllMocks();
});

describe("inheriting npm links into a worktree (PJR-D209)", () => {
  it("copies the published files of the link target as a real directory after npm ci", async () => {
    const f = fixture();
    await installWorktreeDependencies(f.worktree, f.npmCi, {
      sourceRoot: f.main,
      listPackFiles: f.listPackFiles,
      log: f.log,
    });

    const installed = join(f.worktree, "node_modules/specdojo");
    expect(lstatSync(installed).isSymbolicLink()).toBe(false);
    expect(readFileSync(join(installed, "dist/specdojo.js"), "utf8")).toBe("dev build\n");
    expect(readFileSync(join(installed, "docs/ja/specdojo/x.md"), "utf8")).toBe("dev docs\n");
    expect(existsSync(join(installed, "old.js"))).toBe(false);
    expect(existsSync(join(installed, "src/unpublished.ts"))).toBe(false);
    // npm ci が入れた入れ子の依存は残す。
    expect(existsSync(join(installed, "node_modules/nested/index.js"))).toBe(true);
    expect(f.listPackFiles).toHaveBeenCalledWith(f.dev);
    expect(f.lines).toHaveLength(1);
    expect(f.lines[0]).toMatch(
      /^Inherited linked dependency: specdojo in \. \(3 files, (clone|copy), \d+ ms/u,
    );
    // 本体の作業ツリーの link 先は変えない。
    expect(readFileSync(join(f.dev, "dist/specdojo.js"), "utf8")).toBe("dev build\n");
  });

  it("changes nothing when the main working tree has no links", async () => {
    const f = fixture();
    rmSync(join(f.main, "node_modules/specdojo"));
    await installWorktreeDependencies(f.worktree, f.npmCi, {
      sourceRoot: f.main,
      listPackFiles: f.listPackFiles,
      log: f.log,
    });
    const installed = join(f.worktree, "node_modules/specdojo");
    expect(readFileSync(join(installed, "dist/specdojo.js"), "utf8")).toBe("published\n");
    expect(f.listPackFiles).not.toHaveBeenCalled();
    expect(f.lines).toEqual([]);
  });

  it.each([
    ["the setting is false", { inheritLinkedDependencies: false }],
    ["no main working tree is given", { sourceRoot: undefined }],
  ] as const)("keeps the published version when %s", async (_label, override) => {
    const f = fixture();
    await installWorktreeDependencies(f.worktree, f.npmCi, {
      sourceRoot: f.main,
      listPackFiles: f.listPackFiles,
      log: f.log,
      ...override,
    });
    const installed = join(f.worktree, "node_modules/specdojo");
    expect(readFileSync(join(installed, "dist/specdojo.js"), "utf8")).toBe("published\n");
    expect(f.listPackFiles).not.toHaveBeenCalled();
  });

  it("leaves links that npm ci itself installed (npm workspaces) alone", async () => {
    const f = fixture();
    const npmCi = vi.fn(async (packageDir: string) => {
      mkdirSync(join(packageDir, "node_modules"), { recursive: true });
      symlinkSync(f.dev, join(packageDir, "node_modules/specdojo"), "junction");
    });
    await installWorktreeDependencies(f.worktree, npmCi, {
      sourceRoot: f.main,
      listPackFiles: f.listPackFiles,
      log: f.log,
    });
    expect(lstatSync(join(f.worktree, "node_modules/specdojo")).isSymbolicLink()).toBe(true);
    expect(f.listPackFiles).not.toHaveBeenCalled();
  });

  it("stops the preparation with the missing dependency and how to fix it", async () => {
    const f = fixture({ devDependencies: ["ajv", "new-dependency"] });
    await expect(
      installWorktreeDependencies(f.worktree, f.npmCi, {
        sourceRoot: f.main,
        listPackFiles: f.listPackFiles,
        log: f.log,
      }),
    ).rejects.toThrow(
      /Cannot inherit linked dependency specdojo into \.: new-dependency is required .*run\.inherit_linked_dependencies to false/u,
    );
    const installed = join(f.worktree, "node_modules/specdojo");
    expect(readFileSync(join(installed, "dist/specdojo.js"), "utf8")).toBe("published\n");
    expect(f.listPackFiles).not.toHaveBeenCalled();
  });

  it("falls back to plain copies when copy-on-write is not available", async () => {
    const f = fixture();
    const modes: number[] = [];
    const copyFile: CopyFileFn = async (source, destination, mode) => {
      modes.push(mode);
      if (mode & constants.COPYFILE_FICLONE_FORCE) {
        throw Object.assign(new Error("clone not supported"), { code: "ENOTSUP" });
      }
      copyFileSync(source, destination, mode);
    };
    await installWorktreeDependencies(f.worktree, f.npmCi, {
      sourceRoot: f.main,
      listPackFiles: f.listPackFiles,
      copyFile,
      log: f.log,
    });
    const installed = join(f.worktree, "node_modules/specdojo");
    expect(readFileSync(join(installed, "dist/specdojo.js"), "utf8")).toBe("dev build\n");
    // 1 件目で copy-on-write を試し、以降は普通の複写だけにする。
    expect(modes).toEqual([constants.COPYFILE_FICLONE_FORCE, 0, 0, 0]);
    expect(f.lines[0]).toContain("(3 files, copy,");
  });

  it("rejects a pack entry outside the package", async () => {
    const f = fixture();
    f.listPackFiles.mockResolvedValueOnce(["../outside.txt"]);
    await expect(
      installWorktreeDependencies(f.worktree, f.npmCi, {
        sourceRoot: f.main,
        listPackFiles: f.listPackFiles,
        log: f.log,
      }),
    ).rejects.toThrow(/outside the package/u);
  });
});

describe("inheritLinkedDependenciesSetting", () => {
  function configRoot(config: unknown): string {
    const root = mkdtempSync(join(tmpdir(), "worktree-linked-setting-"));
    directories.push(root);
    write(join(root, ".specdojo/specdojo.config.json"), JSON.stringify(config));
    return root;
  }

  it("reads run.inherit_linked_dependencies of the task's project and defaults to true", () => {
    const root = configRoot({
      version: 1,
      current_project: "prj-b",
      projects: { "prj-a": { run: { inherit_linked_dependencies: false } }, "prj-b": {} },
    });
    expect(inheritLinkedDependenciesSetting("prj-a:T-1", root)).toBe(false);
    expect(inheritLinkedDependenciesSetting("prj-a-20261208T000000Z", root)).toBe(false);
    expect(inheritLinkedDependenciesSetting("prj-b:T-1", root)).toBe(true);
    expect(inheritLinkedDependenciesSetting("T-1", root)).toBe(true);
  });

  it("defaults to true without a configuration", () => {
    const root = mkdtempSync(join(tmpdir(), "worktree-linked-setting-"));
    directories.push(root);
    expect(inheritLinkedDependenciesSetting("prj-a:T-1", root)).toBe(true);
  });
});
