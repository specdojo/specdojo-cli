---
specdojo:
  id: specdojo:document-metadata-standard
  type: standard
  status: draft
  translated_from:
    locale: ja
    source_hash: 4f9fa39dfae14bb75b44caa3b444220f6905eba5ee0b17a935014f3ef800cfdf
    date: "2027-01-02"
---

# Document Metadata Standard

This standard defines the common principles for Markdown Frontmatter and for structured metadata in YAML and JSON, and the writing rules for deliverable documents.

## 1. Scope of application

- Common principles: All Markdown documents that have Frontmatter
- Conventions for standalone YAML data files: YAML deliverables that have a SpecDojo schema (`docs/specdojo/schemas/v1/`), such as `dct-*.yaml` / `pm-*.yaml` / `sch-*.yaml` / `bdd-*.yaml`
- Conventions for JSON data files: JSON documents, execution events, settings, indexes, and generated files that SpecDojo manages
- Detailed conventions for deliverables: `project` / `requirement` / `glossary` / `flow` / `rule` / `data` / `ui` / `api` / `architecture` / `test` / `operations` / `template`
- Deliverable schema: [deliverable-frontmatter.schema.yaml](../../../specdojo/schemas/v1/deliverable-frontmatter.schema.yaml)

`rulebook` / `recipe` / `guide` / `reference` / `standard` / `philosophy` have their own schemas, so they are out of scope of the detailed conventions for deliverables. The following are the authoritative sources for their respective additional conventions.

- rulebook: `Frontmatter conventions` in [rulebook-authoring-standard.md](rulebook-authoring-standard.md)
- recipe: `Frontmatter conventions` in [recipe-authoring-standard.md](recipe-authoring-standard.md)
- guide: `Frontmatter conventions` in [guide-authoring-standard.md](guide-authoring-standard.md)
- reference: `Frontmatter conventions` in [reference-authoring-standard.md](../../../ja/specdojo/standards/reference-authoring-standard.md)
- standard: `Frontmatter conventions` in [standard-authoring-standard.md](../../../ja/specdojo/standards/standard-authoring-standard.md)
- philosophy: `Frontmatter conventions` in [philosophy-authoring-standard.md](../../../ja/specdojo/standards/philosophy-authoring-standard.md)

## 2. Common principles

- In Markdown, place YAML Frontmatter at the beginning of the file.
- Place all fields that SpecDojo owns under the `specdojo:` namespace (a nested object). Leave the top level to the fields of other frameworks (such as VitePress); SpecDojo does not use it directly.
- `id` / `type` / `status` are required for all document types; place them under `specdojo:`.
- `id` follows `idRef` of the common schema and must match `^[a-z0-9][a-z0-9-:]*$`.
- The `id` of a kata document owned by an npm package takes the form `<authority>:<local-id>`, and SpecDojo core uses `specdojo:`. This is a namespace that represents the owner of the ID value, and is separate from the parent key `specdojo:` of the Frontmatter.
- In a wikilink to a document, use the `specdojo.id` of the referenced document as is. Use a project-qualified ID for a project document (e.g. `prj-0001:prj-overview`), a local ID for a product document (e.g. `cdfd-overview`), and a `specdojo:` ID for a kata document of SpecDojo core (e.g. `specdojo:cdfd-overview-rulebook`); do not add a project to the IDs of product documents or kata documents. The [[specdojo:id-and-file-naming-standard|ID and File Naming Standard]] is the authoritative source for the form of IDs.
- For `type`, use a value defined in the schema of each document type.
- Choose the `type` of a deliverable by the following meanings; `specdojo.deliverable_type` of the rulebook that the deliverable follows is the authoritative source. Give an index the same classification as the content it covers.

| Value          | Meaning                                                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `project`      | Plans, team structure, registers, progress, and management views of a project (such as prj, pm, dct, and tml)                        |
| `requirement`  | System functions, needs of business events, non-functional requirements, and acceptance criteria for business operations and systems |
| `glossary`     | A glossary that manages terms and their definitions                                                                                  |
| `flow`         | Business flows, processes, and conceptual data flows                                                                                 |
| `rule`         | Decision conditions and rules of business operations                                                                                 |
| `data`         | Data structures, conceptual models, statuses, storage, and data migration design                                                     |
| `ui`           | Specifications of screens and business documents                                                                                     |
| `api`          | Contracts of external interfaces, such as APIs, commands, files, and messages                                                        |
| `architecture` | System structure, design, and technology selection                                                                                   |
| `test`         | Test strategy, design, cases, and execution plans                                                                                    |
| `operations`   | Operations design, procedures, production cutover, and transition to operations                                                      |

- Do not use `project` as a catch-all for product specifications. `template` is the type of the template itself, not the type of the files generated from it.
- The frontmatter check (`specdojo-docs-lint remark`) compares `specdojo.type` of Markdown deliverables and samples, and `specdojo.frontmatter_template.specdojo.type` of templates, with the declaration of the `rulebook` of each. A value that differs from the declaration (including the former `project` and `sample`) is an immediate error, and the declared replacement is shown. `rulebook: none` is excluded from the comparison.
- The comparison uses the declaration of the main rulebook and does not follow `includes`. A rulebook is resolved by its full ID, and a local document with the same ID takes priority over the bundled document. A rulebook that cannot be resolved, an ambiguous one, and a missing declaration are check errors. An unqualified ID is allowed only when it can be resolved uniquely.
- When `.specdojo/index-config.yaml` has `locales`, for rulebooks with the same logical ID, the one in the same language as the referring document takes priority; if there is none, the first language that exists in the order declared in `locales` is used. A language-neutral referring document also follows this declared order. Duplicates when `locales` is not declared, duplicates within the same language, and conflicts between a language-neutral ID and a language-specific ID are detected as ambiguous.
- `specdojo-docs-lint yaml-schema` (`--modeline` and `--schema`) compares `type` at the top level or in `x-spec-meta` of YAML deliverables and samples, and `type` in `metadata_template` of templates (in its `x-spec-meta`, if it has one), with the declaration of the main rulebook. `specdojo-schema: none` / `validate=false` skips only the validation of the structure, not the comparison of the metadata. A flat YAML catalog template has no metadata template for the generated file, so its `type: template` is not compared.
- The old values `domain` / `command` / `message` in YAML metadata are errors even with `rulebook: none`, and their replacements `data` / `api` / `api`, respectively, are shown. Data types in the body and event types of CloudEvents are excluded.
- A page for displaying YAML (under `generated/`) inherits `type` at the top level or in `x-spec-meta` of the original YAML. The classification is not inferred from the file path, and a missing value is not filled in. Generated pages are also subject to the declaration comparison of the frontmatter check. However, the display page of a YAML file that has no `type`, such as a job definition or an evaluation record, is generated without deliverable Frontmatter. These display pages are exempt from the principle that Markdown requires Frontmatter; the corresponding schema and YAML validation are the authoritative sources for the structure and metadata of the authoritative YAML.
- The `type` of a document that qualifies as a deliverable represents the kind of its content (such as `project` / `flow` / `data`). The `type` of a kata that does not qualify as a deliverable (such as a rulebook / recipe / template) represents its role.
- A sample is a minimal example of a completed deliverable. In Markdown, YAML, and JSON alike, give its metadata and body the same form as the deliverable, and write in `type` the type of the deliverable that it serves as an example of. Show that it is a sample by `-sample` in the `id` and the file name (which also prevents collisions with the real document in the document index), by placing it in `samples/`, and by the `sample` declaration of the corresponding rulebook. The existing `type: sample` is kept as a compatible value in the schema, but do not use it when creating or updating a document. A Markdown or YAML sample that has a rulebook results in an error in the comparison with the declaration, so migrate it to the declared type of the deliverable.
- `status` must be one of `draft` / `ready` / `deprecated`.
- Write the document name in the H1 at the beginning of the body, not in the Frontmatter.
- The `specdojo:` namespace applies only to Markdown Frontmatter. Standalone YAML data files (such as `dct-*.yaml` / `pm-*.yaml` / `sch-*.yaml`) are not Markdown and do not coexist with other tools, so place their fields at the top level without the namespace.
- JSON data files have no Frontmatter; place their metadata in the top-level fields defined by the schema or implementation contract for each use. Do not uniformly apply to them the `specdojo:` namespace of Markdown or the common requirement for `id` / `type` / `status`.

```yaml
---
specdojo:
  id: prj-scope
  type: project
  status: ready
  rulebook: specdojo:prj-scope-rulebook
---
```

### 2.1. Separating the metadata of the template itself from the Frontmatter of generated files

Clearly separate the metadata of a deliverable template itself from the Frontmatter of the deliverable generated from the template.

- A deliverable template under `docs/ja/specdojo/templates/` is a kata, and the metadata of the file itself is also placed under `specdojo:`. Write `id` / `type` / `status` with actual values, following the normal metadata constraints. Examples: `specdojo.id: specdojo:dct-project-management-template`, `specdojo.type: template`, `specdojo.status: draft`.
- The exec / result templates under `docs/ja/specdojo/exec-templates/` are internal templates consumed by the process that generates plans / results. They are not kata documents with `type: template`, so the files themselves have no Frontmatter. Place `_FRONTMATTER_` at the beginning of the body; the generation process injects Frontmatter in the `specdojo:` namespace form. However, do not place `_FRONTMATTER_` in the fragments of common conventions that are inserted into the output of other templates (`xp-common-conventions-template.md`, `xep-common-conventions-template.md`, and `xrp-common-conventions-template.md`), because they do not become standalone documents.
- Express the Frontmatter of the generated deliverable as a template for the generated file, separately from the Frontmatter of the template itself. Use one of the following ways, depending on the type of template.
  - A Markdown deliverable template describes the template of the Frontmatter of the generated file (including the `specdojo:` wrapper) in the `frontmatter_template` field placed under `specdojo:` in its own Frontmatter (`Frontmatter template for generated files (frontmatter_template)` in this standard).
  - A YAML catalog template (`dct-*`) describes the fields of the generated file flat, and the generation process (`specdojo catalog scaffold`) converts `id` / `type` and so on.
  - A template for a standalone YAML data file other than a YAML catalog (such as `pm-members-template.yaml`) describes its own metadata at the top level with actual values, and describes the metadata of the generated file as a template in the top-level `metadata_template` field (`Metadata template for generated files (metadata_template)` in this standard).
- Represent values to be replaced at generation with placeholders in the `_UPPER_SNAKE_` form. However, `type: template` is not a reason to use uppercase letters and underscores in every Frontmatter field and ID.
- Use placeholders only in fields where the individual schema permits them. In fields where they are not permitted, apply the normal value constraints of the common schema and the deliverable schema.
- A deliverable generated by replacing the placeholders must satisfy the normal schema that corresponds to its document type after generation.

For example, [dct.schema.yaml](../../../specdojo/schemas/v1/dct.schema.yaml) permits uppercase letters and underscores in the `DocId` that a template refers to in fields such as `part_of`, and permits values that contain `_NNNN_` or `_TERM_` in `local_id`. In contrast, `StrictDocId` and a kebab-case `local_id` apply to the project document after generation.

```yaml
id: specdojo:dct-project-management-template
type: template
status: draft
part_of:
  - _PROJECT_ID_:dct-index
```

See [template-authoring-standard.md](../../../ja/specdojo/standards/template-authoring-standard.md) for how to name placeholders and how to use them in templates.

### 2.2. Frontmatter template for generated files (`frontmatter_template`)

A Markdown deliverable template describes the Frontmatter of the generated file as a template in the `frontmatter_template` field placed under `specdojo:` in its own Frontmatter.

- Make the content of `frontmatter_template` the Frontmatter of the generated file itself (including the `specdojo:` wrapper), in a form that satisfies the schema corresponding to the document type of the generated file ([deliverable-frontmatter.schema.yaml](../../../specdojo/schemas/v1/deliverable-frontmatter.schema.yaml) for a deliverable).
- Use generation-time placeholders for values to be replaced at generation (`Generation-time placeholders and fill-in placeholders` in this standard).
- The generation process outputs, as the Frontmatter of the generated file, the result of replacing the generation-time placeholders in `frontmatter_template`, and does not output the Frontmatter of the template itself (such as `specdojo.id: *-template`).

```yaml
---
specdojo:
  id: specdojo:pm-plan-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:pm-plan
      type: project
      status: draft
      rulebook: specdojo:pm-plan-rulebook
      based_on:
        - _PROJECT_ID_:prj-overview
        - _PROJECT_ID_:pm-organization
      supersedes: []
---
```

### 2.3. Generation-time placeholders and fill-in placeholders

Divide placeholders into two kinds by when they are replaced.

| Category                    | Replaced by                       | When replaced                                       | Example                  |
| --------------------------- | --------------------------------- | --------------------------------------------------- | ------------------------ |
| Generation-time placeholder | The generation (scaffold) process | Replaced mechanically when the template is expanded | `_PROJECT_ID_`           |
| Fill-in placeholder         | The author / AI agent             | When the body is filled in after generation         | `_TODO_`, `_RISK_TITLE_` |

- Generation-time placeholders appear both in `frontmatter_template` and in cross-references in the body, and the generation process replaces them all together.
- Fill-in placeholders remain in the generated file, and the author fills them in following the recipe. The generation process does not replace them.

### 2.4. Context markers

- Use italics in the body only for the following common markers. This section is the authoritative source for the meanings of the markers; do not define them again in each authoring standard.
  - `_TODO_`: A matter that a human or generative AI needs to check, add to, or correct later
  - `_UNDECIDED_`: A matter that is undecided because the decision has not been made, not because information is lacking
  - `_ASSUMPTION_`: A premise or hypothesis tentatively placed at this point
  - `_CONTEXT_`: An instruction for drafting
- Write `_TODO_` / `_UNDECIDED_` / `_ASSUMPTION_` alone or with a description after a colon. Write `_CONTEXT_` as described in the `_CONTEXT_` items of this subsection.
- Add who decides and when to `_UNDECIDED_` / `_ASSUMPTION_`, in the form “Decided by: `PO`; decided when: before the acceptance test”. Add them in one of the following places.
  - The same paragraph, list item, or table row as the marker. When the table has columns for who decides (such as `Decision maker` and `Owner`) and when (such as `Decision deadline` and `Decision timing`), write them in those columns.
  - One paragraph in the section, when they are common to the markers in the section. Write the target marker in inline code, as in “For every `_ASSUMPTION_` in this section, decided by: `PO`; decided when: before the acceptance test”.
  - The row of another marker that covers the same open question, such as the same requirement ID. A marker in a list follows the row of “Unresolved matters” that lists its ID.
- Handle the markers that remain in the body separately as matters waiting for a decision and omissions.
  - Waiting for a decision: `_UNDECIDED_` / `_ASSUMPTION_` for which who decides and when are written. Grading does not make it a finding, and leaves it in the result as waiting for a decision.
  - Omission: `_TODO_`, and `_UNDECIDED_` / `_ASSUMPTION_` for which who decides or when is not written (including an empty cell and “undecided”). The author fills it in. Grading makes it a serious finding (major).
- Trials, measurements, and operations that have not been carried out yet are neither an omission of the document nor waiting for a decision. Do not add a marker; write in an ordinary sentence when and with what they are checked, as in “The acceptance trial is carried out in the acceptance test”.
- `_CONTEXT_` shows premises, or instructions for investigation and selection, that a human writes in order to have the deliverable drafted. Write `_CONTEXT_:` at the beginning of a paragraph in the place where it applies. Place an instruction that applies to the whole document in the first section, and do not add a section dedicated to context.
- Put one instruction in one paragraph. When explaining the notation or quoting the original instruction, use inline code or a code block to distinguish it from an instruction not yet incorporated.
- In a task whose approach is `draft`, after incorporating an instruction into the body, delete the marker and the original instruction from the paragraph, and record the original instruction and where it was incorporated in the result. Leave an instruction that cannot be incorporated, and record the reason and the next action. In the executor / reporter pipeline, write the original instruction and where it was incorporated in `handoff` of the executor's report; the reporter and the runner copy them into the result.
- In a task whose approach is `fully-guided`, do not incorporate or delete remaining instructions; record the instructions not yet incorporated and the drafting they need in the result as open questions, and hand them off to `draft`.
- In a task whose approach is `finalize` / `bootstrap-finalize`, if an instruction not yet incorporated remains in what is to be finalized, do not approve it; send it back.
- The body structure check plugin (`@specdojo/docs-lint/remark/md-content`) detects `_CONTEXT_:` at the beginning of a paragraph, except in code examples. If `specdojo.status` in the Frontmatter is `ready`, it is an error; otherwise (including when no status is specified) it is information.

```markdown
## 1. Overview

_CONTEXT_: Investigate technologies suitable for a static site, and propose candidates and the reasons for selecting them.
```

### 2.5. Meaning of status

`status` represents how far you may rely on the document. The documentation site shows this value at the beginning of the pages of kata (rulebooks, recipes, samples, and templates), standards, and guides, and links to this subsection.

| Value        | Meaning                                                                                                                               | How far you may rely on it                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `draft`      | A human has not checked and finalized the content. Generation commands write it when creating a new file                              | Read it as a draft. It is not yet finalized, so check the content before using it                                                                        |
| `ready`      | A human has checked and finalized the content. For a generated file, it represents a state in which the file can be used in operation | You may use it as the current content                                                                                                                    |
| `deprecated` | Its operation has ended, and it is kept for the migration period                                                                      | Do not use it in `based_on` or as a reference of a new or active document. Move to the successor or alternative written at the beginning of the document |

- A human decides on promotion to `ready` and on moving to `deprecated`. “Value constraints for deliverables” is the authoritative source for the weight of the meaning for each `kind` of deliverable, and “Revising and retiring documents and managing life cycle changes” for the retirement procedure.

### 2.6. Document language and substitutions

Rulebooks, recipes, and standards contain rules that assume a document in Japanese, such as “Japanese name” and “desu/masu style”. In a document written in a language other than Japanese, substitute them with the tables in this subsection. Only the language and the format change; the strength of a requirement or prohibition, and the content to write, do not change.

The language of a document is determined as follows. The [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] is the authoritative source for the meaning and range of the settings.

| Target                                                                                                                        | How the language is determined                                                                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kata to read (rulebooks, standards, recipes, samples, and templates)                                                          | The `kata_locale` setting. It does not determine the language of the body of a deliverable                                                                                                                           |
| Text written by the CLI, tickets in the register, plans and results of exec, and commit messages written by people and agents | The `output_locale` setting                                                                                                                                                                                          |
| Body of a deliverable                                                                                                         | The writer decides. Look at the instruction in the request or the register, the language of the existing deliverables in the same project, and `output_locale`, in this order, and use the first one that settles it |

- Do not mix languages within one document. Write the deliverables of the same project in the same language, unless a reason such as different readers is written in the request or the register.
- To translate an existing document into another language, follow the [[specdojo:translation-standard|Translation Standard]].

In a document in English, substitute as follows. For other languages as well, replace “Japanese” with that language and read the rules in the same way.

| Rule for a document in Japanese                                                       | Substitution in a document in English                                                                                                                                                          |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Japanese name or Japanese display name (including the display name written in the H1) | An English name                                                                                                                                                                                |
| Singular noun in Japanese (logical names, class names, and data store names)          | A singular English noun (e.g. `Product`). Read the rule that prohibits identifiers consisting only of letters and digits as a prohibition of the form of a physical name, such as `product_id` |
| Short Japanese (node names and role names of lines in diagrams)                       | A short English phrase                                                                                                                                                                         |
| Japanese noun phrase (status names)                                                   | An English noun phrase, or an adjective phrase that expresses the status (e.g. `Awaiting reconciliation`)                                                                                      |
| Japanese name in the past tense (event names)                                         | An English name in the past tense (e.g. `A sale was recorded`)                                                                                                                                 |
| Japanese filename that a rulebook allows as an exception                              | Do not use it. Use the default filename                                                                                                                                                        |
| `、` between items, and `〜` for a range                                              | A comma, and `to`                                                                                                                                                                              |
| Choice between the “desu/masu” style and the “de aru” style                           | No distinction. Write explanations as declarative sentences, and procedures and rules in the imperative or with `must` and `should`                                                            |
| Wording of strength, such as `〜する` (do) and `〜を推奨する` (is recommended)        | Use the translations in “Strength and phrasing” of the Translation Standard                                                                                                                    |
| English name (1 line) directly under the title                                        | Do not place it. Place the purpose and overview directly under the H1                                                                                                                          |
| Commit message in Japanese (summary and body)                                         | Write it in English when `output_locale` is `en`                                                                                                                                               |
| Headings and column names of tables defined in a rulebook                             | The headings and column names in the English version of the rulebook with the same ID                                                                                                          |
| Location of kata, `docs/ja/specdojo/`                                                 | `docs/en/specdojo/`                                                                                                                                                                            |

- Do not change filenames, IDs, setting keys, and commands in a document in any language.
- In grading and review, judge with the rules after the substitution. Do not point out that a document in English is not in Japanese, or that it has no line for the English name.

## 3. Metadata of standalone YAML data files

Standalone YAML data files have no Frontmatter, so represent their metadata with top-level fields at the beginning of the file.

- `id` / `type` / `status` follow the same constraints as in Markdown Frontmatter.
- `title` is required; write the document name in it. It corresponds to the H1 at the beginning of the body in Markdown, and the generation of display pages (`specdojo yaml-pages build`) uses it as the H1 of the generated page.
- `rulebook` is required; specify the ID of the rulebook that the file follows. `none` is allowed only when there is no applicable rulebook (the same constraint as for the required fields of deliverables).
- In a YAML catalog template (`dct-*-template.yaml`), `title` / `rulebook` are fields of the generated file, so describe the values of the generated file flat (refer to “Separating the metadata of the template itself from the Frontmatter of generated files”). In other templates (`*-template.yaml`), write the name of the template itself in `title` as an actual value, and describe the metadata of the generated file in `metadata_template` (`Metadata template for generated files (metadata_template)` in this standard).
- Each schema is the authoritative source for which other fields (such as `based_on` / `supersedes` / `version` / `project_id`) are permitted and for their types.
- YAML in an external standard format such as OpenAPI / AsyncAPI (such as `ifx-*`) follows the practice of each format for where fields are placed: put the title in `info.title`, and `id` / `type` / `status` / `rulebook` in `x-spec-meta`. `type` is compared with the declaration of the main rulebook.

```yaml
id: prj-0001:pm-roles
type: project
status: draft
title: Role List
rulebook: specdojo:pm-roles-rulebook
version: 1
project_id: prj-0001
```

### 3.1. Metadata template for generated files (`metadata_template`)

A template for a standalone YAML data file other than a YAML catalog (`dct-*`), such as `pm-members-template.yaml`, describes the metadata of the generated file as a template in the top-level `metadata_template` field. This mechanism corresponds to `frontmatter_template` of Markdown deliverable templates.

- Describe the metadata of the template itself at the top level with actual values. `id` / `type` / `status` follow the normal metadata constraints (e.g. `id: specdojo:pm-members-template`, `type: template`), and `title` is the name of the template itself. Set `rulebook` to `none`, because there is no rulebook that the template itself follows.
- Make the content of `metadata_template` the top-level metadata of the generated file itself (such as `id` / `type` / `status` / `title` / `rulebook` / `based_on` / `version` / `project_id`), in a form that satisfies the constraints on metadata fields defined by the schema of the generated file.
- Use generation-time placeholders for values to be replaced at generation (`Generation-time placeholders and fill-in placeholders` in this standard).
- The generation process outputs the content of `metadata_template`, with its generation-time placeholders replaced, flattened to the top level, and then outputs the body keys (the top-level keys other than the metadata of the template itself, `id` / `type` / `status` / `title` / `rulebook`, and `metadata_template` and `leading_comment_template`). It does not output the metadata of the template itself.
- For a format that puts the metadata of the generated file in `x-spec-meta` (such as `ifx-*`), place `x-spec-meta` directly under `metadata_template`, and describe the metadata fields in it.
- YAML comments of the template are not output to the generated file. When the generated file needs comments at the beginning, write the text as a string, without the `#` at the beginning of each line, in the optional field `leading_comment_template`. The generation process replaces the generation-time placeholders, adds `#` to each line, and outputs the lines before the content of `metadata_template`. Write a `yaml-language-server` declaration that points to a bundled schema with its public URL (under `https://docs.specdojo.org/schemas/v1/`). If the schema exists in the output repository, the generation process changes the URL to the relative path from the generated file.
- In a template of a type that has no corresponding schema, place `# specdojo-schema: none reason=template` at the beginning of the template itself, and describe the declaration at the beginning of the generated file in `leading_comment_template`.

```yaml
id: specdojo:pm-roles-template
type: template
status: draft
title: Role List Template
rulebook: none
metadata_template:
  id: _PROJECT_ID_:pm-roles
  type: project
  status: draft
  title: Role List
  rulebook: specdojo:pm-roles-rulebook
  version: 1
  project_id: _PROJECT_ID_

# The body keys (the content of the template, such as roles) follow
```

The following is an example of a template that puts the metadata in `x-spec-meta` and outputs a declaration line at the beginning of the generated file.

```yaml
# specdojo-schema: none reason=template
id: specdojo:ifx-api-template
type: template
status: draft
title: External API Specification Template
rulebook: none
leading_comment_template: |-
  specdojo-schema: none reason=external-openapi
metadata_template:
  x-spec-meta:
    id: _PROJECT_ID_:_LOCAL_ID_
    type: api
    status: draft
    rulebook: specdojo:ifx-api-rulebook
    based_on: _BASED_ON_

# The body keys (the content of the template, such as openapi) follow
```

## 4. Metadata of JSON data files

JSON data files have no Frontmatter, so represent their metadata with structured top-level fields.
The order of properties in a JSON object has no meaning, so even when metadata fields are placed at the beginning of the file for display, do not make that order a condition for identification or validation.

The responsibilities and the necessary identification information of JSON differ by use, so do not uniformly require `id` / `type` / `status` as in Markdown and standalone YAML deliverables.

| Category                          | Examples of metadata                                 | Authoritative source                                                            |
| --------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------- |
| JSON deliverables and definitions | `id`, `type`, `status`, and the schema version       | The corresponding deliverable schema and rulebook                               |
| Execution events                  | `v`, `ts`, `type`, `task_id`, and `by`               | The schema of the event format or the validation contract in the implementation |
| Settings and indexes              | Version, target, generation source, and so on        | The schema of each file format                                                  |
| Generated files and derived views | Schema version, generation source, target, and so on | The generation process and the schema of the output format                      |

- When you manage a document ID or status in a JSON deliverable, define in the corresponding schema whether `id` / `type` / `status` are required and their value constraints.
- Some fields have the same name but a meaning different from the document type, such as `type` of an event, so do not judge from the field name alone that a field is common metadata.
- For the name of the schema version field, use the one defined by the schema for each use, such as `v`, `version`, or `schema_version`, to maintain compatibility with existing formats.
- Derive the metadata of automatically generated JSON from its generation source, and do not synchronize it by editing the generated file directly.
- JSON Lines (`.jsonl`) is a format that stores multiple JSON values line by line; follow the schema of each record or the contract of the generation process.

As an example, an exec event follows the contract of the event format and represents the version, the date and time of occurrence, the event type, and the target task with top-level fields as follows.

```json
{
  "v": 1,
  "ts": "2026-07-16T11:06:10Z",
  "type": "claim",
  "task_id": "T-LAUNCH-prj-charter-140",
  "by": "agent",
  "msg": "claim task"
}
```

## 5. Required fields of deliverables

| Field    | Description                                     |
| -------- | ----------------------------------------------- |
| id       | Document ID                                     |
| type     | Document type                                   |
| status   | Document status                                 |
| rulebook | ID of the rulebook that the deliverable follows |

- Specify in `rulebook` either `none` or an ID in the `*-rulebook` form.
- `rulebook: none` is allowed only when there is no applicable rulebook.

## 6. Optional fields of deliverables

| Field           | Description                                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| part_of         | Membership in a list or parent document                                                                                            |
| based_on        | Documents used as the direct basis at creation                                                                                     |
| supersedes      | Documents to be replaced                                                                                                           |
| relations       | Typed ID references that represent satisfaction, verification, and implementation                                                  |
| translated_from | Written only in translations: the language and hash of the authoritative document translated from, and the date of the translation |

Additional fields may be available depending on the type of deliverable. The deliverable schema is the authoritative source for exactly which fields are permitted and for their types.

`translated_from` is also used in translations of kata documents. For translations of YAML files and `exec-templates`, which cannot hold it in their frontmatter, write the same values in the list `docs/<locale>/translated-from.yaml`. See `ID policy for multilingual documents (language scope)` in the [[specdojo:id-and-file-naming-standard|ID and File Naming Standard]] for how to write it, and `index stale-translations` in the [[specdojo:command-reference-deliverables|CLI Command Reference (Deliverables and Planning)]] for checking whether translations are up to date.

### 6.1. Typed references (`relations`)

`based_on` represents the direct basis referred to at creation, and does not mean that a need is satisfied or verified. Use `relations` to trace needs, specifications, tests, and implementations.

| Relation     | Meaning on the referring side                                  | Main references                                       |
| ------------ | -------------------------------------------------------------- | ----------------------------------------------------- |
| `satisfies`  | This deliverable satisfies the need, requirement, or condition | IDs of needs, requirements, and acceptance criteria   |
| `verifies`   | This deliverable verifies the target                           | IDs of needs, specifications, and acceptance criteria |
| `implements` | This deliverable realizes the specification or design          | IDs of specifications and designs                     |

```yaml
---
specdojo:
  id: cbt-contracts
  type: test
  status: ready
  rulebook: specdojo:cbt-contracts-rulebook
  based_on:
    - cbt-policy
  relations:
    verifies:
      - req-order-registration
      - bac-order-registration
---
```

`relations` of each deliverable is the authoritative source for references. Mapping tables from needs to specifications and tests, coverage, and unmet items are derived views obtained from these references; do not create an independent, manually edited SSOT for them. Even when the body of a deliverable has a trace column per item, write stable IDs in it, and do not manage the same relation in duplicate as separate status information.

### 6.2. Continuous quality assessment (`grade`)

Do not include the results of continuous quality assessment in the metadata of a document.

- Do not write a grade or findings in the Frontmatter, the top-level metadata, or the body of a document.
- Place the latest results in the sidecar under `<execution_path>/grade/results/` of the project. When you refer to them as the current quality, confirm that `content_hash` of the sidecar matches the SHA-256 of the whole current file.
- The targets of assessment are Markdown, and YAML that has `id`, `type`, `status`, and `rulebook` at the top level or in `x-spec-meta`. YAML that lacks metadata, and JSON, are not targets.
- `findings[].line` represents a line number (starting from 1), counted in the body excluding the Frontmatter for Markdown, and in the whole file for YAML. When lines have shifted because of edits, match them with `anchor`.

`grade-result.schema.yaml` is the authoritative source for the fields and types of the sidecar, and `grade-done-criteria.schema.yaml` for the details of the assessment of the done criteria. See `grade` in the [[specdojo:command-reference-grade|CLI Command Reference (grade)]] for the names of the saved files and the behavior of re-evaluation, done criteria, translations, and the adjustment of levels.

### 6.3. Revising and retiring documents and managing life cycle changes (`supersedes` and `deprecated`)

Follow the common rules below for managing the changes that accompany the revision (replacement) and retirement of deliverable documents, and for tracing the impact on the documents that refer to them.

- **Replacement with `supersedes`**:
  - Whether a change is a replacement or a revision of the same document depends not on the amount of change but on whether the document ID changes. Treat a change as a replacement only when you create a document with a new ID, such as by redefinition, splitting, or merging; a change that keeps the ID is a revision of the same document, and `supersedes` is not used for it. Follow `Rules for changing and replacing IDs` in the [[specdojo:id-and-file-naming-standard|ID and File Naming Standard]] for the decision on whether to change the ID and for the procedure.
  - In a replacement, specify an array of the old document IDs in `supersedes` in the Frontmatter of the new document (at the top level for standalone YAML). Move the old document to `status: deprecated`, and regard the replacement as completed when the new document has been promoted to `status: ready`.
  - State the main changes from the old document, the reason for the revision, and the migration period in the overview or the change history of the new document.
- **Moving to `deprecated` (deprecation and retirement)**:
  - When you end the operation of a document because a business specification is retired or functionality is scaled back, do not delete the file directly; update it to `status: deprecated` and set a migration period.
  - At the beginning of the document (the introduction or overview), state the reason for the retirement, the alternative (the ID of the successor document or the alternative business operation), and when it will be retired.
  - A document whose `status` is `deprecated` must not be used in `based_on` or as a reference of a new or active document. Update the references to an active higher-level document or the successor document.
- **Impact tracing (analysis of propagation) and consequential updates of related deliverables**:
  - Identify all deliverables that refer to the document to be revised or retired (downstream), and make consequential updates from the following viewpoints.
    - **Lists and catalogs**: In lists such as the business event list (BES Index), the list of business data dictionaries, and catalogs, repoint the links in the corresponding rows to the new document, and synchronize the status (deprecated or replaced).
    - **Process and flow specifications**: In specifications such as the business process specification (BPS), repoint the old specification referred to in processing steps, triggers, and decisions to the new specification, and revise the completion conditions and branches.
    - **Data specifications and schemas**: Check again the consistency with the related entities, fields, and allowed values in the business data dictionary (BDD), the conceptual class diagram (CCD), and the data store specification (CDSD).
    - **Implementation code**: Identify the type definitions, domain logic, and code for publishing and subscribing to events that refer to the specification, and correct them to follow it or maintain compatibility.
    - **Test specifications and acceptance criteria**: Extract the business acceptance criteria (BAC), and the rows and test code of the contract list (`cbt-contracts`) for which they are the authoritative source, and update the assessment conditions and expected values and verify again.
- **Division of responsibilities among the Role codes in charge**:
  - **BA**: Main owner of business impact analysis. Identifies the impact of the revision or retirement of a specification on business boundaries, business processes, rules, and data, and creates the proposed revision and the proposed updates of the specifications that refer to it.
  - **PO**: Decides on and approves retirement and replacement. Makes the final decision on moving to `deprecated` and on promoting the new document to `ready`.
  - **ARC**: Verifies the structural consistency between deliverables and the impact on schemas, interfaces, and technical constraints.
  - **DEV**: Responsible for identifying the implementation code, type definitions, and schemas, and for correcting them to follow the change.
  - **QE**: Responsible for identifying the affected test specifications and acceptance criteria, and for verifying again and checking quality.
  - **PM**: Files the tasks for the consequential updates that accompany the revision or retirement (PJR items), and manages the migration schedule.
- **Carrying unresolved matters and issues over to the PJR**:
  - Do not leave unresolved matters, permanent risks, issues, change requests, and decisions that arise in the course of revision or retirement as undecided labels (`_TODO_`, `_UNDECIDED_`, `_ASSUMPTION_`) in the document. File them as tickets of the project register (PJR) with `register add`, record the Role code in charge, and make it possible to refer to them from the original document by item ID.
  - Set `item_type` of the ticket to `risk` for a risk, `issue` for an issue, `change-request` for a change request, `decision` for a decision, and `question` for an unresolved matter that is waiting for an answer or decision. Follow the [[specdojo:pjr-rulebook|Project Register Rulebook]] for how to write a ticket.
  - `pm-risk-register`, `pm-issue-log`, `pm-change-request-log`, and `pm-decision-log` under `controls/generated/` are views for reading that `register build` creates from the tickets. Do not write in them directly, because what you write is lost at regeneration.

### 6.4. Allowed range of `based_on`

In `based_on`, write only the IDs of created documents that were actually read and used as the direct basis at creation or revision. Do not write the ID of a document that has not been created, the ID of the document itself, the ID of a document with `status: deprecated`, documents that are only references, or common background context.

- **When not using a deliverable catalog**: You may write the ID of any existing created document that is a direct basis as is.
- **When using a deliverable catalog**: `specdojo catalog validate` checks the resolution and dependency range of `based_on` for `kind: work` deliverables in the catalog. It checks `based_on` in the frontmatter of Markdown and in the metadata of standalone YAML (at the root or in `x-spec-meta`) against the same range, and anything outside the range is an error.
  - An ID is searched for in the catalog and `docs/` of the project repository, the documents bundled with the installed SpecDojo package (`specdojo:` IDs), and `docs/` of the repositories declared in `repos` of the configuration and available locally. An ID found in none of them is an error.
  - When writing a deliverable listed in the deliverable catalog of the same project in `based_on`, limit it to deliverables within the range reached by following `depends_on` across the whole catalog (the transitive closure).
  - To use a catalog deliverable of the same project outside the transitive closure as a direct basis, first add its `local_id` to `depends_on` of this item in the catalog. If adding it would make `depends_on` circular, do not write it in `based_on`; refer to it in the body instead.
  - Existing documents not listed in the catalog of the same project (such as documents outside the catalog, tickets of register items, documents of other projects, and kata documents) are excluded from the transitive closure check, and may be written without changing `depends_on`.

## 7. Value constraints for deliverables

- `type` must be one of the deliverable types listed in `Scope of application`.
- Do not use undefined properties under `specdojo:` (`unevaluatedProperties: false`). Fields of other frameworks may be placed at the top level.
- Do not duplicate elements in array fields.
- Follow the deliverable schema for the type, enum values, and pattern of each field.
- The values of `status` are common, `draft` / `ready` / `deprecated`, but the weight of their meaning differs by `kind` in the deliverable catalog.
  - `kind: work` (a deliverable written by a human or an agent): `ready` represents that the content has been checked and finalized. Only a human promotes it to `ready`; do not do so in execution by an agent.
  - `kind: generated` (a deliverable that a command regenerates): `ready` represents that the generated file is in a state in which it can be used in operation. It is normal for the content to change at each regeneration, and the content may be updated while the status remains `ready`.
  - `kind: control` (a management and control document that is out of scope of schedule expansion): It is a document written by a human or an agent, so treat its meaning and promotion in the same way as `kind: work`. However, for the ticket of a register item, the register commands update `status`; follow `Transition criteria for the ticket status` in the [[specdojo:pjr-rulebook|Project Register Rulebook]] for its meaning and transitions.
- Generation commands do not rewrite the `status` of an existing file. They write `draft` at creation, and leave later promotion and demotion to the decision of a human. Even when the generated file aggregates multiple files, the `status` of a particular input file is not reflected in the aggregated file.

## 8. Example of a deliverable

```yaml
---
specdojo:
  id: imp-business
  type: project
  status: draft
  rulebook: specdojo:imp-business-rulebook
  part_of: []
  based_on: []
  supersedes: []
---
```

## 9. Prohibited content

This section shows, out of the rules in each section, the descriptions that are checked as violations. The section in “Section of the rule” is the authoritative source for the conditions and exceptions.

| Prohibited description                                                                                                | Reason                                                                                     | Section of the rule                                                                              |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Placing SpecDojo fields of Markdown at the top level                                                                  | They collide with the fields of other frameworks                                           | `Common principles`                                                                              |
| Writing `type: sample` in a document that you create or update                                                        | It cannot represent the classification of the deliverable that the sample is an example of | `Common principles`                                                                              |
| Setting a document in which a `_CONTEXT_:` paragraph remains to `ready`                                               | An instruction not yet incorporated is read as finalized content                           | `Context markers`                                                                                |
| Writing a grade or findings in the metadata or body of a document                                                     | The target of assessment changes at every assessment                                       | `Continuous quality assessment (grade)`                                                          |
| Using a `deprecated` document in `based_on` or as a reference of an active document                                   | Retired content continues to be used as a basis                                            | `Revising and retiring documents and managing life cycle changes`                                |
| Promoting to `ready` in execution by an agent, or changing the `status` of an existing file with a generation command | The status no longer shows the decision of a human who checked the content                 | `Value constraints for deliverables`                                                             |
| Directly editing automatically generated JSON or views of the register                                                | The changes are lost at regeneration                                                       | `Metadata of JSON data files`, `Revising and retiring documents and managing life cycle changes` |

## 10. Validation

Run the following with `@specdojo/docs-lint` according to what you changed. Follow “Setting up document lint” in the [[specdojo:docs-editing-guide|Documentation Editing Guide]] for installation and the `.remarkrc.yaml` settings.

| Target                                             | Command                                                                   | What is validated                                                                                                                                                           |
| -------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Markdown notation                                  | `npx specdojo-docs-lint markdownlint "docs/**/*.md"`                      | The markdownlint rules                                                                                                                                                      |
| Markdown Frontmatter and the structure of the body | `npx specdojo-docs-lint remark "docs/**/*.{md,mdx}" --quiet --frail`      | The schema corresponding to the document type (`deliverable-frontmatter.schema.yaml` for deliverables), the comparison of `type` with the rulebook, and the context markers |
| Standalone YAML data files (all files)             | `npx specdojo-docs-lint yaml-schema --modeline`                           | The schema indicated by the modeline, and the comparison of `type` with the rulebook                                                                                        |
| Standalone YAML data files (individual files)      | `npx specdojo-docs-lint yaml-schema --schema <schema-path> --data <file>` | The specified schema, and the comparison of `type` with the rulebook                                                                                                        |

- For JSON data files, validate the required fields, types, and enum values with the JSON Schema for each use or the validation contract in the implementation. Even when there is no corresponding schema, validate that the file can be read as JSON syntax.
- The `# yaml-language-server: $schema=<schema-path>` modeline at the beginning of each YAML file is
  the authoritative source for the mapping of YAML data files to schemas. When you add a schema,
  update the modeline of the target YAML or template. For a Frontmatter schema, add the target glob
  to `schemaRules` of `@specdojo/docs-lint/remark/frontmatter-ajv2020` in `.remarkrc.yaml`.
  - `docs/specdojo/schemas/v1/` (language-neutral; for YAML data files and Frontmatter): Update the modeline for YAML data files, and `schemaRules` in `.remarkrc.yaml` for Frontmatter schemas.
  - `docs/ja/specdojo/schemas/v1/` (language-specific; for validating the structure of the Markdown body): Add the mapping between the schema and the target glob to `schemas` of `@specdojo/docs-lint/remark/md-content` in `.remarkrc.yaml`.
- `schemaRules` in `.remarkrc.yaml` evaluates the array from the top and applies only the first schema that matches. When you add a target, place the more specific glob first.
- Do not add a mapping table of YAML data files by hand to `yaml.schemas` of `.vscode/settings.json`. The YAML extension of VS Code reads the modeline, and the CLI validation reads the same declaration. The `yaml.schemas` that `specdojo devcontainer scaffold` writes to `devcontainer.json` as a recommended setting is for the editor, and the CLI validation does not read it.
- For YAML that does not need schema validation, state `# specdojo-schema: none reason=<reason>` in a comment at the beginning. For YAML that needs a modeline but is excluded from validation because of placeholders before completion, such as a template, also write `# specdojo-schema: validate=false reason=template`.
- You can check whether a schema is applied by temporarily creating an invalid key (YAML data files and Frontmatter) or a missing section (Markdown body) in the target file, and seeing whether the editor or the validation command reports an error. If no error appears, the intended schema is not applied.
