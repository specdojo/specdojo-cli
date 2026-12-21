import type { DocsTranslator } from "./messages/index.js";
import {
  code,
  properties,
  records,
  recordTable,
  TableBody,
  valueText,
  type Column,
  type YamlRecord,
} from "./yaml-table-shared.js";

export function renderBdd(doc: YamlRecord, t: DocsTranslator): string {
  const body = new TableBody(t);
  for (const entity of records(doc.entities)) {
    body.section(
      valueText(entity.logical_name),
      [
        properties(t, entity, [
          ["physical_name", t("column.physicalName")],
          ["description", t("column.description")],
          ["key_fields", t("entity.keyFields")],
          ["schema_ref", t("entity.schemaRef")],
          ["type_ref", t("entity.typeRef")],
          ["glossary_term_id", t("entity.termId")],
          ["related_terms", t("entity.relatedTerms")],
        ]),
        recordTable(records(entity.fields), [
          ["logical_name", t("column.logicalName")],
          ["physical_name", t("column.physicalName")],
          ["description", t("entity.fieldMeaning")],
          ["type", t("column.type")],
          ["unit", t("entity.unit")],
          ["constraints", t("entity.constraints")],
          ["allowed_values", t("entity.allowedValues")],
          ["allowed_values_detailed", t("entity.allowedValuesDetailed")],
          ["example", t("column.example")],
          ["glossary_term_id", t("entity.termId")],
        ]),
      ].join("\n\n"),
    );
  }
  return body.render();
}

export function renderRoles(doc: YamlRecord, t: DocsTranslator): string {
  const body = new TableBody(t);
  body.section(
    t("roles.heading"),
    recordTable(records(doc.roles), [
      ["code", t("roles.code")],
      ["name", t("column.name")],
      ["project_note", t("roles.projectNote")],
    ]),
  );
  return body.render();
}

export function renderMembers(doc: YamlRecord, t: DocsTranslator): string {
  const body = new TableBody(t);
  body.section(
    t("members.heading"),
    recordTable(records(doc.members), [
      ["nickname", t("members.id")],
      ["display_name", t("column.displayName")],
      ["roles", t("column.role")],
      ["type", t("column.kind")],
      ["focus", t("members.focus")],
      ["note", t("column.supplement")],
    ]),
  );
  if (Array.isArray(doc.rules))
    body.section(
      t("members.rulesHeading"),
      recordTable(
        doc.rules.map((rule) => ({ rule })),
        [["rule", t("members.rule")]],
      ),
    );
  return body.render();
}

export function renderTimeline(doc: YamlRecord, t: DocsTranslator): string {
  const body = new TableBody(t);
  body.section(
    t("timeline.premisesHeading"),
    properties(t, doc, [
      ["planned_start_date", t("timeline.plannedStartDate")],
      ["notes", t("column.notes")],
    ]),
  );
  body.section(
    t("timeline.tracksHeading"),
    recordTable(records(doc.tracks), [
      ["track", t("timeline.track")],
      ["domains", t("column.domains")],
      ["catalog_status", t("timeline.catalogStatus")],
      ["catalog_duration_estimate_days", t("timeline.catalogDuration")],
      ["order", t("timeline.order")],
      ["parallel_group", t("timeline.parallelGroup")],
      ["depends_on", t("timeline.precedingTracks")],
      ["note", t("column.supplement")],
    ]),
  );
  return body.render();
}

export function renderMilestones(doc: YamlRecord, t: DocsTranslator): string {
  const body = new TableBody(t);
  body.section(
    t("milestones.heading"),
    recordTable(records(doc.milestones), [
      ["id", t("column.id")],
      ["name", t("column.name")],
      ["artifact_name", t("milestones.artifact")],
      ["depends_on", t("column.precedingTasks")],
      ["owner", t("column.ownerRole")],
      ["date_hint", t("milestones.dateHint")],
      ["tags", t("milestones.tags")],
      ["notes", t("column.notes")],
    ]),
  );
  if (Array.isArray(doc.tasks))
    body.section(
      t("milestones.tasksHeading"),
      recordTable(records(doc.tasks), [
        ["id", t("column.id")],
        ["name", t("column.name")],
        ["owner", t("column.ownerRole")],
        ["depends_on", t("column.precedingTasks")],
      ]),
    );
  return body.render();
}

export function renderViewpoints(doc: YamlRecord, t: DocsTranslator): string {
  const body = new TableBody(t);
  if (typeof doc.extends === "string") {
    body.section(
      t("viewpoints.extendsHeading"),
      t("viewpoints.extends", { link: `[[${doc.extends}]]` }),
    );
  }
  const lists: [key: string, title: string, columns: Column[]][] = [
    [
      "categories",
      t("viewpoints.categoriesHeading"),
      [
        ["id", t("column.id")],
        ["name", t("column.name")],
      ],
    ],
    [
      "coverage_types",
      t("viewpoints.coverageTypesHeading"),
      [
        ["id", t("column.id")],
        ["name", t("column.name")],
        ["description", t("column.description")],
        ["applies_to", t("viewpoints.appliesTo")],
      ],
    ],
    [
      "severity_levels",
      t("viewpoints.severityLevelsHeading"),
      [
        ["id", t("column.id")],
        ["description", t("viewpoints.severityMeaning")],
      ],
    ],
    [
      "verdict_definitions",
      t("viewpoints.verdictsHeading"),
      [
        ["id", t("column.id")],
        ["description", t("viewpoints.verdictMeaning")],
      ],
    ],
    [
      "viewpoints",
      t("viewpoints.heading"),
      [
        ["id", t("column.id")],
        ["role", t("column.role")],
        ["category", t("column.category")],
        ["title", t("column.viewpoint")],
        ["check", t("viewpoints.check")],
        ["evidence", t("column.evidence")],
        ["default_severity", t("column.severity")],
        ["evaluation", t("viewpoints.evaluation")],
      ],
    ],
    [
      "role_viewpoint_sets",
      t("viewpoints.byRoleHeading"),
      [
        ["role", t("column.role")],
        ["viewpoints", t("column.viewpointId")],
      ],
    ],
  ];
  for (const [key, title, columns] of lists) {
    if (Array.isArray(doc[key])) body.section(title, recordTable(records(doc[key]), columns));
  }
  // 適用条件を省くと観点を誤用するため、指定された観点だけ補表で示す。
  const scoped = records(doc.viewpoints).filter(
    (item) =>
      item.document_kinds || item.grade_targets || item.comparison_sources || item.coverage_types,
  );
  if (scoped.length)
    body.section(
      t("viewpoints.applicabilityHeading"),
      recordTable(scoped, [
        ["id", t("column.viewpointId")],
        ["coverage_types", t("viewpoints.coverage")],
        ["grade_targets", t("viewpoints.gradeTargets")],
        ["comparison_sources", t("viewpoints.comparisonSources")],
        ["document_kinds", t("viewpoints.documentKinds")],
      ]),
    );
  if (doc.disabled !== undefined)
    body.section(t("viewpoints.disabledHeading"), properties(t, doc.disabled));
  if (doc.grade_rubric !== undefined)
    body.section(t("viewpoints.gradeRubricHeading"), properties(t, doc.grade_rubric));
  return body.render();
}

export function renderDctIndex(doc: YamlRecord, t: DocsTranslator): string {
  const body = new TableBody(t);
  body.section(
    t("catalog.settingsHeading"),
    properties(t, doc, [
      ["project_id", t("column.project")],
      ["size", t("catalog.size")],
    ]),
  );
  const visit = (groups: YamlRecord[], parent: string): void => {
    for (const group of groups) {
      const name = [parent, valueText(group.name)].filter(Boolean).join(" / ");
      if (Array.isArray(group.domains))
        body.section(
          name,
          recordTable(records(group.domains), [
            ["domain", t("column.domain")],
            ["name", t("column.name")],
            ["overview", t("column.overview")],
          ]),
        );
      visit(records(group.groups), name);
    }
  };
  visit(records(doc.groups), "");
  return body.render();
}

export function renderDct(doc: YamlRecord, t: DocsTranslator): string {
  const body = new TableBody(t);
  body.section(
    t("catalog.settingsHeading"),
    properties(t, doc, [
      ["project_id", t("column.project")],
      ["domain", t("column.domain")],
      ["base_path", t("column.basePath")],
    ]),
  );
  const visit = (groups: YamlRecord[], parent: string): void => {
    for (const group of groups) {
      const name = [parent, group.name ? valueText(group.name) : ""].filter(Boolean).join(" / ");
      const items = records(group.deliverables);
      if (items.length) {
        body.section(
          name || t("catalog.deliverablesHeading"),
          [
            properties(t, group, [
              ["base_path", t("catalog.relativeLocation")],
              ["note", t("column.notes")],
            ]),
            recordTable(items, [
              ["local_id", t("catalog.deliverableId")],
              ["name", t("column.name")],
              ["kind", t("column.kind")],
              ["depends_on", t("column.basis")],
              ["overview", t("column.overview")],
            ]),
            ...items
              .filter((item) => item.done_criteria || item.path || item.brief)
              .map((item) =>
                [
                  `**${code(String(item.local_id))}**`,
                  properties(t, item, [
                    ["path", t("column.path")],
                    ["rulebook", t("catalog.rulebook")],
                    ["brief", t("catalog.brief")],
                    ["note", t("column.notes")],
                  ]),
                  recordTable(records(item.done_criteria), [
                    ["text", t("catalog.doneCriteria")],
                    ["roles", t("catalog.reviewRoles")],
                    ["viewpoint", t("column.viewpointId")],
                  ]),
                ].join("\n\n"),
              ),
          ].join("\n\n"),
        );
      }
      visit(records(group.groups), name);
    }
  };
  visit(records(doc.groups), "");
  return body.render();
}
