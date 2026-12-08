import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { antigravitySessionArguments } from "../../../src/exec/antigravity-session.js";
import {
  ANTIGRAVITY_SANDBOX_FALLBACK_ENV,
  overmountedProcPaths,
  probeAntigravitySandbox,
  resolveAntigravitySandboxArguments,
} from "../../../src/exec/antigravity-sandbox.js";

const HOST_MOUNTINFO = [
  "22 1 8:1 / / rw,relatime shared:1 - ext4 /dev/sda1 rw",
  "23 22 0:21 / /proc rw,nosuid,nodev,noexec shared:12 - proc proc rw",
  "24 23 0:40 / /proc/sys/fs/binfmt_misc rw,relatime shared:13 - binfmt_misc binfmt_misc rw",
].join("\n");

// Docker の既定の masked path / readonly path に相当する mount。
const CONTAINER_MOUNTINFO = [
  "600 500 0:50 / / rw,relatime - overlay overlay rw",
  "601 600 0:52 / /proc rw,nosuid,nodev,noexec,relatime - proc proc rw",
  "602 601 0:52 /bus /proc/bus ro,nosuid,nodev,noexec,relatime - proc proc rw",
  "603 601 0:53 /null /proc/kcore rw,nosuid - tmpfs tmpfs rw,size=65536k",
  "604 601 0:53 /null /proc/keys rw,nosuid - tmpfs tmpfs rw,size=65536k",
].join("\n");

function reader(files: Record<string, string>) {
  return (path: string): string | undefined => files[path];
}

describe("overmountedProcPaths", () => {
  it("lists mounts that cover paths under /proc except binfmt_misc", () => {
    expect(overmountedProcPaths(HOST_MOUNTINFO)).toEqual([]);
    expect(overmountedProcPaths(CONTAINER_MOUNTINFO)).toEqual([
      "/proc/bus",
      "/proc/kcore",
      "/proc/keys",
    ]);
  });
});

describe("probeAntigravitySandbox", () => {
  it("treats non-Linux platforms as usable without reading files", () => {
    const readText = vi.fn(() => undefined);

    expect(probeAntigravitySandbox({ platform: "darwin", readText })).toEqual({ usable: true });
    expect(readText).not.toHaveBeenCalled();
  });

  it("reports usable when /proc is not overmounted", () => {
    const actual = probeAntigravitySandbox({
      platform: "linux",
      readText: reader({ "/proc/self/mountinfo": HOST_MOUNTINFO }),
    });

    expect(actual).toEqual({ usable: true });
  });

  it("reports unusable when a container overmounts /proc", () => {
    const actual = probeAntigravitySandbox({
      platform: "linux",
      readText: reader({ "/proc/self/mountinfo": CONTAINER_MOUNTINFO }),
    });

    expect(actual).toEqual({
      usable: false,
      reason:
        "/proc has overmounted paths (/proc/bus, /proc/kcore, /proc/keys), so the sandbox cannot mount proc",
    });
  });

  it("reports unusable when user namespaces are disabled", () => {
    const actual = probeAntigravitySandbox({
      platform: "linux",
      readText: reader({
        "/proc/sys/user/max_user_namespaces": "0\n",
        "/proc/self/mountinfo": HOST_MOUNTINFO,
      }),
    });

    expect(actual).toEqual({
      usable: false,
      reason: "user namespaces are unavailable (/proc/sys/user/max_user_namespaces=0)",
    });
  });

  it("keeps the sandbox when mountinfo cannot be read", () => {
    expect(probeAntigravitySandbox({ platform: "linux", readText: reader({}) })).toEqual({
      usable: true,
    });
  });
});

describe("resolveAntigravitySandboxArguments", () => {
  const args = ["--sandbox", "--model", "m", "-p", "prompt"];

  it("keeps --sandbox when the sandbox is usable", () => {
    const actual = resolveAntigravitySandboxArguments(args, {
      env: {},
      probe: () => ({ usable: true }),
    });

    expect(actual).toEqual({ args });
  });

  it("drops --sandbox and returns a notice when the sandbox is unusable", () => {
    const actual = resolveAntigravitySandboxArguments(args, {
      env: {},
      probe: () => ({ usable: false, reason: "no userns" }),
    });

    expect(actual.args).toEqual(["--model", "m", "-p", "prompt"]);
    expect(actual.notice).toBe(
      "specdojo agent launch: dropped --sandbox because the agy terminal sandbox is unusable: " +
        "no userns. Session permission rules still apply.",
    );
  });

  it("keeps the session deny rules after dropping --sandbox", () => {
    const cwd = mkdtempSync(join(tmpdir(), "specdojo-agy-sandbox-"));
    try {
      const dropped = resolveAntigravitySandboxArguments(args, {
        env: {},
        probe: () => ({ usable: false, reason: "no userns" }),
      });

      const launched = antigravitySessionArguments({
        role: "edit",
        cwd,
        repoRoots: [],
        providerArgs: dropped.args,
      });

      expect(launched).not.toContain("--sandbox");
      const settings: unknown = JSON.parse(launched[launched.indexOf("--settings") + 1] ?? "");
      expect(settings).toMatchObject({
        permissions: {
          deny: expect.arrayContaining(["command(git push)", "command(sudo)"]),
        },
      });
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("does not probe when --sandbox is absent", () => {
    const probe = vi.fn(() => ({ usable: false as const, reason: "unused" }));

    const actual = resolveAntigravitySandboxArguments(["--model", "m"], { env: {}, probe });

    expect(actual).toEqual({ args: ["--model", "m"] });
    expect(probe).not.toHaveBeenCalled();
  });

  it("stops instead of dropping when the fallback policy is fail", () => {
    expect(() =>
      resolveAntigravitySandboxArguments(args, {
        env: { [ANTIGRAVITY_SANDBOX_FALLBACK_ENV]: "fail" },
        probe: () => ({ usable: false, reason: "no userns" }),
      }),
    ).toThrow(/agy terminal sandbox is unusable: no userns/);
  });

  it("rejects an unknown fallback policy", () => {
    expect(() =>
      resolveAntigravitySandboxArguments(args, {
        env: { [ANTIGRAVITY_SANDBOX_FALLBACK_ENV]: "maybe" },
        probe: () => ({ usable: false, reason: "no userns" }),
      }),
    ).toThrow(/Invalid SPECDOJO_AGY_SANDBOX_FALLBACK: maybe/);
  });
});
