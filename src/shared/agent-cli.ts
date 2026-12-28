// agent CLI の実行名と導入の案内（PJR-56WX）。`doctor` と `orchestrator launch` が同じ案内を出す。
import { sharedTranslator } from "./messages/index.js";
import type { OutputLocale } from "./output-locale.js";
import type { AgentProvider } from "./specdojo-config.js";

export type AgentCliProvider = Exclude<AgentProvider, "custom">;

export const AGENT_CLI_EXECUTABLES: Readonly<Record<AgentCliProvider, string>> = {
  claude: "claude",
  codex: "codex",
  antigravity: "agy",
  copilot: "copilot",
  opencode: "opencode",
};

/** npm で入れる CLI のパッケージ。npm で配られない CLI は `AGENT_CLI_SITES` の手順を案内する。 */
const AGENT_CLI_PACKAGES: Readonly<Partial<Record<AgentCliProvider, string>>> = {
  claude: "@anthropic-ai/claude-code",
  codex: "@openai/codex",
  copilot: "@github/copilot",
  opencode: "opencode-ai",
};

const AGENT_CLI_SITES: Readonly<Partial<Record<AgentCliProvider, string>>> = {
  antigravity: "https://antigravity.google/",
};

/**
 * 各 CLI が認証に読む環境変数（API の鍵と token）の名前。`doctor` が、読み込まなくなった `.env` に
 * 残る名前を見分けるのに使う。OpenCode は接続先ごとに名前が違うため、代表的なものだけを置く。
 */
export const AGENT_CLI_CREDENTIAL_NAMES: Readonly<Record<AgentCliProvider, readonly string[]>> = {
  claude: ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN"],
  codex: ["OPENAI_API_KEY", "CODEX_API_KEY"],
  antigravity: ["ANTIGRAVITY_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"],
  copilot: ["COPILOT_GITHUB_TOKEN", "GH_TOKEN", "GITHUB_TOKEN"],
  opencode: ["OPENCODE_API_KEY", "OPENROUTER_API_KEY"],
};

export function isAgentCliProvider(value: string): value is AgentCliProvider {
  return Object.hasOwn(AGENT_CLI_EXECUTABLES, value);
}

/** 足りない agent CLI の入れ方とログインの案内。 */
export function agentCliInstallHint(
  providers: readonly AgentCliProvider[],
  locale?: OutputLocale,
): string {
  const steps = providers.map((provider) => {
    const packageName = AGENT_CLI_PACKAGES[provider];
    return packageName
      ? `npm install -g ${packageName}`
      : `${AGENT_CLI_EXECUTABLES[provider]}: ${AGENT_CLI_SITES[provider] ?? ""}`;
  });
  return sharedTranslator(locale)("agentCli.install", { steps: steps.join(", ") });
}
