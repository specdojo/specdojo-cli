import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerDevcontainerCommands } from "../../../src/devcontainer/command.js";
import { runInit, type InitOptions, type InitPrompter } from "../../../src/init/init.js";
import type { SpecDojoConfig } from "../../../src/shared/specdojo-config.js";
import { collectGeneratedDriftCandidates } from "../../../src/update/generated-drift.js";
import { stubHostTimeZone } from "../../helpers/host-time-zone.js";

const CONFIG = ".specdojo/specdojo.config.json";
const CONTAINER = ".devcontainer/devcontainer.json";
const packageRoot = process.cwd();

let parent: string;
let repo: string;
let output: string[];

beforeEach(() => {
  parent = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-init-time-zone-")));
  repo = join(parent, "repo");
  mkdirSync(join(repo, ".git"), { recursive: true });
  process.chdir(repo);
  output = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
});

afterEach(() => {
  process.chdir(packageRoot);
  vi.restoreAllMocks();
  rmSync(parent, { recursive: true, force: true });
});

const readJson = <T>(path: string): T => JSON.parse(readFileSync(join(repo, path), "utf8")) as T;
const config = () => readJson<SpecDojoConfig>(CONFIG);
const registerZone = (project = "prj-0001") =>
  config().projects[project].run?.register_date_timezone;
const containerZone = () =>
  readJson<{ containerEnv: Record<string, string> }>(CONTAINER).containerEnv.TZ;

const init = (options: InitOptions = {}) =>
  runInit({ project: "prj-0001", provider: "none", kataLocale: "en", ...options });

function writeConfig(run: Record<string, string>): string {
  const text = JSON.stringify({
    version: 1,
    output_locale: "en",
    current_project: "prj-0001",
    projects: { "prj-0001": { base_path: "docs/ja/projects/prj-0001", run } },
  });
  mkdirSync(join(repo, ".specdojo"), { recursive: true });
  writeFileSync(join(repo, CONFIG), text);
  return text;
}

async function scaffoldDevcontainer(): Promise<void> {
  const program = new Command();
  registerDevcontainerCommands(program);
  await program.parseAsync(["devcontainer", "scaffold"], { from: "user" });
}

describe("time zone of a new setup", () => {
  it("uses the time zone of the host for the register dates and the Dev Container", async () => {
    stubHostTimeZone("Asia/Tokyo");

    await init({ devcontainer: true });

    expect(registerZone()).toBe("Asia/Tokyo");
    expect(containerZone()).toBe("Asia/Tokyo");
    const screen = output.join("");
    expect(screen.match(/Time zone: /g)).toHaveLength(1);
    expect(screen).toContain("Time zone: Asia/Tokyo");
    expect(screen).toContain("projects.prj-0001.run.register_date_timezone");
    expect(screen).toContain("containerEnv.TZ");
  });

  it.each([
    ["UTC", "is in UTC"],
    ["Etc/Unknown", "could not be read"],
    [undefined, "could not be read"],
  ])("keeps the defaults and says why when it reads %s", async (name, reason) => {
    stubHostTimeZone(name);

    await init({ devcontainer: true });

    expect(config().projects["prj-0001"].run).not.toHaveProperty("register_date_timezone");
    expect(containerZone()).toBeUndefined();
    expect(output.join("")).toContain(reason);
  });

  it("uses the same value when the project is created after the orchestrator-only init", async () => {
    stubHostTimeZone("Asia/Tokyo");
    const answers = ["codex", "alice"];
    const prompter: InitPrompter = { question: async () => answers.shift() ?? "", close() {} };

    await runInit({ kataLocale: "en", devcontainer: true }, { prompter });

    expect(config().projects).toEqual({});
    expect(containerZone()).toBe("Asia/Tokyo");

    // `config init --project` もこの関数を呼ぶ。
    output.length = 0;
    await init({ project: "prj-1234" });

    expect(registerZone("prj-1234")).toBe("Asia/Tokyo");
    expect(output.join("")).toContain("the existing .devcontainer/ was not changed");
  });

  it("shows the value in a dry run without writing", async () => {
    stubHostTimeZone("Asia/Tokyo");

    await init({ devcontainer: true, dryRun: true });

    expect(output.join("")).toContain("Time zone: Asia/Tokyo");
    expect(() => config()).toThrow();
  });
});

describe("time zone of an existing setup", () => {
  it("keeps the configured value and uses it for a new Dev Container", async () => {
    stubHostTimeZone("Asia/Tokyo");
    const before = writeConfig({ register_date_timezone: "Europe/Paris" });

    await init({ devcontainer: true });

    expect(readFileSync(join(repo, CONFIG), "utf8")).toBe(before);
    expect(containerZone()).toBe("Europe/Paris");
  });

  it("does not add the setting to a config without it", async () => {
    stubHostTimeZone("Asia/Tokyo");
    const before = writeConfig({});

    await init({ devcontainer: true });

    expect(readFileSync(join(repo, CONFIG), "utf8")).toBe(before);
    expect(containerZone()).toBeUndefined();
  });

  it("follows the config in devcontainer scaffold and reports it", async () => {
    stubHostTimeZone("Asia/Tokyo");
    writeConfig({ register_date_timezone: "Europe/Paris" });

    await scaffoldDevcontainer();

    expect(containerZone()).toBe("Europe/Paris");
    expect(output.join("")).toContain("Time zone: Europe/Paris");
  });

  it.each([
    ["the scaffolded value", "Asia/Tokyo"],
    ["a value changed by hand", "Europe/Paris"],
    ["no value", undefined],
  ])("lets update suggest no change for %s", async (_name, zone) => {
    stubHostTimeZone("Asia/Tokyo");
    writeConfig({ register_date_timezone: "Asia/Tokyo" });
    await scaffoldDevcontainer();
    const json = readJson<{ containerEnv: Record<string, string> }>(CONTAINER);
    if (zone === undefined) delete json.containerEnv.TZ;
    else json.containerEnv.TZ = zone;
    writeFileSync(join(repo, CONTAINER), `${JSON.stringify(json, null, 2)}\n`);

    // 手元の古い dist の描画と比べないよう、原本だけを写した package を新しい版とする。
    const nextRoot = join(parent, "next");
    cpSync(join(packageRoot, "templates/devcontainer"), join(nextRoot, "templates/devcontainer"), {
      recursive: true,
    });
    const drift = await collectGeneratedDriftCandidates({ repoRoot: repo, nextRoot });

    expect(drift).toEqual({ candidates: [], skipped: [] });
  });
});
