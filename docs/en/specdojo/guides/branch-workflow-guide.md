---
specdojo:
  id: specdojo:branch-workflow-guide
  type: guide
  status: draft
  based_on:
    - specdojo:git-branching-standard
  translated_from:
    locale: ja
    source_hash: aaf6963625be65afe03f87679960f425b9decbb782ac1b90d9b095b852c55bef
    date: "2026-12-31"
---

# Branch Workflow Guide

This guide explains the steps for creating, synchronizing, integrating, and ending project `develop` branches, feature branches, and exec worktrees, following the [[specdojo:git-branching-standard|Git Branching Standard]].

**Audience**

- Developers and execution managers who operate project, feature, and exec branches and Git worktrees

**What you will learn from this document**

- The standard branch structure, how to prepare project `develop`, and the steps for features and exec from start to integration and end
- Integration with Pull Requests when several people work together, and the protection settings in GitHub

**What to read next**

- See the [[specdojo:exec-operation-guide|exec Operation Guide]] for the execution paths of exec, and the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]] for running the worktree steps one at a time.

## 1. Prerequisites and overall picture

Before starting work, check the target project ID, the current branch, and the state of the working tree.

```bash
git branch --show-current
git status --short
```

The standard path for changes is as follows.

```text
main
└─ project/prj-0001/develop
   ├─ feature/prj-0001/<topic>
   │  └─ exec/prj-0001-<task-id>   (multi-person or multi-actor operation)
   └─ exec/prj-0001-<task-id>      (solo operation)
```

| Branch                     | Main use                                       | Main operator            |
| -------------------------- | ---------------------------------------------- | ------------------------ |
| `main`                     | Stable shared state                            | Repository administrator |
| `project/prj-0001/develop` | Integrating and validating changes of prj-0001 | Project                  |
| `feature/prj-0001/<topic>` | Changes made by people, one branch per purpose | Developer                |
| `exec/prj-0001-<task-id>`  | Automated changes, isolated for each task      | SpecDojo CLI             |

The examples below use `prj-0001` as the project ID. The checkout of the repository itself (the one from which you run `git worktree add`) is called the “main working tree”.

The hosting-service procedures in this guide use GitHub as the reference. For other services, substitute settings that satisfy “Required conditions by scale of operation” in the standard.

Some steps depend on the scale of operation.

| Operation                             | How changes enter project `develop`                                                                   |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Solo operation                        | Merge locally, and push if there is a remote                                                          |
| Multi-person or multi-actor operation | Nobody pushes directly. Features, exec results, and merges of `main` all enter through a Pull Request |

The `git push` commands below are steps that a person runs by hand. An interactive orchestrator does not use `git push`; it sends branches with the following commands.

- Project branches: `specdojo guarded-push --project <project-id>`. It can send only the integration branch of the project and `feature/<project-id>/*`.
- Branches of a product repository: add `--repo <name>` to the command above. It can also send `feature/<topic>`, `release/*`, and `hotfix/*`. If `repos[].preview_branch` is declared, it can send the tip of the integration branch to that branch for publication.
- Branches used only for synchronization, such as those of the register: `specdojo register branch-push`.

First use `specdojo push-range` with the same arguments to show the branch to send, the remote, and the range and number of commits, and obtain the user's approval for every push. See the [[specdojo:orchestrator-operation-guide|Orchestrator Operation Guide]] and the guarded-push and push-range sections of the [[specdojo:command-reference-orchestrator|CLI Command Reference (Orchestrator)]] for details.

## 2. Preparing project develop

To create the integration branch of a new project, start from an up-to-date `main`. Set the protection of `develop` after this push, following “Setting CODEOWNERS and branch protection”.

```bash
git switch main
git pull --ff-only origin main
git switch -c project/prj-0001/develop
git push -u origin project/prj-0001/develop
```

When the settings already have another project, do not create the integration branch by hand; follow “Adding a second or later project”.

To resume work on an existing project `develop`, merge the updates made by other users.

```bash
git switch project/prj-0001/develop
git status --short
git fetch origin
git merge origin/project/prj-0001/develop
```

Do not rebase a project `develop` that is being shared; merge, so that the history is preserved. Merge updates of `main` following “Merging updates from main”.

## 3. Working on a feature branch

### 3.1. Starting in a normal working tree

Create a feature branch whose name includes the project ID, starting from the `develop` of the target project.

In multi-person or multi-actor operation, merge the remote `develop` and the sync branches, and check the commits that exist only locally before cutting the feature. This keeps unrelated commits out of the diff of the Pull Request.

```bash
git switch project/prj-0001/develop
git status --short
git fetch origin
git merge origin/project/prj-0001/develop
specdojo register branch-merge --project prj-0001
git log --first-parent --oneline origin/project/prj-0001/develop..HEAD
git switch -c feature/prj-0001/branch-policy
```

The only commits that may appear in `git log` are the merge commits that merged the sync branches (`chore(register): merge project/prj-0001/sync/... into ...`) and the remote `develop`. These reach the remote together with the Pull Request of the feature. If any other commit appears, do not cut the feature; check whether it is a change that has not been pushed or the result of branching from the wrong place.

In solo operation, you may skip `register branch-merge` and the `git log` check. If you do not use a remote, you may also skip the fetch and the merge.

After you finish the work, validation, and commits, integrate the feature into project `develop`. In multi-person or multi-actor operation, push the feature and create a Pull Request with `develop` as its base.

```bash
git push -u origin feature/prj-0001/branch-policy
gh pr create \
  --base project/prj-0001/develop \
  --head feature/prj-0001/branch-policy \
  --title "Revise the branch policy" \
  --body "Ticket: prj-0001:pjr-xxxx-topic"
```

After the review and the required CI pass, integrate with “Create a merge commit”. Integrating with squash or rebase loses the ancestor relationship with the sync branches, and `register branch-guard` then treats the merged records as direct changes. After integration, update your local `develop` before deleting the feature.

```bash
git switch project/prj-0001/develop
git fetch origin
git merge origin/project/prj-0001/develop
git branch -d feature/prj-0001/branch-policy
```

In solo operation, check the diff and the validation results, and then integrate locally.

```bash
git switch project/prj-0001/develop
git merge --no-ff feature/prj-0001/branch-policy
git branch -d feature/prj-0001/branch-policy
```

### 3.2. Creating a worktree for a feature

To work in parallel while leaving the main working tree on project `develop`, you can create a dedicated worktree for the feature.

```bash
git worktree add \
  ../worktrees/prj-0001-branch-policy \
  -b feature/prj-0001/branch-policy \
  project/prj-0001/develop
```

When you merge the latest changes of the base inside a worktree, name the `develop` of the target project explicitly instead of relying on a guess from the current branch. The same applies to exec worktrees and when worktrees of several projects exist side by side.

```bash
git fetch origin
git log --oneline HEAD..origin/project/prj-0001/develop
git merge origin/project/prj-0001/develop
```

In an environment without a remote, read `origin/project/prj-0001/develop` as the local `project/prj-0001/develop`. The repository of SpecDojo itself has `npm run worktree:sync -- --base <branch>` for synchronization (the base can also be specified with the environment variable `SPECDOJO_WORKTREE_BASE_BRANCH`), but it is not included in the distribution.

After integration, clean up the worktree and the branch.

```bash
git worktree remove ../worktrees/prj-0001-branch-policy
git branch -d feature/prj-0001/branch-policy
```

### 3.3. When the diff shown in a Pull Request is not updated

When the base project `develop` is updated after a Pull Request is created, Files changed on the screen may not be recalculated right away. Do not judge from the screen alone; check the actual diff between base and head with the GitHub compare API. In the commands below, replace `<owner>`, `<repo>`, the branch names, and `<pr-number>` with your own. Write each `/` in a branch name as `%2F` in the path of the compare API.

```bash
gh api \
  "/repos/<owner>/<repo>/compare/project%2Fprj-0001%2Fdevelop...feature%2Fprj-0001%2Fbranch-policy" \
  --jq '{status, ahead_by, files: [.files[].filename]}'
gh pr view <pr-number> --json files --jq '.files[].path'
```

If the file list from the compare API is as expected and only Files changed in the Pull Request is out of date, confirm that no review is in progress, and then close and reopen the Pull Request to prompt a recalculation.

```bash
gh pr close <pr-number>
gh pr reopen <pr-number>
```

Check Files changed again, and do not merge until it matches the list from the compare API. After closing and reopening, also recheck the state of the required CI, reviews, and conversations. If the compare API also shows unrelated differences, the display is not the problem, so check where the feature branched from and which commits got mixed in.

## 4. Running SpecDojo exec

SpecDojo exec creates `exec/<project-id>-<task-id>` from the task ID. The runner creates the exec branch from the current branch of the working tree in which it was started, and integrates it into the same current branch. It does not push or create a Pull Request.

Before running, confirm that you are on the `develop` of the target project in solo operation, or on a feature cut from it in multi-person or multi-actor operation. The runner merges into whatever branch is current at the time of integration, so do not switch branches until the run ends.

```bash
git branch --show-current
git status --short
specdojo exec run \
  --project prj-0001 \
  --task <task-id> \
  --worktree
```

The runner prepares the worktree, runs the agent, commits, integrates, and updates the state. The following commits are added to the first-parent history of the current branch.

| Case                                                    | Commits added                                                                                                            |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Success of a Schedule task (including after resuming)   | One integration commit with a single parent per task (it moves forward by fast-forward)                                  |
| Success of a register item (including after resuming)   | One integration commit with a single parent per item (it moves forward by fast-forward)                                  |
| Failure of a register item                              | One `wait` commit that contains the transition to `waiting` and the records. The worktree remains so that you can resume |
| End of a Schedule run                                   | A recording commit that contains the records the runner wrote. Nothing is added if there are no records                  |
| Register execution in a project where `sync` is enabled | In addition to the above, the merge commit that merges the sync branches (one at the end of the run)                     |

The runner combines the intermediate commits of the exec branch and puts them on the tip of the integration destination as one commit. It does not create a merge commit for either a Schedule task or a register item (it becomes a merge commit in cases such as when a conflict has to be resolved). Existing commits of the integration destination are not rewritten, and rebase and squash merge are not used. For the form of the subject, how commits are squashed, and how failures are handled, see “merge” in the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]]. For recording commits, see “Recording execution records” in the [[specdojo:schedule-operation-guide|Schedule Execution Operation Guide]].

To check each step as you go, use the step-by-step procedure in the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]]. `worktree merge` also uses the current branch as the integration destination, so recheck the integration destination just before running it.

```bash
git branch --show-current
specdojo exec worktree merge \
  --project prj-0001 \
  --task <task-id>
```

### 4.1. Integrating exec results with a Pull Request in multi-person operation

The results of the runner cannot be pushed directly to a protected `develop` either. Run exec on a feature, and integrate that feature with a Pull Request. The example below uses a register item.

1. Follow the multi-person steps in “Starting in a normal working tree” to cut a feature that contains the latest `develop` and sync branches.

2. Run on the feature. Confirm that `git branch --show-current` shows the feature before you run. You may run several items on the same feature, as long as they can be reviewed in one Pull Request.

   ```bash
   git branch --show-current
   specdojo exec run --project prj-0001 --register PJR-XXXX --worktree
   ```

3. Check the diff and the result of each item that moved to `review`. If an item failed and moved to `waiting`, resume it on the same feature by adding `--resume`.

   ```bash
   git diff --stat origin/project/prj-0001/develop...HEAD
   ```

4. Push the feature, create a Pull Request with `develop` as its base in the same way as in “Starting in a normal working tree”, and integrate it with “Create a merge commit”.

5. Merge the remote updates into your local `develop`, confirm that the results are there, and then close the item.

   ```bash
   git switch project/prj-0001/develop
   git fetch origin
   git merge origin/project/prj-0001/develop
   specdojo register close --project prj-0001 --id PJR-XXXX --by <actor> --commit
   ```

If you ran on your local `develop` by mistake, do not push. Cut a feature from its tip with `git switch -c feature/prj-0001/<topic>`, and continue from step 4. If the Pull Request is integrated with a merge commit, your local `develop` catches up with the remote without rewriting history.

What is recorded in the register is shared through the sync branches immediately, so other users see it before they see the results. Note the following.

- `--post-review` (or `run.register_post_review: true`) moves a `todo` or `issue` that meets the conditions to `done` before the Pull Request is integrated. Do not use it when you close items after integration.
- For a Schedule task, `complete` is shared right after integration into the feature. Run a subsequent task only after confirming that the Pull Request of the preceding task has been integrated and that you are on a branch that contains its results.

For a register item that also changes a product repository, create a feature on the product side as well, and specify it as the integration destination of that run. If you do not specify it, the runner integrates into the local branch named in `repos[].integration_branch`.

```bash
git -C ../app1 fetch origin
git -C ../app1 branch --no-track feature/prj-0001/login origin/develop
specdojo exec run --project prj-0001 --register PJR-XXXX --worktree \
  --integration-branch core=feature/prj-0001/login
git -C ../app1 push -u origin feature/prj-0001/login
```

Integrate the Pull Request of the product first and that of the project after it. `--integration-branch` can be used only in register execution in a worktree. For a product that is always integrated with a Pull Request, including for Schedule tasks, use `branch-only` in `repos[].integration_strategy` (“Keys of `repos`” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]).

### 4.2. Merging the records in the dedicated branches

This subsection applies only to projects where `projects.<project-id>.sync.enabled` is `true`. Enabling it is the standard, and it is required in multi-person or multi-actor operation. The records are not included in the commits of exec; they are pushed to the following dedicated branches.

| Branch                                      | What it carries                                          |
| ------------------------------------------- | -------------------------------------------------------- |
| `project/<project-id>/sync/register`        | Tickets and events of the register                       |
| `project/<project-id>/sync/exec-events`     | Execution events of the Schedule                         |
| `project/<project-id>/sync/routine-reports` | Daily reports of routines (only when they are published) |

Merging them means merging into your local current branch, and needs no human approval. Do not use the automatic merge of GitHub.

| Situation                                                                                                    | How the branches are merged                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `exec run --register --worktree` (including `--resume`)                                                      | Merged automatically at the start, before the worktree of each item is created (before resuming), and at the end of the run. If the merge at the start fails, the command stops without starting anything |
| In-place `exec run --register`, `exec run --task` and `--auto`, `exec resume`, `exec cycle`, and `exec plan` | Merged automatically at the start. With `--loop`, also merged each time the next round starts. If the merge fails, the command stops without starting anything                                            |
| `--deliverable`, `--plan`, and `--job` of `exec run`, and work on `develop` or a feature                     | Run `register branch-merge` yourself before starting                                                                                                                                                      |

```bash
git branch --show-current
specdojo register branch-merge --project prj-0001
```

You do not need to send these merge commits to the remote `develop` on their own; they go in with the next Pull Request. Until then, the records in the remote `develop` lag behind, so CI that needs the latest records must merge them before it does its work. `register branch-merge` stops on a detached HEAD, so create a temporary branch. Fetch the full history, and set the author of the merge commit (`user.name` and `user.email`) beforehand.

```bash
git switch -c ci/register-intake
specdojo register branch-merge --project prj-0001
```

Do not change tickets and events directly on `develop` or a feature. See “Synchronization to dedicated branches (v0.10.0)” in the [[specdojo:register-operation-guide|Register Operation Guide]] for the steps for setup, checks, and recovery.

## 5. Merging updates from main

Merge updates of `main` at least before promoting to `main`, and, when you keep using project `develop` after a promotion, before the next piece of work.

In solo operation, merge directly into project `develop`, and push if there is a remote.

```bash
git fetch origin
git switch project/prj-0001/develop
git status --short
git merge origin/main
git push origin project/prj-0001/develop
```

In multi-person or multi-actor operation, cut a feature with the steps in “Starting in a normal working tree”, merge `main` on it, and bring it in with a Pull Request to `develop`.

```bash
git switch -c feature/prj-0001/merge-main
git merge origin/main
git push -u origin feature/prj-0001/merge-main
```

After merging, run locally the same checks as the required CI of the integration destination. Use the scripts in `package.json` for the test, build, and lint of the repository, and validate the SpecDojo records and catalog with the commands below (`catalog validate` only for a project that sets `catalog_path`). If the repository contains generated files, also regenerate them as needed.

```bash
specdojo exec validate --project prj-0001
specdojo catalog validate --project prj-0001
```

## 6. Integrating project develop into main

When the changes of the project are ready for acceptance, prepare the integration into `main` in the following order.

1. Check that no feature or exec branch remains that has not been integrated into project `develop`.
2. Follow “Merging updates from main” to bring the latest `main` into the remote project `develop`. In a project where `sync` is enabled, run `specdojo register branch-merge --project <project-id>` before that, so that the records go in together.
3. Run the checks shown in “Merging updates from main” on the whole project.
4. Check the project register, the exec results, and the unresolved matters.
5. Create a Pull Request from project `develop` to `main`.
6. After the review and CI succeed, integrate with the method that creates a merge commit. Do not choose squash merge or rebase merge. While there is no independent approver in solo operation, proceed with the check by the person themselves in “Handling a period without an independent approver” instead of the review.

The head of the Pull Request is the remote `develop`. Before creating it, confirm that no unpushed commit remains in your local `develop`, and write down the SHA of the remote tip. Use this value for `<promoted-develop-sha>` below.

```bash
git fetch origin
git log --oneline origin/project/prj-0001/develop..project/prj-0001/develop
git merge-base --is-ancestor origin/main origin/project/prj-0001/develop
git rev-parse origin/project/prj-0001/develop
git log --oneline origin/main..origin/project/prj-0001/develop
git diff --stat origin/main...origin/project/prj-0001/develop
git branch --all --no-merged origin/project/prj-0001/develop
```

- If commits appear in the first `git log`, decide whether to bring them into the remote `develop` or leave them for the next promotion. The commits shown are not included in this promotion.
- If `git merge-base --is-ancestor` does not end with exit code 0, the merge of `main` has not reached the remote, so go back to step 2.
- If `sync/register` or `sync/exec-events` appears in the last list, check whether records that you want to include in the promotion remain there. `sync/routine` is a branch that is never integrated, so it may remain.

```bash
gh pr create \
  --base main \
  --head project/prj-0001/develop \
  --title "Promote the changes of prj-0001 to main" \
  --body "Validation results, approvals, and unresolved matters"
```

Do not reorder commits on a temporary branch, and do not rebuild the history with squash or rebase. Whether the records of execution came in as commits of exec, as the recording commit of each run, or by merging the sync branches, they are part of the history of `develop`, and no commit is excluded at promotion. After integration, fetch `main`, and confirm that the tip of the promoted `develop` has become an ancestor and that the promotion appears as one merge commit on the first-parent history.

```bash
git fetch origin
git merge-base --is-ancestor <promoted-develop-sha> origin/main
git log --first-parent --oneline origin/main
```

If `git merge-base --is-ancestor` does not end with exit code 0, a squash merge or rebase merge may have broken the ancestor relationship. Do not proceed with the next promotion; check the merge method used and the Pull Request. Do not fix pushed history with a rebase or force-push.

The first-parent check covers only promotions made with these steps. For an explanation of why detailed commits appear in earlier sections of the history, see “Start of applying the promotion method” in the standard.

If you continue to use project `develop`, merge the promoted `main` following “Merging updates from main”. In multi-person or multi-actor operation, this also goes through a Pull Request. Right after the merge, the following command outputs only the merge commit of that merge, and commits promoted in the past do not appear again.

```bash
git log --oneline origin/main..project/prj-0001/develop
```

If you delete `develop` after the project is completed, do so only after you have checked the ancestor relationship and confirmed that no work remains that has not been saved elsewhere.

## 7. Choosing the approval method

By default, leave the approval of a register item in commits (the status transition in the register and the approval section of the ticket), and limit PR approval to the three cases in which it is enforced. Refer to `Approval gates and conditions for enforcing a PR` in the [[specdojo:git-branching-standard|Git Branching Standard]] for the conditions. “Approval flow and approvers” and “PR approval for matters reserved for the PO” in the [[specdojo:register-operation-guide|Register Operation Guide]] are the authoritative source for the approval method and approver of each type and for writing back to the approval section.

This approval method decides what serves as the formal evidence of approval for a register item. Decide it separately from the path that integrates features and exec results with a Pull Request. Outside the three cases that enforce a PR, leave the formal approval of the register item in the commit and the ticket, even for changes reviewed in a Pull Request.

In a case that enforces a PR, make the change on a feature branch cut from `project/<project-id>/develop`, and open a Pull Request with develop as its base. Approval by the designated approver is enforced with `CODEOWNERS` and branch protection, described below.

```bash
git switch project/prj-0001/develop
git switch -c feature/prj-0001/schema-change
# Commit the changes, push the feature, and then create the PR
gh pr create --base project/prj-0001/develop --title "PJR-XXXX breaking schema change" --body "Ticket: prj-0001:pjr-xxxx-topic"
```

### 7.1. Setting CODEOWNERS and branch protection

GitHub evaluates the `CODEOWNERS` file that is in the base branch of the PR. Before enabling the protection rules, bring `.github/CODEOWNERS` into `main` and into the `project/<project-id>/develop` to protect, and confirm that the specified users or teams have explicit write permission on the repository.

The repository administrator enables only “Allow merge commits” under Pull Requests in `Settings` → `General`. Then, in `Settings` → `Branches`, set the following branch protection rule on `main` and `project/<project-id>/develop`. The setting for `develop` may be omitted while in solo operation. For the approval settings of `main` while there is no independent approver, follow “Handling a period without an independent approver”.

| Setting                                                          | Value                                                                                 |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Require a pull request before merging                            | Enabled                                                                               |
| Require approvals                                                | 1 or more                                                                             |
| Dismiss stale pull request approvals when new commits are pushed | Enabled                                                                               |
| Require review from Code Owners                                  | Enabled                                                                               |
| Require status checks to pass before merging                     | Enabled. Select the test, lint, and other checks of the repository as required checks |
| Require conversation resolution before merging                   | Enabled                                                                               |
| Do not allow bypassing the above settings                        | Enabled. The same conditions apply to administrators                                  |
| Require linear history                                           | Disabled. If enabled, you cannot integrate with a merge commit                        |
| Allow force pushes / Allow deletions                             | Disabled                                                                              |

- **Make no exceptions**: Do not register anyone as an actor who can bypass the Pull Request requirement or in the bypass list of a ruleset. Bring in the results of exec with the steps in “Integrating exec results with a Pull Request in multi-person operation” as well.
- **Keep the target narrow**: When specifying the target with a pattern, use `project/*/develop`. A broad pattern such as `project/**/*` also stops `project/<project-id>/sync/*`, where records are shared by direct push.
- **Add a check of the records**: In a project where `sync` is enabled, run `specdojo register branch-guard --project <project-id> --range origin/project/<project-id>/develop..HEAD` in the CI of Pull Requests to `develop`, and select it as a required check. Fetch the history and the refs of the sync branches beforehand.

If you use a ruleset, set equivalent conditions.

After setting these up, the administrator confirms the following.

1. In a PR with `main` as its base, a review is requested from `<code-owner>` (the user or team specified in `CODEOWNERS`) as Code Owner.
2. A PR whose base is either `main` or `project/<project-id>/develop` cannot be merged in any of these states: not approved, acted on only by its author, approved only before the latest commits, or with required CI that has not succeeded. While the requirement for approval on `main` is removed, confirm only the state with required CI that has not succeeded.
3. Nobody, including administrators, can push directly to `main` or `project/<project-id>/develop`.
4. The same conditions apply to a PR of a feature that contains the results of exec as to any other PR.
5. In a project where `sync` is enabled, pushing to the sync branches with `specdojo register branch-push --project <project-id>` is not blocked.

### 7.2. Handling a period without an independent approver

While there is no Code Owner independent of the author of the PR, the promotion to `main` is handled differently from the other two of the three cases that enforce a PR.

A promotion to `main` may proceed with the check by the person themselves, only in solo operation. “Promotion to main in solo operation” in the [[specdojo:git-branching-standard|Git Branching Standard]] is the authoritative source for the conditions; on GitHub, perform the following in order.

1. In the protection of `main`, remove only “Require approvals” and “Require review from Code Owners”. Keep the Pull Request requirement, the required checks, the prohibition of force pushes and deletions, and “Do not allow bypassing the above settings”.
2. Confirm that all required checks have passed.
3. The person who promotes checks the scope of changes, the validation results, and the unresolved matters, and leaves this in the Pull Request as a “check by the person themselves” together with the date of the check. Do not substitute a check by an agent.
4. Integrate with “Create a merge commit”.
5. When an independent approver joins, restore the two settings removed in step 1. From the next promotion, require approval by someone other than the author.

Treat the remaining two cases (approval of a `change-request`, and irreversible changes, high-risk changes, or breaking changes to the framework schema) as “waiting for approval”, and do not record approval by the PR author or a merge using administrator privileges as approval. Hold the merge and the close of the ticket to be approved until an independent approver joins and approves.

Do not bypass the protection even for an emergency response. If you cannot secure an approver in the remaining two cases, record the target, the reason, the impact, and whom to ask for approval next in the project register, and wait for approval.

## 8. Working on multiple projects in parallel

To run several projects side by side in the same repository, keep the project you mainly handle on that machine in the main working tree, and put each of the others in a worktree at `../<repo>-<project-id>` with `project/<project-id>/develop` checked out (refer to “Permanent working tree for each project” in the [[specdojo:git-branching-standard|Git Branching Standard]] for the norm).

### 8.1. Adding a second or later project

Keep the settings of all projects in the single `.specdojo/specdojo.config.json` on `main`. The integration branch of each project is branched from `main`, so fix the settings on `main` first, and then prepare the integration branch and the working tree. Do not commit to `main` directly; make the change on a branch cut from `main`, and the user merges it. If you are still in the first setup, before the first commit on `main`, add all the projects to use without cutting a branch, have the user commit them to `main` together with the foundation, and go to step 3.

When the settings of an existing project are only on its integration branch and not on `main`, bring those settings into `main` first. If you add a project without doing so, the settings on `main` and on the integration branch diverge.

1. On a branch cut from `main`, add the project to the settings. `project add` only writes files on the current branch, and neither commits nor pushes.

   ```bash
   git switch -c feature/prj-0002/add-project main
   npx specdojo project add --project prj-0002 --name "Inventory renewal" --repo app=../app --repo-branch app=develop --dry-run
   npx specdojo project add --project prj-0002 --name "Inventory renewal" --repo app=../app --repo-branch app=develop
   git diff
   git add .specdojo/specdojo.config.json .gitignore .gitattributes
   git commit -m "chore: add prj-0002 to the SpecDojo config"
   ```

2. The user merges this branch into `main`. When there is a remote and `main` is protected, merge it through a Pull Request, and update the local `main`.

3. Check what will be created, and then create it. The working tree is created at `../<repo>-prj-0002`.

   ```bash
   git switch main
   npx specdojo project prepare --project prj-0002 --dry-run
   npx specdojo project prepare --project prj-0002
   ```

4. Follow the “Next steps” shown at the end, and commit the roster and the role definitions in the working tree. When `sync` is enabled, obtain the approval of the user, push `main` and the integration branch, and then run `register branch-push`.

5. Move to the working tree, and check what is left to set up with `npx specdojo orchestrator brief`. In the working tree, the project is decided from the current branch, so you can file items without `--project`.

You can choose the working tree and the starting branch as follows.

| What you want                                                          | What to add to `project prepare`                                                                                      |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Put the working tree somewhere else                                    | `--worktree-path <path>`                                                                                              |
| Add no working tree, and switch the main one to the integration branch | `--no-worktree`. After switching, run the same command again to create the roster and the register                    |
| Branch from settings kept on a branch other than `main`                | `--start-point <ref>`. If you pass the integration branch of another project, its unfinished records are included too |

Bring the new settings into the integration branches of the existing projects with the steps in “Merging updates from main”. There is no hurry while you use only the existing projects. If a command stops partway, remove the cause and run the same command again; what is already done is skipped. For the options and the conditions that stop the commands, see “project add” and “project prepare” in the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]].

### 8.2. Using the working trees

You can also use `project prepare` to create only the working tree of a project that already has an integration branch, for example on another machine. When only the remote integration branch exists, it is taken over. To create the working tree by hand, use the following.

```bash
git worktree add ../<repo>-<project-id> project/<project-id>/develop
```

To file items in or refer to the register of another project, declare an alias in the top-level `external_projects` of `.specdojo/specdojo.config.json`, with the relative path of the default working tree (`../<repo>-<project-id>`) in `path` and the ID of the other project in `project_id`. Because each machine may keep a different project in the main working tree, a worktree may find the other project somewhere other than the default location (for example, when `prj-0002` is in the main working tree `<repo>` and you point to it from the worktree `../<repo>-prj-0001`). In that worktree, override `path` in `external_projects` with `../<repo>` in its local settings (`.specdojo/specdojo.local.config.json`) (see “Keys of `external_projects`” and “Local settings” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for the keys and the rules for overlaying settings).

```json
{
  "version": 1,
  "external_projects": {
    "prj-0002": {
      "path": "../<repo>"
    }
  }
}
```

| Situation                                                  | Response                                                                                                   |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| You run exec                                               | Start it from the working tree of the target project, and check the current branch before running          |
| You merge `develop` into the worktree of a feature or exec | Name the `develop` of the target project explicitly, with the steps in “Creating a worktree for a feature” |
| Several projects change the same shared file               | Decide the order of integration, and synchronize the shared change through `main`                          |

## 9. Migrating an existing feature branch

You may rename a `feature/<topic>` that has not been published, or that only one person is working on, to a name that includes the project ID.

```bash
git branch -m \
  feature/branch-policy \
  feature/prj-0001/branch-policy
```

To rename the branch that is currently checked out:

```bash
git branch -m feature/prj-0001/branch-policy
```

If the branch has already been published to the remote, publish the new name and set its upstream, check the impact on users and Pull Requests, and then delete the old name.

```bash
git push -u origin feature/prj-0001/branch-policy
git push origin --delete feature/branch-policy
```

For a branch that is under review or that several people are working on, it is safer not to force a rename and to switch to the new naming after the work is completed.

## 10. Specifying the integration destination of a product repository

In a separate-repository setup, a single `develop` is recommended for the product repository. If the product side has its own branch rules (such as GitHub flow or git flow), follow them and specify the integration destination in `repos[].integration_branch`. In that case, branch names do not need to include the project ID, and how changes are brought into `main` and the merge method also follow the rules of the product side.

### 10.1. Choosing `integration_branch` with GitHub flow and git flow

| Practice on the product side                    | Example of `repos[].integration_branch`           | Explanation                                                                                                                                           |
| ----------------------------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| No rules (recommended), or git flow             | `develop`                                         | Integrate features into `develop`, and bring `develop` into `main`                                                                                    |
| GitHub flow that requires a PR to `main`        | `main`                                            | Set `repos[].integration_strategy` to `branch-only`. The runner leaves the working branch without integrating it, and the user creates a PR to `main` |
| GitHub flow that integrates into a topic branch | Name of the topic branch (e.g. `feature/<topic>`) | Integrate into the topic branch, and finally bring it into `main` with a PR                                                                           |

If the topic differs for each register execution in a worktree, you can specify the integration destination with `exec run --integration-branch <repo>=<branch>` without rewriting the settings file. If it is not specified, `repos[].integration_branch` is used; if that is also omitted, the current branch of that repository is used.

`guarded-push --repo` can be used only for a repository whose `repos[].integration_branch` is `develop` or `project/<project-id>/develop` (or is omitted). For a repository that declares `main` or a topic branch, it cannot send even `feature/<topic>`, so a person sends branches with `git push`.

### 10.2. Merge methods and tracing with `Refs:`

Commits on product-side exec branches and their merge commits carry the trace key `Refs: <project-id>:<item-id>`, and tracing relies on this key, not on SHAs. “Traceability through results” in the [[specdojo:multi-repository-guide|Multi-Repository Operation Guide]] is the authoritative source for how `Refs:` and recorded SHAs survive under each merge method, for the setting that keeps `Refs:` in a squash merge, and for checking with `git log --grep`.

On the product side, the work branch is `feature/<topic>` by default, the first line of a commit has the Conventional Commits form, such as `feat: <summary of the run's change>` (the executor writes the summary; see `repos[].commit_subject_source`), and a merge commit is `Merge branch '<work branch>' into <integration destination>`. The reason for the change that the executor wrote is also put in the body of the commit by default (`repos[].commit_body`). For a repository that sends PRs upstream, you can also use `repos[].rerun_commit`, which puts commits from re-runs in a form that can be squashed before the PR. See “Keys of `repos`” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for their behavior and settings, and for the settings that restore the earlier forms.

### 10.3. Operating both repositories with a single develop

In a project repository started with `git init -b develop`, you can set the integration destination of every project, and of the product repository, to `develop`. Start a new project repository on `main` in line with “Branches in a separate-repository setup” in the [[specdojo:git-branching-standard|Git Branching Standard]], and use `project/<project-id>/develop` for each project.

```json
{
  "projects": {
    "prj-0001": {
      "integration_branch": "develop",
      "repos": [{ "name": "core", "path": "../app1", "integration_branch": "develop" }],
      "sync": { "enabled": true }
    },
    "prj-0002": { "integration_branch": "develop", "sync": { "enabled": true } }
  }
}
```

In this setup, read `project/prj-0001/develop` in the examples of this guide as `develop`. The names of feature, exec, and sync branches of the project repository keep their existing form, which includes the project ID. A run that contains no changes to the product repository leaves neither a commit nor a branch in the product repository.

For an urgent fix to a published version, cut `hotfix/<topic>` from `main` of the product repository, bring it into `main` with a Pull Request, assign a version, and then merge it into `develop` as well.

```bash
git -C ../app1 switch -c hotfix/fix-crash main
# After committing the fix, the orchestrator shows the range, obtains approval, and sends it (approved_tip is the SHA displayed in Tip)
specdojo push-range --project prj-0001 --repo core --branch hotfix/fix-crash
specdojo guarded-push --project prj-0001 --repo core --branch hotfix/fix-crash --expect "$approved_tip"
```

To continue the changes for the next version on `develop` while you prepare the publication of a minor release, cut `release/<version>` from `develop` of the product repository when you start preparing the publication. Put only fixes for bugs found before publication, the version number, and the changelog there, bring it into `main` with a Pull Request, and assign a version. After publication, merge `main` into `develop` and delete `release/<version>`. Follow “Branches for minor and patch releases” in the [[specdojo:git-branching-standard|Git Branching Standard]] for the changes allowed and for when to use `hotfix/<version>` instead.

```bash
git -C ../app1 switch -c release/0.23.0 develop
# After committing the fixes and the version number, the orchestrator shows the range, obtains approval, and sends it
specdojo push-range --project prj-0001 --repo core --branch release/0.23.0
specdojo guarded-push --project prj-0001 --repo core --branch release/0.23.0 --expect "$approved_tip"
# After publication, bring main into develop. A person deletes release/0.23.0
git -C ../app1 switch develop
git -C ../app1 merge origin/main
```

## 11. Checklist before and after work

| When                                 | What to check                                                                                                                                                                                  |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Before branching                     | Target project ID, current branch, uncommitted changes, and whether the branch you start from is synchronized                                                                                  |
| After creating a worktree            | Branch name, worktree path, and base commit                                                                                                                                                    |
| Before synchronizing                 | That the worktree is clean, and which branch you merge from                                                                                                                                    |
| Before integrating a feature or exec | Integration destination (for a feature, the `develop` of the target project; for exec, the `develop` or feature that was current when it was run), validation results, and uncommitted changes |
| Before integrating into main         | That a `develop` containing the latest `main` is on the remote, validation of the whole project, what is to be reviewed, and unresolved matters                                                |
| Before deleting                      | That it has been integrated, and that no commit, change, or result remains that has not been saved elsewhere                                                                                   |

If you started work from the wrong branch, do not integrate it as is; check the differences between the current commit and the correct base. If you cannot decide how to fix it, keep the branch and the worktree, and ask for a review without performing any operation that would lose changes.
