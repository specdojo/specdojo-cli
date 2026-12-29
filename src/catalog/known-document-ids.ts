import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { collectDocIndexEntries } from "../docs/doc-index.js";
import { collectRepoDocIndexes } from "../docs/repo-doc-ids.js";
import { OUTPUT_LOCALES } from "../shared/output-locale.js";
import { specdojoPackageRootDir } from "../shared/package-paths.js";
import type { RepoResolverContext } from "../shared/repo-resolver.js";

/** The ids `based_on` may refer to, apart from the deliverables of the catalog itself. */
export type KnownDocumentIds = Pick<ReadonlySet<string>, "has">;

const NO_INDEX_OPTIONS = { includeBundledKata: false } as const;

// Every document the package distributes under docs/<locale>/specdojo, including the guides,
// references and philosophy that the doc index leaves out because they cannot be ejected.
// `trash` is not distributed, but exists when the package is a linked development checkout.
function collectBundledDocumentIds(packageRoot: string): Set<string> {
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

function collectRepositoryDocumentIds(context: RepoResolverContext): Set<string> {
  return new Set([...collectRepoDocIndexes(context).values()].flatMap(Object.keys));
}

/**
 * Ids of the documents in the project repository, the installed SpecDojo package and the declared
 * repositories. Later sources are scanned only for an id the earlier ones do not have, so a
 * project that refers only to its own documents pays nothing for them and is not affected by
 * problems (such as duplicate ids) in another repository.
 */
export function knownDocumentIds(
  rootDir: string,
  repoContext: Pick<RepoResolverContext, "repos" | "externalProjects">,
  packageRoot: string = specdojoPackageRootDir(),
): KnownDocumentIds {
  const sources = [
    (): Set<string> =>
      new Set(Object.keys(collectDocIndexEntries(resolve(rootDir, "docs"), rootDir))),
    (): Set<string> => collectBundledDocumentIds(packageRoot),
    (): Set<string> => collectRepositoryDocumentIds({ rootDir, ...repoContext }),
  ];
  const collected: Set<string>[] = [];
  return {
    has: (id) =>
      sources.some((collect, index) => {
        collected[index] ??= collect();
        return collected[index].has(id);
      }),
  };
}
