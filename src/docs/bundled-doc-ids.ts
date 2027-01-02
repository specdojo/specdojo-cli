import { existsSync } from "node:fs";
import { join } from "node:path";
import { OUTPUT_LOCALES } from "../shared/output-locale.js";
import { collectDocIndexEntries } from "./doc-index.js";

const NO_INDEX_OPTIONS = { includeBundledKata: false } as const;

// Every document the package distributes under docs/<locale>/specdojo, including the guides,
// references and philosophy that the doc index leaves out because they cannot be ejected.
// `trash` is not distributed, but exists when the package is a linked development checkout.
export function collectBundledDocumentIds(packageRoot: string): Set<string> {
  const ids = new Set<string>();
  for (const locale of OUTPUT_LOCALES) {
    const docsDir = join(packageRoot, "docs", locale, "specdojo");
    if (!existsSync(docsDir)) continue;
    const entries = collectDocIndexEntries(docsDir, packageRoot, undefined, NO_INDEX_OPTIONS);
    for (const [id, path] of Object.entries(entries)) {
      if (id.startsWith("specdojo:") && !path.includes("/specdojo/trash/")) ids.add(id);
    }
  }
  return ids;
}
