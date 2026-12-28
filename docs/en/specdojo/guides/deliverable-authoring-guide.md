---
specdojo:
  id: specdojo:deliverable-authoring-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: 49e05797da03586f5f89e626b6b75b74edcb1abcef27968e28350bb21acdbc43
    date: "2026-12-28"
---

# Deliverable and Kata Authoring Guide

This guide explains the steps for having an agent create or revise a deliverable or kata (rulebook / recipe / sample / template) by specifying the approach (`approach`) and the target (`targets`) in a `todo` ticket of the project register (register). Read it before filing a ticket, when deciding how to write `approach` and the target and how to divide the stages.

**Audience**

- Developers and operators who file a `todo` in the register and entrust the creation or revision of a deliverable or kata to an agent

**What you will learn from this document**

- The reasons for using the register path, specifying `approach` and `targets` in a ticket, the validation of combinations, the steps from filing to close, and the flow of creating step by step by passing context

**What to read next**

- See the [[specdojo:ryu-guide|Ryu Guide]] for how to choose `approach`.
- See the [[specdojo:exec-operation-guide|exec Operation Guide]] for interrupting and resuming execution and for the review after integration.

## 1. Difference between the register path and exec run --deliverable

There are two paths for creating or revising a deliverable or kata as one-off work: `exec run --deliverable` and via register (`exec run --register`).

| Viewpoint                        | `exec run --deliverable <localId>`                       | Via register (`exec run --register <PJR-ID>`)                                     |
| -------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Execution location and isolation | Executes as is in the current working tree (in-place)    | Safely isolates the work in a git worktree (`--worktree` is recommended)          |
| Branch integration               | Does not make a merge commit into the integration branch | Makes a merge commit into the integration branch on success (one commit per item) |
| State management and review      | Records no state events and has no review transition     | Moves `open -> in-progress -> review`, and a human can check it                   |
| Register and audit history       | Not recorded in the register                             | Remains in the ticket and the change history under `events/`                      |

`exec run --deliverable` is a lightweight path that executes as is in the place of work, but it does not perform worktree isolation, integration, review, or recording in the register. For this reason, it is kept for compatibility with past versions, and even for unplanned or one-off work, when creating or revising a deliverable or kata, **the register path (specifying approach in a ticket and executing with `exec run --register`) is recommended**, because it provides both safe isolation of changes and management in the register.

## 2. Filing a ticket and specifying approach and target

To execute via register, specify `approach` and `targets` in the ticket.

Specify `--approach` and `--target` when newly filing with `register add`.

```bash
# Example of filing a todo that creates or revises a deliverable
specdojo register add \
  --project <project-id> \
  --type todo \
  --title "Revise the SpecDojo configuration guide" \
  --topic exec-config-guide-revision \
  --difficulty medium \
  --approach fully-guided \
  --target specdojo:exec-config-guide \
  --owner DEV
```

To add them to or change them in an existing ticket, use `register update`.

```bash
specdojo register update \
  --project <project-id> \
  --id <PJR-ID> \
  --difficulty hard \
  --approach fully-guided \
  --target specdojo:exec-config-guide
```

`approach` and `targets` are recorded in the ticket frontmatter as follows.

```yaml
specdojo:
  id: prj-0001:pjr-xxxx-exec-config-guide-revision
  type: project
  status: draft
  rulebook: specdojo:pjr-rulebook
  part_of:
    - prj-0001:pjr-index
  item_type: todo
  item_status: open
  priority: medium
  difficulty: medium
  owner: DEV
  approach: fully-guided
  targets:
    - specdojo:exec-config-guide
```

In a ticket that specifies `approach`, **exactly one** entry in `targets` **is required** (as with a schedule task, it targets one deliverable or one kata). The exception is `cross-deliverable-check`, for which you specify two or more existing documents.

`difficulty` is one of `hard` / `medium` / `easy`. For stages for which no agent is specified in the CLI, `exec run --register` and `orchestrator night` choose the executor, reporter, and rate limit handling from `routing` in `exec-defaults.yaml`. When `difficulty` is omitted in an existing ticket or there is no table, they are chosen automatically in the `priority` order of the agent registry as before. The specification in the CLI takes priority over the table.

## 3. Specifying the target and choosing a kata maintenance approach

How to write the target document specified in `targets`, and how to choose the approach (`approach`) of kata maintenance, are as follows.

### 3.1. When targeting a deliverable

- **Target (`targets`)**: Specify the document ID (doc id) of a deliverable defined in the deliverable catalog (DCT) (e.g. `prj-0001:cxd-specdojo`, `specdojo:exec-config-guide`). For a product deliverable, the canonical form of `local_id` (`<project-id>:<local_id>`) is also accepted. Even a deliverable whose document file has not been created yet is resolved in the catalog if it is defined there, and can be filed and executed. See “Validation of combinations and errors” for the conditions for targeting a deliverable not in the catalog.
- **Approach (`approach`)**: Choose according to the purpose from the approaches that create or revise deliverables (such as `draft` (investigate the context and draft), `fully-guided` (polish an existing deliverable), `recipe-guided`, `freeform`, `bootstrap`, `retrofit`, `cross-deliverable-dedup`, and `cross-deliverable-check` (read the documents through and cross-check them before the grading)).

The edit plans of `draft`, `fully-guided`, and `recipe-guided` expand `evidence_refs` of the catalog into the “Implementation evidence and dependencies not yet created” section. The listed implementation is read-only, and is not included in the range where changes are permitted or in what is committed. Also when there are no `evidence_refs` or there is no catalog, that alone does not stop it. A `depends_on` document not yet created is shown in inline code with “not created”; proceed without guessing its content, leaving `_TODO_` / `_ASSUMPTION_` and the next action. See the [[specdojo:ryu-guide|Ryu Guide]] for which basis to use when materials disagree.

### 3.2. When targeting a kata

To revise an existing kata, choose `*-maintenance`; to create a new kata, choose `*-authoring`, according to the type of kata. In both, the normal direction of reference “deliverable → kata” is reversed, and the kata itself becomes the target of editing.

- **Target (`targets`) when revising an existing kata**: Specify the document ID (doc id) of the kata (e.g. `specdojo:pjr-rulebook`). It is resolved with the document index (doc-index).
- **Target (`targets`) when creating a new kata**: Specify a kata ID that does not exist yet in the form `<kata_authority>:<name>-<type>`. If there is an authoring source, specify it by repeating `--source` (may be omitted).

| Type of kata | approach for revising an existing one | approach for creating a new one | Target documents                                                                |
| ------------ | ------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------- |
| rulebook     | `rulebook-maintenance`                | `rulebook-authoring`            | Creation rules, discipline, quality criteria (e.g. `specdojo:pjr-rulebook`)     |
| recipe       | `recipe-maintenance`                  | `recipe-authoring`              | Execution steps, operation recipes (e.g. `specdojo:exec-human-finalize-recipe`) |
| sample       | `sample-maintenance`                  | `sample-authoring`              | Actual examples, sample deliverables                                            |
| template     | `template-maintenance`                | `template-authoring`            | Skeletons, templates (e.g. templates of tickets and deliverables)               |

The following is an example of filing a ticket that creates a new rulebook with an existing document as the authoring source. Execution after filing is the same as “Flow of the execution steps”.

```bash
specdojo register add \
  --project <project-id> \
  --type todo \
  --title "Create a rulebook for payment design" \
  --topic payment-rulebook-authoring \
  --approach rulebook-authoring \
  --target <kata_authority>:payment-rulebook \
  --source <source-doc-id-or-path> \
  --owner DEV
```

See the [[specdojo:kata-guide|Kata Guide]] for when to use `bootstrap`, which creates a deliverable and kata as a set, instead, the forms that can be written in `--source`, and the location.

## 4. Validation of combinations and errors

When the combination of `approach` and target is wrong, it is validated **at the time of filing and updating (`register add` / `register update`) and at the time of execution (`exec run --register` / `exec plan --register`)**, and stops with an error.

- When a kata maintenance approach such as `rulebook-maintenance` is specified for a deliverable, or a deliverable creation approach such as `fully-guided` is specified for a kata document, it is refused as a type mismatch.
- It is also an error when the target cannot be resolved under the following conditions.
  - Deliverables: In a project with a catalog configured, they are resolved with the catalog. For a document not in the catalog, both `--target-path` and `--target-rulebook` are needed. In a project without a catalog, an existing document is resolved from the document index and frontmatter, and a new document needs the same two specifications. See “register add” in the [[specdojo:command-reference-register|CLI Command Reference (register)]] for details such as the approaches that can be used without a catalog.
  - Existing kata (`*-maintenance`): Resolved with the document index.
  - New kata (`*-authoring`): An ID not yet created is accepted. It is an error when an existing ID is specified or when the authoring source in `--source` is not found.
- It is also an error when `--target` is omitted while `approach` is specified, or when the number of targets does not follow the rule in “Filing a ticket and specifying approach and target”.

## 5. Generation of the plan and handling of owner

The plan generated by `exec run --register` (or `exec plan --register`) is not a normal register plan but a plan that uses the approach templates shared with schedule.

- **Combining the done criteria**: **Both** the `done_criteria` of the deliverable catalog (DCT) and the conditions written in the “Done criteria” section of the ticket **appear in the plan**. The `done_criteria` of the DCT are the base, and the done criteria of the ticket are written together as additional conditions.
- **Plan for kata maintenance**: The document ID of the specified kata is the target of editing. If there is a deliverable in the catalog that uniquely declares the kata, it is written together as the basis; when it is shared or not declared, a maintenance plan for the kata alone is generated.
- **Handling of owner**: It does not refer to `owner_rules` used for schedule tasks (automatic resolution rules per track), and **uses `owner` of the ticket (e.g. `DEV`) as is as the owner of the plan**.

## 6. Flow of the execution steps

The series of command execution steps from filing to completion is as follows.

```bash
# 1. File the todo ticket (see the example in “Filing a ticket and specifying approach and target” for the command)

# 2. (Optional) Check in advance the content of the plan to be generated
specdojo exec plan --project <project-id> --register <PJR-ID>

# 3. Execute the agent isolated in a worktree
specdojo exec run --project <project-id> --register <PJR-ID> --worktree

# 4. When the agent succeeds, the deliverable is merged into the integration branch and the ticket moves to the review status
#    Check the deliverable and the “Results” section of the ticket, and close it if there is no problem
specdojo register close \
  --project <project-id> \
  --id <PJR-ID> \
  --conclusion "Revised the configuration guide and passed validation"
```

## 7. Creating step by step by passing context

When creating a deliverable from scratch, or when investigation such as choosing a technology stack is involved, proceed step by step in separate tickets from creating the skeleton of the deliverable to filling in the context, drafting (`draft`), polishing (`fully-guided`), and finalization by a human (`finalize`).

### 7.1. Five stages and division of roles

The flow of creating a deliverable divides the roles in the following five stages.

| Stage                             | Who executes | approach       | Role and how to proceed                                                                                                                                                                                                                   |
| --------------------------------- | ------------ | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Create the skeleton (scaffold) | CLI / human  | -              | Generate the file skeleton of the deliverable with `deliverable scaffold`                                                                                                                                                                 |
| 2. Fill in the context            | Human        | -              | Fill in `_CONTEXT_:` in the deliverable, or pass premises, constraints, and instructions entrusting an investigation with `Inputs` of the ticket (`--input`)                                                                              |
| 3. Draft (draft)                  | agent        | `draft`        | Investigate, select, and draft the range entrusted in the context. Show the selected values as proposals, and record the sources and reasons for the selection in the result. Delete the reflected `_CONTEXT_:` and copy it to the result |
| 4. Polish (refine)                | agent        | `fully-guided` | Polish the structure, terms, and consistency of the existing deliverable against the kata (rulebook / recipe / sample) (only for polishing). Do not make new investigations or add external information                                   |
| 5. Finalize (finalize)            | Human        | `finalize`     | Confirm `done_criteria` and that no unreflected context instructions (remaining `_CONTEXT_:`) exist, and promote the `status` of the deliverable to `ready`                                                                               |

### 7.2. Splitting tickets and linking them with `depends_on`

To proceed with this flow in the project register (register), file each stage of `draft`, `fully-guided`, and `finalize` as a ticket (`todo`), make it depend on the preceding task with `depends_on`, and execute them in order.

For example, the steps for creating a detailed technology stack definition (TSD) of the frontend step by step with the instruction “write it with the mainstream technology stack for static sites” are as follows.

```bash
# 1. Create the skeleton
# To create by specifying just one deliverable in the catalog:
specdojo deliverable scaffold \
  --project prj-0001 \
  --target prj-0001:tsd-frontend-site

# To create a skeleton of a deliverable not in the catalog, specify --target-path and --target-rulebook:
specdojo deliverable scaffold \
  --project prj-0001 \
  --target prj-0001:tsd-custom-tool \
  --target-path docs/ja/projects/prj-0001/architecture/tsd-custom-tool.md \
  --target-rulebook specdojo:tsd-rulebook
```

`deliverable scaffold` can create a skeleton by specifying just one deliverable with `--target <doc-id>`. For a deliverable not in the catalog, add `--target-path` and `--target-rulebook`. Also, even for a rulebook without a template (with no declaration of `template`, or with `not-needed`) such as `specdojo:tsd-rulebook`, a skeleton of the minimum structure (frontmatter, headings, and `_TODO_` in the body) is generated. At that time, `type` in the skeleton frontmatter is set automatically to `deliverable_type` of the rulebook (`architecture` for a TSD; `project` if not declared), so it can pass the `frontmatter-deliverable-type` validation of `docs-lint` as is.

```bash
# 2. Fill in the context in the deliverable (or pass it with --input of the ticket)
#    Write it as follows in the first section and so on of the generated docs/.../tsd-frontend-site.md:
#    _CONTEXT_: Investigate the mainstream technology stack for static sites (such as Astro), and draft the reasons for adoption, overall structure, and introduction steps.

# 3. File the ticket for the draft (draft) (premises obtained from a dialogue can also be passed with --input)
specdojo register add \
  --project prj-0001 \
  --type todo \
  --title "Draft the frontend TSD (draft)" \
  --topic tsd-frontend-draft \
  --difficulty medium \
  --approach draft \
  --target prj-0001:tsd-frontend-site \
  --input "Investigate and select the mainstream technology stack for static sites (such as Astro)" \
  --owner DEV

# 4. File the ticket for polishing (fully-guided), and make it depend on the draft ticket
specdojo register add \
  --project prj-0001 \
  --type todo \
  --title "Polish the frontend TSD (fully-guided)" \
  --topic tsd-frontend-refine \
  --difficulty medium \
  --approach fully-guided \
  --target prj-0001:tsd-frontend-site \
  --depends-on <DRAFT-PJR-ID> \
  --owner DEV

# 5. File the ticket for finalization (finalize), and make it depend on the fully-guided ticket
specdojo register add \
  --project prj-0001 \
  --type todo \
  --title "Finalize the frontend TSD (finalize)" \
  --topic tsd-frontend-finalize \
  --difficulty easy \
  --approach finalize \
  --target prj-0001:tsd-frontend-site \
  --depends-on <REFINE-PJR-ID> \
  --owner PO
```

### 7.3. Sequential execution and handoff

Execute the filed tickets following the order of `depends_on`.

1. **Executing the draft (draft)**:
   Run `exec run --register <DRAFT-PJR-ID> --worktree`. The agent reads `_CONTEXT_:` in the deliverable and `Inputs` of the ticket, investigates the technology stack, and drafts. The reflected `_CONTEXT_:` is deleted, and the original instruction and the reasons for the selection are recorded in the result of draft. After the execution is completed, check the content and run `register close`.
2. **Executing the polishing (fully-guided)**:
   When draft is completed, run the subsequent `exec run --register <REFINE-PJR-ID> --worktree`. The agent polishes the draft created by draft to conform to the rulebook and recipe. In this stage, it does not make external investigations, and organizes the structure and descriptions of the existing draft. After the execution is completed, check the content and run `register close`.
3. **Finalization by a human (finalize)**:
   A human checks the deliverable, confirming that it meets `done_criteria` and that no unreflected `_CONTEXT_:` remains. If there is no problem, promote `status` to `ready` and close the ticket.

To execute them together at night or automatically, schedule them in one queue with `exec queue` and run them in order (“exec queue” in the [[specdojo:command-reference-exec|CLI Command Reference (exec)]]).

A subsequent item with `depends_on` does not start until the preceding item becomes `done` or `decided`. If the item stays in `review` even though the integration is finished, the subsequent stage becomes an error and the queue stops there. To run them in succession in a queue, add `--post-review` to the preceding stage so that an item that passed the review after integration is closed automatically.

```bash
specdojo exec queue add 20261206-tsd-draft --project prj-0001 \
  --step "exec run --register <DRAFT-PJR-ID> --worktree --post-review" \
  --step "exec run --register <REFINE-PJR-ID> --worktree"
specdojo exec queue run 20261206-tsd-draft --project prj-0001
```

A `todo` that did not pass the review becomes `waiting`, and the reason is left in `block_reason` of the ticket. Its output is already integrated, and the queue stops as a failure of that stage (`stopped`). Check the findings in the review result, and continue in one of the following ways.

- A fix is needed: add what to fix to the ticket, and run the same `exec queue run`. The queue starts from the stage where it stopped and runs the same item again with `--post-review`. If the item passes the review, the queue proceeds to the subsequent stages.
- No fix is needed: make the “Work content” table of the ticket match the actual work, and run `register close`. Cancel the stopped queue, then create a queue of only the remaining stages under another ID and run it.

```bash
specdojo exec queue cancel 20261206-tsd-draft --project prj-0001 --msg "DRAFT is already closed"
specdojo exec queue add 20261206-tsd-refine --project prj-0001 \
  --step "exec run --register <REFINE-PJR-ID> --worktree"
specdojo exec queue run 20261206-tsd-refine --project prj-0001
```

`exec run --register` for an item that became `done` is an error, so running the same queue after the close stops again at the stage where it stopped. When you ran the item again outside the queue and it became `done`, recreate the queue from the remaining stages in the same way.

See “Review after register integration and automatic close” in the [[specdojo:exec-operation-guide|exec Operation Guide]] for the transition for each verdict. Finalization (finalize) is done by a human, so do not put it in the queue.
