import { readFileSync } from "node:fs";
import { load } from "js-yaml";
import { describe, expect, it } from "vitest";
import { buildValidator, formatErrors } from "../../../helpers/schema.js";

const validate = buildValidator("docs/specdojo/schemas/v1/ifx-index.schema.yaml");

type IfxIndex = { interfaces: Record<string, unknown>[] };

function sample(): IfxIndex {
  return load(readFileSync("docs/en/specdojo/samples/ifx-index-sample.yaml", "utf8")) as IfxIndex;
}

describe("ifx-index.schema.yaml", () => {
  it.each(["ファイル", "メッセージ", "コマンド", "API", "File", "Message", "Command"])(
    "accepts the kind %s",
    (kind) => {
      const document = sample();
      document.interfaces[0]!.kind = kind;

      expect(validate(document), formatErrors(validate.errors)).toBe(true);
    },
  );

  it.each(["その他", "Other", "CSV", "TBD"])("accepts the format %s", (format) => {
    const document = sample();
    document.interfaces[0]!.format = format;

    expect(validate(document), formatErrors(validate.errors)).toBe(true);
  });

  it("rejects values outside the lists", () => {
    const document = sample();
    document.interfaces[0]!.kind = "Batch";

    expect(validate(document)).toBe(false);
  });
});
