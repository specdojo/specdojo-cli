import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  appendRegisterEvent,
  registerEventsSchemaModeline,
  type RegisterEventV1,
} from "../../../src/register/events.js";

const SCHEMA = "docs/specdojo/schemas/v1/register-events.schema.yaml";
const roots: string[] = [];

function makeRepo(kind: "source" | "installed" | "linked"): { root: string; eventPath: string } {
  const root = mkdtempSync(join(tmpdir(), "register-modeline-"));
  roots.push(root);
  mkdirSync(join(root, ".git"));
  const schemaHome = kind === "source" ? root : join(root, "node_modules", "specdojo");
  if (kind === "linked") {
    const real = mkdtempSync(join(tmpdir(), "register-modeline-real-"));
    roots.push(real);
    mkdirSync(join(real, "docs/specdojo/schemas/v1"), { recursive: true });
    writeFileSync(join(real, SCHEMA), "type: array\n");
    mkdirSync(join(root, "node_modules"));
    symlinkSync(real, schemaHome);
  } else {
    mkdirSync(join(schemaHome, "docs/specdojo/schemas/v1"), { recursive: true });
    writeFileSync(join(schemaHome, SCHEMA), "type: array\n");
  }
  const eventPath = join(
    root,
    "docs/ja/projects/prj-0001/controls/project-register/events/pjr-0abc.yaml",
  );
  mkdirSync(dirname(eventPath), { recursive: true });
  return { root, eventPath };
}

function schemaOf(modeline: string | undefined, eventPath: string): string {
  const ref = /\$schema=(\S+)$/.exec(modeline ?? "")?.[1];
  if (!ref) throw new Error("no modeline");
  return resolve(dirname(eventPath), ref);
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("registerEventsSchemaModeline", () => {
  it("points at docs/specdojo in the source repository", () => {
    const { root, eventPath } = makeRepo("source");
    const target = schemaOf(registerEventsSchemaModeline(eventPath), eventPath);
    expect(target).toBe(join(root, SCHEMA));
    expect(existsSync(target)).toBe(true);
  });

  it("points at node_modules/specdojo in an installed repository", () => {
    const { root, eventPath } = makeRepo("installed");
    const target = schemaOf(registerEventsSchemaModeline(eventPath), eventPath);
    expect(target).toBe(join(root, "node_modules/specdojo", SCHEMA));
    expect(existsSync(target)).toBe(true);
  });

  it("keeps the node_modules path when it is a symlink", () => {
    const { root, eventPath } = makeRepo("linked");
    const modeline = registerEventsSchemaModeline(eventPath);
    expect(modeline).toContain("node_modules/specdojo/docs/specdojo");
    expect(schemaOf(modeline, eventPath)).toBe(join(root, "node_modules/specdojo", SCHEMA));
  });

  it("rewrites the first line of an existing event file on append", () => {
    const { eventPath } = makeRepo("installed");
    const first: RegisterEventV1 = {
      v: 1,
      id: "reg_00000000000000000000000000000001",
      ts: "2026-09-28T01:00:00Z",
      action: "add",
      actor: "manual",
      from_status: null,
      to_status: "open",
      reason: "item added",
      changes: [{ field: "status", from: "", to: "open" }],
    };
    const second: RegisterEventV1 = {
      v: 1,
      id: "reg_00000000000000000000000000000002",
      ts: "2026-09-28T02:00:00Z",
      action: "start",
      actor: "manual",
      from_status: "open",
      to_status: "in-progress",
      reason: "start",
      changes: [{ field: "status", from: "open", to: "in-progress" }],
    };
    const old = appendRegisterEvent(undefined, first, eventPath).replace(
      /^# yaml-language-server:.*$/m,
      "# yaml-language-server: $schema=../../../../../../specdojo/schemas/v1/register-events.schema.yaml",
    );
    const next = appendRegisterEvent(old, second, eventPath);
    expect(next.split("\n")[0]).toBe(registerEventsSchemaModeline(eventPath));
  });
});
