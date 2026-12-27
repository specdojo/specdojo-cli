import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { collectRegisterLog } from "../../../src/register/log.js";
import { gitEnvironment } from "../../../src/shared/git.js";

// PJR-TWKF: event が 2,000 件（500 項目 × 4）、commit が 3,500 件のリポジトリで `register log` の件数を
// 確かめる。ITEMS を 2000 にして collectRegisterLog の前後の時刻を比べると、速さを測り直せる。

const ITEMS = 500;
const DAYS = 90;
const DEVELOP = "refs/heads/develop";
const ID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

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

it("keeps one row per item in a register with thousands of events", () => {
  const root = mkdtempSync(join(tmpdir(), "specdojo-register-log-volume-"));
  try {
    const project = join(root, "project-repo");
    const cli = join(root, "cli-repo");
    for (const repo of [project, cli]) {
      mkdirSync(repo);
      git(repo, ["init", "-q", "-b", "develop"]);
    }
    const start = Date.parse("2026-01-01T00:00:00Z") / 1000;
    const step = Math.floor((DAYS * 86400) / ITEMS);
    const projectStream = new ImportStream();
    const cliStream = new ImportStream();
    let head = projectStream.commit(DEVELOP, start - 86400, "init", { "README.md": "p\n" });
    cliStream.commit(DEVELOP, start - 86400, "init", { "README.md": "c\n" });
    let events = 0;

    for (let index = 0; index < ITEMS; index += 1) {
      const id = `PJR-AA${ID_ALPHABET[index >> 5]}${ID_ALPHABET[index & 31]}`;
      const lower = id.toLowerCase();
      const time = start + index * step;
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
          [`docs/p/register/${lower}-t.md`]:
            `---\nspecdojo:\n  id: p:${lower}-t\n  type: project\n  status: draft\n` +
            `  item_type: todo\n  item_status: ${to}\n  priority: medium\n` +
            `  registered_at: "${iso(time)}"\n---\n\n# ${id} 題名 ${index}\n`,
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
    git(project, ["fast-import", "--quiet"], projectStream.toString());
    git(cli, ["fast-import", "--quiet"], cliStream.toString());

    const result = collectRegisterLog({
      projectId: "p",
      repoRoot: project,
      registerRefs: [DEVELOP],
      registerPath: "docs/p/register",
      bookkeepingPaths: ["docs/p/register", "docs/p/execution"],
      executionPath: "docs/p/execution",
      project: { repo: "project", repoRoot: project, ref: DEVELOP },
      products: [{ repo: "cli", repoRoot: cli, ref: DEVELOP }],
      since: "2026-01-01",
      limit: ITEMS,
      timeZone: "UTC",
    });

    expect(events).toBe(ITEMS * 4);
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
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
