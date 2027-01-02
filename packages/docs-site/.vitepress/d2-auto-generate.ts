import { readFileSync } from "node:fs";
import type { Plugin } from "vite";
import { D2_RELEASE_URL, D2_VERSION, D2CliMissingError } from "../src/d2.mjs";
import { generateD2Svgs } from "../src/gen-d2-svg.js";
import { onStagingSourceEvent } from "./staging-sources.js";
import type { StagingSource } from "./staging-sources.js";

/** dev で D2 CLI が無いことを、図を配信する側（mermaid-assets.ts）へ伝える。 */
export type D2CliState = { missing: boolean };

const MISSING_CLI_WARNING = `[d2] D2 CLI not found: D2 diagrams are replaced with a placeholder, and "build" will fail.
  Install d2 v${D2_VERSION} from ${D2_RELEASE_URL}, add it to PATH, and restart dev.
  In a Dev Container that has .devcontainer/install-d2.sh, run: bash .devcontainer/install-d2.sh`;

function containsD2(file: string): boolean {
  try {
    return /(?:`{3,}|~{3,})[ \t]*d2\b/.test(readFileSync(file, "utf8"));
  } catch {
    return false;
  }
}

export function d2SvgAutoGenerate(options: {
  rootDir: string;
  outDir: string;
  sources: readonly StagingSource[];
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
      // 写した後の文書から図を作る（写すのは先に動く stagingSourcesSync）。図を作るときは全文書を読むため、
      // D2 の図がある文書と、図があった文書の変化だけを扱う。図の無い文書が増減しても、画面を読み直させない。
      const drawn = new Set<string>();
      onStagingSourceEvent(server, options.sources, (file) => {
        if (!file.endsWith(".md")) return;
        const hadDiagram = drawn.delete(file);
        const hasDiagram = containsD2(file);
        if (hasDiagram) drawn.add(file);
        if (!hasDiagram && !hadDiagram) return;
        try {
          generate();
        } catch (error) {
          server.config.logger.error(
            `[d2] ${error instanceof Error ? error.message : String(error)}`,
          );
        }
        server.ws.send({ type: "full-reload" });
      });
    },
  };
}
