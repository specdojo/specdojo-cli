import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type MarkdownIt from "markdown-it";

const DOCS_SITE = join(process.cwd(), "packages", "docs-site");
const require = createRequire(join(DOCS_SITE, "package.json"));

type TemplateNode = { type: number; children?: TemplateNode[] };
// NodeTypes.INTERPOLATION of @vue/compiler-dom.
const INTERPOLATION = 5;

async function createSiteTemplateParser() {
  const entry = join(DOCS_SITE, "node_modules", "vitepress", "dist", "node", "index.js");
  const { createMarkdownRenderer } = (await import(pathToFileURL(entry).href)) as {
    createMarkdownRenderer(srcDir: string): Promise<ReturnType<typeof MarkdownIt>>;
  };
  const { parse } = require("@vue/compiler-dom") as {
    parse(template: string, options: { onError(error: Error): void }): TemplateNode;
  };
  const renderer = await createMarkdownRenderer(DOCS_SITE);
  // Code is always escaped inside `v-pre`; skip syntax highlighting, which does not change tags.
  const code = (tag: string) => (tokens: { content: string }[], index: number) =>
    `<${tag} v-pre>${renderer.utils.escapeHtml(tokens[index]?.content ?? "")}</${tag}>`;
  renderer.renderer.rules.code_inline = code("code");
  renderer.renderer.rules.fence = code("pre");

  return (markdown: string) => {
    const env: { relativePath: string; sfcBlocks?: { template?: { contentStripped: string } } } = {
      relativePath: "page.md",
    };
    const html = renderer.render(markdown, env);
    const errors: string[] = [];
    const root = parse(env.sfcBlocks?.template?.contentStripped ?? html, {
      onError: (error) => errors.push(error.message),
    });
    return { root, errors };
  };
}

/**
 * Returns a function that renders Markdown with the VitePress renderer, parses the page as a Vue
 * template, and lists the parser errors that would stop the docs site build.
 */
export async function createSiteTemplateCheck(): Promise<(markdown: string) => string[]> {
  const parsePage = await createSiteTemplateParser();
  return (markdown) => parsePage(markdown).errors;
}

/** Returns a function that tells whether the docs site evaluates a `{{ }}` of the Markdown. */
export async function createSiteInterpolationCheck(): Promise<(markdown: string) => boolean> {
  const parsePage = await createSiteTemplateParser();
  const hasInterpolation = (node: TemplateNode): boolean =>
    node.type === INTERPOLATION || (node.children ?? []).some(hasInterpolation);
  return (markdown) => hasInterpolation(parsePage(markdown).root);
}
