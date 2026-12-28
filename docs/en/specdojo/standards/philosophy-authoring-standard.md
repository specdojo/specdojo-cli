---
specdojo:
  id: specdojo:philosophy-authoring-standard
  type: standard
  status: draft
  based_on:
    - specdojo:document-metadata-standard
    - specdojo:id-and-file-naming-standard
  translated_from:
    locale: ja
    source_hash: d3453e47694c1a7e09d5434f88962cbb8f3ba739200f93db965a02c52f35d1fb
    date: "2026-12-28"
---

# Philosophy Authoring Standard

This standard defines the structure, writing rules, Frontmatter conventions, prohibited content, and maintenance rules that each `*-philosophy.md` under `docs/ja/specdojo/philosophy/` must follow.

## 1. Purpose and scope of application

- Target: All `*-philosophy.md` under `docs/ja/specdojo/philosophy/`
- Purpose: Describe the ideas (policies and concepts) that the conventions of SpecDojo rest on, without mixing them with norms or procedures
- Position: A philosophy is upstream of the standards and rulebooks, and covers why a convention is what it is and what to base a decision on when in doubt. A standard is the authoritative source for conventions that can be assessed, a rulebook for the writing rules of each deliverable, and a guide for operations and procedures

## 2. Basic policy

- A philosophy does not define norms (must). Show principles and concepts together with their reasons, so that readers can decide for themselves (refer to `Prohibited content` for the responsibility boundary with conventions that can be assessed and with operating procedures).
- Show each principle or concept together with what happens when it is not followed, because a principle without a reason cannot be used for decisions.

## 3. Principles of structure

- Use `#` only for the title. Start sections from `##`.
- Number sections consecutively from 1, and add `.` at the end (e.g. `## 1.`. Do not use a heading without a number such as `## Basic policy`, or omit the `.`). Refer to a section by its title.
- Place the English name (1 line) directly under the title, and the purpose and overview (1 to 3 sentences) directly under it. For the line of the English name and the writing style, follow [[specdojo:document-metadata-standard|Document language and substitutions]] in a document in a language other than Japanese.
- State in the purpose and overview that the document is not normative, and where the authoritative source for the conventions that can be assessed is.
- Show the overall picture of the principles or concepts that the document defines in a table that lists them, before the individual explanations.
- Divide the individual principles and concepts into sections or subheadings by theme.
- Do not set a fixed standard section structure, because the suitable sections differ depending on what is covered (policies or concepts).

| Role of the section                           | Required | Description                                                                               |
| --------------------------------------------- | -------- | ----------------------------------------------------------------------------------------- |
| Overall list                                  | Yes      | List the principles or concepts that the document defines in a table                      |
| Individual explanations                       | Yes      | Show the meaning, purpose, and scope of application of each principle or concept          |
| Typical mistakes                              | Yes      | Show what happens when a principle or concept is misunderstood                            |
| Navigation links to the authoritative sources | Yes      | Refer to the standard / rulebook / schema that holds the conventions that can be assessed |

## 4. Introduction blocks

Directly under the purpose and overview and before the first `##` heading, place the following three blocks in this order (do not omit them, change the label names, or change the order). Start each block with a paragraph that contains only the `**label**`, and write the content as bullet points (refer to `Introduction blocks` in the [[specdojo:guide-authoring-standard|Guide Authoring Standard]] for an example of the format).

| Label                                  | What to write                                                                                               |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Audience                               | The roles and positions that read this philosophy                                                           |
| What you will learn from this document | The range of information for decisions that readers have when they finish reading                           |
| What to read next                      | The documents to proceed to right after this philosophy (2 to 4 documents). Do not place an exhaustive list |

- `What to read next by purpose` in the [[specdojo:specdojo-overview-guide|Overview Guide]] is the only authoritative source for the cross-cutting list by purpose; do not copy it.
- Count the items of “What to read next” by the number of documents. You may write several documents on one line, and the number of bullet lines does not matter.
- You may optionally add `What this document does not cover`.
- [philosophy-content.schema.yaml](../../../ja/specdojo/schemas/v1/philosophy-content.schema.yaml) is the SSOT for the machine validation of the English name, the introduction blocks, and the prohibition of horizontal rules; validate with the check of the Frontmatter and the body structure in `Validation` of the [[specdojo:document-metadata-standard|Document Metadata Standard]].

## 5. Frontmatter conventions

- Use `<subject>-philosophy.md` as the file name, and follow `local-id of kata documents` in the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]] for the rules on IDs and file names.
- The [[specdojo:document-metadata-standard|Document Metadata Standard]] is the authoritative source for the common principles, and [philosophy-frontmatter.schema.yaml](../../../specdojo/schemas/v1/philosophy-frontmatter.schema.yaml) is the authoritative source for the permitted fields, the constraints on values, and the machine validation.

| Field        | Required | Description                                                                                                                                 |
| ------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`         | Yes      | A unique ID in the form `specdojo:<subject>-philosophy` (the authority is the owner, and the local-id is the subject and the document type) |
| `type`       | Yes      | Always `philosophy`                                                                                                                         |
| `status`     | Yes      | `draft` / `ready` / `deprecated`                                                                                                            |
| `based_on`   | Optional | Documents that serve as the basis                                                                                                           |
| `supersedes` | Optional | Replacement relationship                                                                                                                    |

Example:

```yaml
---
specdojo:
  id: specdojo:specdojo-philosophy
  type: philosophy
  status: draft
---
```

## 6. Writing guidance

- Use the polite Japanese “desu/masu” style as the default writing style. Keep its role separate from the normative sentences of a standard / rulebook (the plain “de aru” style).
- Include in each principle or concept its name, a short definition, and its meaning in SpecDojo.
- Place information to be compared side by side, such as comparisons, correspondences, and distinctions, in tables.
- When you use examples, match them to `Shared sample context` in the [[specdojo:sample-authoring-standard|Sample Authoring Standard]].
- Write undecided matters and tentative information with the labels `_TODO_` / `_UNDECIDED_` / `_ASSUMPTION_`.
- Use `_CONTEXT_:` for an instruction for drafting. Follow “Context markers” in the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the notation and for reflecting and recording it.

## 7. Prohibited content

- Do not newly define conventions that can be assessed (required fields, enum values, thresholds, and naming patterns) in a philosophy, and do not copy values for which another standard / rulebook / schema is the authoritative source (when a convention becomes necessary, first update the corresponding standard / rulebook / schema and only refer to it, to prevent duplicate maintenance).
- Do not make operating procedures, sequences of commands, or configuration examples the main content (because procedures and usage are the responsibility of a guide).
- Do not use a horizontal rule (such as `---`) as a section separator in the body (because headings represent the breaks between topics; this is validated by machine with the body schema given in `Introduction blocks`).
- Do not use ambiguous words (such as sufficient, appropriate, and no problem) without a basis (because readers cannot reproduce the decision criteria).

## 8. Maintenance rules

- When you change a principle in a philosophy, check the consistency with the standards / rulebooks that rest on it.
- When you change the structure in this standard or the conventions in `Introduction blocks`, check the consistency with [philosophy-content.schema.yaml](../../../ja/specdojo/schemas/v1/philosophy-content.schema.yaml), `Introduction blocks` in the [[specdojo:guide-authoring-standard|Guide Authoring Standard]], and the existing `*-philosophy.md`.
- When more documents come to cover the same idea, decide whether to keep them separate or merge them according to the unit that readers use for decisions.
