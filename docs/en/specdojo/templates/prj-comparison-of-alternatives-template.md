---
specdojo:
  id: specdojo:prj-comparison-of-alternatives-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:prj-comparison-of-alternatives
      type: project
      status: draft
      rulebook: specdojo:prj-comparison-of-alternatives-rulebook
      based_on:
        - _PROJECT_ID_:prj-scope
        - _PROJECT_ID_:prj-issues-and-approach
        - _PROJECT_ID_:prj-assumptions-constraints-dependencies
      supersedes: []
  translated_from:
    locale: ja
    source_hash: b1cccf6dadf8c2c9736ac76d46a8c33441257373408468ca057bd149b38ceba3
    date: "2026-12-23"
---

# Comparison of Alternatives: _PROJECT_NAME_

_TODO_: Describe in one or two sentences the purpose of comparing several alternatives that solve the issues of the target project, and of making adoption, trial, non-adoption, and the revision triggers explainable.

## 1. Comparison purpose and premises

_TODO_: Describe what this comparison decides and does not decide. Add decision IDs only when more than one decision is needed, and show the order of deciding from the higher-level solution method to the product or implementation method.

| Decision ID | Comparison layer                                  | What to decide | What not to decide |
| ----------- | ------------------------------------------------- | -------------- | ------------------ |
| D-01        | _TODO_ (e.g. business and system solution method) | _TODO_         | _TODO_             |

Basis materials:

- `_PROJECT_ID_:prj-scope`: _TODO_ (range and boundary of the comparison)
- `_PROJECT_ID_:prj-issues-and-approach`: _TODO_ (issues, necessary capabilities, and evaluation conditions)
- `_PROJECT_ID_:prj-assumptions-constraints-dependencies`: _TODO_ (conditions that must hold, external dependencies, and responsibility for decisions)

Premises:

- _TODO_: Premise 1 observed in the comparison
- _TODO_: Premise 2 observed in the comparison

Do not decide candidate names first; define categories with different paths to solving the issue, and the selection criteria.

| Decision ID | Candidate category                                                             | Criterion for including a candidate |
| ----------- | ------------------------------------------------------------------------------ | ----------------------------------- |
| D-01        | _TODO_ (e.g. non-system, general-purpose tool, existing product, custom build) | _TODO_                              |

_TODO_: List the materials used to select the candidates. If you have not checked market share or similar data, do not assert that a candidate is “representative of the market” or “standard”.

## 2. Alternatives compared

### 2.1. D-01: _COMPARISON_LAYER_

_TODO_: Describe at least two alternatives that can solve the same issue, each of which can explain a path to achieving the purpose even on its own. Choose the categories relevant to the case from improvement of the current operation, general-purpose tools, existing products, custom builds, and so on.

| Alternative ID | Alternative | Category | Path to solving the issue | Main components | Scope  |
| -------------- | ----------- | -------- | ------------------------- | --------------- | ------ |
| ALT-01         | _TODO_      | _TODO_   | _TODO_                    | _TODO_          | _TODO_ |
| ALT-02         | _TODO_      | _TODO_   | _TODO_                    | _TODO_          | _TODO_ |

_TODO_: Add a subsection in the same format only when there is a decision in another layer, such as when specific products have to be compared after the buy / build decision. Do not add development strategy or work management that is unrelated to the business issues.

## 3. Evaluation axes and evaluation criteria

_TODO_: Fill in the same axes, assessment boundaries, and direction for all candidates in the same layer. When you omit an axis, write the name of the viewpoint and the reason; when you merge one, write where it is merged and the assessment condition.

| Evaluation axis                  | Weight | Assessment criterion | Issue or constraint as the basis |
| -------------------------------- | ------ | -------------------- | -------------------------------- |
| Effect                           | _TODO_ | _TODO_               | _TODO_                           |
| Cost                             | _TODO_ | _TODO_               | _TODO_                           |
| Period                           | _TODO_ | _TODO_               | _TODO_                           |
| Risk                             | _TODO_ | _TODO_               | _TODO_                           |
| Business fit                     | _TODO_ | _TODO_               | _TODO_                           |
| Technical feasibility            | _TODO_ | _TODO_               | _TODO_                           |
| Data migration and reversibility | _TODO_ | _TODO_               | _TODO_                           |
| Operability and maintainability  | _TODO_ | _TODO_               | _TODO_                           |

_TODO_: Describe the evaluation notation (e.g. `High` / `Middle` / `Low`), the use of not assessed when something is unconfirmed, the direction favorable to adoption, and the weights and aggregation method.

## 4. Comparison results and rationale for adoption

### 4.1. D-01: _COMPARISON_LAYER_

| Alternative ID | Effect | Cost   | Period | Risk   | Business fit | Technical feasibility | Data migration and reversibility | Operability and maintainability | Overall evaluation | Assessment |
| -------------- | ------ | ------ | ------ | ------ | ------------ | --------------------- | -------------------------------- | ------------------------------- | ------------------ | ---------- |
| ALT-01         | _TODO_ | _TODO_ | _TODO_ | _TODO_ | _TODO_       | _TODO_                | _TODO_                           | _TODO_                          | _TODO_             | _TODO_     |
| ALT-02         | _TODO_ | _TODO_ | _TODO_ | _TODO_ | _TODO_       | _TODO_                | _TODO_                           | _TODO_                          | _TODO_             | _TODO_     |

_TODO_: Describe, without repetition, the adopted alternative, the elements partly adopted, the reasons for non-adoption, and the re-evaluation conditions.

### 4.2. Technical feasibility and impact

| Alternative ID or decision ID | Technical feasibility and external dependencies | Authoritative source, migration, handling when use stops, and follow-up work |
| ----------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------- |
| ALT-01                        | _TODO_                                          | _TODO_                                                                       |
| ALT-02                        | _TODO_                                          | _TODO_                                                                       |

### 4.3. Completion conditions of the comparison trial

_TODO_: Fill this in when a comparison trial is carried out. If it is not carried out, say so.

- Input and scope: _TODO_
- Measurement items and completion conditions: _TODO_
- Assessment of adoption or withdrawal, and where to record: _TODO_

## 5. Risks and trade-offs

| Category and target (decision or alternative ID) | Description | Mitigation, owner, dependent work, and completion condition |
| ------------------------------------------------ | ----------- | ----------------------------------------------------------- |
| Trade-off: _TODO_                                | _TODO_      | _TODO_                                                      |
| Risk: _TODO_                                     | _TODO_      | _TODO_                                                      |

## 6. Decision and revision

- _TODO_: Briefly summarize adoption, comparison trial, and hold.
- _TODO_: Describe the final decision maker as a responsible human role, and keep AI Agents to supporting the comparative analysis.
- _TODO_: Describe the re-evaluation triggers at the level of the candidate category, and do not make them conditions for automatically adopting a specific product.
- _TODO_: Describe where to record policy changes, evaluation results, the range of impact, and the methods of data migration and withdrawal.
- _TODO_: Divide risks, issues, change requests, and undecided matters among their respective management records, and describe the owner role, where each is transferred, and the responsibility for consequential updates to subsequent deliverables and the schedule.
