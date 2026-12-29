---
specdojo:
  id: specdojo:template-authoring-standard
  type: standard
  status: draft
  translated_from:
    locale: ja
    source_hash: 373d464d95ee691fca8afa7309abf9b63160818d2b35f6bf6c2480a0e6bc3a11
    date: "2026-12-29"
---

# Template Authoring Standard

This standard defines the structure, placeholder conventions, prohibited content, and maintenance rules that the deliverable templates directly under `docs/ja/specdojo/templates/` and under `docs/ja/specdojo/templates/<authority>/` must follow. [document-metadata-standard.md](document-metadata-standard.md) is the authoritative source for the Frontmatter conventions that the result of filling in the placeholders must satisfy, and this standard defines how to write the template side.

## 1. Scope of application

- Target: All deliverable templates `*-template.(md|yaml)` directly under `docs/ja/specdojo/templates/` and under `docs/ja/specdojo/templates/<authority>/`
- Out of scope: The internal templates for generating plans / results under `docs/ja/specdojo/exec-templates/`. They are not kata declared by a rulebook but parts of the execution platform consumed by the generation process, and follow the [plan/result Life Cycle Guide](../guides/plan-result-lifecycle-guide.md)
- Purpose: Unify the structure and placeholder notation of templates, and provide templates that can be reused for deliverables of the same rulebook family
- Authoritative source for the semantic requirements of the deliverable (the purpose of each section, whether it is required or optional, and the writing conventions): The corresponding rulebook directly under `docs/ja/specdojo/rulebooks/` or under `docs/ja/specdojo/rulebooks/<authority>/`
- Authoritative source for the skeleton (the order of headings, the columns of tables, the keys, and the placement of entry fields): The template that the rulebook frontmatter declares by document ID
- Authoritative source for the Frontmatter conventions after completion: [document-metadata-standard.md](document-metadata-standard.md)
- File name and ID rules: `local-id of kata documents` in the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]]

## 2. Output format and naming

- Use `<prefix>-template.md` / `<prefix>-template.yaml` as the file name, matching `target_format` of the corresponding rulebook.
- Do not copy the skeleton of the template into the body of the rulebook.
- Write the metadata of the template itself with actual values. `id` is `specdojo:<prefix>-template` for a bundled template and `<kata_authority>:<prefix>-template` for a template created by a user, and `type` is `template`. Set `status` to `draft` when newly creating the template, and match it to the state of the document from then on.
- In a Markdown template, place its own metadata under the `specdojo:` namespace, and describe the Frontmatter of the generated file, including the `specdojo:` wrapper, in the `frontmatter_template` field under `specdojo:` (`Separating the metadata of the template itself from the Frontmatter of generated files` in [document-metadata-standard.md](document-metadata-standard.md)).
- In `frontmatter_template`, write only actual values or placeholders that are replaced at generation (the five reserved ones in `Placeholder conventions` and the names dedicated to other commands). Do not write an optional field that cannot be determined at generation (because the value remains without being replaced, and the document does not pass the Frontmatter check right after generation).
  - Exception: For a field that the rulebook requires and that cannot be determined at generation (e.g. `applyTo` in `cdr-template`), place a fill-in placeholder.
- In a YAML template, place its own metadata (`id` / `type` / `status` / `title` / `rulebook`) at the top level, and describe the metadata of the generated file in the top-level `metadata_template` field (`Metadata template for generated files (metadata_template)` in [document-metadata-standard.md](document-metadata-standard.md)).
- As an exception, the following templates do not use `metadata_template`.
  - A YAML catalog template (`dct-*`): Describe the values of the generated file, such as `title` / `rulebook`, flat at the top level.
  - A template for a configuration file whose generated file has no metadata (`agent-members-template.yaml`): Describe the content of the generated file under `content`.
- At the beginning of a YAML template, place the modeline of the corresponding schema and `# specdojo-schema: validate=false reason=template` (`Validation` in [document-metadata-standard.md](document-metadata-standard.md)).

## 3. Placeholder conventions

- Write a placeholder in uppercase snake case enclosed in underscores (e.g. `_TASK_ID_`, `_DELIVERABLE_NAME_`).
- Do not use the same name as a common label (`_TODO_` / `_UNDECIDED_` / `_ASSUMPTION_` / `_CONTEXT_`) for a placeholder of a value to fill in (because it is misread as a mark for something not filled in or as an instruction for drafting. e.g. use `_CONTEXT_NAME_` for the name of a context).
- Use the common label `_TODO_` for a place that is not filled in or that represents follow-up work. In an entry field where a pending decision or a tentative placement may remain after generation, you may place `_UNDECIDED_` or `_ASSUMPTION_`, whichever applies. Follow `Context markers` in the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the meanings of the labels.
- Name a placeholder so that, read together with the headings, column names, and supplementary comments, it identifies exactly one thing to fill in (good example: `_RISK_TITLE_`; bad example: `_VALUE_` without a description). Keep its meaning consistent within one template.
- Do not turn fixed values (descriptions that do not change) into placeholders; write them as they are.

The following values, which `deliverable scaffold` can determine from the catalog, are reserved generation-time placeholders. Use them when sharing a template within the same rulebook family.

| Placeholder              | Replaced with                                                         |
| ------------------------ | --------------------------------------------------------------------- |
| `_PROJECT_ID_`           | The target project ID                                                 |
| `_LOCAL_ID_`             | `deliverables[].local_id`                                             |
| `_DELIVERABLE_NAME_`     | `deliverables[].name`                                                 |
| `_DELIVERABLE_OVERVIEW_` | `deliverables[].overview`                                             |
| `_BASED_ON_`             | An array of the dependencies in `depends_on` resolved to document IDs |

The following commands also replace the names in the table, only in their dedicated templates.

| Command             | Dedicated template                     | Names replaced                                                                                 |
| ------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `catalog build`     | `dct-index-template.md`                | `_PROJECT_ID_`, `_STATUS_`                                                                     |
| `register add`      | `pjr-<item_type>-template.md`          | `_PROJECT_ID_`, `_PJR_DOCUMENT_ID_`, `_PJR-XXXX_`, `_<ITEM_TYPE>_TITLE_` (e.g. `_TODO_TITLE_`) |
| `playbook scaffold` | `pm-orchestrator-playbook-template.md` | `_PROJECT_ID_`, `_PROJECT_NAME_`                                                               |

- Do not use `_STATUS_` or `_PJR_DOCUMENT_ID_` as the name of a fill-in placeholder in other templates.
- `_PJR-XXXX_` is an exception to uppercase snake case. It is allowed only for the existing name that `register add` replaces; do not newly add a name that contains a hyphen.
- Outside the dedicated templates, the names in the table are not replaced. When `_PROJECT_NAME_` or `_RISK_TITLE_` is written in another template, it remains as a fill-in placeholder.

| Notation                       | Use                                                                                                              | Example                     |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `_UPPER_SNAKE_`                | A variable item that must be filled in (fill-in placeholder)                                                     | `_RISK_TITLE_`              |
| `_TODO_`                       | A place to be filled in or decided later (fill-in placeholder)                                                   | Owner / due date, and so on |
| `_UNDECIDED_` / `_ASSUMPTION_` | Common labels that show a pending decision or a tentative placement                                              | `_UNDECIDED_: _TODO_`       |
| `_PROJECT_ID_` and so on       | Reserved generation-time placeholders that `deliverable scaffold` replaces                                       | `_PROJECT_ID_:_LOCAL_ID_`   |
| `frontmatter_template`         | The Frontmatter template for the generated file (in the Frontmatter of the Markdown deliverable template itself) | —                           |
| `metadata_template`            | The metadata template for the generated file (at the top level of a YAML template, except for the exceptions)    | —                           |

### 3.1. When to use other placeholder notations

In the repository, besides the fill-in placeholders of this standard, there are two other notations for variable items that look similar. They are replaced at different times, so do not mix them.

| Notation        | When replaced                                                                         | Main places used                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `_UPPER_SNAKE_` | Replaced only once, at creation or generation, and does not remain in the deliverable | The entry fields of `*-template.md` / `*-template.yaml`                                                                        |
| `{lower_snake}` | Expanded at each execution, and remains in the file in this notation                  | `command_template` in `.specdojo/exec-defaults.yaml` (refer to the [exec Configuration Guide](../guides/exec-config-guide.md)) |
| `<placeholder>` | Not replaced. A generic name that represents an arbitrary value in explanatory text   | The body and comments of documents (e.g. `providers.<provider>`. Always write it as inline code)                               |

A generated file in which `_UPPER_SNAKE_` remains is not filled in, whereas a configuration file in which `{lower_snake}` remains is in its finished state. So that readers can tell this difference, do not write a variable expanded at execution as `_UPPER_SNAKE_`, and do not write an entry field of a template as `{lower_snake}`.

## 4. Principles of structure

- Start Markdown headings from `##`, number sections consecutively from 1, and add `.` at the end.
- Make the section structure satisfy the content requirements defined by the rulebook of the corresponding deliverable, at a level of detail that can be shared among deliverables of the same rulebook family.
- In YAML, show the root keys, required keys, and type constraints in a form consistent with the schema of the target deliverable.
- Make the filled-in result satisfy the metadata standard for the target `type` ([document-metadata-standard.md](document-metadata-standard.md)).

## 5. Writing guidance

- A template shows “what to write where”; delegate how to create the content (questions and viewpoints) to the recipe.
- Place in each section a heading, key, and placeholder that make clear what to fill in.
- When an example entry is needed, add it in a form that can be distinguished from placeholders (a comment or a supplementary line).
- When you use a table in a Markdown template, show the definitions of its columns (e.g. item, required, description).
- When the target document exists, write a link to it in the `[[id|title]]` form, using `specdojo.id` in the frontmatter of the referenced document as is. Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for which of the project, product, and kata IDs to use. When the document does not exist yet, put it in backticks as a placeholder, such as `` `id` `` or `` `filename` ``.

## 6. Prohibited content

- Do not embed data specific to a real project, personal information, or confidential information in a template (because it is copied into every deliverable created from the template).
- Do not leave a placeholder for which what to fill in cannot be determined even when read together with the headings, column names, and supplementary comments (because what is filled in changes with the writer).
- Do not add your own notation that is not in the notation list in `Placeholder conventions` while it is undefined in the common rules (because the generation process does not replace it, and readers cannot tell whether it is not filled in).
- Do not write implementation details (full SQL, concrete class names, and detailed API design) in the body of a template (because the template can no longer be shared among deliverables of the same rulebook family).

## 7. Maintenance rules

- When the content requirements of the corresponding rulebook or the schema of the deliverable change, update the structure and keys of the template to follow them.
- When you change a placeholder name, check the consistency with the corresponding recipe / generation process.
- After creating or changing a template, follow `Validation` in the [[specdojo:document-metadata-standard|Document Metadata Standard]] and run the checks for the format (Markdown or YAML). For a YAML template, `validate=false` skips the validation of the structure, so check by eye that the keys are consistent with the schema.
- Align tables with the `SpecDojo: Format Markdown Table` command as necessary.
