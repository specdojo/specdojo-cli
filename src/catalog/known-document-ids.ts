import { resolve } from "node:path";
import { collectBundledDocumentIds } from "../docs/bundled-doc-ids.js";
import { collectDocIndexEntries } from "../docs/doc-index.js";
import { collectRepoDocIndexes } from "../docs/repo-doc-ids.js";
import { specdojoPackageRootDir } from "../shared/package-paths.js";
import type { RepoResolverContext } from "../shared/repo-resolver.js";

/** The ids `based_on` may refer to, apart from the deliverables of the catalog itself. */
export type KnownDocumentIds = Pick<ReadonlySet<string>, "has">;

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
