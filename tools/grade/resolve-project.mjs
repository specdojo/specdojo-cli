import { tsImport } from "tsx/esm/api";

const { loadConfig } = await tsImport("../../src/shared/specdojo-config.ts", import.meta.url);

// Resolve once so selection, resume state and agent invocations use the same project.
const { config } = loadConfig();
const id =
  process.env.SPECDOJO_PROJECT?.trim() ||
  config?.current_project?.trim() ||
  Object.keys(config?.projects ?? {})[0];
if (!id || !config?.projects[id]) {
  process.stderr.write(`grade pipeline: Unknown local project: ${id ?? "(none)"}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(id);
}
