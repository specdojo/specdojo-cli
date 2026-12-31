import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { load } from "js-yaml";
import {
  hasMemberCommandSource,
  resolveMemberCommand,
  type ExecDefaultsConfig,
} from "../../../src/exec/agent-config.js";
import { selectCandidates } from "../../../src/exec/run/shared.js";
import type { MemberRoster, ProjectMember } from "../../../src/shared/specdojo-config.js";

function buildMember(overrides: Partial<ProjectMember> = {}): ProjectMember {
  return {
    nickname: "claude-edit-agent",
    display_name: "Claude Edit Agent",
    email: null,
    roles: [],
    type: "agent",
    provider: "claude",
    mode: "edit",
    proficiency: "normal",
    ...overrides,
  };
}

const claudeTemplateConfig: ExecDefaultsConfig = {
  providers: {
    claude: {
      command_template:
        "claude -p --agent {nickname} --settings .specdojo/claude/settings.{mode}.json",
    },
  },
};

const codexTemplateConfig: ExecDefaultsConfig = {
  providers: {
    codex: {
      command_template: 'codex exec --model {model} -c model_reasoning_effort="{effort}"',
      command_params: {
        by_proficiency: {
          normal: { model: "gpt-5.4-mini", effort: "medium" },
          expert: { model: "gpt-5.5", effort: "high" },
        },
      },
    },
  },
};

describe("resolveMemberCommand", () => {
  it.each(["edit", "review", "report"] as const)(
    "builds the shipped Antigravity %s command",
    (mode) => {
      const config = load(
        readFileSync("templates/init-exec-defaults.yaml", "utf8"),
      ) as ExecDefaultsConfig;
      expect(
        resolveMemberCommand(
          config,
          buildMember({ provider: "antigravity", mode, model: "fixture" }),
        ),
      ).toBe(
        `specdojo agent launch --provider antigravity --role ${mode} -- --sandbox --model fixture -p "$(cat)"`,
      );
    },
  );

  it("expands built-in placeholders from member attributes", () => {
    const actual = resolveMemberCommand(claudeTemplateConfig, buildMember());

    expect(actual).toBe(
      "claude -p --agent claude-edit-agent --settings .specdojo/claude/settings.edit.json",
    );
  });

  it("expands the same template differently per member mode", () => {
    const actual = resolveMemberCommand(
      claudeTemplateConfig,
      buildMember({ nickname: "claude-review-agent", mode: "review" }),
    );

    expect(actual).toBe(
      "claude -p --agent claude-review-agent --settings .specdojo/claude/settings.review.json",
    );
  });

  it("expands the report profile for a reporter member", () => {
    const actual = resolveMemberCommand(
      claudeTemplateConfig,
      buildMember({ nickname: "claude-reporter", mode: "report" }),
    );

    expect(actual).toBe(
      "claude -p --agent claude-reporter --settings .specdojo/claude/settings.report.json",
    );
  });

  it("refuses a disabled member selected by name before building a command", () => {
    const member = buildMember({ nickname: "claude-disabled-agent", disabled: true });

    expect(() => resolveMemberCommand(claudeTemplateConfig, member)).toThrow(
      /Cannot launch member claude-disabled-agent: disabled in \.specdojo\/agent-members\.yaml/,
    );
  });

  it("refuses a disabled member even when a command override (routing) is set", () => {
    const member = buildMember({
      nickname: "claude-disabled-agent",
      disabled: true,
      command: "custom-agent run",
    });

    expect(() => resolveMemberCommand({}, member)).toThrow(
      /Cannot launch member claude-disabled-agent: disabled in \.specdojo\/agent-members\.yaml/,
    );
  });

  it("skips a disabled member and moves on to the next candidate when choosing a fallback", () => {
    const roster: MemberRoster = {
      version: 1,
      members: [
        buildMember({ nickname: "disabled-first", disabled: true, priority: 1 }),
        buildMember({ nickname: "enabled-second", priority: 2 }),
      ],
    };

    const actual = selectCandidates(
      { capabilities: [] },
      roster,
      "edit",
      undefined,
      claudeTemplateConfig,
    );

    expect(actual.map((m) => m.nickname)).toEqual(["enabled-second"]);
  });

  it("expands by_proficiency variables for the member's proficiency", () => {
    const normal = resolveMemberCommand(
      codexTemplateConfig,
      buildMember({ nickname: "codex-edit-agent", provider: "codex", proficiency: "normal" }),
    );
    const expert = resolveMemberCommand(
      codexTemplateConfig,
      buildMember({
        nickname: "codex-expert-edit-agent",
        provider: "codex",
        proficiency: "expert",
      }),
    );

    expect(normal).toBe('codex exec --model gpt-5.4-mini -c model_reasoning_effort="medium"');
    expect(expert).toBe('codex exec --model gpt-5.5 -c model_reasoning_effort="high"');
  });

  it("uses the concrete member model as the {model} source of truth", () => {
    const actual = resolveMemberCommand(
      codexTemplateConfig,
      buildMember({
        nickname: "sol-executor",
        provider: "codex",
        model: "gpt-5.6-sol",
        proficiency: "expert",
      }),
    );

    expect(actual).toBe('codex exec --model gpt-5.6-sol -c model_reasoning_effort="high"');
  });

  it("uses the concrete member effort as the {effort} source of truth over command_params", () => {
    const withoutParams: ExecDefaultsConfig = {
      providers: {
        codex: {
          command_template: 'codex exec --model {model} -c model_reasoning_effort="{effort}"',
        },
      },
    };
    const layeredConfig: ExecDefaultsConfig = {
      providers: {
        codex: {
          command_template: 'codex exec --model {model} -c model_reasoning_effort="{effort}"',
          command_params: {
            by_mode: { edit: { effort: "low" } },
            by_proficiency: { normal: { effort: "medium" }, expert: { effort: "high" } },
            by_nickname: { "sol-executor": { effort: "high" } },
          },
        },
      },
    };

    expect(
      resolveMemberCommand(
        withoutParams,
        buildMember({
          nickname: "luna-executor",
          provider: "codex",
          model: "gpt-6-luna",
          effort: "low",
        }),
      ),
    ).toBe('codex exec --model gpt-6-luna -c model_reasoning_effort="low"');
    expect(
      resolveMemberCommand(
        layeredConfig,
        buildMember({
          nickname: "sol-executor",
          provider: "codex",
          model: "gpt-6.1-sol",
          effort: "xhigh",
          proficiency: "expert",
        }),
      ),
    ).toBe('codex exec --model gpt-6.1-sol -c model_reasoning_effort="xhigh"');
    expect(
      resolveMemberCommand(
        layeredConfig,
        buildMember({
          nickname: "sol-executor",
          provider: "codex",
          model: "gpt-6.1-sol",
          proficiency: "normal",
        }),
      ),
    ).toBe('codex exec --model gpt-6.1-sol -c model_reasoning_effort="high"');
    expect(
      resolveMemberCommand(
        layeredConfig,
        buildMember({
          nickname: "luna-executor",
          provider: "codex",
          model: "gpt-6-luna",
          proficiency: "normal",
        }),
      ),
    ).toBe('codex exec --model gpt-6-luna -c model_reasoning_effort="medium"');
  });

  it("ignores member effort when the provider command_template has no {effort} placeholder", () => {
    const actual = resolveMemberCommand(claudeTemplateConfig, buildMember({ effort: "high" }));

    expect(actual).toBe(
      "claude -p --agent claude-edit-agent --settings .specdojo/claude/settings.edit.json",
    );
  });

  it("expands by_mode variables for the member's mode", () => {
    const config: ExecDefaultsConfig = {
      providers: {
        copilot: {
          command_template: 'copilot -p --agent {nickname} --allow-tool "{allow_tools}"',
          command_params: {
            by_mode: {
              edit: { allow_tools: "read,write" },
              review: { allow_tools: "read" },
            },
          },
        },
      },
    };

    const actual = resolveMemberCommand(
      config,
      buildMember({ nickname: "copilot-review-agent", provider: "copilot", mode: "review" }),
    );

    expect(actual).toBe('copilot -p --agent copilot-review-agent --allow-tool "read"');
  });

  it("supports report-specific command variables without changing task modes", () => {
    const config: ExecDefaultsConfig = {
      providers: {
        claude: {
          command_template: "claude -p --agent {nickname} --settings {settings}",
          command_params: {
            by_mode: {
              report: { settings: ".specdojo/claude/settings.report.json" },
            },
          },
        },
      },
    };

    const actual = resolveMemberCommand(
      config,
      buildMember({ nickname: "claude-reporter", mode: "report" }),
    );

    expect(actual).toBe(
      "claude -p --agent claude-reporter --settings .specdojo/claude/settings.report.json",
    );
  });

  it("prefers the member-level command override over the provider template", () => {
    const actual = resolveMemberCommand(
      claudeTemplateConfig,
      buildMember({ command: "custom-agent run --profile special" }),
    );

    expect(actual).toBe("custom-agent run --profile special");
  });

  it("returns undefined when the member has no override and the provider has no template", () => {
    const actual = resolveMemberCommand({}, buildMember({ provider: "custom" }));

    expect(actual).toBeUndefined();
  });

  it("throws with member context when a placeholder stays unresolved", () => {
    const member = buildMember({
      nickname: "codex-edit-agent",
      provider: "codex",
      proficiency: undefined,
    });

    expect(() => resolveMemberCommand(codexTemplateConfig, member)).toThrow(
      /\{model\}.*providers\.codex\.command_template.*codex-edit-agent/,
    );
  });

  it("resolves command variables by nickname, proficiency, then mode", () => {
    const config: ExecDefaultsConfig = {
      providers: {
        codex: {
          command_template: "codex exec --model {model} --effort {effort}",
          command_params: {
            by_mode: { edit: { model: "from-mode", effort: "low" } },
            by_proficiency: { normal: { model: "from-proficiency", effort: "medium" } },
            by_nickname: { "codex-special": { model: "from-nickname" } },
          },
        },
      },
    };

    expect(
      resolveMemberCommand(config, buildMember({ nickname: "codex-special", provider: "codex" })),
    ).toBe("codex exec --model from-nickname --effort medium");
    expect(resolveMemberCommand(config, buildMember({ provider: "codex" }))).toBe(
      "codex exec --model from-proficiency --effort medium",
    );
  });

  it("rejects a nickname carrying shell metacharacters before building a command", () => {
    const member = buildMember({ nickname: "x; rm -rf /" });

    expect(() => resolveMemberCommand(claudeTemplateConfig, member)).toThrow(
      /Invalid nickname .*shell: true/,
    );
  });

  it("rejects a nickname that violates the schema pattern", () => {
    const member = buildMember({ nickname: "$(whoami)" });

    expect(() => resolveMemberCommand(claudeTemplateConfig, member)).toThrow(
      /Invalid nickname.*agent-members\.schema\.yaml/,
    );
  });

  it("throws when command_params redefines a built-in variable", () => {
    const config: ExecDefaultsConfig = {
      providers: {
        claude: {
          command_template: "claude -p --agent {nickname}",
          command_params: {
            by_mode: { edit: { nickname: "hijacked" } },
          },
        },
      },
    };

    expect(() => resolveMemberCommand(config, buildMember())).toThrow(
      /must not redefine built-in variable \{nickname\}/,
    );
  });

  it("throws when by_nickname redefines a built-in variable", () => {
    const config: ExecDefaultsConfig = {
      providers: {
        claude: {
          command_template: "claude -p --agent {nickname}",
          command_params: {
            by_nickname: { "claude-edit-agent": { nickname: "hijacked" } },
          },
        },
      },
    };

    expect(() => resolveMemberCommand(config, buildMember())).toThrow(
      /must not redefine built-in variable \{nickname\}/,
    );
  });
});

describe("hasMemberCommandSource", () => {
  it("accepts a member with a command override and no template", () => {
    const actual = hasMemberCommandSource({}, buildMember({ provider: "custom", command: "run" }));

    expect(actual).toBe(true);
  });

  it("accepts a member whose provider declares a command_template", () => {
    const actual = hasMemberCommandSource(claudeTemplateConfig, buildMember());

    expect(actual).toBe(true);
  });

  it("rejects a member with neither an override nor a provider template", () => {
    const actual = hasMemberCommandSource({}, buildMember());

    expect(actual).toBe(false);
  });
});
