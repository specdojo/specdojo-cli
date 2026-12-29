---
specdojo:
  id: specdojo:reference-authoring-standard
  type: standard
  status: draft
  based_on:
    - specdojo:document-metadata-standard
    - specdojo:id-and-file-naming-standard
  translated_from:
    locale: ja
    source_hash: 5a71ef221e6eabe5fdebbc6be80879927cb9f7034232c69f1c83c583bff60b81
    date: "2026-12-29"
---

# Reference Authoring Standard

This standard is for creating and updating the reference documents of SpecDojo in a form that can be searched and referred to consistently.

## 1. Purpose and scope of application

- Target: `*-reference.md` under `docs/ja/specdojo/references/`, and the split documents (`*-reference-<category>.md`) into which one reference is divided. All the provisions of this standard, including those on the introduction blocks, also apply to split documents
- Purpose: Provide documents in which items such as deliverables, commands, and configuration fields can be listed, compared, and checked, and in which readers can look up a specific item quickly
- Position: The role of a reference is separate from that of a guide, which leads readers to understand in order from the background, and from that of a standard, which defines what must be followed
- Relationship with applying kata: When an exec plan applies kata, it uses four kinds of material as its basis: rulebook / recipe / sample / template. `reference` in this standard is a document type, and does not add to or change the kinds of material that an exec plan refers to

## 2. Basic policy

- Give a reference a structure in which readers can reach the information they want directly, such as lists, comparison tables, command tables, and mapping tables.
- When the authoritative source for a convention, value, or specification is in a rulebook, standard, schema, CLI implementation, or the like, state that authoritative source and link to it.
- Use the same notation as the authoritative source being referred to for item names, IDs, command names, and file names.

## 3. Frontmatter conventions

The [[specdojo:document-metadata-standard|Document Metadata Standard]] is the authoritative source for the common principles and the required fields, and [reference-frontmatter.schema.yaml](../../../specdojo/schemas/v1/reference-frontmatter.schema.yaml) is the authoritative source for the permitted fields, the constraints on values, and the machine validation.

```yaml
---
specdojo:
  id: specdojo:command-reference
  type: reference
  status: draft
---
```

- `type` must always be `reference`.
- Make the file name match the local-id. Make the full ID `specdojo:*`, and end the local-id with `*-reference`.
- Make the local-id of a split document `<local-id of the parent>-<category>` (e.g. `command-reference-grade`), and write the full ID of the parent in `part_of`.
- When there is a document that the reference replaces, record its old ID in `supersedes`.

## 4. Introduction blocks

Before the first `##` heading, place the following in this order.

1. H1 (the title of the document)
2. The English name (1 line that contains no Japanese)
3. The overview sentences
4. The introduction blocks (place the three blocks in the following table in the order of the table)

Start each block with a paragraph that contains only the `**label**`, and write the content as bullet points.

| Label                     | What to write                                                                                                         |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Scope                     | The range that this reference covers (what it covers exhaustively)                                                    |
| What you can look up here | The kinds of items that can be looked up (lists, comparison axes, values, and navigation links)                       |
| Where to find details     | The guides to which the background, decisions, and procedures are left, and the authoritative sources for conventions |

```markdown
# CLI Command Reference

CLI Command Reference

This document describes the main commands of the `specdojo` CLI, limited to their uses, typical examples, and main options.

**Scope**

- The main commands of the `specdojo` CLI

**What you can look up here**

- The use and execution examples of each command, and the common options

**Where to find details**

- See the [[specdojo:waza-guide|Waza Guide]] for the overall flow of the CLI.
```

[reference-content.schema.yaml](../schemas/v1/reference-content.schema.yaml) is the SSOT for the machine validation of the English name, the introduction blocks, and the prohibition of horizontal rules; validate with the check of the Frontmatter and the body structure in `Validation` of the [[specdojo:document-metadata-standard|Document Metadata Standard]].

## 5. Structure of the body

There is no uniform section structure for references. Organize the headings and tables in units that make the subject matter easy to look up.

- Use the polite Japanese “desu/masu” style as the default writing style. Treat a reference, like a guide, as an explanatory document for readers and keep its style uniform; do not mix it with the “de aru” style within one reference. For the line of the English name and the writing style, follow [[specdojo:document-metadata-standard|Document language and substitutions]] in a document in a language other than Japanese.
- Include in a list table at least the identifier or name of each item, and its meaning or use.
- When you cover several similar items, show the viewpoints needed for comparison in the same columns.
- When there are many items to refer to, divide the headings by subject area so that readers can search by the headings alone.

## 6. Prohibited content

- Do not add values or rules that exist only in the reference (e.g. adding to a comparison table an allowed value that is not in the schema. It can no longer be compared with the authoritative source, so update the authoritative source first if the value is needed).
- Do not copy the background, decision criteria, or procedures that a guide covers; place only a link to that guide (e.g. restating the numbered procedure in a guide. Only one of them is updated, and they become inconsistent).
- Do not include a static copy of a generated file without stating its generation source or the responsibility for updates (e.g. pasting the output list of a command without writing where it came from. Readers cannot check whether it is the latest).
- Do not omit any of the three introduction blocks, change the label names, or change the order (because readers can no longer find the scope and the references in the same place).
- Do not use a horizontal rule (such as `---`) as a section separator in the body (because headings represent the breaks between topics).

## 7. Updating and managing the authoritative sources

- When you change a convention, schema, or public interface of the CLI that serves as an authoritative source, revise the corresponding reference in the same change.
- When you add, move, or rename a reference, update all of the following. Follow `Rules for changing and replacing IDs` in the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]] for the renaming procedure.
  - Link sources: The links in the documents that refer to the target reference
  - Document index: Regenerate it with `specdojo build --only index`
  - VitePress sidebar (only in the SpecDojo repository itself): The entries under “References” in `packages/docs-site/.vitepress/sidebar-config.ts`
- When you retire a reference, do not delete it directly; follow `Revising and retiring documents and managing life cycle changes` in the [[specdojo:document-metadata-standard|Document Metadata Standard]].
