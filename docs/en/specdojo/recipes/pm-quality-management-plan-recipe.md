---
specdojo:
  id: specdojo:pm-quality-management-plan-recipe
  type: recipe
  status: draft
  rulebook: specdojo:pm-quality-management-plan-rulebook
  sample: specdojo:pm-quality-management-plan-sample
  translated_from:
    locale: ja
    source_hash: 73a227207c9acfbc12972a8ea8ce47eaea07a0f01c4acd91c794e3ec2b401dca
    date: "2026-12-23"
---

# Quality Management Plan Recipe

This recipe shows how to bring user value and deliverable quality together into a small number of quality gates and a flow of corrective action.

## 1. How to use this recipe

- Inherit the user value in the success criteria (Why), define the state in which each gate passes (What), and protect it with reviews, corrective action, and reassessment (How). Trace each gate by its condition IDs and by where its evidence is recorded (Trace).

## 2. Information to collect

| Item              | Information to collect                                                     | Where to get it        |
| ----------------- | -------------------------------------------------------------------------- | ---------------------- |
| Value to protect  | Which condition ID assesses which change for whom                          | Success criteria       |
| Milestones        | Before which decisions to check, and when application starts and ends      | Management plan        |
| What is published | What is published, and where personal or nonpublic information is mixed in | Confirmation with `PO` |
| Evidence          | Where to keep the records of trials, inspections, cost, and work time      | Confirmation with `QE` |
| Responsibility    | Who compares, who decides, and who takes corrective action                 | RACI                   |

## 3. Overall procedure

1. Write the quality policy and scope of application first. Unless the value to protect is decided, the number of gates cannot be decided.
2. Make a quality gate only of the points that are needed before a decision.
3. Write the reviews to finish before each gate, and their evidence.
4. Write the nonconformities and corrective action.
5. Last, write the revision triggers and unresolved matters. The points you could not decide along the way gather here.

## 4. Writing each section

### 4.1. Quality policy and scope of application

- Questions: Which change for users is the value quality? Which matters of value, exceptions, and publication do humans finally decide?
- Tips: Do not copy the thresholds of the success criteria; replace them with references. If the end date is not decided, ask for the event that ends the application.

### 4.2. Quality gates

- Questions: Which decision would go wrong without the gate? How is insufficient evidence handled?
- Tips: Do not settle for “free” as the cost; ask about cash expenditure and work time separately.

### 4.3. Reviews and evidence

- Questions: Who checks which target version? What shows that every item to be published has been checked?
- Tips: If the storage location is not decided, do not write a provisional path; move it to the unresolved matters.

### 4.4. Nonconformities and corrective action

- Questions: Which nonconformities stop work or publication? What is checked again after corrective action?
- Tips: Limit the categories to those that stop different gates.

### 4.5. Revision triggers and unresolved matters

- Questions: What has to change for the pass criteria to be revised? Which assessments are on hold while a matter is undecided?
- Tips: To each unresolved matter, add the conditions to revise once it is decided.

## 5. Going deeper

1. Check the condition ID that each gate protects, and remove gates without a counterpart.
2. Add user value to any gate that is closed by technical verification alone.
3. Remove indicators that are not used in any assessment.

## 6. Good and bad examples

| Viewpoint         | Good example                                                       | Bad example                      |
| ----------------- | ------------------------------------------------------------------ | -------------------------------- |
| Value quality     | Users can complete the main operations                             | Lint succeeds                    |
| Cost              | Assess expenditure and additional work time separately             | Low cost because it is free      |
| Corrective action | Correct what the unmet ID refers to, and reassess at the same gate | Check that there are no problems |

## 7. Viewpoints

| Viewpoint                   | What to check                                                                  |
| --------------------------- | ------------------------------------------------------------------------------ |
| Responsibility to decide    | Whether decisions on value, exceptions, or publication are left to an AI Agent |
| Suitability for publication | Whether personal or nonpublic information remains in what is published         |

## 8. Final checks

- From each gate, you can trace the value to protect, the pass criteria, and where the evidence is recorded.
