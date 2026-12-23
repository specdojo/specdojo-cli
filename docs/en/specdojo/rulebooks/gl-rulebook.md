---
schema: docs/specdojo/schemas/v1/gl.schema.yaml
specdojo:
  id: specdojo:gl-rulebook
  type: rulebook
  deliverable_type: glossary
  status: draft
  target_format: yaml
  recipe: not-needed
  sample: specdojo:gl-sample
  template: not-needed
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: 4ed5dffcbb6a438915ac5a1939382714a1226ca54cb63d9b246c734f7ac685ea
    date: "2026-12-23"
---

# Glossary Rulebook

This document defines how to define in YAML the meanings and boundaries of the concepts used in business analysis, requirements definition, design, and testing.

## 1. General policy

- Include business concepts, and the operations, statuses, and roles that users handle.
- Write definitions in the language of `locale`. English names, command names, and proper nouns may be written alongside. Put a translated version in a separate file.
- Gather cross-cutting concepts in `gl-common` (`gl-<target>-common` when there is a target). Except for translated versions, do not define the same concept in multiple glossaries.
- **Common operation**: Follow the member definitions of the adopting project for roles, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for promotion of `status` and approval, revision and retirement, and carrying over unresolved matters. Handle formatting and lint in the validation of the repository, and do not include them in the verification of the business.

## 2. Position in the documentation

- Make the glossary the authoritative source for meanings, and leave decision conditions, data items, operation procedures, and implementation details to the respective specifications and designs.
- In a comment at the beginning or in the notes of a representative term, show the scope and the authoritative sources for common terms and other areas.
- Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the location.

## 3. File naming and IDs

### 3.1. File naming

- The basic form is `gl-<target-area>.yaml` (e.g. `gl-sales.yaml`).
- When you place a translated version alongside, make it `gl-<target-area>-<locale>.yaml`, and also distinguish the glossary ID.
- Make the bundled completed example `gl-sample.yaml`.

### 3.2. ID conventions

- A glossary ID is `^([a-z0-9-]+:)?gl-[a-z0-9-]+$` (`specdojo:gl-sample` for the completed example).
- A term ID is `^tm-[a-z0-9-]+$`. Make a new one `tm-<area>-<concept>`, and for common terms use the range of sharing, such as `common`.
- Assign the ID before it is referred to, and make it unique across the glossaries of the same project. Keep an ID that has been finalized or referred to, even if it has no prefix.
- For a new ID in a translated version, add a lowercase language suffix (e.g. `-en`) to the ID in the original language. In `source`, show the link to the glossary in the original language and the term ID.

## 4. Recommended frontmatter

Because the file is standalone YAML, place the metadata at the root. The schema below is the authoritative source; specify it with a relative path in the modeline at the beginning.

| Field      | Value                                     | Required | Description                              |
| ---------- | ----------------------------------------- | -------- | ---------------------------------------- |
| `id`       | Glossary ID that follows “ID conventions” | Yes      | Glossary ID                              |
| `type`     | `glossary`                                | Yes      | Deliverable type (fixed)                 |
| `rulebook` | `specdojo:gl-rulebook`                    | Yes      | Declares the ID of this rulebook         |
| `title`    | Glossary name                             | Yes      | Glossary name that shows the target area |
| `locale`   | `ja` / `en`, etc.                         | Yes      | Language of the definitions              |
| `status`   | `draft` / `ready` / `deprecated`          | Yes      | Document maturity                        |

`status` is not included in `required` of the schema, but write it, because the [[specdojo:document-metadata-standard|Document Metadata Standard]] makes it required for all types.

The structure check is `npm run validate:schema:file -- --schema docs/specdojo/schemas/v1/gl.schema.yaml --data <target.yaml>`, and the reference check is `node packages/docs-lint/bin/specdojo-docs-lint.js glossary-references <target.yaml>`. Confirm that both have no errors and exit code 0. The modeline is `# yaml-language-server: $schema=<relative-path>`.

The reference check covers only duplicate IDs within the file and the existence of what is referred to, and does not check references from the BDD and BR. In the acceptance check of the business, compare across the glossaries for the uniqueness of IDs and for duplicate concepts other than translations; the glossary passes if the meanings and names match at the places that refer to them.

## 5. Content requirements

### 5.1. Requirements for root keys

- `terms` at the root is a required array of term objects.
- Give definitions to the concepts used as categories and references as well.
- Do not add keys that are not in the schema.

### 5.2. Items of `terms`

| Item           | Description                                                                      | Required |
| -------------- | -------------------------------------------------------------------------------- | -------- |
| `id`           | Stable term ID                                                                   | Yes      |
| `term`         | Official name that users see                                                     | Yes      |
| `englishName`  | English name of the concept                                                      | Optional |
| `aliases`      | Array of other names and former notations of the same concept                    | Optional |
| `definition`   | Definition from which the meaning and the boundary with other concepts are clear | Yes      |
| `notes`        | Premises, exceptions, and context of use for readers                             | Optional |
| `category`     | Term ID used for classification within the same glossary                         | Optional |
| `relatedTerms` | Array of the IDs of related terms within the same glossary                       | Optional |
| `source`       | Document link, path and definition name in a schema, or URL                      | Optional |
| `status`       | Adoption status of the term. `official` / `deprecated` / `candidate`             | Optional |
| `example`      | Short example sentence that uses the term                                        | Optional |

Write only the optional items that are necessary, and distinguish `status` of a term from document maturity. For a `candidate`, check its usage examples and basis with the users and verifiers of the business, and make it `official` after agreement on the meaning, boundary, and name. If there is no agreement, keep it as a candidate, and show the open question and its impact on use in `notes`.

## 6. Writing guidance

### 6.1. Decisions on the general policy and position in the documentation

- Good example: Place “product” in the common glossary, and “outstanding credit balance” in sales.
- Bad example: Define the same “product” separately in sales and inventory.

### 6.2. Decisions on file naming and IDs

Base a new ID on nouns, and avoid abbreviations that are hard to understand.

- Good example: Use `tm-sales-credit-limit` for a new ID, and keep the existing `tm-accounts-receivable`.
- Bad example: Create a new `tm-status` in each area, or rename a finalized ID when formatting.

### 6.3. Decisions on metadata and the root structure

- Good example: `title: 用語集（販売）` (Glossary (Sales)), `locale: ja`, and `terms` at the root.
- Bad example: Wrap the whole in `specdojo:`, or substitute sentences for `terms`.

### 6.4. Decisions on headwords and English names

Match `term` with the name used in guides, screens, and the CLI, and place paraphrases and past notations in `aliases`. Write English names and English terms (headwords, `englishName`, and English notation in the body) in lowercase. The only exceptions are words established with capitals as names of SpecDojo concepts (such as Kata) and proper nouns (such as SpecDojo).

- Good example: `term: つけ` (sale on credit), `englishName: sale on credit`, `aliases: [ツケ, 掛け売り]` (a different notation, and another word for selling on credit).
- Bad example: Make “sale on credit” `term: 売掛債権取引` (accounts receivable transaction), and make the English name `Sale On Credit`.

### 6.5. Decisions on definitions, notes, and the basis

As a rule, make `definition` one sentence. In `notes`, do not repeat the definition; write only additional information for readers (premises, exceptions, and context of use). Do not write notes on how to write the YAML, such as how to specify `category` or `relatedTerms`. Limit the correspondence with settings and commands to what is necessary for understanding, and separate independent concepts.

- Good example: Make the note on sales on credit “Only regular customers approved by the shop representative use it.”, and make the balance and the limit separate terms.
- Bad example: Settle for a definition such as “A sale on credit is a credit sale.”, or write “Specify this term in `category` of its components” in the notes.
- Explain a conditional rule of the schema briefly as a relationship between terms, and leave the strict conditions to `source`.
- Good example: “A sale on credit is a deferred-payment sale allowed to regular customers, and is managed with the outstanding credit balance.”
- Bad example: Copy `if` / `then` and the list of required keys in the schema into the notes.

### 6.6. Decisions on categories and related terms

Limit `category` and `relatedTerms` to IDs in the same glossary, and narrow the related terms to those that should be understood in the same context. For a relationship outside the area, show a link to the authoritative source and the necessary term IDs in `notes` or `source`.

- Good example: Use “sales” in the same file as the category, and lead to “product” in another file with a document link.
- Bad example: Specify a category name that is not defined or an ID in another file, or duplicate a common term only for classification.

### 6.7. Decisions on revision and retirement

Compare the impact of a change of an ID, meaning, or adoption status against the term references in the BDD and BR, the screens and CLI, the implementation, the tests and acceptance criteria, and the display page. Regenerate the display page from the YAML with `specdojo build --only yaml-pages`, and check that the definitions, categories, and related terms match.

- Good example: Give a new ID to a word whose meaning changes, give the old term `status: deprecated` and a note on its successor, and update the places that refer to it.
- Bad example: Overwrite the old ID with another meaning, or delete it without checking the places that refer to it.

## 7. Prohibited content

| Prohibited content                                                                                                                                      | Reason                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Not assigning a term ID, duplicating it, reusing it for a word with a different meaning, or renaming it after it is finalized                           | A term ID is assigned before it is referred to and made unique, and an ID that has been finalized or referred to is kept                                                                                                       |
| Writing a definition from which the meaning cannot be identified (such as “a nice inventory”)                                                           | `definition` must make the meaning and the boundary with other concepts clear                                                                                                                                                  |
| Defining another name as a separate concept, or duplicating the same concept between areas other than for translation                                   | Except for translated versions, the same concept is not defined in multiple glossaries                                                                                                                                         |
| Substituting implementation details or a list of conditions for the explanation of a concept, or writing editing procedures or YAML notation in `notes` | The glossary is the authoritative source for meanings; decision conditions and implementation details are left to the respective specifications and designs, and only additional information for readers is written in `notes` |
