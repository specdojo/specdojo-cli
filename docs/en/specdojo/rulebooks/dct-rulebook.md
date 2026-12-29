---
specdojo:
  id: specdojo:dct-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: yaml
  recipe: not-needed
  sample: specdojo:dct-sample
  template: not-needed
  translated_from:
    locale: ja
    source_hash: 0240f345d0edde9d901b3899f2628ed341cc5d658321ebe5ed4b4e124311a47b
    date: "2026-12-28"
---

# Deliverable Catalog (by Domain) Rulebook

This document defines the rules for listing the `local_id`, `kind`, `depends_on`, location, and `done_criteria` of deliverables in a machine-readable form in the deliverable catalog of each domain (`dct-<domain>.yaml`), and using the list as the foundation for schedule expansion, review plan generation, and traceability. `docs/specdojo/schemas/v1/dct.schema.yaml` is the SSOT for the details of the structure, and these rules add the operation policies that the schema cannot express.

## 1. General policy

- The catalog concentrates on managing the metadata (IDs, types, dependencies, locations, overviews, and done criteria), and each deliverable file is authoritative for the body of the individual deliverable.
- To prevent omissions, duplicates, and deliverables whose location is unknown, write every deliverable produced in the project in one of the domain catalogs.
- The [[specdojo:dct-index-rulebook|Deliverables Catalog Index Rulebook]] is the SSOT for matters common to the whole catalog (how to decide the size, the classification of groups, and so on); do not redefine them in these rules or in the deliverables.
- Structure of the kata: There is a template for each domain, `dct-<domain>-template.yaml` (`dct-<domain>-<part>-template.yaml` for a physical split), and `catalog scaffold` selects it from `domain`. `template` in the frontmatter can hold only one ID, so it is `not-needed` in this document, and the template for each domain is used.
- Common operation: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for promotion of `status` and approval, revision and retirement, and carrying over unresolved matters. Do not restate them in this document or in the deliverables. Handle the formatting and lint of documents in the validation of the repository.

## 2. Position in the documentation

```mermaid
flowchart LR
  DCT_IDX["dct-index<br>Deliverable catalog index"]
  DCT_DOM["dct-&lt;domain&gt;.yaml<br>Deliverable catalog of each domain"]
  ART["Deliverable itself<br>&lt;local_id&gt;.md, etc."]

  DCT_IDX --> DCT_DOM --> ART

  classDef target stroke-width:4px
  class DCT_DOM target
```

Each catalog is referred to from the index in `dct-index`, and the deliverable itself is resolved from `base_path` and the `path` of each deliverable.

## 3. File naming and IDs

### 3.1. File naming conventions

- Make the filename `dct-<domain>.yaml`, and match `<domain>` with the value of the `domain` key (e.g. `dct-project-management.yaml`).
- When you physically split one domain, make the filename `dct-<domain>-<part>.yaml`, and keep the `<domain>` before the split in `domain` of each file. Make `<part>` a kebab-case name that represents the axis of the split; when you split by deliverable type, use the prefix of the deliverable ID (e.g. both `dct-data-model-bdd.yaml` and `dct-data-model-cdsd.yaml` have `domain: data-model`). Refer to `Physical split (multiple files for one domain)` for the decision criteria.
- Make a template `dct-<domain>-template.yaml` (`dct-<domain>-<part>-template.yaml` for a physical split), and write it with `type: template`. Scaffold expands it to `dct-<domain>-<part>.yaml`, and `catalog build` merges the files as the same `domain`.

### 3.2. Conventions for IDs and identifiers

- Make `id` `<project-id>:dct-<domain>` for `type: project`, and `specdojo:dct-<domain>-template` for a template. For a physical split, add `-<part>` to the end (e.g. `prj-0001:dct-data-model-bdd`, `specdojo:dct-data-model-bdd-template`).
- Make `domain` kebab-case that begins with a lowercase letter or a digit, with a maximum of 63 characters.
- `project_id` is required for `type: project`; match it with the ID of the project in which the catalog is located.
- For `type: project`, use only lowercase letters, digits, and hyphens in `local_id`, and make it unique within the project.
- For a deliverable that is created repeatedly, separate the fixed `local_id`, which represents the family, from `instance_id_pattern`, which represents the rule for the IDs of the instances (refer to `Repeated deliverables`).

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] is the authoritative source for the types and allowed values of the common fields (such as `id` and `status`), and for which fields are required. `status` is one of `draft`, `ready`, or `deprecated`. Because the deliverable is YAML, write the metadata as top-level keys at the beginning of the file (e.g. `id`: `prj-0001:dct-project-definition`).

| Field        | Value                                               | Required        | Description                                                                 |
| ------------ | --------------------------------------------------- | --------------- | --------------------------------------------------------------------------- |
| `type`       | `project` / `template`                              | Yes             | Type of the catalog                                                         |
| `title`      | Document name                                       | Yes             | Becomes the heading of the display page                                     |
| `rulebook`   | `specdojo:dct-rulebook`                             | Yes             | Declares the ID of this rulebook                                            |
| `part_of`    | `id` of the parent `dct-index` (array)              | Optional        | Shows the parent index                                                      |
| `supersedes` | `id` of the catalogs before the replacement (array) | Optional        | Shows the catalogs before the replacement                                   |
| `project_id` | Project ID (e.g. `prj-0001`)                        | Yes (`project`) | Shows the project in which the catalog is located                           |
| `domain`     | Domain identifier                                   | Yes             | Match it with the filename `dct-<domain>.yaml`                              |
| `base_path`  | Default directory of the domain                     | Optional        | Write it as an absolute path that begins with `/`, or in the `<repo>:` form |

## 5. Content requirements

### 5.1. Root structure

The root consists of the keys in “Recommended frontmatter” and `groups` (required), the array of groups (sections). For `type: project`, an area that has no deliverables yet can be represented with an empty array `[]`.

### 5.2. `groups[]` (groups)

Each group corresponds to a section of the Markdown catalog. A leaf group has `deliverables`, and a parent group has child `groups`; a group must not have both at the same time (the schema cannot detect this, so review it in “Checks after editing”).

| Field          | Required    | Content                                                                      |
| -------------- | ----------- | ---------------------------------------------------------------------------- |
| `name`         | Optional    | Section title (e.g. `Management plan`)                                       |
| `base_path`    | Optional    | Directory in which the group is located (the `<repo>:` form is also allowed) |
| `note`         | Optional    | Additional information on the group (e.g. `Not broken down into the WBS`)    |
| `groups`       | Conditional | Array of child groups (parent group)                                         |
| `deliverables` | Conditional | Array of deliverable entries (leaf group)                                    |

### 5.3. `deliverables[]` (deliverable entries)

| Field                 | Required     | Content                                                                                                                                                                   |
| --------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `local_id`            | Yes          | Logical name of the deliverable (e.g. `prj-overview`)                                                                                                                     |
| `instance_id_pattern` | Optional     | Rule for the instance IDs of a repeated deliverable (e.g. `pjr-{sequence}-{term}`)                                                                                        |
| `name`                | Yes          | Japanese name that business users can understand (in a document in another language, follow [[specdojo:document-metadata-standard\|Document language and substitutions]]) |
| `kind`                | Yes          | `work` / `control` / `generated`                                                                                                                                          |
| `depends_on`          | Optional     | Array of the `local_id` of the deliverables it directly depends on. `[]` if there are none                                                                                |
| `overview`            | Yes          | Describes the purpose of the deliverable in one sentence                                                                                                                  |
| `brief`               | Optional     | Premises passed continuously from outside the deliverable (such as the technology stack and constraints)                                                                  |
| `path`                | Yes (`work`) | File path of the deliverable (the `<repo>:` form is also allowed)                                                                                                         |
| `rulebook`            | Optional     | Full ID of the rulebook; `undecided` if not decided, and `not-needed` if not needed                                                                                       |
| `evidence_refs`       | Optional     | Non-deliverable evidence to read in `retrofit`                                                                                                                            |
| `done_criteria`       | Yes (`work`) | Array of done criteria                                                                                                                                                    |
| `note`                | Optional     | Additional information that the structured fields cannot express                                                                                                          |

### 5.4. `evidence_refs[]` (non-deliverable evidence)

| Field     | Required | Content                                                                                         |
| --------- | -------- | ----------------------------------------------------------------------------------------------- |
| `kind`    | Yes      | Type of evidence. Only `implementation` at present                                              |
| `path`    | Yes      | File or limited directory, relative to the repository root (the `<repo>:` form is also allowed) |
| `symbol`  | Optional | Narrows the range with a declaration in a TypeScript or JavaScript file                         |
| `purpose` | Yes      | Current behavior and constraints to check from this reference                                   |

### 5.5. `done_criteria[]` (done criteria)

| Field       | Required | Content                                                                                                |
| ----------- | -------- | ------------------------------------------------------------------------------------------------------ |
| `text`      | Yes      | Verifiable condition that the deliverable must satisfy                                                 |
| `roles`     | Yes      | Array of the role codes that check the condition. A standard role or a role defined in `pm-roles.yaml` |
| `viewpoint` | Yes      | ID of the main review viewpoint (`vp-*` in `pm-review-viewpoints.yaml`)                                |

## 6. Writing guidance

### 6.1. Structure of groups

- For `type: project`, make `groups` `[]` only when the target area has no deliverables yet. Omitting `groups` or giving it a value other than an array is not allowed. Define one or more groups in a template.
- When there is no division into subdomains, line up `deliverables` in a single leaf group (flat form).
- When there are two or more subdomains, line up child groups that have `name`, `base_path`, and `deliverables` under `groups` of the parent group (sectioned form).

### 6.2. `kind` (type)

- `work`: Subject to schedule expansion. It corresponds to the work of actually creating the deliverable, and `path` and `done_criteria` are required.
- `control`: A document for managing and controlling the project. Not subject to schedule expansion.
- `generated`: An automatically generated or derived deliverable. It is not subject to schedule expansion, and the kata is not applied even if `rulebook` is written (this is derived from `kind`).

Distinguish planning deliverables by their life cycle, not by how they are generated.

- Make `dct-index`, `dct-plan-<domain>`, `sch-strategy-<track>`, and `sch-defaults`, which a person or an agent updates by making decisions, `work`.
- Make `sch-track-<track>` and `sch-milestones` `generated`, because they can be regenerated from the strategy, and declare the generation source `sch-strategy-<track>` in `depends_on`. Do the same in templates (e.g. `sch-track-launch` has `depends_on: [sch-strategy-launch]`).
- For the `sch-strategy` of the very track that owns the planning deliverables, make it `control` or place it outside the scope of that track, to avoid a cycle of self-generation.
- The epics in the register are the authoritative source for the overall plan ([[specdojo:register-operation-guide|Register Operation Guide]]). Do not newly register the deprecated `tml-index`; when you migrate, remove the old entry and the dependencies that are no longer needed.
- Do not register `dct-<domain>.yaml` itself or the generated files for display under `generated/`, to avoid duplicate maintenance.
- When you delete or rename an authoritative YAML file, also delete the display page with the old name that remains in `generated/`. Generating the display pages does not delete old pages, so if one remains, it is mistaken for a catalog or template in use.
- Add the `local_id` of the strategy and track of each track only after a human has checked the catalogs in the range of the target epic and the child todo of `catalog-planning` has been completed. Do not register in advance those of tracks that have not started.

### 6.3. `depends_on`

- When there are no dependencies, use an empty array `[]`.
- Refer to the `local_id` in the same catalog or in the catalog of another domain, and do not mix in file paths or URLs.
- For a repeated deliverable, refer to the fixed `local_id`, not to `instance_id_pattern`.

### 6.4. Declaring whether the kata are needed

- The catalog declares only the correspondence between the deliverable and the rulebook, in `rulebook`; the frontmatter of the rulebook referred to is the authoritative source for whether the recipe, sample, and template are needed and where they are.
- In `rulebook`, write the full ID of a rulebook that exists. `undecided` represents that whether it is needed has not been decided, `not-needed` represents that it is not needed, and omission represents that it is needed but not yet in place. `catalog validate` verifies that the full ID exists.
- `rulebook: none` is a value that represents “no rulebook followed” in the metadata of the deliverable itself; do not use it in the catalog.
- Treat `undecided` for a recipe, sample, or template as not yet in place; do not regard `not-needed` as missing, and do not include it in the targets of `*-maintenance` either. When you reconsider whether one is needed, update the frontmatter of the rulebook first.

### 6.5. `evidence_refs`

- This is input to the investigation, expanded as “Implementation evidence” in the edit / review plan of `approach: retrofit`. Do not use it for the basis or execution order between deliverables, as `depends_on` does, or for references to document IDs, as `based_on` does.
- Make `path` a path relative to the repository root without a leading slash. For a file in another repository, write `<repo>:` followed by the path relative to its root (e.g. `cli:src/index.ts`). `catalog validate` verifies that it exists and that there are no duplicates within the same deliverable.
- Limit `path` to a unit of responsibility, and do not specify a broad range such as `src`, `tools`, `docs`, or the repository root. Refer to the file that contains the main body of the status transitions, assessments, or validation, and if the entry point only re-exports, trace where it forwards to (`catalog validate` warns about files that only re-export).
- If only part of a large file is the basis, narrow it with `symbol`. What can be written is the name of a top-level function, class, interface, type, enum, variable, or export (`default` for the default export), and a member of a class or interface (`Class.member`). You may list the same file with different `symbol` values. `catalog validate` reports the following as errors: a `symbol` without a declaration, a `symbol` that is only forwarded (re-exported), and a `symbol` for a directory or for a file other than TypeScript or JavaScript. For files of other types, the whole file is the basis.
- `evidence_refs` is also the unit of the record of the version against which the document was compared (baseline) and of the comparison by `trace stale`. The broader the basis, the more the document appears in the list because of changes unrelated to it. Refer to “trace” in the [[specdojo:command-reference-deliverables|CLI Command Reference (Deliverables and Planning)]] for how to use it.
- In `purpose`, do not paraphrase the filename; write what to check from the reference, such as inputs and outputs, status transitions, and exceptions.
- Implementation evidence is read-only; do not add it to `targets` in the plan, to the range in which changes are permitted in the worktree, or to the commit allowlist.

### 6.6. Resolving `base_path` and `path`

- A path that begins with `/` is resolved as an absolute path from the root of the project repository, a path that begins with `<repo>:` is resolved from the root of the repository with that name, and any other path is resolved as a relative path joined to the resolved `base_path` of the nearest ancestor (group or domain). Make `<repo>` a name declared in `projects.<project-id>.repos` in the settings.
- Write `base_path` of a domain in the form that begins with `/` or in the `<repo>:` form. The schema requires one of the two.
- The canonical form of the resolved result is a path relative to the repository root, without a leading slash and with POSIX separators (`<repo>:` is kept); do not leave a leading `/` in the notation downstream, such as in the dct views, exec plans, and doc-index.

### 6.7. `done_criteria`

- Write one or more done criteria for a `work` deliverable. Do not write them for `control` or `generated`. Schedule expansion, the display pages, and plans do not use done criteria other than those of `work`, so they are not checked even if you write them.
- Write `text` in a verifiable form, such as “can be checked” and “can be identified”, and describe the behavior or state that the deliverable has achieved, not premises or instructions.
- In `roles`, write only the role codes that have the responsibility to check the condition, and in `viewpoint`, write one `vp-*` ID.

### 6.8. Repeated deliverables

- Use fixed kebab-case that represents the family for `local_id`, and separate the rule for the instance IDs into `instance_id_pattern` (e.g. `pjr-{sequence}-{term}`, `pr-{yyyy}-{mm}-{dd}-{nn}`).
- Write placeholders as lowercase letters enclosed in curly brackets, and join fixed words with hyphens.

### 6.9. Items specific to templates

- `min_size` (`small` / `medium` / `large`) is an item for choosing what to keep according to the size; write it only in `type: template`. A deliverable without it is only in `full`. “How to decide the metadata and the size” in the [[specdojo:dct-index-rulebook|Deliverables Catalog Index Rulebook]] is the authoritative source for the kata set of each size. It is removed at scaffold (the schema cannot detect it when it is written in `type: project`, so review it in “Checks after editing”).
- In a template, you may use placeholders enclosed in underscores (e.g. `_PROJECT_ID_:dct-index`) in `local_id` and `part_of`.

### 6.10. Repetition policy for business area templates (when to use `_TERM_`)

- For an item that contains `_TERM_` in `local_id` (e.g. `cdfd-_TERM_`), pattern A (multiple business areas) is the default. Duplicate the item for each business area (e.g. sales / purchasing / accounting), and replace `_TERM_` with the short name of each area.
- When there is a single target business area and you divide it into multiple items by situation or processing content, use pattern B (single area, multiple items): do not use `_TERM_`, and write a fixed `local_id` and `done_criteria` for each item. An actual example is `prj-0001:dct-data-flow`.
- In either pattern, there is no upper limit on the number of items. The one item in the template is a sample of the format; write as many as you need.

### 6.11. Physical split (multiple files for one domain)

- For a domain in which repeated elements are numerous and a single file becomes bloated, you may physically split it into `dct-<domain>-<part>.yaml` files while keeping the logical domain. `catalog build` merges the files of the same `domain` in ascending order of filename, and generates one `dct-<domain>.md`.
- Named groups at the same level are combined into one section when their `name` matches exactly. The position of the section and `base_path`, `note`, and `min_size` take the values of the group that appears first, and `deliverables` are appended in ascending order of filename and in the order of definition. The same is applied recursively to child `groups` with the same name. Groups with different names become separate sections, and unnamed groups are joined without a heading in ascending order of filename.
- Match `base_path` of groups with the same name, and `project_id` and `base_path` of the files of the same `domain`. When you want to control the order of the sections, express the order in the naming of `<part>`.
- If a `local_id` is duplicated between split files, the merge results in an error. Metadata such as `id` and `title` takes the values of the first file in ascending order of filename, so keep it consistent even after the split.

### 6.12. Deliverable catalog assessment plan (`dct-plan-<domain>.yaml`)

An assessment plan is the result of an agent assessing, from the upstream deliverables, which deliverable instances are needed; it is a `work` deliverable separate from the catalog. `docs/specdojo/schemas/v1/dct-plan.schema.yaml` is the authoritative source for the structure, and “catalog / deliverable” in the [[specdojo:command-reference-deliverables|CLI Command Reference (Deliverables and Planning)]] is the authoritative source for the syntax of the commands; this section defines only the boundary with the catalog.

- Locate it in `plans/` under the catalog directory, and do not place it at the same level as `dct-*.yaml`. Unlike `generated/`, it is an authoritative source under version control.
- Write only the deliverable instances that are needed, the placeholder values, the candidates that are not adopted, the undetermined matters, the basis of the assessment, and the certainty; do not duplicate the structure of the catalog, such as `groups`, `base_path`, and `done_criteria`.
- In `iteration_pattern`, write pattern A of “Repetition policy for business area templates” as `pattern-a`, and pattern B as `pattern-b`. In `pattern-a`, write the value and basis of each placeholder in `variables`; in `pattern-b`, do not use `variables`, and write a fixed `local_id`.
- Make the input the upstream deliverables of the target domains shown by `domains` of the epic, and include all related data-flow deliverables. For a domain without a data-flow, state the input documents explicitly, and if there is an existing catalog, include it as the baseline.
- Do not determine placeholders, whether something is needed, names, or dependencies for which no basis can be obtained from the upstream deliverables; leave the reason and the next action in `open_questions`. When you drop a `local_id` in the existing catalog, leave the reason in `exclusions`.
- Generate a domain that has an assessment plan with `catalog scaffold --plan --domain <domain>`, and do not combine it with `--var`. A human checks the content of the generated catalog while it remains `draft`, and the mere existence of the assessment plan is no substitute for completing `catalog-planning`.

### 6.13. When to use `brief` and `overview`, and YAML anchors

- `overview` appears in the list on the display page, and is used for an overall view of the domain. Do not mix in premises or constraints other than the purpose.
- `brief` is expanded as “Premises” in the plans of the schedule and the register. Write only premises that do not change from deliverable to deliverable, and separate the done criteria into `done_criteria`.
- When multiple deliverables share premises, define a YAML anchor (`&anchor`) in the same file, and refer to it with an alias (`*anchor`) from each `brief`.

### 6.14. Checks after editing

After you edit a catalog, pass all of the following checks; on a failure, correct the relevant place and run them again. Refer to “catalog / deliverable” in the [[specdojo:command-reference-deliverables|CLI Command Reference (Deliverables and Planning)]] for the syntax of the commands.

| Check                  | What to check                                                                                                                | Condition for passing                                    |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Schema check           | Required keys, types, and enum values against `dct.schema.yaml`                                                              | 0 errors                                                 |
| `catalog validate`     | Existence of the full ID in `rulebook` and of `evidence_refs.path` and `symbol`, and files that only re-export               | 0 errors, and the reasons for warnings have been checked |
| `build --only catalog` | Merge of physical splits, duplicates of `local_id`, and whether `work` has `done_criteria`                                   | `generated/dct-<domain>.md` has been generated           |
| Review                 | Mutual exclusion of `groups` and `deliverables`, and that `type: project` has no `min_size` (the schema cannot detect these) | 0 cases found                                            |

## 7. Prohibited content

| Prohibited content                                                                                                     | Reason                                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Writing the detailed body of a deliverable (such as specifications, procedures, and structure diagrams) in the catalog | Details are gathered in the deliverable itself                                                                |
| Extending `kind` beyond `work` / `control` / `generated`                                                               | The premises of schedule expansion and review generation break down                                           |
| Writing the same `local_id` in duplicate in the catalogs of multiple domains                                           | Traceability and schedule expansion break down                                                                |
| Giving one group both `groups` and `deliverables`                                                                      | The boundary between parent groups and leaf groups becomes ambiguous                                          |
| Writing `min_size` in `type: project`                                                                                  | A project catalog holds the items left after scaffold; it would contradict the choice of what to keep by size |
| Specifying too broad a range or a file that only re-exports in `evidence_refs.path`                                    | The range of the investigation cannot be limited, and the main body of the assessment or validation is missed |
| Using a kata ID that does not exist, or `rulebook: none` in a catalog                                                  | Not decided, not yet in place, not needed, and a broken reference cannot be distinguished mechanically        |
| Writing the structure of the catalog or free-text notes on decisions in `dct-plan-<domain>.yaml`                       | The generator cannot handle them mechanically, and the responsibility boundary breaks down                    |
| Determining placeholder values or deliverables without a basis in the assessment plan                                  | Guesses flow directly into the catalog                                                                        |
| Regenerating a domain that has an assessment plan with the normal scaffold with `--var`                                | The assessment results with a basis and the generation input diverge                                          |
| Restating or overriding the schema definition in these rules or in deliverable files                                   | `dct.schema.yaml` is the SSOT                                                                                 |
