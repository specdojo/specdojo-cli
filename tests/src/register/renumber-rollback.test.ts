import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import { tmpdir } from "node:os";
import { atomicWriteFile } from "../../../src/register/core.js";
import {
  appendRegisterEvent,
  buildRegisterEvent,
  registerEventFilePath,
} from "../../../src/register/events.js";
import { applyRegisterFileChanges } from "../../../src/register/file-changes.js";
import {
  loadRegisterItems,
  type RegisterPaths,
  renumberPjrItem,
  retopicPjrItem,
} from "../../../src/register/register.js";

const TICKET = "pjr-0137-old-topic";

// root と Windows では、ディレクトリの書き込み権限を外しても書き込みが失敗しない。
const canDenyWrites = process.platform !== "win32" && process.getuid?.() !== 0;

let root: string;
let paths: RegisterPaths;
let originalCwd: string;
let stdout: string[];

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

// generated（派生ビュー）を除いた全ファイルの内容と権限。
function snapshot(directory = root): Record<string, string> {
  const files: Record<string, string> = {};
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== "generated") walk(path);
      } else {
        const mode = (statSync(path).mode & 0o777).toString(8);
        files[relative(directory, path)] = `${mode}\n${readFileSync(path, "utf8")}`;
      }
    }
  };
  walk(directory);
  return files;
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-renumber-rollback-"));
  originalCwd = process.cwd();
  mkdirSync(join(root, ".git"));
  const register = join(root, "docs/ja/projects/prj-0001/controls/project-register");
  paths = {
    projectId: "prj-0001",
    projectRegisterPath: register,
    pjrIndexPath: join(register, "pjr-index.md"),
    generatedPath: join(register, "generated"),
    controlsGeneratedPath: join(root, "docs/ja/projects/prj-0001/controls/generated"),
    registerDateTimeZone: "UTC",
  };
  const ticket = [
    "---",
    "specdojo:",
    `  id: prj-0001:${TICKET}`,
    "  type: project",
    "  status: draft",
    "  item_type: todo",
    "  item_status: open",
    "  priority: medium",
    "  owner: DEV",
    '  registered_at: "2026-01-01T00:00:00Z"',
    "---",
    "",
    "# PJR-0137 再採番する項目",
    "",
    "## 1. 概要",
    "",
    "本文。",
    "",
  ].join("\n");
  write(join(register, `${TICKET}.md`), ticket);
  const event = buildRegisterEvent({
    afterContent: ticket,
    filename: `${TICKET}.md`,
    timeZone: "UTC",
    action: "add",
    actor: "tester",
    reason: "item added",
  });
  if (!event) throw new Error("event was not built");
  const eventPath = registerEventFilePath(register, "PJR-0137");
  write(eventPath, appendRegisterEvent(undefined, event, eventPath));
  write(join(root, "docs/ja/a/reference.md"), `[[prj-0001:${TICKET}]]\n`);
  write(join(root, "docs/ja/z/reference.md"), `[[prj-0001:${TICKET}]]\n`);
  chmodSync(join(root, "docs/ja/a/reference.md"), 0o600);

  process.chdir(root);
  stdout = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    stdout.push(String(chunk));
    return true;
  });
});

afterEach(() => {
  process.chdir(originalCwd);
  vi.restoreAllMocks();
  chmodSync(join(root, "docs/ja/z"), 0o755);
  chmodSync(join(paths.projectRegisterPath, "events"), 0o755);
  rmSync(root, { recursive: true, force: true });
});

const operations = [
  {
    name: "renumber",
    newTicket: "pjr-0140-old-topic",
    eventId: "PJR-0140",
    run: () => renumberPjrItem({ paths, fromId: "PJR-0137", toId: "PJR-0140", dryRun: false }),
  },
  {
    name: "update --topic",
    newTicket: "pjr-0137-new-topic",
    eventId: "PJR-0137",
    run: () =>
      retopicPjrItem({
        paths,
        id: "PJR-0137",
        topic: "new-topic",
        updated: loadRegisterItems(paths)[0].item,
        dryRun: false,
      }),
  },
];

describe.each(operations)("$name — 途中の失敗", ({ newTicket, eventId, run }) => {
  const expectApplied = (): void => {
    const files = snapshot();
    const register = relative(root, paths.projectRegisterPath);
    expect(Object.keys(files).sort()).toEqual(
      [
        join("docs/ja/a/reference.md"),
        join("docs/ja/z/reference.md"),
        join(register, `${newTicket}.md`),
        relative(root, registerEventFilePath(paths.projectRegisterPath, eventId)),
      ].sort(),
    );
    expect(files[join("docs/ja/a/reference.md")]).toContain(`[[prj-0001:${newTicket}]]`);
    expect(files[join("docs/ja/z/reference.md")]).toContain(`[[prj-0001:${newTicket}]]`);
  };

  it.skipIf(!canDenyWrites).each(["docs/ja/z", "events"])(
    "%s に書き込めないと元へ戻し、原因を除いた後の同じ操作が成功する",
    (target) => {
      const directory =
        target === "events" ? join(paths.projectRegisterPath, target) : join(root, target);
      const before = snapshot();
      chmodSync(directory, 0o555);

      expect(run).toThrow(/EACCES[\s\S]*put back as they were before the command/);
      expect(snapshot()).toEqual(before);
      expect(stdout).toEqual([]);

      chmodSync(directory, 0o755);
      run();
      expectApplied();
    },
  );

  it("派生ビューを作り直せないときも元へ戻し、原因を除いた後の同じ操作が成功する", () => {
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    writeFileSync(paths.generatedPath, "blocks the directory\n", "utf8");
    const before = snapshot();

    expect(run).toThrow(/put back as they were before the command/);
    expect(snapshot()).toEqual(before);
    expect(stderr).toHaveBeenCalledWith(expect.stringContaining("run specdojo register build"));

    rmSync(paths.generatedPath);
    run();
    expectApplied();
  });
});

describe("applyRegisterFileChanges — 書き込みの関数を差し替えた失敗", () => {
  const setUp = (): { directory: string; at: (name: string) => string } => {
    const directory = join(root, "files");
    const at = (name: string): string => join(directory, name);
    for (const name of ["a.md", "b.md", "old.md", "old.jsonl"]) write(at(name), `before ${name}\n`);
    return { directory, at };
  };
  const changes = (at: (name: string) => string) => ({
    writes: ["new.md", "a.md", "b.md"].map((name) => ({ path: at(name), content: "after\n" })),
    removals: [at("old.md"), at("old.jsonl")],
  });

  it.each(["new.md", "a.md", "b.md", "old.md", "old.jsonl"])(
    "%s で失敗しても、書き込みと削除をすべて元へ戻す",
    (failing) => {
      const { directory, at } = setUp();
      const before = snapshot(directory);
      const failAt = (path: string): void => {
        if (path === at(failing)) throw new Error("disk full");
      };

      expect(() =>
        applyRegisterFileChanges("Renumber failed", changes(at), () => undefined, {
          write: (path, content) => {
            failAt(path);
            atomicWriteFile(path, content);
          },
          remove: (path) => {
            failAt(path);
            unlinkSync(path);
          },
        }),
      ).toThrow(/^Renumber failed: disk full\n.*put back as they were/);
      expect(snapshot(directory)).toEqual(before);
    },
  );

  it("元のファイルを戻せないときは、新しいファイルを消さずに残し、両方と直し方を示す", () => {
    const { at } = setUp();
    let failed = false;

    expect(() =>
      applyRegisterFileChanges("Renumber failed", changes(at), () => undefined, {
        write: (path, content) => {
          if (failed && path === at("old.md")) throw new Error("still full");
          atomicWriteFile(path, content);
        },
        remove: (path) => {
          if (path === at("old.jsonl")) {
            failed = true;
            throw new Error("disk full");
          }
          unlinkSync(path);
        },
      }),
    ).toThrow(
      expect.objectContaining({
        message: expect.stringMatching(
          /old\.md \(put back the previous content\): still full\n.*new\.md \(delete this new file\): kept[^\n]*\nFix the cause/,
        ) as string,
      }),
    );
    expect(readFileSync(at("a.md"), "utf8")).toBe("before a.md\n");
    expect(readFileSync(at("new.md"), "utf8")).toBe("after\n");
  });

  it("新しいファイルを消せないときは、そのファイルを示す", () => {
    const { at } = setUp();

    expect(() =>
      applyRegisterFileChanges("Renumber failed", changes(at), () => undefined, {
        write: atomicWriteFile,
        remove: () => {
          throw new Error("denied");
        },
      }),
    ).toThrow(/new\.md \(delete this new file\): denied/);
    expect(readFileSync(at("a.md"), "utf8")).toBe("before a.md\n");
  });
});
