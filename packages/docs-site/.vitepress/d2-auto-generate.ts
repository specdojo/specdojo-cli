import path from "node:path";
import type { Plugin } from "vite";
import { D2_RELEASE_URL, D2_VERSION, D2CliMissingError } from "../src/d2.mjs";
import { generateD2Svgs } from "../src/gen-d2-svg.js";

/** dev で D2 CLI が無いことを、図を配信する側（mermaid-assets.ts）へ伝える。 */
export type D2CliState = { missing: boolean };

const MISSING_CLI_WARNING = `[d2] D2 CLI not found: D2 diagrams are replaced with a placeholder, and "build" will fail.
  Install d2 v${D2_VERSION} from ${D2_RELEASE_URL}, add it to PATH, and restart dev.
  In a Dev Container that has .devcontainer/install-d2.sh, run: bash .devcontainer/install-d2.sh`;

export function d2SvgAutoGenerate(options: {
  rootDir: string;
  outDir: string;
  contentRoot: string;
  syncFile: (file: string) => void;
  cliState?: D2CliState;
}): Plugin {
  const cliState = options.cliState ?? { missing: false };
  let ssr = false;
  let dev = false;
  let warned = false;
  let warn: (message: string) => void = console.warn;
  // D2 CLI が無いときだけ、dev は止めずに続ける。版の不一致と構文の誤りは build と同じく投げる。
  const generate = () => {
    try {
      generateD2Svgs(options);
      cliState.missing = false;
    } catch (error) {
      if (!dev || !(error instanceof D2CliMissingError)) throw error;
      cliState.missing = true;
      if (!warned) warn(MISSING_CLI_WARNING);
      warned = true;
    }
  };
  return {
    name: "d2-svg-auto-generate",
    configResolved(config) {
      ssr = Boolean(config.build.ssr);
      dev = config.command === "serve";
      warn = (message) => config.logger.warn(message);
    },
    buildStart() {
      if (!ssr) generate();
    },
    configureServer(server) {
      server.watcher.add(options.contentRoot);
      for (const event of ["add", "change", "unlink"] as const) {
        server.watcher.on(event, (file) => {
          const relative = path.relative(options.contentRoot, file);
          if (
            !relative ||
            relative.startsWith("..") ||
            path.isAbsolute(relative) ||
            !file.endsWith(".md")
          )
            return;
          options.syncFile(file);
          try {
            generate();
          } catch (error) {
            server.config.logger.error(
              `[d2] ${error instanceof Error ? error.message : String(error)}`,
            );
          }
          server.ws.send({ type: "full-reload" });
        });
      }
    },
  };
}
