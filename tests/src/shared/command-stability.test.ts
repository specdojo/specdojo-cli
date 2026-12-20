import { Command } from "commander";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createProgram } from "../../../src/commands/cli-program.js";
import {
  applyStabilityLabels,
  commandStability,
  findUnclassifiedTopLevelCommands,
  resolveCommandStability,
  resolveOptionStability,
} from "../../../src/shared/command-stability.js";

const referencePath = path.join(
  process.cwd(),
  "docs",
  "ja",
  "specdojo",
  "references",
  "command-reference.md",
);

function readReferenceTable(): Record<string, string> {
  const text = readFileSync(referencePath, "utf8");
  const start = text.indexOf("### 1.3. 安定度の区分");
  const end = text.indexOf("\n## 2.", start);
  const rows: Record<string, string> = {};
  for (const line of text.slice(start, end).split("\n")) {
    const match = /^\| `([^`]+)`\s*\| (stable|experimental)\s*\|$/.exec(line);
    if (match) rows[match[1]!] = match[2]!;
  }
  return rows;
}

describe("command stability", () => {
  it("classifies every top-level command, including hidden ones", () => {
    const unclassified = findUnclassifiedTopLevelCommands(createProgram());

    expect(unclassified).toEqual([]);
  });

  it("lists only commands that exist in the CLI", () => {
    const program = createProgram();
    const missing = Object.keys(commandStability).filter((commandPath) => {
      let current: Command | undefined = program;
      for (const name of commandPath.split(" ")) {
        current = current?.commands.find((command) => command.name() === name);
      }
      return current === undefined;
    });

    expect(missing).toEqual([]);
  });

  it("keeps the command reference table identical to the source table", () => {
    const actual = readReferenceTable();

    expect(actual).toEqual(commandStability);
  });

  it("shows the label in the top-level help and in the command's own help", () => {
    const program = createProgram();
    for (const [commandPath, stability] of Object.entries(commandStability)) {
      let command = program;
      for (const name of commandPath.split(" ")) {
        command = command.commands.find((child) => child.name() === name)!;
      }
      expect(command.description()).toMatch(new RegExp(`\\[${stability}\\]$`));
      expect(command.helpInformation()).toContain(`[${stability}]`);
    }
    expect(program.helpInformation()).toContain("[stable]");
    expect(program.helpInformation()).toContain("[experimental]");
  });

  it("does not label a command twice", () => {
    const program = new Command();
    program.command("init").description("Init");

    applyStabilityLabels(program, { init: "stable" });
    applyStabilityLabels(program, { init: "stable" });

    expect(program.commands[0]!.description()).toBe("Init [stable]");
  });

  it("inherits the nearest parent's stability for subcommands", () => {
    expect(resolveCommandStability("exec watch")).toBe("experimental");
    expect(resolveCommandStability("exec run")).toBe("stable");
    expect(resolveCommandStability("register add")).toBe("stable");
    for (const name of ["init", "show", "set-user", "scaffold"]) {
      expect(resolveCommandStability(`config ${name}`)).toBe("stable");
    }
    for (const name of ["status", "validate", "plan"]) {
      expect(resolveCommandStability(`exec ${name}`)).toBe("stable");
    }
    expect(resolveCommandStability("unknown")).toBeUndefined();
  });

  it("marks only options that differ from their command", () => {
    const program = new Command();
    const cmd = program.command("register").description("Register");
    cmd.option("--beta", "Beta flag").option("--plain", "Plain flag");

    applyStabilityLabels(program, { register: "stable" }, { "register --beta": "experimental" });

    const [beta, plain] = cmd.options;
    expect(beta!.description).toBe("Beta flag [experimental]");
    expect(plain!.description).toBe("Plain flag");
    expect(
      resolveOptionStability(
        "register",
        beta!,
        { register: "stable" },
        {
          "register --beta": "experimental",
        },
      ),
    ).toBe("experimental");
    expect(resolveOptionStability("register", plain!, { register: "stable" }, {})).toBe("stable");
  });
});
