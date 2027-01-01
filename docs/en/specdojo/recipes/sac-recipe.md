---
specdojo:
  id: specdojo:sac-recipe
  type: recipe
  status: draft
  rulebook: specdojo:sac-rulebook
  sample: specdojo:sac-sample
  translated_from:
    locale: ja
    source_hash: 86980754fa439d1231afb581e1d74977e6b42195c11611776fd69835a659485b
    date: "2027-01-02"
---

# System Acceptance Criteria (SAC) Recipe

This recipe shows how to extract the system pass criteria for functions, non-functional aspects, failures, and migration from non-functional requirements (NFR), business acceptance criteria (BAC), and project acceptance criteria that have already been decided, and work them out into system acceptance criteria (`sac-<term>`, with the H1 `# System Acceptance Criteria: <acceptance target>`).

## 1. How to use this recipe

- SAC inherits the purpose to be guaranteed (Why) from the higher-level requirements, defines the exit criteria of the whole system (What), and works them out into premises, operations, observable expected results, and assessment methods (How). Basis requirement IDs and acceptance criterion IDs make them traceable down to the lower-level contract list and tests (Trace).
- Prepare “Information to collect”, and then write the 3 sections “Overview”, “Acceptance criteria”, and “Notes / future issues” in the order of “Overall procedure”.
- Use one file for one acceptance target (such as performance, failure recovery, permissions and audit, or initial migration), and do not decide new thresholds or needs in the SAC.

## 2. Information to collect

| Item                                 | Information to collect                                                                                      | Where to get it                                                          |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Range of the pass                    | Which functions, non-functional aspects, failures, and migration are covered by one pass-or-fail judgment   | NFR, BAC, project acceptance criteria                                    |
| Basis requirements                   | Requirement IDs and the decided criteria (state, threshold, unit, and when to check)                        | NFR, BAC, project acceptance criteria                                    |
| Test conditions                      | Environment, load, data volume, and how failures are caused                                                 | NFR, assumptions about operations                                        |
| Where to observe                     | The states, outputs, comparison results, test reports, and monitored values from which pass or fail is read | NFR, BAC, assumptions about operations (the testing policy if it exists) |
| Undecided criteria                   | Criteria and premises that are not decided, and whether each is waiting for confirmation or for a decision  | Unresolved matters of the basis requirements, notes from confirmation    |
| Boundary with neighboring acceptance | The range left to the conditions that must hold for business scenarios (BAC) and to other SACs              | BAC, other SACs                                                          |

## 3. Overall procedure

1. Write the exit criteria, the scope, and what is out of scope in the overview. If the document grows too large, split it, for example by category, and point to the higher-level SAC with `part_of` in the lower-level documents.
2. Make the basis requirements match `based_on` in the frontmatter (within the range of `depends_on` in the catalog), and assign unique acceptance criterion IDs. Do not renumber existing IDs in a revision, so that the references from the lower-level contract list (`cbt-contracts`) and tests are kept. If there are 2 or more criteria, place a mapping table in the overview (a single one may be a bullet list). The basis is the authoritative source for the criteria; do not redefine them.
3. For each acceptance criterion, write the expected results first. Decide the observation points and the criteria (such as the finalized state or output, the value and unit, the recovery time (RTO) and the range of loss (RPO), and the match in the comparison of a migration), and then work backward to the premises and the operation.
4. In the assessment method, write where to observe and the boundary between pass and fail, and check that another person can reach the same pass-or-fail judgment from the same records.
5. Leave undecided criteria and premises in “Notes / future issues”. For an item that is not judged for the time being, do not place an acceptance criterion, and show it as out of scope in the overview. For an item judged with a provisional value, state explicitly that the value is provisional, and keep it in the acceptance criteria.
6. Revisit the document to confirm that each basis requirement corresponds to an acceptance criterion or to an out-of-scope item with a reason, and that no threshold or need without a basis has been added.

## 4. Writing each section

### 4.1. Overview

Questions:

- If this acceptance passes, which range of the whole system can be said to be acceptable?
- Does it take on what should be decided by the conditions that must hold for business scenarios (BAC) or by a neighboring SAC?

Tips:

- Instead of “performance is sufficient”, name the target operations and range and the basis requirements, and state the exit criteria clearly in 1 to 3 sentences.
- Keep “Criterion used for the assessment” in the mapping table to a summary; the basis in `based_on` is the authoritative source for the definition.

### 4.2. Acceptance criteria

Questions:

- Do the premises and the operation determine a single observable expected result?
- Can the boundary between pass and fail be stated with observable facts (a value and its unit, a finalized state or output, the range of detection and recovery, or a comparison result) and where to observe them?

Tips:

- Make one criterion one coherent requirement, give it a heading, and provide all of `Premises`, `Operation`, `Expected results`, and `Assessment method`. When only the conditions or inputs change in repetition, replace `Expected results` with a `Case list` table.
- Choose the observation points by category (states and outputs for functions; test reports and monitored values for non-functional aspects; detection records, stopping range, RTO, and RPO for failures; comparison results of the numbers of records and totals for migration).
- Do not judge only by the average. For a value that is only recorded, state explicitly that it is not used for the pass-or-fail judgment.

### 4.3. Notes / future issues

Questions:

- Is an undecided item waiting for facts or measurements to be confirmed (`_TODO_`), for a decision on a criterion or policy (`_UNDECIDED_`), or is it a provisional value (`_ASSUMPTION_`)?
- For a matter waiting for a decision and a provisional value, who decides it, and before or after which occurrence?
- Which acceptance criterion does it affect? Until it is decided, is that criterion excluded from the assessment (out of scope or on hold), or judged with a provisional value?

Tips:

- For an item without information for the decision, do not force an acceptance criterion; make it out of scope, and leave the condition for adding it.
- Write “None” if nothing is unresolved. When a matter is decided, correct the basis requirement first, then reflect it in the body and remove the `_TODO_`, `_UNDECIDED_`, or `_ASSUMPTION_` label.
- A test that has not been carried out yet is not an unresolved matter. Do not add a marker; write the test used for the assessment.

## 5. Going deeper

Look for claims without a counterpart in the following order.

1. Trace from the basis requirements in `based_on`, and look for requirements that appear neither in the acceptance criteria nor in what is out of scope.
2. Trace from the expected results of the acceptance criteria, and look for thresholds and needs without a basis.
3. List where the assessment methods observe, and check that the tests and the migration comparison actually leave those records.
4. Look for conditions under which the pass-or-fail judgment varies when the load, data volume, environment, or failure conditions in the premises are changed.

## 6. Good and bad examples

| Viewpoint        | Good example                                                                                                                                                    | Bad example                                                   |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Range            | At the peak time, the response of the checkout finalization is within the criterion, and the number of checkouts sent matches the sales records                 | The performance of the system is sufficient                   |
| Expected results | For 10 minutes at a load of 100 RPS, the P95 of the response time is within 500ms (or what was sent matches what was recorded)                                  | It works even under load                                      |
| Assessment       | Passes if the P95 value in the test report is within 500ms (P99 is only recorded)                                                                               | It is working without problems                                |
| Basis            | The basis requirements are the authoritative source for thresholds and needs, and a summary of the assessment criteria is mapped to them                        | The writer decides new thresholds or needs                    |
| Undecided        | Leaves with `_UNDECIDED_` the open question, the affected IDs, whether it uses a provisional value or is excluded from the assessment, and who decides and when | Performance will be considered in the future                  |
| Boundary         | Leaves the conditions that must hold for business scenarios to BAC, and covers the pass criteria of the whole system in SAC                                     | Restates the conditions that must hold for business scenarios |

## 7. Viewpoints

| Viewpoint               | What to check                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Verifiability           | Whether another person can reach the same single pass-or-fail judgment from the premises, the operation, and where to observe                           |
| Basis                   | Whether the criteria and needs match the requirements in `based_on`, and no new threshold or need has been added                                        |
| Responsibility boundary | Whether the conditions that must hold for business scenarios (BAC), or the detailed procedures and execution results of lower-level tests, are mixed in |
| Level of abstraction    | Whether implementation-dependent details, such as physical tables, SQL, implementation class names, and click procedures on screens, are written        |

## 8. Final checks

- The basis in the body matches `based_on` in the frontmatter, and the referenced IDs resolve (check this with the validation of the repository, such as the frontmatter check in the `Validation` section of the [[specdojo:document-metadata-standard|Document Metadata Standard]], and do not include lint itself in the acceptance criteria).
- The exit criteria and the mapping table in the overview can be traced to the acceptance criterion IDs and the basis, and existing IDs have not been renumbered in a revision.
- Undecided values are not written in the expected results as if they were decided, and provisional values are explicitly stated to be provisional and mapped to `_UNDECIDED_` or `_ASSUMPTION_` in “Notes / future issues”, with who decides and when. No `_TODO_` remains.
- The state in which the criteria can be agreed on is distinguished from a track record of having run the tests and passed.
