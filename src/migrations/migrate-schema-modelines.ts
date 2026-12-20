import { lstatSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve, relative } from "node:path";
import { Command } from "commander";
import { isMainModule } from "../shared/is-main-module.js";
import { rewriteSchemaModeline } from "../shared/schema-modeline.js";

/** Walk only the requested tree, without following symlinks or reading credentials. */
export function migrateSchemaModelines(root: string, dryRun = true): string[] {
  const changes: { path: string; content: string }[] = [];
  function walk(dir: string): void {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (
        entry.name.startsWith(".env") ||
        [".git", "node_modules", "secrets", ".aws", ".ssh", ".gnupg"].includes(entry.name)
      )
        continue;
      const path = join(dir, entry.name);
      if (entry.isSymbolicLink() || lstatSync(path).isSymbolicLink()) continue;
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile() && /\.ya?ml$/.test(entry.name)) {
        const before = readFileSync(path, "utf8");
        const content = rewriteSchemaModeline(before, path);
        if (content !== before) changes.push({ path, content });
      }
    }
  }
  walk(resolve(root));
  if (!dryRun) for (const change of changes) writeFileSync(change.path, change.content, "utf8");
  return changes.map((change) => relative(root, change.path));
}

export function migrationMain(args = process.argv.slice(2)): void {
  new Command()
    .option("--root <path>", "Repository or copied tree to migrate", ".")
    .option("--dry-run", "List changes without writing")
    .action((opts: { root: string; dryRun?: boolean }) => {
      const changed = migrateSchemaModelines(resolve(opts.root), opts.dryRun ?? false);
      for (const path of changed) process.stdout.write(`${path}\n`);
      process.stdout.write(`${opts.dryRun ? "Would update" : "Updated"}: ${changed.length}\n`);
    })
    .parse(args, { from: "user" });
}

if (isMainModule(import.meta.url)) migrationMain();
