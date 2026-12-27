---
specdojo:
  id: specdojo:project-move-guide
  type: guide
  status: draft
  based_on:
    - specdojo:specdojo-overview-guide
    - specdojo:specdojo-config-reference
    - specdojo:branch-workflow-guide
    - specdojo:id-and-file-naming-standard
  translated_from:
    locale: ja
    source_hash: 1557ac050fb0bda0fee61e1df1b7d8e314b2395df88568fc0659313e62c94af1
    date: "2026-12-27"
---

# Project Move Guide

This guide explains the steps to safely split out a SpecDojo project (`prj-xxxx`) that was managed in a single repository and move it to an independent management repository (separate-repository setup).

**Audience**

- Developers, repository administrators, and operators who want to split out a project operated in a single repository into an independent management repository (separate-repository setup)

**What you will learn from this document**

- Splitting out history with `git subtree split`, pinning the version of the npm package for Kata, moving the settings and removing them from the original repository, mutual filing with `external_projects`, the steps for excluding the project from the documentation site, and the points to check before irreversible operations and how to undo them

**What to read next**

- See the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for details of the settings.
- See the [[specdojo:branch-workflow-guide|Branch Workflow Guide]] for the standards for the branch structure and Git operations.
- See the [[specdojo:specdojo-overview-guide|Overview Guide]] for the structural principles of projects and products.

## 1. Overview and basic policy of the move

### 1.1. Background and purpose

In SpecDojo, you can choose between a single-repository setup, which manages product code and several projects (`prj-xxxx`) in the same repository, and a separate-repository setup, which puts the project management documents (register, plans, execution records) in an independent dedicated repository.

Even if you start with the easy single-repository setup at first, as the project grows, needs arise such as “we want to separate the product change history from the commits that record management work” and “we want to make the management repository independent to separate permissions and the CI execution environment”.

This guide shows the standard steps for moving safely in stages, using as an example the scenario of moving `prj-0002` (for example, LP management) in a single repository to a separate repository (for example, `../specdojo-lp-specdojo`). The paths and repository names in the explanation are examples, and no actual repository is changed.

### 1.2. Overall flow of the move

The move proceeds in the following 5 steps.

```mermaid
flowchart TD
  A["Preparation<br/>Check clean state and back up"] --> B["1. Split out the history<br/>Extract base_path with git subtree split"]
  B --> C["2. Pin the Kata version<br/>Reference the npm package in the new repository"]
  C --> D["3. Copy and inspect the settings<br/>Place and inspect specdojo.config.json and others"]
  D --> E["Check before the irreversible operation<br/>Remove the target from the original repository"]
  E --> F["4. Declare external filing<br/>Set mutual references with external_projects"]
  F --> G["5. Exclude from the documentation site<br/>Inspect the original repository's sidebar and links"]
```

### 1.3. Continuity of IDs and commit Refs

SpecDojo document IDs, register item IDs (`PJR-xxxx`), and `Refs: <project-id>:<ID>` at the end of commit messages can continue to be used as is after moving to a separate repository, as long as the project ID (`prj-0002`) is not changed.

Keep the project ID when moving. However, the SHAs of the commits that `git subtree split` creates differ from the original commits. Keep the original repository as the destination of links that point directly to SHAs, and record the tip SHA of the original repository and the tip SHA that was split out in the move record.

### 1.4. Safety principles and preventing irreversible operations

- **No rewriting of shared history**: Do not perform operations that alter the history of shared branches (such as `main` and `develop`) of the original repository (history rewriting with `git filter-branch` or a force push). Use `git subtree split` to extract only the history of the target directory as a new branch.
- **Reliable inspection before removal**: Removing `base_path` or settings from the original repository takes effort to undo. Always finish checking that things work on the new repository side before carrying out the removal.

## 2. Step 1: Splitting out the history (`git subtree split`)

Extract only the commit history of the target project's `base_path` (for example, `docs/ja/projects/prj-0002`), and bring it in as the initial history of the new repository.

### 2.1. Premises

- The working tree of the original repository is clean (`git status --short` is empty).
- All commits to be moved have been merged into the branch to be moved (for example, `main`).
- You have checked the running and waiting register items, doing schedule tasks, and exec worktrees and branches of the target project, stopped execution and periodic starts, and brought in the unintegrated changes. Check for leftovers with `git worktree list` and `git branch --list 'exec/prj-0002-*'`. The work branches of a product repository are `feature/<topic>` by default, so check them with `exec-worktrees` of `--check`, described below.
- The shell examples below are run in Bash, with a layout in which `../specdojo` points to the original repository. The directory of the new repository and the `split-prj-0002` branch do not exist yet.
- `npx specdojo project move prj-0002 --check` has been run in the original repository and no `needs-cleanup` remains (if there is a `needs-cleanup`, the exit code is 1). Check the `check-manually` items by hand. See `project move` in the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]] for what is inspected.
- If `sync.enabled` is on for the target project, the dedicated branches (`project/prj-0002/sync/register`, `project/prj-0002/sync/exec-events`, and `project/prj-0002/sync/routine-reports` for the routine's daily reports) have been brought in. `--check` does not inspect these branches, so do this by hand. See “Bringing in the dedicated branches” for details.

#### 2.1.1. Bringing in the dedicated branches

`git subtree split` splits out only the history of the branch that is checked out when you run the command (for example, `main`). Records that exist only in the dedicated branches (tickets and events) are not split out, so bring them in first. In a project that uses routines, first publish the unpublished reports with `routine publish`. Run the following on the target branch, and check that register, exec-events, and the routine reports were brought in, in that order (if there is no report branch, it is skipped; if `deferred` is shown, rerun after publishing).

```bash
git status --short
npx specdojo register branch-merge --project prj-0002
git log --oneline -3
```

Get the merge commit that brings them in into the target branch through a normal PR, and then split out the history. See “Synchronization to dedicated branches (v0.10.0)” in the [[specdojo:register-operation-guide|Register Operation Guide]] for details of the dedicated branches and `sync`.

### 2.2. Commands to run

#### 2.2.1. Split out the history in the original repository

After the bring-in of the dedicated branches is reflected in the target branch, create a backup tag just in case, and extract the history of the target `base_path` to a new temporary branch (`split-prj-0002`).

```bash
git tag backup-prj-0002-before-move
git rev-parse HEAD
git subtree split --prefix=docs/ja/projects/prj-0002 -b split-prj-0002
git rev-parse split-prj-0002
```

#### 2.2.2. Create the new management repository

```bash
mkdir ../specdojo-lp-specdojo
cd ../specdojo-lp-specdojo
git init -b main
```

#### 2.2.3. Bring in the split-out history

```bash
git fetch ../specdojo split-prj-0002
git merge --ff-only FETCH_HEAD
```

#### 2.2.4. Relocate into the same directory structure as the original

Right after extraction, the files of the old `base_path` are expanded at the root. Check that `move-prj-0002` does not exist at the root, and move them through a temporary directory. Tracked file names are read NUL-separated, and names that contain a space and names that start with a dot are kept.

```bash
mapfile -d '' -t project_files < <(git ls-tree -z --name-only HEAD)
mkdir move-prj-0002
git mv -- "${project_files[@]}" move-prj-0002/
mkdir -p docs/ja/projects
git mv move-prj-0002 docs/ja/projects/prj-0002
git diff --cached --stat
git commit -m "chore(prj-0002): relocate project root under docs/ja/projects/prj-0002"
```

### 2.3. How to check

- Run `git log --oneline` on the new repository side, and check that only the commit history related to `prj-0002` has been carried over correctly.
- Run `git rev-parse backup-prj-0002-before-move:docs/ja/projects/prj-0002` in the original repository and `git rev-parse HEAD:docs/ja/projects/prj-0002` in the new repository, and check that the tree SHAs match.
- Check `git status` and `git log` on the original repository side, and check that the existing branch history has not been changed at all.

### 2.4. How to undo

- The shared history of the original repository does not change. If no further work has been added to the new repository, you can move aside the directory created for the move and start over.
- Keep the temporary branch until the inspection is finished. When deleting it, check the target name and that it is not used by other work.

## 3. Step 2: Pinning the Kata version (npm package reference)

In the new repository, do not duplicate the Kata documents in the repository; reference them from the npm package `specdojo` and pin the version.

### 3.1. Premises

- Node.js (at or above the version indicated by `engines` of `specdojo`) and npm are available. Check the version with `npx specdojo doctor` after the steps.
- The bring-in of step 1 has been completed in the new repository.

### 3.2. Commands to run

#### 3.2.1. Initialize npm at the root of the new repository

Run this at the position where step 1 ended (the root of the new repository).

```bash
npm init -y
```

#### 3.2.2. Pin the SpecDojo version

Specify the version used in the original repository. Replace `<version>` with the version of the original repository (for example, the output of `npx specdojo --version`).

```bash
npm install --save-dev --save-exact specdojo@<version>
```

Check that the value in `package.json` does not contain `^` or `~`, and manage it together with `package-lock.json`. From then on, use `npm ci` to reproduce it. The `specdojo:` Kata are resolved from the npm package, so do not copy the bundled Kata of the original repository. Check that `SOURCE` in `npx specdojo kata list --kind rulebook` points to `node_modules`, and that the body can be retrieved with `npx specdojo kata show specdojo:pjr-rulebook`. If you have your own Kata, move them separately and keep their existing authority and IDs.

#### 3.2.3. Add the CLI script

Keep the existing keys of `package.json`, and add the following script.

```json
{
  "scripts": {
    "specdojo": "specdojo"
  }
}
```

### 3.3. How to check

- Run `npx specdojo --version`, and check that the specified pinned version (`<version>`) is printed.
- Run `npx specdojo doctor`, and check that the premises for the Node.js version, Git, and the agent CLIs are satisfied.
- Check that `npx specdojo help` shows the list of CLI commands correctly.

### 3.4. How to undo

- Undo only the changes related to the installation. If there was an existing `package.json`, do not delete the whole file; return it to the dependency definitions before the move and restore with `npm ci`.

## 4. Step 3: Copying the settings and removing them from the original

Place the project-specific configuration files (`specdojo.config.json`, the rosters, `exec-defaults.yaml`, and so on) in the new repository, inspect them by hand, and then remove the target project from the original repository.

### 4.1. Premises

- Step 1 and step 2 have been completed normally.
- `node_modules` has been installed in the new repository.

### 4.2. Check before the irreversible operation

Before removing `docs/ja/projects/prj-0002` or the settings from the original repository, always inspect that the new repository side recognizes the settings and can read the register.

> [!IMPORTANT]
> Before the removal, rerun `npx specdojo project move prj-0002 --check` in the original repository and check that there is no `needs-cleanup`, and also check that “Bringing in the dedicated branches” in step 1 is finished.

### 4.3. Commands to run

#### 4.3.1. Place the settings

Create `.specdojo/` at the root of the new repository.

```bash
mkdir -p .specdojo
```

Copy `projects.prj-0002` from `.specdojo/specdojo.config.json` of the original repository to the new `.specdojo/specdojo.config.json`, and set `current_project` to `prj-0002`. The following is an example configuration. In practice, keep everything, including the optional keys of the original repository.

```json
{
  "version": 1,
  "current_project": "prj-0002",
  "projects": {
    "prj-0002": {
      "base_path": "docs/ja/projects/prj-0002",
      "catalog_path": "010-deliverables-catalog",
      "schedule_path": "schedule",
      "execution_path": "execution",
      "members_path": "030-project-management/pm-members.yaml",
      "roles_path": "030-project-management/pm-roles.yaml",
      "viewpoints_path": "030-project-management/pm-review-viewpoints.yaml",
      "project_register_path": "controls/project-register",
      "routines_path": "routines",
      "jobs_path": "jobs",
      "project_context": ["prj-overview"],
      "run": {
        "register_date_timezone": "Asia/Tokyo",
        "exec_defaults": ".specdojo/exec-defaults.yaml"
      }
    }
  }
}
```

From the original repository, copy `agent_members_path` (default `.specdojo/agent-members.yaml`), the `run.exec_defaults` file, and the Markdown check settings. The human member roster under the project is included in step 1. Check the resolution of agent aliases and owners, and adjust the repository-root-relative paths of `repos[].path` and `run.*`, the integration destination branch, the provider commands, and the npm scripts for parent validations to the new layout. Make sure that the original repository's settings, used as is, do not point to checks or paths that do not exist.

Also prepare the provider settings (agent definitions and permission settings) referenced by `command_template` in `run.exec_defaults`. If you modified the definitions in the original repository, copy those files; if not, create them by running the following command for each provider (the example is claude). See “Distribution and scaffolding of provider settings” in the [[specdojo:exec-config-guide|exec Configuration Guide]] for where they are placed.

```bash
npx specdojo config scaffold --provider claude
```

To keep `node_modules/` and generated files out of commits, check and complete the exclusion rules using the placed settings.

```bash
npx specdojo config init --dry-run
npx specdojo config init
git status --short
git add .specdojo package.json package-lock.json .gitignore
git commit -m "chore(prj-0002): configure specdojo settings and defaults"
```

Check the contents of the provider definitions (files placed outside `.specdojo/`, such as `.claude/agents/` for claude), the check settings, and your own Kata, then add and commit them individually.

Next, register the remote of the new repository, create the integration destination branch, and push it. The following example uses the default integration destination branch `project/prj-0002/develop`. See “Preparing project develop” in the [[specdojo:branch-workflow-guide|Branch Workflow Guide]] for details.

```bash
git remote add origin <new repository URL>
git push -u origin main
git switch -c project/prj-0002/develop
git push -u origin project/prj-0002/develop
```

In a project where `sync.enabled` was copied, the remote of the new repository does not have the dedicated branches yet. After pushing the integration destination branch, run the following.

```bash
npx specdojo register branch-push --project prj-0002 --dry-run
npx specdojo register branch-push --project prj-0002
```

Check the branches to be created and the range of commits to be pushed with `--dry-run` before running it. The branches are created from the remote tip of the integration destination branch, so they carry the records brought in in step 1. Do not write to the old dedicated branches left on the original repository's remote until the inspection is finished, to avoid operating the old and new at the same time.

#### 4.3.2. Remove from the original after inspection

Carry this out only after all the inspections on the new repository side in “How to check” of this section pass.

In the original repository (`specdojo`):

- Remove the definition of `prj-0002` from `projects` in `.specdojo/specdojo.config.json` (if `current_project` points to `prj-0002`, change it to a remaining project ID).
- Remove the entries and files in the rosters and exec-defaults that are dedicated to the moved project and not referenced elsewhere. Keep the definitions shared with other projects. Also switch the periodic start settings to the new repository.
- Remove `docs/ja/projects/prj-0002` from the original repository's Git and commit.

```bash
cd ../specdojo
git rm -r docs/ja/projects/prj-0002
git add .specdojo
git diff --cached --stat
git commit -m "chore(prj-0002): remove project files moved to separate repository"
```

### 4.4. How to check

- Run `npx specdojo doctor` and `npx specdojo project list` in the new repository, and check that the layout of `prj-0002` is recognized correctly.
- In a project with `sync` enabled, check that `npx specdojo register branch-push --project prj-0002 --dry-run` does not fail and shows the state of the dedicated branches.
- Check that existing events can be read with `npx specdojo register history --project prj-0002 --limit 10`. Compare the counts and IDs of the register's tickets and events, and the execution records, with the copy in the original repository.
- Run `npx specdojo build --only register --project prj-0002` and `npx specdojo build --only dashboard --project prj-0002`, and check that the list and the dashboard are generated. These are verifications that write generated files.
- In the new repository, specify one `open` item and run `npx specdojo exec run --project prj-0002 --register <PJR-ID> --dry-run` (for a schedule task, `--task <task-id>` instead of `--register <PJR-ID>`), and check that the executor, reporter, and startup commands can be resolved. The agent is not started, so also check that the definitions and configuration files referenced by the displayed commands (for claude, the `--agent` definition and the `--settings` file) exist in the new repository.
- After removing it from the original, check `npx specdojo project list` and `git status` in the original repository, and check that the remaining projects are recognized and that what was removed is as intended.

### 4.5. How to undo

- Stop startups on both sides, identify the commit that includes the removal and setting changes in the original repository, and revert it with `git revert <SHA of the removal commit>`. If there have been new filings or runs, first preserve and compare the differences, and avoid operating both at the same time.

## 5. Step 4: Declaring `external_projects` for mutual filing

So that items can still be filed mutually after the repositories are separated, from the original repository to the new one and from the new repository to the original, declare `external_projects` in `specdojo.config.json` on both sides.

### 5.1. Premises

- The relative paths of both repositories are decided (for example, `../specdojo-lp-specdojo` and `../specdojo` at the same level).
- SpecDojo 0.4.2 or later is installed in the other repository. To file with `sync` enabled in the other project, v0.10.0 or later is required (“Synchronization to dedicated branches (v0.10.0)” in the [[specdojo:register-operation-guide|Register Operation Guide]]).

### 5.2. Commands to run

#### 5.2.1. Declare the new management destination from the original

Add the following key at the top level of `.specdojo/specdojo.config.json` in the original repository. The JSON below shows only the part added while keeping the existing `projects`.

`source_url` is the base for replacing wikilinks to the other repository's documents with URLs of the other repository on the documentation site. Write the file-view URL of the other repository's default branch (“Wikilinks across repositories” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]).

```json
{
  "external_projects": {
    "specdojo-lp": {
      "path": "../specdojo-lp-specdojo",
      "project_id": "prj-0002",
      "source_url": "https://github.com/specdojo/specdojo-lp-specdojo/blob/main"
    }
  }
}
```

#### 5.2.2. Declare the original from the new management destination

Add this at the top level of `.specdojo/specdojo.config.json` in the new repository.

```json
{
  "external_projects": {
    "specdojo-core": {
      "path": "../specdojo",
      "project_id": "prj-0001",
      "source_url": "https://github.com/specdojo/specdojo-specdojo/blob/project/prj-0001/develop"
    }
  }
}
```

#### 5.2.3. Rewrite the declarations in other repositories

If other repositories reference the moved project with `external_projects`, rewrite `path` and `source_url` of that alias to the new repository. Do not change the alias or `project_id`.

### 5.3. How to check

Check and commit the setting changes in each repository, and check that the working trees on both sides are clean and the project's integration destination branch exists. On the original repository side, run a filing check that does not write. `--commit` is required for external filing, but combined with `--dry-run`, nothing is written or committed.

```bash
npx specdojo register add --project specdojo-lp --type note --title "Connection test for external filing" --topic external-move-check --commit --dry-run
```

Run the same check on the new repository side with `--project specdojo-core`. Check that the project ID and the ticket location in the output point to the other side, and that `git status --short` on both sides does not change. Without `--dry-run`, a commit is made on the other side, so do not use adding and deleting a test ticket as a means of inspection. If the other side is SpecDojo itself, it can be started from `dist/specdojo.js` even without the npm-dependent CLI, so run `npm run build` in the original repository beforehand.

### 5.4. How to undo

- Remove only the added aliases from `external_projects` in `.specdojo/specdojo.config.json` on both sides.

## 6. Step 5: Removing the project from the original repository's documentation site

Exclude the moved project from the original repository's documentation site (VitePress) to prevent broken links and build failures.

### 6.1. Premises

- The removal of `docs/ja/projects/prj-0002` from the original repository has been completed.
- The original repository has a documentation site. If not, skip step 5. The following is an example with the structure of SpecDojo itself (`packages/docs-site`, `npm run docs:build` and `docs:dev`). In a repository with a different structure, read these as that site's configuration files and commands (if `@specdojo/docs-site` is installed, `npx specdojo-docs-site build .` and `dev .`).

### 6.2. Commands to run and checks

#### 6.2.1. Check the sidebar

The original repository's documentation site generates its sidebar from under `docs/ja/projects/`, so removing the directory removes the project from what is displayed. If fixed menus (`sidebar-config.ts` or `config.mts`), the top page, or generated pages also contain references, remove them.

#### 6.2.2. Inspect links in both directions

Inspect both the references from the original repository's documents to `prj-0002` and the references from the moved documents to documents remaining in the original repository. Do not rewrite wikilinks with project-qualified doc ids such as `[[prj-0002:...]]`. If `source_url` was declared in step 4, the documentation site replaces them with URLs of the other repository. Inspect links with relative paths such as `/projects/prj-0002/`, and wikilinks that cannot be resolved on the documentation site and are displayed as `[[...]]`. For the latter, check out the other repository at the `path` location, and check that the other side's doc id exists.

```bash
# Run in the original repository (exit code 1 means no match)
rg -n 'prj-0002:|/projects/prj-0002/' docs packages/docs-site
# Run in the new repository (example where prj-0001 remains in the original)
rg -n 'prj-0001:|/projects/prj-0001/' docs
```

#### 6.2.3. Verify the documentation site

Run this in the original repository, and check that it succeeds without broken-link errors.

```bash
npm run docs:build
```

### 6.3. How to check

- Start a local server with `npm run docs:dev`, and check in the browser that `prj-0002` is excluded from the sidebar.

### 6.4. How to undo

- Undo the changes to the sidebar settings and links, and restore the original files as needed.
