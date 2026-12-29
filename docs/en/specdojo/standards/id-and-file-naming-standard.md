---
specdojo:
  id: specdojo:id-and-file-naming-standard
  type: standard
  status: draft
  translated_from:
    locale: ja
    source_hash: ef0726a90a6fbaa61707069c74efe71652f2da9ed02de6989bf0a5dd07a6db63
    date: "2026-12-29"
---

# Document ID and File Naming Standard

This standard defines the naming rules, and how they relate to one another, for the IDs of SpecDojo documents, file names, references by ID, and the range of uniqueness.

## 1. Purpose

The purpose is to satisfy the following at the same time.

- People can infer the meaning by looking at the name
- Machines (lint / CI / generative AI) can handle it stably
- It withstands structural changes and splitting of documents
- ID collisions can be avoided even when multiple projects exist
- It can be managed per `docs/` root, both in a setup that puts everything in one repository and in a setup that separates repositories

### 1.1. Scope of application

| Category     | Documents                                                                                                                 | Rules to apply                                                                                                 |
| ------------ | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| In scope     | Product documents, project documents, and kata documents (Markdown, and YAML data files that have `id` in their metadata) | All of this document                                                                                           |
| Out of scope | Execution records for which a command decides the file name, such as plans and results                                    | The ID and file name follow the command that generates them                                                    |
| Out of scope | Documents for which the mechanism that reads them decides the file name, such as coding conventions                       | The file name follows the corresponding rulebook (e.g. [[specdojo:cdr-rulebook\|Coding Conventions Rulebook]]) |
| Out of scope | Files without an `id` (such as source code, settings, and internal templates of the generation process)                   | The rules of this document do not apply                                                                        |

## 2. Basic policy

### 2.1. Range in which an ID is unique

As a rule, make a document ID **unique within one `docs/` root**. A `docs/` root is the range that `specdojo index build` scans when it creates the doc index.

In a separate-repository setup, project documents and kata are placed together in the `docs/` root of the project repository (`<app>-specdojo`), which is separate from the product repositories, and multiple projects can be placed there. Product documents are placed in the `docs/` root of each product repository and are made unique within that root. The project repository and products are not one to one; each project declares in `repos` the product repositories that it changes. The [[specdojo:docs-structure-guide|Documentation Structure Guide]] is the authoritative source for the setup.

Example:

```text
app1-specdojo/docs/   # Project documents and kata
app1/docs/            # Product documents of app1
app1-lp/docs/         # Product documents of app1-lp
```

When working across multiple `docs/` roots, identify a document as necessary by the combination of a name that represents the root and the document ID.

- Project documents and kata documents have a namespace (`<project-id>:` or `<authority>:`) in the ID itself, so they can be identified by the same ID from other repositories as well.
- Identify a product document by `<repo>:<document-id>`, to which the name of the repository declared in `repos` is added. If an unqualified ID exists in two or more repositories, it is treated as ambiguous. “Keys of `repos`” in the [[specdojo:specdojo-config-reference|specdojo.config.json Reference]] is the authoritative source for the resolution rules.

However, do not include the name of the repository in IDs within normal documents.

### 2.2. Separation of the roles of the ID and the file name

- **Document ID**: The semantic and logical identifier of the document. The ID is authoritative for references, tracing, consistency validation, and machine identification.
- **File name**: A name for display and management that is easy for people to handle. Do not make machine identification depend on the file name.

### 2.3. Immutability of the ID and mutability of the file name

- As a rule, do not change a document ID. When a change is necessary, follow `Rules for changing and replacing IDs`.
- The file name may be changed to improve display or to change the structure. Even when you change the file name, do not change the `id`.

### 2.4. ID policy for multilingual documents (language scope)

When the same document is provided in multiple languages, a translation is a different language version of the same logical document, so make the document ID the same across languages (language-neutral). Do not include the language in the ID.

- Language variants of the same logical ID: `docs/ja/<path>.md` and its translation `docs/en/<path>.md` have the same `id`. Do not assign a new ID for a translation.
- Granularity of uniqueness: An ID is unique “within the same `docs/` root and within the same language subtree”. The same ID across languages is treated as variants of the same logical document and is not regarded as a collision. A duplicate within the same language subtree is an error.
- Language subtree: A locale directory directly under `docs/` (e.g. `docs/ja/`, `docs/en/`) is a language scope. Declare the set of locales in `locales` of `.specdojo/index-config.yaml`.
- Language-neutral documents: Anything that does not belong to a locale directory (e.g. the schemas under `docs/specdojo/`) is language-neutral and is unique in the whole `docs/` root. The same ID must not be used for a language-neutral ID and a language-specific ID.
- References and ID resolution: Refer with `[[id]]`, without writing the language. ID resolution gives priority to the variant in the same language as the referring file, and, if there is none, falls back to the first language in the declared order of `locales` that has the document. This makes it unnecessary to rewrite references in the body when translating.
- Version translated from: Japanese is the authoritative source; write in `specdojo.translated_from` of the translation the `locale` of the authoritative document, `source_hash`, which is the SHA-256 of the whole authoritative file at the time of translation, and `date`, the date of the translation (`YYYY-MM-DD`). Do not write it in the authoritative document. Whether a translation is up to date cannot be determined from the old format, which has only `commit`. For where to write the version of the source of translations of YAML and `exec-templates`, which cannot carry frontmatter, follow the [[specdojo:document-metadata-standard|Document Metadata Standard]].
- When `locales` is not declared: The language scope is disabled, and IDs are treated as unique in the whole `docs/` root (the former behavior).

## 3. Quick summary (key points)

| Type of document | Form of the ID            | Examples of IDs                                            |
| ---------------- | ------------------------- | ---------------------------------------------------------- |
| Product document | `<local-id>`              | `bdd-sales-management`, `sysd-index`                       |
| Project document | `<project-id>:<local-id>` | `prj-0001:prj-overview`                                    |
| Kata document    | `<authority>:<local-id>`  | `specdojo:track-design-guide`, `customer:payment-rulebook` |

`Naming rules for document IDs` is the authoritative source for the details of the forms, `ID reference rules` for how to write references, and `File naming rules` for file names.

## 4. Naming rules for document IDs

### 4.1. Types of IDs

There are three types of IDs, those in the table in `Quick summary (key points)`. For project documents and kata documents, join the namespace (`project-id` or the authority) and the `local-id` with a colon.

In YAML, you may enclose an ID that contains a colon in quotation marks or leave it unquoted. Because no space follows the colon, both are read as the same string. Documents that the CLI generates leave it unquoted.

```yaml
id: "prj-0001:prj-overview"
```

### 4.2. IDs of product documents

For a product document, use the `local-id`, unique within the `docs/` root, as the ID as is, and do not add a namespace such as `product:`.

The reason is that `docs/ja/product/`, where product documents are placed, corresponds to one product. In a separate-repository setup it is placed in each product repository, and in a single-repository setup the repository handles one product.

### 4.3. IDs of project documents

A project document has the `project-id` as its namespace. This is because multiple projects exist in the `docs/` root of the same project repository, and the same `local-id` is used repeatedly (e.g. `prj-0001:prj-overview` and `prj-0002:prj-overview`).

A `project-id` is `prj-` followed by a number of 4 or more digits (`prj-0001` conforms, and `prj-1` does not).

```text
^prj-[0-9]{4,}$
```

### 4.4. IDs of kata documents

A kata document owned by a package has as its namespace the authority defined for each package. This is so that the owner can be identified even when it is expanded into the same `docs/` root as the deliverables of the project that uses it.

- The authority of SpecDojo core is `specdojo`.
- An authority consists of lowercase letters, digits, and hyphens. Do not use an authority that begins with `prj-`, to avoid confusion with a `project-id`.
- The authority is the logical owner, and is not included in the file name.
- Also when you copy a document of SpecDojo core locally and explicitly override it, keep the same full ID as the same logical document.
- Do not include the version of the package in the ID; manage it with the npm package version and the lockfile.

Make the location correspond to the authority. Use the same locations in user repositories and variant packages as well.

| authority  | Location                                                      | Example                                                                                 |
| ---------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `specdojo` | `docs/ja/specdojo/<type>s/<local-id>.<extension>`             | `specdojo:track-design-guide` → `docs/ja/specdojo/guides/track-design-guide.md`         |
| Others     | `docs/ja/specdojo/<type>s/<authority>/<local-id>.<extension>` | `customer:payment-rulebook` → `docs/ja/specdojo/rulebooks/customer/payment-rulebook.md` |

Only for philosophy documents (`philosophy`), name the directory `philosophy/`, without adding `s`.

### 4.5. Basic structure of the local-id

The basic form of the `local-id` of a deliverable document is as follows. Kata documents follow `local-id of kata documents`.

```text
<prefix>-<term>
<prefix>-<kind>-<term>
```

- `<prefix>`: A fixed word that represents the document type
- `<kind>`: A fixed category that extends the prefix
- `<term>`: A noun phrase that represents the content

Example:

```text
bdd-sales-management
br-discount
ifx-api-inventory
ifx-msg-stock-changed
prj-overview
dct-project-definition
```

The characters that can be used in a `local-id`, including that of kata documents, are lowercase letters, digits, and hyphens.

```text
^[a-z0-9][a-z0-9-]*$
```

### 4.6. Naming principles for kind

- Fix the vocabulary of `<kind>`, and do not mix synonyms
  - Examples: `api`, `msg`, `file`
  - Do not use `message`, `messages`, `files`, and so on

- Do not use a multi-level prefix with more levels than `<prefix>-<kind>-<term>`

OK:

```text
ifx-api-inventory
```

NG:

```text
ifx-external-api-inventory
```

### 4.7. Naming principles for term

- Express it as a noun phrase
- Do not begin with a verb alone
- Give priority to making it clear “what the document is about”
- Do not include information that is likely to change, such as the directory where it is placed, the display order, the status, the owner, or a work action

OK:

```text
product-register
order-summary
inventory-adjustment
```

NG:

```text
register-product
edit-order
create-invoice
```

### 4.8. Handling of index / common (IDs)

#### 4.8.1. `-index` (entry point and hub of a family)

As the entry point of a family, `<prefix>-index` satisfies the following.

- It contains the key points of the family
- It contains navigation links to the individual documents in the family
- It is used even when no individual document exists, so that the entry point ID is fixed
- It withstands future splitting of documents

`-index` is not a mere collection of links, but a hub that has **the key points (SSOT) and related links**.

#### 4.8.2. `-common` (cross-cutting and shared definitions)

Use `<prefix>-common` for common definitions that are referred to from outside the family as well.

- It has no parent-child relationship within a family
- Place in it definitions that are referred to from multiple families

### 4.9. Information not to include in IDs

Do not include the following information in an ID.

| Information not to include | Reason                                                                                                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Directory number           | It changes when the structure changes                                                                                                                               |
| Display order              | It changes when items are rearranged                                                                                                                                |
| Status                     | Values such as `draft` and `ready` change                                                                                                                           |
| Owner                      | It changes when the owner changes                                                                                                                                   |
| Work action                | Actions such as `create`, `modify`, and `review` are the responsibility of the Schedule side                                                                        |
| Date                       | It impairs the permanence of the ID. However, cases in which the point in time itself is the identifier, such as meeting minutes and progress reports, are excluded |
| Membership in a directory  | The directory where the document is placed represents it. The logical owner of a package is represented by the authority                                            |

### 4.10. local-id of kata documents

For kata documents under `docs/ja/specdojo/`, place the suffix of the document type after the subject word, which is the reverse of `<prefix>-<term>` for deliverable documents.

```text
<subject>-<type-suffix>
```

- `<subject>`: A noun phrase that represents the subject of the document
- `<type-suffix>`: `guide`, `standard`, `reference`, `philosophy`, `rulebook`, `recipe`, `sample`, `template`

Determine that a document is a sample by the `-sample` at the end of the local-id in the `id`. `type` is the type of the deliverable that it serves as an example of (authoritative source: [[specdojo:document-metadata-standard|Document Metadata Standard]]). This rule also applies to samples under a user's authority.

The following documents are exceptions to the form with a suffix.

- The local-id of a split document is `<local-id of the parent>-<section>` (e.g. `command-reference-grade`). Each authoring standard is the authoritative source (e.g. the [[specdojo:reference-authoring-standard|Reference Authoring Standard]]).
- The YAML in `docs/ja/specdojo/defaults/` (e.g. `pm-review-viewpoints`) has no kata document type, so it takes no suffix.

- Represent the owner of the package with the authority, and do not add a membership prefix such as `specdojo-` to the local-id.
- However, for a document whose subject is SpecDojo itself, use `specdojo` as the subject word.

OK:

```text
specdojo:waza-guide
specdojo:exec-operation-guide
specdojo:guide-authoring-standard
specdojo:specdojo-overview-guide
```

NG:

```text
specdojo-waza-guide
specdojo-exec-operation-guide
```

### 4.11. IDs when creating a series of documents on one theme

When you create documents such as an overview, business specifications, and acceptance criteria one after another for one business operation or theme, decide the namespace and the word for the subject (`<term>`) of each document as follows.

Choose the namespace by where the document is placed, not by the type of document or the theme. The namespace may differ between documents on the same theme.

| Where it is placed                | Namespace      | Example (the theme is an accounting bridge)            |
| --------------------------------- | -------------- | ------------------------------------------------------ |
| Under `docs/ja/product/`          | None           | `br-journal-mapping`, `bac-accounting-bridge`          |
| `docs/ja/projects/<project-id>/`  | `<project-id>` | `prj-0001:prj-scope`, `prj-0001:dmd-opening-balance`   |
| Under `docs/ja/specdojo/samples/` | authority      | `specdojo:kinuya-accounting-br-journal-mapping-sample` |

Choose the word for the subject as follows.

- When there are multiple documents of the same kata, use words that represent the difference in the decision, flow, occurrence, or data that each covers (e.g. `br-journal-mapping` and `br-receivable-check`). Do not distinguish them only by the name of the theme or by a sequential number (e.g. `br-accounting-1`).
- When the corresponding rulebook specifies how to choose the word for the subject, follow it.

Make the `local-id` of a sample in a series `<theme>-<local-id of the deliverable>-sample`, and use the same word for the theme throughout the set. When there is only one document of the kata in the theme, the word for the subject may be omitted (e.g. `kinuya-accounting-bac-sample`).

## 5. ID reference rules

### 5.1. Canonical IDs and local references

A canonical ID is an ID exactly in the form given in `Quick summary (key points)`, with nothing omitted.

| Where to write                                        | How to write                                                                                                                                          |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| The `id` of the document itself                       | Write the canonical ID                                                                                                                                |
| A wikilink in the body (`[[id]]`)                     | Write the canonical ID of the referenced document. Do not omit `<project-id>:` even within the same project                                           |
| Reference fields in the metadata (such as `based_on`) | Write the canonical ID of the referenced document. Only for a document in the same project, a local reference that omits `<project-id>:` is permitted |

Refer to a kata document everywhere by the canonical ID with the authority, so that its owner is not ambiguous.

```yaml
---
specdojo:
  id: "prj-0001:prj-charter"
  based_on:
    - "prj-overview" # Same project: resolved as prj-0001:prj-overview
    - "prj-0002:prj-overview" # Another project: cannot be omitted
    - "sysd-index" # Product document: has no namespace
---
```

### 5.2. Reference resolution rules

A value of `based_on` is resolved as follows.

- For a value that contains a colon, only the document with that ID is searched for.
- A value that does not contain a colon is searched for in the following order, and is resolved to the first match.
  1. The deliverable with the same `local_id` in the deliverable catalog of the project of the referring document
  2. A document of the project of the referring document (`<project-id>:<reference value>`)
  3. The document whose ID is the same as the reference value (a product document)
- `specdojo catalog validate` reports a value that matches none of these as an error.

| Reference value               | Referring document | Resolution result                                                                                |
| ----------------------------- | ------------------ | ------------------------------------------------------------------------------------------------ |
| `prj-overview`                | Under `prj-0001`   | `prj-0001:prj-overview`                                                                          |
| `prj-0002:prj-overview`       | Any                | `prj-0002:prj-overview`                                                                          |
| `specdojo:track-design-guide` | Any                | `specdojo:track-design-guide`                                                                    |
| `sysd-index`                  | Under `prj-0001`   | `sysd-index` of the product documents, if `prj-0001` has none with the same name                 |
| `cdfd-sales`                  | Under `prj-0001`   | `prj-0001:cdfd-sales`, if `prj-0001` has `cdfd-sales` as a current state definition (no warning) |

When the project has a document with the same name, there is no way to write a reference from `based_on` to the product document. To indicate the product document, write a wikilink in the body (e.g. `[[cdfd-sales]]`).

Follow `ID policy for multilingual documents (language scope)` for resolving multilingual documents.

### 5.3. References in generated files and validation results

In generated files and validation results, output the canonical IDs to which abbreviated references were resolved. For example, a reference that a person wrote as `prj-overview` is output as `prj-0001:prj-overview`.

## 6. File naming rules

### 6.1. Basic policy

- For the file name of a deliverable document, matching the `local-id` is the default and is recommended. The expected exceptions are `Exceptional use of Japanese file names` and `Sequential number prefix (optional)`.
- The file name of a kata document must match the `local-id`.
- Do not include the namespace in the file name.
- Make one file correspond to one document ID.

In paths and machine identifiers, write `specifications` as `specs`. This is a limited abbreviation accepted as a standard term; do not abbreviate `requirements`, `criteria`, `architecture`, `interface`, or `operations`. Use `Specifications` in document titles and English names.

```text
business-specs
external-interface-specs
test-specs
```

Do not mix the full form and other abbreviations, such as `business-specifications`, `external-if-specs`, and `test-specifications`.

### 6.2. Basic structure of the file name (recommended)

```text
<local-id>.md
<local-id>.yaml
```

Example:

| Type                | Document ID                             | Default file name                   |
| ------------------- | --------------------------------------- | ----------------------------------- |
| Product document    | `sysd-index`                            | `sysd-index.md`                     |
| Project document    | `prj-0001:prj-overview`                 | `prj-overview.md`                   |
| Deliverable catalog | `prj-0001:dct-index`                    | `generated/dct-index.md`            |
| Project document    | `prj-0001:sch-track-project-definition` | `sch-track-project-definition.yaml` |

### 6.3. Relationship between the namespace and directories

Express the namespace of a project document with the directory, not the file name. The location of kata documents follows `IDs of kata documents`.

Example:

```text
docs/ja/projects/prj-0001/prj-overview.md
```

frontmatter:

```yaml
---
specdojo:
  id: "prj-0001:prj-overview"
  type: project
  status: draft
---
```

NG:

```text
prj-0001:prj-overview.md
```

### 6.4. Exceptional use of Japanese file names

A Japanese file name is permitted as an exception when there is a reason such as the following.

- Distribution to outside parties
- Review by business departments
- Sharing with non-engineers
- Deliverables for which readability has the highest priority

Also when using a Japanese file name, always keep the `id` in the frontmatter. For example, the `id` of `プロジェクト概要.md` (project overview) remains `prj-0001:prj-overview`.

### 6.5. Suffix notation rules (file name)

When Japanese file names are used, the following is recommended.

| Target              | Recommendation                                   |
| ------------------- | ------------------------------------------------ |
| `-index`            | Add no suffix, and use a natural Japanese title  |
| `-common`           | `-共通` (common) may be added for identification |
| Individual document | Use `<family name>-<subject name>.md`            |

Example:

| Document ID             | Default file name          | Example of a Japanese file name                                                        |
| ----------------------- | -------------------------- | -------------------------------------------------------------------------------------- |
| `mip-index`             | `mip-index.md`             | `移行計画.md` (migration plan)                                                         |
| `mtp-index`             | `mtp-index.md`             | `移行テスト計画.md` (migration test plan)                                              |
| `mtp-cutover-rehearsal` | `mtp-cutover-rehearsal.md` | `移行テスト計画-カットオーバーリハーサル.md` (migration test plan - cutover rehearsal) |
| `bdd-common`            | `bdd-common.md`            | `業務データ辞書-共通.md` (business data dictionary - common)                           |

### 6.6. Sequential number prefix (optional)

If the order is important, a sequential number such as `010-` may be added to a file name or directory name.

However, do not include the sequential number in the ID.

OK:

```text
010-project-definition/prj-overview.md
```

NG:

```yaml
id: "prj-0001:010-prj-overview"
```

## 7. Rules for the correspondence between IDs and file names

All documents in scope keep an `id` as metadata. Where it is placed depends on the format, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] is the authoritative source for it.

| Format                                              | Where the `id` is placed         |
| --------------------------------------------------- | -------------------------------- |
| Markdown                                            | `specdojo.id` in the frontmatter |
| Standalone YAML data file                           | `id` at the top level            |
| YAML in OpenAPI / AsyncAPI format (such as `ifx-*`) | `id` in `x-spec-meta`            |

## 8. Rules for the reference structure

| Type   | Structural reference                         |
| ------ | -------------------------------------------- |
| index  | index ⇄ lower level (term)                   |
| common | others → common (no structural parent-child) |

Maintenance rules:

- An individual document refers to `-index` as necessary to avoid duplicating common policies and overall criteria
- Use `based_on` for the basis at creation, and `relations.satisfies` / `relations.verifies` / `relations.implements` for the semantic relationships among needs, specifications, tests, and implementations
- Make a trace table a derived view obtained from ID references, and do not make it an independent, manually edited SSOT

## 9. Rules for changing and replacing IDs

- As a rule, IDs cannot be changed. When a change is necessary, create a new ID, and write its relationship with the old ID in `supersedes`
- Even after an ID is changed, keep the relationship with the old ID traceable until the migration of existing references is completed
- If you only want to change what the document is called or where it is placed, follow `Path A: Changing only the file name (improving display or changing the structure)`; if you want to recreate the document, follow `Path B: Switching to a new ID (redefining, splitting, or merging documents)`

Example:

```yaml
supersedes:
  - "ifx-api-inventory"
```

### 9.1. Path A: Changing only the file name (improving display or changing the structure)

Use this path when you only want to change a term or where the document is placed, and its identity as a document does not change. Because the `id` (`local_id` in the deliverable catalog) is not changed, the task IDs of the Schedule are not affected either, and this path has the smallest range of impact.

1. Do not change the `id` (`local_id` for an entry in the deliverable catalog).
2. Rename the file with `git mv` to keep the history.
3. For the entry in the deliverable catalog (`dct-*.yaml`), update only `path` to the new file name, and do not change `local_id`.
4. The Schedule (`sch-strategy-<track>.yaml` / `sch-track-<track>.yaml`) does not need to be changed (because `local_id` is unchanged, the task IDs do not change either).
5. In wikilinks, update only the display name part of `[[id|new display name]]` (the id itself does not change, so link resolution is maintained).
6. Do this only in the repository of SpecDojo itself: update the keys of the sidebar settings (`PRODUCT_FILE_MENU` / `PROJECTS_FILE_MENU` in `packages/docs-site/.vitepress/sidebar-config.ts`) to the new file name (without the extension), and align the display name as well.
7. Perform `Checks after a change`.

### 9.2. Path B: Switching to a new ID (redefining, splitting, or merging documents)

Use this path when you want to recreate the document or set up a separate new ID. For a deliverable in the deliverable catalog that the Schedule has turned into tasks, the task IDs are generated from `local_id`. Note, therefore, that changing `local_id` changes the generation source, and a new task chain (a re-expansion of all phases), separate from the existing record of completion, is generated.

1. Do not delete the entry of the old ID in the deliverable catalog (such as `local_id` / `path` / `done_criteria`); keep it. This is to maintain the referential integrity of past task IDs already embedded in the Schedule.
2. Add a new entry to the deliverable catalog with a new `local_id`, and make the new file the authoritative source.
3. Set `supersedes: [<old id>]` in the frontmatter of the new file.
4. Set the old file to `status: deprecated`, and reduce it to the minimum content that shows the migration to the new ID (the H1 and a pointer to where it moved). To move its physical location, use the procedure in “Moving to the `trash` directory”.
5. To carry over the record of completion of the old ID to the new `local_id`, register the new `local_id` in `initial_state.completed_deliverables` of the Schedule strategy (`sch-strategy-<track>.yaml`). With this, the task chain of all phases is not regenerated for the new `local_id`, and only a single lightweight task that shows completion is generated (see `initial_state` in `sch-strategy.schema.yaml` for the field definition, and the [[specdojo:schedule-design-guide|Schedule Design Guide]] for the ideas behind its operation).
6. Update existing wikilinks that refer to the old ID, and `depends_on` in the deliverable catalog, to the new ID one after another. The Schedule can resolve them even if the old ID is left, but aligning the main references with the new ID from now on is desirable.
7. When the Schedule has turned it into tasks, regenerate in the order `specdojo build --only schedule --track <track> --force` → `specdojo exec refresh`.
8. Perform `Checks after a change`.

### 9.3. Moving to the `trash` directory

If a deliverable file set to `status: deprecated` is left mixed with normal deliverables, it is easily mistaken for a current document when the directory is listed. Move it to the `trash` directory, as a change of location that does not change the `id` (a kind of Path A).

- Place it in `docs/ja/product/trash/` (product documents) or `docs/ja/projects/<project-id>/trash/` (project documents). For a project whose `base_path` in the settings is outside `docs/ja/projects/`, place project documents in `<base_path>/trash/` and, when it is under `docs/<locale>/projects/`, documents of `docs/<locale>/product/` in `docs/<locale>/product/trash/`. Do not add a sequential number prefix.
- Use the dedicated command `specdojo deliverable trash --project <project-id> --local-id <local-id>` for the move. With `--dry-run`, you can check only the plan of the move.
- This command detects the entry in the deliverable catalog (`dct-*.yaml`), moves the file with `git mv`, and then rewrites only the `path` field of that entry to the new path from the repository root (starting with `/`) (it does not change `local_id`, so the other fields and the comments and formatting in the YAML remain as they are).
- Changing `status` is out of scope of the command. Change it to `status: deprecated` separately with the procedure of Path B (or the finalize procedure of the document). The command only warns when `specdojo.status` is not `deprecated`, and does not rewrite the value.
- When the target document is not under a `product/` directory or a project that has one of the locations above, the command ends with an error (a location out of scope).
- The command also ends with an error for a document whose `path` in the catalog has the form `<repo>:docs/ja/product/...` (a product document in a separate-repository setup). Move it with `git mv` to `docs/ja/product/trash/` in the target repository, and update `path` in the catalog to the path after the move, with `<repo>:`.

```sh
specdojo deliverable trash --project prj-0001 --local-id cdfd-deprecation --dry-run
specdojo deliverable trash --project prj-0001 --local-id cdfd-deprecation
```

### 9.4. Checks after a change

For either path, run the following in order, and confirm the expected results.

| No. | Command                       | Repository in which to run it                      | Expected result                                                                           |
| --- | ----------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 1   | `specdojo build --only index` | All                                                | There are no duplicate ID errors                                                          |
| 2   | `specdojo catalog validate`   | Repositories that have a deliverable catalog       | There are no errors in `path`, `depends_on`, and `based_on`                               |
| 3   | `npm run lint:md`             | Repositories that have a script with the same name | There are no errors in Markdown notation                                                  |
| 4   | `npm run lint:fm`             | Repositories that have a script with the same name | There are no errors in the Frontmatter                                                    |
| 5   | `npm run docs:build`          | Only the repository of SpecDojo itself             | The build succeeds, and no `unresolved wikilink` warning for the changed document appears |

For Path B, also search for wikilinks of the old ID (`[[<old id>`), and confirm that only the references intentionally left remain.

## 10. Prohibited content

| Pattern                                                           | Reason                                                                                                          |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `Order_API_v1`                                                    | Uppercase letters, underscores, and symbols                                                                     |
| `create-order-api`                                                | Led by a verb                                                                                                   |
| `sf-list`                                                         | Use `index` for a list or an entry point                                                                        |
| `bdd-main`                                                        | The role is ambiguous                                                                                           |
| `ifx-inventory-api`                                               | Place the kind right after the prefix                                                                           |
| `product:sf-index`                                                | The place where product documents are located corresponds to one product, so a product namespace is unnecessary |
| Using `prj-overview` as the authoritative ID in multiple projects | It collides between projects                                                                                    |
| `prj-0001-prj-overview`                                           | The boundary between the project-id and the local-id is ambiguous                                               |
| `prj-0001:010-prj-overview`                                       | The display order is included in the ID                                                                         |
| `prj-0001:prj-overview-draft`                                     | The status is included in the ID                                                                                |
| `prj-0001:prj-overview.md`                                        | The namespace is included in the file name                                                                      |
| `specdojo-waza-guide`                                             | The boundary between the authority and the local-id is ambiguous. Use `specdojo:waza-guide`                     |

## 11. Operating guidelines

- When you are unsure about naming, answer the question “What is this document about?” with a noun.
- Migrate existing documents that do not fit the rules of this document in stages.

## 12. Term mapping table

Map Japanese terms to English reserved words as shown in the following table.

### 12.1. Mapping between reserved words and Japanese names

| Reserved word  | Japanese name                         | Meaning and role                                                   |
| -------------- | ------------------------------------- | ------------------------------------------------------------------ |
| **index**      | **入口（全体）** (entry point, whole) | The entry point of a family (key points as SSOT and related links) |
| **common**     | **共通** (common)                     | Cross-cutting and shared definitions                               |
| **guide**      | **ガイド** (guide)                    | Guidance, reading material, and how to use                         |
| **standard**   | **標準** (standard)                   | Rules that serve as the criteria for decisions and verification    |
| **reference**  | **リファレンス** (reference)          | Lists, comparisons, and looking up values                          |
| **philosophy** | **考え方** (ideas)                    | The policies and concepts that conventions presuppose              |
| **rulebook**   | **作成ルール** (rulebook)             | The structure and writing rules of a deliverable                   |
| **recipe**     | **作成手順** (recipe)                 | The steps for creating a deliverable and how to make decisions     |
| **sample**     | **記述例** (sample)                   | A concrete example of a completed deliverable                      |
| **template**   | **雛形** (template)                   | The structure for starting to write a deliverable                  |

## 13. Mapping between main English terms and Japanese terms

[[specdojo:needs-to-implementation-philosophy|Needs to Implementation Philosophy]] is the authoritative source for the meanings of need (要求), requirement (要件), specification (仕様), design (設計), and implementation (実装). Map the other terms as shown in the following table.

| English term            | Japanese term                      | Meaning                                                                       |
| ----------------------- | ---------------------------------- | ----------------------------------------------------------------------------- |
| **definition**          | **定義** (definition)              | Words and concepts of the world (correctness and pass or fail are not judged) |
| **constraint**          | **制約** (constraint)              | A limiting condition imposed on design and implementation                     |
| **acceptance criteria** | **受入条件** (acceptance criteria) | Pass criteria from the viewpoint of the user                                  |

## 14. Mapping between document types and prefixes

The tables show the main types and do not cover all types. `File naming and IDs` in the corresponding rulebook is the authoritative source for the prefix of a type not in the tables and for the naming when a document is split.

### 14.1. Project-related documents

<!-- prettier-ignore -->
| Type | English | prefix | Example of local-id | Example of project document ID |
| --- | --- | --- | --- | --- |
| Fact ledger | Fact Ledger | prj- | prj-fact-ledger | prj-0001:prj-fact-ledger |
| Project overview | Project Overview | prj- | prj-overview | prj-0001:prj-overview |
| Project charter | Project Charter | prj- | prj-charter | prj-0001:prj-charter |
| Stakeholder register | Stakeholder Register | prj- | prj-stakeholder-register | prj-0001:prj-stakeholder-register |
| Project scope | Project Scope | prj- | prj-scope | prj-0001:prj-scope |
| Success criteria and acceptance criteria | Success Criteria and Acceptance Criteria | prj- | prj-success-criteria-and-acceptance-criteria | prj-0001:prj-success-criteria-and-acceptance-criteria |
| Deliverable catalog | Deliverables Catalog | dct- | dct-index, dct-project-definition | prj-0001:dct-index, prj-0001:dct-project-definition |
| Project issues and approach | Project Issues and Approach | prj- | prj-issues-and-approach | prj-0001:prj-issues-and-approach |
| Assumptions, constraints and dependencies | Assumptions, Constraints, and Dependencies | prj- | prj-assumptions-constraints-dependencies | prj-0001:prj-assumptions-constraints-dependencies |
| Comparison of alternatives | Comparison of Alternatives | prj- | prj-comparison-of-alternatives | prj-0001:prj-comparison-of-alternatives |
| Current state definition | Current State Definition | - | cdfd-sales | prj-0001:cdfd-sales |
| Impact analysis | Impact Analysis | imp- | imp-business, imp-business-pjr-0001 | prj-0001:imp-business, prj-0001:imp-business-pjr-0001 |
| Project management plan | Project Management Plan | pm- | pm-plan | prj-0001:pm-plan |
| Schedule | Schedule | sch- | sch-milestones, sch-defaults, sch-track-project-definition, sch-strategy-project-definition | prj-0001:sch-track-project-definition |
| Track order plan | Timeline | tml- | tml-index | prj-0001:tml-index |
| Agent execution strategy | Exec Strategy | exec-strategy- | exec-strategy-launch | prj-0001:exec-strategy-launch |
| Communication plan | Communication Plan | pm- | pm-communication-plan | prj-0001:pm-communication-plan |
| Quality management plan | Quality Management Plan | pm- | pm-quality-management-plan | prj-0001:pm-quality-management-plan |
| Risk register | Risk Register | pm- | pm-risk-register | prj-0001:pm-risk-register |
| Issue log | Issue Log | pm- | pm-issue-log | prj-0001:pm-issue-log |
| Change request log | Change Request Log | pm- | pm-change-request-log | prj-0001:pm-change-request-log |
| Decision log | Decision Log | pm- | pm-decision-log | prj-0001:pm-decision-log |
| Project register | Project Register | pjr- | pjr-index, pjr-0001-auth | prj-0001:pjr-index, prj-0001:pjr-0001-auth |
| Progress report | Progress Report | pr- | pr-2026-03-01-01 | prj-0001:pr-2026-03-01-01 |
| Meeting minutes | Meeting Minutes | mm- | mm-2026-03-01-01 | prj-0001:mm-2026-03-01-01 |
| Team structure and RACI | Organization and RACI | pm- | pm-organization | prj-0001:pm-organization |
| Traceability (needs → specifications) | Requirements Traceability (Requirements to Specs) | trc- | trc-requirements-to-specs | prj-0001:trc-requirements-to-specs |

The agent execution strategy and the decision log have no corresponding rulebook, so their prefix and local-id follow this table.

There is no dedicated prefix for the current state definition; place the necessary product documents under `040-current-state/` with the same local-id.

For an impact analysis, the location and name depend on the situation in which the impact is examined. `<area>` is one of `business`, `data`, `interface`, and `operations`, and the location is shown as a relative path from `docs/ja/projects/<project-id>/`.

<!-- prettier-ignore -->
| Situation | Location | File name | Document ID | Document ID of a supplementary document |
| --- | --- | --- | --- | --- |
| Introduction or change of the whole project | Directly under `050-impact-analysis/` | `imp-<area>.md` | `<project-id>:imp-<area>` | `<project-id>:imp-<area>-<term>` |
| Individual change request | `050-impact-analysis/pjr-xxxx-<topic>/` | `imp-<area>-pjr-xxxx.md` | `<project-id>:imp-<area>-pjr-xxxx` | `<project-id>:imp-<area>-pjr-xxxx-<term>` |

- `pjr-xxxx-<topic>` is the file name of the ticket of the change request without the extension. Do not include `<topic>`, which may change later, in the document ID and file name.
- `<term>` of a supplementary document for the whole project must not begin with `pjr-`.
- When referring to the ticket of a change request, use the full ID including the topic (`<project-id>:pjr-xxxx-<topic>`). `pjr-xxxx` without the topic cannot be resolved in the document index.

### 14.2. Product-related documents

<!-- prettier-ignore -->
| Type | English | prefix | Example |
| --- | --- | --- | --- |
| Conceptual data flow diagram | Conceptual Data Flow Diagram | cdfd- | cdfd-overview, cdfd-sales |
| Conceptual data flow diagram (by use case) | Conceptual Data Flow Diagram (Use Case) | cdfd-uc- | cdfd-uc-credit-sales, cdfd-uc-replenishment |
| Conceptual class diagram | Conceptual Class Diagram | ccd- | ccd-customer |
| Business data dictionary | Business Data Dictionary | bdd- | bdd-common, bdd-sales |
| Conceptual data store definition | Conceptual Data Store Definition | cdsd- | cdsd-common, cdsd-sales |
| Storage location definition | Storage Location Definition | sld- | sld-common, sld-sales |
| Status definition (status list and status transition diagram) | Status Definition | stsd- | stsd-product |
| Code table | Code Table | cdt- | cdt-product |
| Business process specification | Business Process Specification | bps- | bps-order-flow |
| Business rule | Business Rule | br- | br-discount |
| UI specification | UI Specification | uis- | uis-order-edit |
| CLI specification | CLI Specification | clis- | clis-exec-commands |
| Business document specification | Business Document Specification | bds- | bds-order-summary |
| System function | System Function | sf- | sf-index, sf-product-register |
| Business event specification | Business Event Specification | bes- | bes-index, bes-order-approved |
| Business acceptance criteria | Business Acceptance Criteria | bac- | bac-order-approved |
| Glossary / term | Glossary / Term | gl- / tm- | gl-sales / tm-reorder-point |
| External system interface | External System Interface | ifx- | ifx-index |
| External API specification | External API Specification | ifx-api- | ifx-api-inventory |
| External file exchange specification | External File Exchange Specification | ifx-file- | ifx-file-order |
| External message specification | External Message Specification | ifx-msg- | ifx-msg-stock-changed |
| External command integration specification | External Command Interface Specification | ifx-cmd- | ifx-cmd-supplier-order |
| Context diagram | Context Diagram | cxd- | cxd-customer |
| Container diagram | Container Diagram | cnd- | cnd-customer |
| Component diagram | Component Diagram | cpd- | cpd-inventory |
| Infrastructure diagram | Infrastructure Diagram | ifd- | ifd-index |
| Technology stack definition | Technology Stack Definition | tsd- | tsd-index |
| System design - overall structure | System Design Index | sysd- | sysd-index |
| System design - critical flows | System Design Critical Flows | sysd- | sysd-critical-flows |
| System design - cross-cutting policy | System Design Cross-cutting Policy | sysd- | sysd-cross-cutting-policy |
| Design system | Design System Specification | dss- | dss-common, dss-store-gui |
| Non-functional requirements | Non-Functional Requirements | nfr- | nfr-performance |
| System acceptance criteria | System Acceptance Criteria | sac- | sac-performance |
| Test (Contract-Based Testing) | Contract-Based Testing | cbt- | cbt-policy, cbt-contracts, cbt-consistency, cbt-smoke, cbt-test-code |

### 14.3. Migration-related documents

<!-- prettier-ignore -->
| Type | English | prefix | Example |
| --- | --- | --- | --- |
| Migration plan | Migration Plan | mip- | mip-index |
| Data migration design | Data Migration Design | dmd- | dmd-index, dmd-order-data |
| Migration test plan (rehearsal plan) | Migration Test Plan | mtp- | mtp-index, mtp-cutover-rehearsal |
| Cutover plan (production cutover procedure) | Cutover Plan | cop- | cop-index, cop-cutover-runbook |
| Operations transition plan (including hypercare) | Operations Transition Plan | otp- | otp-index |

### 14.4. Operations-related documents

<!-- prettier-ignore -->
| Type | English | prefix | Example |
| --- | --- | --- | --- |
| Operations policy and design | Operations Policy and Design | opd- | opd-index, opd-monitoring |
| Operations procedure | Operations Runbook | opr- | opr-index, opr-incident, opr-backup-restore |
