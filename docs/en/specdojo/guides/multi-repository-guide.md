---
specdojo:
  id: specdojo:multi-repository-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: 0701cda90678829aaccde10cf12da9a2730dede6bd1c00111c0802da4cdd5a40
    date: "2026-12-27"
---

# Multi-Repository Operation Guide

This guide explains how, in a project that declares `repos`, to change and integrate the project repository and product repositories as one task, and to track the changes.
Repository name examples (such as `app1/` and `app1-specdojo/`) and the definition of “project repository” follow “Separate-repository setup” in the [[specdojo:docs-structure-guide|Documentation Structure Guide]].

**Audience**

- Developers and operators who run, integrate, and resume exec tasks in a separate-repository setup

**What you will learn from this document**

- What exec handles, and does not handle, in a project that declares `repos`
- Tracking product changes and register items through `Refs:` and the result
- Where the worktree of each repository is placed, the order of integration, and the state and resumption when integration fails

**What to read next**

- See the [[specdojo:specdojo-config-reference|specdojo.config.json Reference]] for how to write `repos` and how the settings are checked.
- See the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]] for the commands and steps of isolated execution.

## 1. Boundaries of the current implementation

In a project that declares `repos`, exec handles the project repository and the declared product repositories as one task. What the current implementation handles, and does not handle, is as follows.

| Point                        | Handling in the current implementation                                                                                                 |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Worktree isolation           | Creates a worktree of every repository for each task. The agent uses the project worktree as `cwd` and writes to the product worktrees |
| Integration                  | The runner commits per repository, and integrates the products in the declared order and then the project last                         |
| Commit scope                 | Computes the changed files and commit targets per repository, and records the product side in evidence as `<repo>:<path>`              |
| Where parent validations run | Assigns a repository to each validation with `{ id, repo }` in `pipeline.parent_validations`                                           |
| Checks of protected settings | Applies the checks of protected settings and Git state to the worktrees of all repositories                                            |

The advance check of the integration uses `git merge-tree --write-tree`, so Git 2.38 or later is required. With an older Git, `exec run` and `exec resume` show the required version and the current version and stop before starting an agent. `specdojo doctor` also checks this.

Points with several conditions are as follows.

- Resolving edit targets
  - `<repo>:<path>` in `targets` and `paths` (for example, `app1:src/auth/token.ts`) is resolved as a path in the product repository. Values without a prefix are resolved as before.
  - If a catalog deliverable is `<repo>:<path>`, the `targets` of the schedule task take the same form.
- Installing dependencies
  - When a product worktree is created, the same `npm ci` as on the project side is run for each tracked `package-lock.json`.
  - If there is no lock file, nothing is installed and this is logged. Nothing is installed for a repository with `setup.install: false` or for a reused worktree.
- Resolving kata
  - If a declared repository is SpecDojo itself (it has the kata directories), kata and plan resources are resolved in the order “adopting repository → working copy of SpecDojo itself → bundled in npm”.
  - In this case, references and `targets` in the plan are `<repo>:<path>`, and grade uses the working copy of SpecDojo itself for its reference materials and targets.
- Agent writes
  - Write permission is added only for the task's product worktrees. See “Keys of `repos`” in the [[specdojo:specdojo-config-reference|specdojo.config.json Reference]] for how it is passed to each provider.
  - claude in the review stage is read-only.
- Jobs and routines
  - The repository to inspect is chosen from the declared repositories with the top-level `repo` of the Job.
  - The revision input is resolved with that repository's Git, and the checkpoint also belongs to that repository.
  - The tests of SpecDojo itself are run in full for the declared repository with `orchestrator integration-tests --repo <name>`.
  - Periodic grade passes the deliverables and kata of the declared repository as `../<repo>/...`, as listed by `grade list`.

The following are not handled.

- Integration of the product side with `exec worktree commit` / `merge`. The split commands integrate only the project side, and a task that has changes left in a product worktree stops before the commit. Integrate including the product side with `exec run --worktree`.
- Editing the kata bundled in npm (`node_modules/specdojo`). A maintenance plan cannot target the bundled kata; copy them to the adopting repository with `kata eject`, or declare SpecDojo itself in `repos` and target the working copy.
- Narrowing the edit range inside a product worktree. The agent can write anywhere in the product worktree. The runner commits changes and deletions of tracked files even outside `targets`. The new files it commits are those in the allowed places (`docs/`, `src/`, `tests/`, `tools/`, `scripts/`, `packages/`, under a tracked top-level directory, and the paths in `targets`) and those placed at the top level. If any other new file remains (except in `tmp/`), the run stops at the advance check of the integration. It also stops when it detects a change to protected settings.
- Changes to repositories that are not declared. Do not update `app1/` directly from outside the agent sandbox, and do not create worktrees outside exec's management with manual Git operations.

In a project that does not declare `repos` (including a single-repository setup), worktree placement, commits, and integration are unchanged.

When moving from a single-repository setup to a separate-repository setup, the Job checkpoint remains pointing at a revision of the old repository, and creating the next Run stops. After writing `repo` in the Job, record the checkpoint on the new side with `specdojo job checkpoint seed <job-id> --carry-from <old repository>`, and then resume. See `job` in the [[specdojo:command-reference-exec|CLI Command Reference (exec)]] for the arguments and how unprocessed changes are carried over.

## 2. Traceability through the result

For items that involve changes to the product implementation, use `<project-id>:<item-id>`, the register item ID qualified with the project ID (for example, `prj-0001:PJR-XXXX`), as a trace key that does not depend on history rewriting,
and record it both in the commit message on the product side and in the result body on the project side. A register ID is unique only within its project, so without the qualifier, the project it belongs to cannot be identified in a multi-project setup or from the history of a product repository. Keep the structure of the
scaffold in the result frontmatter, and do not add keys of your own.

On the product side, write a `Refs:` trailer at the end of the body of the commit message for the target item.

```text
feat(auth): add token revocation

Allow users to revoke their sessions when they lose an authenticated device.

Refs: prj-0001:PJR-XXXX
```

When `repos` is declared in the project in `specdojo.config.json` and an item is integrated with `exec run --register`, the runner does the following automatically.

- Adds `Refs: <project-id>:<item-id>` both to the commit on the product-side exec branch and to the merge commit into the integration destination branch. The product-side merge commit does not duplicate the project-side records, such as transitions and agent names.
- Adds `Refs:` in the same qualified form to the project-side merge commit.
- After integrating the products in the declared order and before integrating the project, records the integration destination branch and commit snapshot of each repository as a “Traceability” section at the end of the result body. When integration is resumed, the same section is rewritten.

In a project that does not declare `repos`, product-side integration and recording of the trace table are not done. Only `Refs:` in the project-side merge commit takes the qualified form.

In the result on the project side, record the same trace key and the product-side references in the body. A commit hash is a snapshot at a specific
point in time and is not used as the main reference. If Pull Requests are not used, set `PR` to
`not applicable` and add the reason. In the rows that the runner integrated locally, the `PR` column becomes `not applicable`.

```markdown
| trace key           | repository | integration branch | exec branch     | state     | PR             | commit snapshot                            | recorded at              |
| ------------------- | ---------- | ------------------ | --------------- | --------- | -------------- | ------------------------------------------ | ------------------------ |
| `prj-0001:PJR-XXXX` | `app1`     | `main`             | `feature/login` | merged    | #123           | `0123456789abcdef0123456789abcdef01234567` | 2026-10-01T00:00:00.000Z |
| `prj-0001:PJR-XXXX` | `app2`     | `release`          | `feature/login` | unchanged | not applicable | not applicable (no changes)                | 2026-10-01T00:00:00.000Z |
```

Operate with the following rules.

- The value of `Refs:` is `<project-id>:<item-id>`, and the item ID must exactly match the register ID. Do not use display names or temporary branch names as
  trace keys. If one commit relates to several items, write one `Refs:` line per item.
- Give project IDs referenced from product repositories meaningful names (for example, `app1`) so that they do not overlap between different project repositories.
- Follow “Checking after a rebase / squash merge” for how to keep `Refs:` with a squash merge.
- When using PRs, a number alone does not identify the repository, so record the repository name together with the PR number or
  URL in the result.
- The product-side commit snapshot is the full 40-character hash right after the intended integration destination branch includes the implementation change.
  If a merge commit was created, record that merge commit; for a fast-forward or squash merge,
  record the tip after integration. For a repository that had no changes to integrate, use `not applicable (no changes)`.
- When to record and check depends on who integrates. In either case, if integration into the product side is not complete, do not record a PR or hash
  by guesswork.
  - When the runner integrates (`merge` or `ff`): The runner integrates the products and the project in succession, and also records `Refs:` and the
    commit snapshot. After the run and before closing the item, the user checks “Traceability” in the result and `Refs:`.
  - When integrating by hand: Do it after the product-side integration succeeds, and before integrating the result and deliverables on the project side.
- A product with `integration_strategy: branch-only` is an exception: the project side is integrated first while the product is still recorded as not integrated.
  After the PR is integrated, check the final hash and the PR number or URL, and add them to the result.
- For a documentation-only item with no product-side change, record `product change: not applicable` and the reason.
- Do not rewrite `Refs: PJR-XXXX` (unqualified) in past commits. When searching, include both the qualified and unqualified forms.

### 2.1. Checking after a rebase / squash merge

A rebase or squash changes commit hashes, so check, as a done criterion, that the trace key remains in the commit message
after integration.

1. After a rebase, check the message of each rewritten target commit. If commits were combined, check that
   `Refs: prj-0001:PJR-XXXX` is at the end of the body of the remaining commit.
2. With a squash merge, explicitly keep `Refs: prj-0001:PJR-XXXX` on the screen or in the command that finalizes the final commit message. On GitHub,
   use a setting that keeps the `Refs:` line, such as choosing “Pull request title and commit details”.
   However, do not rely on automatic concatenation; check that the line is there before finalizing.
3. Run the following in the product repository after integration, and check that a commit reachable from the integration destination branch is
   shown.

   ```bash
   git log <target-branch> --grep='^Refs: prj-0001:PJR-XXXX$' --format='%H %s'
   ```

4. Record the final hash shown and the PR number or URL in the result. If the target commit is not shown, handle it as follows
   according to how it was integrated.
   - When integrating by hand: Do not integrate the project side, and correct the trace key on the product side.
   - When the runner integrated with `merge` or `ff`: The project side has also been integrated, so check the cause without closing the item.
     Do not rewrite shared history, and add any missing lines in later commits.
   - With `branch-only`: The project side has already been integrated, so do this check after the PR is integrated, and add any missing lines in
     later commits.

When searching history that includes the period before the qualified form was introduced, include the unqualified `Refs: PJR-XXXX` as well. An unqualified ID can also match the same ID in another project, so use the result or the time period to check which project's item each commit shown belongs to.

```bash
git log <target-branch> -E --grep='^Refs: (prj-0001:)?PJR-XXXX$' --format='%H %s'
```

With this check, the reachable product history can be searched from the item ID even if a rebase or squash changes the hashes.
The PR is a supplementary reference that links the squashed commit to the review history, and the hash is a supplementary value that fixes the point of the check
in time.

How `Refs:` and the recorded SHA remain for each merge method is as follows.

| Merge method | `Refs:` (product → project)                                                                                              | Recorded SHA (project → product)                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| merge commit | Remains                                                                                                                  | Remains as an ancestor of the integration destination                                                   |
| rebase merge | `Refs:` in the commits on the exec branch remains. The runner's merge commit is dropped by linearization                 | If the SHA changes, it is no longer an ancestor                                                         |
| squash merge | Depends on the GitHub setting. Lost with “Pull request title” only; remains with “Pull request title and commit details” | No longer an ancestor of the integration destination. On GitHub, it can be traced from the PR reference |

### 2.2. Scope of back-references

The separate-repository setup separates SpecDojo's state transitions and execution records from the product history, but as the minimum back-reference that ties the reason for a product change
back to the register, the `Refs:` trailer in the commit message is required. Adding IDs to the product's
source or configuration files, duplicating SpecDojo's transition commits, and atomic integration of the two repositories are not required.
The footprint in the history is limited to one line of the commit message, and traceability after history rewriting is given priority.

### 2.3. Migrating existing hash records

If an existing result records only the product-side commit hash, migrate it the next time the item is resumed or audited.

- If the hash is reachable from the integration destination branch, add the corresponding item ID, repository name, and PR number or URL to the
  result body. Do not rewrite the messages of shared commits; apply the
  `Refs:` trailer to related commits from then on.
- If the hash is unreachable but the final commit can be identified from the PR, keep the old hash as history, and add the final hash and the
  PR reference.
- If the mapping cannot be determined from either the hash or the PR, do not replace it by guesswork; record it as an “unresolved old hash”,
  and leave a history investigation using the item ID, the change content, and the time period as a remaining issue.

Do not rebase, amend, or force-push shared product history for the migration.

## 3. Worktrees and integration order for multiple repositories

In a project that declares `repos`, a worktree for each repository is created under the same task ID. The project repository's worktree is placed in the directory with the reserved name `project`, and each product repository's worktree in the directory with its declared `name`.

```text
app1-specdojo-worktrees/
└── <task-id>/
    ├── project/   # worktree of app1-specdojo (the agent's cwd)
    ├── app1/      # worktree of app1
    └── app2/      # worktree of app2 (if declared)
```

Each exec branch is created on the project side from the current integration destination, and on the product side from the tip of `integration_branch` (if omitted, the current branch of that repository). The name is `exec/<project-id>-<task-id>` on the project side, and `feature/<topic>` by default on the product side (it can be changed with `repos[].branch_template`). The integration destination of each product is recorded at the start of the run. Even if the branch of the main checkout or the settings change midway or before resumption, the changes are integrated into the recorded integration destination. The agent uses the project worktree as its working directory, and receives the absolute path of each product worktree in the environment variable `SPECDOJO_REPO_<NAME>`. The runner adds the write permission for each provider to the startup arguments.

Integration is done in the following order.

1. In all repositories, the commit targets are committed, and it is checked in advance whether integration is possible for `merge` and `ff` repositories and, for `branch-only`, that the exec worktree has no uncommitted changes. If the check fails for even one repository, no repository is integrated.
2. The products are processed in the declared order. If `repos[].integration_strategy` is `merge` (the default), the exec branch is integrated into the integration destination branch with a merge commit; if it is `ff`, it is integrated by fast-forward only; if it is `branch-only`, it is not merged and the exec branch is kept.
3. For a register item, `Refs:` is added to the commits and the record is written to the result as described in “Traceability through the result”. `branch-only` is stated explicitly as not integrated, and the integration destination snapshot and PR are set to `not applicable`.
4. The project's exec branch is integrated into the integration destination branch of `app1-specdojo/`.
5. After processing succeeds, the worktrees of all repositories are removed. The `merge` and `ff` exec branches and the project's exec branch are deleted, and the `branch-only` exec branch is kept whether or not it has changes.

Processing the products first separates that processing from whether the project-side integration succeeds. The project-side records (the transition to `review` and the result) enter the integration destination after every product is merged, unchanged, or kept as `branch-only`. `review` is the stage for checking the task output in SpecDojo, and does not mean that the product-side PR has been merged.

For a product that requires PR review, choose `"integration_strategy": "branch-only"`. See “Keys of `repos`” in the [[specdojo:specdojo-config-reference|specdojo.config.json Reference]] for pushing the kept branch, creating a PR, cleaning up, and handling a new run of the same item.

## 4. Failure and resumption of multi-repository integration

If integration fails partway, the repositories before the point of failure remain integrated, and those after it are not integrated. Git has no atomic update across multiple repositories, so the runner does not roll back what has been integrated; it records the state of each repository and resumes from the point of failure.

| Point of failure               | Integration state                                          | State of the item or task, and handling on resumption                                                                            |
| ------------------------------ | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Advance check                  | No repository is integrated                                | Set the register item to `waiting` or the schedule task to `blocked`, and resume the integration stage after resolving the cause |
| Integration of the nth product | Only the 1st to (n-1)th products are integrated            | The same state as above. Resume from the nth, skipping the integrated products                                                   |
| Integration of the project     | All products are integrated; the project is not integrated | The same state as above. Resume only the project integration without reintegrating products                                      |

- The state of each repository (`pending` / `merged` / `unchanged` / `branch-only` / `failed`) is recorded in `stages.integrate.repos` of the run's `pipeline-state.json`. Details of the failure remain in `integrate.log` of the same run.
- `block_reason` records the failed repository, the integrated repositories, and the repositories not integrated.
- Even after a failure, the worktrees and exec branches of all repositories are kept. After resolving the cause, resume from the integration stage with `exec run --register <item-id> --worktree --resume` for a register item, and with `exec resume --task <task-id>` for a schedule task. The agent is not rerun.
- Before resuming, the runner brings in the latest integration destination only for the repositories not yet integrated. It does not bring it in for products that are integrated (`merged` / `unchanged`) in `stages.integrate.repos` or whose method is `branch-only` or `ff`, and does not create merge commits on their exec branches. When redoing from the executor with `--resume-from executor`, it also brings it in for `unchanged` products.
- For an `ff` product, if it stopped because the integration destination moved ahead and a fast-forward was not possible, the user cleans up the history of the exec branch and then resumes. See “Keys of `repos`” in the [[specdojo:specdojo-config-reference|specdojo.config.json Reference]] for details.
- On resumption, products already brought into the integration destination are not merged again, and the merge commit created in the first integration is recorded in the trace table of the result.

Keeping a `branch-only` branch counts as completing the processing of that repository. Apart from that, a state in which only some repositories are integrated is not complete, so the item is not moved to `review`. If integration is abandoned, a person decides, as a normal post-integration decision, whether to keep or revert the changes of the integrated products. History is not rolled back automatically.
