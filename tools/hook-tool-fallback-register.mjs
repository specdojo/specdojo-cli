// hook-tool.mjs が `--import` で読み込む。ESM の bare import が見つからないときだけ、
// 主の作業ツリー（SPECDOJO_FALLBACK_ROOT）から解決し直す。
import { register } from "node:module";

register("./hook-tool-fallback-hooks.mjs", import.meta.url, {
  data: { root: process.env.SPECDOJO_FALLBACK_ROOT },
});
