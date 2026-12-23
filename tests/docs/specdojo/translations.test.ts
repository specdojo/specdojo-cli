import { describe, expect, it } from "vitest";
import { globFilesSync } from "../../../packages/docs-lint/src/glob-files.js";
import {
  formatTranslationReports,
  validateTranslationStructure,
} from "../../../packages/docs-lint/src/validate-translation-structure.js";

describe("shipped translations", () => {
  // 英語版の全件を読むため、件数に応じて既定の 15 秒を超えることがある。
  it("have a source document at the same path with the same id", { timeout: 60_000 }, () => {
    const files = globFilesSync("docs/en/**/*.md", { ignore: ["**/generated/**"] });
    const glossaries = globFilesSync("docs/ja/product/**/gl-*.yaml");
    const reports = validateTranslationStructure(files, [
      ...glossaries,
      "docs/ja/specdojo/samples/gl-sample.yaml",
    ]);
    // 構造の食い違いは直すまで残るため、ここでは落とさず件数の形だけを確かめる。
    expect(formatTranslationReports(reports)).toMatch(
      /Translations: \d+ \(with errors \d+\); errors \d+, warnings \d+$/u,
    );

    const broken = reports.flatMap(({ translation, findings }) =>
      findings
        .filter(({ kind, message }) => kind === "id" || message.startsWith("source not found"))
        .map(({ message }) => `${translation}: ${message}`),
    );
    expect(reports.length).toBeGreaterThan(0);
    expect(broken).toEqual([]);

    // 今の原文から訳した英語版は、構造も原文と一致する。原文が変わった訳と版の記録のない訳は対象にしない。
    const mismatched = reports
      .filter(({ findings }) => !findings.some(({ kind }) => kind === "version"))
      .flatMap(({ translation, findings }) =>
        findings
          .filter(({ severity }) => severity === "error")
          .map(({ kind, message }) => `${translation}: [${kind}] ${message}`),
      );
    expect(mismatched).toEqual([]);
  });
});
