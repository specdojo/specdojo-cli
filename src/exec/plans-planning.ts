import { existsSync } from "node:fs";
import { join, relative } from "node:path";
import { loadCatalogDocs } from "../catalog/build.js";
import { loadTemplatesForDomain, resolvePlanPath } from "../catalog/plan.js";
import { resolveSpecdojoPath } from "../docs/template-resolution.js";
import { resolveKataRefs } from "../kata/kata.js";
import { planningTarget } from "../register/planning.js";
import { documentHeading } from "../shared/document-headings.js";
import { sharedTranslator } from "../shared/messages/index.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../shared/output-locale.js";
import {
  getProjectSchedulePath,
  getProjectRegisterPath,
  type SpecDojoProjectConfig,
} from "../shared/specdojo-config.js";

export function planningPlanFields(opts: {
  repoRoot: string;
  projectId: string;
  project: SpecDojoProjectConfig;
  catalogPath: string;
  approach: "catalog-planning" | "strategy-planning";
  target: string;
  locale?: OutputLocale;
}) {
  const locale = opts.locale ?? DEFAULT_OUTPUT_LOCALE;
  const t = sharedTranslator(locale);
  const unit = planningTarget(opts.approach, opts.target);
  const path = (file: string) => relative(opts.repoRoot, file).replaceAll("\\", "/");
  const catalogs = existsSync(opts.catalogPath) ? loadCatalogDocs(opts.catalogPath) : [];
  const catalogRefs =
    catalogs
      .map(
        ({ doc, filePath }) =>
          `- \`${doc.id}\`: ${t("plan.withNote", {
            text: `\`${path(filePath)}\``,
            note: `domain: \`${doc.domain}\``,
          })}`,
      )
      .join("\n") || `- ${t("plan.planning.noCatalog")}`;
  const catalog = opts.approach === "catalog-planning";
  const refs = resolveKataRefs(catalog ? "specdojo:dct-rulebook" : "specdojo:sch-rulebook");
  const common = [
    `### ${documentHeading("planningUnit", locale)}`,
    "",
    t("plan.planning.target", { target: opts.target, project: opts.projectId }),
    "",
    catalogRefs,
    "",
    `### ${documentHeading("planningKata", locale)}`,
    "",
    ...Object.entries(refs).map(([kind, ref]) => `- ${kind}: \`${ref}\``),
    "",
  ];
  const projectArg = `--project ${opts.projectId}`;
  if (catalog) {
    const templates = loadTemplatesForDomain(
      resolveSpecdojoPath("docs/ja/specdojo/templates"),
      unit,
      opts.repoRoot,
    );
    if (templates.length === 0) throw new Error(`No catalog template found for domain '${unit}'`);
    const plan = path(resolvePlanPath(opts.catalogPath, unit));
    common.push(
      `### ${documentHeading("catalogPlanning", locale)}`,
      "",
      ...templates.map(
        (template) =>
          `- ${t("plan.catalog.template", { id: template.template.id, path: template.relPath })}`,
      ),
      "",
      `1. ${t("plan.catalog.prompt", { projectArg, unit })}`,
      `2. ${t("plan.catalog.assess")}`,
      `3. ${t("plan.catalog.save", { projectArg, unit, plan })}`,
      `4. ${t("plan.catalog.validatePlan", { projectArg, unit })}`,
      `5. ${t("plan.catalog.scaffold", { projectArg, unit })}`,
      `6. ${t("plan.catalog.validate", { projectArg })}`,
      `7. ${t("plan.catalog.evidence")}`,
      `8. ${t("plan.catalog.record")}`,
    );
  } else {
    const strategy = join(
      getProjectSchedulePath(opts.project),
      `sch-strategy-${unit}.yaml`,
    ).replaceAll("\\", "/");
    const register = getProjectRegisterPath(opts.project) ?? "controls/project-register";
    common.push(
      `### ${documentHeading("strategyPlanning", locale)}`,
      "",
      `1. ${t("plan.strategy.epic", { register })}`,
      `2. ${t("plan.strategy.declare", { strategy })}`,
      `3. ${t("plan.strategy.owner")}`,
      `   ${t("plan.strategy.context")}`,
      `   ${t("plan.strategy.contextOwner", { projectArg })}`,
      `4. ${t("plan.strategy.generate", { projectArg, unit })}`,
      `5. ${t("plan.strategy.build", { projectArg, unit })}`,
      `6. ${t("plan.strategy.record")}`,
    );
  }
  return { refs, conditions: common.join("\n") };
}
