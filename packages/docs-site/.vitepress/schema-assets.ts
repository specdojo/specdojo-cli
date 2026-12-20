import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

/** Stable alone publishes schemas; copy the entire directory so relative $refs resolve. */
export function publishSchemaAssets(workspaceRoot: string, outDir: string, channel: string): void {
  const target = join(outDir, "schemas");
  rmSync(target, { recursive: true, force: true });
  if (channel !== "stable") return;
  const source = join(workspaceRoot, "docs/specdojo/schemas/v1");
  if (!existsSync(source)) return;
  mkdirSync(target, { recursive: true });
  cpSync(source, join(target, "v1"), { recursive: true });
}
