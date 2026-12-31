import { tsImport } from "tsx/esm/api";

const { loadConfig, selectConfigProjectId, specdojoRootDir } = await tsImport(
  "../../src/shared/specdojo-config.ts",
  import.meta.url,
);

// Resolve once so selection, resume state and agent invocations use the same project.
const { config } = loadConfig();
const id = selectConfigProjectId(config, undefined, specdojoRootDir());
if (!id || !config?.projects[id]) {
  process.stderr.write(`grade pipeline: Unknown local project: ${id || "(none)"}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(id);
}
