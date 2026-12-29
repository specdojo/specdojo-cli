---
specdojo:
  id: specdojo:guide-authoring-standard
  type: standard
  status: draft
  translated_from:
    locale: ja
    source_hash: c80fec28be50c23cd2eae06ca3f14c0fc26202b0f77c92e7d3256f038985b2ee
    date: "2026-12-29"
---

# Guide Authoring Standard

This standard defines the structure, writing rules, Frontmatter conventions, prohibited content, and maintenance rules that each `*-guide.md` under `docs/ja/specdojo/guides/` must follow.

## 1. Scope of application

- Target: All `*-guide.md` under `docs/ja/specdojo/guides/`
- Purpose: Unify the structure and writing quality of guides, and provide explanatory documents from which readers can understand the ideas, procedures, and usage and carry them out
- Position: A guide covers explanations and procedures that help understanding, operation, and decisions (refer to `Prohibited content` for the responsibility boundary with norms, policies, and concepts)
- File name and ID rules: Follow `local-id of kata documents` in the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]], and use `<subject>-guide.md` as the file name (do not include the authority)

## 2. Principles for heading levels and section numbers

- Use `#` only for the title. Start sections from `##`.
- Number sections consecutively from 1 without skipping, and add `.` at the end (e.g. `## 1.`, followed by `## 2.`. Do not use a heading without a number such as `## Basic operations`, or omit the `.`).
- Refer to a section by its title, not by its section number.
- Place the **English name (1 line)** directly under the title, and the **purpose and overview (1 to 3 sentences)** directly under it. For the line of the English name and the writing style, follow [[specdojo:document-metadata-standard|Document language and substitutions]] in a document in a language other than Japanese.

## 3. Introduction blocks

Directly under the purpose and overview and before the first `##` heading, place the following three blocks in this order (do not omit them, change the label names, or change the order). Start each block with a paragraph that contains only the `**label**`, and write the content as bullet points.

| Label                                  | What to write                                                                                   |
| -------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Audience                               | The roles and positions that read this guide (who the document is for)                          |
| What you will learn from this document | The range of knowledge and information for decisions that readers have when they finish reading |
| What to read next                      | The direct subsequent documents to proceed to right after this guide (2 to 4 documents)         |

```markdown
**Audience**

- Developers and operators who execute and monitor tasks of the Schedule or the register by people or agents

**What you will learn from this document**

- How to choose an execution path, automatic and manual execution, status transitions, and recovery from blocked

**What to read next**

- See the [[specdojo:schedule-operation-guide|Schedule Execution Operation Guide]] for the steps for executing schedule tasks.
- See the [[specdojo:exec-config-guide|exec Configuration Guide]] for agent settings.
```

- In “What to read next”, write only the direct successors of the guide (refer to `Prohibited content` for the prohibition of cross-cutting lists by purpose).
- Count the items of “What to read next” by the number of documents. You may write several documents on one line, and the number of bullet lines does not matter.
- After the three blocks, you may optionally add blocks in the same format (e.g. `What this document does not cover`, `Terms used in this document`).
- [guide-content.schema.yaml](../schemas/v1/guide-content.schema.yaml) is the SSOT for the machine validation of the English name, the introduction blocks, and the prohibition of horizontal rules; validate with the check of the Frontmatter and the body structure in `Validation` of the [[specdojo:document-metadata-standard|Document Metadata Standard]].

## 4. Frontmatter conventions

- The [[specdojo:document-metadata-standard|Document Metadata Standard]] is the SSOT for the common principles, and [guide-frontmatter.schema.yaml](../../../specdojo/schemas/v1/guide-frontmatter.schema.yaml) is the SSOT for the exact value constraints and the machine validation (refer to `Scope of application` for the file name and ID rules).

| Field        | Required | Description                                                                                                                                                                   |
| ------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`         | Yes      | A unique ID in the form `<authority>:<local-id>` (`specdojo:<subject>-guide` for SpecDojo core). `authority` and `local-id` consist of lowercase letters, digits, and hyphens |
| `type`       | Yes      | Always `guide`                                                                                                                                                                |
| `status`     | Yes      | One of `draft` / `ready` / `deprecated`                                                                                                                                       |
| `based_on`   | Optional | Documents that serve as the basis                                                                                                                                             |
| `supersedes` | Optional | Replacement relationship                                                                                                                                                      |

Example:

```yaml
---
specdojo:
  id: specdojo:docs-structure-guide
  type: guide
  status: draft
---
```

## 5. Principles of structure

- A guide has no fixed standard section structure; organize the sections by theme.
- Show the purpose and the premises in the overview. Write the intended readers in the `Introduction blocks`.
- Show procedures as numbered lists, and accompany operations and settings with concrete items such as commands and configuration examples.
- When a section becomes long, divide it with subheadings (`###`) by theme.

## 6. Writing guidance

- Use the polite Japanese “desu/masu” style as the default writing style. Keep the role of a guide separate from the normative sentences of a standard / rulebook (the plain “de aru” style), and write every guide consistently as a document of explanations and procedures that speaks to readers. Do not mix the “desu/masu” and “de aru” styles within one guide.
- Write procedures at a level of detail that readers can reproduce, and state the premises and results.
- Use the concrete items needed for operation, such as screenshots, commands, configuration examples, and screen names.
- Keep terms consistent with the corresponding standard / rulebook, and do not bring in naming variations.
- Place information to be compared side by side, such as comparisons, correspondences, and distinctions, in a table.
- Write undecided matters, tentative placements, and drafting instructions in the body with the common labels `_TODO_` / `_UNDECIDED_` / `_ASSUMPTION_` / `_CONTEXT_` in italics. Follow `Context markers` in the [[specdojo:document-metadata-standard|Document Metadata Standard]] for their meanings, notation, and handling.
- Write a link when the file exists, and put the name in backticks as a placeholder when it does not.

## 7. Prohibited content

- Do not newly define or redefine norms (must rules and conventions), or the policies and concepts that they presuppose, in a guide (treat the corresponding standard / rulebook as the authoritative source for norms and the philosophy as that for policies and concepts, and link to them, to prevent duplicate maintenance).
- Do not use a horizontal rule (such as `---`) as a section separator in the body (because headings represent the breaks between topics; this is validated by machine with the body schema given in `Introduction blocks`).
- Do not use ambiguous words (such as “sufficient”, “appropriate”, and “no problem”) without a basis (because readers cannot reproduce the procedure or the decision criteria).
- Do not write dead links (to prevent broken references; refer to `Writing guidance` for placeholders for documents not yet created).
- Do not add your own labels other than the common labels shown in `Writing guidance` while they are undefined in the common rules (because readers and tools would interpret them differently).
- Do not place a cross-cutting list by purpose that lines up all guides / references, or a “Detailed guides” section at the end (because `What to read next by purpose` in the [[specdojo:specdojo-overview-guide|Overview Guide]] is the only authoritative source for the cross-cutting list, and this prevents copies of it; listing related documents limited to a specific theme is not prevented).

## 8. Maintenance rules

- When the standard / rulebook / tool specification that a guide refers to changes, update the procedures and descriptions of the guide to follow it.
- When an operating procedure or a screen changes, check the consistency of the concrete items (commands, configuration examples, and screen names).
- Align tables with the `SpecDojo: Format Markdown Table` command of the SpecDojo VS Code extension as necessary.
