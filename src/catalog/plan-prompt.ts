// Renders the agent instruction for DCT plan judgment. The instruction is plain Markdown
// so it can be piped into any SpecDojo agent execution path; no agent product API is
// wired into the CLI. The agent's only output is a dct-plan-<domain>.yaml that conforms
// to dct-plan.schema.yaml — never free-form prose and never a catalog file.

import type { OutputLocale } from "../shared/output-locale.js";
import { catalogTranslator } from "./messages/index.js";
import type { DctPlanInput } from "./plan.js";

export type PlanPromptOptions = {
  projectId: string;
  domain: string;
  templateId: string;
  templateRelPath: string;
  planRelPath: string;
  schemaRelPath: string;
  inputs: DctPlanInput[];
  planExists: boolean;
  locale?: OutputLocale;
};

export function renderPlanPrompt(options: PlanPromptOptions): string {
  const { projectId, domain, templateId, templateRelPath, planRelPath, schemaRelPath } = options;
  const t = catalogTranslator(options.locale);
  const existingCatalogs = options.inputs.filter((input) => input.kind === "existing-catalog");
  return [
    t("prompt.title", { domain }),
    "",
    t("prompt.intro", { project: projectId, domain }),
    "",
    t("prompt.output.heading"),
    "",
    t("prompt.output.path", { path: planRelPath }),
    t("prompt.output.schema", { path: schemaRelPath }),
    t("prompt.output.yamlOnly"),
    t("prompt.output.notCatalog"),
    "",
    t("prompt.input.heading"),
    "",
    t("prompt.input.templateLine", { path: templateRelPath, id: templateId }),
    ...(options.inputs.length === 0 ? [t("prompt.input.missing")] : []),
    ...options.inputs.map((input) =>
      t("prompt.input.line", { label: t(`prompt.input.${input.kind}`), path: input.path }),
    ),
    "",
    t("prompt.input.only"),
    "",
    t("prompt.steps.heading"),
    "",
    t("prompt.steps.read"),
    t("prompt.steps.instances"),
    t("prompt.steps.pattern"),
    t("prompt.steps.patternA"),
    t("prompt.steps.patternB"),
    t("prompt.steps.exclusions"),
    t("prompt.steps.open"),
    "",
    t("prompt.rules.heading"),
    "",
    t("prompt.rules.evidence"),
    t("prompt.rules.noGuess"),
    t("prompt.rules.localId"),
    t("prompt.rules.dependsOn"),
    ...(existingCatalogs.length > 0
      ? [
          t("prompt.rules.existingCatalog", {
            paths: existingCatalogs.map((input) => `\`${input.path}\``).join(", "),
          }),
        ]
      : []),
    ...(options.planExists ? [t("prompt.rules.existingPlan", { path: planRelPath })] : []),
    "",
    t("prompt.finish.heading"),
    "",
    "```sh",
    `specdojo catalog plan validate --project ${projectId} --domain ${domain}`,
    "```",
    "",
    t("prompt.finish.fix"),
    "",
  ].join("\n");
}
