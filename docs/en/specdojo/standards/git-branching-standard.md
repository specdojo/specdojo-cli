---
specdojo:
  id: specdojo:git-branching-standard
  type: standard
  status: draft
  translated_from:
    locale: ja
    source_hash: ed5b1bc0ac283d6b584d8d532dca8b7e9c9978f635e90fffd487e7fc79c2e7ef
    date: "2026-12-31"
---

# Git Branching Standard

This standard defines the branch structure, naming, direction of integration, and protection conditions for safely integrating changes per project and automatic execution per task in a project repository that manages project documents and kata together. See [branch-workflow-guide.md](../guides/branch-workflow-guide.md) for the concrete operations.

## 1. Purpose and scope of application

- This standard applies when projects are managed in units of `prj-xxxx` in one repository, and feature work or SpecDojo exec is carried out for each project.
- It specifies the responsibilities and the direction of integration of `main`, the project integration branch, feature branches, and exec branches.
- The naming and the direction of integration also apply to work that does not use a Git worktree; when a worktree is used, the conditions for resolving the base branch apply in addition.
- It also specifies the message conventions for commits put on these branches.

## 2. Basic policy

- Treat `main` as the stable point of integration shared by the whole repository, and do not directly accumulate in it unintegrated changes of projects in progress.
- For each project, make `project/<project-id>/develop` the central integration branch, so that the features and exec of the project have a single place to branch from and to integrate into.
- Separate features managed by people, exec managed by SpecDojo, and the permanent worktrees of interactive agents by namespace and life cycle.
- Fix the direction of integration, and do not create a path by which changes flow directly from a task branch into `main`.
- Write the rules in words that do not depend on a specific hosting service. A “review unit” refers to a set of changes that is merged after someone other than its author has reviewed it and the checks have been confirmed to pass (a Pull Request on GitHub). Only a promotion that meets the conditions of `Promotion to main in solo operation` may omit, in a review unit, the review by someone other than the author. See the [[specdojo:branch-workflow-guide|Branch Workflow Guide]] for the setup steps.

## 3. Types and naming of branches

| Type                | Naming pattern                              | Required                                                      | Branches from                        | Integration destination                                                                            | Managing party           |
| ------------------- | ------------------------------------------- | ------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------ |
| Stable integration  | `main`                                      | Yes                                                           | -                                    | -                                                                                                  | Repository administrator |
| Project integration | `develop` or `project/<project-id>/develop` | Yes                                                           | `main`                               | `main`                                                                                             | Project                  |
| feature             | `feature/<project-id>/<topic>`              | Yes                                                           | `develop` of the target project      | `develop` of the target project                                                                    | People                   |
| exec                | `exec/<project-id>-<task-id>`               | Yes                                                           | Integration destination at execution | `develop` of the target project in solo operation. A feature cut from it in multi-person operation | SpecDojo CLI             |
| sync                | `project/<project-id>/sync/<kind>`          | Yes in multi-person operation. The standard in solo operation | `develop`                            | `develop` (one way; leases are not integrated)                                                     | SpecDojo CLI             |
| release             | `release/<version>`                         | Optional                                                      | `develop`                            | `main`. After publication, merge `main` into `develop`                                             | Product administrator    |
| hotfix              | `hotfix/<topic>`                            | Optional                                                      | `main`                               | `main` and `develop`                                                                               | Product administrator    |

- `<project-id>` must match the ID of the target project.
- Decide the name of the project integration branch in `projects.<project-id>.integration_branch` (`project/<project-id>/develop` when omitted). Follow `Branches in a separate-repository setup` for how to choose the name.
- Use `release/<version>` only while you prepare the publication of a minor release in a product repository. Do not make it a permanent branch. When you do not cut it, bring `develop` into `main`. In both cases, assign the version on `main`.
- For `<topic>`, use lowercase letters, digits, and hyphens, and choose a name that identifies the purpose of the change. Only a `release` branch and a `hotfix` branch for a patch release use the version to release as it is (for example, `release/0.23.0` and `hotfix/0.22.1`).
- `<task-id>` is derived mechanically from the ID of the target schedule task.
- Sync branches are dedicated branches for sharing records on the remote. Using them is the standard in solo operation as well; omit them only when you develop locally without a remote. `<kind>` is `register`, `exec-events`, `routine`, or `routine-reports`, which publishes the reports of routines; when something else is shared in the future, add it under `sync/`. The single `project/<project-id>/register` that the former setting `register_sync` used was abolished in 0.19.0. Follow the [[specdojo:register-operation-guide|Register Operation Guide]] for moving from it. Follow `Three layers of change paths into develop` and `Required conditions by scale of operation` for what to place there, who writes, and whether the branch is integrated.
- Include the project ID in a newly created feature. An existing `feature/<topic>` may be used until the work in progress is completed. However, in a product repository in a separate-repository setup, `feature/<topic>` may also be used for new features.

### 3.1. Permanent worktrees of interactive agents

For a permanent worktree in which an interactive orchestrator is started in isolation, make the branch `worktree/<name>` and the location `../worktrees/<name>`. For `<name>`, use lowercase letters, digits, and hyphens, and choose a name that shows which agent it belongs to (for example, `claude-work` and `codex-work`).

- `worktree/` is the namespace that represents the permanent working branches of agents. Distinguish it from `exec/`, which is created and deleted for each task, so that these branches can be listed together with `git branch --list "worktree/*"`.
- The startup script confirms that the actual branch of an existing worktree matches `worktree/<name>`. If it does not match, do not start the agent; first check the uncommitted changes and the commits that exist only there, and then migrate. The startup script (`tools/worktree/open-agent-worktree.sh`) exists only in the repository of SpecDojo itself and is not included in the npm package.
- Do not use `--worktree` of Claude Code, because it fixes the branch to `worktree-<name>` and the location to `.claude/worktrees/<name>` and cannot be aligned with the other agents. Use `git worktree add` for all agents.

### 3.2. Permanent working tree for each project

When runs of several projects are executed side by side in the same repository, prepare a permanent working tree for each project. `exec run` uses the branch checked out at execution as the integration destination, so each project needs a working tree with its `develop` checked out.

- **Location and target branch**: Put the project that you mainly handle on the machine in the main working tree (`<repo>`), and put each of the other projects in a worktree at `../<repo>-<project-id>` with `project/<project-id>/develop` checked out. When you use a coordinator (`coordinator`), put the coordinator in the main working tree. When you add a coordinator during operation, you can also leave the project in the main working tree where it is, and put the coordinator next to it at `../<repo>-<project-id>`. In a worktree whose location differs from the default, override `path` in `external_projects` in the local settings of that worktree (`.specdojo/specdojo.local.config.json`) (see “Local settings” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for the details).
- **Naming**: Always end the directory name with `<project-id>`, to distinguish it from other repositories placed next to it (e.g. `<repo>-lp`).
- **Difference from the permanent worktrees of interactive agents**: “Permanent worktrees of interactive agents” places a `worktree/<name>` branch for isolating an agent at `../worktrees/<name>`, and differs in purpose, branch, and location from the working tree of this subsection, which permanently keeps the integration destination of a project, `project/<project-id>/develop`.
- **Reason for not placing it in `../worktrees/`**: `../worktrees/` is used only for worktrees that are created and deleted, such as those of features and exec. In the Dev Container configuration that SpecDojo creates (the mounts in `devcontainer.json` written by `init --devcontainer` and `devcontainer scaffold`), the parent directory of the repository (`..`) is bind-mounted, whereas `worktree_base` (`../worktrees` by default) is mounted on a named volume, so its content cannot be seen from the host and disappears when the volume is deleted. Place the permanent working tree of a project at `../<repo>-<project-id>`, which is within the bind mount.

### 3.3. Branches in a separate-repository setup

In a setup in which the project repository and the product repository are separate (“Separate-repository setup” in the [[specdojo:docs-structure-guide|Documentation Structure Guide]]), start the project repository on `main`, and keep on `main` the shared foundation (the installation of SpecDojo and the initial settings) and the settings of all projects (in the single file `.specdojo/specdojo.config.json`). Keep the project documents and registers on the integration branches, not on `main`. The integration branch of a project is the default `project/<project-id>/develop`, branched from `main`. A single `develop` is recommended for the product repository. When the product side has its own branch rules (such as GitHub flow), those rules take priority over the recommendation; declare an integration destination that fits them in `repos[].integration_branch`.

| Repository                             | Integration branch                                                                                               | Working branches                                                                                                                                                                                                |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project repository                     | `project/<project-id>/develop` for each project (the default; not written in the settings). Branched from `main` | `feature/<project-id>/<topic>`, `exec/<project-id>-<task-id>`, and `project/<project-id>/sync/<kind>`                                                                                                           |
| Product repository (recommended setup) | `develop`. Declared with `repos[].integration_branch: "develop"`                                                 | `feature/<project-id>/<topic>`, `feature/<topic>` (the default work branch of exec has the same form), `release/<version>` for preparing a publication, and `hotfix/<topic>` for urgent fixes after publication |

- After the settings of all projects to use are added, the user makes the first commit to `main` once, together with the foundation. When project documents already exist, commit without their `base_path`. The interactive orchestrator does not commit to `main`; with the approval of the user, it creates the integration branch, switches to it, and commits the project documents there.
- During operation, commit a change of the settings on a branch cut from `main`, and the user merges it into `main`. Then merge `main` into the integration branches of the projects that use it. An existing repository that keeps the settings on the integration branch can be used as it is. Bring the settings into `main` first when you add a coordinator or a second project.
- Branch the second and later projects from `main` as well. First run `specdojo project add` on a branch cut from `main` to add the project to the shared settings, and the user merges it into `main`. Then prepare the integration branch and the working tree with `specdojo project prepare`. This keeps the settings of all projects in one file on `main`, so that they do not diverge between integration branches. Follow “Adding a second or later project” in the [[specdojo:branch-workflow-guide|Branch Workflow Guide]] for the steps. To execute runs side by side, separate the working trees according to `Permanent working tree for each project`. Do not branch from the integration branch of another project, because the unfinished records of that project would be included.
- A repository operated with a single `develop` (one started with `git init -b develop`) can be used as it is. `init` and `config init` write `"integration_branch": "develop"` in the settings of a project created on `develop`. `project add` does not write this value, so to use the same branch for an added project, write the same value by hand in the settings of that project to share the branch. In this setup, an added project includes the records of the earlier projects, and runs cannot be executed side by side for each project, because the same branch cannot be checked out in two working trees. Migration to a branch for each project is not required.
- Except for `feature/<topic>`, `release/<version>`, and `hotfix/<topic>` in a product repository, keep the project ID in the names of working branches and sync branches. This is to keep which project a change belongs to and where its records are written separate for each project. In a product repository, SpecDojo exec also uses `feature/<topic>` (the topic is taken from the file name of the ticket) as its work branch by default. When a branch of the same name created by hand exists, exec stops before it starts, so change the topic or change the form of the name with `repos[].branch_template` (“Keys of `repos`” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]).
- Cut `hotfix/<topic>` from the `main` of the published version, bring it into `main` as a review unit, assign a version, and then merge it into `develop` as well. Do not cut `release/<version>` or `hotfix/<topic>` in the project repository. Follow `Branches for minor and patch releases` for which of the two to use.
- A setup that places the product and projects in the same repository (single-repository setup) also uses `project/<project-id>/develop` for each project.

### 3.4. Branches for minor and patch releases

When you separate the versions of a product into minor releases, which are published together, and patch releases, which contain mainly bug fixes, use the following two branches. Keep `develop` as the only permanent integration branch.

| Item                 | `release/<version>` (for example, `release/0.23.0`)                               | `hotfix/<version>` (for example, `hotfix/0.22.1`)                                                                                                                                                  |
| -------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Release              | Minor                                                                             | Patch                                                                                                                                                                                              |
| When to cut          | When you start preparing the publication                                          | When you decide to publish the patch                                                                                                                                                               |
| Branches from        | `develop`                                                                         | `main` of the published version                                                                                                                                                                    |
| Changes allowed      | Fixes for bugs found before publication, the version number, and the changelog    | Fixes for bugs in the published version and small additions and changes to experimental features (both only when they require no migration work from users), the version number, and the changelog |
| Changes not allowed  | New features and changes in behavior. Put them into the next version on `develop` | Unpublished changes. Do not merge `develop`                                                                                                                                                        |
| Bringing into `main` | Promote it as a review unit, and assign the version on `main`                     | Same                                                                                                                                                                                               |
| After publication    | Merge `main` into `develop`, and then delete the branch                           | Same                                                                                                                                                                                               |

Use the branch for a minor release (`release/<version>`) as follows.

- Gather the changes for a minor release (new features, changes in behavior, and changes that require migration work from users) on `develop`. When you cut `release/<version>` from `develop` at the start of preparing the publication, changes that enter `develop` after that go into the next version. You can continue the changes for the next version on `develop` while the release candidate is being finalized.
- When you can stop changes to `develop` while preparing the publication, you can promote from `develop` without cutting `release/<version>`.
- Fix a bug found before publication on `release/<version>`. To include a fix that was made on `develop` first, copy only that commit with `git cherry-pick -x`. Do not merge `develop` into `release/<version>`, because changes for the next version would be mixed in.
- After publication, merge `main` into `develop`. The fixes, the version number, and the changelog on `release/<version>` enter `develop` through this merge. Then delete `release/<version>`. For the next minor release, cut the branch from `develop` again.
- When the publication takes a long time and you want to use the fixes on `release/<version>` on `develop` earlier, you can merge `release/<version>` into `develop` on the way. This is the only direction allowed. When the version number and the changelog conflict, keep the unpublished section for the next version on the `develop` side. Even when you merged it on the way, do not omit the merge from `main` into `develop` after publication, so that the promotion merge commit becomes an ancestor of `develop`.

Use the branch for a patch release (`hotfix/<version>`) as follows.

- Cut the patch branch from `main` when you decide to publish the patch. One version can contain several fixes. Do not cut it from `develop`, because unpublished changes would be mixed in.
- Besides bug fixes, a patch may contain only small additions and changes to experimental features that require no migration work from users. Write them in the changelog. For the stability categories and for which version carries which change, follow "Stability categories (stable / experimental)" in the [[specdojo:command-reference|CLI Command Reference]]. Publishing a patch only for such changes is not recommended.
- Fix a bug that also exists in the published version on the patch branch first. After it is brought into `main` and published, merge `main` into `develop`. This avoids writing the same fix twice.
- To include in a patch a fix that was made on `develop` first, copy only that commit to the patch branch with `git cherry-pick -x`. Do not merge `develop`.
- Delete the patch branch after the changes are brought into `develop`. Cut the next patch branch from the new `main`.
- Fix a bug that does not exist in the published version (one introduced on `develop`) on `develop`. Fix one found in a minor release whose publication is being prepared on `release/<version>`.
- Do not create a permanent branch for patches, because it easily drifts from `develop` when a merge is forgotten. When the maintenance of the previous major version and the development of the next one run side by side, decide whether to add a permanent branch.

## 4. Norms for branching and integration

The standard change paths are as follows.

```text
main
└─ project/<project-id>/develop
   ├─ feature/<project-id>/<topic>
   │  └─ exec/<project-id>-<task-id>   (multi-person operation)
   └─ exec/<project-id>-<task-id>      (solo operation)

project/<project-id>/sync/register        ──(one-way merge)──> project/<project-id>/develop
project/<project-id>/sync/exec-events     ──(one-way merge)──> project/<project-id>/develop
project/<project-id>/sync/routine-reports ──(one-way merge)──> project/<project-id>/develop
project/<project-id>/sync/routine         (location of leases; not integrated)
```

| Operation                                    | Assessment criteria                                                                                                                                                                                                |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Creating project `develop`                   | It branches from a confirmed commit of `main`                                                                                                                                                                      |
| Creating and integrating a feature           | It branches from a commit of `develop` of the target project and is integrated into that `develop`. It is not integrated directly into another project or `main`                                                   |
| Creating and integrating exec                | It branches from `develop` of the target project, or from a feature cut from it in multi-person operation, and is integrated into the same branch                                                                  |
| Integrating project `develop` into `main`    | The necessary validation and review (the check by the person themselves while `Promotion to main in solo operation` applies) have succeeded, and the scope of changes and the unresolved matters have been checked |
| Bringing `main` into project `develop`       | It is brought in with a merge, without rewriting the history of the shared `develop`                                                                                                                               |
| Creating and integrating `release/<version>` | It branches from `develop` of the product repository and is integrated into `main`. After publication, `main` is merged into `develop`                                                                             |
| Creating and integrating `hotfix/<topic>`    | It branches from `main` of the published version of the product repository and is integrated into `main`. After that, `main` is merged into `develop`                                                              |

- `exec run --worktree` and `exec worktree merge` use the current branch in which they are executed as the integration destination. Before executing, confirm that it is `develop` of the target project in solo operation, or a feature cut from it in multi-person operation.
- The integration destination of a declared product repository is determined in the order of `--integration-branch <repo>=<branch>` of `exec run`, `repos[].integration_branch`, and the branch checked out in that repository. When `repos[].integration_branch` is not written, also confirm the current branch of that repository before executing.
- Even after a feature or exec is integrated, keep `develop` until the project is judged complete.
- Integrate project `develop`, `release/<version>`, and `hotfix/<topic>` into `main` as a review unit. Follow `Branches for minor and patch releases` for the changes allowed on `release/<version>` and `hotfix/<topic>`.

### 4.1. Three layers of change paths into develop

Divide the changes that go into project `develop` into the following three layers, by who creates the change and whether a prior review is needed.

| Layer | Kind of change                                                                                                             | Working branch                                                                               | How it is integrated into `develop`                                                                                                                                                                        |
| ----- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Changes that SpecDojo exec makes automatically per task                                                                    | `exec/<project-id>-<task-id>`                                                                | In solo operation, the runner integrates it as one commit. In multi-person operation, the runner integrates it into a feature as one commit, and that feature is integrated as a review unit               |
| 2     | Implementation, settings, and normative and design documents whose content was written by a person or an interactive agent | `feature/<project-id>/<topic>`                                                               | Merged after a review of the diff (refer to `Required conditions by scale of operation` for the method)                                                                                                    |
| 3     | Filing, closing, and status transitions in the register, and execution events of the schedule                              | `project/<project-id>/sync/<kind>`. Project `develop` in solo operation with `sync` disabled | In solo operation with `sync` disabled, committed directly. Otherwise, pushed to a sync branch and merged locally in one direction. It enters the remote together with a review unit of layer 1 or layer 2 |

For executions in layer 1 (Schedule tasks, and register items of `exec run --register`), the runner creates one commit that puts the merged content on the tip of the integration destination, and moves the integration destination forward by fast-forward. Existing commits of the integration destination are not rewritten, and rebase and squash merge are not used. In cases such as when a conflict has to be resolved, it becomes a `--no-ff` merge commit (“Merge in automatic execution” in the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]]).

Decide the boundary between layer 2 and layer 3 by whether a prior review of the change is worthwhile. Changes in which a review can find errors, such as implementation, settings, body text, and the content of decisions, are layer 2 even when they were generated or recorded with a command. Limit layer 3 to changes that only record already determined facts of execution in the register and involve no judgment of content. When recording and content changes are included in the same piece of work, treat the whole as layer 2.

What to place in the sync branches (the names are the default values) and whether they are integrated are as follows.

| Branch                                      | What to place                                                                             | Integration into `develop` |
| ------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------- |
| `project/<project-id>/sync/register`        | Tickets and events of the register (`controls/project-register/`)                         | Merged one way             |
| `project/<project-id>/sync/exec-events`     | Execution events of the schedule (such as claim and complete in `execution/exec/events/`) | Merged one way             |
| `project/<project-id>/sync/routine-reports` | Daily reports of routines (`execution/reports/`)                                          | Merged one way             |
| `project/<project-id>/sync/routine`         | Markers of acquisition and completion of routine leases (`execution/routines/leases/`)    | Not integrated             |

- The remote is the authoritative source for the sync branches. At each push, stop with CI checks any commit that contains files outside the range of the branch and, in `sync/register`, any record that violates the format or schema.
- The sync branches are merged automatically into the local integration branch (or a feature cut from it) without human approval. Do not rely on the automatic merge of the hosting service. In situations where the CLI does not merge them automatically, run `specdojo register branch-merge` before the work.
- Do not send only the merge commit that brought them in to the remote integration branch; put it in together with the changes to be integrated next after a review. During that time, the records in the remote integration branch lag behind the sync branches. CI that needs the latest records runs `specdojo register branch-merge` before its processing.
- Run records and grade results arise together with the results of exec, so do not place them in sync branches; keep them on the `develop` side.
- The runner pushes the status transitions of the register and the “Results” sections of its tickets to `sync/register`, and does not include changes to tickets in the exec branch.
- On `develop`, do not directly change the files that are placed in the sync branches (hooks and CI stop it).
- When filing from another project with `external_projects`, also push to `sync/register`, and do not push directly to `develop`.

See `sync` in the [[specdojo:specdojo-config-reference|Configuration Reference]] for the settings that enable this, and “Synchronization to dedicated branches (v0.10.0)” in the [[specdojo:register-operation-guide|Register Operation Guide]] for the steps for creation, synchronization, merging, checks, and recovery.

Layer 3 can be made an exception because register IDs are assigned randomly rather than sequentially, the generated index and views are excluded from Git management with `.gitignore`, and what Git manages is divided into tickets and events per item. Do not apply the exception to a register for which these premises do not hold, or to recording in which several people update the same authoritative file; treat it as layer 2.

A `todo` ticket to be executed by exec, and the records necessary for the execution, must be integrated into project `develop` before execution, or published to a sync branch and merged into the branch in which exec is executed. `exec run --worktree` creates a worktree starting from the commit of the current branch. Do not execute a `todo` that exists only in a feature and is on neither path.

### 4.2. Required conditions by scale of operation

The classification into three layers, where features branch from and are integrated into, and the constraint that the records of what exec executes are shared beforehand apply regardless of the scale of operation. Distinguish the conditions on the operating infrastructure as follows.

| Condition                                                | Solo operation                                                                                                                                                                                                                                      | Multi-person or multi-actor operation                                                                                                                                                           |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Review at integration of layers 1 and 2                  | Not needed for layer 1. For layer 2, during a period in which no approver independent of the author participates, a local check of the diff and a `--no-ff` merge may substitute for a review unit. Do not decide this by whether there is a remote | A review unit is required                                                                                                                                                                       |
| Approval of a promotion to `main`                        | While there is no independent approver, a promotion may proceed with the check by the person themselves when the conditions of `Promotion to main in solo operation` are met                                                                        | Approval by at least 1 person other than the author is required                                                                                                                                 |
| Server-side protection of project `develop`              | May be omitted                                                                                                                                                                                                                                      | Required. Enforce the conditions below on the server side                                                                                                                                       |
| Sync branches                                            | The standard, but not required. When you develop only locally, `sync` may be disabled and layer 3 records committed directly to project `develop`                                                                                                   | Required. Use them for layer 3 records. Limit direct pushes to the range of each sync branch                                                                                                    |
| Synchronizing project `develop` before cutting a feature | May be omitted when no remote is used                                                                                                                                                                                                               | Required. Bring in the remote `develop`, and cut a feature only after confirming that the only commits that exist locally alone are the merges that brought in the sync branches and the remote |

For the integration branch and `main` in multi-person or multi-actor operation, enforce all of the following on the server side. Do not use, for this operation, a repository on a hosting service or plan that cannot enforce them.

- Prohibit direct push, force-push, and branch deletion for everyone, including administrators.
- A merge is impossible without approval by at least 1 person other than the author.
- A merge is impossible unless the required checks pass.
- Do not permit anyone a protection exception (bypass). Do not make an exception for an actor or CI that integrates the results of exec, either.

Local hooks and CLI checks are aids for finding errors early. They can be bypassed, and do not run in an environment where they are not installed, so they do not substitute for enforcement on the server side. On GitHub, set these conditions with branch protection or a ruleset.

Before moving to multi-person or multi-actor operation, prepare all of the following.

- The server-side protection above is set on project `develop` and `main`.
- `sync` is enabled, and the sync branches have been created on the remote.
- There are hooks and CI that check pushes to the sync branches with `register branch-check`, and direct changes on `develop` with `register branch-guard`. The workflow that SpecDojo distributes does not include these two, so incorporate them into CI in each repository.

During a grace period in which these cannot be prepared, do not apply the conditions of solo operation to multi-person operation; record the target, the reason, the period, and the condition for returning in the project register.

### 4.3. Method of promotion from develop to main

A promotion from project `develop` to `main` must always create a merge commit whose second parent is the tip of `develop`. Use `git merge --no-ff` to reproduce it locally, and choose the method that creates a merge commit to integrate on a hosting service. Do not use squash merge, rebase merge, rebase / cherry-pick on a temporary branch, or exclusion of specific commits, because they do not record the ancestor relationship with the original `develop`. When you promote from `release/<version>` or `hotfix/<topic>`, use the same method with the tip of that branch as the second parent, and merge `main` into `develop` after publication.

What this method “consolidates” is not the physical number of commits but the first-parent history of `main`. The detailed commits of `develop` are kept in the DAG for audits and for `register history`, and the following display is the official history for following product changes.

```bash
git log --first-parent --oneline main
```

In the subject of the promotion merge commit, summarize the scope of the promoted changes, and make it possible to trace the validation results, approvals, and unresolved matters from the review unit. A normal `git log` also shows the detailed commits of `develop`. The reason for adopting this method is that it maintains the following properties while consolidating each promotion into one line in the first-parent display.

- All promoted `develop` commits become ancestors of `main`, and are not treated as unmerged again at the next promotion.
- Updates of `main` can be brought into the shared `develop` with a normal merge. The history is not rewritten even when a fast-forward is possible.
- The IDs and reachability of pushed commits are kept, and the audit information that falls back to the Git history is not lost.

After the promotion, confirm with `git merge-base --is-ancestor` that the tip of the promoted `develop` is an ancestor of `main`.

#### 4.3.1. Start of applying the promotion method

This method **takes effect from promotions made after these conventions are applied**. The first-parent history of `main` created before then is not consolidated.

If a merge commit whose second parent is `develop` was not created on `main`, and instead the merge for bringing changes into `main` was executed on the `develop` side and `main` was fast-forwarded, the first-parent chain of `main` follows the detailed commits of `develop`. In the parts of the history promoted in this form in the past, the transition commits of exec / register appear as they are in `git log --first-parent main`.

Consolidating an existing first-parent chain requires rewriting pushed history, and these conventions prohibit rewriting. The past parts are therefore left as they are. Readers use the history with the understanding that the first-parent display is consolidated only for the part after these conventions were applied.

The person in charge of a promotion confirms the following so that the direction of the merge is not reversed: merge `develop` with `main` checked out, or choose the method that creates a merge commit with `main` as the integration destination of the review unit and `develop` as its source.

#### 4.3.2. Promotion to main in solo operation

In solo operation, while no approver independent of the author participates, you may promote to `main` with the check by the person themselves, without approval by someone other than the author, when all of the following conditions are observed. The same applies to a promotion from `release/<version>` or `hotfix/<topic>`.

- **Merge commit**: Follow `Method of promotion from develop to main`, and integrate the review unit with a merge commit.
- **Passing the required checks**: Integrate only after all required checks pass. Do not remove the requirement for the checks.
- **Check by the person themselves**: The person who promotes checks the scope of changes, the validation results, and the unresolved matters, and leaves this in the review unit together with the date of the check. Distinguish it from approval by someone other than the author, and write it as “check by the person themselves”. Do not substitute a check by an agent.
- **Return when an approver joins**: At the point when an independent approver joins, make approval by at least 1 person other than the author required again. From the next promotion, you cannot promote with the check by the person themselves.

The only part of the server-side protection of `main` that may be removed is the requirement for approval. Continue to prohibit direct push, force-push, and branch deletion. Do not use these conditions for multi-person or multi-actor operation, or for the remaining 2 cases in `Approval gates and conditions for enforcing a PR`.

## 5. Synchronization, history, and protection

- On `main` and a project `develop` that is being shared, force-push and rebase that rewrites history are prohibited.
- On a published feature that other workers refer to, do not force-push or rebase without agreement.
- Merge updates of `main` into project `develop` at least before a promotion to `main`, and, when you keep using project `develop` after a promotion, before the next piece of work.
- Synchronize a feature worktree with `develop` of the target project as its explicit base.
- When working on multiple projects in parallel, do not depend only on the automatic determination of the base from the current branch of the main worktree; specify `develop` of the target project.
- Protect `main` on the server side regardless of the scale of operation: prohibit direct push, and make a review unit, approval by at least 1 person, and passing the required checks the conditions for a merge. Only the requirement for approval may be removed while `Promotion to main in solo operation` applies. Follow `Required conditions by scale of operation` for the conditions to enforce in multi-person or multi-actor operation.
- As the integration method of the repository, permit only the one that creates a merge commit. On `main`, this is to comply with `Method of promotion from develop to main`; on the integration branch, it is to keep the ancestor relationship with the sync branches. When the ancestor relationship is lost, `register branch-guard` regards the merged records as direct changes.
- Declare approvers by path, and make their approval required on the server side (on GitHub, `CODEOWNERS` and the setting that requires review from Code Owners). Assign the repository administrator to `main`, and the persons with approval authority in the project (PO / CCB) to what is to be approved in each project.

### 5.1. Guardrail that prevents direct pushes to main

The Lefthook `pre-push` that includes a check refusing pushes to `main` (generated, for example, with `config scaffold --lefthook --protect-main`) inspects the remote ref of each update that Git passes on standard input, and refuses an update to `refs/heads/main` regardless of the remote name. This check does not block pushes to other remote refs such as `project/<project-id>/develop`, features, and exec. When a push is refused, promote with a review unit, following `Method of promotion from develop to main`.

This hook is a guardrail that stops local mistakes early, not a boundary of access control. It can be bypassed with `--no-verify`, and is not executed in an environment where Lefthook is not installed. The actual boundary is the server-side protection of `main`.

To check the judgment without actually pushing, pass to the script the same 4 fields as the `pre-push` input of Git. The following command shows the refusal message with exit code 1.

```bash
printf '%s\n' 'refs/heads/local LOCAL refs/heads/main REMOTE' \
  | node tools/specdojo-pre-push.mjs --protect-main
```

In the repository of SpecDojo itself, the entry point is `tools/protect-main-push.mjs` (no arguments).

### 5.2. Push range of the interactive orchestrator

An interactive orchestrator does not use `git push`; it sends only the following branches with `specdojo guarded-push`. It does not send `main`, `exec/*`, sync branches, tags, the working branches of other projects, or `release/*` and `hotfix/*` of the project repository. SpecDojo commands such as `register branch-push` send the sync branches.

Before sending, show the branch, the remote, and the range and number of commits with `specdojo push-range`, and obtain the approval of the user each time you send. See the [[specdojo:orchestrator-operation-guide|Orchestrator Operation Guide]] for the steps.

| Destination                                   | Branches that can be sent                                                                                                                         |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project repository                            | The configured integration branch (`develop` or `project/<project-id>/develop`), and `feature/<project-id>/<topic>`                               |
| Declared product repository (`--repo <name>`) | `repos[].integration_branch` (`develop` when omitted), `feature/<project-id>/<topic>`, `feature/<topic>`, `release/<topic>`, and `hotfix/<topic>` |

Send the integration branch directly only in solo operation. In multi-person or multi-actor operation, send only features, and put changes into the integration branch as review units.

With settings in which the name of the integration branch is neither `develop` nor `project/<project-id>/develop`, nothing is sent. `<topic>` of `feature/<topic>` in a product repository is limited to a single-level name that does not contain `/`, and the same name as a project ID is excluded. This is so that `feature/<other-project-id>/<topic>` is not sent, as it is a working branch of another project.

Only when a product repository declares `repos[].preview_branch` (e.g. `site/next`, which publishes the version of the documentation site under development), the tip of the integration branch of that repository may also be sent to the branch for publication. `release/*` cannot be declared as the branch for publication. Only a fast-forward, in which the remote branch for publication is an ancestor of the integration branch, is permitted, and nothing based on anything other than the integration branch is sent. The user continues to publish stable (tags and `main`).

## 6. Completing and deleting branches

| Branch            | Condition for deletion                                                                                                                                | Condition for keeping                                                                   |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| feature           | The changes have been integrated into project `develop`, and no work remains that has not been saved elsewhere                                        | It is under review, conflicts are being resolved, or there are unintegrated commits     |
| exec              | The results of SpecDojo have been integrated into the integration destination at execution, and the records of the task have been completed           | It is blocked, is scheduled to be executed again, or has uncommitted changes remaining  |
| project `develop` | The changes of the project have been integrated into `main`, and there is no further work and no reason to keep it for audits                         | The project is in progress, or work after the release remains                           |
| release           | The changes have been integrated into `main`, and `main` after publication has been merged into `develop`                                             | The publication is being prepared, or there are commits not integrated into one of them |
| hotfix            | The changes have been integrated into both `main` and `develop`                                                                                       | There are commits not integrated into one of them                                       |
| sync              | The use of `sync` has ended, the records other than leases have been integrated into `develop`, and the other users have also switched their settings | While `sync` is enabled (permanent)                                                     |
| `worktree/<name>` | The permanent worktree of the agent has been abolished, and there are no uncommitted changes and no unintegrated commits that exist only there        | While the agent is started in the permanent worktree (permanent)                        |

- For a branch associated with a worktree, check the state of the worktree and the uncommitted changes first, and then delete the branch.
- For exec branches, as a rule, use the deletion with safety checks of the SpecDojo CLI.
- Do not keep branches permanently for checking integration; leave the necessary history in commits, review units, exec results, and events.

## 7. Multiple projects and the common base

- Distinguish changes specific to a project from changes that affect multiple projects, such as those to `src/**`, common templates, and common schemas.
- Do not hold changes to the common base independently in the `develop` of multiple projects for a long period. Decide the order of integration of the common changes, and synchronize them to each project `develop` through `main`.
- When multiple projects change the same file in parallel, leave the order of integration, the dependencies, and the owners in the project register or an equivalent management record.
- Until a dependency between projects is resolved, do not treat unintegrated commits of the project depended on as an authoritative source for another project.

## 8. Approval gates and conditions for enforcing a PR

By default, leave the approval of a change in commits (the status transition in the register and the approval section of the ticket), and limit the enforced gate of approval by a person (PR approval) to the following 3 cases. [register-operation-guide.md](../guides/register-operation-guide.md) is the authoritative source for the approval flow and approver roles by type.

“PR” in this section refers to a review unit. The approval gate here is the formal evidence that a register item has been approved. A PR that integrates the results of a feature or exec is a path of integration, not an approval gate. Outside the 3 cases, do not reinterpret its review as the formal approval of the register item; leave the formal approval in the commit and the approval section of the ticket.

| Case                                                                                 | Boundary                                     | Approver                                                  | Means of enforcement                                              |
| ------------------------------------------------------------------------------------ | -------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------- |
| `develop → main` promotion                                                           | The boundary at which changes land on `main` | Repository administrator                                  | Server-side protection of `main` and the declaration of approvers |
| Approval of a `change-request`                                                       | Approval to carry out the change request     | The person with the authority to approve changes (PO/CCB) | PR approve on the diff to be approved                             |
| Irreversible changes, high-risk changes, or breaking changes to the framework schema | Some `todo`/`issue`/`decision` items         | The person with approval authority for the type           | PR approve on the diff to be approved                             |

- Leave other approvals (normal operation of `decision` / `risk` / `question` / `issue` / `todo`) on a commit basis; making a PR the evidence of formal approval is not required. Updates of deliverables by planned tasks on the schedule and daily agent commits are also out of scope of the formal approval gate.
- Judge the reason for not enforcing PR approval on 3 points: reversibility (whether it is only a record or involves implementation), segregation of duties (whether avoiding self-approval holds without enforcement by the platform), and consistency with automation (the approval gate is not placed inside the automatic `exec → develop`).
- For an approval that falls under the 3 cases, do not count self-approval, and separate the author from the approver. Only the `develop → main` promotion may proceed with the check by the person themselves instead of approval, when the conditions of `Promotion to main in solo operation` are met. The PR assures the facts of the approval (the approver, the approval date, and the target diff), and the SSOT for the content of the decision is held permanently in the ticket.

## 9. Commit message conventions

- Write the subject and body of commits made by people and the orchestrator according to the skill `specdojo-commit-message` (`.agents/skills/specdojo-commit-message/SKILL.md`; in a repository where it is not distributed, the skill of the same name under `templates/agent-skills/` of the package). The skill is also the source of truth for the language, the length, and how to write `Refs:`.
- In a repository that has `commitlint.config.cjs`, use only the values defined in its `type-enum` for `type`.
- For the behavior and settings of the commits that the runner adds to products, the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] is the source of truth.
- For the automatic commits by the runner that accompany `exec` execution (such as status transitions in the register and the integration of worktrees), use the existing generation rules as they are. Do not rewrite them to align their form with commits written by people.
- A commit of a status transition in the register puts what happened, not the recording operation, at the start of the subject (for example, `docs(register PJR-XXXX): ready for review: <title>`), and holds the change of status, `Register-Event:`, and `Refs:` in the body. See “Subject and body of recording commits” in the [[specdojo:register-operation-guide|Register Operation Guide]] for the list of forms.

## 10. Prohibited content

| Prohibited content                                                                                                                                                            | Reason                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Integrating a feature / exec directly into `main`                                                                                                                             | It bypasses the validation and review per project                                 |
| Integrating into `develop` of another project                                                                                                                                 | It becomes unclear which project the change belongs to and where to trace it      |
| Force-pushing `main` or a shared `develop`                                                                                                                                    | It destroys the starting point of comparison for other branches and worktrees     |
| Using squash / rebase merge in the `develop → main` promotion                                                                                                                 | The ancestor relationship of `develop` and the Git fallback history are lost      |
| Running `exec worktree merge` without checking the integration destination                                                                                                    | The current branch becomes the integration destination as is                      |
| Deleting a worktree or branch without checking uncommitted changes                                                                                                            | Deliverables and results may be lost                                              |
| Creating a terminal branch named `feature/<project-id>`                                                                                                                       | A feature hierarchy that has the same name as its parent can no longer be created |
| Keeping `release/*` permanently, or leaving it after publication                                                                                                              | It adds a point of integration between `develop` and `main`                       |
| Merging `develop` into `release/<version>` or `hotfix/<version>`                                                                                                              | Changes for the next version are mixed into the version to publish                |
| Imposing an approval gate on the automatic integration of exec by the runner (a review unit used for integration in multi-person operation does not fall under this)          | It stops automatic execution and extends the approval boundary excessively inward |
| The author self-approving an approval in the 3 cases that enforce a PR (the check by the person themselves in `Promotion to main in solo operation` does not fall under this) | Segregation of duties breaks down, and the approval loses its effectiveness       |

## 11. Maintenance and revision rules

- When you change branch naming, check the branch derivation of SpecDojo, the worktree search, the tests, and the related guides at the same time.
- When you change the behavior of where exec branches from or is integrated into, check the consistency between [exec-worktree-guide.md](../guides/exec-worktree-guide.md) and the CLI implementation.
- When conflicts or mistaken integration are repeated in the operation of multiple projects, promote the explicit specification of the base branch to the settings for automatic execution.
- For exceptional operation, leave the target, the reason, the period, and the condition for returning in the project register or an equivalent management record.
