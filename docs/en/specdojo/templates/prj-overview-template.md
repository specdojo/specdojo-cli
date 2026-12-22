---
specdojo:
  id: specdojo:prj-overview-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:prj-overview
      type: project
      status: draft
      rulebook: specdojo:prj-overview-rulebook
      based_on: []
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 2f9d1474a0d76571ed9a05b6b44b0c01ae0b1bd90107df51e4d455b2dd258e73
    date: "2026-12-23"
---

# Project Overview: _PROJECT_NAME_

_TODO_: Define the target project or framework in one sentence that makes clear what it works through, whom it supports, and which state it achieves.

## 1. Background

_TODO_: Describe the current state and context.

_TODO_: Describe the problems that have surfaced, and their frequency, number of cases, and impact. For values based on a guess, add the basis and how they will be replaced.

| Problem   | Frequency and impact |
| --------- | -------------------- |
| _PROBLEM_ | _FREQUENCY_IMPACT_   |
| _PROBLEM_ | _FREQUENCY_IMPACT_   |

## 2. Necessity

_TODO_: Describe why it is addressed now, and what happens if the existing way of working continues.

_ASSUMPTION_: When a central hypothesis is set, describe in one sentence whose issue is addressed, with which intervention, and which change results, and divide it into value hypotheses with the time horizon in which each is checked.

1. _VALUE_HYPOTHESIS_ (checked in _TIME_AXIS_)
2. _VALUE_HYPOTHESIS_ (checked in _TIME_AXIS_)

## 3. Guiding principles

1. **_PRINCIPLE_NAME_**: _PRINCIPLE_DESCRIPTION_ _PRINCIPLE_MEANING_
2. **_PRINCIPLE_NAME_**: _PRINCIPLE_DESCRIPTION_ _PRINCIPLE_MEANING_

## 4. Intended outcomes

- _DESIRED_STATE_
- _DESIRED_STATE_

The detailed scope and what is out of scope are handled in `prj-scope`.

## 5. Expected benefits

_TODO_: Describe that the target values are initial hypotheses, the baseline and assessment timing, and how the contribution is checked in relation to external factors. The finalized success assessment is managed in `prj-success-criteria-and-acceptance-criteria`.

<!-- The indicators for each time horizon are optional. For a time horizon that is not set, delete the heading and table together, and describe the reason for the omission or another assessment timing in the body of the expected benefits. -->

### 5.1. Initial-release indicators

_TODO_: Describe who tries which usage situations before the initial release, and what is assessed.

| Viewpoint   | Indicator   | Target   | Measurement method   |
| ----------- | ----------- | -------- | -------------------- |
| _VIEWPOINT_ | _INDICATOR_ | _TARGET_ | _MEASUREMENT_METHOD_ |

### 5.2. Short-term indicators

_TODO_: Describe the assessment timing after publication or the start of operation, and what is assessed.

| Viewpoint   | Indicator   | Initial target   | Measurement method   |
| ----------- | ----------- | ---------------- | -------------------- |
| _VIEWPOINT_ | _INDICATOR_ | _INITIAL_TARGET_ | _MEASUREMENT_METHOD_ |

### 5.3. Medium- and long-term indicators

_TODO_: Describe the assessment timing, and which outcomes the contribution is checked for.

| Viewpoint   | Indicator   | Initial target   | Measurement method   |
| ----------- | ----------- | ---------------- | -------------------- |
| _VIEWPOINT_ | _INDICATOR_ | _INITIAL_TARGET_ | _MEASUREMENT_METHOD_ |

## 6. Premises

The premises that will not change in this project are as follows.

- _UNCHANGED_PREMISE_

For this project to be viable, it depends on the following conditions.

- _DEPENDENT_CONDITION_

Responsibility for decisions, the publication policy, and the selection policy are as follows.

_TODO_: When AI Agents are used in the business operations, describe their role and the boundary with human decisions.

- _HUMAN_DECISION_RESPONSIBILITY_
- _DISCLOSURE_POLICY_
- _SELECTION_POLICY_
- _UNDECIDED_: _UNDECIDED_ITEM_ is decided in or at _DECISION_DOCUMENT_OR_TIMING_.
