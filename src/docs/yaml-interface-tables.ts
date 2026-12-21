import type { DocsTranslator } from "./messages/index.js";
import {
  isRecord,
  properties,
  records,
  recordTable,
  TableBody,
  table,
  valueText,
  code,
  type YamlRecord,
} from "./yaml-table-shared.js";

export function renderCommand(doc: YamlRecord, t: DocsTranslator): string {
  const body = new TableBody(t);
  body.section(
    t("command.heading"),
    properties(t, doc.command, [
      ["executable", t("command.executable")],
      ["subcommands", t("command.subcommands")],
      ["purpose", t("command.purpose")],
      ["reference", t("command.reference")],
      ["version_constraint", t("command.versionConstraint")],
      ["shell", t("command.shell")],
    ]),
  );
  if (Array.isArray(doc.arguments))
    body.section(
      t("command.argumentsHeading"),
      recordTable(records(doc.arguments), [
        ["name", t("column.name")],
        ["kind", t("column.kind")],
        ["position", t("command.position")],
        ["required", t("command.required")],
        ["value_type", t("command.valueType")],
        ["value_source", t("command.valueSource")],
        ["description", t("column.description")],
        ["example", t("column.example")],
      ]),
    );
  const streams = isRecord(doc.streams) ? doc.streams : {};
  body.section(
    t("command.streamsHeading"),
    table(
      [
        t("command.stream"),
        t("command.mode"),
        t("column.format"),
        t("column.encoding"),
        t("column.contract"),
      ],
      Object.entries(streams).map(([name, stream]) => {
        const item = isRecord(stream) ? stream : {};
        return [name, ...[item.mode, item.format, item.encoding, item.description].map(valueText)];
      }),
    ),
  );
  const files = isRecord(doc.files) ? doc.files : {};
  for (const [key, title] of [
    ["inputs", t("command.inputFilesHeading")],
    ["outputs", t("command.outputFilesHeading")],
  ]) {
    if (Array.isArray(files[key]))
      body.section(
        title,
        recordTable(records(files[key]), [
          ["path", t("column.path")],
          ["format", t("column.format")],
          ["encoding", t("column.encoding")],
          ["description", t("column.contract")],
        ]),
      );
  }
  body.section(
    t("command.exitCodesHeading"),
    recordTable(records(doc.exit_codes), [
      ["code", t("command.exitCode")],
      ["meaning", t("command.exitCodeMeaning")],
      ["category", t("column.category")],
      ["retryable", t("command.retryable")],
    ]),
  );
  for (const [key, title] of [
    ["authentication", t("command.authenticationHeading")],
    ["execution", t("command.executionHeading")],
    ["error_handling", t("command.errorHandlingHeading")],
  ])
    body.section(title, properties(t, doc[key]));
  body.section(
    t("command.sideEffectsHeading"),
    table([t("column.content")], [[valueText(doc.side_effects)]]),
  );
  return body.render();
}

// IFX-FILE には専用 schema がないため、ifx-file-rulebook と正本の契約単位に沿って示す。
export function renderFileInterface(doc: YamlRecord, t: DocsTranslator): string {
  const body = new TableBody(t);
  body.section(
    t("file.overviewHeading"),
    properties(t, doc, [
      ["source", t("column.source")],
      ["target", t("column.target")],
      ["direction", t("column.direction")],
      ["format", t("column.format")],
      ["timing", t("column.timing")],
    ]),
  );
  body.section(
    t("file.filesHeading"),
    recordTable(records(doc.files), [
      ["name", t("column.name")],
      ["location", t("file.location")],
      ["description", t("column.description")],
      ["writer", t("file.writer")],
      ["reader", t("file.reader")],
      ["format", t("column.format")],
    ]),
  );
  for (const file of records(doc.files)) {
    body.section(
      t("file.contractHeading", { file: code(String(file.name)) }),
      properties(t, file, [
        ["naming_rule", t("file.namingRule")],
        ["encoding", t("column.encoding")],
        ["schema_ref", t("file.schemaRef")],
        ["required_fields", t("file.requiredFields")],
      ]),
    );
  }
  for (const [key, title] of [
    ["transport", t("file.transportHeading")],
    ["schema", t("file.schemaHeading")],
    ["error_handling", t("file.errorHandlingHeading")],
  ])
    body.section(title, properties(t, doc[key]));
  const verification = isRecord(doc.verification) ? doc.verification : {};
  body.section(
    t("file.verificationHeading"),
    properties(t, verification, [
      ["procedure", t("file.procedure")],
      ["file_checks", t("file.fileChecks")],
    ]),
  );
  body.section(
    t("file.casesHeading"),
    recordTable(records(verification.cases), [
      ["id", t("file.caseId")],
      ["viewpoint", t("column.viewpoint")],
      ["expected", t("file.expected")],
    ]),
  );
  body.section(
    t("file.openDecisionsHeading"),
    recordTable(records(doc.open_decisions), [
      ["id", t("column.id")],
      ["topic", t("file.topic")],
      ["impact", t("file.impact")],
      ["owner", t("column.owner")],
      ["next_action", t("file.nextAction")],
    ]),
  );
  return body.render();
}
