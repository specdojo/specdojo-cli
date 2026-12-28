---
specdojo:
  id: specdojo:trc-requirements-to-specs-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  recipe: not-needed
  sample: specdojo:trc-requirements-to-specs-sample
  template: not-needed
  translated_from:
    locale: ja
    source_hash: 548aded23736d39bad198de4eec7b294c1c2d53ecaa236cfdb9cbfe16d20eb7e
    date: "2026-12-28"
---

# Traceability (Requirements to Specifications) Rulebook

This rulebook defines the format of a view that shows the mapping between requirements and specifications, generated from `relations.satisfies` of the specification documents and the requirement item IDs written in their bodies, so that missed requirements, missed specifications, and IDs that do not exist are found.

## 1. General policy

- **Target**: This covers making the mapping between requirements and specifications visible, and does not cover the body of the requirements or specifications.
- **Authoritative source and generation**: The specification documents are the authoritative source for the mapping. The mapping per document is `relations.satisfies` in the frontmatter, and the mapping per item is `@req:<requirement-document-id>:<item-id>` written in the body (see “How to write the mapping” for how to write them). Generate this view from the specification documents and the requirement documents with `specdojo trace specs`.
- **Boundary of editing**: This view has no section to write by hand. All sections and the frontmatter are made only from the requirement documents, the specification documents, and the generation settings, and the previous version is not used. To correct it, correct the generation source and regenerate it. Manage the purpose, what is out of scope, the population, the extraction range of the specifications, and `status` in the generation settings; how to fix the gaps, the owner, and the due date in register items; and the change history in Git.
- **Level of description**: One row is one requirement item of the population and the group of specifications that correspond to it.
- **Optional management view**: Only projects that need it generate it, and it has no domain or track of its own.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation

Generate this view after the requirements (such as the business acceptance criteria `bac-*`) and the specifications that satisfy them (such as system functions `sf-*` and business specifications `bes-*`) have been created, and regenerate it when the specifications are reviewed and when the requirements or specifications change (when items are added, when `relations.satisfies`, item IDs, or `status` change, or when unresolved matters are resolved). The mapping from requirements to tests is covered by the tags in the [[specdojo:cbt-test-code-rulebook|Test Implementation (Contract-Based Testing) Rulebook]] and by the [[specdojo:cbt-consistency-rulebook|Contract Consistency Check (Contract-Based Testing) Rulebook]], and the notation of item IDs and the format of the tags (`@req:<requirement-document-id>:<item-id>`) are shared with them.

## 3. File naming and IDs

- **File name**: Use `trc-requirements-to-specs.md`. When splitting it, use `trc-requirements-to-specs-<term>.md`, and place generation settings for each volume.
- **Location**: `controls/generated/traceability/` directly under the project is recommended. When listing it in the deliverable catalog, use `kind: generated` (the templates list it in the management views of project management at size `large` or above). The output destination can be changed with `out` in the generation settings.
- **Document ID**: The mapping table in the recommended location is specific to a project, so use `<project-id>:trc-requirements-to-specs`. When changing `out` to the location of the product specifications, use `trc-requirements-to-specs`, and when declaring it in the deliverable catalog, make it match the declaration (in both cases, add `-<term>` at the end when it is split). Write the same value in `id` of the generation settings (if you do not write it, the ID becomes `trc-requirements-to-specs` without `<project-id>:`).
- **Notation of requirement items**: In the `Requirement ID` column of the matrix, show the pair of the requirement document ID and the item ID in the document as `<requirement-document-id> <item-id>` (example: `bac-checkout BAC-01`). Use the item IDs defined by the requirement document as they are, and do not number them in this view.

### 3.1. How to write the mapping

In a specification document, write the requirements it satisfies in the following 2 places.

- **Frontmatter**: In `relations.satisfies`, write the IDs of the requirement documents it satisfies (`bac-checkout`, or `specdojo:bac-checkout` with a namespace).
- **Body**: For each item it satisfies, write `@req:<requirement-document-id>:<item-id>` in inline code (example: `` `@req:bac-checkout:BAC-01` ``). Place it in the section that has the description that satisfies the item (such as a column of the function list table, or directly below the heading of a business rule), and do not create a separate mapping table. When a subordinate item (example: `C-01` of `BAC-01`) is written, treat it as a mapping to the item above it.

Only pairs whose requirement document is declared in `relations.satisfies` and whose item ID is also written in the body are counted as items. An item written only in the body is not counted, and is detected as a missing declaration. For a requirement document whose item IDs fit the form of an ID reference (lowercase letters, digits, and hyphens), the item IDs may also be written directly in `relations.satisfies`.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                                                                                                                         | Required | Description                       |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------- |
| `rulebook` | `specdojo:trc-requirements-to-specs-rulebook`                                                                                                                 | Yes      | Declares the ID of this rulebook  |
| `status`   | `status` in the settings (`draft` if it is not written)                                                                                                       | Yes      | Written by `specdojo trace specs` |
| `based_on` | IDs of `based_on` in the settings, the requirement documents used as the population, and the specifications mapped to the requirement items of the population | Yes      | Written by `specdojo trace specs` |

## 5. Content requirements

| Section           | Required | Content and acceptance criteria                                                                                                                                                                                                                                                                       |
| ----------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Purpose and scope | Yes      | `purpose` in the settings (if it is not written, a fixed sentence made from the requirement documents and the extraction range of the specifications), and what is out of scope in `out_of_scope` with the reason                                                                                     |
| Trace premises    | Yes      | The population of requirements and its count, the items outside the population, the extraction range of the specifications and their count, the trace unit, how to write the mapping, the means of generation, and `context` in the settings (such as the version of the generation source)           |
| Trace matrix      | Yes      | All requirement items of the population are listed in the 6 standard columns, and specifications that correspond to no requirement item are shown in a separate table                                                                                                                                 |
| Status summary    | Yes      | The count per satisfaction status (the total matches the count of the population), and the count of specifications that correspond to no requirement item                                                                                                                                             |
| Gaps              | Yes      | For each requirement item that is not `satisfied`, the satisfaction status and the reason (no specification corresponds to it, a specification is not `ready`, or unresolved matters remain; `None` if there is nothing), and that the fix, the owner, and the due date are managed in register items |

### 5.1. Means of generation

Generate the view with `specdojo trace specs --config <path>`, and confirm with `--check` that there is no difference from the generation source. For the items of the settings, and for how to move a document that still has sections written by hand in the previous form, follow `trace specs` in the [[specdojo:command-reference-deliverables|CLI Command Reference (Deliverables and Planning)]]. The command processes in the following order.

1. Decide the population: From the requirement documents in the settings, list the item IDs at the beginning of headings and in the first column of tables. When the population is narrowed with `items` in the settings, treat the remaining items as existing but outside the population.
2. Extract the specifications: Treat the documents in the extraction range of the settings (files or directories, and a regular expression for the id) that have `specdojo.id` in the frontmatter as specifications, and read `relations.satisfies`, `status`, the item IDs of `@req:` in the body, and the number of unresolved matters (`_UNDECIDED_` and `_TODO_`).
3. Map them: Following “How to write the mapping”, decide the requirement items that each specification satisfies.
4. Check: Check the types in the following table, and exit with code 1 if a type that stops by default is detected.
5. Create the tables, the summary, and the gaps, following the standard columns and “Judging the satisfaction status”.

| Type                  | What it detects                                                                                                                                                                   | Stops by default |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `unknown-id`          | `relations.satisfies` and `@req:` in the body that point to a requirement document or item that does not exist (a specification that points to a requirement that does not exist) | Yes              |
| `unsatisfied`         | A requirement item of the population to which no specification corresponds (a requirement without a specification)                                                                | Yes              |
| `out-of-population`   | A specification that points to a requirement item that exists but is outside the population                                                                                       | -                |
| `undeclared-relation` | `@req:` in the body whose requirement document is not in `relations.satisfies` (not counted in the mapping)                                                                       | -                |
| `document-only`       | A specification that declares a requirement document but has no item ID of that document in its body                                                                              | -                |
| `unmapped-spec`       | A specification that corresponds to no requirement item of the population                                                                                                         | -                |

### 5.2. Standard columns of the trace matrix

| Column name         | Generation source and derivation rule                                                                                                                      |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Requirement ID      | The requirement item of the population (`<requirement-document-id> <item-id>`). Listed in the order in which they are written in the requirement document  |
| Requirement summary | The key point of the heading or table row of the item in the requirement document                                                                          |
| Satisfying spec IDs | The IDs of the specifications that satisfy the item according to “How to write the mapping” (multiple allowed; if there are none, `None` instead of blank) |
| Status              | `not started` / `partially satisfied` / `satisfied`. Follow “Judging the satisfaction status”                                                              |
| Gap                 | That no specification corresponds to it, or the number of unresolved matters that remain in the corresponding specifications. `None` if there is nothing   |
| Notes               | The `status` of each corresponding specification used for the judgment                                                                                     |

Specifications that correspond to no requirement item of the population are shown after the matrix in a table of “Spec ID / Declared in `relations.satisfies` / Gap”. The rows of this table have no satisfaction status, and are not included in the counts per satisfaction status in the summary.

### 5.3. Judging the satisfaction status

| Status                | Condition                                                                                                            |
| --------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `not started`         | No specification satisfies the requirement item                                                                      |
| `partially satisfied` | There are corresponding specifications, but one or more of them are not `ready`, or gaps (unresolved matters) remain |
| `satisfied`           | All corresponding specifications are `ready`, and the gap is `None`                                                  |

## 6. Writing guidance

See the sample declared in `sample` of the frontmatter for a completed example.

### 6.1. Purpose and what is out of scope (generation settings)

- **Decision criterion**: `purpose` makes clear for which review or change decision the view is used, and the requirements of which release or area it covers. In `out_of_scope`, what was excluded from the population and the extraction range is written with the reason.
- **Good example**: Write in `purpose` “Shows the mapping between the checkout, inventory, discount, and audit requirements of the first release and the specifications that satisfy them, to find missed requirements at the specification review.”, and in `out_of_scope` “Requirements of the next release / Because the requirements are not settled yet”.
- **Bad example**: Write in `purpose` “Manages the mapping between requirements and specifications.” (the scope and the situation in which it is used are unclear).

### 6.2. Generation settings and how to write the mapping

- **Decision criterion**: When another person runs `specdojo trace specs --check` with the same settings and version, there is no difference. The item IDs in the body of a specification are near the description that satisfies the item.
- **Good example**: Write “Version of the generation source: `7c41e9d` of `main`” in `context` of the settings. Write `` `@req:req-2026-r1:REQ-002` `` directly below the heading of the allocation rules in `bes-stock-allocation`.
- **Bad example**: Create a mapping table at the end of a specification that only lists the IDs of requirements (it is unclear which description satisfies them, and the table becomes a duplicate authoritative source).

### 6.3. Handling gaps (register items)

- **Decision criterion**: Gaps are resolved in the deliverable that is the generation source, and the register item makes clear which deliverable is corrected, and how, for the gap to be judged as resolved. For the requirement IDs to resolve with priority, the reason for the decision, such as the business impact, is added.
- **Good example**: “req-2026-r1 REQ-004 / No specification corresponds to it / Add the retention policy to `bes-audit-log`, and write `req-2026-r1` in `relations.satisfies` and `@req:req-2026-r1:REQ-004` in the body / It becomes `partially satisfied` or better at regeneration”
- **Bad example**: “The audit log will be handled in the future.” (there is neither a deliverable to correct nor an assessment criterion)

## 7. Prohibited content

| Prohibited content                                                                                          | Reason                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Correcting a generated document by hand (including adding the purpose, the response policy, or the history) | Because it disagrees with the generation source, and the correction is lost at regeneration                                  |
| Creating a separate mapping table in a specification document that only lists the IDs of requirements       | Because it becomes a duplicate authoritative source with “How to write the mapping”, and inconsistencies appear at an update |
| Writing `@req:` in the body without declaring the requirement document in `relations.satisfies`             | Because the mapping cannot be traced from the typed references, and it is not counted in the mapping                         |
| Copying the full text of the requirements or specifications                                                 | Because it causes duplicate maintenance with the authoritative source, and inconsistencies appear at an update               |
| Leaving the settings so that `unknown-id` and `unsatisfied` do not stop                                     | Because specifications that point to requirements that do not exist, and missed requirements, are hidden from the tables     |
