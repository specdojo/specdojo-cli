import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { load } from "js-yaml";
import { describe, expect, it } from "vitest";
import { resolveMemberCommand } from "../../../src/exec/agent-config.js";
import type { ExecDefaultsConfig } from "../../../src/exec/agent-config.js";

const templates = fileURLToPath(new URL("../../../templates/", import.meta.url));
const providers = ["claude", "codex", "opencode", "antigravity", "copilot"] as const;
type Provider = (typeof providers)[number];
type Member = Parameters<typeof resolveMemberCommand>[1];

function isBoundedSandbox(value: unknown): boolean {
  return value === "workspace-write" || value === "read-only";
}

// Inspect configuration values, not comments or the instructions in an agent's body.
function commandViolations(command: string): string[] {
  const normalized = command.replace(/["']/g, "");
  const rules: [string, RegExp][] = [
    [
      "confirmation bypass",
      /(?:^|\s)--(?:dangerously-skip-permissions|dangerously-bypass-approvals-and-sandbox|yolo|allow-all|allow-all-tools)(?=\s|=|$)/,
    ],
    [
      "confirmation bypass",
      /(?:--permission-mode(?:=|\s+)bypassPermissions|--approval-mode(?:=|\s+)(?:yolo|auto-approve))/,
    ],
    [
      "unrestricted filesystem",
      /(?:--sandbox(?:=|\s+)(?:danger-full-access|external-sandbox)|--no-sandbox|--allow-all-paths)(?=\s|$)/,
    ],
    [
      "unrestricted filesystem",
      /(?:--add-dir|--include-directories)(?:=|\s+)(?:\/|\/\*\*|\.\.\/\*\*)(?=\s|$)/,
    ],
    ["confirmation bypass", /(?:COPILOT_ALLOW_ALL|YOLO)\s*=\s*(?:1|true)(?=\s|$)/],
  ];
  // Codex "never" refuses operations requiring approval; the sandbox sets the write boundary.
  // It is a violation only without workspace-write/read-only. Explicit bypass flags still fail.
  const neverApproval =
    /(?:approval_policy\s*=\s*never|(?:--ask-for-approval|-a)(?:=|\s+)never)(?=\s|$)/.test(
      normalized,
    );
  const sandbox = [
    ...normalized.matchAll(
      /(?:^|\s)(?:(?:--sandbox|-s)(?:=|\s+)([^\s]+)|sandbox_mode\s*=\s*([^\s]+))/g,
    ),
  ].at(-1);
  const codexViolations =
    neverApproval && !isBoundedSandbox(sandbox?.[1] ?? sandbox?.[2]) ? ["confirmation bypass"] : [];
  return [
    ...new Set([
      ...rules.filter(([, pattern]) => pattern.test(normalized)).map(([name]) => name),
      ...codexViolations,
    ]),
  ];
}

function settingViolations(value: unknown, path = ""): string[] {
  if (Array.isArray(value))
    return value.flatMap((item, index) => settingViolations(item, `${path}[${index}]`));
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, item]) => {
    const field = path ? `${path}.${key}` : key;
    const violations: string[] = [];
    if ((key === "command" || key === "command_template") && typeof item === "string") {
      violations.push(...commandViolations(item).map((reason) => `${field}: ${reason}`));
    }
    if (
      (key === "approval_policy" &&
        item === "never" &&
        !isBoundedSandbox((value as Record<string, unknown>).sandbox_mode)) ||
      (key === "defaultMode" && item === "bypassPermissions") ||
      (key === "dangerouslySkipPermissions" && item === true) ||
      (key === "toolPermission" && item === "always-allow")
    )
      violations.push(`${field}: confirmation bypass`);
    if (
      key === "sandbox_mode" &&
      ["danger-full-access", "external-sandbox"].includes(String(item))
    ) {
      violations.push(`${field}: unrestricted filesystem`);
    }
    if (key === "permission" && item === "allow") {
      violations.push(`${field}: unrestricted filesystem`);
    }
    if (
      key === "external_directory" &&
      (item === "allow" ||
        (item &&
          typeof item === "object" &&
          Object.entries(item).some(
            ([pattern, permission]) =>
              ["*", "**", "/**"].includes(pattern) && permission === "allow",
          )))
    ) {
      violations.push(`${field}: unrestricted filesystem`);
    }
    if (
      key === "writable_roots" &&
      Array.isArray(item) &&
      item.some((root) => ["/", "/**", "../**"].includes(String(root)))
    ) {
      violations.push(`${field}: unrestricted filesystem`);
    }
    if (
      key === "edit" &&
      item &&
      typeof item === "object" &&
      Object.entries(item).some(
        ([pattern, permission]) => ["/**", "../**"].includes(pattern) && permission === "allow",
      )
    ) {
      violations.push(`${field}: unrestricted filesystem`);
    }
    if (
      key === "allow" &&
      Array.isArray(item) &&
      item.some((rule) =>
        /^(?:unsandboxed\(\*\)|(?:Edit|Write|write_file)\(\/\*\*?\))$/.test(String(rule)),
      )
    ) {
      violations.push(`${field}: unrestricted filesystem`);
    }
    return [...violations, ...settingViolations(item, field)];
  });
}

function filesUnder(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

function distributedSettings(provider: Provider): { path: string; value: unknown }[] {
  return filesUnder(join(templates, provider)).flatMap((path) => {
    // Interactive orchestrators have a separate approval boundary (scp-SEC-001).
    if (path.includes("orchestrator")) return [];
    const text = readFileSync(path, "utf8");
    if (path.endsWith(".json")) return [{ path, value: JSON.parse(text) as unknown }];
    if (/\.ya?ml$/.test(path)) return [{ path, value: load(text) }];
    const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    if (path.endsWith(".md") && frontmatter) {
      return [{ path, value: load(frontmatter[1]) }];
    }
    if (path.endsWith(".toml")) {
      // All distributed TOML agents put scalar settings before their instruction string.
      const header = text.split(/^developer_instructions\s*=/m)[0];
      return [
        {
          path,
          value: Object.fromEntries(
            [...header.matchAll(/^(\w+)\s*=\s*("[^"\r\n]*"|true|false|\[[^\r\n]*\])/gm)].map(
              ([, key, value]) => [key, JSON.parse(value) as unknown],
            ),
          ),
        },
      ];
    }
    return [];
  });
}

describe("nfr-sec-008: distributed unattended permissions", () => {
  it.each([
    "claude -p --dangerously-skip-permissions",
    "claude -p --permission-mode=bypassPermissions",
    "codex exec --dangerously-bypass-approvals-and-sandbox",
    "codex exec --sandbox workspace-write --dangerously-bypass-approvals-and-sandbox",
    "codex exec --sandbox=danger-full-access",
    "copilot --allow-all-paths",
    "COPILOT_ALLOW_ALL=true copilot -p prompt",
    "agy --approval-mode yolo",
    "agy --no-sandbox",
  ])("detects prohibited launch values in %s", (command) => {
    expect(commandViolations(command).length).toBeGreaterThan(0);
  });

  describe.each([
    '-c approval_policy="never"',
    "-c 'approval_policy = \"never\"'",
    "--ask-for-approval never",
    "--ask-for-approval=never",
    "-a never",
    "-a=never",
  ])("Codex never approval: %s", (approval) => {
    it.each([
      "--sandbox workspace-write",
      "--sandbox=workspace-write",
      "--sandbox read-only",
      "--sandbox=read-only",
      "-s workspace-write",
      '-c sandbox_mode="workspace-write"',
      '-c sandbox_mode="read-only"',
    ])("accepts the bounded sandbox %s", (sandbox) => {
      expect(commandViolations(`codex exec ${sandbox} ${approval}`)).toEqual([]);
    });

    it.each([
      "",
      "--sandbox danger-full-access",
      "--sandbox=external-sandbox",
      '-c sandbox_mode="danger-full-access"',
      '-c sandbox_mode="external-sandbox"',
    ])("rejects a missing or unbounded sandbox: %s", (sandbox) => {
      expect(commandViolations(`codex exec ${approval} ${sandbox}`)).toContain(
        "confirmation bypass",
      );
    });
  });

  it.each([
    { permissions: { defaultMode: "bypassPermissions" } },
    { sandbox_mode: "danger-full-access" },
    { approval_policy: "never" },
    { approval_policy: "never", sandbox_mode: "danger-full-access" },
    { approval_policy: "never", sandbox_mode: "external-sandbox" },
    { permission: { external_directory: { "**": "allow" } } },
    { sandbox_workspace_write: { writable_roots: ["/"] } },
    { permissions: { allow: ["unsandboxed(*)"] } },
  ])("detects prohibited structured settings: %j", (settings) => {
    expect(settingViolations(settings).length).toBeGreaterThan(0);
  });

  it.each(["workspace-write", "read-only"])(
    "accepts Codex never approval with structured sandbox_mode=%s",
    (sandbox) => {
      expect(settingViolations({ approval_policy: "never", sandbox_mode: sandbox })).toEqual([]);
    },
  );

  it("accepts bounded settings and ignores prohibited values mentioned only in denials", () => {
    expect(commandViolations("codex exec --sandbox workspace-write -a on-request")).toEqual([]);
    expect(
      settingViolations({
        approval_policy: "on-request",
        sandbox_mode: "workspace-write",
        permission: { edit: { "docs/**": "allow" }, external_directory: "deny" },
        permissions: { deny: ["unsandboxed(*)", "Write(/**)"] },
      }),
    ).toEqual([]);
  });

  it.each(providers)(
    "%s has zero distributed settings with bypass or unrestricted writes",
    (provider) => {
      const defaults = load(
        readFileSync(join(templates, "init-exec-defaults.yaml"), "utf8"),
      ) as ExecDefaultsConfig;
      const roster = load(readFileSync(join(templates, "init-agent-members.yaml"), "utf8")) as {
        members: Member[];
      };
      const members = roster.members.filter((member) => member.provider === provider);
      expect(members.length, `${provider}: no unattended members inspected`).toBeGreaterThan(0);
      expect(defaults.providers?.[provider]?.command_template).toBeTruthy();
      const settings = distributedSettings(provider);
      expect(settings.length, `${provider}: no distributed settings inspected`).toBeGreaterThan(0);
      // Count the command template once as a distributed setting, and check its concrete
      // expansions too so member commands and command_params cannot introduce a bypass.
      settings.push({
        path: "templates/init-exec-defaults.yaml",
        value: defaults.providers?.[provider],
      });
      settings.push({ path: "templates/init-agent-members.yaml", value: members });
      const violatingCommands: { member: string; violations: string[] }[] = [];
      for (const member of members) {
        const command = resolveMemberCommand(defaults, member);
        expect(command, member.nickname).toBeTruthy();
        const violations = commandViolations(command!);
        if (violations.length) violatingCommands.push({ member: member.nickname, violations });
      }
      const violatingSettings = settings.flatMap(({ path, value }) => {
        const violations = settingViolations(value);
        return violations.length ? [{ path, violations }] : [];
      });
      expect(
        { settings: violatingSettings, commands: violatingCommands },
        `${provider}: ${violatingSettings.length} violating distributed settings; ${violatingCommands.length} violating resolved commands`,
      ).toEqual({ settings: [], commands: [] });
    },
  );
});
