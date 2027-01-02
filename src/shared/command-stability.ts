import type { Command, Option } from "commander";

export type CommandStability = "stable" | "experimental";

/**
 * CLI のコマンドとオプションの安定度の正本。
 * キーは最上位のコマンド名、またはその下のサブコマンドまでの空白区切りの経路。
 * サブコマンドに個別の指定がなければ、親のコマンドの区分を引き継ぐ。
 * 初期値は PJR-9KF7 の案。確定は PJR-XFVY で行う。
 */
export const commandStability: Readonly<Record<string, CommandStability>> = {
  init: "stable",
  update: "stable",
  build: "stable",
  register: "stable",
  // 監視の部品とともに出力の形が動くため（PJR-R9MT）。
  "register changes": "experimental",
  // 記帳の commit のまとめ方が変わる途中のため（PJR-TWKF）。
  "register log": "experimental",
  // 出力の形を、使いながら決めるため（PJR-453M）。
  "register show": "experimental",
  kata: "stable",
  exec: "experimental",
  "exec run": "stable",
  "exec status": "stable",
  "exec validate": "stable",
  "exec plan": "stable",
  catalog: "experimental",
  "catalog validate": "stable",
  config: "stable",
  project: "experimental",
  deliverable: "experimental",
  schedule: "experimental",
  index: "experimental",
  "test-docs": "experimental",
  trace: "experimental",
  routine: "experimental",
  job: "experimental",
  watch: "experimental",
  where: "stable",
  doctor: "stable",
  playbook: "experimental",
  grade: "experimental",
  devcontainer: "experimental",
  orchestrator: "experimental",
  // PTY で包む起動と通知の注入。端末ごとの確かめが残るため（PJR-QSYP）。
  "orchestrator attach": "experimental",
  // 統括と個別の伝言。実地の試しで上限・期限・出力の形を直すため（PJR-92JY）。
  "orchestrator message": "experimental",
  coordinator: "experimental",
  agent: "experimental",
  git: "experimental",
  "guarded-push": "experimental",
  "push-range": "experimental",
  "wait-checks": "experimental",
  notice: "experimental",
  "yaml-pages": "experimental",
  dashboard: "experimental",
};

/**
 * コマンドの区分と異なるオプションだけを、`<コマンドの経路> <フラグ>` のキーで書く。
 * 書かれていないオプションは、属するコマンドの区分と同じ扱いにする。
 */
export const optionStability: Readonly<Record<string, CommandStability>> = {};

export function commandPath(command: Command): string {
  const names: string[] = [];
  for (let current: Command | null = command; current?.parent; current = current.parent) {
    names.unshift(current.name());
  }
  return names.join(" ");
}

/** 経路から最も近い親までさかのぼって区分を引く。見つからなければ undefined。 */
export function resolveCommandStability(
  path: string,
  table: Readonly<Record<string, CommandStability>> = commandStability,
): CommandStability | undefined {
  const parts = path.split(" ");
  for (let length = parts.length; length > 0; length -= 1) {
    const found = table[parts.slice(0, length).join(" ")];
    if (found) return found;
  }
  return undefined;
}

export function resolveOptionStability(
  commandPathName: string,
  option: Option,
  commandTable: Readonly<Record<string, CommandStability>> = commandStability,
  optionTable: Readonly<Record<string, CommandStability>> = optionStability,
): CommandStability | undefined {
  return (
    optionTable[`${commandPathName} ${option.flags}`] ??
    resolveCommandStability(commandPathName, commandTable)
  );
}

export function stabilityLabel(stability: CommandStability): string {
  return `[${stability}]`;
}

function labelledDescription(description: string, stability: CommandStability): string {
  const label = stabilityLabel(stability);
  return description.endsWith(label) ? description : `${description} ${label}`;
}

/**
 * 区分を `--help` に出す。区分を個別に持つコマンド（最上位と、表に経路がある
 * サブコマンド）の説明の末尾に `[stable]` / `[experimental]` を付け、区分と異なる
 * オプションの説明にも同じ印を付ける。
 */
export function applyStabilityLabels(
  program: Command,
  commandTable: Readonly<Record<string, CommandStability>> = commandStability,
  optionTable: Readonly<Record<string, CommandStability>> = optionStability,
): void {
  const visit = (command: Command): void => {
    for (const child of command.commands) {
      const path = commandPath(child);
      const own = commandTable[path];
      if (own) child.description(labelledDescription(child.description(), own));
      for (const option of child.options) {
        const override = optionTable[`${path} ${option.flags}`];
        if (override && override !== resolveCommandStability(path, commandTable)) {
          option.description = labelledDescription(option.description, override);
        }
      }
      visit(child);
    }
  };
  visit(program);
}

/** 区分が決まっていない最上位のコマンド名（hidden を含む）を返す。 */
export function findUnclassifiedTopLevelCommands(
  program: Command,
  table: Readonly<Record<string, CommandStability>> = commandStability,
): string[] {
  return program.commands
    .map((command) => command.name())
    .filter((name) => name !== "help" && table[name] === undefined)
    .sort();
}
