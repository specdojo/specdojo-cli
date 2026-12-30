---
specdojo:
  id: specdojo:exec-worktree-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: 3b98687e0209c7217509077e9f5bea13ed6d9ab3c7ae8f219e11846ef615cd39
    date: "2026-12-30"
---

# exec worktree Operation Guide

This guide explains how to perform isolated execution in separate steps with `specdojo exec worktree` and the safety conditions for those steps. See the [[specdojo:schedule-operation-guide|Schedule Execution Operation Guide]] for automatic execution and normal manual execution, and the [[specdojo:branch-workflow-guide|Branch Workflow Guide]] for the overall branch flow of project `develop`, feature, and exec. The [[specdojo:git-branching-standard|Git Branching Standard]] is the authoritative source for the rules on branch names and the direction of integration.

**Audience**

- Developers and operators who prepare a task worktree, run an agent, commit, merge, and remove the worktree while checking each stage

**What you will learn from this document**

- The responsibilities of the split worktree commands, the standard steps, how branches are derived, the safety conditions, and how to record complete and block

**What to read next**

- See the [[specdojo:branch-workflow-guide|Branch Workflow Guide]] for operating branches as a whole, and the [[specdojo:schedule-operation-guide|Schedule Execution Operation Guide]] for choosing between this and automatic execution.

## 1. Overview of the split worktree commands

This section shows the responsibilities of the split commands, the standard way to proceed, and the common derivation rules.

### 1.1. Roles of the split commands

`exec run --worktree` and `exec run --auto` perform worktree preparation, agent startup, commit, merge, and state updates all together. When a human proceeds while checking each stage, use the split commands under `exec worktree`.

| Command            | Responsibility                                                                                                 | Git changes          | Event changes |
| ------------------ | -------------------------------------------------------------------------------------------------------------- | -------------------- | ------------- |
| `worktree prepare` | Prepares the task worktree, and makes a checkpoint commit of the execution management files to the exec branch | Yes                  | None          |
| `worktree status`  | Checks the state of the worktree, the result, and the Git diff                                                 | None                 | None          |
| `worktree agent`   | Runs the agent command once in the worktree                                                                    | Depends on the agent | None          |
| `worktree commit`  | Commits the result and the changes to deliverables to the exec branch                                          | Yes                  | None          |
| `worktree merge`   | Merges the exec branch into the current branch                                                                 | Yes                  | None          |
| `worktree remove`  | Removes an integrated worktree                                                                                 | Yes                  | None          |
| `worktree prune`   | Audits and cleans up exec branches of the project that have no worktree                                        | Conditional          | None          |

The split commands do not implicitly run `claim`, `complete`, or `block`. The target task must be `doing` beforehand.

### 1.2. Standard steps

In this document, the working tree in which you start the split commands and in which the integration destination branch is checked out is called the “working tree of the integration destination”, the worktree for a task is called the “task worktree”, and the branch for a task is called the “exec branch”.

```bash
REPO_ROOT="$(git rev-parse --show-toplevel)"

specdojo exec claim \
  --project <project-id> \
  --task <task-id> \
  --by <actor>

specdojo exec worktree prepare --project <project-id> --task <task-id>

# Move to the path that prepare displayed
cd <worktree-path>
specdojo exec worktree status --project <project-id> --task <task-id>
specdojo exec worktree agent --project <project-id> --task <task-id>
specdojo exec worktree commit --project <project-id> --task <task-id>

# Return to the working tree of the integration destination, and confirm that the current branch is the integration destination
cd "${REPO_ROOT}"
git branch --show-current
specdojo exec worktree merge --project <project-id> --task <task-id>
specdojo exec worktree remove --project <project-id> --task <task-id> --delete-branch

specdojo exec complete \
  --project <project-id> \
  --task <task-id> \
  --by <actor>
```

`worktree merge` uses the current branch as the integration destination, so before running it, confirm that the current branch is the following integration destination.

- When operating alone: `develop` of the target project
- When operating with multiple people or multiple actors: a feature branch created from `develop` of the target project

Who commits the event that `complete` wrote depends on the synchronization setting (see “Recording complete / block”). If a problem is found midway, do not remove the worktree; run again from `agent`.

### 1.3. Common derivation rules

`exec worktree` does not create its own JSON or state files. The necessary information is derived each time from existing information.

The location of the worktree is decided in the order `--worktree-base`, `run.worktree_base` in the project settings, and the default `../worktrees`. A relative path in the setting or the default is resolved from the main working tree (the repository itself from which `git worktree add` was run), so the location is the same even when started from within a Job worktree. A relative path given explicitly in `--worktree-base` is resolved from the working tree where the command was started, and an absolute path is used as is. The integration destination is the branch where the command was started.

| Information                   | Derived from                                                          |
| ----------------------------- | --------------------------------------------------------------------- |
| Worktree name / branch        | Derives `<slug>` and `exec/<slug>` from the project-qualified task ID |
| Worktree path                 | Searches for the exec branch in `git worktree list --porcelain`       |
| plan / result paths           | Derived from the project settings and the task ID                     |
| claim actor                   | Derived from the claim event in `exec/events/`                        |
| Starting commit of comparison | Derived with `git merge-base HEAD <exec-branch>`                      |
| Merge destination             | The current branch in which `worktree merge` was run                  |

When the project can be resolved, the branch name includes the project ID. For example, `prj-0001:T-LAUNCH-prj-scope-010` becomes `exec/prj-0001-T-LAUNCH-prj-scope-010`.

### 1.4. Projects that declare product repositories

When `repos` is declared in a project of `specdojo.config.json`, the split commands handle the worktrees of all repositories of the task. The behavior of a project that does not declare it is the same as in the sections up to here.

| Command            | Behavior in a project that declares `repos`                                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `worktree prepare` | Creates `<worktree_base>/<task-id>/project/` and `<worktree_base>/<task-id>/<name>/` for each declared repository, and displays all the paths                 |
| `worktree status`  | Displays the path, branch, and uncommitted changes (`<name>:<path>`) of the product worktrees, and any missing worktrees                                      |
| `worktree agent`   | Starts the agent with `SPECDOJO_REPO_<NAME>` and the additional directories of the provider, and checks the protected settings and Git state in all worktrees |
| `worktree commit`  | Does not commit or integrate the product side. When changes remain in a product worktree, stops without committing the project side either                    |
| `worktree remove`  | Confirms that the worktrees of all repositories can be removed, and then removes them together                                                                |
| `worktree prune`   | Also targets orphaned exec branches left in product repositories                                                                                              |

Only `exec run --worktree` (for a register item, `exec run --register ... --worktree`) performs commits and integration that include the product side. For the order of integration, partial states at failure, and the handling of resumption, see “Worktrees of multiple repositories and the order of integration” and “Failure and resumption of integrating multiple repositories” in the [[specdojo:multi-repository-guide|Multi-Repository Operation Guide]].

## 2. Details of the split commands

This section shows the role, input and output, and safety conditions of each split command.

### 2.1. prepare

`prepare` creates a worktree dedicated to a claimed task.

```bash
specdojo exec worktree prepare \
  --project <project-id> \
  --task <task-id>
```

Main processing:

1. Confirms that the task state is `doing`.
2. Obtains the project lock.
3. Checks the plan, result, and claim event.
4. If there is no plan, generates it in the same way as `exec plan`.
5. Confirms that the staged changes in the index of the working tree of the integration destination do not overlap the checkpoint targets.
6. Creates the exec branch and worktree from the current HEAD of the integration destination.
7. Runs `npm ci` in the root of the task worktree and in each independent package that has a tracked `package-lock.json`.
8. Runs `specdojo build` in the worktree to prepare the generated files.
9. Copies the plan, result, and claim event into the worktree, and makes a checkpoint commit to the exec branch.

Unrelated uncommitted changes in the working tree of the integration destination are not included in the checkpoint commit. For staged changes, it shows the paths in a warning and keeps them, and stops only when they overlap checkpoint targets such as the plan, result, and claim event. When the checkpoint commit fails because of a hook or the like, it unstages only the checkpoint targets, and does not change unrelated staged changes.

The checkpoint is placed only on the exec branch, so no `prepare execution` commit is added to the first-parent history of the integration destination. The plan, result, and claim event on the side of the working tree of the integration destination remain uncommitted, and the fact that the task is `doing` is also visible from the integration destination.

`worktree merge` releases these copies (returns them to the state of HEAD) just before the integration, and the merge brings in the committed content of the exec branch. When the merge fails, the copies are restored.

When a task worktree is newly created, and when `exec run` resumes an interrupted preparation, it runs `npm ci --include=dev --prefer-offline --no-audit --no-fund` for each tracked `package-lock.json`, and places the `node_modules` of the root and the independent packages in the worktree as real directories. Dependencies are not shared with the original worktree, so the sandbox of the agent can run build, typecheck, and dependency updates while writing only inside the task worktree. The dependencies that come from the lock are the same as in the main working tree, so tarballs in the npm cache are used without revalidation, and the audit and fund queries, which are not needed for the preparation, are omitted.

When `prepare` reuses an existing task worktree, it only rebuilds the generated files, and does not run `npm ci` or make a checkpoint commit. Therefore, a `prepare` that failed midway is not fixed by running it again. Fix the cause, remove the worktree with the following operation, and then redo `prepare`.

| Failed processing                              | Removal operation                                                                                                                      |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Installation of dependencies, `specdojo build` | `remove --delete-branch`                                                                                                               |
| Checkpoint commit (such as when a hook fails)  | `remove --force --delete-branch`. This is because the copied result and so on remain uncommitted, and `remove` without `--force` stops |

When `remove` stops in a project that declares `repos` because a product worktree has not been created, remove the worktree and branch with `git worktree remove --force <worktree-path>` and `git branch -d <exec-branch>`.

A dependency whose `node_modules/<name>` in the main working tree is a symlink or junction, because of npm link or the like, does not remain in the lock. With `npm ci` alone, the worktree gets the published version, and the version of the runner itself is mixed with the version of `specdojo build` and `exec validate` in the worktree. For this reason, after `npm ci`, the whole set of files that the link target would publish (the range decided from `files` in `package.json` and so on, by the same rules as `npm pack --dry-run`) is copied into `node_modules/<name>` of the worktree as a real directory. This targets both the worktree of the project and the worktrees of `repos`.

- No link is created in the worktree. This removes the risk that, after a failed attempt to delete a worktree on Windows, the working tree at the link target is deleted by following the junction.
- The copy is made with copy-on-write (`COPYFILE_FICLONE` of Node), and falls back to a normal copy on a file system where it cannot be used. The copied dependency, the number of files, the copy method, and the time taken are output to the log of the run as `Inherited linked dependency: ...`. If there is no link, nothing is changed.
- When `dependencies` in the `package.json` of the link target are not installed in the worktree, the preparation stops with an error that shows the names of the dependencies and how to fix it. `package-lock.json` and `package.json` are not rewritten. Links recorded in the lock, as with npm workspaces, are created by `npm ci`, so they are not copied.
- Switch this inheritance with `run.inherit_linked_dependencies` of the project (`true` by default) (“Keys of `run`” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]).
- What is copied is the current content of the link target of the main working tree. Even when a worktree was also created for the repository of the dependency in the same task, in-progress changes in that worktree are not reflected in the copy.

The installation of dependencies, the generation, and the checkpoint commit are awaited in order, asynchronously. In other tasks of the same runner, the end of parent validation can be processed in the meantime. Product repositories are also prepared in the order of declaration.

When a `node_modules` symbolic link created by a past version is detected, only the link is deleted, without changing the link target, and it is then replaced with `npm ci`. When the installation fails, it ends with an error without starting the agent, and keeps the task worktree so that you can investigate. The registry and npm cache needed to obtain the dependencies must be available from the environment that starts `exec run`.

Following the installation of dependencies, the generated files `docs/**/generated` and `.specdojo/doc-index.json` are rebuilt in the worktree. This is because they are targets of `.gitignore` and are not included in the checkout of the worktree, so tests and validations that presuppose the generated files would fail for reasons unrelated to the deliverables of the task. The generation runs the CLI in the worktree (`src/specdojo.ts` in the repository of SpecDojo itself, and `node_modules/.bin/specdojo` in a repository that uses it as a dependency) with the worktree as the working directory, and goes through all steps without narrowing the scope. Even when the generation targets increase, the preparation processing does not need to be changed.

The generation is redone at reuse too because, unlike dependencies, generated files become stale by remaining as they were at the previous execution, and do not exist in a worktree created by a version that has no generation stage. In a repository without `.specdojo/specdojo.config.json`, or when there is no CLI in the worktree, the generation is skipped. When the generation fails, it ends with an error as `Worktree preparation failed: specdojo build ...`, in a form that shows it is a failure of the preparation and not of the deliverables.

### 2.2. status

`status` is a read-only command that checks where the split execution currently stands.

```bash
specdojo exec worktree status \
  --project <project-id> \
  --task <task-id>
```

Main information displayed:

| Information       | Content                                                         |
| ----------------- | --------------------------------------------------------------- |
| task state        | `doing` / `blocked` and so on                                   |
| claim actor       | The current actor of the execution                              |
| worktree          | path and branch                                                 |
| plan / result     | Whether they exist, and their change state                      |
| Git diff          | Uncommitted changes, staged changes                             |
| Integration state | Whether the exec branch has been merged into the current branch |

Even when the worktree is not prepared, you can confirm this as `not prepared`; nothing is deleted or created.

### 2.3. agent

`agent` starts the agent command once, with the prepared worktree as the current directory. Run `agent` and the following `commit` inside the directory of the task worktree. When run elsewhere, they stop with `Run this command inside the task worktree`.

```bash
specdojo exec worktree agent \
  --project <project-id> \
  --task <task-id>
```

By default, it uses the nickname of the claim actor, and resolves the command from the member attributes and `providers.<provider>.command_template` in `.specdojo/exec-defaults.yaml`. `[[id]]` in the plan is expanded in the same way as `index replace --format path --missing keep`, and passed to the standard input of the agent.

To specify another registered agent explicitly, use `--by <nickname>`. A raw command string cannot be specified.

```bash
specdojo exec worktree agent \
  --project <project-id> \
  --task <task-id> \
  --by opencode-executor
```

`agent` does not perform retry, fallback, commit, merge, or event updates. It returns the exit code of the agent command as its own exit code. However, when a change to protected settings or the Git state is detected, the exit code is 1 even if the agent command ended with 0, and the reason is left in the handoff of the result.

### 2.4. commit

`commit` commits the result and deliverables that the agent updated to the exec branch.

```bash
specdojo exec worktree commit \
  --project <project-id> \
  --task <task-id>
```

The main paths excluded from what is committed are as follows. This table is the authoritative source for the list of exclusions.

| Excluded                                    | Reason                                                                                                                                       |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `tmp/`                                      | Temporary files for the work of the agent are not included in the commit                                                                     |
| `plan.md`                                   | The plan is an input of the execution, not a deliverable of the agent                                                                        |
| `execution/runs/` other than the target run | Records of other tasks and other runs are not mixed in. It stops if changes remain (see below)                                               |
| `exec/events/`                              | Events are handled by the state management on the side of the working tree of the integration destination                                    |
| `generated/`                                | Regenerated files are not mixed into the deliverables of the task                                                                            |
| `.specdojo/doc-index.json`                  | It is regenerated in both the working tree of the integration destination and the task worktree, so it is kept from conflicting in the merge |

The result of the target task is included in the same commit as the changes to deliverables. When there are no changes, no commit is created.

When changes remain in `execution/runs/` other than the target run (including the old `exec/plans/` and `exec/results/`), the commit and integration are stopped in agent execution. In a schedule task of a human, they are only excluded from the commit, and it does not stop.

In addition to the exclusions in the table above, as a measure against prompt injection, what is committed is narrowed with an allowlist per mode, and the commit and integration are stopped if changes outside the allowlist remain. For the permitted paths, and the output and record location at a stop, see “Allowlist of what is committed” in the [[specdojo:exec-config-guide|exec Configuration Guide]].

A task derived from the register (`origin: register`) does not use the allowlist, and commits the diff of the working tree with only the exclusions in the table above applied. For new files that are not in HEAD, it commits those placed in the top level of the repository, known deliverable directories (`docs/`, `src/`, `tests/`, `tools/`, `scripts/`, and `packages/`), top-level directories tracked in HEAD, the result and evidence of the target task, and the deliverables resolved from `targets` of the plan. Files under `tmp/` are always excluded from what is committed. New files placed in any other untracked directory are subject to the stop guard above. When a new file added at the top level is committed, it is listed as “files added at the top level” in the integration log and in the handoff of the result. Changes and deletions of existing files, and human work (`execution: human`), are committed as before. The check for promotion to `ready` applies only to the paths to be committed, so `ready` in a temporary file under `tmp/` does not stop the integration.

Before creating deliverables in a new top-level directory of a product repository, declare the files in the item's `targets`, for example `app1:presentations/deck.md`. If multiple files are needed, `app1:presentations/` allows files under that directory. Permission stays limited to the named repository and path, and `tmp/` remains excluded. The check uses `targets` checkpointed at HEAD before the agent starts; editing only the plan in the task worktree does not extend permission.

If a run stops after creating files in an undeclared new top-level directory, stderr, the integration error, `integrate.log`, and the result handoff explain the cause and recovery. For required deliverables, have a person or orchestrator commit a README or another file in that directory on the product integration branch, bring that commit into the task worktree, then resume integration. Git does not track empty directories. Move temporary files to `tmp/` or remove unneeded files. To retry with paths declared in advance, update the item and start a new run.

### 2.5. merge

`merge` integrates the commits of the exec branch into the current branch in which the command was run.

```bash
specdojo exec worktree merge \
  --project <project-id> \
  --task <task-id>
```

Safety conditions:

| Condition                                                             | Meaning                                    |
| --------------------------------------------------------------------- | ------------------------------------------ |
| There are unintegrated commits on the exec branch side                | A diff to merge exists                     |
| There are no uncommitted changes to be committed in the task worktree | The result / deliverables are not left out |
| The current branch is not the exec branch                             | It does not merge into itself              |
| The current uncommitted changes do not overlap the paths to be merged | Manual changes are not broken              |

The copies that `prepare` left in the working tree of the integration destination are released before the overlap is judged (see “prepare”). It stops when any other uncommitted change overlaps the paths to be merged.

For staged changes that do not overlap the merge targets, the diff of the index is saved temporarily and restored after the merge. Partial staging and binaries are also kept, and files being worked on are not rewritten. Only the changes of the exec branch and the records of the runner go into the integration commit, and uncommitted results and criteria written by a separate grade remain in the working tree. The same rule applies to the integration destinations of multiple repositories. The staging is also restored when the merge fails. When it cannot be restored because of a conflict with an external Git operation, or when an earlier integration crashed and left its backup, it stops and shows where the backup is and how to restore it (see “When it stops because a backup of staged changes is left”).

The runner also waits asynchronously for the merge and the subsequent dist update, holding the scheduler lock and maintaining exclusive access for task integration until both operations finish. Waiting to obtain a lock does not stop the event loop either. The time taken by each process is recorded in the standard error of the runner as the JSON `worktree-operation-timing`. `operation` is `npm-ci`, `specdojo-build`, `yaml-pages-build`, `root-merge`, `product-merge`, or `build-if-stale`; `at` is the start time, `duration_ms` is the time taken, and `event_loop_delay_max_ms` is the longest stop during the wait.

While the process of its owner is running, the scheduler lock is refreshed by a heartbeat, and it is not taken over even when a hook or the dist update takes long. When the owner ends abnormally, the next process takes the lock over after about 30 seconds (after 5 minutes for a lock left by an old version without a heartbeat). Integrations and recordings of the runner wait up to 40 minutes by default, and output the elapsed time and the owner to the standard error every 30 seconds. State transitions such as `exec claim` stop waiting at `--lock-timeout-ms` (10 seconds by default). Extend this value when you run them by hand during an integration.

#### 2.5.1. Manual merge

`exec worktree merge` handles only Schedule tasks. It integrates in the same way as `git merge --no-ff`, and does not fold the commits of the exec branch. When `--ff-only` is specified, it integrates only when a fast-forward is possible.

When the plan, result, and claim event that the recording commit at the end of a run put into the integration destination first conflict with the same files on the exec branch side as additions on both sides, only the records of the run of that task (under `runs/schedule/<task-id>/`) and the copies of the checkpoint are resolved with the content of the exec branch side (see “Recording execution records” in the [[specdojo:schedule-operation-guide|Schedule Execution Operation Guide]]). This resolution also applies to the merge of automatic execution.

When a merge commit could not be created because of any other conflict or a failure of a commit hook, it returns the integration destination to the state before the start with `git merge --abort`, and ends with an error. Manual execution does not change the state of the task, so the task remains `doing`, and the exec branch and worktree also remain. Resolve the cause, and then run `worktree merge` again. For a conflict, merge the integration destination in the task worktree, resolve it, commit, and then run it again (see “Merging the base branch”). When you cannot continue, record `exec block`.

#### 2.5.2. Merge in automatic execution

The following is the behavior when a runner such as `exec run` integrates, and does not apply to a manual `exec worktree merge`.

In `exec run --register`, `--auto`, `--track`, and `--task`, and in overnight runs, `exec(<task-id>): <task name>` is used as the subject of the integration commit, so that the first-parent history of the integration destination has one commit per task. In the `<task name>` of a Schedule task, the name of the deliverable is added to the name of the task (see “Recording execution records” in the [[specdojo:schedule-operation-guide|Schedule Execution Operation Guide]]).

For a Schedule task (`--auto`, `--track`, `--task`, and overnight runs) and a register item (`exec run --register`), the same processing puts one commit into the integration destination of the project repository. The runner computes the tree that merges the tip of the integration destination and the tip of the exec branch, creates a commit whose only parent is the tip of the integration destination, and moves the integration destination forward by fast-forward. The pair of a commit and a merge commit with the same subject is not created.

- The integration destination only moves forward by fast-forward, and existing commits are not rewritten. Rebase and squash merge are not used. The exec branch and the task worktree are not changed during the integration either.
- The body of the commit holds the main points of the execution (the final message of the executor), the state transition (register items only), the executor and reporter, the subjects of the intermediate commits (`Folded-Exec-Commits:`), the tip of the exec branch that was integrated (`Integrated-Exec-Commit: <sha>`), and `Refs:`.
- The tip of the exec branch does not become an ancestor of the integration destination. Whether the branch has been integrated is judged from the `Integrated-Exec-Commit:` line, and removal of the worktree, cleanup of leftover branches (`exec worktree prune`), rerunning, and `--resume` read this line. Only a line in the last paragraph of the body, just before the `Refs:` at its end, counts, and the whole line must match the tip of the exec branch. A commit whose `Refs:` names an item other than that of the exec branch, and a recording commit (one that has `Register-Event:`), are not counted. Text of the same form in the summary or in the reason for waiting does not make a branch integrated. After the integration, the exec branch is deleted with `git branch -D` on the basis of this judgment.
- When `commit.gpgSign` is enabled, the integration commit is signed. When it cannot be signed, the runner stops with the reason without changing the integration destination. Make the signing tool usable without input, and then resume.
- When another commit enters the integration destination between the creation of the commit and the fast-forward, the commit is created again on the new tip. The runner tries up to three times including the first, and stops as a failure if it still cannot move the integration destination forward.
- The `commit-msg` hook is not run for a commit of this form.
- In the following cases, the intermediate commits are folded into one commit that keeps the tree of the tip and has the merge-base with the integration destination as its parent, and a `--no-ff` merge commit is created (two commits go into the integration destination). The tip before folding remains in the reflog of the exec branch, and when the merge fails, the exec branch is returned to the tip before folding, so resumption proceeds with the same history as before folding.
  - When the repository of the integration destination has an executable `pre-merge-commit` hook. Many such hooks read files in the working tree, so the merge is left to Git, and the hook sees the index and the working tree after the integration. The location of the hook follows `core.hooksPath`. When there is only an entry file of lefthook or husky and `pre-merge-commit` is not defined, it is treated as having no hook, and one commit is created.
  - When there is a conflict with the integration destination and the resolution of recording files is needed (described below for register items; for Schedule tasks, the records of the run in “Manual merge”). When a Schedule task that does not use the dedicated branches is resumed after a failure, it can conflict with the run records already committed and take this form.
  - When the exec branch has merged commits that the integration destination does not have yet (to keep the ancestry).
  - When Git cannot use `git merge-tree --write-tree` (Git 2.38 or later).

Note that after an integration as one commit, the intermediate commit objects can disappear. Once the exec branch is deleted, intermediate commits that no other branch or tag reaches are removed by a later `git gc`. The integration destination keeps the integrated content, the subjects of the intermediate commits (`Folded-Exec-Commits:`), and the ID of the tip (`Integrated-Exec-Commit:`), but not the diff of each intermediate commit.

To keep the intermediate commits, put a tag or a branch on the `Integrated-Exec-Commit:` ID of the integration commit before they are removed.

```bash
git log -1 --format=%B <integration-commit>
git tag exec-keep/<ID> <Integrated-Exec-Commit-ID>
```

The tag is created only locally. To keep the commits in other clones as well, push the tag.

The form of commits and merges in product repositories does not change (it follows `repos[].integration_strategy`).

When `sync.enabled: true`, tickets and events, and exec events, are written to the dedicated branches and excluded from the commits of exec. In the integration destination, merge commits that merge the dedicated branches are added besides the integration commit of exec (see `exec run` in the [[specdojo:command-reference-exec|CLI Command Reference (exec)]] for the breakdown of the commits). Follow the [[specdojo:register-operation-guide|Register Operation Guide]] for transfer and recovery. The conflict resolution of tickets and events below is the processing when the dedicated branches are not used.

When only the recording files of the item itself (ticket, events, plan, and result) conflicted in the integration of a register item, the recording files are resolved as follows and a merge commit is created. This is because, for an item that has gone through `waiting` multiple times, the recording files change in both the integration destination and the exec branch even after the synchronization merge at wait. As with a normal `git merge`, the commit after the resolution does not run the pre-commit hook.

- Events (`events/pjr-<id>.yaml`) are resolved with the union of the events on both sides. Events with the same id are combined into one, lined up in order of time, and the chain of `previous_event_id` is relinked. Events appended at the integration destination during `waiting` (such as `register update`) also remain after the integration.
- After reordering, an event that does not change the state and exists only at the integration destination inherits the state immediately preceding it. When the continuity of the state cannot be kept with the union, such as when there is a state transition only at the integration destination, it is resolved with the exec branch side as before, and that is output to the integration log.
- The ticket is based on the exec branch side, and `type` / `priority` / `owner` / `due` that were changed by events existing only at the integration destination are reconstructed from the events. When an event on the exec branch side changed the same field later, the exec branch side is kept. The title and description (body), the fields that accompany a state transition, and the registration date and time are not reconstructed, because the original values cannot be restored from the events.
- The plan, result, and register (`pjr-index.md`) are resolved with the content of the exec branch side (the latest recording after the resumption).

When the only conflicts with the integration destination are on the lines of the version of the source, the runner resolves them before the integration. The version of the source is `translated_from.source_hash` and `date` in the frontmatter of a translation, and the same values in `docs/<locale>/translated-from.yaml`. When items that change the same source run side by side, the text of the source and of the translation is merged automatically, and only these lines conflict. The runner resolves them in both product repositories and the project repository.

- The runner merges the integration destination into the exec branch, writes the SHA-256 of the merged source to `source_hash` and the later date of the two sides to `date`, and creates the merge commit.
- It recomputes only when, on each of the exec branch and the integration destination, the `source_hash` of the translation matched the source of that side. If the translation is older than the source on either side, it stops without resolving.
- When the text of the source or of the translation, or another file, has a conflict, it also stops without resolving. The reason contains the conflicting files, the cause for each translation that was not recomputed, the worktree in which to merge the integration destination, and how to continue.
- After resolving, it runs all the parent validations again, and proceeds to the integration only when they pass. When they fail, it stops without integrating, and the merge commit stays on the exec branch. In a run that configures parent validations but has no executor evidence, it does not resolve, because there is no way to check the result.
- The resolved translation files are left in the body of the merge commit on the exec branch, of the merge commit of the product, and of the integration commit of the project, and in the `[integrate]` line of standard output and the `integrate.log` of the run. The integration commit of the project shows the files of a product in the form `<repo>:<path>`.
- The merge of the integration destination before a resumption (`exec run --register ... --resume`, `exec resume`) resolves them by the same rules.

When a merge commit could not be created because of a conflict that neither the resolution of recording files nor the recomputation of the version of the source can handle, or because of a failure of a commit hook, the runner runs `git merge --abort` and returns the integration destination to the state before the start. When the integration is one commit, a failure on the way leaves the integration destination unchanged, so no abort is run (when `integrate.log` has a record, its abort result is `not required`). A Schedule task moves to `blocked` and a register item to `waiting`, and the exec branch and worktree used for resumption are kept. The `wait` commit of register is created after the abort, so a partial commit is not attempted with `MERGE_HEAD` remaining at the integration destination. The block reason records the name of the failed step, excluding the ruled lines and colors of the hook, the first error line, and the summary lines `FAIL`, `Test Files`, and `Tests` at the end of Vitest. In the executor/reporter pipeline, the full stdout / stderr when the checkpoint or a commit / merge of the integration stage failed, and the abort result, have confidential values masked and are saved in `integrate.log` of the same run.

After a register item is moved to `waiting`, the `wait` commit and the changes that have gone into the integration destination by that time are merged into the exec branch with a normal merge. For the ticket, events, plan, and result already saved in the `wait` commit of the integration destination, uncommitted changes with the same content that remain in the worktree are released before the merge, and only conflicts in these recording paths are resolved with the `wait` commit side. Other conflicts are not resolved automatically, and the synchronization merge is interrupted. This advances the merge-base at resumption while keeping the work that other items added to the integration destination from being treated as deletions on the exec branch side.

After fixing the cause, run `specdojo exec resume --project <project-id> --task <task-id>` for a Schedule task, and the original `exec run --register ... --worktree --resume` for a register item. To have the executor fix the deliverables, add `--resume-from executor`. The runner merges the integration destination, so do not merge manually in the worktree. For the conditions and behavior of resumption, see “Returning a blocked task” and “Resuming a register execution” in the [[specdojo:exec-operation-guide|exec Operation Guide]].

#### 2.5.3. When merge --abort fails

`git update-index -q --refresh` is run before `git merge --abort`. This is to keep the abort from failing with `not uptodate` even when a routine or the like working in the same working tree changed only the stat of files. In both manual and automatic execution, when `git merge --abort` itself fails, guidance for manual recovery appears in the standard error. Check the state and the cause of the failure in the working tree shown in the guidance, resolve the cause, such as a lock file or a Git process, and then run the following. Do not commit or resume the integration until the abort is completed.

```bash
git status
git merge --abort
```

#### 2.5.4. When it stops because a backup of staged changes is left

During an integration, the backup of the changes you had staged is kept under the common Git directory of the repository being integrated into (`staged.patch` inside `specdojo/merge-staged/`), and it is deleted once the changes are put back. When the runner crashes during an integration, the backup is left, and the next integration into the same working tree stops before it starts and shows where the backup is and how to restore it. It is not restored automatically, because it could be mixed with what was staged after the crash. The backup of a running integration and the backups of other working trees do not stop it.

In the working tree shown in the guidance, restore it in the following order. `<patch>` is the path of `staged.patch` shown in the guidance.

1. Check whether an unfinished merge is left. One is left if a commit ID is printed.

   ```bash
   git rev-parse --verify --quiet MERGE_HEAD
   ```

2. If one is left, finish the merge before restoring the backup. Look at `git status`, resolve the conflicts, unstage anything you staged yourself after the crash, and then run the following. Cancelling the merge is not recommended, because it can also lose changes made after the crash.

   ```bash
   git merge --continue
   ```

3. See what is staged now. If the content of the backup is already staged, skip step 4.

   ```bash
   git diff --cached
   ```

4. Check that the backup applies, and then restore it. If it does not apply, the index is left unchanged, so read the backup and stage the changes again by hand.

   ```bash
   git apply --cached --check <patch>
   git apply --cached <patch>
   ```

5. Confirm the result with `git diff --cached`, delete the folder that contains `staged.patch`, and then resume the integration. If the merge finished in step 2 was that of the task, the resumption does not repeat the merge and goes on to the remaining processing.

### 2.6. remove

`remove` removes a task worktree that is no longer needed.

```bash
specdojo exec worktree remove \
  --project <project-id> \
  --task <task-id> \
  --delete-branch
```

By default, the exec branch is kept. Only when `--delete-branch` is added, a merged branch is deleted in the same way as `git branch -d`.

`remove` without `--force` stops and keeps the worktree in the following cases. The same checks are performed on the worktrees of product repositories.

- Uncommitted changes to be committed, or changes subject to the stop guard of “commit”, remain. If there are only changes to files that can be regenerated, such as `generated/`, they are discarded and the worktree is removed.
- Uncommitted changes outside the commit targets remain in the worktree of a human task. To avoid deleting files that a person edited, it lists them and stops. Automatic removal does the same.
- The exec branch has not been integrated into the current HEAD.

`--force` skips all of these checks, so uncommitted changes are lost, and unintegrated worktrees are also removed. Confirm with `status` that there are no necessary changes before using it. `remove` and `prune` do not use a forced deletion equivalent to `-D` to delete an exec branch.

Removing the worktree and deleting the branch cannot be made one atomic operation in Git. When deleting the branch fails, it outputs as an error that the worktree has been removed and only the exec branch remains, together with the reason for the Git failure. In automatic execution, the integration of deliverables and the completion of the task are not canceled, and a warning and the recovery command described later are output.

#### 2.6.1. Saving before discarding

A worktree and exec branch that remain after a failure are discarded before the next execution re-creates them. When there are uncommitted changes or commits that are not in the integration destination, they are first saved to a branch of the form `exec-backup/<task>/<UTC>-<random>`, and the branch name and how to check it are displayed.

- Uncommitted changes, including untracked files, are in the commit at the tip of the backup branch. Files covered by `.gitignore` are not included.
- The logs and metrics of the run are not included in the backup branch either; they are copied to the same place in the integration destination (see “Saving logs and masking confidential values” in the [[specdojo:exec-outcome-guide|exec Outcome Guide]]).
- In a project that declares `repos`, the work is saved per repository. If even one repository cannot be saved, it stops without discarding any worktree.
- Backup branches are not deleted automatically. Check the content, and delete it with `git branch -D <backup branch>` if it is not needed.
- Only `--force-restart` of `exec run --register` and `--force` of `remove` discard work without saving it.

### 2.7. prune

`prune` audits the exec branches of the target project that are not used by any registered worktree. Run it in the working tree of the integration destination.

```bash
# Check only the orphaned branches and their integration state, without deleting
specdojo exec worktree prune --project <project-id> --dry-run

# Delete only the orphaned branches that have been integrated into the current HEAD
specdojo exec worktree prune --project <project-id>
```

The safety conditions for judgment and deletion are as follows.

| State                                                 | Processing                                                              |
| ----------------------------------------------------- | ----------------------------------------------------------------------- |
| exec branch checked out in a worktree                 | Not regarded as orphaned, and out of scope of display and deletion      |
| No worktree, and integrated into the current HEAD     | Only displayed with `--dry-run`, and deleted in normal execution        |
| No worktree, and not integrated into the current HEAD | Displayed as `kept (not merged)`, and always kept                       |
| `git branch -d` fails                                 | Outputs the reason from Git, and stops with exit code 1                 |
| Run while on an exec branch                           | Refused with exit code 1, so that the merge destination is not mistaken |

For an execution that has just failed or been interrupted, the worktree and branch are kept as a pair, because they are needed to investigate the unintegrated work and to resume. When a human removed only the worktree, or when the process was interrupted between the removal and the deletion of the branch, check for orphans with `prune --dry-run`, and clean up only the integrated ones.

### 2.8. Retrying temporary Git failures

When a Git command run for a checkpoint, commit, merge, or the like of a worktree fails with `fatal: detected dubious ownership`, the common Git execution layer waits at widening intervals of 2 seconds, 5 seconds, and 10 seconds and retries the same command at most 3 times, and records the waiting time, the count, and the reason in a warning log. Failing with `Not a git repository` even though there is a `.git` in the working directory is also treated as a temporary failure of the ownership judgment, and shares the same intervals and limit. This is because these failures can occur temporarily even when the owner matches, and may not be settled by an immediate retry. When there is no `.git` in the working directory, or when all 3 retries failed, it is reported as a failure as before, and other Git errors are not retried under this condition.

`git worktree add` may return a temporary failure after it has created the worktree and branch, so the created result is checked before the same command is run again. If the intended path, branch, and starting commit are all present, it continues, regarding them as created. For a partial state in which only the branch was created at the same starting commit, it cleans up that branch and the unregistered path, and then retries. When the branch points to a different commit or is used in another worktree, it does not delete it, reports the conflict, and stops.

## 3. Recording complete / block

The split commands do not update state events, so after checking the deliverables, a human explicitly runs `complete` or `block`.

In a project with `sync.enabled: true`, `complete` and `block` commit and push the events to the dedicated branch, so no commit by a human is needed.

In a project that does not use synchronization, the person who wrote an event commits it together with the deliverables. The recording commit of the runner (at the end of `exec run` / `exec resume` / `exec cycle`) picks up only events whose `by` is an agent in `.specdojo/agent-members.yaml`.

```bash
specdojo exec complete \
  --project <project-id> \
  --task <task-id> \
  --by <actor> \
  --msg "worktree result verified"  # --msg may be omitted ("complete task" when omitted)
```

When the done criteria cannot be met, record the situation in the result, and use `block`.

```bash
specdojo exec block \
  --project <project-id> \
  --task <task-id> \
  --by <actor> \
  --msg "waiting for clarification"
```

## 4. Merging the base branch

`worktree merge` is a one-way command that integrates the exec branch into the current branch. The reverse operation, merging the latest of the base branch (the integration destination branch) into the task worktree side, is performed with the standard features of Git. Worktrees share the refs of the repository, so `fetch` is not needed to merge a local branch.

In the directory of the task worktree, confirm that there are no uncommitted changes, check the commits to be merged, and then merge.

```bash
git status --short
git log --oneline HEAD..<base-branch>
git merge <base-branch>
```

After the merge, the generated files are still in the state before the merge, so regenerate them with `specdojo build` before continuing the work.

When developing the repository of SpecDojo itself, you can also use the script for synchronization, `npm run worktree:sync`. It is not included in the distribution, so it cannot be used in the environment of a user. The base branch is determined automatically from the branch that the main working tree has checked out, and can be specified with `--base <branch>` or the environment variable `SPECDOJO_WORKTREE_BASE_BRANCH`. Check the other options with `npm run worktree:sync -- --help`. To regenerate SpecDojo itself, use `npm run build && npm run docs:generate`.
