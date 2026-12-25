---
specdojo:
  id: specdojo:pm-orchestrator-playbook-sample
  type: project
  status: draft
  rulebook: specdojo:pm-orchestrator-playbook-rulebook
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 46642d95ca5e0aaa052100c1e618d3925513143057f02af7e1019b6011df9486
    date: "2026-12-25"
---

# Orchestrator Playbook for the Kinuya Candy Shop Sales Management System

## 1. Purpose and scope of application

This document is the playbook with which the interactive orchestrator that handles the construction of the Kinuya Candy Shop sales management system sets up execution, resumes stopped execution, and closes items in this project.

- For how to ask for approval and the general ways of checking before close, follow the body of the distributed orchestrator instructions. This document adds only the matters that arise from the constraints of the one shop device and the business hours.
- The descriptions are based on what happened in the operation from 2026-04-01 to 2026-04-15 (preparation of the initial release). Rewrite them if the number of shop devices or the business hours change.

The item IDs `PJR-KN12` to `PJR-KN15` and the `kinuya-*` records are fictional reference names that are not bundled. `kinuya-test-data` is fictional data put into the verification environment, and has product A (unit price 30 yen, inventory of 5 units) and 1 fictional regular customer.

## 2. How to choose among agents and their quirks

`routing` in `.specdojo/exec-defaults.yaml` is the authoritative source for the default routing by difficulty. Because the development PC does not have enough memory, the executor of the local LLM (`local-executor`) is not used for medium and hard items, and is used only for easy items. There are no other agents that are not used. The orchestrator chooses an agent based on `routing` and also on the quirks in the following table.

| Agent            | Quirk or constraint                                                                       | Response                                                                                                                    |
| ---------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `cloud-executor` | When it hits the usage limit, the time at which the limit is lifted is shown              | Check the time in the execution log, and wait or switch to `cloud-light-executor`                                           |
| `local-executor` | It can edit only under `docs/`, `src/`, and `tests/`                                      | Run items that touch other places, such as the settings file of a screen, with `cloud-light-executor` even if they are easy |
| `local-executor` | It sometimes reports “applied” although it has not actually changed anything (`PJR-KN12`) | Always compare the result with the diff                                                                                     |
| `local-reporter` | If the local LLM on the development PC is stopped, it cannot connect and stops            | Run it with `--fallback-reporter-by cloud-reporter`                                                                         |

## 3. How to carry out execution

Run register items with `exec run --register`. When running several items together, set up the queue in the following form, and run them in order, waiting with `--if-busy wait` for the end of the execution in progress.

```bash
npx specdojo exec run --project kinuya --register <PJR-ID> --worktree \
  --if-busy wait --on-rate-limit fallback \
  --executor-by cloud-light-executor --fallback-executor-by cloud-executor \
  --reporter-by local-reporter --fallback-reporter-by cloud-reporter
```

- Use one queue. With the memory of the development PC, when the integration tests of the sales transaction records and the build of the documentation site were run in parallel, the integration tests failed with a timeout (`PJR-KN13`).
- Run the build of the documentation site only once, as the last stage of the queue, and do not have the executor of each item run it.
- When waiting for the end of the queue to run the next one, do not write a waiting script; reserve it with `exec queue`.

## 4. Resuming when stopped

| Way of stopping                                                                           | Example of the cause                                                | How to resume                                                                                                 |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Failed in the parent validation because of an error in the implementation by the executor | A missing import, or a lint violation                               | `--resume --resume-from executor`                                                                             |
| Failed in the parent validation because of load                                           | A timeout of the integration tests of the sales transaction records | Run the same tests again locally to check whether it was by chance, and `--resume` after the load has dropped |
| The executor stage is failed and cannot be resumed                                        | An unavailable model was specified, or it was stopped partway       | Run it from the beginning with `--force-restart`                                                              |
| `CONFLICT` in the integration                                                             | Items run in parallel changed the same file of the inventory screen | Resolve it by hand in the worktree, keeping the changes of both, and `--resume`                               |

- When you want to add instructions before resuming, do not edit the plan by hand; use `--resume-note`. If the plan in the worktree is edited, the runner regards it as a change outside the scope and stops before the integration.

## 5. How to check before close

- For an item that changed the processing of the records of sales, inventory, and credit: after the integration, return the verification environment to `kinuya-test-data`, run the same records of sales, inventory, and credit, and confirm that the sales amount, the inventory quantity of each product, and the outstanding credit balance of each customer all match the version before the change; then close it.
- The orchestrator itself runs the validations that the executor reported as `requires_human`. Example: the check of the display on the screen of the tablet was run on the emulator of the development PC, and a copy of the screen was left in the ticket (`PJR-KN14`).
- For an item that changed only documents, the comparison of the records is not needed.

## 6. Handling of protected settings

- Agents cannot write settings such as `.specdojo/`, `.agents/rules/`, `.agents/skills/`, `package.json`, and `AGENTS.md`. The authoritative source for the range that cannot be written is the fixed definition in the SpecDojo CLI, and it cannot be changed with the settings in `.specdojo/`.
- For an item that needs a change to protected settings, the orchestrator has the executor write the proposed change in the “Results” section of the ticket and in the `handoff` of the report. After that, the orchestrator applies it on a feature branch with the approval of the user.

## 7. How to write the done criteria of register items

In the input and done criteria of a ticket, write the relative paths of what is changed. For documents that are only read, write their names, not their paths. The runner infers the range of the change from the paths, and makes items in which the same path is written wait for their turn.

## 8. Release procedure

Update the version in the production hosting environment after the close of business, following the [[specdojo:opr-change-sample|Operations Procedure (Operational Changes)]]. The shop representative (`PO`) decides the range of a version. By the day before the replacement, the shop representative selects from the register items those that take effect on the records of sales, inventory, and credit in the shop.

1. Check in the register that all items in the range are closed. If there are items that are not closed, ask the shop representative whether to move them to the next version or to wait.
2. Collect “Matters to write in the release notes” from the “Results” section in the ticket of each item, and gather them in `kinuya-release-notes`. Go on when the number collected matches the number of items in the range.
3. Run `npm test` (all unit tests and all integration tests of the sales transaction records) on the development PC, and if the exit code is 0, file the change record of the version update.
4. Update the version with the application procedure in the Operations Procedure (Operational Changes), and close the release item when the change record is complete. If it was rolled back, do not close it, and file an item that fixes the cause.

## 9. Division of work with the shop device

- During business hours (10:00 to 18:00), do not run verifications that connect to the shop tablet. If the sales screen stops, the shopkeeper can no longer record.
- When running a long queue at night, first check whether it overlaps the replacement work after the close of business.
- _UNDECIDED_: The handling of verifications when the tablet cannot communicate outside business hours (waiting for the answer of the shop representative in `PJR-KN15`, a `question` in the register). Until it is decided, leave verifications that connect to the tablet as `requires_human`, and run them before opening the next morning.
