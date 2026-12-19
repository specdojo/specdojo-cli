import { describe, expect, it } from "vitest";
import {
  applyConfigEdits,
  ConfigEditError,
  describeConfigOperation,
  serializeConfig,
} from "../../../packages/update/src/edit-config.js";
import type { ConfigOperation } from "../../../packages/update/src/notices.js";

function config(project: Record<string, unknown>): Record<string, unknown> {
  return { current_project: "prj-0001", projects: { "prj-0001": project, other: { a: 1 } } };
}

describe("applyConfigEdits", () => {
  it("moves, copies, and deletes keys of the project without changing the original", () => {
    const original = config({ register_sync: { enabled: true, remote: "upstream" } });

    const next = applyConfigEdits(original, "prj-0001", [
      { copy: { from: "register_sync.remote", to: "sync.branches.register.remote" } },
      { move: { from: "register_sync.enabled", to: "sync.enabled" } },
      { move: { from: "register_sync.remote", to: "sync.remote" } },
      { move: { from: "register_sync.branch", to: "sync.branch" } },
      { delete: "register_sync" },
    ]);

    expect(next).toEqual(
      config({
        sync: { branches: { register: { remote: "upstream" } }, enabled: true, remote: "upstream" },
      }),
    );
    expect(original).toEqual(config({ register_sync: { enabled: true, remote: "upstream" } }));
  });

  it("stops without overwriting a different value, and allows the same value", () => {
    const original = config({ a: 1, b: 2, c: 1 });

    expect(() =>
      applyConfigEdits(original, "prj-0001", [{ move: { from: "a", to: "b" } }]),
    ).toThrow(/projects\.prj-0001\.b already has a different value/u);
    expect(applyConfigEdits(original, "prj-0001", [{ move: { from: "a", to: "c" } }])).toEqual(
      config({ b: 2, c: 1 }),
    );
  });

  it("stops the whole edit when a required-missing key is present", () => {
    const original = config({ register_sync: { branch: "custom" } });

    const operations: ConfigOperation[] = [
      { require_missing: { key: "register_sync.branch", message: "Name it by hand." } },
      { delete: "register_sync" },
    ];

    expect(() => applyConfigEdits(original, "prj-0001", operations)).toThrow(ConfigEditError);
    expect(() => applyConfigEdits(original, "prj-0001", operations)).toThrow(
      "projects.prj-0001.register_sync.branch is present. Name it by hand.",
    );
    expect(original).toEqual(config({ register_sync: { branch: "custom" } }));
  });

  it("stops for an unknown project or a parent that is not an object", () => {
    expect(() => applyConfigEdits(config({}), "missing", [{ delete: "a" }])).toThrow(
      /projects\.missing is not in/u,
    );
    expect(() =>
      applyConfigEdits(config({ a: 1, b: "x" }), "prj-0001", [{ copy: { from: "a", to: "b.c" } }]),
    ).toThrow(/b is not an object/u);
  });

  it("describes operations and writes JSON with two spaces and a newline", () => {
    expect(describeConfigOperation({ move: { from: "a", to: "b" } })).toBe("move a -> b");
    expect(describeConfigOperation({ delete: "a" })).toBe("delete a");
    expect(serializeConfig({ a: 1 })).toBe('{\n  "a": 1\n}\n');
  });
});
