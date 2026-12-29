// 起動時の挨拶の指示。`orchestrator launch` と `attach` が、provider CLI の最初の指示として渡す。
// agent は状況を読み、短い挨拶と次の一手を話す。利用者の発言ではないため、文面で読み取りだけを求める。
import type { AgentCliProvider } from "../shared/agent-cli.js";
import { sharedTranslator } from "../shared/messages/index.js";
import type { OutputLocale } from "../shared/output-locale.js";

type GreetingArgumentSpec = {
  /** 利用者が最初の指示を渡す、または対話でない実行にするオプション。 */
  prompt: readonly string[];
  /** 前の会話を続けるオプション。 */
  resume: readonly string[];
  /** 値を 1 つ取るオプション。 */
  value: readonly string[];
  /** 値を省けるオプション。続く引数が `-` で始まらなければ、その 1 つを値とみなす。 */
  optional: readonly string[];
  /** 値をいくつでも取るオプション。 */
  variadic: readonly string[];
};

// 各 CLI のヘルプにある名前。ここに無いオプションは値を取らないものとして扱うため、その後ろの
// 引数は利用者の指示とみなし、挨拶を渡さない（挨拶と利用者の指示の 2 つを渡すより安全な側）。
const GREETING_ARGUMENT_SPECS: Record<AgentCliProvider, GreetingArgumentSpec> = {
  claude: {
    prompt: ["-p", "--print", "--bg", "--background"],
    resume: ["-c", "--continue", "-r", "--resume", "--from-pr", "--teleport", "--fork-session"],
    value: [
      "--agent",
      "--agents",
      "--append-system-prompt",
      "--autocompact",
      "--debug-file",
      "--effort",
      "--environment",
      "--fallback-model",
      "--input-format",
      "--json-schema",
      "--max-budget-usd",
      "--model",
      "-n",
      "--name",
      "--output-format",
      "--permission-mode",
      "--permission-prompts",
      "--plugin-dir",
      "--plugin-url",
      "--remote-control-session-name-prefix",
      "--setting-sources",
      "--settings",
      "--system-prompt",
      "--system-prompt-snapshot",
    ],
    optional: [
      "--cloud",
      "-d",
      "--debug",
      "--prompt-suggestions",
      "--remote-control",
      "-w",
      "--worktree",
    ],
    variadic: [
      "--add-dir",
      "--allowedTools",
      "--allowed-tools",
      "--betas",
      "--disallowedTools",
      "--disallowed-tools",
      "--file",
      "--mcp-config",
      "--tools",
    ],
  },
  // `resume`・`fork`・`exec` などのサブコマンドは位置引数のため、利用者の指示と同じ扱いで渡さない。
  codex: {
    prompt: [],
    resume: [],
    value: [
      "-a",
      "--ask-for-approval",
      "--add-dir",
      "-c",
      "--config",
      "-C",
      "--cd",
      "--disable",
      "--enable",
      "--local-provider",
      "-m",
      "--model",
      "-p",
      "--profile",
      "-s",
      "--sandbox",
    ],
    optional: [],
    variadic: ["-i", "--image"],
  },
  antigravity: {
    prompt: ["-p", "--print", "--prompt", "-i", "--prompt-interactive"],
    resume: ["-c", "--continue", "--conversation"],
    value: [
      "--add-dir",
      "--effort",
      "--input-format",
      "--json-schema",
      "--log-file",
      "--model",
      "--output-format",
      "--print-timeout",
    ],
    optional: [],
    variadic: [],
  },
  copilot: {
    prompt: ["-p", "--prompt", "-i", "--interactive"],
    resume: ["--continue", "--resume"],
    value: ["--add-dir", "--agent", "--config-dir", "--log-dir", "--log-level", "--model"],
    optional: [],
    variadic: ["--allow-tool", "--deny-tool"],
  },
  opencode: {
    prompt: ["--prompt"],
    resume: ["-c", "--continue", "-s", "--session", "--fork"],
    value: ["--agent", "--hostname", "--log-level", "-m", "--model", "--port"],
    optional: [],
    variadic: [],
  },
};

/**
 * 利用者が `--` の後に渡した引数から、挨拶の指示を渡してよいかを決める。利用者が最初の指示を渡した
 * とき（位置引数、`-i`・`--prompt` など）と、前の会話を続けるとき（`--continue`・`--resume`・codex の
 * `resume` など）は渡さない。
 */
export function orchestratorGreetingAllowed(
  provider: AgentCliProvider,
  providerArgs: readonly string[],
): boolean {
  const spec = GREETING_ARGUMENT_SPECS[provider];
  for (let index = 0; index < providerArgs.length; index++) {
    const arg = providerArgs[index]!;
    if (!arg.startsWith("-") || arg === "--") return false;
    // agy は、長いオプションを `-` 1 つでも受け付ける（`antigravitySessionArguments` と同じ扱い）。
    const flag =
      provider === "antigravity" && !arg.startsWith("--") && arg.length > 2 ? `-${arg}` : arg;
    const equals = flag.startsWith("--") ? flag.indexOf("=") : -1;
    const name = equals < 0 ? flag : flag.slice(0, equals);
    if (spec.prompt.includes(name) || spec.resume.includes(name)) return false;
    if (equals >= 0) continue;
    const nextIsValue = (): boolean => {
      const next = providerArgs[index + 1];
      return next !== undefined && !next.startsWith("-");
    };
    if (spec.value.includes(name)) {
      index++;
    } else if (spec.optional.includes(name)) {
      if (nextIsValue()) index++;
    } else if (spec.variadic.includes(name)) {
      while (nextIsValue()) index++;
    }
  }
  return true;
}

/** 挨拶の指示の文。Windows の `.cmd` の起動でも渡せるよう、改行の無い 1 行にする。 */
export function orchestratorGreetingText(locale?: OutputLocale): string {
  return sharedTranslator(locale)("orchestrator.greetingInstruction");
}

/**
 * 挨拶の指示を provider に渡す引数。呼び出し側は、ほかの引数より前に置く。後ろに置くと、claude の
 * `--disallowedTools` のように値をいくつでも取るオプションに取り込まれる。
 */
export function orchestratorGreetingArguments(
  provider: AgentCliProvider,
  greeting: string,
): string[] {
  switch (provider) {
    case "claude":
    case "codex":
      return [greeting];
    case "antigravity":
    case "copilot":
      return ["-i", greeting];
    case "opencode":
      return ["--prompt", greeting];
  }
}
