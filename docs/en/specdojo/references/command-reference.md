---
specdojo:
  id: specdojo:command-reference
  type: reference
  status: draft
  supersedes:
    - command-reference-guide
  translated_from:
    locale: ja
    source_hash: 0125ba9e605caf2a41de8ef8a5ba8014de57a5e0e18bfb5b5d832fd35f66d055
    date: "2027-01-02"
---

# CLI Command Reference

This document describes the main commands of the `specdojo` CLI, limited to their uses, typical examples, and main options. See the specialized guides for background and operating procedures.

**Scope**

- The main commands of the `specdojo` CLI (init / config / project / doctor / kata / playbook / catalog / deliverable / schedule / register / exec / job / agent / orchestrator / coordinator / grade / index / watch / build / where / routine / devcontainer / git / guarded-push / push-range / wait-checks / update / notice / test-docs / trace)

**What you can look up here**

- The use and execution examples of each command, the options common to all commands, and the main options of each command

**Where to find details**

- The descriptions of the commands are split into one file per command group. See “List of commands” for which command is in which file.
- See the [[specdojo:waza-guide|Waza Guide]] for the overall flow of the CLI, and the specialized guides linked from each command section for operational decisions and procedures.

## 1. Common options

| Option              | Use                                                                                     | Main targets                               |
| ------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------ |
| `--project <id>`    | Specifies the target project explicitly                                                 | Commands tied to a project, `orchestrator` |
| `--dry-run`         | Shows what is planned without writing or executing                                      | scaffold / build / run / worktree / kata   |
| `--force`           | Explicitly requests overwriting existing files or an operation that is normally refused | scaffold / schedule build / release / kata |
| `--only <category>` | Narrows the target categories of build                                                  | `build`                                    |
| `--scope <scope>`   | Narrows the scope of watch                                                              | `watch`                                    |

See the [[specdojo:waza-guide|Waza Guide]] for the resolution order and settings of the project.

### 1.1. Checking storage paths (where)

`specdojo where <kind> --project <id>` shows the storage path resolved from the settings. There are seven kinds: `exec`, `catalog`, `schedule`, `timeline`, `job`, `routine`, and `playbook`. The displayed content and the project resolution use the existing processing of each kind, and definitions and generated files are not rewritten. `schedule` also shows the list of strategy / track files, and `routine` also shows the list of definition files. `playbook` shows the path of the orchestrator's operating notes; if the file does not exist, it appends `(does not exist)` and ends with exit code 0. The path can be changed with `playbook_path` (relative to `base_path`; the default is `030-project-management/pm-orchestrator-playbook.md`). When local settings exist, `exec` also shows their path (`local-config:`) and the items overridden locally (`local-override:`).

```bash
specdojo where exec --project prj-0001
specdojo where routine --project prj-0001
specdojo where playbook --project prj-0001
```

### 1.2. Template of the operating notes (playbook scaffold)

`specdojo playbook scaffold --project <id>` creates a skeleton from the template of the operating notes (`pm-orchestrator-playbook-template`) at the path that `where playbook` shows. It replaces `_PROJECT_ID_` and `_PROJECT_NAME_` with the project ID, and the user fills in the remaining `_TODO_` markers. It fails without overwriting an existing file. `--dry-run` shows the content without writing it. See the [[specdojo:pm-orchestrator-playbook-rulebook|rulebook for the operating notes]] for the rules on the section structure.

### 1.3. Stability categories (stable / experimental)

The contracts that a repository using SpecDojo relies on (settings, document formats, records, the CLI, indexes, and kata) are divided into two categories by stability.

- stable: a change that breaks compatibility always comes with a migration path (a migration notice or a migration command). Only contracts for which the current implementation has both a means of checking the format by machine and a migration path are made stable.
- experimental: the format is still moving, so names, keys, options, and output may change in the next version without a migration path. No warning is shown when you use them.

The common entry point of the migration path is the migration notice shown after `specdojo update` and by `doctor` (see “Migration notices (notice)” in the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]]). To migrate the location of records, run `node node_modules/specdojo/dist/migrations/migrate-records.js`, as the notice instructs.

For stable commands, compatibility is promised for the command path, options, positional arguments, and exit codes. The wording and order of human-readable output and the output of `--json` are not promised and are treated as experimental. Output to files (such as records and indexes) follows the category in the corresponding row of “List of contracts” below.

The release in which a change ships is decided as follows.

- Bug fixes to experimental items: may ship in a patch release.
- Features added to experimental items, and changes to the names, options, output, or settings and document keys of experimental items: may ship in a patch release, but must be recorded in the changelog (`CHANGELOG.md`).
- Bug fixes to stable items: ship in a patch release if they do not break compatibility, and in a minor release if they do.
- Changes that affect stable items and new features, when none of the above applies: must ship in a minor release.

#### 1.3.1. List of contracts

In `schemas/v1/`, compatible changes such as adding fields or values are made, and changes that break compatibility, such as removing an existing value or changing its meaning, are separated into `v2`. Follow the [[specdojo:schema-versioning-standard|Schema Versioning Standard]] for the conditions for additions and the migration rules. Modelines use relative paths in the cli repository and public URLs in user repositories. The content of the public URL is the latest stable version, so in a project that uses an old CLI, what the editor shows may differ from the CLI checks. The editor display is an aid; the authoritative source for the checks is the schema of the installed CLI, as used by `validate:schema` and similar commands. Keys added during development may show warnings in VS Code until the release. The schema is not published to next; the npm release and the publication of the stable documentation site are done at the same time.

A key or field whose category is not stated individually follows the category of its row.

| Contract                                                                                                                                                                         | Category     | Means of checking the format                                                                                                                                | Migration path                                                                                                        | Authoritative source                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Basic keys of the settings `specdojo.config.json` and `specdojo.local.config.json` (top level, and path keys and non-path keys of a project; excluding the keys in the next row) | stable       | `docs/specdojo/schemas/v1/specdojo-config.schema.yaml`, validation when the settings are loaded                                                             | Notice (e.g. `register-sync-removal-0-19`)                                                                            | [[specdojo:specdojo-config-reference\|SpecDojo Configuration Reference]]                             |
| `sync`, `run`, `repos`, `coordinator`, `coordinated_by`, `references`, `agent_members_path`, `kata_locale`, and `output_locale` in the settings                                  | experimental | Same as above                                                                                                                                               | Notice (e.g. `legacy-agent-settings-0-19`)                                                                            | Same as above                                                                                        |
| `.specdojo/exec-defaults.yaml` and `agent-members.yaml`                                                                                                                          | experimental | `exec-defaults.schema.yaml`, `agent-members.schema.yaml`                                                                                                    | Notice (e.g. `legacy-agent-settings-0-19`)                                                                            | [[specdojo:exec-config-guide\|exec Configuration Guide]]                                             |
| `specdojo.id`, `type`, `status`, and `part_of` in the frontmatter of documents                                                                                                   | stable       | `common-frontmatter.schema.yaml`, `deliverable-frontmatter.schema.yaml` (the frontmatter check of `@specdojo/docs-lint`)                                    | Schema version rules and notices                                                                                      | [[specdojo:schema-versioning-standard\|Schema Versioning Standard]]                                  |
| Frontmatter keys added for each document type                                                                                                                                    | experimental | `*-frontmatter.schema.yaml` for each type                                                                                                                   | Same as above                                                                                                         | Same as above                                                                                        |
| Frontmatter of register tickets                                                                                                                                                  | stable       | `register-item-frontmatter.schema.yaml`, `register build`                                                                                                   | Notice                                                                                                                | [[specdojo:pjr-rulebook\|Project Register Rulebook]]                                                 |
| Section headings in the body of register tickets                                                                                                                                 | experimental | None                                                                                                                                                        | None                                                                                                                  | Same as above                                                                                        |
| exec events and register events (`v: 1`)                                                                                                                                         | stable       | `exec-event.schema.yaml`, `register-events.schema.yaml`, `exec validate --records-only`, `register branch-check`                                            | Rules for raising the version, stages of `migrate-records.js`, notices                                                | [[specdojo:record-event-versioning-guide\|Record Event Versioning and Migration Guide]]              |
| Location of execution records (plan, result, evidence, and `pipeline-state.json` in `execution/runs/<origin>/<item>/<run>/`)                                                     | stable       | `exec validate --records-only`                                                                                                                              | `migrate-records.js`, notice `records-migration-0-15`                                                                 | [[specdojo:directory-layout-reference\|Directory Layout Reference]]                                  |
| Contents of execution records (keys of evidence and `pipeline-state.json`)                                                                                                       | experimental | `exec-evidence.schema.yaml`, `pipeline-state.schema.yaml`                                                                                                   | Rules for raising the version (old records are not converted)                                                         | [[specdojo:record-event-versioning-guide\|Record Event Versioning and Migration Guide]]              |
| CLI commands and options                                                                                                                                                         | Per command  | Snapshot tests of options, positional arguments, and aliases (`tests/src/shared/command-shape.test.ts`), tests of the category table and the `--help` marks | Notice, `update`                                                                                                      | “Command categories”                                                                                 |
| `.specdojo/distributed-files.json` (`version: 1`, `files` as distributed and the optional `retained`)                                                                            | experimental | Validation of hashes, versions, and reasons at load time, unit tests                                                                                        | Old versions ignore added keys. When rewriting would lose a decision, record it again with a version that supports it | “Record of distributed copies” in [[specdojo:command-reference-setup\|Setup and Settings]]           |
| `.specdojo/doc-index.json`                                                                                                                                                       | stable       | `doc-index.schema.yaml` (`build --only index` checks it before writing)                                                                                     | Raise `version` and rebuild with `build --only index`                                                                 | “Contract of doc-index.json” in the [[specdojo:docs-structure-guide\|Documentation Structure Guide]] |
| kata IDs and the relative paths that `kata eject` copies                                                                                                                         | stable       | `rulebook-frontmatter.schema.yaml` and the schemas for the other types, `kata status`                                                                       | `kata eject`, `kata status`, notices                                                                                  | [[specdojo:kata-guide\|Kata Guide]]                                                                  |
| Body text and section structure of kata                                                                                                                                          | experimental | Only the frontmatter schema                                                                                                                                 | `kata status` only shows the differences from the bundled version                                                     | Same as above                                                                                        |
| Location of the schemas, `docs/specdojo/schemas/v1/`                                                                                                                             | stable       | User modelines use `https://docs.specdojo.org/schemas/v1/<name>.schema.yaml`; the CLI checks with the installed schema                                      | Rules for issuing `v2` (`v1` is bundled until two later minor versions) and notices                                   | [[specdojo:schema-versioning-standard\|Schema Versioning Standard]]                                  |

#### 1.3.2. Command categories

`[stable]` or `[experimental]` is appended to the command list in `--help` and to the end of each command description. When the path of a subcommand is not in the table, it has the same category as its parent command. An option has the same category as the command it belongs to; only options that differ are written in the authoritative source (`optionStability` in `src/shared/command-stability.ts`), and the mark is also added to the description of that option. Currently, no option has a different category.

Tests confirm that this table matches `commandStability` in `src/shared/command-stability.ts`.

| Command                | Category     |
| ---------------------- | ------------ |
| `build`                | stable       |
| `catalog validate`     | stable       |
| `config`               | stable       |
| `doctor`               | stable       |
| `exec plan`            | stable       |
| `exec run`             | stable       |
| `exec status`          | stable       |
| `exec validate`        | stable       |
| `init`                 | stable       |
| `kata`                 | stable       |
| `register`             | stable       |
| `update`               | stable       |
| `where`                | stable       |
| `agent`                | experimental |
| `catalog`              | experimental |
| `coordinator`          | experimental |
| `dashboard`            | experimental |
| `deliverable`          | experimental |
| `devcontainer`         | experimental |
| `exec`                 | experimental |
| `git`                  | experimental |
| `grade`                | experimental |
| `guarded-push`         | experimental |
| `index`                | experimental |
| `job`                  | experimental |
| `notice`               | experimental |
| `orchestrator`         | experimental |
| `orchestrator attach`  | experimental |
| `orchestrator message` | experimental |
| `playbook`             | experimental |
| `project`              | experimental |
| `push-range`           | experimental |
| `wait-checks`          | experimental |
| `register changes`     | experimental |
| `register log`         | experimental |
| `register show`        | experimental |
| `routine`              | experimental |
| `schedule`             | experimental |
| `test-docs`            | experimental |
| `trace`                | experimental |
| `watch`                | experimental |
| `yaml-pages`           | experimental |

## 2. List of commands

The use, execution examples, and main options of each command are written in one file per command group. Subcommands are in the same file as their parent command.

| Group                                 | Command                                                                                                                      | File where it is described                                                                                                                        |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Common                                | `where`, `playbook`                                                                                                          | “Common options” in this document                                                                                                                 |
| Setup and settings                    | `init`, `config`, `project`, `doctor`, `kata`, `update`, `notice`, `devcontainer`                                            | [[specdojo:command-reference-setup\|CLI Command Reference (Setup and Settings)]]                                                                  |
| Deliverables and planning             | `catalog`, `deliverable`, `schedule`, `timeline`, `index`, `watch`, `build`, `dashboard`, `yaml-pages`, `trace`, `test-docs` | [[specdojo:command-reference-deliverables\|CLI Command Reference (Deliverables and Planning)]]                                                    |
| register                              | `register`                                                                                                                   | [[specdojo:command-reference-register\|CLI Command Reference (register)]]                                                                         |
| Run                                   | `exec plan`, `exec run`, `exec queue`, `job`, `routine`                                                                      | [[specdojo:command-reference-exec#_1-run\|CLI Command Reference (exec): Run]]                                                                     |
| Stop, watch, and resume               | `exec stop`, `exec watch`, `exec resume`, `exec release`, `exec handoff`, `exec unblock`                                     | [[specdojo:command-reference-exec#_2-stop-watch-and-resume\|CLI Command Reference (exec): Stop, watch, and resume]]                               |
| Check                                 | `exec validate`, `exec trial`, `exec smoke`                                                                                  | [[specdojo:command-reference-exec#_3-check\|CLI Command Reference (exec): Check]]                                                                 |
| Maintenance of records and workspaces | `exec worktree`, `exec archive`, `exec shorten-run-dirs`, `exec move-events`, `exec records prune`, `exec records audit`     | [[specdojo:command-reference-exec#_4-maintenance-of-records-and-workspaces\|CLI Command Reference (exec): Maintenance of records and workspaces]] |
| Deprecated and internal               | `exec scaffold`, `agent`                                                                                                     | [[specdojo:command-reference-exec#_5-deprecated-and-internal\|CLI Command Reference (exec): Deprecated and internal]]                             |
| grade                                 | `grade`                                                                                                                      | [[specdojo:command-reference-grade\|CLI Command Reference (grade)]]                                                                               |
| Orchestrator                          | `orchestrator`, `coordinator`, `git`, `guarded-push`, `push-range`, `wait-checks`                                            | [[specdojo:command-reference-orchestrator\|CLI Command Reference (Orchestrator)]]                                                                 |

## 3. Related guides

| Details                               | See                                 |
| ------------------------------------- | ----------------------------------- |
| Overview of the CLI and initial setup | [[specdojo:waza-guide\|Waza Guide]] |
