---
specdojo:
  id: _PROJECT_ID_:pm-orchestrator-playbook
  type: project
  status: draft
  rulebook: specdojo:pm-orchestrator-playbook-rulebook
  supersedes: []
---

# Coordinator Orchestrator Playbook for _PROJECT_NAME_

## 1. Purpose and scope of application

This document keeps the rules specific to this project for running the coordinator orchestrator in the coordinator project `_PROJECT_ID_`. The managed projects are defined by `projects._PROJECT_ID_.coordinator.manages` in the settings.

- Follow the skill `coordinator-orchestrator` for the procedure, and the [[specdojo:coordinator-orchestrator-guide|Coordinator Orchestrator Design Guide]] for the design and the checks. They are not restated here.
- This is the initial content placed by `config scaffold --coordinator`. Rewrite it to match what you learn in operation.

## 2. How to choose among agents and their quirks

- Launch the coordinator with the scripts in `package.json` that start with `orch:coordinator:`. Do not compose `orchestrator launch` by hand, so that the permission settings are not left out.
- Create the proposed plan once a day, at the time the user decides.
- Add the quirks of agents to the following table, with the date of the case.

| Agent                      | Quirk or constraint                                                        | Response                                             |
| -------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------- |
| `coordinator-orchestrator` | Cannot approve, close, push, or execute. Writing is limited to `base_path` | Hand over to the user or each project's orchestrator |

## 3. How to carry out execution

At first, run the following interactively in this order. Enable the routines only after one full day has been checked and the user has decided to.

```bash
npx specdojo coordinator collect --project _PROJECT_ID_
npx specdojo coordinator dashboard --project _PROJECT_ID_
```

- The user approves a plan by running `npx specdojo coordinator plan approve` under their own name (`--by`).
- The daily limit is defined by `coordinator.limits`. When you change it, write the reason here.

## 4. Resuming when stopped

| Way of stopping                 | Example of the cause                                                                      | How to resume                                                                                                  |
| ------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `collect` ends with exit code 2 | The integration branch or the sync branch of a managed project cannot be read             | Fix the reason shown for `unreadable` and run `collect` again. Until then, do not select items of that project |
| `grant` returns `refused`       | The plan expired, its table was rewritten after the approval, or the other CLI is too old | Read the reason, and create a new plan for approval or update the other CLI                                    |

## 5. How to check before close

In `collect` the next morning, look at whether the items in the previous day's plan have been closed. For items that have not, ask the orchestrator of the project that ran them to check. The coordinator closes neither the items of managed projects nor the decision of a plan.

## 6. Handling of protected settings

The coordinator does not rewrite its own skill, permission settings, and launch script, or the declarations `coordinator` and `coordinated_by`. When a change is needed, file a question or a todo in this project with the proposal, and the user applies it.

- To add a managed project, use `npx specdojo config scaffold --coordinator --project _PROJECT_ID_ --manages <id> --provider <claude|codex>`. It completes both declarations.
- To update the distributed files, review the differences with `npx specdojo update --files-only` and choose.
