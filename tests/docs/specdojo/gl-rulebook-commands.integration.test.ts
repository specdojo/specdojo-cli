import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const GLOSSARY = `id: prj-0009:gl-sales
type: glossary
rulebook: specdojo:gl-rulebook
title: 用語集（販売）
locale: ja
status: draft
terms:
  - id: tm-sales-order
    term: 受注
    definition: 顧客の注文を受け付けること。
    relatedTerms: [tm-sales-customer]
    status: official
  - id: tm-sales-customer
    term: 顧客
    definition: 商品を買う人。
    status: official
`;

let consumer = "";

// 利用者のリポジトリと同じく、specdojo と @specdojo/docs-lint を node_modules に置いただけの置き場。
beforeAll(() => {
  consumer = mkdtempSync(join(tmpdir(), "specdojo-gl-commands-"));
  writeFileSync(join(consumer, "package.json"), '{"private":true}\n');
  mkdirSync(join(consumer, "node_modules/@specdojo"), { recursive: true });
  mkdirSync(join(consumer, "node_modules/.bin"));
  symlinkSync(resolve("."), join(consumer, "node_modules/specdojo"), "junction");
  symlinkSync(
    resolve("packages/docs-lint"),
    join(consumer, "node_modules/@specdojo/docs-lint"),
    "junction",
  );
  if (process.platform !== "win32") {
    symlinkSync(
      "../@specdojo/docs-lint/bin/specdojo-docs-lint.js",
      join(consumer, "node_modules/.bin/specdojo-docs-lint"),
    );
  }
  writeFileSync(join(consumer, "valid.yaml"), GLOSSARY);
  writeFileSync(join(consumer, "missing-locale.yaml"), GLOSSARY.replace("locale: ja\n", ""));
  writeFileSync(
    join(consumer, "missing-term.yaml"),
    GLOSSARY.replace("[tm-sales-customer]", "[tm-missing]"),
  );
});

afterAll(() => {
  if (consumer) rmSync(consumer, { recursive: true, force: true });
});

function documentedCommands(locale: string): string[][] {
  const markdown = readFileSync(`docs/${locale}/specdojo/rulebooks/gl-rulebook.md`, "utf8");
  return [...markdown.matchAll(/`npx (specdojo-docs-lint [^`]+)`/g)].map((match) =>
    match[1].split(" "),
  );
}

function run(command: string[], target: string) {
  const args = command.map((arg) => (/^<.+\.yaml>$/.test(arg) ? target : arg));
  // --no-install: 手元に無いときに、公開版を取りに行かずに失敗させる。
  return spawnSync("npx", ["--no-install", ...args], { cwd: consumer, encoding: "utf8" });
}

describe.skipIf(process.platform === "win32")("commands in the glossary rulebook", () => {
  it.each(["ja", "en"])("run in a repository that only installs the packages (%s)", (locale) => {
    const commands = documentedCommands(locale);
    expect(commands.map((command) => command[1])).toEqual(["yaml-schema", "glossary-references"]);
    const [schema, references] = commands;

    for (const command of commands) {
      const accepted = run(command, "valid.yaml");
      expect(accepted.status, accepted.stdout + accepted.stderr).toBe(0);
    }

    const invalidSchema = run(schema, "missing-locale.yaml");
    expect(invalidSchema.status).toBe(1);
    expect(invalidSchema.stdout + invalidSchema.stderr).toContain("locale");

    const invalidReference = run(references, "missing-term.yaml");
    expect(invalidReference.status).toBe(1);
    expect(invalidReference.stdout + invalidReference.stderr).toContain("tm-missing");
  });
});
