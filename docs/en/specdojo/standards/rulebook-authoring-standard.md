---
specdojo:
  id: specdojo:rulebook-authoring-standard
  type: standard
  status: draft
  translated_from:
    locale: ja
    source_hash: a4bdeb9d3671470a5e823d3d3769c57a9ffda66000b9e63be48fbe0885e0c15b
    date: "2026-12-24"
---

# Rulebook Authoring Standard

This standard defines the section structure, writing rules, Frontmatter conventions, prohibited content, and maintenance rules that a rulebook (`*-rulebook.md`) must follow.

## 1. Scope of application

- Target: All `*-rulebook.md` directly under `docs/ja/specdojo/rulebooks/` and under `docs/ja/specdojo/rulebooks/<authority>/`
- Purpose: Unify the section structure, heading levels, writing quality, and Frontmatter to make reference and maintenance easy
- File name and ID rules for rulebooks: `IDs of kata documents` and `local-id of kata documents` in the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]]

## 2. Principles for heading levels and section numbers

- Use `#` only for the title. Start sections from `##`.
- Number sections consecutively from 1 without skipping, and always add `.` at the end (e.g. `## 1.`, followed by `## 2.`). Do not use a heading without a number such as `## General policy` (because it makes reference and navigation difficult).
- Refer to a section by its title (e.g. `Content requirements`), not by its number alone (such as `§5` / `Section 5`) (because references become outdated when section numbers change).
- Place the **English name (1 line)** directly under the title, and the **purpose and overview (1 to 3 sentences)** directly under it. In a document in a language other than Japanese, follow [[specdojo:document-metadata-standard|Document language and substitutions]].

## 3. Frontmatter conventions

- Use `<prefix>-rulebook.md` as the file name.
- The [[specdojo:document-metadata-standard|Document Metadata Standard]] is the authoritative source for the common principles, and [rulebook-frontmatter.schema.yaml](../../../specdojo/schemas/v1/rulebook-frontmatter.schema.yaml) is the authoritative source for the permitted fields, the constraints on values, and the machine validation.
- Declare in `deliverable_type` the one `type` of the deliverable that the rulebook covers. This declaration is the authoritative source against which the `type` of deliverables, samples, and files generated from templates is compared. Follow `Common principles` in the Document Metadata Standard for the meanings of the values, what is compared, and the conditions that result in an error. Do not declare `template` / `sample`, because they are not classifications of deliverables.

| Field              | Required | Description                                                                                                                                            |
| ------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| id                 | Yes      | A unique ID in the form `specdojo:<prefix>-rulebook` for a bundled rulebook, and `<kata_authority>:<prefix>-rulebook` for a rulebook created by a user |
| type               | Yes      | Always `rulebook`                                                                                                                                      |
| `deliverable_type` | Yes      | The type of the deliverable. `project` / `requirement` / `glossary` / `flow` / `rule` / `data` / `ui` / `api` / `architecture` / `test` / `operations` |
| status             | Yes      | `draft` / `ready` / `deprecated`                                                                                                                       |
| target_format      | Optional | The format of the target document (`yaml` / `json` / `markdown`)                                                                                       |
| includes           | Optional | An array of the full IDs of rulebooks (such as notation parts) to apply together                                                                       |
| recipe             | Optional | The full ID of the corresponding recipe, `undecided`, or `not-needed`                                                                                  |
| sample             | Optional | The full ID or an array of IDs of the corresponding sample, or one of the two states above                                                             |
| template           | Optional | The full ID of the corresponding template, `undecided`, or `not-needed`                                                                                |
| based_on           | Optional | Higher-level conventions and documents that serve as the basis                                                                                         |
| supersedes         | Optional | Replacement relationship                                                                                                                               |

- When `target_format` is not written, treat markdown as the target.
- `deliverable_type` is required for all rulebooks regardless of format and maturity. Classify an index by the content it covers, and limit `project` to management documents of the project. Notation parts applied through `includes`, such as Mermaid, also declare the type of the deliverable they cover.
- Write `includes` in the main rulebook (e.g. `cxd-rulebook` declares `specdojo:cxd-mermaid-rulebook`). Do not include the rulebook itself. Only one level is followed, and `includes` declared by an applied rulebook is not applied, so list all the necessary rulebooks in the main rulebook. The declarations of the main rulebook are used for `sample` / `template` / `target_format`.
- `recipe` / `sample` / `template` are the authoritative source for whether each is needed and where it is located: `undecided` means that the need has not been judged, omitting the field means that it is needed but not yet in place, a full ID means that it is needed and in place, and `not-needed` means that it is not needed. When `template` is not a full ID, `deliverable scaffold` falls back to a minimal template.
- A full ID is used to resolve the paths of the references when generating a plan of `fully-guided` / `recipe-guided` (the rulebook serves as the hub of references). Declare it explicitly even when it follows the naming convention; `exec validate` gives a warning when the declared file does not exist. The extension of `sample` follows `target_format`.
- When there are several completed examples in the same rulebook family, declare `sample` as an array of IDs. The first entry of the array is used as the default example.

Example:

```yaml
---
specdojo:
  id: specdojo:imp-business-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
---
```

## 4. Standard section structure (`*-rulebook.md`)

As a rule, use the following section structure. Unnecessary sections may be omitted, but stating the reason for the omission is recommended.

| Section number | Section title           | Required | Description                                                                                                                                                                                                         |
| -------------- | ----------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1              | General policy          | Yes      | Put together the purpose, the scope of application, and the policy on the level of description                                                                                                                      |
| 2              | Section on the position | Optional | The relationship with other documents and the definitions of terms (follow `Section names` for the name and the content that can be placed)                                                                         |
| 3              | File naming and IDs     | Yes      | id / file name / naming rules                                                                                                                                                                                       |
| 4              | Recommended frontmatter | Optional | Fields specific to the kata (follow `Form of the recommended frontmatter section` for the form)                                                                                                                     |
| 5              | Content requirements    | Yes      | The purpose of each section or key, whether it is required or optional, and the writing conventions. In a family whose template is not yet in place, it also covers the content structure to refer to when starting |
| 6              | Writing guidance        | Yes      | How to write each section, recommended tables, examples, and so on                                                                                                                                                  |
| 7              | Prohibited content      | Yes      | Descriptions that must not be written, schema violations, and so on (follow `Form of the prohibited content section` for the form)                                                                                  |

Notes:

- In a family that declares a template by document ID, the template is the authoritative source for the skeleton of the heading order, tables, and entry fields, and the content requirements of the rulebook keep the purpose of each section or key, whether it is required or optional, and the writing conventions. Do not copy a list of the same headings.
- In a family with `template: not-needed`, `template: undecided`, or the template field omitted, write in the content requirements the necessary sections and keys and whether each is required or optional, so that the content requirements of the deliverable can be judged.
- In the writing guidance, place how to write each section and examples (recommended tables and written examples), and state the policy that the higher level (index) is the SSOT for common matters, to avoid duplication.
- **The sample is the authoritative source for completed examples.** Place a completed example in `<prefix>-sample`, and do not place a `Sample` section in the rulebook. If the same completed example is held in two places, one of them is left behind when the content requirements change.
- Show the relationship with the sample / recipe / template only with `sample` / `recipe` / `template` in the Frontmatter, and do not place link sections (such as `Authoring recipe` / `Template`) or wikilinks in the body. A plan resolves the references from the Frontmatter, so links in the body do not work as a means of reference.
- Place term definitions only when there are domain-specific words or several interpretations of the same word. For headings and terms whose meaning can be defined in the content requirements or the writing guidance, do not duplicate them by rephrasing; omit the term definitions.

### 4.1. Section names

- Choose the name of section 2 from the following three according to its content, and do not use any other name (because it takes more effort to find the section in each family, and section references become inconsistent).
  - `Position in the documentation and term definitions`: Write both the relationship with other documents and the definitions of terms.
  - `Position in the documentation`: Write only the relationship with other documents, and do not place term definitions.
  - `Term definitions`: Do not write the relationship with other documents; place only the definitions of terms.
- Do not place rules (how to write) in section 2. Place rules in the content requirements or the writing guidance (because they become scattered and hard to find).
- Name the section on the requirements for the body `Content requirements`. Do not use any other name (such as `Content structure (standard template)`).
- Use only `Recommended frontmatter` as the name of the section on recommended Frontmatter fields.

### 4.2. Form of the recommended frontmatter section

- In the first sentence of the section, state by reference that the [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`) and which of those fields are required. Do not put the common fields in the table.
- For a Markdown kata, use the columns “Field, Value, Required, Description” in the table, and limit the rows to the following three kinds.
  - The value of `type`
  - The ID of `rulebook`
  - The optional fields used in the kata and their relationships
- For a notation kata (a rulebook applied from `includes` of the main rulebook), do not place a table; write in one sentence that `rulebook` of the deliverable follows the main rulebook.
- For a standalone YAML kata, state in one sentence that the metadata is placed at the root, and then include the specific required keys in a table with the same columns.

### 4.3. Form of the prohibited content section

- Use a table with the columns “Prohibited content, Reason”. Write one prohibition and its reason in each row.

## 5. Writing guidance

- Write each section at a level of detail at which it can be assessed “what this section defines”.
- Describe a document’s position in terms of “the usage situation and the decision the document supports”, rather than “who makes which decision in which usage situation”.
- Do not require in the content requirements that the body of a deliverable contain the assignment of roles that create, check, or approve the document, or progress such as the range of approval, reservations, and sending back. Track approvals and reservations in the register ticket. Families that deal with roles as the content of the document, such as RACI, team structure, user contact points, and business owners, are out of scope.
- For common matters, treat the higher-level document as the SSOT, and avoid duplicate descriptions.
- Unify terms within a file, and do not bring in naming variations such as `index` / `overview`.
- Follow “Revising and retiring documents and managing life cycle changes” in the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the revision and retirement of deliverables, replacement (`supersedes`), deprecation (`deprecated`), and the requirements for describing the impact tracing to the referring items (lists, processes, data, implementation, and tests) and the Role codes in charge. Each rulebook defines the concrete targets to update and the division of roles for the deliverables of its own family.
- For `File naming and IDs`, follow the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]]. Refer to `IDs of kata documents` for the IDs of kata documents, and `Mapping between document types and prefixes (updated)` for the prefixes of deliverables.
- Match the rules for the body and the examples to the format indicated by `target_format`.
- For `target_format: yaml` / `json`, define the leading metadata fields equivalent to Frontmatter, the root keys, the required keys, and the type constraints at a level of detail that can be implemented.
- Write undecided matters and tentative information in the body with the following common labels in italics.
  - `_TODO_`: A matter that a human or generative AI needs to check, add to, or correct later
  - `_UNDECIDED_`: A matter that is undecided because the decision has not been made, not because information is lacking
  - `_ASSUMPTION_`: A premise or hypothesis tentatively placed at this point
  - `_CONTEXT_:`: An instruction for drafting. Follow “Context markers” in the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the notation and for reflecting and recording it.

## 6. Enriching the content (preventing thin documents)

- Place at least three concrete items (bullet points or table entries) in each required section.
- Present at least one definition of the columns of a recommended table (e.g. ID, purpose, condition, assessment criterion, owner).
- For each of the viewpoints of needs, quality characteristics, testing/acceptance, operation/maintenance, and traceability, check whether the corresponding description is missing. If a viewpoint necessary for the target deliverable is missing, add it by referring to `Purpose` and `Main content` in the [Deliverables Reference](../../../ja/specdojo/references/deliverables-reference.md), similar rulebooks, general development knowledge, and the deliverable viewpoints of PMBOK.

## 7. Prohibited content

The prohibitions on section numbers, names, and placement are shown in `Principles for heading levels and section numbers` and `Standard section structure`, and those on describing roles and approval in `Writing guidance`.

| Prohibited content                                                                                                                         | Reason                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Writing implementation details (full SQL, concrete class names, and detailed API design) in the body of a rulebook                         | The requirements of the deliverable and the implementation get mixed, which makes maintenance hard |
| Using ambiguous or abstract words (such as sufficient, appropriate, and no problem) without writing conditions that can be judged          | The requirements cannot be assessed                                                                |
| Adding your own labels other than `_TODO_:` / `_UNDECIDED_:` / `_ASSUMPTION_:` / `_CONTEXT_:` while they are undefined in the common rules | The meaning of the labels differs between readers and tools                                        |
| Leaving decided content with its label, or overusing labels as a substitute for the body                                                   | The distinction between undecided and decided matters is lost                                      |

## 8. Maintenance rules

- When you change the section structure, update the table in this document and make the existing `*-rulebook.md` consistent with it.
- Place actual data and a large enumeration of cases in the target document, not in this document. This document defines “how to write and structure”.
- Align tables with the `SpecDojo: Format Markdown Table` command as necessary.
- When both `<prefix>-rulebook.md` and `docs/specdojo/schemas/v1/<prefix>.schema.yaml` exist,
  a rulebook with `status: ready` and `target_format: yaml` / `json` is inspected by
  `validate:schema:rulebook-enums` as the same deliverable family.
- In the body of an inspected rulebook, state all the string enum values of the corresponding schema as independent values.
  The Frontmatter and the `_PLACEHOLDER_` values used only for scaffold are not used in assessing the coverage.
- Rulebooks without a corresponding schema, rulebooks with `draft` / `deprecated`, and rulebooks
  whose target is Markdown are out of scope of the enum coverage inspection.
- When you add or rename a rulebook, decide how to handle the new rulebook for each viewpoint that lists
  `include` / `exclude` of `document_kinds` in `docs/ja/specdojo/defaults/pm-review-viewpoints.yaml`.
  Add the rulebook ID to `exclude` when you do not apply the viewpoint (for a viewpoint with `include`, to `include` when you apply it),
  and to `confirmed_default` when you leave the default result as is.
- The validation of `src/docs/viewpoint-document-kinds-check.ts` reports a missing decision as an error
  by the pair of viewpoint ID and rulebook ID. The validation is run with `npm test` (included in `npm run check`),
  and can also be checked alone with `npx tsx src/docs/viewpoint-document-kinds-check.ts`.
