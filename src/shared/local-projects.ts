import type { SpecDojoConfig } from "./specdojo-config.js";

/** Repository-wide checks never follow external_projects or the current-project override. */
export function localProjectIds(config: SpecDojoConfig | null, syncOnly = false): string[] {
  if (!config) throw new Error("Repository-wide checks require .specdojo/specdojo.config.json");
  return Object.entries(config.projects)
    .filter(
      ([, project]) =>
        !syncOnly || project.sync?.enabled === true || project.register_sync?.enabled === true,
    )
    .map(([id]) => id);
}
