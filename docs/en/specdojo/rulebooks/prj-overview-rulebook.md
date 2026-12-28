---
specdojo:
  id: specdojo:prj-overview-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: markdown
  recipe: specdojo:prj-overview-recipe
  sample:
    - specdojo:prj-overview-sample
    - specdojo:kinuya-accounting-prj-overview-sample
  template: specdojo:prj-overview-template
  translated_from:
    locale: ja
    source_hash: d6807f78b59842069ef01e05157e35c4d7523268d1d34edd9f290b02d6f0c74c
    date: "2026-12-28"
---

# Project Overview Rulebook

This rulebook defines the rules for describing a **project overview** in a consistent format.
It sets a level of detail that lets stakeholders agree in a short time on what to do, why, and with which principles to proceed.

## 1. General policy

- The target of these rules is the **project overview** (sharing of the background, necessity, guiding principles, and intended outcomes).
- The purpose is to align the premises for the decision to initiate the project and for creating subsequent deliverables.
- Describe the background, necessity, guiding principles, intended outcomes, expected benefits, and premises at an overview level.
- The detailed scope, authorization and approval, success assessment and acceptance criteria, design, implementation, and test design are out of the scope of this document. Follow “Division of responsibilities with the project charter and success criteria” for where they are delegated.
- Avoid vague expressions (examples: “appropriately”, “as much as possible”, and “sufficiently”), and use expressions that can be agreed on.
- When you set a numerical target, state explicitly the measurement method, the assessment timing, and whether it is an initial hypothesis or a finalized target.

## 2. Position in the documentation

This document (`prj-overview`) is the concept and overview document from which the stakeholder register (`prj-stakeholder-register`) and the project charter (`prj-charter`) start. See the [[specdojo:track-design-guide|Track Design Guide]] for the position of the launch track that handles this document, and the [[specdojo:deliverables-reference|Deliverables Reference]] for the list of deliverables handled at launch.

## 3. File naming and IDs

### 3.1. Recommended location

- Place it in a folder for each project, such as `docs/ja/projects/<project-id>/`.
- Use `020-project-definition/` as the section directory under it (follow [[specdojo:docs-structure-guide]] for the structure).
- In the section directory, you may create subdirectories and place related materials about the background and purpose of the project (such as diagrams and reference materials).

### 3.2. Recommended document ID

When you add metadata (frontmatter), the ID must be unique.

- Recommended: `<project-id>:prj-overview`
  - Example: `prj-0001:prj-overview`
- In YAML frontmatter, quote IDs that contain a colon as needed.

### 3.3. Recommended filename

The recommended filename is `prj-overview.md`. For a Japanese name, use `プロジェクト概要.md`.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field        | Value                                                                                                    | Required | Description                                                                                                                                                                                                                |
| ------------ | -------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`       | `project`                                                                                                | Yes      | Fixed to `project`                                                                                                                                                                                                         |
| `rulebook`   | `specdojo:prj-overview-rulebook`                                                                         | Yes      | Declares the ID of this rulebook                                                                                                                                                                                           |
| `based_on`   | Existing management policies, institutional materials, and past `decision` items in the project register | Optional | List only when there is something referred to directly as the basis                                                                                                                                                        |
| `supersedes` | ID of the old document                                                                                   | Optional | Replacement relationship. Only when the central hypothesis or the intended outcomes are rebuilt from the ground up, create a new document, specify the ID of the old document, and change the old document to `deprecated` |

## 5. Content requirements

The template is the authoritative source for the heading order, tables, and the skeleton of entry fields. The purpose of each section and whether it is required or optional are as follows.

| Section                          | Required | Purpose                                                                                                                       |
| -------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Opening sentence                 | Yes      | Define the target project or framework in one sentence                                                                        |
| Background                       | Yes      | Show the current state, context, and structural problems                                                                      |
| Necessity                        | Yes      | Show why it is addressed now, and the issues if nothing is done                                                               |
| Guiding principles               | Yes      | Show the principles of how to proceed and the basis for decisions                                                             |
| Intended outcomes                | Yes      | Show the outcomes to develop and provide, the target users, and the areas of application                                      |
| Expected benefits                | Yes      | Show the benefits, indicators, initial hypotheses, and measurement methods for each time horizon                              |
| Initial-release indicators       | Optional | The value and the conditions that must hold, checked before provision starts, such as by a trial with representative users    |
| Short-term indicators            | Optional | Use, adoption, reuse, and direct improvement of user issues after provision starts                                            |
| Medium- and long-term indicators | Optional | Outcomes of the business or activity, and wider effects such as continuity, opportunities for participation, and transparency |
| Premises                         | Yes      | Show the conditions depended on, constraints, what will not change, and premises for application                              |

## 6. Writing guidance

### 6.1. Common

- As a rule, use bullets and only the necessary tables under each heading.
- Do not mix “facts / observations” with “guesses / hypotheses” (when they are mixed, distinguish them with labels).
- State explicitly that what is undecided is undecided, so that readers know what to decide next.
- Because this document is an overview, keep content that is detailed in subsequent documents to a summary, and show the document name as needed.

### 6.2. Opening sentence

- Directly under the H1, explain the target project or framework in one sentence.
- Use a level of detail that makes clear what it works through, whom it supports, and what it achieves.
- Do not list detailed benefits, indicators, or implementation methods in the opening sentence.

### 6.3. Background

- Write what is happening (the current state) separately from what the trouble is (the problems).
- Recommended: Add specific examples (frequency, number of cases, and impact) to facts.

### 6.4. Necessity

- Make the reason to act now clear, such as a deadline, a regulation or contract, competition, a failure, or dependence on individuals.
- Explain why the existing way of working is not enough for the possibilities and issues described in the background.
- When you list problems, use a level of detail that leads to “Guiding principles” and “Intended outcomes” that follow.
- When the hypothesis on which the project rests can be expressed in one sentence, state as the central hypothesis whose issue is addressed, with which intervention, and which change results. Do not assert a hypothesis as a fact, and break it down into two to four value hypotheses as needed.

### 6.5. Guiding principles

- Describe the design philosophy and the basis for decisions of the project, narrowed down to about two to five items.
- Include in each principle a name, a short explanation, and its meaning in the project.
- Make the principles the basis for decisions for making the central hypothesis and value hypotheses hold, and express them so that they can be revised in response to learning and verification results.
- Do not lean too much toward a specific development method, tool, or product, and use expressions that can be reused in subsequent documents.

### 6.6. Intended outcomes

- Describe the outcomes to develop and provide in bullets.
- Include the target users, areas of application, and the policy on publication and reuse as needed.

### 6.7. Expected benefits

- Separate the value that can be tried before the initial release, the short-term results of use after publication or the start of operation, and the medium- and long-term business and social outcomes.
- For each time horizon that is set, provide a measurement definition of the viewpoint, indicator, target, and measurement method. The measurement definition may be omitted only when that time horizon is not set. When it is omitted, write the reason for the omission or another assessment timing in the body of the expected benefits.
- When a target value cannot be decided, do not leave it blank or merely write “undecided”; write what is recorded and when it is assessed.
- When a central hypothesis is set, check that each value hypothesis has a way of checking it, in the initial verification or at a later time.
- For initial-release indicators, check whether the target users can complete the main usage situations, not only the completion rate of deliverables and functions.
- For short-term indicators, cover actual use, adoption, reuse, and direct improvement recognized by users.
- For medium- and long-term indicators, cover the business, operational, and social outcomes to which the project ultimately wants to contribute. When an outcome cannot be attributed to this project alone, describe it as a “contribution”.
- For numerical targets, state explicitly whether they are assessed at the time of the initial release, after operation starts, or after the baseline is determined.
- QCD may be used as a supporting indicator as needed, but do not substitute only the completion of deliverables, effort, or delivery dates for user value.
- For the name of the target column in the tables, use “Target” for initial-release indicators assessed by a trial, and “Initial target” for short-term indicators and medium- and long-term indicators set as hypotheses before the baseline is determined.

### 6.8. Premises

- Distinguish premises that will not change (example: the operating team structure does not change for the time being) from premises the project depends on (example: the cooperation of another department is needed).
- State explicitly matters such as human responsibility for decisions, the scope of application, the publication policy, and the selection policy at the time of use.
- When AI Agents are used in the business operations, state explicitly their role and the boundary with human decisions.

### 6.9. Division of responsibilities with the project charter and success criteria

This section is the authoritative source for the responsibility boundary with subsequent documents.

- In this document, center the description on the background, necessity, guiding principles, intended outcomes, and expected benefits.
- Manage authorization information, such as the approver, approval date, delegation of authority, approval route, and evidence link, in `prj-charter`.
- Manage the values for assessing success that are finalized and controlled, such as the acceptance criteria, definition of done, and GO / Not GO decision, in `prj-success-criteria-and-acceptance-criteria`, and keep this document to the expected benefits and initial hypotheses.
- Manage the detailed scope and what is out of scope in `prj-scope`.
- When the same information appears in both documents, do not duplicate the text; keep them consistent with a summary and a reference link.

### 6.10. Checking metadata and following up on revisions

- Place all the frontmatter fields under the `specdojo:` namespace.
- After you create or update the document, run the frontmatter and Markdown notation checks in the `Validation` section of the [[specdojo:document-metadata-standard|Document Metadata Standard]], and check that there are 0 errors. The frontmatter check also compares whether `type` matches the `deliverable_type` (`project`) of this rulebook.
- Make a revision of the hypotheses, expected benefits, or premises a revision of the same document. Follow “Document revision and retirement, and life cycle change management” in the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the procedure and the role codes in charge; the PO takes on the decision to replace a document, and the PM takes on filing the consequential updates.
- When the content of this document changes because of a change along the way, correct the text to the content after the change, and do not include the history or a list of changes. Keep the record of the change where “Scope change policy” in the [[specdojo:prj-scope-rulebook|Project Scope Rulebook]] specifies.
- When you revise this document, check that the summaries and references in `prj-stakeholder-register`, `prj-charter`, `prj-scope`, and `prj-success-criteria-and-acceptance-criteria`, which refer to it, do not contradict the revised content.
- When you revise the content requirements or the time horizons of the expected benefits in this rulebook, update `prj-overview-template`, `prj-overview-sample`, `prj-overview-recipe`, and the `prj-overview` of existing projects that follow this rulebook accordingly.

## 7. Prohibited content

| Prohibited content                                                                                               | Reason                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Design details (such as DB design and API design)                                                                | They are delegated to the product specifications and design documents                                                                               |
| Vague expressions such as “roughly” or “appropriately”                                                           | They cannot be agreed on or verified                                                                                                                |
| Numerical targets without a basis                                                                                | They cause wrong expectations and serious trouble                                                                                                   |
| Treating only the number of deliverables, the number of functions, or the work completion rate as business value | The change that occurs for users and the business cannot be assessed                                                                                |
| Replacing medium- and long-term business and social outcomes with only the short-term number of uses             | It trivializes the ultimate purpose of the project                                                                                                  |
| Detailed management of authorization, acceptance criteria, or the GO / Not GO decision                           | To prevent overlapping responsibilities (handled where “Division of responsibilities with the project charter and success criteria” delegates them) |
| Information unsuitable for publication, such as personal names and contact details                               | Use in a public repository is assumed                                                                                                               |
