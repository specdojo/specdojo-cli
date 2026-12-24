---
specdojo:
  id: specdojo:recipe-authoring-standard
  type: standard
  status: draft
  translated_from:
    locale: ja
    source_hash: 5f9506f1d24f45e34da30988c6aa7ec88470c15af46777a5325062d4286f9e18
    date: "2026-12-24"
---

# Recipe Authoring Standard

This standard defines the section structure, writing rules, Frontmatter conventions, prohibited content, and maintenance rules that each `*-recipe.md` directly under `docs/ja/specdojo/recipes/` and under `docs/ja/specdojo/recipes/<authority>/` must follow.

## 1. Scope of application

- Target: All `*-recipe.md` directly under `docs/ja/specdojo/recipes/` and under `docs/ja/specdojo/recipes/<authority>/`
- Purpose: Unify the section structure and writing quality of recipes, so that writers can create good content reproducibly
- Position: A recipe covers how to improve the quality of content rather than how to establish the validity of a deliverable. The corresponding rulebook directly under `docs/ja/specdojo/rulebooks/` or under `docs/ja/specdojo/rulebooks/<authority>/` is the authoritative source for the structure, required items, and prohibited content of the deliverable; do not redefine its list of conventions in the recipe
- File name and ID rules: Follow `local-id of kata documents` in the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]], and use `<subject>-recipe.md` as the file name

## 2. Principles for heading levels and section numbers

- Use `#` only for the title. Start sections from `##`.
- Number sections consecutively from 1 without skipping, and add `.` at the end (e.g. `## 1.`, followed by `## 2.`. Do not use a heading without a number such as `## How to use this recipe`, or omit the `.`).
- Refer to a section by its title (e.g. `Writing each section`), not by its number alone (such as `§4` / `Section 4`).
- Place the **English name (1 line)** directly under the title, and the **purpose and overview (1 to 3 sentences)** directly under it. In a document in a language other than Japanese, follow [[specdojo:document-metadata-standard|Document language and substitutions]].

## 3. Frontmatter conventions

The [[specdojo:document-metadata-standard|Document Metadata Standard]] is the authoritative source for the common principles, and [recipe-frontmatter.schema.yaml](../../../specdojo/schemas/v1/recipe-frontmatter.schema.yaml) is the authoritative source for the permitted fields, the constraints on values, and the machine validation.

| Field      | Required | Description                                                                                                                                 |
| ---------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`       | Yes      | A unique ID in the form `specdojo:<subject>-recipe` for a bundled recipe, and `<authority>:<subject>-recipe` for a recipe created by a user |
| `type`     | Yes      | Always `recipe`                                                                                                                             |
| `status`   | Yes      | `draft` / `ready` / `deprecated`                                                                                                            |
| `rulebook` | Yes      | The full ID of the rulebook that is the authoritative source for the structure (`none` only when there is no applicable rulebook)           |
| `sample`   | Optional | The full ID of the sample to refer to for the level of detail and the writing style                                                         |

## 4. Standard section structure (`*-recipe.md`)

As a rule, use the following section structure. Unnecessary sections may be omitted, but stating the reason for the omission is recommended.

| Section number | Section title          | Required | Description                                                                                                                    |
| -------------- | ---------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 1              | How to use this recipe | Yes      | Show the order in which to use this recipe and how to proceed with checking                                                    |
| 2              | Information to collect | Yes      | Show in a table the input information to collect as short notes before starting                                                |
| 3              | Overall procedure      | Yes      | Show the steps to completion with numbers                                                                                      |
| 4              | Writing each section   | Yes      | Show, for each section, the questions, tips for being concrete, and good examples / examples to avoid                          |
| 5              | Going deeper           | Optional | Show the order for making the content more concrete when it is shallow                                                         |
| 6              | Good and bad examples  | Yes      | Contrast good examples and bad examples for each viewpoint                                                                     |
| 7              | Review viewpoints      | Yes      | Show in a table the viewpoints to check after creation                                                                         |
| 8              | Final checks           | Yes      | Final check items for consistency and suitability for publication that can be assessed only from what is written in the recipe |

## 5. Writing guidance

- Show the relationship with the rulebook / sample only with `rulebook` / `sample` in the frontmatter. Do not place references to the rulebook / sample in the body (wikilinks, or instructions to compare such as “it follows the content structure of the rulebook” and “the level of detail is about the same as the sample”). In recipe-guided execution, only the recipe is loaded, so references in the body become instructions that cannot be carried out.
- So that the deliverable can be put together from the recipe alone, show the section structure of the deliverable in the recipe’s own words in “Overall procedure” and “Writing each section”.
- In the writing of each section, place the questions that the writer must answer, and do not end with abstractions.
- Contrast good and bad examples from the same viewpoint, and make it possible to assess what separates good from bad.
- Present one or more sets of columns of a recommended table (e.g. viewpoint, what to check, good example, bad example).
- Write undecided matters, tentative placements, and drafting instructions in the body with the common labels in italics (follow `Context markers` in the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the notation and for reflecting and recording them). Write `_TODO_` / `_UNDECIDED_` / `_ASSUMPTION_` alone or followed by a colon and an explanation; write only `_CONTEXT_:` with a colon at the beginning of a paragraph.
  - `_TODO_`: A matter that a human or generative AI needs to check, add to, or correct later
  - `_UNDECIDED_`: A matter that is undecided because the decision has not been made, not because information is lacking
  - `_ASSUMPTION_`: A premise or hypothesis tentatively placed at this point
  - `_CONTEXT_:`: An instruction for drafting
- Write a link when the file exists, and put the name in backquotes as a placeholder when it does not.

### 5.1. Common principles of Why, What, How, and Trace

Treat Why, What, How, and Trace not as a fixed order of sections, but as the logical skeleton that supports the main claims and decisions in the deliverable. Place the necessary elements in the existing sections, tables, and fields of the deliverable; adding the four elements as headings is not required.

| Element | Meaning                                                                                                          | Assessment criteria when writing                                                                                                   |
| ------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Why     | The issue to solve, the value to protect, and the reason the decision is necessary                               | Readers can explain “why it is dealt with”, and the impact of not dealing with it or the value aimed for                           |
| What    | The outcome, state, condition, range, or decided matter that answers the Why                                     | It can be assessed whether it has been achieved, agreed on, or selected, and it makes sense without presupposing a specific means  |
| How     | The policy, division of responsibilities, procedure, or method for realizing, maintaining, or assessing the What | The corresponding What is clear, and details beyond the responsibility of the deliverable are delegated to subsequent deliverables |
| Trace   | Identification and references for checking later how the Why, What, and How correspond to the basis and evidence | The main claims can be traced by an ID, the same row, a reference, a mapping table, or a permitted field                           |

Why explains the necessity of the What, and What defines the boundary that the How must satisfy. Trace is not an element that adds independent explanations; it makes it possible to verify the correspondence of Why → What → How, and its basis and the results of decisions. Even when you started writing from a detailed How, check the corresponding What and Why, and delete a means that has nothing to correspond to.

### 5.2. How to apply them to a recipe

- In “How to use this recipe”, show in vocabulary specific to the deliverable the Why that the deliverable inherits, the What it defines, the How it may deal with, and the Trace it uses. Do not duplicate the definitions of the common principles.
- In “Information to collect” and “Writing each section”, place questions that make concrete which Why each main What answers, and which What each How supports.
- Make “Going deeper” an order for finding an isolated What, a How without a basis, and claims that cannot be traced, not for adding means.
- In “Review viewpoints” or “Final checks”, place items that check the correspondences and delegation boundaries specific to the deliverable.
- You do not need to restate all four elements in the deliverable. Reuse by reference elements such as a Why whose authoritative source is a higher-level deliverable, and write only the elements that this deliverable is responsible for updating.

### 5.3. How to express them in each deliverable format

| Format                     | How to apply                                                                                                                                                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Markdown body              | Write them distributed over the existing sections and questions. When main claims are far apart, connect them with a document ID, an item ID, or a short mapping table.                                                                               |
| Register in table form     | Treat one row as one item to manage, and connect the row ID, the reason and impact, the target and condition, the response, and the basis and evidence with columns or references. Do not duplicate the same explanation in multiple rows.            |
| YAML / JSON                | Connect them with IDs, reference fields, and keys between array elements permitted by the schema. Do not add keys outside the schema for Why, What, and How; delegate detailed explanations to the higher-level document that has the responsibility. |
| Execution results and logs | Use the done criteria of the plan as the basis for the Why / What, and make it possible to trace the work performed, the validation results, the decisions, and what was changed in the same result or with stable references.                        |

For deliverables whose format or schema has no explanatory text, such as YAML that defines only identification information, generated files, and mechanical indexes, stating the four elements explicitly is not required. The recipe requires only permitted references and consistency with downstream use, and delegates explanations to their authoritative source. Do not edit generated files directly; maintain the correspondence in their generation source.

### 5.4. Anti-patterns

| Anti-pattern                                           | Assessment                                                                                                                                                       |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Adding the four elements as fixed sections             | Sections of `Why`, `What`, `How`, and `Trace` are added regardless of the existing responsibility and format of the deliverable                                  |
| The means becomes the end                              | There is only a How, such as introducing a tool, holding a meeting, or creating a document, and the corresponding value or issue and outcome cannot be explained |
| Duplicating the same Why in each deliverable           | Although the higher-level deliverable can be referred to, the background and purpose are rephrased and made authoritative in multiple deliverables               |
| Mixing the levels of detail of What and How            | Outcomes and conditions are lined up in the same unit of management with implementation classes, detailed APIs, the procedure for running a meeting, and so on   |
| Duplicating explanations for the sake of Trace         | Content that can be connected with an ID or a reference is restated in another section or row only to show the correspondence                                    |
| Leaving claims and means that have nothing to trace to | A main What is not tied to a Why, or the What that a How supports cannot be identified                                                                           |

## 6. Enriching the content (preventing thin documents)

- Place at least three concrete items (bullet points, table entries, or questions) in each required section.
- Do not use ambiguous words (such as sufficient, appropriate, and no problem) without a basis or assessment conditions; write conditions that can be judged.
- In at least one section (such as “Writing each section”), show how to write each section of the target deliverable.
- In a section that deals with numerical targets, go as far as the measurement method and the timing of the assessment.
- Do not write implementation-dependent details (full SQL, concrete class names, and detailed API design) in the body of a recipe.

## 7. Prohibited content

Follow `Scope of application`, `Principles for heading levels and section numbers`, `Writing guidance`, and `Enriching the content (preventing thin documents)` for the conventions on responsibility boundaries, headings, how to refer, and the level of detail. In addition, the following specific prohibitions apply.

- Do not duplicate the procedure for constructing the Frontmatter of a deliverable in the body of a recipe (the procedure for constructing it from `frontmatter_template` of the template; the authoritative source is `Frontmatter template for generated files (frontmatter_template)` in the [[specdojo:document-metadata-standard|Document Metadata Standard]]) (to prevent divergence through duplicate maintenance).
- Do not place a table of the division of roles among the types rulebook / recipe / sample / template in the body of a recipe (because the [[specdojo:kata-guide|Kata Guide]] covers when to use each of the four types of kata).
- Do not add your own labels other than the common labels shown in `Writing guidance` while they are undefined in the common rules (because readers and tools would interpret them differently).

## 8. Maintenance rules

- When the content structure of the corresponding rulebook changes, update the writing of each section in the recipe to follow it.
- Place a large enumeration of cases and actual data in the target deliverable, not in the recipe. The recipe defines “how to make it”.
- Align tables with the `SpecDojo: Format Markdown Table` command as necessary.
