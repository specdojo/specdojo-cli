import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

export const SCHEMA_URL_BASE = "https://docs.specdojo.org/schemas/v1/";
const SCHEMA_PATH = "docs/specdojo/schemas/v1/";

/** Only map the published, language-neutral schemas. Custom references stay untouched. */
export function publishedSchemaPath(ref: string): string | undefined {
  const match = /^https:\/\/docs\.specdojo\.org\/schemas\/v1\/([\w-]+\.schema\.yaml)$/.exec(ref);
  return match ? SCHEMA_PATH + match[1] : undefined;
}

export function schemaModelineRef(yamlPath: string, schemaPath: string): string {
  const name = schemaPath.replace(/\\/g, "/").split("/").at(-1)!;
  for (let dir = dirname(resolve(yamlPath)); ; dir = dirname(dir)) {
    if (existsSync(join(dir, SCHEMA_PATH, name))) {
      return relative(dirname(resolve(yamlPath)), join(dir, SCHEMA_PATH, name)).replace(/\\/g, "/");
    }
    if (existsSync(join(dir, ".git")) || dirname(dir) === dir) break;
  }
  return SCHEMA_URL_BASE + name;
}

/** Rewrite only leading modelines, never schema-like text in the YAML body. */
export function rewriteSchemaModeline(content: string, yamlPath: string): string {
  let leading = true;
  return content.replace(/[^\r\n]+/g, (line) => {
    if (line.trim() && !line.startsWith("#")) leading = false;
    if (!leading) return line;
    return line.replace(
      /^(#\s*yaml-language-server:\s*\$schema=)(\S+)/,
      (all, prefix: string, ref: string) => {
        const local = /^(?:[\w.-]+\/)*specdojo\/schemas\/v1\/([\w-]+\.schema\.yaml)$/.exec(ref);
        const schema = publishedSchemaPath(ref) ?? (local ? SCHEMA_PATH + local[1] : undefined);
        return schema ? prefix + schemaModelineRef(yamlPath, schema) : all;
      },
    );
  });
}
