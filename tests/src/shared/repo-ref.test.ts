import { describe, expect, it } from "vitest";
import {
  formatRepoRef,
  parseRepoRef,
  resolveDocIdAcrossRepos,
} from "../../../src/shared/repo-ref.js";

describe("parseRepoRef", () => {
  const repos = ["app1", "web-ui"];

  it("splits a declared repository prefix and normalizes the path", () => {
    expect(parseRepoRef("app1:src/./auth/token.ts", repos)).toEqual({
      kind: "repo",
      repo: "app1",
      path: "src/auth/token.ts",
    });
    expect(parseRepoRef("web-ui:docs/", repos)).toEqual({
      kind: "repo",
      repo: "web-ui",
      path: "docs",
    });
  });

  it("keeps doc ids and plain paths as project values in a single-repository project", () => {
    expect(parseRepoRef("prj-0001:pjr-index", [])).toEqual({
      kind: "project",
      value: "prj-0001:pjr-index",
    });
    expect(parseRepoRef("docs/ja/index.md", [])).toEqual({
      kind: "project",
      value: "docs/ja/index.md",
    });
  });

  it("rejects an undeclared repository prefix in a path-only context", () => {
    expect(() => parseRepoRef("app2:src/main.ts", repos, { pathOnly: true })).toThrow(
      'Undeclared repository "app2" in "app2:src/main.ts"',
    );
    expect(() => parseRepoRef("app2:src/main.ts", [], { pathOnly: true })).toThrow(
      /declared: none/,
    );
  });

  it("rejects empty, absolute and escaping paths", () => {
    expect(() => parseRepoRef("app1:", repos)).toThrow(/is empty/);
    expect(() => parseRepoRef("app1:/etc/passwd", repos)).toThrow(/must be relative/);
    expect(() => parseRepoRef("app1:src/../../secret", repos)).toThrow(/escapes repository "app1"/);
  });

  it("formats a parsed reference back to the canonical string", () => {
    expect(formatRepoRef(parseRepoRef("app1:src//a.ts", repos))).toBe("app1:src/a.ts");
    expect(formatRepoRef(parseRepoRef("docs/a.md", repos))).toBe("docs/a.md");
  });
});

describe("resolveDocIdAcrossRepos", () => {
  const sources = {
    project: new Set(["prj-0001:pjr-index", "shared-id"]),
    repos: new Map<string, Set<string>>([
      ["app1", new Set(["api-spec", "shared-id", "common"])],
      ["app2", new Set(["ui-spec", "common"])],
    ]),
  };

  it("resolves a project doc id exactly as before", () => {
    expect(resolveDocIdAcrossRepos("prj-0001:pjr-index", sources)).toEqual({
      owner: { kind: "project" },
      id: "prj-0001:pjr-index",
    });
  });

  it("prefers the project repository over a declared repository with the same id", () => {
    expect(resolveDocIdAcrossRepos("shared-id", sources)?.owner).toEqual({ kind: "project" });
  });

  it("resolves a repository-qualified id only in that repository", () => {
    expect(resolveDocIdAcrossRepos("app1:shared-id", sources)).toEqual({
      owner: { kind: "repo", repo: "app1" },
      id: "shared-id",
    });
    expect(resolveDocIdAcrossRepos("app2:api-spec", sources)).toBeNull();
  });

  it("resolves an id unique to one declared repository", () => {
    expect(resolveDocIdAcrossRepos("ui-spec", sources)).toEqual({
      owner: { kind: "repo", repo: "app2" },
      id: "ui-spec",
    });
  });

  it("rejects an id found in two declared repositories as ambiguous", () => {
    expect(() => resolveDocIdAcrossRepos("common", sources)).toThrow(
      'Ambiguous doc id "common": found in repositories app1, app2; write "<repo>:common"',
    );
  });

  it("returns null for an unknown id", () => {
    expect(resolveDocIdAcrossRepos("missing", sources)).toBeNull();
  });
});
