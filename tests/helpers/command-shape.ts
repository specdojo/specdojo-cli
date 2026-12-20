import type { Argument, Command, Option } from "commander";
import {
  commandPath,
  commandStability,
  optionStability,
  resolveCommandStability,
  resolveOptionStability,
  type CommandStability,
} from "../../src/shared/command-stability.js";

/** 位置引数の形。説明（人向けの表示）は持たない。 */
export interface ArgumentShape {
  name: string;
  required: boolean;
  variadic: boolean;
  default?: unknown;
  choices?: string[];
}

/** オプションの形。キーは `long`（無ければ `short`）。説明（人向けの表示）は持たない。 */
export interface OptionShape {
  flags: string;
  short?: string;
  long?: string;
  /** 値を取らない `none`、必須の値 `required`、省略できる値 `optional`。 */
  value: "none" | "required" | "optional";
  valueName?: string;
  variadic: boolean;
  mandatory: boolean;
  negate: boolean;
  default?: unknown;
  choices?: string[];
  stability?: CommandStability;
}

export interface CommandShape {
  path: string;
  stability?: CommandStability;
  aliases: string[];
  arguments: ArgumentShape[];
  options: OptionShape[];
}

export interface CommandShapeSnapshot {
  commands: CommandShape[];
}

/** JSON に書けない既定値（関数など）は型名に置き換え、スナップショットを決定的にする。 */
function normalizeDefault(value: unknown): unknown {
  if (value === undefined) return undefined;
  if (typeof value === "function") return "<function>";
  return JSON.parse(JSON.stringify(value)) as unknown;
}

function withOptional<T extends object>(base: T, extra: Record<string, unknown>): T {
  const result: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [key, value] of Object.entries(extra)) {
    if (value !== undefined) result[key] = value;
  }
  return result as T;
}

function argumentShape(argument: Argument): ArgumentShape {
  return withOptional(
    { name: argument.name(), required: argument.required, variadic: argument.variadic },
    {
      default: normalizeDefault(argument.defaultValue),
      choices: argument.argChoices ? [...argument.argChoices] : undefined,
    },
  );
}

export function optionKey(option: Pick<OptionShape, "long" | "short" | "flags">): string {
  return option.long ?? option.short ?? option.flags;
}

function optionShape(path: string, option: Option): OptionShape {
  const valueName = /[<[]([^>\]]+)[>\]]/.exec(option.flags)?.[1];
  const ownStability = resolveOptionStability(path, option);
  const commandStabilityValue = resolveCommandStability(path);
  return withOptional(
    {
      flags: option.flags,
      value: option.required ? "required" : option.optional ? "optional" : "none",
      variadic: option.variadic,
      mandatory: option.mandatory,
      negate: option.negate,
    } as OptionShape,
    {
      short: option.short,
      long: option.long,
      valueName,
      default: normalizeDefault(option.defaultValue),
      choices: option.argChoices ? [...option.argChoices] : undefined,
      // コマンドと区分が異なるオプションだけ書く。
      stability: ownStability !== commandStabilityValue ? ownStability : undefined,
    },
  );
}

/** commander の木を辿り、コマンドの経路ごとの形を経路の順に並べて返す。`help` は除く。 */
export function collectCommandShapes(program: Command): CommandShapeSnapshot {
  const commands: CommandShape[] = [];
  const visit = (command: Command): void => {
    for (const child of command.commands) {
      if (child.name() === "help") continue;
      const path = commandPath(child);
      commands.push(
        withOptional(
          {
            path,
            aliases: [...child.aliases()].sort(),
            arguments: child.registeredArguments.map(argumentShape),
            options: child.options
              .map((option) => optionShape(path, option))
              .sort((a, b) => optionKey(a).localeCompare(optionKey(b))),
          } as CommandShape,
          { stability: resolveCommandStability(path) },
        ),
      );
      visit(child);
    }
  };
  visit(program);
  commands.sort((a, b) => a.path.localeCompare(b.path));
  return { commands };
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** 区分は今の表を正とし、表から消えた経路はスナップショットの区分で判定する。 */
function isStable(
  path: string,
  recorded: CommandStability | undefined,
  table?: Readonly<Record<string, CommandStability>>,
): boolean {
  return (resolveCommandStability(path, table) ?? recorded) === "stable";
}

/**
 * stable のコマンドで既存の呼び出しを壊す変更を列挙する。足すだけの変更
 * （コマンド・別名・省略できるオプション・省略できる末尾の位置引数・選択肢）は含めない。
 */
export function findBreakingChanges(
  baseline: CommandShapeSnapshot,
  current: CommandShapeSnapshot,
  table: Readonly<Record<string, CommandStability>> = commandStability,
  optionTable: Readonly<Record<string, CommandStability>> = optionStability,
): string[] {
  const problems: string[] = [];
  const currentByPath = new Map(current.commands.map((command) => [command.path, command]));

  for (const before of baseline.commands) {
    if (!isStable(before.path, before.stability, table)) continue;
    const after = currentByPath.get(before.path);
    const where = `\`${before.path}\``;
    if (!after) {
      problems.push(`${where}: command removed or renamed`);
      continue;
    }
    for (const alias of before.aliases) {
      if (!after.aliases.includes(alias)) problems.push(`${where}: alias "${alias}" removed`);
    }

    before.arguments.forEach((argument, index) => {
      const now = after.arguments[index];
      if (!now) {
        problems.push(`${where}: argument <${argument.name}> removed`);
        return;
      }
      for (const field of ["name", "required", "variadic", "default"] as const) {
        if (!same(argument[field], now[field])) {
          problems.push(
            `${where}: argument #${index + 1} ${field} changed from ${JSON.stringify(argument[field])} to ${JSON.stringify(now[field])}`,
          );
        }
      }
      for (const choice of argument.choices ?? []) {
        if (now.choices && !now.choices.includes(choice)) {
          problems.push(`${where}: argument <${argument.name}> choice "${choice}" removed`);
        }
      }
    });
    after.arguments.slice(before.arguments.length).forEach((argument) => {
      if (argument.required) {
        problems.push(`${where}: required argument <${argument.name}> added`);
      }
    });

    const currentOptions = new Map(after.options.map((option) => [optionKey(option), option]));
    const baselineOptionKeys = new Set(before.options.map(optionKey));
    for (const option of before.options) {
      const optionStabilityValue =
        optionTable[`${before.path} ${option.flags}`] ??
        resolveCommandStability(before.path, table) ??
        option.stability ??
        before.stability;
      if (optionStabilityValue !== "stable") continue;
      const key = optionKey(option);
      const now = currentOptions.get(key);
      if (!now) {
        problems.push(`${where}: option ${key} removed or renamed`);
        continue;
      }
      for (const field of [
        "short",
        "value",
        "valueName",
        "variadic",
        "negate",
        "default",
      ] as const) {
        if (!same(option[field], now[field])) {
          problems.push(
            `${where}: option ${key} ${field} changed from ${JSON.stringify(option[field])} to ${JSON.stringify(now[field])}`,
          );
        }
      }
      if (!option.mandatory && now.mandatory) {
        problems.push(`${where}: option ${key} became mandatory`);
      }
      for (const choice of option.choices ?? []) {
        if (now.choices && !now.choices.includes(choice)) {
          problems.push(`${where}: option ${key} choice "${choice}" removed`);
        }
      }
    }
    for (const option of after.options) {
      if (option.mandatory && !baselineOptionKeys.has(optionKey(option))) {
        problems.push(`${where}: mandatory option ${optionKey(option)} added`);
      }
    }
  }
  return problems;
}
