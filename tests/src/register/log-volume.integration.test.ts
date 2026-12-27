import type * as ChildProcess from "node:child_process";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { collectRegisterLog, type RegisterLogResult } from "../../../src/register/log.js";
import { gitEnvironment } from "../../../src/shared/git.js";

// PJR-TWKF: event が 2,000 件（500 項目 × 4）、commit が約 3,500 件のリポジトリで、`register log` の件数と、
// 個票と event を読む量を確かめる。時間は環境で変わるため、`git cat-file --batch` に渡す行で固定する。

vi.mock("node:child_process", async (importOriginal) => {
  const actual = await importOriginal<typeof ChildProcess>();
  return { ...actual, spawnSync: vi.fn(actual.spawnSync) };
});

const ITEMS = 500;
const DAYS = 90;
const START = Date.parse("2026-01-01T00:00:00Z") / 1000;
const STEP = Math.floor((DAYS * 86400) / ITEMS);
const DEVELOP = "refs/heads/develop";
const SYNC = "refs/heads/sync";
const REMOTE_SYNC = "refs/remotes/origin/sync";
const ID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

let root: string;
let project: string;
let cli: string;

function git(cwd: string, args: string[], input?: string): void {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment(), input });
  if (result.status !== 0) throw new Error(result.stderr);
}

/** `git fast-import` の入力を組み立てる。merge は変えたファイルを自分で書く。 */
class ImportStream {
  private readonly parts: string[] = [];
  private mark = 0;

  commit(
    ref: string,
    time: number,
    message: string,
    files: Record<string, string>,
    parents: number[] = [],
  ): number {
    this.mark += 1;
    this.parts.push(
      `commit ${ref}\nmark :${this.mark}\ncommitter t <t@t.invalid> ${time} +0900\n${this.data(message)}`,
      ...parents.map((parent, index) => `${index === 0 ? "from" : "merge"} :${parent}\n`),
      ...Object.entries(files).map(
        ([path, content]) => `M 100644 inline ${path}\n${this.data(content)}`,
      ),
    );
    return this.mark;
  }

  toString(): string {
    return this.parts.join("");
  }

  private data(text: string): string {
    return `data ${Buffer.byteLength(text)}\n${text}\n`;
  }
}

function iso(seconds: number): string {
  return new Date(seconds * 1000).toISOString().replace(".000Z", "Z");
}

function itemId(index: number): string {
  return `PJR-AA${ID_ALPHABET[index >> 5]}${ID_ALPHABET[index & 31]}`;
}

function itemTime(index: number): number {
  return START + index * STEP;
}

function ticketFile(index: number, status: string, priority = "medium"): Record<string, string> {
  const id = itemId(index);
  const lower = id.toLowerCase();
  return {
    [`docs/p/register/${lower}-t.md`]:
      `---\nspecdojo:\n  id: p:${lower}-t\n  type: project\n  status: draft\n` +
      `  item_type: todo\n  item_status: ${status}\n  priority: ${priority}\n` +
      `  registered_at: "${iso(itemTime(index))}"\n---\n\n# ${id} 題名 ${index}\n`,
  };
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-register-log-volume-"));
  project = join(root, "project-repo");
  cli = join(root, "cli-repo");
  for (const repo of [project, cli]) {
    mkdirSync(repo);
    git(repo, ["init", "-q", "-b", "develop"]);
  }
  const projectStream = new ImportStream();
  const cliStream = new ImportStream();
  let head = projectStream.commit(DEVELOP, START - 86400, "init", { "README.md": "p\n" });
  cliStream.commit(DEVELOP, START - 86400, "init", { "README.md": "c\n" });
  let events = 0;

  for (let index = 0; index < ITEMS; index += 1) {
    const id = itemId(index);
    const lower = id.toLowerCase();
    const time = itemTime(index);
    const log: unknown[] = [];
    const record = (
      action: string,
      from: string | null,
      to: string,
      offset: number,
    ): Record<string, string> => {
      events += 1;
      log.push({
        v: 1,
        id: `reg_${events.toString(16).padStart(32, "0")}`,
        ts: iso(time + offset),
        action,
        actor: "tester",
        from_status: from,
        to_status: to,
        reason: "test",
        changes: [{ field: "status", from: from ?? "", to }],
      });
      return {
        [`docs/p/register/events/${lower}.yaml`]: JSON.stringify(log),
        ...ticketFile(index, to),
      };
    };
    const step1 = record("add", null, "open", 0);
    head = projectStream.commit(DEVELOP, time, `docs(register ${id}): add`, step1, [head]);
    const step2 = record("start", "open", "in-progress", 1);
    head = projectStream.commit(DEVELOP, time + 1, `docs(register ${id}): start`, step2, [head]);
    // 4 件に 1 件は、プロジェクトの成果物も変える。
    const output = {
      [`docs/p/execution/runs/register/${id}/r/result.md`]: "r\n",
      ...(index % 4 === 0 ? { [`docs/p/deliverables/${lower}.md`]: "d\n" } : {}),
    };
    const subject = `exec(register ${id}): 題名`;
    const side = projectStream.commit("refs/heads/exec", time + 2, subject, output, [head]);
    const step3 = record("review", "in-progress", "review", 3);
    head = projectStream.commit(DEVELOP, time + 3, `docs(register ${id}): review`, step3, [head]);
    const trailer = `Refs: p:${id}`;
    head = projectStream.commit(DEVELOP, time + 4, `${subject}\n\n${trailer}`, output, [
      head,
      side,
    ]);
    const step4 = record("close", "review", "done", 5);
    head = projectStream.commit(DEVELOP, time + 5, `docs(register ${id}): close`, step4, [head]);
    cliStream.commit(DEVELOP, time + 3, `fix: 題名\n\n${trailer}`, {
      [`src/f${index % 50}.ts`]: `${index}\n`,
    });
  }
  // sync の 2 本の ref は、最後の項目の個票だけが develop と違う。
  projectStream.commit(
    SYNC,
    itemTime(ITEMS),
    "docs(register): update",
    ticketFile(ITEMS - 1, "done", "high"),
    [head],
  );
  git(project, ["fast-import", "--quiet"], projectStream.toString());
  git(cli, ["fast-import", "--quiet"], cliStream.toString());
  git(project, ["update-ref", REMOTE_SYNC, SYNC]);
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

/** 結果と、個票と event を読むために `git cat-file --batch` へ渡した行。 */
function collect(
  since: string,
  registerRefs: string[],
): { result: RegisterLogResult; requested: string[] } {
  vi.mocked(spawnSync).mockClear();
  const result = collectRegisterLog({
    projectId: "p",
    repoRoot: project,
    registerRefs,
    registerPath: "docs/p/register",
    bookkeepingPaths: ["docs/p/register", "docs/p/execution"],
    executionPath: "docs/p/execution",
    project: { repo: "project", repoRoot: project, ref: DEVELOP },
    products: [{ repo: "cli", repoRoot: cli, ref: DEVELOP }],
    since,
    limit: ITEMS,
    timeZone: "UTC",
  });
  const requested = vi
    .mocked(spawnSync)
    .mock.calls.flatMap(([, args, options]) =>
      args?.includes("cat-file") ? String(options?.input).trim().split("\n") : [],
    );
  return { result, requested };
}

describe("register log in a register with thousands of events (PJR-TWKF)", () => {
  it("keeps one row per item and reads each blob once across the refs", () => {
    const { result, requested } = collect("2026-01-01", [DEVELOP, SYNC, REMOTE_SYNC]);

    expect(result.counts).toEqual({
      items: ITEMS,
      unregistered: 0,
      // 起票・start・review・close と、成果物を変えなかった実行の commit。
      excluded: {
        bookkeeping: ITEMS * 4 + (ITEMS * 3) / 4,
        merges: ITEMS,
        other_projects: 0,
      },
    });
    expect(result.items.filter((item) => item.commits.length === 2)).toHaveLength(ITEMS / 4);
    expect(result.items.filter((item) => item.commits.length === 1)).toHaveLength((ITEMS * 3) / 4);

    // 項目ごとに個票と event の 2 件と、sync で書き換えた個票の 1 件。
    expect(requested).toHaveLength(ITEMS * 2 + 1);
    expect(new Set(requested).size).toBe(requested.length);
    // `<commit>:<path>` で渡すと、Git が 1 件ごとに登録簿の大きな tree をたどって遅くなる。
    expect(requested.filter((line) => !/^[0-9a-f]{40,64}$/.test(line))).toEqual([]);
  });

  it("reads only the items recorded in the period", () => {
    const { result, requested } = collect("2026-03-25", [DEVELOP]);

    const since = Date.parse("2026-03-25T00:00:00Z") / 1000;
    const recordedSince = (time: number): number =>
      Array.from({ length: ITEMS }, (_, index) => itemTime(index)).filter((at) => at >= time)
        .length;
    expect(result.counts.items).toBe(recordedSince(since));
    // 時計のずれのため、2 日早い記帳から読む。
    expect(requested).toHaveLength(recordedSince(since - 2 * 86400) * 2);
    expect(requested.length).toBeLessThan(ITEMS / 4);
  });
});
