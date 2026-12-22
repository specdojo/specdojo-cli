---
specdojo:
  id: specdojo:prj-scope-recipe
  type: recipe
  status: draft
  rulebook: specdojo:prj-scope-rulebook
  sample: specdojo:prj-scope-sample
  translated_from:
    locale: ja
    source_hash: 9c4c95d406c96f86b35280e45633ab7d9d321d14406d1fe1a093462cab87afd3
    date: "2026-12-23"
---

# Project Scope Recipe

This recipe shows how to finish a project scope so that stakeholders can agree on what is done this time and what is not.

## 1. How to use this recipe

- The scope inherits the purpose and expected benefits of the project overview (Why), defines the target business operations, target system, target period, and what is out of scope (What), and optionally decides the criteria for deciding boundaries and the change policy (How). Make each row traceable to the higher-level expected benefit and the reason for the boundary, and, after a change, to the change record as well (Trace).

## 2. Information to collect

| Item                            | Information to collect                                                                       | Where to get it                        |
| ------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------- |
| Purpose and expected benefits   | The reason for carrying out the project, and what gets worse if nothing is done              | Project overview                       |
| Users and usage situations      | Who uses it, and whose work or decisions change                                              | Project overview, users                |
| What is developed               | Systems, tools, authoritative data, and generated files to create, change, or operate        | Existing structure, responsible party  |
| End of the period               | The date or event that decides the end of the initial scope                                  | Schedule, accountable approver         |
| Candidates to exclude           | What is not done, the reason, and the condition for reconsidering it                         | Confirmation with stakeholders         |
| Candidates you are unsure about | Items on which opinions differed about including or excluding them, and how that was decided | Notes from the process of confirmation |

## 3. Overall procedure

1. Write out the candidates for what is out of scope first. Once what to exclude is decided, the range of the target business operations narrows and becomes easier to write.
2. Write the target business operations in units of the work and decisions of users.
3. List the target system, limited to what supports the target business operations.
4. In the target period, separate the initial scope from continuous improvement.
5. In out of scope, write the candidates from step 1 with the reason and the condition for reconsideration.
6. If candidates you are unsure about remain, write the criteria for deciding boundaries. If you have agreed on how changes are decided, write the scope change policy. Both are optional sections; omit them if there is nothing to write.

## 4. Writing each section

### 4.1. Target business operations

Questions:

- If it is in scope, whose work or decisions change, and which ones?
- What do you want to bring to a state in which it can be operated and managed, not only created?

Tips:

- When you start writing function names, ask users what they do with that function, and rephrase it in the words of the work.
- When you feel like copying the background or expected benefits from the overview, do not copy them; replace them with a reference to the overview.

### 4.2. Target system

Questions:

- Which tools, authoritative data, and generated files does the project develop or change?
- For external services, how much of setup, connection, and use does the project take on?

Tips:

- When business functions, the documentation system, and supporting tools are mixed, the level of detail easily becomes uneven. After you list them, revisit whether they are items of the same size.
- For generated files, asking about the authoritative source they are generated from and whether they may be edited directly decides the responsibility boundary.
- When the names of screens, APIs, or DBs come up, that is a matter of design, so do not write them.

### 4.3. Target period

Questions:

- On which date, or on what event, does the initial scope end?
- Is there any continuous improvement included in the scope this time?

Tips:

- When no date comes up, ask in terms of an event, such as “until the first publication”. If it is not decided, leave _UNDECIDED_ and add when it will be decided.

### 4.4. Out of scope

Questions:

- What is not done this time, and why is it excluded?
- When will items whose exclusion causes trouble for some users be reconsidered?

Tips:

- “Consider it if necessary” does not make it out of scope. State definitely that it is not included, and add the condition for reconsideration.
- Ask stakeholders to pick up items that are easily misunderstood as “included” unless you write them.

### 4.5. Criteria for deciding boundaries (optional)

Questions:

- When you are unsure whether to include or exclude something, what has priority?
- When you are pulled along by an individual request or a specific technology, what do you base the decision on?

Tips:

- When you write them from the reasons actually used to decide on the candidates you were unsure about, they become principles that can also be used for later change decisions.

### 4.6. Scope change policy (optional)

Questions:

- Who proposes a change? Where is it proposed? Who decides it?
- When something is added before the initial release, what is excluded or deferred?
- Under which ID, and where, was a change adopted along the way recorded?

Tips:

- Do not stop at “The stakeholders consult each other”; ask who decides, and where the reason for the decision is kept.
- When you adopt a change, first keep the reason and the content before and after the change where changes are recorded, next correct the sections from the target business operations to out of scope to the content after the change, and last write the ID of the change in the “Where to record” row.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Check which expected benefit in the overview each row of the target business operations responds to, and remove rows without a counterpart or move them to out of scope.
2. Check which target business operation each row of the target system supports.
3. Check that each row of out of scope has a reason for the exclusion and a condition for reconsideration.
4. Move places where you wrote detailed success assessment or acceptance criteria to `prj-success-criteria-and-acceptance-criteria`, places where you wrote premises, constraints, or dependencies to `prj-assumptions-constraints-dependencies`, and places where you wrote issues and approaches to `prj-issues-and-approach`. Move details of design and implementation to the specification and design documents of the product.

## 6. Good and bad examples

| Viewpoint                  | Good example                                                                                                                                          | Bad example                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Target business operations | A state in which sales, inventory, and outstanding credit balances can be checked even when someone other than the shop representative minds the shop | Improve sales management             |
| Target system              | Separate sales entry, management data, and generated reports, and show the boundaries of editing and responsibility                                   | Mix screen names, APIs, and DBs      |
| Target period              | The scope runs from the initial release until the check of continued recording 2 weeks later                                                          | Publish as soon as possible          |
| Out of scope               | E-commerce is out of scope because continued recording of over-the-counter sales has priority, and it is considered in the next phase                 | Consider e-commerce too if necessary |
| Deciding boundaries        | Give priority to business operations used every day, and handle advanced analysis after recording is stable                                           | Include whatever looks convenient    |

## 7. Viewpoints

| Viewpoint               | What to check                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Business value          | Whether the target business operations correspond to the expected benefits in the overview, and the impact on users can be read |
| System boundary         | Whether the responsibilities of tools, authoritative data, generated files, and external services can be distinguished          |
| Agreement on boundaries | Whether stakeholders can decide from this document alone whether to include or exclude the candidates they are unsure about     |

## 8. Final checks

- Each row of the target business operations and the target system can be traced to an expected benefit in the overview and the reason for the boundary. Rows that were changed can also be traced to the change record.
- An undecided period has _UNDECIDED_ and when it will be decided.
- Only when you wrote the criteria for deciding boundaries or the scope change policy, check that there are principles usable for later decisions and a person who decides.
- No details of acceptance criteria, design, or implementation are written.
- No personal information, information that cannot be published, or confidential information is included.
