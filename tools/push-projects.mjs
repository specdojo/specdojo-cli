// Loaded only after the pre-push dependency check; explicit --project remains supported.
export function parseProject(argv) {
  const index = argv.indexOf("--project");
  if (argv.includes("--all-projects")) {
    if (index >= 0) throw new Error("--project and --all-projects are mutually exclusive");
    return undefined;
  }
  const project = index >= 0 ? argv[index + 1] : undefined;
  if (!project || project.startsWith("-"))
    throw new Error("Specify --project <project-id> or --all-projects");
  return project;
}

export async function pushProjects(root, project, syncOnly = false) {
  if (project !== undefined) return [project];
  const { tsImport } = await import("tsx/esm/api");
  const [{ loadConfig }, { localProjectIds }] = await Promise.all([
    tsImport("../src/shared/specdojo-config.ts", import.meta.url),
    tsImport("../src/shared/local-projects.ts", import.meta.url),
  ]);
  return localProjectIds(loadConfig(root).config, syncOnly);
}
