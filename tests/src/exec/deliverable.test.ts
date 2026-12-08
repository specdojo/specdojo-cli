import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { validateCatalogDomains, validateCatalogLocalIds } from "../../../src/catalog/build.js";
import {
  archivePlan,
  generateDeliverablePlan,
  resolveDeliverableTarget,
} from "../../../src/exec/plans.js";

let root: string;

afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
});

function dctYaml(domain: string, localIds: string[]): string {
  const deliverables = localIds
    .map((id) =>
      [
        `      - local_id: ${id}`,
        `        name: Name ${id}`,
        `        kind: work`,
        `        overview: overview ${id}`,
        `        path: ${id}.md`,
        `        done_criteria:`,
        `          - text: criterion for ${id}`,
        `            roles: [DEV]`,
        `            viewpoint: vp-dev-quality`,
      ].join("\n"),
    )
    .join("\n");
  return [
    `id: prj-test:dct-${domain}`,
    "type: project",
    "status: draft",
    "project_id: prj-test",
    `domain: ${domain}`,
    `base_path: /docs/${domain}`,
    "groups:",
    "  - deliverables:",
    deliverables,
    "",
  ].join("\n");
}

function setupCatalog(): string {
  root = mkdtempSync(join(tmpdir(), "specdojo-deliverable-"));
  const catalogPath = join(root, "catalog");
  mkdirSync(catalogPath, { recursive: true });
  writeFileSync(
    join(catalogPath, "dct-alpha.yaml"),
    dctYaml("alpha", ["shared", "only-a"]),
    "utf8",
  );
  writeFileSync(join(catalogPath, "dct-beta.yaml"), dctYaml("beta", ["shared", "only-b"]), "utf8");
  return catalogPath;
}

describe("resolveDeliverableTarget", () => {
  it("resolves a bare local_id that is unique across catalogs", () => {
    const catalogPath = setupCatalog();

    const result = resolveDeliverableTarget(catalogPath, "only-a");

    expect(result.domain).toBe("alpha");
    expect(result.localId).toBe("only-a");
    expect(result.slug).toBe("only-a");
    expect(result.info.deliverable.name).toBe("Name only-a");
  });

  it("errors on a bare local_id that is ambiguous across catalogs", () => {
    const catalogPath = setupCatalog();

    expect(() => resolveDeliverableTarget(catalogPath, "shared")).toThrow(
      /ambiguous deliverable: shared .*alpha, beta/,
    );
  });

  it("errors when the local_id is not found", () => {
    const catalogPath = setupCatalog();

    expect(() => resolveDeliverableTarget(catalogPath, "nope")).toThrow(
      /deliverable not found: nope/,
    );
  });

  it("ignores agent judgment plans under plans/ that share the dct- prefix", () => {
    const catalogPath = setupCatalog();
    mkdirSync(join(catalogPath, "plans"), { recursive: true });
    writeFileSync(
      join(catalogPath, "plans/dct-plan-alpha.yaml"),
      [
        "id: prj-test:dct-plan-alpha",
        "type: project",
        "status: draft",
        "title: judgment plan",
        "rulebook: none",
        "schema_version: 1",
        "project_id: prj-test",
        "domain: alpha",
        "",
      ].join("\n"),
      "utf8",
    );

    const result = resolveDeliverableTarget(catalogPath, "only-a");

    expect(result.domain).toBe("alpha");
  });
});

describe("generateDeliverablePlan", () => {
  it("writes <local_id>-plan.md from a catalog deliverable", async () => {
    const catalogPath = setupCatalog();
    const executionPath = join(root, "execution");

    const target = resolveDeliverableTarget(catalogPath, "only-a");
    const outPath = await generateDeliverablePlan({
      executionPath,
      projectId: "prj-test",
      catalogPath,
      target,
    });

    // The returned path is native; compare it with `/` separators.
    expect(outPath.replaceAll("\\", "/")).toMatch(/\/runs\/schedule\/only-a\/[^/]+\/plan\.md$/);
    const plan = readFileSync(outPath, "utf8");
    expect(plan).toContain("task_id: only-a");
    expect(plan).toContain("criterion for only-a");
  });

  it("product 配下の未作成成果物では depends_on と targets をローカル ID にする", async () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-deliverable-deps-"));
    const catalogPath = join(root, "catalog");
    mkdirSync(catalogPath, { recursive: true });
    const yaml = [
      "id: prj-test:dct-gamma",
      "type: project",
      "status: draft",
      "project_id: prj-test",
      "domain: gamma",
      "base_path: /docs/ja/product/gamma",
      "groups:",
      "  - deliverables:",
      "      - local_id: base-doc",
      "        name: Name base-doc",
      "        kind: work",
      "        overview: overview base-doc",
      "        path: base-doc.md",
      "      - local_id: dependent",
      "        name: Name dependent",
      "        kind: work",
      "        overview: overview dependent",
      "        path: dependent.md",
      "        depends_on: [base-doc]",
      "        done_criteria:",
      "          - text: criterion for dependent",
      "            roles: [DEV]",
      "            viewpoint: vp-dev-quality",
      "",
    ].join("\n");
    writeFileSync(join(catalogPath, "dct-gamma.yaml"), yaml, "utf8");
    const executionPath = join(root, "execution");

    const target = resolveDeliverableTarget(catalogPath, "dependent");
    const outPath = await generateDeliverablePlan({
      executionPath,
      projectId: "prj-test",
      catalogPath,
      projectContext: ["prj-overview"],
      target,
    });

    const plan = readFileSync(outPath, "utf8");
    expect(plan).toContain("- `depends_on`:\n  - [[base-doc]]");
    expect(plan).toContain("### プロジェクトコンテキスト");
    expect(plan).toContain("- [[prj-test:prj-overview]]");
    // Project context is plan guidance only: it does not become a dependency or a commit target.
    expect(plan).not.toContain("  - [[base-doc]]\n  - [[prj-test:prj-overview]]");
    const metadata = plan.split("---")[1] ?? "";
    expect(metadata).toContain("    - dependent");
    expect(metadata).not.toContain("prj-test:prj-overview");
  });
});

describe("archivePlan", () => {
  function writePlan(executionPath: string, slug: string): string {
    const directory = join(executionPath, "runs", "schedule", slug, slug);
    mkdirSync(directory, { recursive: true });
    const planPath = join(directory, "plan.md");
    writeFileSync(planPath, `# plan ${slug}\n`, "utf8");
    return planPath;
  }

  it("retains a completed plan in its run directory", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-archive-"));
    const executionPath = join(root, "execution");
    const from = writePlan(executionPath, "alpha-only-a");
    expect(archivePlan({ executionPath, slug: "alpha-only-a" })).toEqual({
      from,
      to: from,
      deleted: false,
    });
    expect(readFileSync(from, "utf8")).toBe("# plan alpha-only-a\n");
    expect(existsSync(join(executionPath, "exec"))).toBe(false);
  });

  it("deletes the plan when delete is set", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-archive-"));
    const executionPath = join(root, "execution");
    const from = writePlan(executionPath, "alpha-only-a");

    const result = archivePlan({ executionPath, slug: "alpha-only-a", delete: true });

    expect(result.deleted).toBe(true);
    expect(existsSync(from)).toBe(false);
    expect(existsSync(join(executionPath, "exec", "plans", "done"))).toBe(false);
  });

  it("errors when the plan does not exist", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-archive-"));
    const executionPath = join(root, "execution");

    expect(() => archivePlan({ executionPath, slug: "missing" })).toThrow(/plan not found/);
  });
});

describe("validateCatalogDomains", () => {
  it("allows multiple files that share one domain when they are mergeable", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-domains-"));
    const catalogPath = join(root, "catalog");
    mkdirSync(catalogPath, { recursive: true });
    writeFileSync(join(catalogPath, "dct-data-model-sales.yaml"), dctYaml("dup", ["a"]), "utf8");
    writeFileSync(join(catalogPath, "dct-data-model-buy.yaml"), dctYaml("dup", ["b"]), "utf8");

    expect(validateCatalogDomains(catalogPath)).toEqual({ ok: true, errors: [], warnings: [] });
  });

  it("errors when same-domain parts define a duplicate local_id", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-domains-dup-"));
    const catalogPath = join(root, "catalog");
    mkdirSync(catalogPath, { recursive: true });
    writeFileSync(join(catalogPath, "dct-data-model-a.yaml"), dctYaml("dup", ["shared"]), "utf8");
    writeFileSync(join(catalogPath, "dct-data-model-b.yaml"), dctYaml("dup", ["shared"]), "utf8");

    const result = validateCatalogDomains(catalogPath);

    expect(result.ok).toBe(false);
    expect(result.errors[0]).toMatch(/duplicate local_id 'shared'/);
  });

  it("errors when same-domain parts disagree on base_path", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-domains-base-"));
    const catalogPath = join(root, "catalog");
    mkdirSync(catalogPath, { recursive: true });
    writeFileSync(join(catalogPath, "dct-data-model-a.yaml"), dctYaml("dup", ["a"]), "utf8");
    const other = dctYaml("dup", ["b"]).replace("base_path: /docs/dup", "base_path: /docs/other");
    writeFileSync(join(catalogPath, "dct-data-model-b.yaml"), other, "utf8");

    const result = validateCatalogDomains(catalogPath);

    expect(result.ok).toBe(false);
    expect(result.errors[0]).toMatch(/base_path mismatch/);
  });

  it("passes when every domain is unique", () => {
    const catalogPath = setupCatalog();

    expect(validateCatalogDomains(catalogPath)).toEqual({ ok: true, errors: [], warnings: [] });
  });
});

describe("validateCatalogLocalIds", () => {
  it("warns when a local_id is defined in multiple catalogs", () => {
    // setupCatalog defines `shared` in both alpha and beta catalogs.
    const catalogPath = setupCatalog();

    const result = validateCatalogLocalIds(catalogPath);

    expect(result.ok).toBe(true);
    expect(
      result.warnings.some((w) => /local_id 'shared' is defined in multiple catalogs/.test(w)),
    ).toBe(true);
  });

  it("passes with no warnings when every local_id is project-wide unique", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-localid-"));
    const catalogPath = join(root, "catalog");
    mkdirSync(catalogPath, { recursive: true });
    writeFileSync(join(catalogPath, "dct-alpha.yaml"), dctYaml("alpha", ["a", "b"]), "utf8");
    writeFileSync(join(catalogPath, "dct-beta.yaml"), dctYaml("beta", ["c", "d"]), "utf8");

    expect(validateCatalogLocalIds(catalogPath).warnings).toEqual([]);
  });
});
