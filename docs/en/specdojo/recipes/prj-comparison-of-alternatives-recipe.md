---
specdojo:
  id: specdojo:prj-comparison-of-alternatives-recipe
  type: recipe
  status: draft
  rulebook: specdojo:prj-comparison-of-alternatives-rulebook
  sample: specdojo:prj-comparison-of-alternatives-sample
  translated_from:
    locale: ja
    source_hash: df3422588c173554b80d1990ef78fd4e53c4bd24b14b928b217975b06f28de80
    date: "2026-12-23"
---

# Comparison of Alternatives Recipe

This recipe shows how to finish a comparison of alternatives so that the reasons for adoption and non-adoption and the revision triggers can be reproduced later.

## 1. How to use this recipe

- The comparison of alternatives inherits the issues and necessary capabilities of the issues and approach (Why), defines what to decide and the evaluation conditions for each decision ID (What), and shows the candidates, whether to adopt them, and the mitigation (How). Make each adoption decision traceable by decision ID, alternative ID, and issue ID (Trace).
- Prepare “Information to collect” as notes first, and then write in the order of “Overall procedure”.
- When you finish writing, reread the document with “Viewpoints”, and check it with “Final checks”.

## 2. Information to collect

Do not write the comparison table from the start; collect the following in short notes.

| Item                                  | Information to collect                                                                                                       | Where to get it                                              |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Issues and necessary capabilities     | IDs of the issues to solve, and the capabilities needed to solve them (separate from the means)                              | Issues and approach                                          |
| Scope and exclusions                  | The range included in the comparison, the minimum viable range given priority at first, and what is out of scope             | Scope                                                        |
| Constraints and external dependencies | Constraints of budget, period, devices, existing assets, and responsibility for decisions                                    | Assumptions, constraints, and dependencies                   |
| What to decide and the order          | Decisions made first, and decisions whose necessity changes with their result                                                | Confirmation with the final decision maker                   |
| Candidates and basis for selection    | The current method, direct external competitors, and their responsibilities, storage locations, and possibility of migration | Official materials, and confirmation with the owners on site |
| Measurable values                     | Actual measurements usable as assessment boundaries, such as operation time, number of missed entries, and cost              | Records of current operation, and trials                     |

## 3. Overall procedure

1. In the comparison purpose and premises, decide the decision IDs and the decision order first. Unless the higher-level decisions (solution method, buy / build) are made, you cannot decide whether products have to be compared.
2. Define the candidate categories and selection criteria, and then look for the alternatives to compare. If you start from specific names, only the products you know are lined up.
3. Fix the evaluation axes and evaluation criteria before evaluating the candidates. If you choose the axes after seeing the candidates, they become axes that suit the conclusion.
4. Write the comparison results and rationale for adoption, and add the technical feasibility and impact and the done criteria of the comparison trial.
5. In the risks and trade-offs, write the disadvantages of the adopted alternative and their mitigation.
6. In the decision and revision, write a summary of the adoption decision, the final decision maker, the re-evaluation triggers, and where to record.
7. Last, write the opening sentences directly under the H1. When you write them after the adoption decision is made, they do not merely reword the body.

## 4. Writing each section

### 4.1. Comparison purpose and premises

Questions:

- Which decision does this comparison support, and what does it not decide?
- When there is more than one decision, which is made first, and what is carried over to the later ones?

Tips:

- Asking the final decision maker “What will you decide next when this comparison is finished?” separates the order of decisions and what is not decided at one time.
- When you feel like copying the text of the issues or scope, replace it with references to the issues and approach and the scope.

### 4.2. Alternatives compared

Questions:

- Is each alternative a complete set that solves the same issue even on its own?
- Did you include strong external alternatives that have a different basis from the current plan and may not be adopted?

Tips:

- A common mistake is to end up only rearranging the alternatives in the preceding documents. Look for at least one for each category (such as non-system, general-purpose tool, existing product, and custom build).
- When you feel like splitting parts used in combination, such as screens, data, and tools, into separate alternatives, put them together into one complete alternative that includes the business operation.
- Do not call a candidate “representative” or “standard” when you have not investigated its market share; write that it is a comparison candidate.

### 4.3. Evaluation axes and evaluation criteria

Questions:

- Which issue ID or constraint does each evaluation axis come from?
- Can you state the boundaries of `High` / `Middle` / `Low` by measured values or observable states?

Tips:

- When you omit an axis or merge it into another, record the viewpoint name and reason for omission, and the destination axis and assessment condition for a merger, at that point. If you give as the reason that it is written in another section, whether the omission is valid cannot be checked.
- For axes where “lower is better” (such as cost and period), write the favorable direction in the assessment criterion column.
- Leave an axis whose value cannot be checked as not assessed, and move the work of checking it to the comparison trial.

### 4.4. Comparison results and rationale for adoption

Questions:

- On which evaluation axes is the adopted alternative better than the others?
- When a comparison trial is carried out, are the same input, measurement items, done criteria, and withdrawal criteria decided?

Tips:

- A common mistake is to write the rationale for adoption twice, in the paragraph after the table and in the summary of the decision. Write the reason only once, in the comparison results, and refer to it elsewhere.
- When adopting a product or service, ask the owner about the authoritative source of the data, the migration method, and how to take the data out when use stops, and write them.

### 4.5. Risks and trade-offs

Questions:

- What range is deferred by the adoption? What burden is accepted? What options are lost?
- Who carries out the mitigation, and what do they check to finish it?

Tips:

- Do not stop the mitigation at “be careful” or “check”; ask as far as who carries it out and how completion is assessed (such as zero differences).
- Write only names of plans and ledgers whose existence you have confirmed in the basis materials. When you cannot confirm it, use the words of a mechanism already confirmed, such as “the later quality check”.

### 4.6. Decision and revision

Questions:

- Can you state the current adoption decision in one sentence for each decision ID?
- Which change in the period, measured values, or dependencies causes the comparison to be done again?

Tips:

- A common mistake is to make a re-evaluation trigger “Adopt a specific product when it comes out”. Reword it as a condition at the level of the candidate category.
- Keep AI Agents to supporting the comparative analysis, and do not put them in the field for the final decision maker.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Check which issue ID or constraint each evaluation axis is linked to, and remove axes that are not linked.
2. Check from the evaluation of which axis the assessment of each alternative is derived, and find reasons for adoption that do not appear in the axes.
3. For each mitigation, check which risk it controls and how completion is assessed.
4. For each re-evaluation trigger, check which assessment it overturns.
5. Change places where you wrote too much of the detailed design or product specifications back to references to subsequent deliverables.

## 6. Good and bad examples

| Viewpoint           | Good example                                                                                                             | Bad example                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Alternatives        | Compare improvement of paper-based operation, an existing service, and a custom build as solutions                       | Line up screens, data, and development tools as separate alternatives, and adopt all of them |
| Comparison layer    | Decide on buy / build first, and compare products only when needed                                                       | Score a sales management method and a development task management tool in the same table     |
| Omission of an axis | “Risk is merged into business fit, and is assessed by whether records are kept during a loss of communication”           | “Risk is not evaluated because it is written in another section”                             |
| Trial               | Try the same records of sales and sales on credit with two candidates, and measure the operation time and missed entries | Introduce it, and then judge whether it seems easy to use                                    |
| Revision trigger    | Reconsider the adopted alternative if missed entries exceed the allowed value in the two-week trial                      | Revise if necessary                                                                          |

## 7. Viewpoints

| Viewpoint                              | What to check                                                                                                                                                   |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Correspondence with the issues         | Whether the comparison purpose and evaluation axes agree with the issues and range in the issues and approach and the scope                                     |
| Fairness of the candidates             | Whether strong external alternatives are investigated for each category, going beyond a restatement of the alternatives in the preceding documents              |
| Reproducibility of the assessment      | Whether a third party can reach the same assessment with the same assessment boundaries                                                                         |
| Authoritative source and reversibility | When a product or service is adopted, whether the authoritative source of the data and the method of withdrawal can be read                                     |
| Boundary of delegation                 | Whether the detailed design and product specifications are left to subsequent deliverables, and only the differences that affect the adoption decision are kept |

## 8. Final checks

- The assessment of each alternative is derived from the evaluation on the evaluation axes, and each evaluation axis can be traced to an issue ID or constraint.
- For each evaluation axis omitted or merged, the reason, or where it is merged and the assessment condition, is written.
- No unconfirmed value is given a high evaluation as if it were confirmed.
- No AI Agent is made the final decision maker.
- There are no personal names, personal contact details, or organizational information that cannot be published, and role names and group names are used.
