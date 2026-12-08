import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { format, resolveConfig } from "prettier";
import { describe, expect, it } from "vitest";
import { formatWithPrettier } from "../../../src/shared/markdown-format.js";
import { dump, load } from "../../../src/shared/yaml.js";
import { specdojoRootDir } from "../../../src/shared/specdojo-config.js";

// commit hook と同じ設定で整えられるよう、リポジトリの .prettierrc を一時ディレクトリへ写す。
async function createDirectoryWithRepositoryConfig(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), "specdojo-test-"));
  await copyFile(
    path.join(specdojoRootDir(), ".prettierrc.yaml"),
    path.join(directory, ".prettierrc.yaml"),
  );
  return directory;
}

async function prettierFile(source: string, filePath: string): Promise<string> {
  const config = await resolveConfig(filePath);
  return format(source, { ...(config ?? {}), filepath: filePath });
}

describe("formatWithPrettier", () => {
  it("formats double-quoted YAML scalars containing quotes the way the commit hook keeps them", async () => {
    const directory = await createDirectoryWithRepositoryConfig();
    try {
      const filePath = path.join(directory, "result.yaml");
      const data = {
        '"key"': "v",
        findings: [
          { anchor: '"baseURL": "http://host.docker.internal:11434/v1",', line: 3 },
          { anchor: '| `販売DB[("販売DB")]` |', message: "it's plain" },
        ],
        list: ['- "q"', "'only single'", 'tab\t"q"'],
        multiline: 'line1\nline2 "q"',
      };
      const rendered = dump(data, { lineWidth: 120, noRefs: true, quoteStyle: "double" });

      const actual = await formatWithPrettier(rendered, filePath);

      expect(actual).not.toBe(rendered);
      expect(await prettierFile(actual, filePath)).toBe(actual);
      expect(load(actual)).toEqual(data);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("returns a file ignored by .prettierignore unchanged except for the trailing newline", async () => {
    const directory = await createDirectoryWithRepositoryConfig();
    try {
      await writeFile(path.join(directory, ".prettierignore"), "ignored/**\n", "utf8");
      const filePath = path.join(directory, "ignored", "data.yaml");
      await mkdir(path.dirname(filePath), { recursive: true });
      const source = 'value:    "say \\"hi\\""\n\n';

      const actual = await formatWithPrettier(source, filePath);

      expect(actual).toBe('value:    "say \\"hi\\""\n');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("reports the target path when Prettier cannot parse the source", async () => {
    const directory = await createDirectoryWithRepositoryConfig();
    try {
      const filePath = path.join(directory, "broken.yaml");

      await expect(formatWithPrettier("key: [unclosed\n", filePath)).rejects.toThrow(
        /Failed to format with Prettier: .*broken\.yaml/,
      );
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
