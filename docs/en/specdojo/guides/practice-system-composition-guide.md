---
specdojo:
  id: specdojo:practice-system-composition-guide
  type: guide
  status: draft
  based_on:
    - specdojo:specdojo-overview-guide
    - specdojo:docs-structure-guide
  translated_from:
    locale: ja
    source_hash: 18621fda77122c35722c78dc7e13daf00a5ccdbd8dd6594f06c99e7eba7e93e0
    date: "2026-12-26"
---

# Kata Composition Guide

This guide is the authoritative source for the composition of the eight types of kata, the role of each type, and how kata are tied to deliverables. See `The three concepts and their roles` in the [[specdojo:specdojo-philosophy|SpecDojo Philosophy]] for the definitions of the terms.

**Audience**

- Users who want to grasp the overall picture of kata, authors who design and maintain supporting documents, and agents

**What you will learn from this document**

- The roles of the eight types that make up kata, the relationships between the types, and how they are tied to deliverables (the resolution mechanism)

**What to read next**

- See the [[specdojo:approach-reference|approach Reference]] for how to refer to rulebook / recipe / sample / template according to `approach`.
- See the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the classification, life cycle, and location of documents.

## 1. What each guide covers and how kata are identified

The guides related to kata, Waza, and Ryu divide their coverage as follows.

| Authoritative source / guide                          | Coverage                                                                                                 |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| [[specdojo:specdojo-philosophy\|SpecDojo Philosophy]] | Definitions of the terms kata, application of kata, Waza, and Ryu                                        |
| [[specdojo:specdojo-overview-guide\|Overview Guide]]  | Overall picture of SpecDojo                                                                              |
| This guide                                            | Composition, roles, and relationships of the eight types of kata, and how they are tied to deliverables  |
| [[specdojo:kata-guide\|Kata Guide]]                   | When to use each of the four types when applying kata, and the conditions for creating and revising kata |
| [[specdojo:ryu-guide\|Ryu Guide]]                     | How to choose an `approach`, and applying approaches in maintenance and review                           |
| [[specdojo:approach-reference\|approach Reference]]   | List of the reference policy and corresponding template of each value of `approach`                      |
| [[specdojo:waza-guide\|Waza Guide]]                   | Overall picture of the CLI, and directions to the operation guide of each Waza                           |

Identify a kata document by attaching to its ID an authority that represents its owner (`specdojo:` for SpecDojo core). See `IDs of kata documents` in the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]] for the rules on authority and the location of files.

User repositories and variant packages use the same directory layout. However, the current CLI does not include in the ID index documents on the package side that have an authority other than `specdojo:`. Even if you move the kata of a user to a variant package, the moved documents cannot be resolved by ID.

## 2. Types and roles

Kata consist of the following eight types of documents. The types do not restate the same content; each answers a different question.

| Type       | Question it answers                                                      | How to use it                                                                     |
| ---------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| philosophy | Why are the conventions as they are, and on what basis should we decide? | Understand the policies and concepts that are the premises of the conventions     |
| standard   | What are the conventions that everything follows in common?              | Check common conventions such as metadata, naming, and document types             |
| rulebook   | What should be written in this deliverable?                              | Check the section structure, items, and writing rules specific to the deliverable |
| recipe     | With what steps and decisions should it be created?                      | Check how to proceed with creation and update                                     |
| template   | From what form should writing start?                                     | Use it as the skeleton of a new deliverable                                       |
| sample     | What does a completed description look like?                             | Refer to it as a concrete example of a description                                |
| guide      | How should the overall picture and the operations be understood?         | Understand several concepts or a series of operations                             |
| reference  | What is a particular item, command, or deliverable?                      | Refer to lists, comparisons, and values                                           |

A template is a skeleton in which the parts to be written are placed as placeholders such as `_TODO_`; its role differs from that of a sample, which is a completed example with the content filled in.

A sample is a completed example that stands as a deliverable, and unlike a template with `type: template`, it has the type of the deliverable it serves as an example of. The [[specdojo:document-metadata-standard|Document Metadata Standard]] is the authoritative source for the principles of `type` and of identifying samples.

`reference` here is a document type. Treat it as a role separate from the documents that an exec plan uses as its basis when applying kata.

## 3. Relationships between types and how they are tied to deliverables

The types are related to one another, and are tied to deliverables as follows. philosophy is the premise of standard and rulebook, and recipe / sample / template correspond to a rulebook, which is the axis.

```mermaid
flowchart TB
  PHIL["philosophy<br/>Policies and concepts that are the premises of the conventions"]
  STD["standard<br/>Common conventions (such as metadata and naming)"]
  RB["rulebook<br/>Structure and required items of each deliverable type"]
  RC["recipe<br/>Creation steps"]
  TPL["template<br/>Skeleton"]
  SMP["sample<br/>Completed example"]
  DEL["Deliverable<br/>(deliverables[] entry in dct-&lt;domain&gt;.yaml)"]

  PHIL --> STD
  PHIL --> RB
  STD --> RB
  DEL -->|Declared in the rulebook field| RB
  RB -->|Declared in frontmatter| RC
  RB -->|Declared in frontmatter| SMP
  RB -->|Declared in frontmatter| TPL
```

| Type of kata               | How it is tied to deliverables                                                                                                                                                         | Example                                     |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| philosophy                 | Policies and concepts that standard / rulebook take as premises. Not tied directly to individual deliverables                                                                          | specdojo:needs-to-implementation-philosophy |
| standard                   | Conventions that all deliverables and all rulebooks follow in common. Not tied directly to individual deliverables                                                                     | specdojo:document-metadata-standard         |
| rulebook                   | Declared in `deliverables[].rulebook` of the deliverable catalog                                                                                                                       | `rulebook: specdojo:prj-overview-rulebook`  |
| recipe / sample / template | Declared in the rulebook frontmatter. Use `undecided` when the need has not been judged, `not-needed` when it is not needed, and omit the field when it is needed but not yet in place | `sample: specdojo:dct-sample`               |
| guide / reference          | Cross-cutting documents not tied to individual deliverables                                                                                                                            | This guide itself                           |

The rulebook frontmatter is the authoritative source for whether `recipe` / `sample` / `template` are needed and where they are located, and the deliverable catalog holds only the declaration of `rulebook`. Kata are not applied to deliverables with `kind: generated`; this is derived from `kind`, not from individual declarations.

`deliverable scaffold` follows the `rulebook` of the deliverable, and resolves the skeleton from the document ID that `template` in its frontmatter declares. The `local_id` of the deliverable does not need to match the template file name, and several deliverables of the same rulebook family can share one template. For `template: not-needed`, `template: undecided`, and an omitted field, no template is applied, and it falls back to a minimal skeleton built from the catalog information.

## 4. Reference from the npm package and eject

By default, the rulebook / standard / recipe / sample / template of SpecDojo core are referred to from those bundled in the npm package. Copy only the documents that need project-specific changes to the same relative path in the using repository with `specdojo kata eject --id <id>`, and override them while keeping the same full ID. See `Supplementary files of kata` in the [[specdojo:kata-guide|Kata Guide]] for the range that is copied. An ejected document always takes priority over the bundled version, so even if you update the package, its changes are not reflected automatically.

The index of document IDs resolves an ID in the following order of priority. In 2 and 3, the targets are the `specdojo:` documents in the directories of the five types above.

1. `docs/` of the using repository
2. The repository of SpecDojo itself declared in `repos` (working version)
3. The installed package whose location the SpecDojo CLI has identified

Within each of 1 to 3, it is an error if several files have the same ID (except for documents by language). When the same ID exists across 1 to 3, it is a normal override, and the document earlier in the order is adopted. An ID that does not exist anywhere remains unresolved. Check for duplicates with `specdojo build --only index`, and the differences between ejected documents and the package with `specdojo kata status`.

See `Conditions for creating and revising kata` in the [[specdojo:kata-guide|Kata Guide]] for the handling of the old location `docs/ja/kata/`. When the same ID exists in both the old and new locations, the resolution and listing of kata use the new location, but creating the index gives a duplicate ID error, so delete the old file.

`docs/ja/specdojo/` above is the location for the default language `ja`. See the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for switching the language (`kata_locale`) and the resolution order.
