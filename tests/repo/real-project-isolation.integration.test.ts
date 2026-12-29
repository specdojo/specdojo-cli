import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  REGISTER_CHANGES_CURSOR_ENV,
  registerChangesCursorPath,
} from "../../src/register/changes-cursor.js";
import { gitEnvironment } from "../../src/shared/git.js";
import { TEST_GIT_SETUP_FILE } from "../helpers/git-environment.js";

// 利用者の「本物役」のリポジトリを使い捨てで作り、その場所を環境変数で渡して子の Vitest を起動する。
// 共通の準備があれば本物役は変わらず、準備を外せば変わる。後者は、検査が空振りしていないことの対照。
const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const PROBE = "tests/fixtures/real-project-isolation/register-commit.probe.ts";
const CURSOR = ".git/specdojo/register-changes/prj-0001.json";
const GLOBAL_CONFIG = "home/gitconfig";

function snapshot(root: string): Record<string, string> {
  const files: Record<string, string> = {};
  for (const entry of readdirSync(root, { recursive: true, encoding: "utf8" })) {
    const path = join(root, entry);
    if (statSync(path).isFile()) {
      files[relative(root, path).replaceAll("\\", "/")] = readFileSync(path, "utf8");
    }
  }
  return files;
}

/** 親の Vitest の変数を除き、`inherited` を引き継いだ子の Vitest を流す。 */
function runVitest(configPath: string, inherited: NodeJS.ProcessEnv): void {
  const env: NodeJS.ProcessEnv = { ...gitEnvironment(), ...inherited };
  for (const key of Object.keys(env)) {
    if (key.startsWith("VITEST") || key === "SPECDOJO_PARENT_VALIDATION_METRICS") delete env[key];
  }
  const result = spawnSync(
    process.execPath,
    [join(ROOT, "node_modules/vitest/vitest.mjs"), "run", "--root", ROOT, "--config", configPath],
    { cwd: ROOT, encoding: "utf8", env },
  );
  expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
}

describe("利用者の本物のプロジェクトからの隔離", () => {
  let parent: string;
  let real: string;

  beforeEach(() => {
    parent = mkdtempSync(join(tmpdir(), "specdojo-real-project-"));
    real = join(parent, "real");
    mkdirSync(join(real, "home"), { recursive: true });
    writeFileSync(join(real, GLOBAL_CONFIG), "");
    const init = spawnSync("git", ["init", "-b", "main"], {
      cwd: real,
      encoding: "utf8",
      env: gitEnvironment(),
    });
    expect(init.status, init.stderr).toBe(0);
    mkdirSync(join(real, ".git/specdojo/register-changes"), { recursive: true });
    writeFileSync(
      join(real, CURSOR),
      JSON.stringify({
        v: 1,
        project_id: "prj-0001",
        updated_at: "",
        projects: [],
        acked_event_ids: [],
      }),
    );
  });

  afterEach(() => rmSync(parent, { recursive: true, force: true }));

  /** 本物役の場所を渡して probe を流し、本物役で変わったファイルを返す。 */
  function changedByProbe(withSetup: boolean): string[] {
    const configPath = join(parent, "vitest.probe.config.mjs");
    const base = pathToFileURL(join(ROOT, "vitest.integration.config.ts")).href;
    writeFileSync(
      configPath,
      `import base from ${JSON.stringify(base)};
export default {
  test: {
    ...base.test,
    include: [${JSON.stringify(PROBE)}],
    ${withSetup ? "" : "setupFiles: [],"}
  },
};
`,
    );
    const before = snapshot(real);
    runVitest(configPath, {
      [REGISTER_CHANGES_CURSOR_ENV]: registerChangesCursorPath(real, "prj-0001"),
      GIT_CONFIG_GLOBAL: join(real, GLOBAL_CONFIG),
    });
    const after = snapshot(real);
    return [...new Set([...Object.keys(before), ...Object.keys(after)])]
      .filter((path) => before[path] !== after[path])
      .sort();
  }

  it("共通の準備を通すと、記帳も Git の設定も本物役に書かない", () => {
    expect(changedByProbe(true)).toEqual([]);
  });

  it("共通の準備を外すと、同じ操作が本物役に書く（対照）", () => {
    expect(changedByProbe(false)).toEqual([CURSOR, GLOBAL_CONFIG].sort());
  });

  it("すべての Vitest の設定が共通の準備を読む", async () => {
    for (const name of ["unit", "integration", "docs", "agent"]) {
      const url = pathToFileURL(join(ROOT, `vitest.${name}.config.ts`)).href;
      const config = (await import(url)) as { default: { test: { setupFiles: string[] } } };
      expect(config.default.test.setupFiles, name).toContain(TEST_GIT_SETUP_FILE);
    }
  });

  it("SPECDOJO_* は、テストの動かし方と機械の設定のほかを引き継がない", () => {
    const configPath = join(parent, "vitest.environment.config.mjs");
    const probe = join(parent, "environment.probe.mjs");
    const output = join(parent, "environment.json");
    writeFileSync(
      probe,
      `import { writeFileSync } from "node:fs";
it("records", () => {
  const names = Object.keys(process.env).filter((name) => name.startsWith("SPECDOJO_")).sort();
  writeFileSync(${JSON.stringify(output)}, JSON.stringify(names));
});
`,
    );
    writeFileSync(
      configPath,
      `export default {
  test: {
    globals: true,
    dir: ${JSON.stringify(parent)},
    include: ["environment.probe.mjs"],
    setupFiles: [${JSON.stringify(join(ROOT, TEST_GIT_SETUP_FILE))}],
  },
};
`,
    );
    const removed = [
      "SPECDOJO_ACTOR",
      "SPECDOJO_AGENT_ROLE",
      "SPECDOJO_EXECUTION_PATH",
      "SPECDOJO_EXEC_QUEUE_ID",
      "SPECDOJO_EXEC_RUN_LOCK_TOKEN",
      "SPECDOJO_GIT_LOCK_TOKENS",
      "SPECDOJO_LOCAL_CONFIG",
      "SPECDOJO_ORCHESTRATOR_CONFIG_ROOT",
      "SPECDOJO_OWNER",
      "SPECDOJO_PROJECT",
      "SPECDOJO_REGISTER_CHANGES_CURSOR",
      "SPECDOJO_REPO_CLI",
      "SPECDOJO_ROUTINE_EXEC",
      "SPECDOJO_SCHEDULE_PATH",
      "SPECDOJO_VARIABLE_ADDED_LATER",
    ];
    const temporary = join(parent, "tmp");
    mkdirSync(temporary);
    const inherited: NodeJS.ProcessEnv = {
      SPECDOJO_GIT_BASH: "kept",
      TMPDIR: temporary,
      TEMP: temporary,
      TMP: temporary,
    };
    for (const name of removed) inherited[name] = join(real, name);
    runVitest(configPath, inherited);
    expect(JSON.parse(readFileSync(output, "utf8"))).toEqual(["SPECDOJO_GIT_BASH"]);
    // 共通の準備が作る一時の設定も、worker の終わり方（SIGTERM）によらず残らない。
    expect(
      readdirSync(temporary).filter((name) => name.startsWith("specdojo-test-git-config-")),
    ).toEqual([]);
  });
});
