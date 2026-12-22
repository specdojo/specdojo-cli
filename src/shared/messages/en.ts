import type { TranslatedMessages } from "../messages.js";
import type { ja } from "./ja.js";

export const en = {
  "dist.missing": "dist/ does not exist",
  "dist.integrationBuildFailed": "the last build after integration failed",
  "dist.outdated": "src is newer than dist (src: {source}, dist: {dist})",
  "dist.outdatedSource": "src is newer than dist (src: {source})",
  "dist.block":
    "specdojo: stopped: the dist build is out of date: {detail}. Run `npm run build` and try again (set {variable}=1 to disable this check).",
  "dist.warn":
    "specdojo: warning: the dist build is out of date: {detail}. Run `npm run build` to update dist (set {variable}=1 to disable this check).",
  "dist.rebuildSkipped":
    "the dist build is out of date, but the rebuild was skipped because typescript is not installed (run npm install)",
  "dist.rebuildNotStarted": "could not start the rebuild: {error}",
  "dist.rebuildFailed": "the rebuild failed (exit code {status}); run npm run build manually",
  "dist.rebuilt": "rebuilt dist because {detail}",
  "dist.checkFailed": "could not check whether dist is up to date: {error}",
  "package.unreadableVersion": "Cannot read the version: {path}",
  "registerSync.steps":
    "Steps: the section on moving from register_sync to sync (in Japanese) in {url}",
  "gitattributes.header": "Normalize line endings (added by specdojo init / config init)",
  "gitignore.header": "Dependencies and specdojo outputs (added by specdojo config init)",
  "viewpoints.title": "Review Viewpoints",
} as const satisfies TranslatedMessages<typeof ja>;
