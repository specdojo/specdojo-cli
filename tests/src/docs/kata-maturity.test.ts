import { describe, expect, it } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  createFileKataMaturityLookup,
  findImmatureKata,
  formatKataMaturityWarning,
  type KataMaturityLookup,
} from "../../../src/docs/kata-maturity.js";

const RULEBOOK = "docs/ja/specdojo/rulebooks/abc-rulebook.md";

function makeLookup(
  rulebook: Record<string, unknown>,
  kata: Record<string, Record<string, unknown>>,
): KataMaturityLookup {
  const paths: Record<string, string> = Object.fromEntries(
    Object.keys(kata).map((id) => [id, `docs/${id.replace(":", "/")}.md`]),
  );
  return {
    rulebooks: () => [{ id: "specdojo:abc-rulebook", path: RULEBOOK }],
    readMetadata: (file) => {
      if (file === RULEBOOK) return rulebook;
      const id = Object.keys(paths).find((key) => paths[key] === file);
      return id ? kata[id] : undefined;
    },
    resolveId: (id) => paths[id],
  };
}

describe("findImmatureKata", () => {
  it("reports each kata of a ready rulebook whose status is not ready", () => {
    const lookup = makeLookup(
      {
        status: "ready",
        recipe: "specdojo:abc-recipe",
        sample: ["specdojo:abc-one-sample", "specdojo:abc-two-sample"],
        template: "specdojo:abc-template",
      },
      {
        "specdojo:abc-recipe": { status: "draft" },
        "specdojo:abc-one-sample": { status: "ready" },
        "specdojo:abc-two-sample": { status: "deprecated" },
        "specdojo:abc-template": { status: "ready" },
      },
    );

    expect(findImmatureKata(lookup)).toEqual([
      {
        rulebookId: "specdojo:abc-rulebook",
        field: "recipe",
        kataId: "specdojo:abc-recipe",
        kataStatus: "draft",
      },
      {
        rulebookId: "specdojo:abc-rulebook",
        field: "sample",
        kataId: "specdojo:abc-two-sample",
        kataStatus: "deprecated",
      },
    ]);
  });

  it("skips rulebooks that are not ready, including deprecated ones", () => {
    const kata = { "specdojo:abc-sample": { status: "draft" } };
    for (const status of ["draft", "deprecated"]) {
      const lookup = makeLookup({ status, sample: "specdojo:abc-sample" }, kata);
      expect(findImmatureKata(lookup)).toEqual([]);
    }
  });

  it("skips not-needed and undecided declarations and ids missing from the index", () => {
    const lookup = makeLookup(
      {
        status: "ready",
        recipe: "not-needed",
        sample: "specdojo:abc-unknown-sample",
        template: "undecided",
      },
      {},
    );

    expect(findImmatureKata(lookup)).toEqual([]);
  });

  it("formats a warning line naming the rulebook, field, kata and status", () => {
    expect(
      formatKataMaturityWarning({
        rulebookId: "specdojo:tsd-rulebook",
        field: "sample",
        kataId: "specdojo:tsd-sample",
        kataStatus: "draft",
      }),
    ).toBe(
      "Warning: ready rulebook specdojo:tsd-rulebook references sample specdojo:tsd-sample (status: draft)",
    );
  });
});

describe("createFileKataMaturityLookup", () => {
  it("reads Markdown frontmatter and YAML x-spec-meta status", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "kata-maturity-"));
    try {
      const write = async (file: string, content: string): Promise<void> => {
        await mkdir(path.dirname(path.join(root, file)), { recursive: true });
        await writeFile(path.join(root, file), content, "utf8");
      };
      await write(
        RULEBOOK,
        "---\nspecdojo:\n  id: specdojo:abc-rulebook\n  type: rulebook\n  status: ready\n  recipe: specdojo:abc-recipe\n  sample: specdojo:abc-sample\n  template: not-needed\n---\n\n# abc\n",
      );
      await write(
        "docs/ja/specdojo/recipes/abc-recipe.md",
        "---\nspecdojo:\n  id: specdojo:abc-recipe\n  type: recipe\n  status: ready\n---\n\n# recipe\n",
      );
      await write(
        "docs/ja/specdojo/samples/abc-sample.yaml",
        "files: []\nx-spec-meta:\n  id: specdojo:abc-sample\n  type: api\n  status: draft\n",
      );
      const lookup = createFileKataMaturityLookup(root, {
        "specdojo:abc-rulebook": `/${RULEBOOK}`,
        "specdojo:abc-recipe": "/docs/ja/specdojo/recipes/abc-recipe.md",
        "specdojo:abc-sample": "/docs/ja/specdojo/samples/abc-sample.yaml",
      });

      expect(findImmatureKata(lookup)).toEqual([
        {
          rulebookId: "specdojo:abc-rulebook",
          field: "sample",
          kataId: "specdojo:abc-sample",
          kataStatus: "draft",
        },
      ]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
