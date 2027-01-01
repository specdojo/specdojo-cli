import { existsSync, readdirSync, readFileSync } from "node:fs";
import * as path from "node:path";
import type { Plugin } from "vite";

// publicDir は利用者の public/ のままにし、生成 SVG だけを別の場所から配信する。
// manifest や一時ファイルは公開せず、build と dev で同じ URL を使う。
export function mermaidAssets(
  outDir: string,
  base: string,
  kind: "mermaid" | "d2" = "mermaid",
  // dev で SVG が無いときの代わりの表示。undefined なら今までどおり次の処理へ渡す。
  fallback: () => string | undefined = () => undefined,
): Plugin {
  let isSsrBuild = false;
  return {
    name: `specdojo-${kind}-assets`,
    configResolved(config) {
      isSsrBuild = Boolean(config.build.ssr);
    },
    generateBundle() {
      if (isSsrBuild || !existsSync(outDir)) return;
      for (const name of readdirSync(outDir)) {
        if (!/^[0-9a-f]{8}\.svg$/.test(name)) continue;
        this.emitFile({
          type: "asset",
          fileName: `${kind}/${name}`,
          source: readFileSync(path.join(outDir, name)),
        });
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split(/[?#]/)[0];
        const sitePath = url?.startsWith(base) ? `/${url.slice(base.length)}` : url;
        const name = sitePath?.match(new RegExp(`^/${kind}/([0-9a-f]{8}\\.svg)$`))?.[1];
        if (!name) return next();
        if (!existsSync(path.join(outDir, name))) {
          const replacement = fallback();
          if (replacement === undefined) return next();
          res.setHeader("Content-Type", "image/svg+xml");
          // 図を生成できるようになった後に、ブラウザが代わりの表示を使い回さないようにする。
          res.setHeader("Cache-Control", "no-store");
          res.end(replacement);
          return;
        }
        res.setHeader("Content-Type", "image/svg+xml");
        res.end(readFileSync(path.join(outDir, name)));
      });
    },
  };
}
