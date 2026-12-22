---
specdojo:
  id: specdojo:prj-issues-and-approach-recipe
  type: recipe
  status: draft
  rulebook: specdojo:prj-issues-and-approach-rulebook
  sample: specdojo:prj-issues-and-approach-sample
  translated_from:
    locale: ja
    source_hash: 8d3062e8577cebf1f45a5238489d658996d95d292b727481da999bbd230673db
    date: "2026-12-23"
---

# Project Issues and Approach Recipe

This recipe shows how to finish the project issues and approach so that stakeholders can agree on what the issues are, which of them to solve, and the policy for solving them.

## 1. How to use this recipe

- This document inherits the intended value of the overview (Why), defines the priority issues and the adopted policy (What), and describes the candidate approaches, the reasons for the adoption decisions, and the mitigation (How). Use issue IDs and approach IDs to make each issue traceable to its causes, candidates, and adoption decision (Trace). Do not write the design of methods or implementation details.
- Prepare “Information to collect” as notes first, and then write in the order of “Overall procedure”.
- When you finish writing, reread the document with “Viewpoints”, and check it with “Final checks”.

## 2. Information to collect

| Item                                     | Information to collect                                                                | Where to get it                                                      |
| ---------------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Intended value                           | Whose business value to move closer to, and what gets worse if nothing is done        | Project overview                                                     |
| Troubling situations                     | What is actually happening to users or in operation (not solutions)                   | Interviews with users and those in charge of operation; observations |
| Boundaries and conditions that must hold | What is in and out of scope, and the premises and constraints to observe              | Scope; assumptions, constraints, and dependencies                    |
| Clues to causes                          | Confirmed facts, and what is still at the stage of a guess                            | Observation records, existing deliverables, and interviews           |
| Order of the basis for decisions         | In which order effect, cost, period, burden, and so on are given importance this time | Confirmation with the approver                                       |

## 3. Overall procedure

1. Write the issues first, and assign issue IDs. Because the causes and candidates refer to the issue IDs, the other sections cannot be written unless this is decided.
2. Write the causes for each issue, separating facts and hypotheses.
3. List at least two candidate approaches, and add whether they are alternative or complementary, and the issues addressed.
4. Write the adopted approach and rationale along the order of the basis for decisions.
5. Only when needed, write the trade-offs and risks, the next decisions and tasks, and the revision and change management. If there is nothing to write, do not include them.
6. Last, write the introduction directly under the H1 (the purpose, the approver and user roles, and what is and is not being agreed). When you write it after the adopted policy is decided, it does not merely reword the body.

## 4. Writing each section

### 4.1. Issues

Questions:

- What situations actually trouble users or operation?
- If nothing is done, who is in trouble, and in which business value?

Tips:

- When you start writing “There is no ...”, you are anticipating a solution, so ask again what is happening because it is missing.
- When you feel like copying the background from the overview, replace it with a reference to the overview, and write only the impact of the issues in this document.

### 4.2. Causes, including hypotheses

Questions:

- Why is the issue occurring?
- Is that a confirmed fact, or still a guess?

Tips:

- For each hypothesis, ask for what to look at to check it. A hypothesis without a way of checking it easily becomes the basis for an adoption decision without being verified.
- If you write only one cause for an issue, the candidates are easily narrowed down to one. Ask separately about information, decision criteria, procedures, and constraints.

### 4.3. Candidate approaches

Questions:

- Are the candidates alternatives that replace each other for the same decision, or complementary measures that handle different issues or causes?
- For which issues is each approach effective, and what is lost?

Tips:

- When only one approach comes up, ask “What would you do if you did not take this approach?” to draw out an alternative.
- When you start writing a detailed comparison between alternatives, leave only the open question that needs the comparison, and delegate the detailed comparison by evaluation axes to the comparison of alternatives (`prj-comparison-of-alternatives`).

### 4.4. Adopted approach and rationale

Questions:

- Which approaches are adopted, and what would be missing if each were adopted alone?
- On which basis for decisions was each approach that is not adopted ruled out?

Tips:

- Ask the approver for the order of the basis for decisions first. If you write without deciding the order, the reasons go back to “looks good”.
- For complementary measures, check that the issues and causes handled by each approach do not overlap. If they overlap, the approaches are alternatives.

### 4.5. Trade-offs and risks

Questions:

- As the price of adoption, what is given up or deferred?
- What failures may occur, and how are they mitigated?

Tips:

- Trade-offs are easy to find when you look for the points that are inferior on the basis for decisions used in the rationale for adoption.

### 4.6. Next decisions and tasks

Questions:

- What research, checks, and approvals are needed for the next decision, and who takes them on?
- What has to be decided for each to be complete, and by when does it have to be decided?

Tips:

- Fewer items are missed when you pick them up from the open questions on which an adoption decision was put on hold, and from the ways of checking the hypotheses.

### 4.7. Revision and change management

Questions:

- What change would cause the agreement in this document to be revised?
- What is checked at that time, and what is the response?

Tips:

- Asking “What is revised if this is disproved?” for each hypothesis about the causes decides triggers and responses in pairs.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Check which intended value the impact of each issue falls under, and remove issues without a counterpart or question the value again.
2. Check that each cause is linked to an issue ID, and that each hypothesis has a way of checking it.
3. Check which issue or cause each candidate handles, and remove approaches that address none.
4. Check which basis for decisions the reason for each adoption decision rests on.
5. Change places where you wrote design details or decisions on adopting a specific technology back to references to subsequent deliverables.

## 6. Good and bad examples

| Viewpoint              | Good example                                                                                                                         | Bad example                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| Issue                  | Recording rules vary, and checks at handover take time                                                                               | There is no template                        |
| Cause                  | Fact: the format of entries differs by owner / Hypothesis: the common format is not widely known                                     | It somehow depends on individuals           |
| Candidate approach     | State that approaches A and B are alternatives for the same issue, and approach C addresses another cause as a complementary measure | Just standardize                            |
| Rationale for adoption | Approaches A and C are combined because they handle different causes, and either one alone is insufficient                           | Approach A is adopted because it looks good |

## 7. Viewpoints

| Viewpoint                             | What to check                                                                                                            |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Correspondence with business value    | Whether the issues and the adopted policy correspond to the intended value, users, and expected benefits                 |
| Stakeholders and usage situations     | Whether the approver, user roles, and matters to agree on can be read                                                    |
| Reproducibility of adoption decisions | Whether someone who reads it later can derive the same adoption decisions from the order of the basis for decisions      |
| Boundary of delegation                | Whether too much is written about design details, implementation details, or decisions on adopting a specific technology |

## 8. Final checks

- Each issue can be traced to its causes, candidates, and adoption decision by issue ID and approach ID.
- No hypothesis is written as a fact.
- The descriptions of issues, causes, and risks contain no information that can identify an individual or a specific organization, and no nonpublic observations.
- The document consists only of information that may be published, and the unresolved matters and range of impact that the human PO needs to decide whether it can be published can be read from _UNDECIDED_ or the next decisions and tasks.
