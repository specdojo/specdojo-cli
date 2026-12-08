// 実体は packages/docs-lint の `mermaid` サブコマンド。npm scripts と hook からの呼び出しを保つ薄い入口。
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const bin = fileURLToPath(
  new URL("../packages/docs-lint/bin/specdojo-docs-lint.js", import.meta.url),
);
const result = spawnSync(process.execPath, [bin, "mermaid", ...process.argv.slice(2)], {
  stdio: "inherit",
});
process.exit(result.status ?? 1);
