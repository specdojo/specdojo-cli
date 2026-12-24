import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerDevcontainerCommands } from "../../../src/devcontainer/command.js";
import { generateSshConfigSample } from "../../../src/devcontainer/scaffold.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";
import { collectGeneratedDriftCandidates } from "../../../src/update/generated-drift.js";

const GOLDEN = "../../fixtures/devcontainer-locale";
const SAMPLE = ".devcontainer/remote-host/ssh-config.sample";
const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u;

function renderAll(locale?: OutputLocale): string {
  return [generateSshConfigSample([5173, 5174], locale), generateSshConfigSample([], locale)].join(
    "\n",
  );
}

function japaneseLines(text: string): string[] {
  return text.split("\n").filter((line) => JAPANESE_RE.test(line));
}

// ja.snap は、文を表へ移す前の実装で作った。日本語の文面を意図して変えるとき以外は作り直さない。
describe("devcontainer language", () => {
  it("keeps the Japanese output", async () => {
    await expect(renderAll()).toMatchFileSnapshot(`${GOLDEN}/ja.snap`);
  });

  it("leaves no Japanese in English", async () => {
    const output = renderAll("en");

    expect(japaneseLines(output)).toEqual([]);
    await expect(output).toMatchFileSnapshot(`${GOLDEN}/en.snap`);
  });
});

describe("devcontainer scaffold with output_locale en", () => {
  const packageRoot = process.cwd();
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-devcontainer-locale-"));
    mkdirSync(join(root, ".specdojo"));
    writeFileSync(
      join(root, ".specdojo/specdojo.config.json"),
      JSON.stringify({ version: 1, output_locale: "en", projects: {} }),
    );
    process.chdir(root);
  });

  afterEach(() => {
    process.chdir(packageRoot);
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it("writes the sample and the messages in English, and update sees no difference", async () => {
    const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const program = new Command();
    registerDevcontainerCommands(program);

    await program.parseAsync([
      "node",
      "specdojo",
      "devcontainer",
      "scaffold",
      "--workspace-name",
      "ws",
    ]);
    const drift = await collectGeneratedDriftCandidates({ repoRoot: root, nextRoot: packageRoot });

    expect(japaneseLines(stdout.mock.calls.map((call) => String(call[0])).join(""))).toEqual([]);
    expect(japaneseLines(readFileSync(join(root, SAMPLE), "utf8"))).toEqual([]);
    expect(drift.candidates.map((candidate) => candidate.entry.destinationRelPath)).not.toContain(
      SAMPLE,
    );
    expect(drift.skipped).toEqual([]);
  });
});
