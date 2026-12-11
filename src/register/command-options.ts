import type { Command, OptionValues } from "commander";
import { warnDeprecated } from "../shared/deprecation.js";
import type {
  RegisterCommandDependencies,
  RegisterMutationContext,
  RegisterMutationResult,
} from "./command-types.js";
import { loadRegisterBatch, type RegisterBatchKind } from "./batch.js";

// register add・update で共有する、繰り返しのオプションの正規化と `--batch` の実行。

export function collectTarget(value: string, previous: string[] = []): string[] {
  return [...previous, value];
}

export function normalizedTargets(values: string[] | undefined): string[] | undefined {
  if (values === undefined) return undefined;
  const targets = [...new Set(values.map((value) => value.trim()).filter(Boolean))];
  if (targets.includes("-")) {
    if (targets.length !== 1) throw new Error("--target - cannot be combined with other targets");
    return undefined;
  }
  if (targets.length === 0) throw new Error("--target must contain a document id");
  return targets;
}

export function normalizedSources(
  values: string[] | undefined,
  allowRemove = false,
): string[] | undefined {
  if (values === undefined) return undefined;
  const sources = [...new Set(values.map((value) => value.trim()).filter(Boolean))];
  if (sources.includes("-")) {
    if (!allowRemove) throw new Error("--source - is only valid with register update");
    if (sources.length !== 1) throw new Error("--source - cannot be combined with other sources");
    return undefined;
  }
  if (sources.length === 0) throw new Error("--source must contain a reference");
  return sources;
}

export type RegisterMutation = (context: RegisterMutationContext) => RegisterMutationResult;

export function assertBatchOnly(
  command: Command,
  keys: readonly string[],
  kind: RegisterBatchKind,
): void {
  for (const key of keys) {
    if (command.getOptionValueSource(key) !== "cli") continue;
    const flag = key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    throw new Error(
      `--${flag} cannot be combined with --batch; write it in the batch file (register ${kind})`,
    );
  }
}

function silently<T>(run: () => T): T {
  const original = process.stdout.write;
  process.stdout.write = (() => true) as typeof process.stdout.write;
  try {
    return run();
  } finally {
    process.stdout.write = original;
  }
}

// 項目ごとの指定を共通のオプション（--project・--commit・-m など）へ重ね、1 回の記帳として流す。
// 1 件でも検査に落ちたら、どの項目も書かない（commit 時は記帳の runner が戻し、
// commit なしでは最初の項目を書く前に全項目を dry-run で検査する）。
export async function runBatch(
  dependencies: RegisterCommandDependencies,
  kind: RegisterBatchKind,
  opts: OptionValues,
  callerDirectory: string,
  build: (itemOpts: OptionValues, callerDirectory: string) => RegisterMutation,
): Promise<void> {
  let mutations: RegisterMutation[];
  try {
    const items = loadRegisterBatch(kind, opts.batch as string, callerDirectory);
    if (kind === "update") {
      const ids = items.map((item) => String(item.id));
      const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
      if (duplicates.length > 0) {
        throw new Error(
          `Batch lists the same item more than once: ${[...new Set(duplicates)].join(", ")}`,
        );
      }
    }
    if (kind === "add") {
      // 同じ batch の項目は検査の時点で個票が無く、dry-run と実書き込みで結果が割れるため参照できない。
      const batchIds = new Set(
        items.flatMap((item) => (typeof item.id === "string" ? [item.id] : [])),
      );
      items.forEach((item, index) => {
        const refs = [
          ...((item.dependsOn as string[] | undefined) ?? []),
          ...((item.from as string[] | undefined) ?? []),
        ];
        const inBatch = refs.filter((ref) => batchIds.has(ref));
        if (inBatch.length > 0) {
          throw new Error(
            `Batch item ${index + 1} refers to ${inBatch.join(", ")}, which is added in the same batch; ` +
              `add the referenced item first, then reference it from a later add or an update batch`,
          );
        }
      });
    }
    const { batch: _batch, ...shared } = opts;
    const itemOpts = items.map((item) => ({ ...shared, ...item }) as OptionValues);
    mutations = itemOpts.map((itemOption) => build(itemOption, callerDirectory));
    if (!opts.commit && !opts.dryRun && itemOpts.length > 1) {
      const real = mutations;
      const dry = itemOpts.map((itemOption) =>
        build({ ...itemOption, dryRun: true }, callerDirectory),
      );
      mutations = real.map((mutate, index) =>
        index > 0
          ? mutate
          : (context) => {
              silently(() => dry.forEach((check) => check(context)));
              return mutate(context);
            },
      );
    }
  } catch (error) {
    dependencies.printCommandError(error);
    return;
  }
  await dependencies.runRegisterMutation(kind, opts, mutations);
}

/** Warn when *-authoring exemplars follow the document in --target instead of using --source. */
export function warnLegacyAuthoringSources(command: "add" | "update"): void {
  warnDeprecated(
    "register --target with *-authoring exemplars after the first target",
    `Pass the document once with --target and each exemplar with --source (e.g. \`specdojo register ${command} ... --target <doc-id> --source <exemplar>\`).`,
  );
}
