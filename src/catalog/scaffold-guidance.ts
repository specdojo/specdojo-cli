// Screen guidance for the deliverables a scaffold could not create because their names are not
// decided yet (local_id keeps a placeholder such as br-_TERM_).

import type { OutputLocale } from "../shared/output-locale.js";
import { catalogTranslator } from "./messages/index.js";
import type { PendingDeliverable, ProjectSize } from "./scaffold.js";

type CommandGroup = { pending: PendingDeliverable; items: PendingDeliverable[] };

// Deliverables that the same command creates share one entry.
function groupByCommand(pending: PendingDeliverable[]): CommandGroup[] {
  const groups = new Map<string, CommandGroup>();
  for (const item of pending) {
    const key = [item.domain, item.hasCatalogFile, ...item.placeholders].join("|");
    const group = groups.get(key);
    if (group) group.items.push(item);
    else groups.set(key, { pending: item, items: [item] });
  }
  return [...groups.values()];
}

// Names come from the kata templates. Skip them when they are not in the output language.
function label(item: PendingDeliverable, locale: OutputLocale): string {
  const isReadable = locale === "ja" || /^[ -~]+$/.test(item.name);
  return isReadable ? `${item.localId} (${item.name})` : item.localId;
}

export function formatPendingGuidance(opts: {
  pending: PendingDeliverable[];
  size: ProjectSize;
  locale: OutputLocale;
  /** Shown as --project when the reader has to select the project. */
  project?: string;
}): string {
  if (opts.pending.length === 0) return "";
  const t = catalogTranslator(opts.locale);
  const lines = [t("scaffold.pendingHeading")];
  for (const { pending, items } of groupByCommand(opts.pending)) {
    lines.push(`  - ${items.map((item) => label(item, opts.locale)).join(", ")}`);
    lines.push(
      "    " +
        [
          "npx specdojo catalog scaffold",
          ...(opts.project ? [`--project ${opts.project}`] : []),
          `--size ${opts.size}`,
          `--domain ${pending.domain}`,
          ...pending.placeholders.map((name) => `--var ${name}=<${t("scaffold.nameValue")}>`),
          ...(pending.hasCatalogFile ? ["--force"] : []),
        ].join(" "),
    );
  }
  lines.push(`  ${t("scaffold.pendingName")}`);
  if (opts.pending.some((item) => item.hasCatalogFile)) {
    lines.push(`  ${t("scaffold.pendingForce")}`);
  }
  lines.push(`  ${t("scaffold.pendingMore")}`);
  return `${lines.join("\n")}\n`;
}

/** Domains that must be declared in dct-index.yaml once they have a catalog file. */
export function formatUndeclaredDomains(opts: {
  domains: string[];
  declared: string[];
  locale: OutputLocale;
}): string {
  const undeclared = [...new Set(opts.domains)].filter((domain) => !opts.declared.includes(domain));
  if (undeclared.length === 0) return "";
  return `${catalogTranslator(opts.locale)("scaffold.undeclaredDomains", {
    domains: undeclared.join(", "),
  })}\n`;
}
