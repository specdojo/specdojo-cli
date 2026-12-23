---
specdojo:
  id: specdojo:standard-authoring-standard
  type: standard
  status: draft
  translated_from:
    locale: ja
    source_hash: 75fb19bf668786ce6c569d5f5807ca760aebbd785a70ea3300a3c7b629070a9c
    date: "2026-12-24"
---

# Standard Authoring Standard

This standard defines the section structure, writing rules, Frontmatter conventions, prohibited content, and maintenance rules that each `*-standard.md` under `docs/ja/specdojo/standards/` must follow.

## 1. Scope of application

- Target: All `*-standard.md` under `docs/ja/specdojo/standards/`
- Purpose: Unify the section structure and writing quality of standards, and define norms that can be assessed
- Position: A standard defines the norms (must rules and conventions) that serve as criteria for decisions and validation
- File name and ID rules: Follow `local-id of kata documents` in the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]], and use `<subject>-standard.md` as the file name

## 2. Principles for heading levels and section numbers

- Use `#` only for the title. Start sections from `##`.
- Number sections consecutively from 1 without skipping, and add `.` at the end (e.g. `## 1.`, followed by `## 2.`. Do not use a heading without a number such as `## Purpose`, or omit the `.`).
- Refer to a section by its title, not by its number alone (such as `§3` / `Section 3`).
- Place the **English name (1 line)** directly under the title, and the **purpose and overview (1 to 3 sentences)** directly under it. In a document in a language other than Japanese, follow [[specdojo:document-metadata-standard|Document language and substitutions]].

## 3. Frontmatter conventions

The [[specdojo:document-metadata-standard|Document Metadata Standard]] is the authoritative source for the common principles, and [standard-frontmatter.schema.yaml](../../../specdojo/schemas/v1/standard-frontmatter.schema.yaml) is the authoritative source for the permitted fields, the constraints on values, and the machine validation.

| Field        | Required | Description                                                                                                |
| ------------ | -------- | ---------------------------------------------------------------------------------------------------------- |
| `id`         | Yes      | A unique ID in the form `<authority>:<subject>-standard` (`specdojo:<subject>-standard` for SpecDojo core) |
| `type`       | Yes      | Document type                                                                                              |
| `status`     | Yes      | Document status                                                                                            |
| `based_on`   | Optional | Higher-level conventions and documents that serve as the basis                                             |
| `supersedes` | Optional | Replacement relationship                                                                                   |

Example:

```yaml
---
specdojo:
  id: specdojo:id-and-file-naming-standard
  type: standard
  status: draft
---
```

## 4. Standard section structure (`*-standard.md`)

Follow the table below for the section structure. Only the sections marked `Optional` may be omitted; do not omit the required (`Yes`) sections.

- Exception: An authoring standard (`*-authoring-standard.md`) may leave out the `Basic policy` section. The reason for the omission does not have to be written either.

| Section number | Section title                             | Required | Description                                                                                   |
| -------------- | ----------------------------------------- | -------- | --------------------------------------------------------------------------------------------- |
| 1              | Purpose and scope of application          | Yes      | Shows what the standard prescribes and what it applies to                                     |
| 2              | Basic policy                              | Yes      | Shows the principles and premises that the standard rests on                                  |
| 3              | Normative rules                           | Yes      | Defines the conventions and rules that can be assessed (may be divided into several sections) |
| 4              | Value constraints and assessment criteria | Optional | Shows the assessment criteria, such as enum values, patterns, and thresholds                  |
| 5              | Example                                   | Optional | Shows a minimal example that follows the conventions                                          |
| 6              | Prohibited content                        | Yes      | Lists the descriptions that must not be written and the patterns of violations                |
| 7              | Maintenance and revision rules            | Optional | The procedure for changes, the revision triggers, and the validation method                   |

## 5. Writing guidance

- Write each norm so that the condition or criterion to satisfy, and whether it is `must` or `should`, can be distinguished (e.g. in Japanese, write a required rule as `〜する` (do) or `〜しない` (do not), and a recommendation as `〜を推奨する` (is recommended). Refer to `Prohibited content` for the prohibition of ambiguous words).
- For common matters, treat the higher-level standard (hub) as the SSOT, and avoid duplicate descriptions (refer to `Prohibited content` for the handling of schema constraints).
- Write undecided matters, tentative placements, and drafting instructions in the body with the common labels in italics (follow `Context markers` in the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the notation and handling). Write `_TODO_` / `_UNDECIDED_` / `_ASSUMPTION_` alone or with a description after a colon; write only `_CONTEXT_:` with a colon at the beginning of a paragraph.
  - `_TODO_`: A matter that a human or generative AI needs to check, add to, or correct later
  - `_UNDECIDED_`: A matter that is undecided because the decision has not been made, not because information is lacking
  - `_ASSUMPTION_`: A premise or hypothesis tentatively placed at this point
  - `_CONTEXT_:`: An instruction for drafting

## 6. Enriching the content (preventing thin documents)

- Place at least three concrete items (bullet points or table entries) in each required section.
- In the normative rules, show concretely the conventions accompanied by assessment criteria.
- Present at least one recommended table that includes assessment criteria (example columns: item, required, description, assessment criterion).
- Add an example of a violation or a reason to each item of the prohibited content, so that it can be assessed.
- However, do not go into implementation-dependent details (full SQL, concrete class names, and detailed API design).

## 7. Prohibited content

- Do not make the explanations that a guide is responsible for, such as procedures, operations, and usage, the main purpose of a standard (because procedures and usage are delegated to a guide).
- Do not use ambiguous words (such as sufficient, appropriate, and no problem) without assessment conditions or criteria (because it cannot be judged whether the requirement is met).
- Do not define in the body a second time the constraints that a schema validates by machine (treat the corresponding schema as the SSOT, and only refer to it in the body, to prevent divergence).
- Do not add your own labels other than the common labels shown in `Writing guidance` while they are undefined in the common rules (because readers and tools would interpret them differently).

## 8. Maintenance rules

- When you change the section structure or norms, check the consistency with the dependent rulebooks / guides / schemas.
- When you change a schema that serves as the basis for machine validation, check that it does not contradict the references in the body.
- After creating or changing a standard, run `npm run lint:fm` (schema validation of the Frontmatter) and `npm run lint:md` (validation of the Markdown syntax). There is no content schema for the body structure of a standard, so check by eye the section structure and whether the norms can be assessed.
- Align tables with the `SpecDojo: Format Markdown Table` command as necessary.
