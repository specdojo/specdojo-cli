---
specdojo:
  id: specdojo:civic-tech-starter-guide
  type: guide
  status: draft
  based_on:
    - specdojo:kata-guide
    - specdojo:ryu-guide
  translated_from:
    locale: ja
    source_hash: 8aef6da91700ed1ca8d2a81dd3e7029ca589af4f2d005cadda6d0db2d9cbf9fb
    date: "2026-12-24"
---

# Civic Tech Starter Guide

This guide shows small civic tech teams with limited funding and few specialists the five kata to use first (the starter kata set), and what to leave in writing, and in which order, to reduce “comprehension debt”. It covers both building something new and starting from a system that is already running.

**Audience**

- Everyone on a small civic tech team, including affected people, citizens, and members of community groups (people who do not write programs are included)
- Facilitators and developers who are starting to use SpecDojo on such a team

**What you will learn from this document**

- What comprehension debt is, and why kata can reduce it
- The set of kata to use first, and when to add other kata later
- How to have an agent create documents that follow the kata while people check them and decide
- The order in which to leave things in writing, for building something new and for starting from an existing system
- How to use the markers for content that has not been checked (`_ASSUMPTION_` and `_UNDECIDED_`)

**What to read next**

- See the [[specdojo:kata-guide|Kata Guide]] for when to use each of the four types of kata (rulebook, recipe, sample, and template).
- See the [[specdojo:register-operation-guide|Register Operation Guide]] for how to record decisions and things to do.
- See the [[specdojo:orchestrator-operation-guide|Orchestrator Operation Guide]] for how to work with the orchestrator in conversation.

**Terms used in this document**

| Term                           | Meaning                                                                                                                                                       | Details                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Register                       | A ledger in which things to do, things decided, and things to ask are written down one by one. Each has its own document (a ticket)                           | [[specdojo:register-operation-guide\|Register Operation Guide]]         |
| todo                           | One thing to do. It ends when its done criteria are met                                                                                                       | [[specdojo:register-operation-guide\|Register Operation Guide]]         |
| decision                       | One thing decided. It records what was chosen and why                                                                                                         | [[specdojo:register-operation-guide\|Register Operation Guide]]         |
| question                       | One thing to ask whose answer is not known yet. When the answer comes, link it to a decision or todo                                                          | [[specdojo:register-operation-guide\|Register Operation Guide]]         |
| Filing                         | Writing a thing to do, a thing decided, or a thing to ask into the register as a new item                                                                     | [[specdojo:register-operation-guide\|Register Operation Guide]]         |
| Done criteria                  | The conditions under which you can say the todo is “done”. A person checks them at filing, and checks the result against them at the end                      | [[specdojo:register-operation-guide\|Register Operation Guide]]         |
| review                         | The stage in which a person reads and checks what was created. If it needs fixes, add them to the done criteria and run it again                              | [[specdojo:register-operation-guide\|Register Operation Guide]]         |
| close                          | Finishing checking and ending the item. A person gives the instruction                                                                                        | [[specdojo:register-operation-guide\|Register Operation Guide]]         |
| Register item ID               | `PJR-` followed by four alphanumeric characters (assigned at filing; the IDs and paths in this guide are examples). Used to refer to the item in conversation | [[specdojo:register-operation-guide\|Register Operation Guide]]         |
| epic                           | A container that groups several todos so that you can see their progress (the work itself is in the child todos). Not needed at first                         | [[specdojo:register-operation-guide\|Register Operation Guide]]         |
| `exec run`                     | The SpecDojo command that has an agent carry out a todo in the register. The orchestrator uses it                                                             | [[specdojo:command-reference\|CLI Command Reference]]                   |
| `ready`                        | The status that shows a document has been finalized. Only people can instruct it; an agent cannot set it                                                      | [[specdojo:document-metadata-standard\|Document Metadata Standard]]     |
| Kata                           | A set of rules and examples for what to write and in what form (such as a rulebook). SpecDojo provides them, and the team does not rewrite them               | [[specdojo:kata-guide\|Kata Guide]]                                     |
| Document that follows the kata | A document that the team actually creates and keeps, based on the kata (such as the overview or the functions index)                                          | [[specdojo:kata-guide\|Kata Guide]]                                     |
| rulebook                       | The rules that define “what to write and in what form” for one kind of document. An agent relies on it when creating the document                             | [[specdojo:kata-guide\|Kata Guide]]                                     |
| agent                          | An AI that actually creates documents and programs. It writes following the rules, and people check the result                                                | [[specdojo:exec-operation-guide\|exec Operation Guide]]                 |
| Orchestrator                   | A conversational AI that talks with the user, takes requests, and moves filing and agent execution forward                                                    | [[specdojo:orchestrator-operation-guide\|Orchestrator Operation Guide]] |

## 1. Comprehension debt and kata

“Comprehension debt” is a state in which future understanding, change, and handoff take extra effort because the background, intent, and premises of what was built or decided were not sufficiently shared, recorded, or updated ([[specdojo:specdojo-philosophy|SpecDojo Philosophy]] is the authoritative source for the definition). For example, if “what it is for and why it was done this way” remains only in someone's head, nobody can take over when that person leaves. In a small group whose members change, it is common that you cannot ask the previous person in charge. The faster AI writes programs, the faster the parts nobody can explain grow.

Kata are rules and examples for “what to write and in what form”. If there are documents that follow the kata, people and AI who come later can find the content in the same place without asking those who came before. This guide reduces comprehension debt in the following four stages.

| Stage                  | What to do                                                                                                 |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| Reconstruction         | An agent writes documents that follow the kata from existing programs and fragmentary records              |
| Verification status    | The agent marks the parts of that content that are guesses, to set them apart                              |
| Confirmation by people | Affected people or people with experience check the guesses and determine what is correct                  |
| Recording              | From here on, have each “why” recorded in the register at the moment it is decided, so that it is not lost |

The verification status and confirmation stages are there to prevent AI from filling in, with guesses, the “why” that cannot be recovered from a program, and those guesses from getting mixed with facts (see `What is comprehension debt?` in the [[specdojo:specdojo-philosophy|SpecDojo Philosophy]]).

## 2. The starter kata set

At first, use only the following five kata, which even people who do not write programs can talk about or check. “Order” in the table is the order for `Building something new` (see `Starting from an existing system (reconstruction)` for reconstruction). The size `small` of the deliverable catalog is the same set as these five kata.

| Order | Kata                        | What to leave in writing                                                                                                 | How people who do not write programs take part                                             | rulebook                                                                            |
| ----- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| 1     | Project overview            | Whose problem you solve, what the problem is, and what for                                                               | Talk about the problem and the purpose in their own words, and check what was written      | [[specdojo:prj-overview-rulebook\|Project Overview Rulebook]]                       |
| 2     | Project issues and approach | The causes of the problem, the approach for solving it, and what was not chosen                                          | Check whether the approach fits the actual situation                                       | [[specdojo:prj-issues-and-approach-rulebook\|Project Issues and Approach Rulebook]] |
| 3     | System functions index      | A list of what the system can do (functions), and which problem each one addresses                                       | Point out functions that are missing or not needed                                         | [[specdojo:sf-index-rulebook\|System Functions Index Rulebook]]                     |
| 4     | Business rules              | The rules of public programs and operations (conditions for calculations and decisions, and exceptions), and their basis | Check against source materials and experience whether the rules and exceptions are correct | [[specdojo:br-rulebook\|Business Rule Rulebook]]                                    |
| 5     | Project register            | Things decided (decision), things to do (todo), and things to ask (question)                                             | Talk about the reasons for what was decided, and agree to the decisions                    | [[specdojo:pjr-rulebook\|Project Register Rulebook]]                                |

The set is limited to these five for the following reasons.

- The project overview and the project issues and approach hold the “why” that cannot be recovered from a program. Writing them before people leave has the highest value, so they come first.
- The system functions index is the smallest document with which the people who build and the people who use can agree on “what it can do”. Add detailed specifications for each function later.
- Business rules are a document in which affected people and developers can check, in the same table, whether the calculations and decisions of public programs, which are common in civic tech, are correct. They take less writing than a business process specification, which describes the steps of the work, and are easy to reconstruct from an existing program, so they serve as the entry point to business specifications.
- Record decisions as decision items in the register, not in separate documents. The kata for a decision record (`dec`) is deprecated, because the register holds decisions, things to do, and questions together.

## 3. When to add other kata

Do not use the following kata at first. Do not add a kata solely because it might be needed in the future. When a problem that matches “When to add it” in the table actually occurs, ask the orchestrator to file them, one at a time.

| Kata                                                                                                         | When to add it                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [[specdojo:gl-rulebook\|Glossary]]                                                                           | People used the same word with different meanings and talked past each other                                                                             |
| [[specdojo:prj-stakeholder-register-rulebook\|Stakeholder Register]]                                         | More groups and people became involved, and it is no longer clear whom to ask about what                                                                 |
| [[specdojo:prj-scope-rulebook\|Project Scope]]                                                               | A mismatch such as “are we doing that too?” came up, and you need to write down the line between what is in scope and what is out of scope               |
| [[specdojo:prj-success-criteria-and-acceptance-criteria-rulebook\|Success Criteria and Acceptance Criteria]] | You need to explain to funders or partner organizations what counts as success                                                                           |
| [[specdojo:bps-rulebook\|Business Process Specification]]                                                    | The steps of the work span several people or stages, and the business rules table alone does not convey the flow                                         |
| [[specdojo:bac-rulebook\|Business Acceptance Criteria]]                                                      | You need to decide, before building, the conditions under which affected people judge that “we can use this”                                             |
| [[specdojo:sf-rulebook\|System Function Specification]]                                                      | For some function, the one row in the system functions index leaves the people who build it unsure about inputs, outputs, or exceptions                  |
| [[specdojo:uis-rulebook\|UI Specification]]                                                                  | There are more screens, and the people who use them and the people who build them understood the fields or behavior differently                          |
| [[specdojo:nfr-index-rulebook\|Non-Functional Requirements]]                                                 | Conditions for speed, safety, or ease of use became necessary, such as when you handle personal information or have users who are in trouble if it stops |
| [[specdojo:mm-rulebook\|Meeting Minutes]]                                                                    | You want to keep even how a decision was reached in a meeting. For the decision itself, a decision in the register is enough                             |

Consider the kata for testing (such as the contract list of Contract-Based Testing), migration, and operations after the program has grown and more than one person is building it.

## 4. What to leave in writing, and in which order

This section assumes that you have installed SpecDojo (`init`) and started the orchestrator (see `Installation and starting the orchestrator` in the [[specdojo:quick-start-guide|Quick Start Guide]] for the steps).

### 4.1. The basic flow

Have an agent create the documents that follow the kata, instead of writing them by hand. When you ask the orchestrator, the work proceeds as follows.

1. The user tells the orchestrator which document to create and what materials to use (notes from interviews, source materials on the public program, or the location of the program to examine). Because the materials are sent to an external AI service and may also remain in the repository, remove personal information such as names and contact details before handing them over.
2. The orchestrator files one todo in the register. The user checks the done criteria and approves the filing.
3. The orchestrator has an agent create the document with `exec run`. The agent writes following the rulebook of the kata, and adds `_ASSUMPTION_` to content for which it cannot show a basis and `_UNDECIDED_` to content that has not been decided.
4. A person reads and checks the result. If it needs fixes, have them added to the done criteria and the todo run again; if it is fine, instruct the orchestrator to close it.

Start by filing one todo, running it, checking the result, and closing it. See `Creating several documents together` for how to proceed when creating many documents at once.

People have the following four roles. Agents take on the writing.

| Role                | What to do                                                                                                                                                             |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Talk                | Tell the orchestrator, in your own words, about the problem, the purpose, the rules of the public program and the actual workplace, and what has happened so far       |
| Check               | Read the documents that the agent created, and check whether they match the facts and the actual situation                                                             |
| Decide              | Choose the approach, and give the instructions to close todos and epics and to finalize documents (`ready`). Only people finalize                                      |
| Resolve the markers | Check the content marked `_ASSUMPTION_` and have the marker removed; decide the content marked `_UNDECIDED_` in a decision of the register and have the marker removed |

### 4.2. Building something new

1. Affected people talk about the problem and the purpose, and you have an agent create the project overview. The affected people read and check it.
2. Have the project issues and approach created. Also talk about the approaches that were not chosen and why, and have them written in the document.
3. Have the system functions index created. The standard table has a column that maps each function to a business process specification. So add “show which problem each function addresses” to the done criteria, and have the mapping to business process specifications that do not exist yet left as provisional in the unresolved matters. People decide whether to leave out functions that address no problem.
4. Have the business rules created for the functions you are about to build. Hand over, as materials, the location of the source materials on the public program and the experience of affected people.
5. Each time you decide something or are unsure about something while building, tell the orchestrator and have it recorded in the register. Make what was decided a decision, and what cannot be decided yet a question.

The first item is, for example, a todo that creates the project overview in step 1.

```chat
You: We are building a reservation system for a children's cafeteria. First, I would like you to create the project overview. The material is the notes from last week's interviews (notes/hearing.md).

Orchestrator: I will file the todo “Create the project overview”. In the done criteria, I will write that the interview notes are the material, and that any “why” that is not in the notes gets `_ASSUMPTION_`. May I file it?

You: Yes, please.

Orchestrator: I filed todo PJR-AB12. I will have an agent create it with `exec run`. May I start?

You: Please start.

Orchestrator: PJR-AB12 has finished running and is now in review. The project overview has `_ASSUMPTION_` in two places. Please have the affected people check them, and tell me the results.

You: The first one was correct. As for the second, “the reason for limiting it to elementary school children”, it is because of the size of the venue. The person in charge of operations checked it, today. Please fix it accordingly.

Orchestrator: I added to the done criteria that the two markers are removed and that the role of the person who checked (person in charge of operations), the date, and the reason for the second one are written in the text, and ran it again. Please check the corrected content.

You: I checked it. Please close PJR-AB12.

Orchestrator: I closed PJR-AB12. Next, I will propose a todo for the project issues and approach.
```

### 4.3. Starting from an existing system (reconstruction)

When a system is already running but the people who built it are gone or the reasons are unknown, proceed by separating what can be recovered from the program from what you can learn only by asking people.

1. Have an agent create the project overview from what the current members and affected people say. The “why” cannot be recovered from a program, so start the overview from interviews, not from reconstruction.
2. Have the business rules and the system functions index reconstructed from the program. In SpecDojo, the approach in which an agent examines the implementation and writes documents from it is called `retrofit` (see the [[specdojo:approach-reference|approach Reference]]). When filing, tell the orchestrator the location of the program to examine.
3. All that an agent can confirm in a program is “this is how it works now”. Have it add `_ASSUMPTION_` to “why it is done this way” and “whether that is correct”.
4. Affected people or people with experience check the marked content. If it is correct, tell the orchestrator the role of the person who checked and the date, and have the marker removed. If you find that the current behavior differs from the original intent, do not adjust the document to match the program; decide whether to fix the program, and have that recorded in a decision of the register.
5. Have the project issues and approach created once the approach for what to fix or add from here on has been decided.
6. After this, as in step 5 of building something new, have each thing you decide recorded in the register at that time.

When you tell the orchestrator the location of the program to examine, it proposes filing a `retrofit` todo.

```chat
You: I would like you to write up the eligibility rules from the current program that decides benefit eligibility (under src/eligibility/). The person who built it is no longer here.

Orchestrator: I will file a `retrofit` todo, “Reconstruct the business rules for benefit eligibility”. In the done criteria, I will write that src/eligibility/ is examined, that only “this is how it works now”, as confirmed in the program, is written as fact, and that “why it is done this way” and “whether that is correct” get `_ASSUMPTION_`. May I file it?

You: Yes, please.

Orchestrator: I filed todo PJR-JK12. I will have an agent create it with `exec run`. May I start?

You: Please start.
```

The orchestrator uses the commands for filing and execution. See `register add` in the [[specdojo:command-reference-register|CLI Command Reference (register)]] and `exec run` in the [[specdojo:command-reference-exec|CLI Command Reference (exec)]] for details.

### 4.4. Creating several documents together

When creating many documents together (for example, steps 1 to 3 of building something new, or writing up several documents in reconstruction), have them filed as an epic and its child todos.

```chat
You: I would like you to create the first three documents together, from the project overview to the system functions index. The material is the notes from last week's interviews (notes/hearing.md).

Orchestrator: I will file them as an epic and its child todos, as follows.
  - epic: Prepare the first three documents
  - Child todo 1: Create the project overview
  - Child todo 2: Create the project issues and approach (run after 1)
  - Child todo 3: Create the system functions index (run after 2)
  In the done criteria of every todo, I will write that the interview notes are the material, and that any “why” that is not in the notes gets `_ASSUMPTION_`. May I file them?

You: Yes, please.

Orchestrator: I filed epic PJR-AB12 and child todos PJR-CD34, PJR-EF56, and PJR-GH78. I will have an agent create them with `exec run`, in order from PJR-CD34.
```

When all the child todos are done, a person also gives the instruction to close the epic. See `Managing the work of a track with an epic and child todos` in the [[specdojo:register-operation-guide|Register Operation Guide]] for how to file an epic. The [[specdojo:document-set-guide|Document Set Guide]] shows how to proceed from collecting the facts first through cross-checking and correcting the documents created.

## 5. Using markers for the verification status

Even in documents that follow the kata, checked content and guesses get mixed. If they stay mixed, people who read the document later take guesses as facts. So the agent adds the following markers at the beginning of each paragraph whose content has not been checked. People check the marked content, tell the orchestrator the result, and have the marker removed.

| Marker         | When the agent adds it                                                                       | When to have it removed                                                                                                                                                                                 |
| -------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `_ASSUMPTION_` | It wrote a guess or a provisional value. In particular, it inferred a “why” from the program | An affected person or a person with experience has checked it. Have the role of the person who checked (do not write personal names) and the date written in the text, and then have the marker removed |
| `_UNDECIDED_`  | There is enough information, but nobody has decided which option to take                     | It has been decided in a decision of the register. Have the text refer to the ticket of the decision, and then have the marker removed                                                                  |

In a document written by an agent, the markers look like this.

```markdown
_ASSUMPTION_: Applications are presumably closed at the end of the month to match the closing date of the local government. This is inferred from the date check in the program and has not been confirmed with the person in charge.

_UNDECIDED_: Whether the number of household members includes family members who live elsewhere is undecided. To be decided in decision PJR-XXXX.
```

Note the following when using them.

- The absence of a marker is not proof that something was checked. Treat content as not checked if the text does not give the role of the person who checked it and the date.
- When filing, the orchestrator writes in the done criteria that the agent adds `_ASSUMPTION_` to any part for which it cannot show where the basis is (source material, program, or interview).
- Instructing that a document be finalized (`ready`) does not mean that the marked content has been checked. Before giving that instruction, a person looks for markers that remain.
- `Context markers` in the [[specdojo:document-metadata-standard|Document Metadata Standard]] is the authoritative source for the conventions on writing markers.

## 6. Do not require every kata

One of the ideas behind how SpecDojo works is Sustainable Participation. It means counting as costs not only money but also the time of the people who take part and the burden of keeping going, and choosing and sharing out only the documents that are needed. This is also why this guide limits the starter kata set to five and adds other kata following `When to add other kata`.

- Even for the five kinds of documents, you do not need to fill in every section at once. For sections you do not know about, have the agent leave `_ASSUMPTION_` or the reason for the blank, and have them filled in later when someone who knows can talk about them.
- Leave the writing to agents, and limit the work of people to the four roles in `The basic flow`. Then divide the work so that it does not all fall on one person. For example, affected people talk and check, people with experience resolve the markers, the facilitator handles the requests to the orchestrator and the instructions to close, and developers check that the reconstructed content corresponds to the program.
- Have whether to add or stop using a kata recorded in a decision of the register as well, together with the reason. People who come later can then trace why this set of kata was chosen.
