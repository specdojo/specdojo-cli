// 上げる先の版のお知らせから、移行の計画を組み立てて示す（PJR-370Y）。
//
// 計画の段の順は「入れる前の段（今の版で流す run と人が行う manual）→ 設定の書き換え
// （edit_config）→ 新しい版を入れる → 入れた後の段（新しい版で流す）→ 配った写しの確かめ」。
// 同じ時の段は、project の ID 順、お知らせの ID 順、お知らせの中の段の順に並べる。

import { describeConfigOperation } from "./edit-config.js";
import { formatCommand } from "./package-manager.js";
import { expandNoticeText, noticeConditionsApply, noticeVersionApplies } from "./notices.js";

/** 配った写しの確かめに流す本体のコマンド（PJR-YZEV）。 */
export const FILES_CHECK_ARGS = ["update", "--files-only"];

/** @param {string} text */
function singleLine(text) {
  return text.replace(/\s+/gu, " ").trim();
}

/**
 * 計画を組み立てる。
 * @param {import("./plan.d.ts").PlanInput} input
 * @returns {import("./plan.d.ts").Plan}
 */
export function buildPlan(input) {
  const applies = input.applies ?? noticeConditionsApply;
  const updating = input.installCommands.length > 0;
  /** @type {import("./plan.d.ts").Plan["notices"]} */
  const notices = [];
  /** @type {string[]} */
  const blocked = [];
  /** @type {Record<"before_install" | "config" | "after_install", import("./plan.d.ts").PlanStep[]>} */
  const phases = { before_install: [], config: [], after_install: [] };

  for (const project of input.projects) {
    for (const notice of input.notices) {
      if (!noticeVersionApplies(notice, input.targetVersion)) continue;
      if (!applies(notice, project)) continue;
      /** @param {string} text */
      const expand = (text) => expandNoticeText(text, project);
      /** @param {string} text */
      const display = (text) => singleLine(expand(text) ?? text);
      const entering = !noticeVersionApplies(notice, input.currentVersion);
      notices.push({
        projectId: project.projectId,
        noticeId: notice.id,
        title: display(notice.title),
        summary: display(notice.summary),
        verification: notice.verification.map(display),
      });
      if (notice.before_update && !entering) {
        blocked.push(
          `${project.projectId}: ${notice.id} must be finished with a specdojo version older than ${notice.versions.min}, but ${input.currentVersion} is installed. Install a version older than ${notice.versions.min} first (npm install -D specdojo@<version>), then run the update again.`,
        );
        continue;
      }
      notice.steps.forEach((step, index) => {
        const id = `${project.projectId}:${notice.id}#${index + 1}`;
        const base = {
          id,
          projectId: project.projectId,
          noticeId: notice.id,
          ...(step.description ? { description: display(step.description) } : {}),
        };
        if (step.run) {
          const args = step.run.map(expand);
          if (args.some((arg) => arg === undefined)) {
            blocked.push(
              `${id}: cannot fill the arguments of run (${step.run.join(" ")}) from the project's settings.`,
            );
            return;
          }
          phases[step.when].push({
            ...base,
            phase: step.when,
            kind: "run",
            args: /** @type {string[]} */ (args),
          });
        } else if (step.edit_config) {
          phases.config.push({
            ...base,
            phase: "config",
            kind: "edit_config",
            operations: step.edit_config,
          });
        } else {
          phases[step.when].push({
            ...base,
            phase: step.when,
            kind: "manual",
            text: display(step.manual ?? ""),
          });
        }
      });
    }
  }

  /** @type {import("./plan.d.ts").PlanStep[]} */
  const steps = [...phases.before_install, ...phases.config];
  if (updating) {
    steps.push({
      id: "install",
      phase: "install",
      kind: "install",
      commands: input.installCommands,
    });
  }
  steps.push(...phases.after_install);
  steps.push({
    id: "distributed-files",
    phase: "after_install",
    kind: "files",
    args: [...FILES_CHECK_ARGS],
  });
  return {
    currentVersion: input.currentVersion,
    targetVersion: input.targetVersion,
    updating,
    notices,
    blocked,
    steps,
  };
}

/**
 * 段を 1 行の文にする。
 * @param {import("./plan.d.ts").PlanStep} step
 */
export function describeStep(step) {
  const suffix = step.description ? ` — ${step.description}` : "";
  switch (step.kind) {
    case "run":
      return `run: npx specdojo ${(step.args ?? []).join(" ")}${suffix}`;
    case "edit_config":
      return `edit .specdojo/specdojo.config.json projects.${step.projectId}: ${(step.operations ?? []).map(describeConfigOperation).join("; ")}${suffix}`;
    case "manual":
      return `by hand (not run): ${step.text ?? ""}`;
    case "install":
      return `install: ${(step.commands ?? []).map(formatCommand).join(" && ")}`;
    default:
      return `check the distributed files: npx specdojo ${(step.args ?? []).join(" ")}`;
  }
}

/**
 * 計画を示す文にする。
 * @param {import("./plan.d.ts").Plan} plan
 */
export function formatPlan(plan) {
  const lines = [
    plan.updating
      ? `Update plan: specdojo ${plan.currentVersion} -> ${plan.targetVersion}`
      : `Plan: specdojo ${plan.currentVersion} (already at the target version; nothing to install)`,
  ];
  if (plan.notices.length > 0) {
    lines.push("", "Migration notices that apply:");
    for (const notice of plan.notices) {
      lines.push(`  - ${notice.projectId}: ${notice.noticeId} — ${notice.title}`);
      lines.push(`    ${notice.summary}`);
    }
  }
  if (plan.blocked.length > 0) {
    lines.push("", "Cannot run this plan:");
    for (const reason of plan.blocked) lines.push(`  - ${reason}`);
    return `${lines.join("\n")}\n`;
  }
  /** @type {Record<string, string>} */
  const headings = {
    before_install: `Before installing (with specdojo ${plan.currentVersion}):`,
    config: "Rewrite the settings:",
    install: "Install:",
    after_install: `After installing (with specdojo ${plan.targetVersion}):`,
  };
  let phase = "";
  plan.steps.forEach((step, index) => {
    if (step.phase !== phase) {
      phase = step.phase;
      lines.push("", headings[phase] ?? phase);
    }
    const label = step.noticeId ? ` [${step.id}]` : "";
    lines.push(`  ${index + 1}.${label} ${describeStep(step)}`);
  });
  if (plan.steps.some((step) => step.kind === "manual")) {
    lines.push(
      "",
      "Steps done by hand stop the update until you confirm them: answer y when asked, or pass --done <step id> (for example --done " +
        `${plan.steps.find((step) => step.kind === "manual")?.id ?? ""}) after doing them.`,
    );
  }
  return `${lines.join("\n")}\n`;
}
