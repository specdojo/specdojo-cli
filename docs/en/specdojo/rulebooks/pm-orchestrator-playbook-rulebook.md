---
specdojo:
  id: specdojo:pm-orchestrator-playbook-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: markdown
  recipe: not-needed
  sample: specdojo:pm-orchestrator-playbook-sample
  template: specdojo:pm-orchestrator-playbook-template
  translated_from:
    locale: ja
    source_hash: 6cd57edb6410cd43b859bcebbe734f04f08b2de13adf85146e8cf967c590ff6d
    date: "2026-12-25"
---

# Orchestrator Playbook Rulebook

These rules define the criteria for keeping the long-lasting know-how that an interactive orchestrator accumulates in each project (such as how to choose among agents, how to carry out execution, resuming when stopped, how to check before close, protected settings, and the release procedure) with the same sections in every project.

## 1. General policy

- The playbook is a document that the orchestrator reads before starting work, and relies on for decisions when setting up execution, resuming stopped execution, and closing items in that project.
- Do not restate the general ways of working written in the body of the distributed orchestrator instructions; write only the circumstances specific to that project, and the procedures and pitfalls learned in actual operation.
- Base each description on a case that actually occurred or on a decision by the user. Attach to a procedure or pitfall the item or case (date) that is its basis, and the item that fixes the problem the workaround covers.
- Rewrite descriptions when the situation has changed, and delete workarounds that are no longer needed because the tool was fixed. Do not make it a document that keeps history (the register and the commits hold the history).
- **Common operation**: Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of the document in the validation of the repository.

## 2. Position in the documentation and term definitions

### 2.1. How to divide where know-how is placed

Among the places for the information that orchestrators hand over, the playbook takes on the know-how that is specific to a project and stays useful for long. The following table shows where each type of information is placed, and why it is not put in the playbook.

| Type of information                                                                            | Where it is placed                                                            | Relationship with the playbook                                                                                                                     |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Behavior and ways of working that are the same in every project                                | The body of the distributed orchestrator instructions (the core instructions) | Do not write it in the playbook. Move general know-how found in the playbook to the core instructions                                              |
| Procedures, quirks, and rules that stay useful for long only in that project                   | The playbook                                                                  | Covered by this document                                                                                                                           |
| Workarounds that make up for a gap in a tool by hand                                           | The playbook (the workaround), and a register item that fixes the command     | Attach to the workaround the item that fixes it, and delete it from the playbook once it is fixed                                                  |
| Handoff when switching sessions or LLMs                                                        | A `handoff` in the register                                                   | After receiving it, move to the playbook those parts of the scope of valid approvals and of the cautions that stay useful for long or become rules |
| Decisions waiting for a reply from the user                                                    | A `question` in the register                                                  | Do not hold them in the playbook or in a `handoff`. Move to the playbook only those decided answers that stay useful for long                      |
| Constraints and premises that apply only to a specific item                                    | The input and done criteria in the register ticket                            | Do not write them in the playbook                                                                                                                  |
| State of the register and execution (such as runs in progress, and items in review or waiting) | The register and the execution state (put together with commands)             | Do not copy it                                                                                                                                     |

### 2.2. Term definitions

| Term              | Definition                                                                                                                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Core instructions | The body of the distributed orchestrator instructions. It defines the behavior that is the same in every project                                                                                       |
| Workaround        | A way of making up for a gap or defect in a tool (a command or the runner) by hand, with a procedure, or with a script. It is temporary know-how until the register item that fixes the tool is closed |
| Queue             | A reservation and ordering of executions for running multiple register items or tasks one after another or in parallel                                                                                 |

## 3. File naming and IDs

- For the location, `docs/ja/projects/<project-id>/030-project-management/pm-orchestrator-playbook.md` is recommended. Use one per project, and do not split it.
- Make the ID `<project-id>:pm-orchestrator-playbook`.
- Refer to register items by the item ID (e.g. `PJR-XXXX`), and to documents by a wikilink that uses the `specdojo.id` of the referenced document as it is. Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for when to use which ID. Write agents with the nickname of the executing party, and responsibilities with the Role code.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                        | Required | Description                                                                             |
| ---------- | -------------------------------------------- | -------- | --------------------------------------------------------------------------------------- |
| `type`     | `project`                                    | Yes      | Document type                                                                           |
| `rulebook` | `specdojo:pm-orchestrator-playbook-rulebook` | Yes      | Declares the ID of this rulebook                                                        |
| `based_on` | ID of a decision ticket                      | Optional | List a decision that is the direct basis for the rules in the playbook, if there is one |

## 5. Content requirements

The template is the authoritative source for the order of the sections and the entry fields. The following table shows the decisions that each section takes on, and whether it is required or optional. Place an optional section only when the project has facts to write in it, and do not leave empty sections.

| Section                                          | Required    | Content and acceptance criteria                                                                                                                                                                                   |
| ------------------------------------------------ | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Purpose and scope of application                 | Yes         | The target project, the division of roles with the core instructions, the period of operation that the descriptions are based on, and the conditions for rewriting them are clear                                 |
| How to choose among agents and their quirks      | Yes         | The authoritative source for the default routing by difficulty, the agents that are not used and the reasons, and the quirks of each agent and the response to them are clear                                     |
| How to carry out execution                       | Yes         | How to set up a queue, the maximum number to run in parallel and its basis, the work that is serialized, and how to reserve a queue are clear                                                                     |
| Resuming when stopped                            | Yes         | For each way of stopping, how to identify the cause and how to resume can be chosen                                                                                                                               |
| How to check before close                        | Yes         | What the orchestrator checks itself after integration (including verification that does not rely on the report of the executor), and the conditions of the items that need it, are clear                          |
| Handling of protected settings                   | Yes         | The range of settings that agents cannot write, and the path when a change is needed (where the proposed change is placed and how it is applied), are clear                                                       |
| How to write the done criteria of register items | Optional    | Rules on how to write done criteria to avoid conflicts when running in parallel                                                                                                                                   |
| Pitfalls                                         | Optional    | Cases that occurred, and how to avoid them, that do not belong to any of the sections above                                                                                                                       |
| Release procedure                                | Conditional | Required in a project that publishes or distributes its deliverables. How to decide the range, how to collect, how to check for omissions, and the procedures for publication and for the check after publication |
| Project-specific sections                        | Optional    | Such as the division of work with another project, or periodic checks. Place them after the sections above                                                                                                        |

## 6. Writing guidance

### 6.1. How to develop know-how

Consider where to place know-how in the order “core instructions → playbook → command”, and do not keep it only in the memory of the orchestrator or within a session.

1. If the behavior is the same in every project, file an item with a proposed change to put it in the core instructions. Because the core instructions are protected settings, do not put it in the playbook; track it in the filed item.
2. If it stays useful for long only in that project, write it in the relevant section of the playbook. Attach the case that is its basis (item ID and date).
3. If a gap in a tool is made up for by hand, write it in the playbook as a workaround, file at the same time a register item that fixes the command, and attach the item ID to the line of the workaround (e.g. “Workaround: `PJR-XXXX`”).
4. When a manual workaround of the same type appears in the playbook 2 or more times, file an item to turn it into a command, even if none has been filed yet.
5. When the item that fixes it is closed, delete the workaround from the playbook, or rewrite it as how to use the command.

### 6.2. How to move content from handoff and question

- On receiving a `handoff`, read the scope of valid approvals and the cautions, move only what stays useful for long (rules to be kept in later sessions too, and pitfalls that occur repeatedly) to the relevant section of the playbook, and then close the `handoff`. Do not move approvals that are only for that night or that session.
- Of the answers to a `question`, write those that determine later operation in the playbook as rules, and attach the item ID of the `question` or decision as the basis. While waiting for an answer, do not write rules that anticipate the answer in the playbook. You may write the handling for the time being until the answer comes.
- Do not write runs in progress or waiting items in the playbook. Put them together from the register and the execution state.

### 6.3. How to write each section

- Purpose and scope of application: Separate the range that follows the core instructions and the range that this document adds, in 1 to 3 items. Write the period of operation or the version that is the basis.
- How to choose among agents and their quirks: Refer to the settings file as the authoritative source for the numbers and defaults of the routing, and do not restate them in a table. Write the quirks in the following table.

| Agent | Quirk or constraint | Response |
| ----- | ------------------- | -------- |

- How to carry out execution: Show only one example of starting a queue in a code block, and attach the basis (such as the concurrency setting or memory) to the maximum number to run in parallel.
- Resuming when stopped: Make it possible to look up how to resume from the way of stopping, with the following table. Refer to the command reference for the meaning of the options for resuming, and do not restate it.

| Way of stopping | Example of the cause | How to resume |
| --------------- | -------------------- | ------------- |

- How to check before close: Write “what the item changed”, “what to run”, and “what to look at before it may be closed”. Include the procedure in which the orchestrator itself runs the validations that the executor reported as `requires_human`.
- Handling of protected settings: List the range of the protection by referring to the authoritative source of the settings, and write the following path: the executor writes the proposed change in the “Results” section of the ticket and in the `handoff` of the report, and the orchestrator applies it with the approval of the user.
- Release procedure: Make it a numbered procedure, and write in each step the condition to check (what must pass to go on to the next step).
- Mark rules that are not settled with `_UNDECIDED_`, and attach the handling until they are decided.

## 7. Prohibited content

| Prohibited content                                                                                                            | Reason                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Restating the general ways of working written in the core instructions                                                        | Because the authoritative source is scattered, and updates of the core instructions can no longer be followed      |
| Copying the state of runs and items in progress, or decisions waiting for a reply from the user                               | Because it disagrees with the register and the execution state, and overlaps the roles of `handoff` and `question` |
| Writing a workaround without attaching the item that fixes it                                                                 | Because the workaround remains as a permanent procedure, and the tool is not fixed                                 |
| Leaving workarounds that were fixed, or descriptions whose situation has changed                                              | Because work goes wrong with an old procedure                                                                      |
| Making this document the authoritative source for values in the settings files (such as the concurrency or the routing table) | Because it disagrees with the settings. Refer to the values, and write only the range needed for decisions         |
| Writing the assignment of the roles that create, check, and approve the document, or the progress of approval                 | Because approvals and reservations are tracked in the tickets of the register                                      |
| Writing the values of credentials, private keys, or tokens                                                                    | Because the playbook is shared with agents and remains in the repository                                           |
