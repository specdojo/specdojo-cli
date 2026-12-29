---
specdojo:
  id: specdojo:specdojo-overview-guide
  type: guide
  status: draft
  based_on:
    - specdojo:docs-structure-guide
    - specdojo:track-design-guide
    - specdojo:waza-guide
    - specdojo:document-metadata-standard
  translated_from:
    locale: ja
    source_hash: 5188d1486184e06253ea1b131cd76f5ebc2e85a42a93125abb0dfcfe83eaf19b
    date: "2026-12-29"
---

# Overview Guide

This guide explains, as one flow, the problem that SpecDojo solves (comprehension debt) and its answer, the relationship between deliverables, kata, Waza (technique), and Ryu (approach), how to proceed with a project, and execution management with Waza.
It is the entry point for all readers involved with SpecDojo, and leaves individual conventions and the details of operations to the related guides, standards, and rulebooks.

**Audience**

- People who are about to introduce SpecDojo, project stakeholders who want to grasp the overall picture, developers, and agents

**What you will learn from this document**

- The problem that SpecDojo solves and its answer, the division of work between people and AI, the relationship with existing tools, the basic ideas, the relationship between deliverables, kata, Waza, and Ryu, how to proceed with a project, and how deliverables are expanded into execution management

**What to read next**

- To find guides and references by purpose, see `What to read next by purpose` in this guide. It is the only list that organizes the guides and references of SpecDojo by purpose.
- See the [[specdojo:docs-structure-guide|Documentation Structure Guide]] to start from the classification of documents, and the [[specdojo:waza-guide|Waza Guide]] to start from operating the CLI.

## 1. What SpecDojo is

SpecDojo is a dojo for practicing Continuous Specification Engineering (CSpE). Its nickname is Spec-Dō (the way of specification). `The field: Continuous Specification Engineering` in the [[specdojo:specdojo-philosophy|SpecDojo Philosophy]] is the authoritative source for the definition of CSpE and its relationship to similar concepts.

It manages the information needed to build and modify a product not as one-off explanatory material but as structured deliverables that can refer to one another.
It aims for a state in which people can understand the content and the reasons for decisions, and AI and tools can create, validate, and update the deliverables.

### 1.1. The problem and the answer

The central problem that SpecDojo solves is **comprehension debt**. The faster AI lets us create deliverables, the more easily we lose why they were created and why things were decided. `The problem SpecDojo solves: comprehension debt` in the [[specdojo:specdojo-philosophy|SpecDojo Philosophy]] is the authoritative source for its definition and symptoms.

SpecDojo's answer is: **Record, give it form, and keep sharpening it.**

| Stage           | What to do                                                                                                        |
| --------------- | ----------------------------------------------------------------------------------------------------------------- |
| Record          | Leave observations, questions, decisions, and work in the register, together with their reasons and done criteria |
| Give it form    | Link register items to deliverables, and give them a form in which plans, executions, and results can be traced   |
| Keep sharpening | Check the deliverables, record the decisions and results, and connect points for improvement to the next work     |

Keeping these 3 stages going during operation as well is the practice of CSpE, and SpecDojo is the place to train in it.

For deliverables that already have comprehension debt, recover understanding in the 4 stages **reconstruction, verification status, human finalization, and recording**, following the kata. Write specifications from existing code and records following the kata, separate the parts that have been checked from the parts that are guesses, have people check and finalize the inferred content, and from then on leave each “why” in the register. See the [[specdojo:civic-tech-starter-guide|Civic Tech Starter Guide]] for how to proceed.

### 1.2. Division of work between people and AI

1. A person states the purpose: what they want to achieve and what they are having trouble with.
2. The person organizes it with AI, and leaves the questions, decisions, and work in the register.
3. AI creates and updates the deliverables in line with the done criteria, and records the plans and results.
4. A person checks the results and, if necessary, makes the points for improvement the next register items.

Even when work is left to AI, people do not let go of understanding. People set the purpose, make the main decisions, and finalize the deliverables (`ready`).

### 1.3. Relationship with existing tools

SpecDojo does not replace other development tools; it connects them. What matters is not unifying the tools, but not losing what was decided even when the tools change.

| Tool                                                     | Main role                                        | What SpecDojo handles                                                                                                            |
| -------------------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Tools such as GitHub Issues                              | Discussion and sharing in the team               | Records that include the reasons for decisions and the done criteria                                                             |
| Plan mode of tools such as Claude Code and Codex         | Arranging the steps of the work at hand          | Records that can be traced across conversations and sessions                                                                     |
| Tools such as Spec Kit, OpenSpec, and Kiro               | Proceeding from specifications to implementation | The continuity of decisions, needs, and deliverables, including what is upstream of that work and what comes before and after it |
| Tools such as Gas City, Agent Orchestrator, and Symphony | Managing the execution of multiple agents        | Linking the work to be executed to the reasons for decisions, the records of results, and the deliverables                       |

### 1.4. Starting from a small record

You do not need to have all deliverables from the beginning. First record the one matter in front of you as a `todo` in the register, add a `decision` or `issue` when it becomes necessary, and connect it to execution and checking by an agent. Each item of the register is a readable Markdown file, and can be referred to from other items and the Git history by its permanent ID. See the [[specdojo:quick-start-guide|Quick Start Guide]] for the shortest steps.

### 1.5. What SpecDojo provides

SpecDojo broadly provides the following three elements.

| Element          | Question       | Role                                                                                                                                                                                                                 |
| ---------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deliverables     | What to make   | Organize the deliverables needed for the project and product in the deliverable catalog                                                                                                                              |
| Kata             | How to make it | With rulebook / recipe / sample / template and the documents that support them, provide the policies, conventions, steps, concrete examples, and templates for making deliverables                                   |
| Waza (technique) | How to run it  | With register / schedule / routine + Job and the CLI, keep recording, live practice, grading, and critique going, and move forward the planning, execution, state management, and machine validation of deliverables |

What connects these three is Ryu (`approach`). See `Roles of kata` for the meanings of kata, Waza, and Ryu, and `From deliverables to execution management` for how to run the work with Waza.

SpecDojo does not uniformly fix the development process itself.
It is a framework for choosing the necessary deliverables according to the purpose and scale of the project, and for making their basis, dependencies, and done criteria clear.

## 2. Basic policies

SpecDojo treats documents as deliverables for defining, executing, and verifying a project.
There are the following three basic policies. They aim for documentation that is “managed with the same discipline as code, created following kata, and readable by both people and AI”.

| Basic policy           | Overview                                                                                                                                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Docs as Code           | Keep the authoritative source in Git, and manage it with the same discipline as code through structure, a single authoritative source, generation, machine validation, and IDs and traceability |
| Kata, Waza, and Ryu    | Prepare the kata that support how deliverables are made, run the work with Waza, and choose a Ryu to proceed. See `Roles of kata` in this guide for the meanings of the terms                   |
| Human & AI Readability | Use a structure in which people can understand the reasons for decisions, and AI and tools can parse, generate, and validate                                                                    |

Among the Waza, `register` is called “recording”, `exec` “live practice”, `grade` “grading”, and `review` “critique”. These are names used in displays and documents; the command names of the CLI do not change. See the [[specdojo:approach-reference|approach Reference]] for the names of the Ryu and their correspondence with `approach`.

SpecDojo documents use Markdown to describe explanations, decisions, and policies, YAML to describe structured data that people manage, and JSON to describe tool integration, execution records, and generated files.
Metadata suited to the format is embedded so that documents and data can be identified and managed.

- In Markdown, `id`, `type`, `status`, and so on are written in the YAML Frontmatter at the beginning of the file.
- An independent YAML data file has no Frontmatter; its metadata is written in the top-level fields at the beginning of the file.
- JSON has no Frontmatter; its metadata is written in the top-level structured fields defined by the schema for each use.

The
[[specdojo:document-metadata-standard|Document Metadata Standard]]
and the schema of each format are the authoritative sources for the concrete fields, required conditions, location, and validation methods.

See the
[[specdojo:specdojo-philosophy|SpecDojo Philosophy]]
for the reasons behind these designs, the division of responsibilities between conventions and settings, and the decision criteria in operation.

## 3. The project repository and the two kinds of documents

SpecDojo manages project documents and kata together in a project repository (`<app>-specdojo`) separate from the product repository. The SpecDojo CLI runs in the project repository, and document IDs are unique within its `docs/` root.

The project repository and products are not one to one. Multiple projects are placed in one project repository, and each project declares the product repositories it changes in `repos` of `.specdojo/specdojo.config.json`. You can manage the same product from multiple projects, or add a project that manages a different product.

The following diagram is an example of the default separate-repository setup. prj-0001 and prj-0002 manage `app1`, and prj-0003 manages `app1-lp`.

```mermaid
flowchart LR
  subgraph U["Project repository app1-specdojo/"]
    P1["prj-0001<br/>Project documents"]
    P2["prj-0002<br/>Project documents"]
    P3["prj-0003<br/>Project documents"]
    K["Kata"]
  end
  subgraph A["Product repository app1/"]
    AD["Implementation and product documents"]
  end
  subgraph L["Product repository app1-lp/"]
    LD["Implementation and product documents"]
  end

  P1 -->|Declare in repos and change| AD
  P2 -->|Declare in repos and change| AD
  P3 -->|Declare in repos and change| LD
```

Product documents are revised in the same revision as the implementation, so place them in each product repository. Place project documents, such as the register, plans, and execution records, and the kata in the project repository, to separate recording commits and execution records from the history of the product. Worktree execution with exec integrates changes separately for each repository declared in `repos`. Only when the deliverables and the implementation always move as the same change, choose the **single-repository setup**, and place the product documents in the `docs/` root of the same repository as well.

| Category          | What it represents                                                                      | Life cycle                                            |
| ----------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Product documents | What the product is now, such as business specifications and system design              | Update at each modification, and keep managing them   |
| Project documents | The purpose, scope, and content of changes, and the records of executions and decisions | Create for each project, and archive after completion |

See the
[[specdojo:docs-structure-guide|Documentation Structure Guide]]
for the classification, life cycle, naming, and directory layout of documents and the conditions for adopting the separate-repository setup, and the
[[specdojo:multi-repository-guide|Multi-Repository Operation Guide]]
for the boundaries of the current implementation in the separate-repository setup.

## 4. Roles of kata

`The three concepts and their roles` in the [[specdojo:specdojo-philosophy|SpecDojo Philosophy]] is the authoritative source for the definitions of the terms kata, application of kata, Waza, and Ryu. This section gives short descriptions for reading this guide, and the documents with the details.

| Term                | Short description                                                                                | Document with the details                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kata                | The documents that support how deliverables are made                                             | [[specdojo:practice-system-composition-guide\|Kata Composition Guide]] (the role of each type, their relationships, and how they are tied to deliverables) |
| Application of kata | Creating a deliverable on the basis of rulebook / recipe / sample / template                     | [[specdojo:kata-guide\|Kata Guide]] (when to use each of the 4 types, and the conditions for creating and revising kata)                                   |
| Waza (technique)    | The way of running planning, execution, and validation                                           | [[specdojo:waza-guide\|Waza Guide]] (the overall picture of the CLI, and directions to the operation guide of each Waza)                                   |
| Ryu (approach)      | The way of working that expresses, for each task, how closely to follow the kata when using Waza | [[specdojo:ryu-guide\|Ryu Guide]] (how to choose), [[specdojo:approach-reference\|approach Reference]] (list of values)                                    |

As for the kata other than the 4 types used in the application, take philosophy / standard into account as premises and common conventions that apply to everything, and use guide / reference for cross-cutting understanding and lookup.

Ryu is not a kind of Waza usage but an attribute of a task. For tasks of the schedule, `schedule strategy generate` derives the value from the purpose (intent) declared in `approach_rules` of the strategy, the readiness of the kata, and the grade results. For a todo in the register, declare it with `--approach`.

## 5. Basic flow of a project

The work of a project proceeds in 2 streams: the flow of working through register items one by one, and the flow of creating a decided set of deliverables all at once with an epic, catalog, strategy, and schedule. You do not need to create all deliverables from the beginning, and you normally use the former.

| Stream                           | When to use                                                                                                                           | Unit of execution                    |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Work through register items      | Observations, issues, decisions, one-off work, and unplanned responses. Used most often                                               | 1 item, such as a `todo`             |
| Create at once with the schedule | When the deliverables to create and their dependencies have been decided, and you want to create and finalize them together per track | Schedule tasks (in dependency order) |

```mermaid
flowchart TB
  subgraph R["Work through register items"]
    R1["File<br/>todo, issue, decision, and so on<br/>Write the done criteria"]
    R2["exec run --register"]
    R3["Check and close<br/>reopen to correct"]
    R1 --> R2 --> R3
    R3 -->|Points for improvement become the next items| R1
  end
  subgraph S["Create at once with the schedule"]
    S1["File an epic<br/>Scope, order, and period of the track"]
    S2["Child todos<br/>catalog-planning and strategy-planning"]
    S3["Execute the Schedule tasks<br/>exec run --auto / --task"]
    S4["grade, review, and finalize to ready<br/>A human closes the epic"]
    S1 --> S2 --> S3 --> S4
  end

  R3 -->|Once the deliverables and scope are decided| S1
  S2 -.->|Child todos are also register items| R2
  S3 -->|Unplanned responses and points for improvement| R1
```

The flow of working through register items is as follows.

1. File observations, problems, matters to confirm, matters to decide, and decided work as items such as `todo` / `issue` / `question` / `decision`, and write the done criteria in the ticket.
2. Execute the items to leave to an agent one by one with `exec run --register`. The executor changes the deliverables, the reporter writes the result, and the item moves to review. When it is executed in a worktree, the runner commits and integrates the changes. When it is executed `in-place`, the changes remain uncommitted in the working tree (they are committed when `--register-commit` is added). Choose the execution location with `run.register_execution` or `--worktree` / `--in-place`; when neither is specified, it is `in-place` (the settings that `init --exec` creates use `worktree`).
3. A human checks the result and runs `register close`. If something is missing, correct it with reopen or a change-request, and make any points for improvement found the next items. When findings from the deliverables call for revising the kata themselves, correct the kata with an `approach` of the maintenance family.

The flow of creating at once with the schedule is as follows.

1. File an `epic` for each track. The epic is the authoritative source for the overall plan; it holds the scope (`domains`), the order between epics (`depends_on`), and the planned start date and due date, and can be checked as the overall plan with `build --only dashboard`. The epic itself is not executed.
2. Create the deliverable catalog with a child todo of the epic (connected to the epic with `--from`) (`--approach catalog-planning --target domain:<id>`). Create the strategy with the child todo that follows (`--approach strategy-planning --target track:<id>`), and expand it into the Schedule with `schedule strategy generate` and `build --only schedule --track <track>`. Child todos are register items, so execute them with `exec run --register` and close them.
3. People or agents create and update the deliverables following the dependency graph of the schedule (`exec run --auto`; add `--track` to narrow down to a track, or use `--task` for just one). The progress in between is tracked in the execution records of the schedule tasks, and individual tasks are not filed again in the register.
4. In addition to machine validation, evaluate the quality of the deliverables with grade. review takes the grade results as facts, checks the changes, execution records, and done criteria against each other, and decides whether the task can be completed.
5. A human checks the review result and the deliverables, gives the final approval, and finalizes them to `ready`; then a human checks the results of the whole track and closes the `epic`.

The 2 flows are connected by the register. The register, as the parent, holds the starting point of the work, the approval to start, and the decision on completion, and the schedule, as the child, holds the progress in between. What was investigated and decided in a register item becomes the starting point of the schedule (the epic and its scope), and the planning of the epic is executed as child todos in the register flow. Unplanned responses and points for improvement that arise while the schedule is being executed are filed as register items. See `Choosing an execution path` in the [[specdojo:exec-operation-guide|exec Operation Guide]] for the details of when to use which.

See the
[[specdojo:track-design-guide|Track Design Guide]]
for the structure and execution order of tracks, the
[[specdojo:deliverables-reference|Deliverables Reference]]
for the purpose of individual deliverables, and the
[[specdojo:review-guide|Review Guide]]
for the review that finalizes deliverables.

## 6. From deliverables to execution management

Of the three elements listed in `What SpecDojo is`, after deliverables and kata define “what to make and how”, **Waza** carries that through planning, execution, tracking, and machine validation to the end. Waza can be organized in the following matrix, with PDCA on the horizontal axis and the way of running (register / schedule / routine + Job) on the vertical axis.

| Way of running                                              | P (record and plan)                                                                                                       | D (give it form)                                                                         | C (evaluate)                                                                       | A (finalize and move on)                                                                                                                               |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| register (parent: starting point, approval, completion)     | File an item and write the done criteria. File an epic for each track, and plan the catalog and strategy with child todos | The executor executes with `exec run --register`                                         | The reporter writes the result and moves the item to review, and a human checks it | In a worktree execution, the runner commits and integrates. Close the item, or correct it with reopen or a change-request (a human decides on an epic) |
| schedule (child: progress in between, dependency execution) | Expand from the deliverable catalog into the Schedule                                                                     | Execute with `exec run --auto` (narrow down with `--track`) / `--task`                   | grade (grading) and review                                                         | Integrate and finalize to `ready`. Correct and move on to the next iteration                                                                           |
| routine + Job                                               | Write “what, and who checks it (`task.review`)” in the Job, and “when” in the routine                                     | `routine run --due` creates a job run, executes it in a worktree, and the runner commits | The review agent designated in the Job reviews and issues a verdict                | Integrate according to the verdict, and advance the checkpoint only on success                                                                         |

Column A is the same in every row in that, when executed in a worktree, the runner commits and integrates the result and makes it the starting point of the next round (a human finalizes deliverables to `ready`). The changes of an execution that does not use a worktree (an `in-place` register execution, or `exec run --task` without `--worktree`) remain in the working tree, so a human checks and commits them. Column C can be read as the difference in who checks.

In the schedule, the deliverables of the deliverable catalog are expanded into tracks, execution phases (or passes), and tasks, and the work state and results are recorded in the flow of generating the plan, executing, and recording the result. See `Basic flow of a project` for how the register and the schedule divide the work.

See the
[[specdojo:schedule-design-guide|Schedule Design Guide]]
for the relationship between the deliverable catalog and the Schedule (`Content classification axis and execution management axis`) and task design, the
[[specdojo:schedule-operation-guide|Schedule Execution Operation Guide]]
for operating schedule execution, and the
[[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]]
for managing plans and results.

See the
[[specdojo:waza-guide|Waza Guide]]
for introducing the CLI, and the
[[specdojo:exec-operation-guide|exec Operation Guide]]
for execution and state management.

## 7. Features that support carrying out a project

Besides the main flow of creating deliverables, there are features that support running a project continuously.

| Feature           | Use                                                                                                                            | Reference                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| grade / review    | Record the quality evaluation of deliverables separately from the decision on whether a task can be completed                  | [[specdojo:review-guide\|Review]]                         |
| Project register  | Manage issues and decisions at launch, and unplanned matters while the project is in progress                                  | [[specdojo:register-operation-guide\|Register operation]] |
| routine           | Execute work with time conditions, such as on documents that were changed, not yet evaluated, or evaluated under an old rubric | [[specdojo:routine-operation-guide\|routine operation]]   |
| branch / worktree | Separate the changes of projects and tasks and integrate them safely                                                           | [[specdojo:branch-workflow-guide\|Branch workflow]]       |
| exec settings     | Configure agents, execution requirements, permissions, and common policies                                                     | [[specdojo:exec-config-guide\|exec configuration]]        |

You do not need to introduce all of these at once in every project. Use register from launch through daily work, and add the other features when they become necessary.

## 8. What to read next by purpose

This section is a list for looking up the philosophies, guides, and references of SpecDojo by purpose. When documents are added, update this section, and do not place the same cross-cutting list in other documents. To follow a way of proceeding from a scenario (what you want to do), see the [[specdojo:use-case-guide|Use Case Guide]]. The roles are divided: this section is an index for looking up documents by topic, and the Use Case Guide is a path that shows how to proceed in each situation.

### 8.1. Understanding the ideas of SpecDojo

You do not need to read through the 2 philosophies in this section before starting work. It is enough to read them when you design or maintain the document system, or when you are unsure about the level of detail or responsibility of a description.

| Purpose                                                                                                     | Reference                                                                           |
| ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Learn the definitions of comprehension debt and CSpE, and the basic policies and design reasons of SpecDojo | [[specdojo:specdojo-philosophy\|SpecDojo Philosophy]]                               |
| Learn the differences between needs, requirements, specifications, design, and implementation               | [[specdojo:needs-to-implementation-philosophy\|Needs to Implementation Philosophy]] |
| Understand the classification, life cycle, and location of documents                                        | [[specdojo:docs-structure-guide\|Documentation Structure Guide]]                    |
| Look up the directory layout at the file level                                                              | [[specdojo:directory-layout-reference\|Directory Layout Reference]]                 |
| Understand the types and roles of kata and their relationship to deliverables                               | [[specdojo:practice-system-composition-guide\|Kata Composition Guide]]              |

### 8.2. Deciding which deliverables to create

| Purpose                                                                                                           | Reference                                                       |
| ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Look up the types, purposes, and main content of deliverables                                                     | [[specdojo:deliverables-reference\|Deliverables Reference]]     |
| Design the structure and execution order of tracks                                                                | [[specdojo:track-design-guide\|Track Design Guide]]             |
| Use rulebook / recipe / sample / template appropriately                                                           | [[specdojo:kata-guide\|Kata Guide]]                             |
| Choose the Ryu (`approach`) that suits the purpose and the readiness of the kata                                  | [[specdojo:ryu-guide\|Ryu Guide]]                               |
| Look up the reference policy and corresponding template of each value of `approach`                               | [[specdojo:approach-reference\|approach Reference]]             |
| Proceed with a set of documents, from the phase of collecting facts to the read-through                           | [[specdojo:document-set-guide\|Document Set Guide]]             |
| Decide the set of kata that a small civic tech team uses first, and the order in which to leave things in writing | [[specdojo:civic-tech-starter-guide\|Civic Tech Starter Guide]] |

### 8.3. Planning the creation of deliverables

| Purpose                                                                                                                  | Reference                                                       |
| ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| Manage the overall plan by the dependencies, scope, and period of epics                                                  | [[specdojo:register-operation-guide\|Register Operation Guide]] |
| Understand the flow from the deliverable catalog to the Schedule, and design phases, tasks, dependencies, and repetition | [[specdojo:schedule-design-guide\|Schedule Design Guide]]       |

### 8.4. Executing and managing the project

| Purpose                                                                                                        | Reference                                                                               |
| -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Install the tools for your environment (macOS, Linux, WSL, Windows, or Dev Container)                          | [[specdojo:environment-setup-guide\|Environment Setup Guide]]                           |
| Try running 1 task with the shortest steps                                                                     | [[specdojo:quick-start-guide\|Quick Start Guide]]                                       |
| Learn the overall picture of the CLI and the guide for each Waza                                               | [[specdojo:waza-guide\|Waza Guide]]                                                     |
| Look up commands and options                                                                                   | [[specdojo:command-reference\|CLI Command Reference]]                                   |
| Choose an execution path (schedule / register / routine), and handle interruption and re-execution             | [[specdojo:exec-operation-guide\|exec Operation Guide]]                                 |
| Entrust the creation or revision of deliverables and kata to an agent from a todo in the register              | [[specdojo:deliverable-authoring-guide\|Deliverable and Kata Authoring Guide]]          |
| Look up how the outcome of a run is judged, why it stopped, and how it resumes                                 | [[specdojo:exec-outcome-guide\|exec Outcome Guide]]                                     |
| Execute schedule tasks automatically or manually                                                               | [[specdojo:schedule-operation-guide\|Schedule Execution Operation Guide]]               |
| Understand the roles of grade and review, the vocabulary of their verdicts, and how to read evaluation results | [[specdojo:review-guide\|Review Guide]]                                                 |
| Execute periodically                                                                                           | [[specdojo:routine-operation-guide\|routine Operation Guide]]                           |
| Find stopped executions regularly, and connect them to remedies, diagnosis, and reports                        | [[specdojo:exec-watch-guide\|Execution Watch Guide]]                                    |
| Manage issues, risks, change requests, and decisions                                                           | [[specdojo:register-operation-guide\|Register Operation Guide]]                         |
| Change agents, permissions, and the common settings of exec                                                    | [[specdojo:exec-config-guide\|exec Configuration Guide]]                                |
| Understand the generation, storage, and re-execution of plans and results                                      | [[specdojo:plan-result-lifecycle-guide\|plan/result Life Cycle Guide]]                  |
| Operate the branches of projects and tasks                                                                     | [[specdojo:branch-workflow-guide\|Branch Workflow Guide]]                               |
| Execute manually in isolation using a worktree                                                                 | [[specdojo:exec-worktree-guide\|exec worktree Operation Guide]]                         |
| Integrate, resume, and trace changes that span multiple repositories                                           | [[specdojo:multi-repository-guide\|Multi-Repository Operation Guide]]                   |
| Proceed with CLI operations in a conversation                                                                  | [[specdojo:orchestrator-operation-guide\|Orchestrator Operation Guide]]                 |
| Call the steps of a conversation using the skills of the orchestrator                                          | [[specdojo:orchestrator-skill-guide\|Orchestrator Skill Guide]]                         |
| Look up the list of distributed skills and how to use them                                                     | [[specdojo:skill-reference\|Orchestrator Skill Reference]]                              |
| Learn how several projects are coordinated                                                                     | [[specdojo:coordinator-orchestrator-guide\|Coordinator Orchestrator Design Guide]]      |
| Define a Job that executes several processes in order                                                          | [[specdojo:job-sequence-guide\|Examples of Sequential Jobs]]                            |
| Look up the items of `specdojo.config.json`                                                                    | [[specdojo:specdojo-config-reference\|SpecDojo Configuration Reference]]                |
| Separate the execution environment with an optional Dev Container or an always-on host                         | [[specdojo:remote-host-development-guide\|Always-On Host Operation Guide]]              |
| Follow the steps and safety checks for moving a project to a separate repository for management                | [[specdojo:project-move-guide\|Project Move Guide]]                                     |
| Check the format of events, migrate when raising the version, and compare before and after a move              | [[specdojo:record-event-versioning-guide\|Record Event Versioning and Migration Guide]] |

When you record in the register in parallel with agent execution, `--commit` of the recording commands uses the `register lifecycle` slot of the same project. Use `config scaffold` to distribute the provider settings. A Dev Container is not required; add one with `devcontainer scaffold` only when necessary. See the guides in the table above and the [[specdojo:command-reference|CLI Command Reference]] for the details of each operation.

### 8.5. Finalizing and editing deliverables

| Purpose                                                     | Reference                                                    |
| ----------------------------------------------------------- | ------------------------------------------------------------ |
| Check validity, consistency, and traceability, and finalize | [[specdojo:review-guide\|Review Guide]]                      |
| Edit the heading numbers and tables of Markdown             | [[specdojo:docs-editing-guide\|Documentation Editing Guide]] |

You do not need to understand all the features at first.
When getting started, proceed in the order “understand the structure” and then “execute 1 todo in the register and close it”, and widen the range to the Schedule, review, and automatic execution as needed.
