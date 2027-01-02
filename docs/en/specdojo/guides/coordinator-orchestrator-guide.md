---
specdojo:
  id: specdojo:coordinator-orchestrator-guide
  type: guide
  status: draft
  based_on:
    - specdojo:register-operation-guide
    - specdojo:orchestrator-operation-guide
    - specdojo:routine-operation-guide
    - specdojo:project-move-guide
  translated_from:
    locale: ja
    source_hash: ad821913eaf972ab9718b34f8985d653ebd2affa331350e5b0e32799a0896550
    date: "2027-01-02"
---

# Coordinator Orchestrator Design Guide

This guide explains the design of the coordinator orchestrator (`coordinator-orchestrator`; “the coordinator” below), which reads the registers of several projects together, creates an execution plan for one day, and grants autopilot only to the items in a plan that the user has approved. It is a mechanism for reducing the user's effort of looking at the register and giving instructions for each project to one plan approval a day, while leaving the approval of execution and the judgment of completion to people.

**Audience**

- Developers who implement the coordinator, and users who set up and operate a coordinator project

**What you will learn from this document**

- The flow of the coordinator's work and the command for each stage, how the open items of all projects are read, the execution plan and the record of its approval, the checks when autopilot is granted and how disallowed operations are stopped, how to place the coordinator project and how to move it to a new repository, notification of register changes to the TUI, and the remaining work and unresolved matters

**What to read next**

- See “coordinator” and “orchestrator” in the [[specdojo:command-reference-orchestrator|CLI Command Reference (Orchestrator)]], and “register” in the [[specdojo:command-reference-register|CLI Command Reference (register)]], for the options, input and output, and exit codes of the commands.
- See “Keys of `coordinator` and `coordinated_by`” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for how to write the configuration keys and how they are checked.
- See “Approving the done criteria and putting an item in the night queue” in the [[specdojo:register-operation-guide|Register Operation Guide]] for overnight runs and autopilot approval.

## 1. Premises and scope

This guide covers the reasons for the design and the flow of operation; the three references listed in “What to read next” (orchestrator, register, and configuration) are authoritative for the specifications of the commands and settings. The `coordinator` commands, `register changes`, and `orchestrator attach` mentioned in this guide are already implemented. The following three remain.

- Checking by running through one full day, and deciding whether to enable the routines (“Proposal for dividing the child todos”).
- Limits on the number of items the coordinator files and on the depth of the chain (“Proposal for limits on cost and on the chain of filing”).
- Checking the change notification in actual use (“Proposal for dividing the implementation”).

### 1.1. What has been decided

| Decision | Content                                                                                                                                                                                                                                                                                                                                                                       |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PJR-9C2B | The coordinator's management is built from the epics, the schedule (`sch-milestones.yaml`), and the cross-project todos of a project for the coordinator, without adding a new type to the register. If something appears that the existing types cannot represent, a decision on adding a type is filed.                                                                     |
| PJR-M9H2 | The plan is approved as a whole. The allowed operations are reading, proposing a plan, granting autopilot to approved items (a reference to the record of approval is required), filing, and sending reminders. The limits are shown in “Checks when granting”. The reserved name is `coordinator-orchestrator`, and the location is `prj-0000` in specdojo-specdojo.         |
| PJR-ERGC | Items filed from another repository are identified by `origin_repository` of the add event, so that projects with the same ID are not confused.                                                                                                                                                                                                                               |
| PJR-5425 | The receiving orchestrator reads the inbox (`pjr-inbox.md`) at the start of a session and at breaks in the work.                                                                                                                                                                                                                                                              |
| PJR-S7N9 | A watch in `specdojo` detects changes in the register from Git refs, and a PTY wrapper conveys them to the TUI. Injection is limited to a fixed short notification, only while the TUI is waiting for input, and only as a trigger for reading; the check with `doctor` at breaks in the work is also kept. `node-pty` is used for the PTY (approved by indie on 2026-12-14). |

### 1.2. Behavior confirmed in the current implementation

The coordinator is built on the following behavior of the register and overnight runs.

| Behavior                                                                                                                                                                                                                                               | Basis (file and function)                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| An overnight run selects, in ID order, the `open` todos and issues with `autopilot: approved` in one project, and executes them, skipping those stopped by dependencies. References to a plan or an approval are not part of the selection conditions. | `src/orchestrator/night.ts` (`selectApprovedNightItems`, `runNightOrchestrator`)   |
| For a failure that needs an operation outside the approved range, it files an issue that has the original item in `derived_from`, with `--by night-orchestrator`.                                                                                      | `src/orchestrator/night.ts` (`requiresDerivedApproval`, `addDerivedApprovalIssue`) |
| Writing to another project is limited to `register add` and to the coordinator's `register update` that changes only autopilot. If the project is in another repository, the CLI of that repository is started and the operation is delegated to it.   | `src/register/cross-project.ts`, `src/register/external-project.ts`                |

## 2. The coordinator's work and commands

### 2.1. Flow

```mermaid
flowchart LR
  A["Read<br/>coordinator collect"] --> B["Plan proposal<br/>coordinator plan draft"]
  B --> C["Approval by the user<br/>coordinator plan approve"]
  C --> D["Granting autopilot<br/>coordinator grant"]
  D --> E["Overnight run of each project<br/>orchestrator night"]
  E --> F["Receiving the results<br/>The next collect"]
  F --> A
```

| Stage                 | Performed by                                  | Commands used                                                                                                |
| --------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Read                  | Coordinator                                   | `coordinator collect`                                                                                        |
| Plan proposal         | Coordinator                                   | `coordinator plan draft --commit` (files the decision of the plan in `prj-0000`)                             |
| Approval              | User                                          | `coordinator plan approve --commit` (calls `register close` internally)                                      |
| autopilot             | Coordinator                                   | `coordinator grant` (internally calls `register update --autopilot approved --approval-ref` of each project) |
| Execution             | The routine of each project                   | `routine run --due` → `orchestrator night` → `exec run --register`                                           |
| Receiving the results | Coordinator                                   | `coordinator collect`, and the morning report of each project (`execution/reports/night-orchestrator/`)      |
| Filing and reminders  | Coordinator                                   | `register add --project <id> --type todo\|question\|note --from <item in prj-0000> --commit`                 |
| close and so on       | The orchestrator of each project and the user | `register close`, `reject`, `defer`                                                                          |

- `plan draft` and `plan approve` need `--commit`. `grant` and the receiving side read the plan from Git refs, not from the working tree, so a filing or an approval that has not been committed is invisible to them, and nothing can be granted.
- The instruction body (skill) of the coordinator reads the JSON of `collect`, selects items from the due dates, priorities, dependencies, `due_on` of epics, and `sch-milestones.yaml`, and writes the `--input` of `plan draft`. The decision on what to select is left to the agent, and the checks are left to the commands.
- View the progress across projects with `coordinator dashboard`.
- `coordinator` is an independent group of commands, not placed under `orchestrator`. This is because `orchestrator` covers work within one project, and the coordinator works across projects.

## 3. Reading the open items of all projects together

### 3.1. Declaring the managed projects

Write the projects to manage as one array in `coordinator.manages` of the coordinator project, and have each managed side point to the coordinator with `coordinated_by.project` (a configuration example is in “Example of the declarations”). The value is an ID in `projects` for a project in the same repository, and an alias in `external_projects` for one in another repository. The difference in location is confined to resolving the value, so that the way of reading does not have to change even when the coordinator is moved to another repository.

### 3.2. Reading in the same form

`collect` reads both projects in the same repository and projects in other repositories from Git refs. See “coordinator collect” in the [[specdojo:command-reference-orchestrator|CLI Command Reference (Orchestrator)]] for the refs it reads, how IDs are displayed, the handling of projects that cannot be read, and the exit codes. The reasons for this form are as follows.

- Reading from refs is not affected by unfinished changes in the working tree or by the state of the worktrees of other runs. The refs are selected with `existingRegisterRefs` (`src/register/ref-snapshot.ts`), which is shared with the other reads.
- The key of a project that was read is `(project_id, repository)`, and the real path of the main working tree is used for the comparison. This is to avoid confusing a project with the same ID in another repository (PJR-ERGC), or another repository with the same directory name. The displayed `repository` is the directory name.

### 3.3. Output columns

| Column                                         | Content                                                                                                                                                                              |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ref`                                          | `<label>:PJR-XXXX`                                                                                                                                                                   |
| `project_id`                                   | The ID of the item's project                                                                                                                                                         |
| `repository`                                   | The name of the item's repository                                                                                                                                                    |
| `id`, `title`                                  | The ID and title of the item                                                                                                                                                         |
| `type`, `status`                               | The type and status                                                                                                                                                                  |
| `priority`, `difficulty`, `due_on`, `start_on` | The values in the ticket. `null` for those that do not exist                                                                                                                         |
| `depends_on`                                   | `refs` (dependencies), `blocked`, and `reason`. Whether it is blocked is judged in the same way as `registerDependencyBlockReason` (`dependencyBlockReason`)                         |
| `epic`                                         | The parent epic (the reference in `derived_from` whose type is epic)                                                                                                                 |
| `autopilot`                                    | `value` (`approved` or `null`), `by` (the actor who granted it), and `approval_ref` (the reference to the approval in the update event that granted it; `null` if there is none)     |
| `inbox`                                        | `listed` (whether it is untriaged and listed in the inbox) and `origins` (where it was filed from). Judged in the same way as `collectRegisterInboxEntries` (`registerInboxOrigins`) |
| `last_event`                                   | `ts`, `action`, and `actor` of the last event                                                                                                                                        |

These are the columns of `rows` in the JSON. The row of a project that cannot be read has only `ref` (`<label>:`), `project_id`, `repository`, `status: "unreadable"`, and `reason`.

## 4. The execution plan and the record of approval

### 4.1. Location and format

The execution plan is represented as a `decision` item in `prj-0000`, and no new type is added to the register (PJR-9C2B). See “coordinator plan” in the [[specdojo:command-reference-orchestrator|CLI Command Reference (Orchestrator)]] for the sections and table columns that `plan draft` writes.

| What                        | Location and representation                                                                                                                           |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Execution plan              | A decision in `prj-0000`. The items of the plan remain in the table in “Decision”, and the basis of the plan (the commits that were read) in “Inputs” |
| Approval by the user        | The event of `register close` (`decided`) of the decision. `actor` is a human, and `reason` begins with `plan-digest=sha256:<hex>`                    |
| Withdrawing the approval    | Reopen the decision with `register reopen`. Nothing can be granted with an open plan                                                                  |
| Overall plan and milestones | The epics in `prj-0000` and `schedule/sch-milestones.yaml`                                                                                            |

Even when a plan is reopened, the autopilot of the items already granted remains. An overnight run selects items with `autopilot: approved` without looking at the plan, so to stop the execution as well, cancel it for each item with `register update --autopilot -` (see “Approving the done criteria and putting an item in the night queue” in the [[specdojo:register-operation-guide|Register Operation Guide]] for how to write it).

A decision was chosen because approval can then be represented by an existing record of a human decision, the transition to `decided`, and because this fits with not allowing the coordinator to close items. If the coordinator approved a plan by itself, it would cross the line that disallows close, so the approval is stopped.

### 4.2. Validity period of the plan and detection of tampering

- A plan is valid until the end of the date in its title. Nothing can be granted with a plan past its period.
- `plan approve` leaves the digest of the table in “Decision” in `reason` of the close, and the granting side recalculates it from the current table and compares them. If the table is rewritten after the approval, the grant is refused.
- The reference to the approval on the granting side is left in `approval_ref`, a dedicated field of the update event (PJR-4H83). `reason` is free text that people also use, so the field was separated so that `autopilot.approval_ref` of collect does not rely on parsing a string.

## 5. Autopilot with approval, and disallowed operations

### 5.1. Checks when granting

`coordinator grant` calls `register update --autopilot approved --approval-ref` of the receiving project for each item in the plan. The checks are performed on both the coordinator's side (`grant`) and the receiving side (`register update`). The checks on the receiving side are authoritative, and those on the coordinator's side are performed in advance to avoid useless starts. See autopilot with approval in “register update” in the [[specdojo:command-reference-register|CLI Command Reference (register)]] and “coordinator grant” in the [[specdojo:command-reference-orchestrator|CLI Command Reference (Orchestrator)]] for the list of checks, the categories of results, and the exit codes.

The division of the checks and the reasons are as follows.

- Only the coordinator's side checks the daily limit, because the receiving side can read only the events of its own project and cannot count the total. The limit is the setting `coordinator.limits.daily_autopilot` (default 10); `plan draft` checks the number of items in the plan, and `grant` checks the number granted on that day across all managed projects.
- The number of concurrent items per project is not checked. The number of items that run in one night is left to the parallelism of the overnight run (`--parallel`) (the addition to PJR-M9H2 on 2026-12-13).
- `<project>` in the reference is written as the name of the coordinator seen from the receiving side (the value of `coordinated_by.project`). When the operation is delegated to another repository, it is rewritten to the alias so that the receiving side can look up the coordinator's register from its own declaration alone.
- When the CLI of the receiving side does not have `--approval-ref`, the grant itself is not passed. An old CLI has no check of the approval, so this avoids creating a path that sends `--autopilot approved` without a reference under the name `coordinator-orchestrator`.
- `ref` and `repository` in the table of the plan are values seen from the coordinator. The receiving side resolves `manages` of the coordinator, builds the expected `ref` from the value with the same `(project_id, repository)` as itself, and compares it with the table. This is to avoid confusing it with a project of the same ID in another repository.

### 5.2. Where disallowed operations are stopped

| Disallowed operation                         | Where it is stopped                                                                                                                                                                                        |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| close, reject, and defer                     | The register commands refuse everything other than the allowed operations (the table in “Handling of the reserved name `coordinator-orchestrator`”). They refuse it within the coordinator project too     |
| autopilot without approval                   | `register update` of the receiving side (“Checks when granting”)                                                                                                                                           |
| Changes to deliverables and src              | The settings of the coordinator's agent (writing is limited to `base_path` of `prj-0000`), and refusal of `coordinator-orchestrator` in `--by` of exec (it cannot be the actor of a claim or an execution) |
| push and release                             | The settings of the coordinator's agent refuse `git push`, `guarded-push`, `git tag`, and `npm publish`. `guarded-push` remains only for the interactive orchestrator                                      |
| Approval of a plan by the coordinator itself | `plan approve` requires a `human` in the roster for `--by`, and the settings of the coordinator's agent refuse `plan approve` and `register close`                                                         |

`config scaffold --coordinator` places the settings of the coordinator's agent (“Placing the coordinator project”). The originals are in `templates/coordinator/`.

- claude: in `.specdojo/claude/settings.coordinator.json`, `permissions.allow` limits `Edit` and `Write` to `base_path` of the coordinator project and `tmp/`, and `permissions.deny` refuses `git push`, `guarded-push`, `git tag`, `npm publish`, `register close`, `coordinator plan approve`, and `exec`.
- codex: it is started with `base_path` as the working folder, which narrows the write range of the sandbox. The refusals are expressed in `<base_path>/.codex/rules/coordinator.rules` (`forbidden` of `prefix_rule`). If they were in `.codex/rules/` at the top level, close and `guarded-push` would be refused to the orchestrators of the other projects in the same repository too. The rules are read only when this folder is trusted in Codex.

With either provider, `orchestrator launch` adds the repositories declared in `external_projects` and in `repos` of the coordinator to the places where editing is allowed. Do not declare `repos` to change in the coordinator project.

`--by` is not authentication, so the commands alone cannot stop an agent from using the name of a person. What stops that is the settings of the coordinator's agent (the refusal patterns for Bash); the role of the command checks is to stop errors and mix-ups.

### 5.3. Handling of the reserved name `coordinator-orchestrator`

The allowed operations differ by the target project, and are judged with `RESERVED_ACTOR_PERMISSIONS` in `src/shared/specdojo-members.ts`. The existing reserved names are allowed all operations.

| Target project      | Types allowed in `add`               | Range allowed in `update`                                                                                |
| ------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Managed project     | todo, question, note                 | Updates of autopilot only (`--autopilot approved` with `--approval-ref`, and `--autopilot -`)            |
| Coordinator project | epic, decision, todo, question, note | In addition to the above, updates of epics, decisions, and todos (such as rewriting the table of a plan) |

## 6. Placing and moving the coordinator project

### 6.1. Placing the coordinator project

Place the coordinator in the same repository as the projects it manages. Write the settings of all projects and the declarations of the coordinator in one settings file on `main`; keep the project documents and registers out of `main`, on the integration branch of each project. In both procedures, `npx specdojo orchestrator brief --project prj-0000` shows how to continue. It counts the projects that are not ready yet and shows the remaining preparation as the next step.

#### 6.1.1. Using a coordinator from the first setup

These are the steps right after `npx specdojo init`, before the first commit to `main`. The coordinator runs in the repository itself, and the managed projects are placed next to it in `<repo>-<project-id>`.

1. First decide the IDs of all projects, and the locations and integration branches of the repositories to change. Avoid an ID that another register already uses, because `Refs` in a commit would no longer tell which item it means.
2. Decide once whether to publish the registers or work only locally, and add the coordinator and the managed projects to the settings with the same answer.

   ```bash
   npx specdojo project add --project prj-0000 --name "Coordinator" --sync
   npx specdojo project add --project prj-0001 --name "Ordering renewal" --sync \
     --repo order=../order --repo-branch order=develop
   npx specdojo project add --project prj-0002 --name "Inventory renewal" --sync
   ```

3. Place the declarations, skill, permission settings, playbook, and start script of the coordinator.

   ```bash
   npx specdojo config scaffold --coordinator --project prj-0000 \
     --manages prj-0001 --manages prj-0002 --provider claude
   ```

4. The user makes the first commit to `main`, leaving out the documents of the coordinator. When you use `sync`, then register the remote and push `main`.

   ```bash
   git add . ":(exclude)docs/ja/projects/prj-0000"
   git commit -m "chore: initialize SpecDojo project"
   ```

5. Switch the repository itself to the integration branch of the coordinator, and prepare each project.

   ```bash
   git switch -c project/prj-0000/develop main
   npx specdojo project prepare --project prj-0000
   npx specdojo project prepare --project prj-0001
   npx specdojo project prepare --project prj-0002
   ```

6. As guided, commit the created rosters and other files to each integration branch. When you use `sync`, push the integration branches with the approval of the user, and run `register branch-push` for each project.
7. File the first items, and confirm with `npx specdojo coordinator collect --project prj-0000` that all managed projects can be read.
8. Start the coordinator with `npm run orch:coordinator:claude` (`npm run orch:coordinator:codex` for Codex).

#### 6.1.2. Adding a coordinator during operation

1. On a branch cut from `main`, add the coordinator project to the settings. Skip this if it already exists. When the settings of a managed project exist only on its integration branch, bring them into `main` first.

   ```bash
   npx specdojo project add --project prj-0000 --name "Coordinator"
   ```

2. Place the declarations, skill, permission settings, playbook, and start script of the coordinator. First use `--dry-run` to check the files to write and the difference in the settings.

   ```bash
   npx specdojo config scaffold --coordinator --project prj-0000 \
     --manages prj-0001 --manages prj-0002 --provider claude --dry-run
   npx specdojo config scaffold --coordinator --project prj-0000 \
     --manages prj-0001 --manages prj-0002 --provider claude
   ```

3. Commit the changes outside `base_path` of the coordinator, and have the user merge them into `main`. Keep what is inside `base_path`, such as the playbook, out of `main`.
4. Prepare the integration branch, the working tree, and the register with `npx specdojo project prepare --project prj-0000`. The folder of the current project does not move; the coordinator is placed next to it in `<repo>-prj-0000`. To run the coordinator in the repository itself, add `--no-worktree` and switch to the integration branch as guided.
5. In the working tree of the coordinator, run `config scaffold --coordinator` of step 2 again to place the playbook and the other files, and commit them to the integration branch together with the rosters. Check the `docs/ja/projects/prj-0000/` left where you ran step 2, and delete it.
6. Merge `main` into the integration branches of the managed projects too. Confirm with `npx specdojo coordinator collect --project prj-0000` that all managed projects can be read, and start the coordinator.

To add a project later, run `project add`, and `config scaffold --coordinator` with that project in `--manages`, on a branch cut from `main`. Only the declarations are added, and the files already placed do not change. See “config scaffold” in the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]] for what is written and the conditions under which it stops.

### 6.2. Example of the declarations

In specdojo-specdojo, `prj-0000` is the coordinator project, and `coordinated_by` is written on the managed side (PJR-T9N4).

```json
{
  "current_project": "prj-0001",
  "external_projects": {
    "prj-0002": { "path": "../specdojo-prj-0002", "project_id": "prj-0002" }
  },
  "projects": {
    "prj-0000": {
      "base_path": "docs/ja/projects/prj-0000",
      "project_register_path": "controls/project-register",
      "schedule_path": "schedule",
      "execution_path": "execution",
      "routines_path": "routines",
      "jobs_path": "jobs",
      "members_path": "030-project-management/pm-members.yaml",
      "coordinator": {
        "manages": ["prj-0001", "prj-0002"],
        "limits": { "daily_autopilot": 10 }
      }
    },
    "prj-0001": {
      "coordinated_by": { "project": "prj-0000" }
    }
  }
}
```

In the repository of prj-0002, add an alias that points to the coordinator, and `coordinated_by`. `config scaffold --coordinator` does not rewrite the settings of another repository, so add these declarations there before passing a project in another repository to `--manages`.

```json
{
  "external_projects": {
    "coordinator": { "path": "../specdojo-specdojo", "project_id": "prj-0000" }
  },
  "projects": {
    "prj-0002": {
      "coordinated_by": { "project": "coordinator" }
    }
  }
}
```

The receiving side confirms the reference to the approval by looking up the refs of the coordinator's register from this declaration.

### 6.3. Moving it to a new repository

1. Stop the coordinator's routines, and set the open plans to `decided` or `rejected`.
2. Move `prj-0000` to the new repository (e.g. `../specdojo-coordinator`) by the steps in the [[specdojo:project-move-guide|Project Move Guide]]. Do not change the ID of the project.
3. In `external_projects` of the settings of the new repository, declare an alias for every project listed in `manages`. If any of them is missing, `coordinator collect` cannot resolve the value in `manages`, and stops with a configuration error without reading anything.
   - `prj-0001` becomes a project in another repository after the move, so declare it newly (e.g. `prj-0001` → `../specdojo-specdojo`).
   - For `prj-0002`, copy the declaration in the settings of specdojo-specdojo, and adjust `path` to the location seen from the new repository (e.g. `prj-0002` → `../specdojo-prj-0002`).
   - If you give the aliases the same names as the values in `manages` before the move, `manages` and `ref` of collect do not change.
4. Remove `prj-0000` from `projects` of specdojo-specdojo, and add to `external_projects` an alias that points to the new repository. Give the alias the value of `coordinated_by.project` before the move (`prj-0000`) as its name. Then `coordinated_by` does not have to be rewritten, and the `approval_ref` values granted before the move (`prj-0000:PJR-XXXX`) can also be looked up from the same declaration. With a different name, the old references no longer point to the coordinator, and the checks on the receiving side refuse them. An alias with the same name cannot be placed while `prj-0000` remains in `projects`. On the prj-0002 side, rewrite only `path` of the alias.
5. Compare the result of `coordinator collect --format json` with that before the move, and confirm that `ref` and the items match.

The coordinator's records exist only in `prj-0000`, and only the filings and the autopilot events remain on the side of each project.

### 6.4. Integration test viewpoints for confirming that it can be moved

| Viewpoint                  | What to confirm                                                                                                                                          |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reading in the same form   | `prj-0000` in repository A reads `prj-0001` in the same repository and `prj-0002` in another repository B, and outputs them with the same columns        |
| Confusing the same ID      | When repository B also has `prj-0001`, the two are read separately by the values in `manages`, and a grant reaches only the one that was declared        |
| Reading after the move     | After `prj-0000` is moved to repository C and the declarations are rewritten, the set of `ref` values of `collect` is the same as before the move        |
| Granting after the move    | A plan made after the move can grant, and the `approval_ref` of an item granted before the move can also be read in the checks on the receiving side     |
| Errors in the declarations | A project without `coordinated_by`, and a `manages` in which two values become the same key, are refused                                                 |
| Limit and approval         | Items beyond the daily limit, and plans that have no approval, are past their period, have a digest mismatch, or were closed by a non-human, are refused |

The test creates three Git repositories in a temporary directory, and starts `dist/specdojo.js` as the CLI of the receiving side, like the test of delegating `register add` to another repository (`tests/src/coordinator/move.integration.test.ts`, PJR-555V). Checks for which two repositories are enough are left to the integration tests of collect (PJR-QYGZ), the plan (PJR-QP49), and the grant (PJR-4H83).

### 6.5. Viewing the documents of the managed projects together

When you run `dev` of the documentation site in the working tree of the coordinator, it shows, on one screen, the documents of the coordinator, the documents of all projects in `coordinator.manages`, and the product documents of the `repos` of each project.

```bash
npm install --save-dev @specdojo/docs-site
npx specdojo config scaffold --coordinator --project prj-0000 --provider claude
npm run docs:dev
```

The second line adds the `docs:dev` script after the package is installed. An existing `docs:dev` is not changed. If that script calls `specdojo-docs-site dev .`, you can use it as it is.

- Move between them from the project menu and the product menu at the top, whose labels are in Japanese. When different repositories have projects with the same ID or products with the same name, they are shown separately, and the alias or a similar name is added to the heading. When several projects use the same product repository, it is shown only once.
- Edits, additions, and deletions appear without a restart. The sidebar and `[[id]]` links are up to date after you reload the page. When you change settings such as `manages` or `repos`, restart the development server (press `r` in the terminal).
- `[[id]]` is resolved from the viewpoint of the project of the document in which it is written, and leads to the page on the screen when that document is displayed. An ID whose destination cannot be narrowed down to one is not made a link, and is shown in the terminal.
- Nothing is written to the managed side. Execution records, `trash/`, files that start with `.`, credential files, and symbolic links are not copied. Only Markdown, YAML, and images are copied.
- YAML deliverables are displayed only when the managed side has their display pages in `generated/`. If not, run `npx specdojo build` on the managed side.

The documents are read from the following places.

| Location of the project | Where it is read from                                                                                                                                                                                      |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The same repository     | The working tree that has the integration branch (default `project/<project-id>/develop`) checked out. If `integration_branch` is not declared and there is no such working tree, the current working tree |
| Another repository      | The working tree that has the integration branch checked out. If there is none, the location of `path` in `external_projects`                                                                              |

When a project is not found, only that project is left out, and the reason is shown in the terminal. In a Dev Container, the managed repositories and working trees, and the repositories of `repos`, must be visible from inside the container at the declared relative locations. A Dev Container that opens only one repository cannot see the folders next to it. Mount the parent folder as a whole.

`build` for publication does not include the documents, names, or paths of the managed projects. Names and links that you wrote yourself in the text of the coordinator's documents are included as they are. To see only the documents of the coordinator in `dev` too, use `npm run docs:dev -- --without-managed-projects`. When the environment variable `SPECDOJO_DOCS_SCOPE` is `projects`, `dev` does not show the managed projects either, and shows the reason in the terminal. The documentation site does not stop HTML or scripts in documents, so manage only projects that you trust.

## 7. How it is executed and the settings of each project

| Work          | How it starts                                                                                                                                |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Plan proposal | A routine of `prj-0000` (e.g. every morning at 7) starts the coordinator's agent non-interactively, and it performs `collect` → `plan draft` |
| Approval      | The user reads the decision of the plan, and runs `plan approve`                                                                             |
| Grant         | A routine of `prj-0000` (e.g. every hour) runs `grant` for plans that are `decided` and within their period. No agent is needed              |
| Execution     | `rtn-night-approved-register` of each project. For urgent items, the orchestrator of each project uses `exec run --register`                 |
| Results       | `collect` on the next morning reads closes, `waiting`, and the issues derived from the overnight run, and puts them into the plan proposal   |

The settings to enable on the side of each project are as follows.

- The declaration of `coordinated_by` (for checking the reference to the approval).
- `enabled: true` of the overnight routine `rtn-night-approved-register`, and an external cron. It is currently stopped in prj-0001, so the user decides whether to enable it.
- The alias in `external_projects` that points to the coordinator (in the case of another repository), and a version of the receiving side's CLI that has `--approval-ref`.
- In a project with `sync` enabled, the register branch must have been pushed so that the coordinator can read it from the refs.

## 8. Proposal for limits on cost and on the chain of filing

The limits already decided are as follows.

- A plan is proposed once a day (PJR-M9H2). A grant does not start an agent.
- The number of executions through the coordinator stays within the daily limit of grants (“Checks when granting”). The cost of each run follows the provider settings in exec-defaults.

_UNDECIDED_: The following two are proposals and have not been decided. PJR-M9H2 states that the values are decided within the coordinator's epic (PJR-FRTY). `coordinator.limits` has no keys for these two, and writing them causes an error when the settings are loaded.

| Limit                        | Proposal                                                                                                                                                                                                                         |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Filing by the coordinator    | 10 items a day (the total of todos, questions, and notes)                                                                                                                                                                        |
| Depth of the chain of filing | A chain of `derived_from` whose root is an item of the coordinator goes at most 2 levels deep (coordinator → todo of each project → issue derived from an overnight run). The coordinator is not allowed to file anything deeper |

## 9. Notification of register changes

### 9.1. Structure

The coordinator and the orchestrator of each project read the register with `doctor` and `coordinator collect` at the start of a session and at breaks in the work. That alone does not let them notice changes in the middle of a long session, so there is a notification layer that separates detection from conveying (PJR-S7N9).

```mermaid
flowchart LR
  R["refs of the register<br/>Integration branch and sync branch"] --> W["Detection<br/>Component of register changes"]
  W --> Q["Combining<br/>Holds only the counts"]
  Q --> P["Conveying<br/>PTY of orchestrator attach"]
  P --> T["TUI<br/>claude, codex, opencode"]
  T --> C["Reading<br/>specdojo register changes"]
  C --> R
```

| Layer     | Performed by                                                                 | Content                                                                                                                       | Differences by LLM |
| --------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| Detection | The watch component of `specdojo` (the same component as `register changes`) | Reads the Git refs, and counts the changes after the cursor                                                                   | None               |
| Conveying | The PTY wrapper of `orchestrator attach`                                     | Recognizes that the TUI is waiting for input, and injects the fixed text once                                                 | Gathered here      |
| Reading   | The orchestrator in the TUI                                                  | On receiving the notification, reads the content with `register changes`, and decides the next step within the approved range | None               |

The coordinator (`prj-0000`) and the orchestrator of each project use the same commands. The differences are the range of the watch and the default for which changes are notified. For the coordinator, it watches all managed projects and notifies of every change. For a normal project, it watches only that project and notifies only of requests (filings from other projects and other people). This is to avoid a notification every time the orchestrator itself records something.

### 9.2. Form of the commands

See `orchestrator attach` in “orchestrator” in the [[specdojo:command-reference-orchestrator|CLI Command Reference (Orchestrator)]] and `register changes` in “register changes” in the [[specdojo:command-reference-register|CLI Command Reference (register)]] for the options and exit codes. The commands are divided as follows.

- The name `watch` is not used, because this work is separate from the existing `watch` (building on file changes) and from `orchestrator watch-scan`, `watch-pause`, `watch-resume`, and `watch-status` (watching for stopped executions).
- `orchestrator attach` shares with `orchestrator launch` the assembly of the TUI start (`buildOrchestratorLaunch`), and replaces only the start with a PTY. `launch` is kept as the entry point for starting without the wrapper.
- The watch is a separate process that `attach` starts (`src/orchestrator/attach-watch-process.ts`), and calls the same component as `register changes` (`src/register/changes.ts`) every `--interval`. The check is synchronous processing, so it is kept from stopping the relay of characters and the screen no matter how many seconds it takes. The next check does not start until the previous one finishes. When the TUI ends, this process is ended even in the middle of a check. When it cannot be started or ends midway, that is treated as a failure of the watch.
- `register changes` serves both as the command with which an orchestrator that received a notification reads the content, and as an entry point for checking the behavior of the watch by hand.

### 9.3. Detection

See the description of `register changes` in the [[specdojo:command-reference-register|CLI Command Reference (register)]] for what is regarded as a change, the refs that are read, the location of the cursor, and how your own changes are excluded. The following was decided in the design.

- At each interval, only the commit of each ref is read, and nothing is done if it is the same as the cursor. When it differs, only the tickets and events that changed since the commit of the cursor are read and compared. When the commit of the cursor does not exist, and when the history does not connect, everything is read. This keeps the load low even when checking continues at short intervals.
- Neither the watch component nor `register changes` runs `git fetch`. Filings by other people may exist only on the remote, so `attach` fetches only the dedicated branch of the register every `--fetch-interval` (`src/orchestrator/attach-fetch.ts`).
- Bringing in changes is divided into two parts: fetching the objects and updating the refs. Recording also updates the same remote-tracking refs, so the fetch, which waits for the network, does not change the refs, and the refs are advanced briefly within the same lock as recording. A long communication does not keep recording waiting, and the refs do not move in the middle of a fetch for recording.
- Requests are distinguished by the inbox and the email of the author of the commit that added the ticket (`src/register/requests.ts`), not by the difference between local and remote. A filing from a project that shares the same Git enters both at the same time, so no difference appears. The email is read only for comparison, and is not left anywhere.
- The cursor is placed in the common directory of Git. This way there can be one cursor across worktrees, it is not committed, and the protected `.specdojo/` does not have to be written.
- After the first change to notify is found, the wrapper waits only for the combining time (`--coalesce`), and combines the changes during that time into one notification. Changes that increase while it waits until it can inject are also added to the counts of the same notification.
- Only `register changes` advances the cursor. The wrapper remembers the notified changes only within itself, and does not notify of the same change twice. If the next change comes while they remain unread, it adds to the counts and notifies again.

The child process of the watch also checks for version updates every `--interval` (PJR-30PQ). It compares `package.json` at the same path of the package from which attach itself was loaded, and the build time, with those at the previous detection (at startup for the first time). It does not look for another install in `node_modules` of the working tree or in `PATH`. When started from TypeScript for development, it checks for updates of its own source. It also detects that `dist` was rebuilt with the same version number. On an update, the child returns the location of the new watch file, and the parent stops the old watch and starts the new one. It does not touch the cursor file, and the parent's record of what was already notified is also kept. The detected fingerprint becomes the baseline of the next comparison, so an update of the same build is not returned again even before the child is replaced. When a file is missing in the middle of an update, it waits until the next time.

The notification of an update is one line that begins with `[specdojo]`. While the TUI is waiting for input, it conveys, only once, the versions before and after, and that the instruction body (the instructions of the agent) stays old until the conversation is started again. The parent also removes duplicates by the fingerprint, and when unsent updates continue, combines them into one that covers from the first version to the latest. By default, the agent is not restarted. With `--restart-on-update`, after confirming twice in a row that Claude or OpenCode is waiting for input, it restarts the agent with `--continue`, and notifies the next time the agent is waiting for input. The recognition of the screen and the conditions for quiet input are the same as for normal notifications. During a usage limit, the notification of an update and the restart of the agent also wait.

### 9.4. Text of the notification

Only the following fixed text is injected. The values are only the counts, the labels taken from the settings (a project ID or an alias in `external_projects`), and the command for checking; the title and body of an item, `--reason`, and the actor are not included. This is to prevent a string written by another agent or another repository from becoming a prompt as it is.

```text
[specdojo] 3 register changes (1 new, 1 transitioned, 1 in the inbox; prj-0001 2, prj-0002 1). To read only: specdojo register changes --project prj-0000
[specdojo] 2 register requests (1 in the inbox, 1 filed by others; prj-0001 2). To read only: specdojo register changes --project prj-0001 --only requests
```

The first line is the text for `--notify all`, and the second line is that for `--notify requests`.

- It is one line and contains no line break. The injection writes it as a bracketed paste (enclosed in `ESC [200~` and `ESC [201~`) and then sends Enter, so that the TUI does not interpret it as key bindings.
- `[specdojo]` at the beginning is a marker for distinguishing it from the input of the user. The instruction body of the coordinator (`templates/coordinator/skills/coordinator-orchestrator/SKILL.md`) and the operating notes of the orchestrator of each project state that a line with the marker is treated as a trigger for reading.

### 9.5. How to recognize that the TUI is waiting for input

Injection is performed only when all of the following three hold; if any is missing, it waits. They are checked once more immediately before the injection.

| Condition                       | How it is recognized                                                                                                                                                                                                                                                                                                                      | Differences by LLM |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| The user is not typing          | The wrapper watches the bytes of standard input, and 5 seconds have passed since the last key input. No characters have been typed in the input field after sending with Enter (the number of characters typed is counted and reset to 0 by Enter; responses that the terminal returns automatically are not counted as typed characters) | None               |
| The output is quiet             | The output of the TUI has been stopped for 2 seconds (it is not in the middle of thinking or running a command)                                                                                                                                                                                                                           | None               |
| The screen is waiting for input | The end of the screen (the last few lines of the output without control characters) matches the provider's pattern for “waiting with an empty input field”, and does not match the patterns for “approval confirmation” and “processing”                                                                                                  | Gathered here      |

The patterns of each provider are placed one by one in the table of detectors (`src/orchestrator/attach-idle.ts`), together with the version in which they were confirmed.

| Provider (version)                                  | Processing         | Approval confirmation (any of these)                                                                     | Waiting for input                                                                                                                                                                                                                                  |
| --------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| claude (2.1.341; waiting with `--agent` is 2.1.348) | `esc to interrupt` | `Do you want to`, numbered choices, `enter to confirm` / `esc to cancel`                                 | The `❯` input field between horizontal rules (the name of the agent or conversation may be attached at the right end of the upper rule), and either `shift+tab to cycle` or `↓ to manage` on the bottom line (the latter is a provisional pattern) |
| codex (0.177.4)                                     | `esc to interrupt` | `Would you like to …`, numbered choices, the guidance for confirming and canceling (provisional pattern) | The `›` input field between horizontal rules, and `? for shortcuts`                                                                                                                                                                                |
| opencode (1.19.6)                                   | `esc interrupt`    | `Permission required`, `Allow once` / `Allow always` / `Reject` (provisional pattern)                    | The input field framed with `┃` and its bottom edge, and the `tab agents` line after it                                                                                                                                                            |

In claude, `shift+tab to cycle` on the bottom line is replaced by `↓ to manage` while shells or agents are running in the background. In this case too, a notification is injected if the input field is waiting for input (policy of indie, 2026-12-26, PJR-A7JR). It waits only while a response is being processed, during an approval confirmation, and while there is an unfinished input.

- This is a provisional pattern matched to the bottom line that was reported. There is no captured screen, and the version of claude on the reported screen is unknown either.
- It has not been confirmed whether `esc to interrupt` remains on the bottom line during processing, so when the bottom line has `↓ to manage`, a line such as `✻ Pontificating… (3s)` is also regarded as processing.
- So as not to confuse it with the same text in the body of the conversation, `↓ to manage` is looked for only on the last line of the screen.
- The restart of `--restart-on-update` would also stop the background work, so it waits until `↓ to manage` disappears. Notifications of the register are still injected in the meantime.

The approval confirmations of codex and opencode have no captured screens; they are provisional patterns matched to the display in the published source. For opencode, the screen after a response ends has not been captured either. Neither has been confirmed on a real terminal, and they are to be checked in PJR-DKMN. Until then, it cannot be guaranteed that a notification does not enter in the middle of an approval confirmation in these two. When you want to avoid that, start with `--no-notify`.

For a provider whose patterns have not been decided (`antigravity`, `copilot`, and new versions that do not match the patterns), `attach` starts the TUI wrapped in a PTY but does not inject, and outputs one line to stderr at startup saying that notification is not supported for this provider. Not notifying is preferred to sending characters into an approval confirmation because of wrong recognition.

The screen is recognized by the last lines reassembled by following cursor movements and erasures. If a screen is found that this minimal model cannot recognize, a proposal to add to the dependencies a component that reassembles the terminal screen (such as `@xterm/headless`) is put to the user.

#### 9.5.1. Recording the reason for waiting to inject

Errors of attach appear only on the standard error of the terminal, and the reason it is waiting to inject appears nowhere. Even when notifications keep failing to arrive, the orchestrator in the TUI cannot notice it (PJR-CYD9). Therefore attach writes the state of the watch and the reason for waiting to inject to `specdojo/orchestrator-attach/<project-id>.json` in the common directory of Git, the same place as the cursor of what has been read (`src/orchestrator/attach-status.ts`). See the description of `orchestrator attach` in the [[specdojo:command-reference-orchestrator|CLI Command Reference (Orchestrator)]] for the fields and how to read them. The following was decided in the design.

- It is written at the end of each check by the watch, when the reason changes, when something is injected, and every 30 seconds. If `updated_at` is old, you can tell that attach has stopped. When attach ends, it deletes the file.
- The end of the screen is kept only when the reason is the recognition of the screen (`output`, `busy`, `confirm`, or `unknown`). This is for confirming, without looking at the terminal, that a pattern does not match the screen of a new version. It is not kept when the reason is that the user is typing, because the user's draft would be visible.
- Even when the unrecognized state (`unknown`) continues for a long time, attach does not tell the user. Writing to stderr while the TUI is running breaks the screen, and injecting into a screen that cannot be recognized is dangerous. It is noticed by reading `waiting.reason` and `reason_since`.
- The file is not committed, and its permission is `0600`, readable only by the owner. Even if it cannot be written, injection is not stopped, and guidance is output to stderr only once.

### 9.6. PTY

`node-pty` is a native module, so it is placed in `optionalDependencies` of `package.json`, so that even in an environment where it cannot be installed, the installation of `specdojo` and the other commands do not break. See the description of `orchestrator attach` in the [[specdojo:command-reference-orchestrator|CLI Command Reference (Orchestrator)]] for the handling of signals and exit codes, and the conditions for switching to the same start as `orchestrator launch`.

- The size of the terminal is received by both `SIGWINCH` and `resize` of standard output, because on Windows `SIGWINCH` arrives only in limited situations.
- Standard input is passed to the PTY as it is in raw mode, and the output of the PTY is also written to standard output as it is. The wrapper adds only the one line of the injection. Keys such as Ctrl+C also reach the TUI as they are.

The premises for each environment are as follows. `specdojo doctor` checks whether `node-pty` can be loaded, and if not, shows a warning and how to fix it (the exit code does not change).

- `node-pty` 1.2.0-beta.19 bundles prebuilt binaries for x64 and arm64 of Windows, macOS, and Linux, and needs no build.
- In other environments (such as Alpine), build tools are needed. Without them, `attach` starts the TUI without notification.
- When it cannot be loaded on Linux (including WSL and a devcontainer), install the build tools (`sudo apt install build-essential python3` on Debian-based systems), and run `npm rebuild node-pty` in the place where `specdojo` is installed. If `node-pty` itself is not installed, reinstall `specdojo`.

### 9.7. Safety

- A notification is only a trigger for reading. What the orchestrator that received it may do is reading, such as `register changes`, `coordinator collect`, and `doctor`; instructions for execution remain, as before, only within the range of the approved plan. The model of approving the plan as a whole and the allowed operations (PJR-M9H2, “Autopilot with approval, and disallowed operations”) do not change.
- The wrapper only assembles the text to inject, and does not send strings from the register to the TUI. It does not change the settings of the agent (what `templates/coordinator/` allows and refuses) either.
- For when the orchestrator is started outside the wrapper, `doctor` (checking the inbox) and `coordinator collect` at the start and at breaks in the work are kept. The checks at breaks are not dropped inside the wrapper either.

### 9.8. Proposal for dividing the implementation

The watch component and `register changes` (PJR-R9MT), claude in `orchestrator attach` (PJR-481X), and the recognition of codex and opencode (PJR-JXH1) are already implemented. The following one piece of work remains.

| Order | Item     | What remains                                                                                                                                                                                                                                                                                                          |
| ----- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4     | PJR-DKMN | Check the notification from end to end in actual use. In claude 2.1.341, it was confirmed that it arrives while waiting for input, and does not enter while typing, while processing, or on a confirmation screen. What remains is codex and opencode, starting inside tmux, and the switch when `node-pty` is absent |

### 9.9. Resuming after the usage limit is reset

See the description of `orchestrator attach` in the [[specdojo:command-reference-orchestrator|CLI Command Reference (Orchestrator)]] for the text of the signal, the conditions under which it is not injected, and the options. The implementation is `src/orchestrator/attach-limit.ts`. The following was decided in the design.

- The display of a limit is recognized not only by its wording but also by where it is placed. In the conversation area, only the `⎿` line immediately above the input field is read, and below the input field, only the line of the standard automatic continuation is read. Even a `⎿` line is regarded as the output of a tool when it is immediately below a tool call.
- How `⎿` is attached has not been confirmed with a capture on a real terminal. If it differs, the limit is not detected, which falls on the side of not injecting the signal. So that the pattern can be corrected later, a screen that has wording like a limit but could not be read is kept in the status file (`src/orchestrator/attach-limit-record.ts`).
- The reasons why the signal was not injected are kept for each reason. If only the last one were kept, the cause of the stop up to that point would disappear when the user types something. The records do not affect the timing or number of signals.
- `src/exec/limit.ts` is used in common with exec for reading the time.
- Even when a display of the same time is redrawn after the reset, for 12 hours it is regarded as a remnant of the previous limit, so that it is not read as the same time on the next day. An old display that remains in a conversation resumed with `--resume` is not counted either.
- When the PC wakes from sleep, the margin is counted again from the time it woke, so that the standard automatic continuation can work first.
- codex and opencode are out of scope, because how they display a limit in the TUI has not been confirmed.

## 10. Proposal for dividing the child todos

Among the children of the epic PJR-FRTY, which builds the coordinator, the following piece of work remains. The other children are already implemented. For placing `prj-0000` in specdojo-specdojo (PJR-T9N4), the settings, the epic, `sch-milestones.yaml`, and the routines for the plan and the grant are already in place. The routines are set to `enabled: false`, and whether to enable them is decided in the following check.

| Order | Item     | What remains                                                                                                                                                                                                     | Dependency |
| ----- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 9     | PJR-C3GF | Check by running through one full day. Go through plan → approval → grant → overnight run of prj-0001 → close in actual use, and decide whether to enable the overnight routine and the two coordinator routines | None       |
