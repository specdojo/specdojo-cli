---
specdojo:
  id: specdojo:specdojo-config-reference
  type: reference
  status: draft
  translated_from:
    locale: ja
    source_hash: 5df7faf270f0ae77b2f7abb2a7851b9af2de208ea2fb1bd3ebe61b6f71ed9461
    date: "2027-01-02"
---

# SpecDojo Configuration Reference

This reference lists the keys of `.specdojo/specdojo.config.json`, their default values, the base of their paths, and the commands that use them. The CLI implementation is the authoritative source for the types of the settings and for path resolution.

**Scope**

- The configuration keys of the top level, project, `run`, `repos`, `external_projects`, and `references` in `.specdojo/specdojo.config.json`
- The keys that can be overridden in `.specdojo/specdojo.local.config.json`, and the order of priority

**What you can look up here**

- The role, default value, and path base of each key, and the main commands that need it
- The keys to add when moving from the minimal configuration for register only to catalog / schedule / exec

**Where to find details**

- See the [[specdojo:quick-start-guide|Quick Start Guide]] for the steps of the initial setup, and the [[specdojo:exec-config-guide|exec Configuration Guide]] for the settings of agents and providers.
- See the [[specdojo:directory-layout-reference|Directory Layout Reference]] for the standard locations, and the [[specdojo:command-reference|CLI Command Reference]] for the individual commands.

## 1. Minimal configuration

`npx specdojo config init` generates the following minimal configuration, with which you can start using register. It does not generate unused keys for catalog or schedule.

In addition, if there is no markdownlint configuration, it generates `.markdownlint.yaml` at the repository root.
It disables MD013, MD024, MD033, MD036, MD041, and MD060, to allow long lines of Japanese and the document structure of SpecDojo.
It does not overwrite an existing configuration. In an existing repository, you can add it by checking with `config init --dry-run` and then running the command again.
The same basic rules are also applied in the pre-commit check of exec results when the adopting repository has no configuration.
See the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]] for the priority of configurations and the placement of hook / CLI2.

```json
{
  "version": 1,
  "current_project": "prj-0001",
  "projects": {
    "prj-0001": {
      "base_path": "docs/ja/projects/prj-0001",
      "project_register_path": "controls/project-register",
      "project_context": ["prj-overview"],
      "run": {
        "worktree_base": "../app1-specdojo-worktrees"
      }
    }
  }
}
```

With this configuration you can use `config init`, `register scaffold` / `add` / `build`, `dashboard build`, and `exec plan --register`. When moving on to catalog, add `catalog_path`; when moving on to schedule, add the related keys described later, step by step.

The minimal configuration does not include `repos`. When you make a product repository (`../app1` in the default separate-repository setup) a target of changes by tasks, add the keys in “Keys of `repos`”, described later, following the guidance on the next steps shown by `config init`. Declaring a repository that does not exist at generation would make loading the settings an error, so it is not written in the template.

## 2. Top-level keys

| Key                  | Required | Default value                        | Role and where it is used                                                                                                               |
| -------------------- | -------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `version`            | Required | None. The current value is `1`       | The version of the settings format. All commands that use the config validate it.                                                       |
| `current_project`    | Optional | The first of `projects`              | The target project when `--project` and `SPECDOJO_PROJECT` are omitted and the current branch does not determine one.                   |
| `agent_members_path` | Optional | `.specdojo/agent-members.yaml`       | The protected agent definitions shared by all projects. Only YAML under `.specdojo/` can be specified.                                  |
| `kata_authority`     | Optional | The directory name of the repository | The authority, per repository, of the kata that users newly create. Specify it with lowercase letters, digits, and hyphens.             |
| `kata_locale`        | Optional | `ja`                                 | The language of the SpecDojo kata (rulebook, standard, recipe, sample, and template). Specify `ja` or `en`.                             |
| `output_locale`      | Optional | `ja`                                 | The language of the text and documents that the CLI creates. Specify `ja` or `en`. The range that becomes English is described later.   |
| `repository_name`    | Optional | The directory name of the repository | The name recorded as the origin when an item is filed to a project in another repository. Set it in a private repository.               |
| `projects`           | Required | None                                 | An object whose keys are project IDs and whose values are project settings. One file can handle several projects.                       |
| `external_projects`  | Optional | None                                 | Declares projects in other repositories under local aliases. Used by `register add`, `orchestrator launch`, and the documentation site. |
| `references`         | Optional | None                                 | Declares read-only directories under aliases. Used by `orchestrator launch`.                                                            |

The target project is determined in the following order.

1. `--project <id>`
2. The environment variable `SPECDOJO_PROJECT`
3. The name of the current branch
4. `current_project`
5. The first of `projects`

From the name of the current branch, only a project declared in `projects` is selected, in the following order.

1. If the branch is the `integration_branch` of a project (`project/<project-id>/develop` when omitted), that project is selected.
2. If the branch starts with `project/<project-id>/`, `feature/<project-id>/`, or `exec/<project-id>-`, that project is selected. When more than one ID matches, the longest ID is selected.

In the following cases, the branch does not determine the project, and `current_project` is used without an error.

- Two or more projects have the current branch as their `integration_branch` (such as a setup that shares a single `develop`).
- The name of the branch has no ID of a declared project, as in `main` and `feature/<topic>`.
- HEAD is detached (such as during a rebase or in a CI checkout), the branch has no commit yet, or the directory is not managed by Git.

The branch used is that of the working tree whose settings and documents the command reads. When the settings of another working tree are read, as in `specdojo git -- -C <path>`, the branch of that working tree is used. To fix the target where the branch can change, such as in cron, CI, and scripts, specify `--project` or `SPECDOJO_PROJECT`.

`kata_authority` is shared by the whole repository, not set per project. When omitted, it is the directory name of the original repository normalized to lowercase with hyphens. The name of the original repository is used in worktrees too. Users' kata are placed under `docs/ja/specdojo/<type>s/<kata_authority>/`, and only IDs of this authority are resolved from the user's repository. Start the value with a lowercase letter, and use only lowercase letters, digits, and hyphens. To distinguish it from a project ID, do not start it with `prj-`, and do not use `specdojo`, which is reserved for SpecDojo itself. During 0.4.4, the old `docs/ja/kata/` is also read as the migration source.

`kata_locale` is also shared by the whole repository. In resolving kata, the variant in the selected language (the document with the same id and the same relative path under `docs/<locale>/specdojo/`) is looked for first, and if there is none, the resolution falls back to `ja`. The order in which ejected kata in the adopting repository take priority over those bundled in the package does not change. It does not switch the language of the CLI output (selected with `output_locale`, described next), of the orchestrator's guidance, or of the location of project documents (`docs/ja/projects/`). The templates of the register tickets, the register list, its derived views, and the index of the deliverable catalog are selected with `output_locale`, to match the language of the text that the CLI writes. A value other than `ja` and `en` causes an error when the settings are loaded and when kata are resolved. In `init`, specify it with `--kata-locale <ja|en>`; `output_locale` is set to the same language.

`output_locale` selects, for the whole repository, the language of the headings, table columns, and explanatory text of the documents that the CLI creates. It is independent of `kata_locale`: even if you set only `kata_locale` to `en`, the CLI output stays in `ja`. There is no environment variable for it, and no option that switches it per command. The answer to the first question of the interactive `init`, and `init --kata-locale en`, set both to that language; to decide them separately, add `--output-locale <ja|en>`. `init` and `config init` do not overwrite an existing `output_locale`. After switching, recreate the generated files with `specdojo build`. A value other than `ja` and `en` causes an error when the settings are loaded.

- What becomes English with `en` is currently the following. Other text is still output in Japanese.
  - The 3 documents that `build --only dashboard` creates (`dashboard.md`, `exec-records.md`, and `catalog-scaffold.md`).
  - The headings, table columns, and notes of the display pages of YAML that `build --only yaml-pages` creates. The content of the YAML is not translated.
  - The display pages and index of the deliverable catalog that `build --only catalog` creates, and the on-screen display and errors of `catalog`. The instructions to the agent that `catalog plan prompt` outputs.
  - The register list and derived views that `build --only register` creates, and the on-screen display and errors of `register`. The tickets that `register add` and other commands newly create (they are created from the English templates). The headings of existing tickets are not rewritten, and Japanese and English tickets are handled in the same way even when they are mixed.
  - In the synchronization of the dedicated branches (`sync`), the guidance shown when communication with the remote is stopped at the time limit or fails in authentication, and the guidance on recovery shown when synchronizing a record fails. The output of Git itself is not translated. The rest of the on-screen display of `register branch-push` and `branch-refresh` is English with any setting.
  - The titles, table columns, and progress summary of the Gantt charts (`gantt-chart*.md` and `gantt-chart*.svg`) that `build --only exec` (`exec refresh`) and `exec claim` create. The on-screen display of the `exec` commands for records and state is English with any setting.
  - The headings, table columns, notes, and handoffs (such as stops by the protection mechanism, new files at the top level, and traceability) that `exec run` writes in the result, the reasons why a validation is not applicable, and the text of job and review judgments. The reasons for waiting that `exec smoke` files.
  - The plan, result, and review documents that `exec plan` and `exec run` create. They use the template in the selected language (`docs/<locale>/specdojo/exec-templates/`), and the text that the CLI inserts, and the titles and checks of the common review viewpoints shown in the plan, are in the same language. A document without a template in that language is created from the Japanese template, and `[output_locale] <template>: no 'en' version; using the 'ja' version` is written to standard error. Every template in the package has an English version. A template placed in the adopting repository takes priority over the English template in the package, even if it is only in Japanese.
  - `exec run` reads plans, results, and tickets in either language, whatever the setting. Even if you switch the setting partway, you can resume with the documents created before.
  - The morning report of `orchestrator watch-scan`, the text of the watch records, and the names of the kinds on the screen. The morning report also shows the fixed text of records written in the previous language after converting it to the selected language. The instructions to the diagnosing agent are also written in the selected language.
  - The mapping table and the display of checks that `trace specs` creates, and the morning report that `trace stale --report` writes. The mapping table is not recreated by `build`, so run `trace specs` after switching.
  - The derived report (`cbt-report.md`) and the documents in the old format that `test-docs generate` creates, and its diagnostics and errors on the screen. These are not recreated by `build` either, so run `test-docs generate` after switching.
  - The title of the strategy, the names of phases and milestones, and the notes that `schedule strategy generate` creates, and its errors and warnings on the screen. The titles of tracks and the names of completed tasks that `build --only schedule` creates. The `description` of a phase (the instruction to the agent). Neither is recreated by a `build` of everything at once, so after switching, run `schedule strategy generate --force` and then `build --only schedule --force`.
  - The text of the findings of the mechanical checks and size indicators that `grade run` and `grade apply` attach to the grading records, the list of results of `grade run --kata`, and the instructions to the grader (the plan). The text of a record switches the next time it is graded.
  - The table of `coordinator dashboard`, and the title, tables, and inputs of the plan that `coordinator plan draft` files. The text that the CLI attaches to the items that `notice apply` files. The titles and descriptions of the member roster and the index of the deliverable catalog that `init` and `config init` write, and the on-screen display of `init` and `config init --project` (when English is selected in `init`, and when settings with `output_locale` set to `en` already exist). Errors in option values are in English with any setting. The display of the reason why `exec run` does not run the grading before review. The body of notices, and the display names of domains taken from the catalog templates, stay in Japanese.
  - The title of the item that `orchestrator handoff` files, and the content of its “In progress” and “Awaiting decisions” sections. The morning report of `orchestrator night`, and the titles and descriptions of the items awaiting approval that it files. The morning report of `orchestrator integration-tests`, and the reasons why `orchestrator inbox-triage` refused a proposal. The `[specdojo]` line that `orchestrator attach` puts into the conversation, and the instructions to the triage agent.
  - The heading comments that `init` and `config init` add to `.gitignore` and `.gitattributes`, the titles of the viewpoints that `config scaffold --viewpoints` writes, and the guidance on the steps that appears in the error for the abolished `register_sync` (it points to the guide in the same language). Comments already written are not rewritten even if you switch. The `--help` of commands is English with any setting.
  - The comments of `ssh-config.sample` that `devcontainer scaffold` and `init` write, and the on-screen display of `devcontainer scaffold` and `devcontainer host-script`. The comments of the scripts and provider setting examples copied from templates are in English with any setting. The instructions to agents and skills stay in Japanese. The on-screen guidance of `config scaffold`, and of `config init` without `--project`, is in English.
- The interactive orchestrator and the coordinator orchestrator also converse in the language of this setting, and write commit messages and the titles, descriptions, and bodies of the items they file in it. When you speak to them in another language, only the conversation switches to that language (see the [[specdojo:orchestrator-operation-guide|Orchestrator Operation Guide]]).
- Project data, such as the titles of register items and task names, is not translated. IDs, configuration keys, command names, and status values are also the same in both languages.
- The way dates (`YYYY-MM-DD`), times, and numbers are written is the same in both languages.

### 2.1. Keys of `external_projects`

To file items in the register of another repository, declare the other side's repository and project ID in the top-level `external_projects`, with an alias used only on the calling side as the key.

```json
{
  "external_projects": {
    "customer": {
      "path": "../customer-specdojo",
      "project_id": "prj-0002",
      "source_url": "https://github.com/example/customer-specdojo/blob/main"
    }
  }
}
```

| Key          | Required | Role                                                                                                                                                                                 |
| ------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `path`       | Required | The relative path from the root of this repository to the other repository.                                                                                                          |
| `project_id` | Required | The actual project ID in `projects` of the other side's `specdojo.config.json`.                                                                                                      |
| `source_url` | Optional | The base that becomes the URL of a document when the path relative to the other repository is appended to it. Start it with `http://` or `https://`. The documentation site uses it. |

An alias must match `[a-z0-9-]+`, and must not be the same as an ID in the local `projects`. If `path` is empty, an absolute path, or a file that is not a directory, an error is raised when the settings are loaded. For a path that does not exist, a warning is output to the standard error after the overrides of the local settings, and loading the settings continues. The warning for the same declaration and resolved location is output only once within a CLI process. `register branch-check` and `exec validate --records-only`, which do not use external projects, can be run even if the other side has not been checked out.

In `project_id`, you can also declare the same ID as in the local `projects` (a project with the same ID in another repository). Use this alias to distinguish the two projects in filing origins and references.

- Filing: If the other side is another repository, the add event keeps the project of origin and the name of its repository (`origin_repository`). `--from <project-id>:PJR-XXXX`, which refers to an item of the calling side, is replaced with the alias that points to the calling side in `external_projects` of the other side. See “Criteria for registering” in the [[specdojo:register-operation-guide|Register Operation Guide]] for the steps.
- Name of the origin: `origin_repository` keeps the first of these that exists: an explicit `--origin-repository`, the top-level `repository_name` in the settings of the filing side, and the directory name of the main working tree. The name to be recorded is shown in one line on standard error when filing (including with `--dry-run`).
- Private repositories: If the register of the other side is public, the name of the origin is also published. Before filing from a private repository, we recommend setting `repository_name` to a name that may be published (e.g. `"repository_name": "partner-a"`). The name starts with a letter or digit, and contains only letters, digits, `.`, `_`, and `-`, up to 100 characters. Any other value causes an error when the settings are loaded. It cannot be overridden in the local settings. Names recorded before it was set do not change.
- Inbox: The receiver displays the origin with an alias whose `project_id` matches, and for which the directory name in `path` or `repository_name` in the settings of the other side matches `origin_repository`.
- `derived_from`: `<alias>:PJR-XXXX` points to an item in the other repository of that alias. `<project-id>:PJR-XXXX` with the same ID is an item of the project at hand.
- wikilink: Refer to the document in the alias form described in “Wikilinks across repositories” later.

In operations that use the other side, if its location does not exist, the operation stops with an error that includes the alias, `project_id`, the `path` in the settings, and the resolved absolute path. Filing uses `node_modules/.bin/specdojo` of the other side, so the other side needs SpecDojo 0.4.2 or later. `orchestrator launch` uses all the declared external repositories, so they must exist. In addition to `repos`, it gives edit permission for each provider to each external repository. Wikilinks on the documentation site follow the handling of warnings and unresolved display described later.

In a linked worktree (such as the working location of `exec run --worktree`), `path` is resolved not from the worktree but from the root of the main working tree that owns the worktree. This is because the other repository is next to the main working tree, not next to the worktree of the task. Resolution in the main working tree does not change.

If the other side has no `node_modules/.bin/specdojo` and the `name` in its `package.json` is `specdojo`, `node <other-repository>/dist/specdojo.js` is started with the same Node.js as the calling side. When you specify the repository of SpecDojo itself, run `npm install` and `npm run build` on the other side. If there is no `dist/specdojo.js`, it stops with guidance to run `npm run build`. The CLI version must be 0.4.2 or later with this way of starting too.

#### 2.1.1. Wikilinks across repositories

Write a link to a document of the other project as `[[prj-0002:pjr-xxxx-topic|display name]]`, with the project-qualified doc id, in the same way as for documents at hand. Do not add the alias (`customer:`). Aliases differ by calling side, and the doc id does not change even when the project is moved, so links do not need to be rewritten after a move.

Only when `project_id` of the other side is the same ID as a project at hand, refer to the document of the other side with `[[<alias>:<id>]]` (e.g. `[[lessons:prj-overview]]`), in which the prefix is replaced with the alias. This is because a project-qualified id gives priority to the document at hand. A project-qualified wikilink whose document with the same id exists both at hand and on the other side links to the document at hand, and a warning that shows the alias form (`[external-links] ambiguous wikilink ...`) is output once for each pair of document and id. An id that is not at hand links to the document of the other side as before.

For an id that is not in the doc index at hand and whose prefix matches a `project_id` in `external_projects`, the documentation site looks it up in `.specdojo/doc-index.json` of the other repository (if there is none, in the frontmatter of the Markdown under `projects.<project_id>.base_path` of the other side), replaces it with a URL made by appending the path of the file to `source_url`, and opens it in a new tab. For a YAML entry with a line number, `#L<line-number>` is appended. An id that is in the doc index at hand gives priority to the document at hand. For an alias without `source_url`, when the other repository is not at `path` (for example, because it is not checked out in CI), and for an id that is not in the index of the other side, the link is displayed as `[[...]]`, and the build of the documentation site is not stopped. In these cases, for a qualified id (in the form `<namespace>:<id>`), a warning that includes the id and the path of the document (`[external-links] unresolved wikilink ...`) is output once for each pair of document and id. `path` follows the replacement in the local settings and the rule for linked worktrees.

For a project whose documents (`docs/ja/projects/<project-id>/` or `base_path`) are not at hand, the project entry in the top menu of the documentation site points to the URL of `<project-id>:prj-overview` in the index of the other side in `external_projects`. A project whose overview cannot be looked up is not shown among the entries, and the warning `[project-nav] skip external project ...` is output. On the site of a product repository that has no project documents, this points the project entries to the other repository.

### 2.2. Keys of `references`

From v0.10.0, you can declare directories that are only read, such as code and documents, in the top-level `references`. They are shared by the interactive orchestrators of all projects. They do not need to be Git repositories or have SpecDojo installed.

```json
{
  "references": {
    "library": { "path": "../shared-library" },
    "manuals": { "path": "../vendor-docs" }
  }
}
```

An alias must match `[a-z0-9-]+`, and the only key of each value is the required `path`. `path` is a relative path from the root of the main working tree, and the base does not change in a linked worktree. A path that does not exist, a file, or an absolute path causes an error when the settings are loaded. If there is an override in local, validation is done after the override.

After the referenced locations are resolved to real paths, those that are the same as, or in a parent-child relationship with, the project repository, `repos` of any project, or `external_projects` are refused. The same applies through a symlink. This is so that the scope that can be written and the scope that is only read do not overlap. `references` cannot be used as a repository prefix in `targets`, are not additionally exposed to the executor and reviewer of exec, and are not targets of worktrees, setup, commits, or integration.

`orchestrator launch` adds the following specifications.

| provider      | Handling of the referenced locations                                                                                                                                                                                                                                                                              |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `claude`      | Adds the read range with `--add-dir`, and refuses editing with `--disallowedTools 'Edit(//<path>/**)'`. The path rule of `Edit` also applies to Write and NotebookEdit.                                                                                                                                           |
| `codex`       | Specifies `--sandbox workspace-write`, and uses the existing external read range. The referenced locations are not passed to `--add-dir`, which permits writing. The additional `sandbox_workspace_write.writable_roots` and the implicit write permission for temporary directories are also removed at startup. |
| `copilot`     | Specifies `--add-dir` and `--deny-tool 'write(<path>/**)'`. A CLI that can handle globs in paths is needed.                                                                                                                                                                                                       |
| `antigravity` | Generates an allow of `read_file(<path>/)` for the session and a deny of `write_file(<path>/)`, and makes the referenced locations read-only.                                                                                                                                                                     |
| `opencode`    | In the same form as the existing V1 permission injection, adds the referenced locations to `external_directory` of the selected agent, and sets `edit` of the relative path to `deny`.                                                                                                                            |

The refusal of editing in Claude Code, Copilot, and OpenCode is a rule of the provider's file tools. It does not isolate writing through an arbitrary shell or MCP at the OS level. Do not use it together with additional settings that permit changes to the referenced locations or with options that disable the sandbox. In an environment that needs strict isolation, mount the referenced locations as read-only. See [Claude Code permissions](https://code.claude.com/docs/en/permissions) and [Copilot CLI permissions](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference) for the details of the rules.

`config show` displays the alias, the configured path, the resolved real path, `read-only`, and whether it comes from the shared or local settings.

## 3. Path keys of a project

These are the keys to specify in `projects.<project-id>`. The paths in the table other than `base_path` are resolved as relative paths from `base_path` if it exists, and otherwise as relative paths from the repository root.

| Key                     | Default value                                        | Main role                                                                                     | Main commands that need it                                                                                 |
| ----------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `base_path`             | Repository root                                      | Path prefix common to the project documents                                                   | Each command tied to a project                                                                             |
| `project_register_path` | None                                                 | Location of tickets, events, and the register                                                 | `register *`, `exec plan/run --register`                                                                   |
| `catalog_path`          | None                                                 | Location of `dct-*.yaml` and the generated views                                              | `catalog *`, `deliverable scaffold`, commands such as grade that use the catalog                           |
| `schedule_path`         | `schedule`                                           | Location of the strategy, tracks, and Schedule                                                | `schedule *`, `exec *` for the schedule                                                                    |
| `execution_path`        | `execution`                                          | Location of plans, results, execution state, and grade / job runs                             | `exec *`, `grade *`, `job *`, `dashboard build`                                                            |
| `timeline_path`         | `timeline`                                           | Deprecated. Location for compatible reading of the old timeline and for its generated files   | The old `timeline *`, and compatibility processing for resolving scopes                                    |
| `members_path`          | None                                                 | `pm-members.yaml`, which defines the people and their corresponding Role codes                | Validation of the actor and the owner, and the project-side input of the combined roster                   |
| `roles_path`            | None                                                 | Location of the role definition files. When it is not set, only the standard roles are usable | `schedule strategy generate`, `catalog validate`, `--owner` of `exec`, `exec plan` that resolves the owner |
| `viewpoints_path`       | None                                                 | Location of the viewpoint files for review / grade                                            | `grade *`, review plans, `config scaffold --viewpoints`                                                    |
| `routines_path`         | None                                                 | Location of `rtn-*.yaml` and the routine state                                                | `routine *`, `dashboard build` that aggregates routines                                                    |
| `jobs_path`             | None                                                 | Location of `job-*.yaml`                                                                      | `job *`, `exec run --job`                                                                                  |
| `playbook_path`         | `030-project-management/pm-orchestrator-playbook.md` | The file of the orchestrator's operation notes (relative to `base_path`)                      | `where playbook`, `playbook scaffold`                                                                      |

`schedule_path` and `execution_path` have default values at resolution. However, the `schedule` commands and the judgment of targets in a `build` of everything at once need the keys to be explicit, so do not omit them in a configuration that moves from catalog on to Schedule and exec.

`base_path` can also be outside `docs/ja/projects/`, such as `docs/en/projects/<project-id>`. One project has one location. The following find projects outside `docs/ja/projects/` from `base_path`.

- `specdojo-docs-lint history-links`: When the glob is omitted, it checks the history files under `docs/ja/projects/` and under the `base_path` of each project. A `base_path` that points to the top of the repository or outside it is not a target.
- Grade results on the documentation site: They are looked up in `docs/ja/projects/<project-id>/execution/` and in `execution_path` under the `base_path` of each project.
- Top menu of the documentation site: In addition to the projects under `docs/ja/projects/`, it shows entries for projects at a `base_path` under `docs/`.
- `grade`: When `base_path` is under `docs/<locale>/projects/`, the kata to grade, the kata and authoring standards given to the grader as references, and the rulebook that `--rulebook-changed` checks are looked up first in `docs/<locale>/specdojo/` and, if they are not there, in `docs/ja/specdojo/`. `kata_locale` does not change this order.
- Applicability of validations in `exec run`: `catalog validate` applies to changes under the `base_path` of the target project (all of `docs/ja/projects/` when it is in there), and `validate:history-links` applies to changes to history files under `docs/ja/projects/` and under the `base_path` of each project. The instructions to the executor state the same range.
- `deliverable trash`: It moves documents under `base_path` to `<base_path>/trash/`. When `base_path` is under `docs/<locale>/projects/`, it can also move documents of `docs/<locale>/product/` to `docs/<locale>/product/trash/`.
- `register renumber` and `register update --topic`: In addition to `docs/ja/`, they also rewrite references under `docs/<locale>/` when the `base_path` of any project is under `docs/<locale>/projects/`, and under that `base_path` when it is anywhere else.

When there are no settings or they cannot be read, all of these use only the default locations under `docs/ja/`.

The epics in `project_register_path` are the authoritative source for the overall plan, and `dashboard build` generates it in `generated/` under `execution_path`. Specifying `timeline_path` explicitly and reading the old `tml-index.yaml` output a deprecation warning. Even when it is not specified, the location for compatible reading is `timeline/`. `timeline_path` is not needed in a new configuration. See the [[specdojo:timeline-design-guide|Guide to Migrating from Timeline]] for the migration steps.

## 4. Non-path keys of a project

| Key                  | Default value                  | Role and where it is used                                                                                                                                                                                                            |
| -------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `name`               | The project ID                 | The name of the project. `project add` writes it, and it is used in the titles of the role definitions and the human member roster that `project prepare` creates.                                                                   |
| `integration_branch` | `project/<project-id>/develop` | The integration branch in which `register add --project <project-id> --commit` records directly from the working tree of another project. It is also used to select the project from the current branch when `--project` is omitted. |
| `sync`               | `{ "enabled": false }`         | Synchronizes the recording in the register and the execution events of the schedule to a dedicated branch for each kind. Enabling it is the standard. See “Keys of `sync`” for details.                                              |
| `register_sync`      | None (abolished in 0.19.0)     | If written, loading the settings stops with an error. See “Abolition of `register_sync`” for rewriting it to `sync`.                                                                                                                 |
| `project_context`    | `["prj-overview"]`             | The local IDs of the project-wide documents that are always passed to edit / review plans. It can be disabled with an empty array `[]`. It does not change `depends_on` or `based_on` of deliverables.                               |
| `commit_types`       | None                           | The mapping from register item types (such as `todo` and `issue`) to Conventional Commits types.                                                                                                                                     |
| `run`                | `{}`                           | The settings per project for agent execution, worktrees, and the display of the registration date.                                                                                                                                   |
| `repos`              | None                           | The declaration of the product repositories that the tasks of the project change. See “Keys of `repos`” for details.                                                                                                                 |
| `evidence`           | None                           | The locations left out of the hash of the basis of deliverables (`evidence_refs`). See “Keys of `evidence`” for details.                                                                                                             |
| `finalize`           | None                           | Chooses whether the completion of a human finalize task stops unless an approval is read. See “Keys of `finalize`” for details.                                                                                                      |
| `coordinator`        | None                           | Makes this project a coordinator project, and declares the projects it manages. See “Keys of `coordinator` and `coordinated_by`” for details.                                                                                        |
| `coordinated_by`     | None                           | Declares the coordinator project that manages this project. See “Keys of `coordinator` and `coordinated_by`” for details.                                                                                                            |

`integration_branch` of a project is a different setting from `repos[].integration_branch`. The former is the branch in the project repository in which register items are recorded directly, and the latter is the branch into which exec integrates changes in each product repository. The integration branch of the specified project must exist locally.

### 4.1. Keys of `sync`

`projects.<project-id>.sync` is a setting that is, as the standard, enabled at installation (available from v0.10.0). The default value of `enabled` is `false` so that recording does not stop in an environment without a remote. For a project developed only locally, write `{ "enabled": false }`. While the register is empty, `orchestrator brief` regards a project in which `enabled` is not written as “not decided yet”, and guides it through the preparation before filing. For the introduction steps and the cautions for a public repository, see “Introducing synchronization” in the [[specdojo:register-operation-guide|Register Operation Guide]].

The dedicated branches are separated by kind, and the location for each kind is written under `branches`.

| Key                           | Default value                           | Role                                                                                                                                                                                         |
| ----------------------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`                     | `false`                                 | If `true`, `--commit` of register and the events of the schedule are written to dedicated worktrees, committed, and pushed. If not set or `false`, the behavior is as before.                |
| `remote`                      | `origin`                                | The name of the registered remote used for fetch, pull, and push. A URL or a value in the form of an option cannot be specified.                                                             |
| `fetch_timeout_seconds`       | `600`                                   | The time limit, in seconds, of one Git command (push included) that communicates with the remote while the dedicated branches are merged or recorded to. Specify an integer from 1 to 86400. |
| `branches.register.branch`    | `project/<project-id>/sync/register`    | The name of the Git branch that records the tickets and events of the register (under `project_register_path`).                                                                              |
| `branches.exec-events.branch` | `project/<project-id>/sync/exec-events` | The name of the Git branch that records the execution events of the schedule (under `execution_path/exec/events/`).                                                                          |
| `branches.routine.branch`     | `project/<project-id>/sync/routine`     | The name of the branch for leases, which is not integrated. Daily reports are sent to a separate branch whose name is this name with `-reports` appended.                                    |

```json
{
  "sync": {
    "enabled": true,
    "remote": "origin",
    "fetch_timeout_seconds": 600,
    "branches": {
      "register": { "branch": "project/prj-0001/sync/register" },
      "exec-events": { "branch": "project/prj-0001/sync/exec-events" },
      "routine": { "branch": "project/prj-0001/sync/routine" }
    }
  }
}
```

`branches` and the kinds in it can be omitted, and an omitted kind uses the default name. The same branch cannot be specified for two kinds. The only kinds that can be written in `branches` are `register`, `exec-events`, and `routine`.

When merging the dedicated branches (`register branch-merge`, and the automatic merge at the start of exec and during integration) or recording to them (`--commit`, the events of the schedule, `register branch-push` and `branch-refresh`, and the leases and reports of routines) reaches `fetch_timeout_seconds`, Git and its child processes are stopped, and the operation fails with the number of seconds and the setting key. The time of a push includes the pre-push hook. For what to do after a push was stopped, see “Recovering from synchronization failures” in the [[specdojo:register-operation-guide|Register Operation Guide]]. A run without a terminal (cron, CI, in the background, and so on) asks for authentication input neither on the terminal nor in an input window (the program of `GIT_ASKPASS`, `core.askPass`, or `SSH_ASKPASS`), and fails with a message that authentication is needed. Prepare authentication that needs no input, such as a credential helper or ssh-agent. When you run it in the foreground of a terminal, you can answer the prompts of Git and ssh as usual. When the environment variable `CI` is set, no input is requested even if there is a terminal.

When enabled, this synchronization destination takes priority over `integration_branch`. Filing via `external_projects` also follows the settings of the CLI and project of the other side. Update the other side to v0.10.0 or later as well. Register operations without `--commit` write to the current worktree, and `--dry-run --commit` does not synchronize.

The scope of synchronization is `project_register_path` for register, `execution_path/exec/events/` for exec-events, and `execution_path/reports/` for the report branch of routine (`<branches.routine.branch>-reports`). `register branch-merge`, `branch-push|branch-refresh --sync routine`, and the guard handle the report branch. `branches.routine.branch` itself is a location to which only the markers for acquiring and completing leases (`execution_path/routines/leases/`) are newly sent, and it is not merged into the integration branch. The existing routine branch continues to be used as the location of leases, and the report branch is created separately from the integration branch, so old lease commits that have not been integrated do not enter the integrated history either.

Whether each routine competes for a lease is selected with `policy.lease` in the definition (default `true`). With `false`, there are no commits or pushes of leases. The execution and review records of Jobs, the records of the watch, and the failure records of routines are saved locally and are not put in Git. Reports on shared state are put together with `routine publish` into one commit per UTC date. The reports of the watch, `night-orchestrator`, and `trace stale` are reports on local state, and are excluded with `.gitignore` and not published. A copy identical to what has been published is cleaned up when the reports are merged, and when there is a conflict with an unpublished copy, merging the reports is deferred. See `routine` in the [[specdojo:command-reference-exec|CLI Command Reference (exec)]] for details and the introduction steps.

An existing dedicated worktree is reused; if there is none, it is created under `<worktree_base>/.sync/` (under `sync_worktree_root` of the local settings if that is set). There is one lock per branch, and only fetching in the original worktree and creating branches and worktrees are serialized with a common lock. Keep the settings and paths in a state in which they can also be resolved on the dedicated branches. Reading the events of the schedule updates the exec-events branch, so communication is necessary. Follow the [[specdojo:register-operation-guide|Register Operation Guide]] for the initial creation and recovery of the register and events.

### 4.2. Abolition of `register_sync`

`projects.<project-id>.register_sync` is the form before `sync`, and synchronized the recording in the register and the execution events of the schedule to one dedicated branch. It was abolished in 0.19.0, and whether it is written in the shared settings or the local settings, loading the settings stops with an error. The error shows how to write the `sync` that replaces it and where the migration steps are. `doctor` and `notice list` display the cause and how to fix it even when the settings have an error.

0.19.0 does not read the old branch (default `project/<project-id>/register`). So that unpublished or unintegrated records are not lost, finish the move while on 0.18.x, and then update. The steps are in “Moving the dedicated branch from `register_sync` to `sync`” in the [[specdojo:register-operation-guide|Register Operation Guide]]. Register tickets and events written during the `register_sync` period can be read as they are.

### 4.3. Keys of `coordinator` and `coordinated_by`

`projects.<project-id>.coordinator` makes the project a coordinator project, and declares the projects that `coordinator collect` reads. `projects.<project-id>.coordinated_by` points to the coordinator from the managed side. For projects in the same repository, `config scaffold --coordinator` writes both declarations together. See the [[specdojo:coordinator-orchestrator-guide|Coordinator Orchestrator Design Guide]] for the design.

| Key                                  | Default value | Role                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------ | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `coordinator.manages`                | None          | The list of projects to manage (1 or more). A value is an ID in `projects` of the same repository or an alias in `external_projects`.                                                                                                                                                                                                      |
| `coordinator.limits.daily_autopilot` | `10`          | The limit for one day (a positive integer). It limits the number of items in one plan of `coordinator plan draft`, and the number of items to which `coordinator grant` grants autopilot that day across all managed projects.                                                                                                             |
| `coordinator.messages.enabled`       | `false`       | Experimental. Whether to use messages between the coordinator and the orchestrators of the projects it manages (a boolean).                                                                                                                                                                                                                |
| `coordinated_by.project`             | None          | The coordinator project. It is the project ID if it is in the same repository, and an alias in `external_projects` that points to the coordinator's repository if it is in another repository. The reference in `register update --approval-ref` is written with this value, and the plan it refers to is looked up from this declaration. |

```json
{
  "external_projects": {
    "prj-0002": { "path": "../specdojo-prj-0002", "project_id": "prj-0002" }
  },
  "projects": {
    "prj-0000": {
      "coordinator": {
        "manages": ["prj-0001", "prj-0002"],
        "limits": { "daily_autopilot": 10 }
      }
    },
    "prj-0001": { "coordinated_by": { "project": "prj-0000" } }
  }
}
```

Loading the settings raises an error, with the reason, for the following: in either setting, a value that is neither an ID in `projects` nor an alias in `external_projects`, or a value that points to the project itself; a duplicate of the same value in `manages`; a `daily_autopilot` that is not a positive integer; a `messages.enabled` that is not a boolean; and an unknown key. Before reading, `coordinator collect` resolves each value to `(project_id, repository)`, and refuses settings in which two values become the same key (e.g. an alias that points to the same repository with `path: "."`, and the ID of that project). Repositories are compared by the real path of the main working tree. Projects with the same ID in different repositories have different keys.

`coordinator.messages` is the setting of an experimental feature, and its name and behavior may change in the next version. When it is `true`, messages can be sent with `orchestrator message` (see the [[specdojo:command-reference-orchestrator|CLI Command Reference (Orchestrator)]]). `orchestrator brief` then returns the counts of messages, and `orchestrator attach` injects one line with the count of messages that arrived while the screen is waiting for input. Other commands behave as before. A version of `specdojo` that does not know this setting reports it as an unknown key, so before writing it, update `specdojo` to a supporting version in every repository that reads the coordinator's settings.

### 4.4. Keys of `evidence`

`projects.<project-id>.evidence.exclude` lists the locations of generated files, such as `dist`, that are not read when `evidence_refs` in the catalog points to a directory. They are left out of the hash of the basis in grade, `trace stale`, and `trace confirm`, and out of what `trace touched` covers.

```json
{
  "repos": [{ "name": "app1", "path": "../app1" }],
  "evidence": { "exclude": ["dist", "app1:packages/ui/dist"] }
}
```

- A value is a path written in the same way as `evidence_refs[].path`: relative to the root for the project repository, and `<repo>:<path>` for a declared repository. It is not affected by `base_path`. Only the written path and what is under it are excluded, and directories with the same name in other places are not. Globs cannot be used.
- By default nothing is excluded (`dist` is also read). Directories named `node_modules`, `.git`, or `generated` are always excluded, regardless of this setting.
- When the basis points directly to an excluded location itself, or to a file or directory in it, it is not excluded.
- When you add or change this setting, the hash changes for each directory basis whose excluded range changed, and its document appears in the list of `trace stale` even if the implementation is the same. See “trace stale / trace confirm” in the [[specdojo:command-reference-deliverables|CLI Command Reference (Deliverables and Planning)]] for how to record the baseline again.
- Loading the settings raises an error for an unknown key, a value that is not an array, a path that is empty, absolute, or goes outside the repository, the root of a repository, the name of an undeclared repository, a glob (`*` or `?`), and a duplicate of the same path. The setting cannot be written in the local settings, so that the hash does not differ between environments.

### 4.5. Keys of `finalize`

`projects.<project-id>.finalize.require_approval` chooses whether the completion of a human finalize task (`execution: human` with `approach` `finalize` or `bootstrap-finalize`) is recorded only when the finalization decision in its finalize result is read as an approval.

```json
{
  "finalize": { "require_approval": true }
}
```

| State of the finalize result                       | Default (`false`)                     | `true`   |
| -------------------------------------------------- | ------------------------------------- | -------- |
| The decision is an approval                        | Completion is recorded                | The same |
| The decision is a send back                        | Stops                                 | The same |
| The decision is a word that is not read            | Completion is recorded with a warning | Stops    |
| The decision is not filled in (still the template) | Completion is recorded with a warning | Stops    |
| There is no result                                 | Completion is recorded with a warning | Stops    |

- When it stops, `exec complete` does not record completion, shows the reason and how to correct it, and ends with exit code 1. It does not record completion with `--force` either.
- The words read as an approval or a send back follow “Body” in the [[specdojo:exec-human-finalize-standard|Human Finalize Execution Standard]].
- This setting does not change the completion of tasks that are not a human finalize.
- The default is `false` so that the flow does not change for projects that have recorded completion without writing a finalize result. Set `true` in a project that must not complete without a record of approval, such as one with important deliverables of a company or a public body.
- Loading the settings raises an error for a value other than `true` or `false` and for an unknown key. The setting cannot be written in the local settings, so that the decision does not differ between environments.

## 5. Keys of `run`

Specify these in `projects.<project-id>.run`. These paths are not affected by `base_path`, and are based on the repository root.

| Key                           | Default value  | Role and where it is used                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `exec_defaults`               | None           | The exec defaults file, which defines providers, permissions, retries, and so on. `exec run`, which starts agents, refers to it.                                                                                                                                                                                                                                                                                                                        |
| `agent_config`                | None           | The old key for `exec_defaults`. Use it only for compatibility, and use `exec_defaults` in new settings.                                                                                                                                                                                                                                                                                                                                                |
| `parent_validations`          | `[]`           | The validations of the parent runner to add only for this project. They are added after `pipeline.parent_validations` of `exec_defaults`, in the specified order.                                                                                                                                                                                                                                                                                       |
| `parent_validations_exclude`  | `[]`           | The pairs of ID and execution location to exclude from the shared `pipeline.parent_validations`. After the exclusion, `parent_validations` is appended.                                                                                                                                                                                                                                                                                                 |
| `worktree_base`               | `../worktrees` | The parent of the worktrees that `exec run --worktree` / `--auto` and `exec trial` create. Specify a location outside the repository. The dedicated worktrees of the synchronization branches are also placed under its `.sync/` by default.                                                                                                                                                                                                            |
| `inherit_linked_dependencies` | `true`         | Dependencies that are symlinks or junctions in the main working tree, because of npm link or the like, are carried over to the worktree after `npm ci`, as a copy of the whole set of files that the link target would publish. With `false`, they stay as the published versions in the lock. See the [[specdojo:exec-worktree-guide\|exec worktree Operation Guide]] for details.                                                                     |
| `register_date_timezone`      | `UTC`          | The IANA time zone name used to convert the registration date and completion date of the register from date-times to calendar dates. An example is `Asia/Tokyo`. `init` and `config init` write the time zone of the environment that runs them for a new project (not when it is UTC or cannot be read). To add it to existing settings, see “Status transitions and commands” in the [[specdojo:register-operation-guide\|Register Operation Guide]]. |
| `log_retention_days`          | `7`            | The number of days to keep the run logs and metrics on this machine after an item is closed. Specify an integer of 0 or more, or `false` to keep them. See “Removing logs and metrics of closed items” in the [[specdojo:plan-result-lifecycle-guide\|plan/result Lifecycle Guide]] for details.                                                                                                                                                        |

In the `exec_defaults` file, `providers.<provider>.agent_timeout_seconds` for each provider sets the time limit (in seconds) for one start of the agent's CLI. If it is not specified, there is no limit. When the limit is reached, the runner stops the process group of the CLI with SIGTERM, and with SIGKILL 10 seconds later, blocks the run, and leaves this key in the reason. See “exec-defaults” in the [[specdojo:exec-config-guide|exec Configuration Guide]] for how to write it and how it behaves.

On Windows, the agent commands, such as `command_template` in `exec_defaults`, run with `bash.exe` of Git for Windows. Specify the location of `bash.exe` as an absolute path not in a settings file but in the environment variable `SPECDOJO_GIT_BASH`. If it is not specified, it is searched for from the location of `git` and the default installation locations. See “Startup on Windows” in the [[specdojo:exec-config-guide|exec Configuration Guide]] for details.

As in the shared defaults, an element of `parent_validations` is a validation ID or `{ "id": "<id>", "repo": "<repo>" }`. You can add validations only to a project that has product repositories, without duplicating the shared defaults. For example, the settings to check the types and lint of `specdojo-lp` only in `prj-0002` are as follows.

```json
{
  "projects": {
    "prj-0002": {
      "repos": [{ "name": "specdojo-lp", "path": "../specdojo-lp" }],
      "run": {
        "exec_defaults": ".specdojo/exec-defaults.yaml",
        "parent_validations": [
          { "id": "typecheck", "repo": "specdojo-lp" },
          { "id": "lint-ts", "repo": "specdojo-lp" }
        ]
      }
    }
  }
}
```

When no exclusion is specified, the effective list is in the order “`pipeline.parent_validations` of the shared defaults → `run.parent_validations` of the project”. When the same pair of ID and execution location is in both, it is a duplicate and causes an error before the agent is started. Only the shared defaults apply to a project that omits both additions and exclusions, so other projects without `repos` are not affected by the additional validations for product repositories. See the [[specdojo:exec-config-guide|exec Configuration Guide]] for the allowed IDs, and the [[specdojo:exec-outcome-guide|exec Outcome Guide]] for the recording of the results.

To reduce the shared validations, specify `run.parent_validations_exclude`. The form of an element is the same as in `parent_validations`. The effective list is in the order “exclude from the shared `pipeline.parent_validations` → append `run.parent_validations`”, and keeps the order of what remains of the shared list and of what is appended. A project that omits the exclusion or sets it to `[]` is as before. Other settings in the shared defaults and the validations of other projects do not change.

For example, when the shared list is `lint-fm`, `lint-md`, `lint-ts`, `typecheck`, `test-unit`, `test-integration`, and `validate-schema`, writing `run` of `prj-0002` as follows makes only `lint-fm` and `lint-md`, plus `typecheck` of `specdojo-lp`, effective. `repos` uses the same declaration as in the example above.

```json
{
  "exec_defaults": ".specdojo/exec-defaults.yaml",
  "parent_validations_exclude": [
    "lint-ts",
    "typecheck",
    "test-unit",
    "test-integration",
    "validate-schema"
  ],
  "parent_validations": [{ "id": "typecheck", "repo": "specdojo-lp" }]
}
```

Specifying only an ID in the exclusion is the same as `{ "id": "<id>", "repo": "project" }`, and does not match a validation with the same ID for another repository. An unknown ID, an invalid element, the exclusion of a pair of ID and execution location that does not exist in the shared list, and a duplicate pair within the exclusion list or within the final list cause a settings error before the agent is started. The shared list before the exclusion is itself also validated. The exclusion does not apply to what the project adds, and you can put an excluded pair back at the end with `parent_validations`. Validations newly added to the shared defaults are inherited unless they are specified in the exclusion.

`config init` writes explicitly in `worktree_base` not the general default `../worktrees` but `../<repository-name>-worktrees`, made from the directory name of the repository in which it was run. For example, when run in `app1-specdojo/`, it is `../app1-specdojo-worktrees`.

`config init` also derives, from the configured locations, the lines of `.gitignore` that exclude generated files. The default lines are `node_modules/`, `.specdojo/doc-index.json`, `docs/**/generated/*`, `!docs/**/generated/.gitkeep`, `docs/**/execution/exec/.locks/`, `docs/**/execution/runs/**/*.log`, and others. The lines for secrets and local settings are also added (see [[specdojo:command-reference-setup|CLI Command Reference (setup and settings)]]). When `base_path` is outside `docs/`, lines such as `<base_path>/**/generated/*` are added; when there is no `base_path`, the lines derived from each path setting are added. Paths that point outside the repository are not targets. When you run `config init` again after changing the locations, only the missing lines are appended.

## 6. Keys of `repos`

`projects.<project-id>.repos` declares, as an array, the product repositories that are separate from the project repository. Do not declare the project repository itself. A project that omits the key (or has an empty array) handles only the one project repository, as before.

| Key                        | Required | Default value                           | Role and where it is used                                                                                                                                                                                              |
| -------------------------- | -------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`                     | Required | None                                    | The repository name used as a prefix in `targets` and `paths`. Use only `[a-z0-9-]`, and make it unique within the project. `project` is a reserved name and cannot be used.                                           |
| `path`                     | Required | None                                    | The root of the repository. Write it as a relative path from the SpecDojo root. When it is used, it must be a directory that actually exists.                                                                          |
| `integration_branch`       | Optional | The current branch of that repository   | The branch into which exec integrates changes. The exec branch is also created from the tip of this branch.                                                                                                            |
| `preview_branch`           | Optional | None                                    | The branch for publication (e.g. `site/next`) to which `guarded-push --repo` may send the tip of the integration branch by fast-forward only.                                                                          |
| `integration_strategy`     | Optional | `merge`                                 | `merge` integrates with a merge commit, and `ff` by fast-forward only. `branch-only` keeps the work branch and passes it to PR review on the product side.                                                             |
| `branch_template`          | Optional | `feature/{topic}`                       | The name of the work branch of the product. Include `{id}` or `{topic}`.                                                                                                                                               |
| `setup`                    | Optional | Both `true`                             | Whether to do the preparation when the worktree is created. Specify `install` (installing dependencies) and `build` (building generated files) with boolean values.                                                    |
| `private`                  | Optional | `false`                                 | Declares that the repository is not public. If `true`, exec does not leave its content in the execution records. See “Declaring a private repository” for the scope.                                                   |
| `commit_types`             | Optional | None                                    | The mapping, specific to this repository, from register item types to Conventional Commits types. It takes priority over what the project specifies.                                                                   |
| `commit_subject_template`  | Optional | `{type}({scope}): {title}`              | Specifies the first line of the commits that exec of register adds to the product.                                                                                                                                     |
| `commit_subject_source`    | Optional | `change`                                | The text put in `{title}` of the first line of a commit. `change` uses the summary of the run's change that the executor reported, and `item` uses the title of the item.                                              |
| `merge_message_template`   | Optional | `Merge branch '{branch}' into {target}` | Specifies the message of the merge commits that exec of register adds to the product. You can also specify a body with line breaks.                                                                                    |
| `commit_body`              | Optional | `true`                                  | The reason and key points of the change that the executor reported are put in the body of the commits that exec of register adds to the product. If `false`, they are not.                                             |
| `commit_body_instructions` | Optional | None                                    | The rules for the language and writing style of the body. A language named here is used for the subject too. They are added to the instructions to the executor. It cannot be specified when `commit_body` is `false`. |
| `rerun_commit`             | Optional | `numbered`                              | The form of the commit when the same item is run again. `numbered` adds a new commit, with `(run N)` when its first line would repeat an earlier one, and `fixup` makes it a `fixup!` commit.                          |

In a worktree execution of register, `exec run --integration-branch <repo>=<branch>` can override `integration_branch` for each run. The priority of the integration destination is “what the run specifies → `repos[].integration_branch` → the current branch of that repository”. The integration destination is recorded at the start of the run, so changing `integration_branch` or the current branch during execution does not change the integration destination of that run. See [[specdojo:command-reference-exec]] for how to specify it, the check of the local branch, and the handling in parallel execution and on resumption.

`preview_branch` declares a branch that publishes the content of the integration branch as is, such as the development version of the documentation site. Only in a repository that declares it does `specdojo guarded-push --repo <name> --branch <preview_branch>` send the tip of the integration branch (`integration_branch`, or `develop` when omitted). See `guarded-push` in [[specdojo:command-reference-orchestrator]] for how it is sent and displayed. The following cannot be declared: the same name as the integration branch; `main`, `master`, `develop`, and `HEAD`; names that start with `main/`, `master/`, `develop/`, `release/`, `exec/`, `feature/`, `hotfix/`, `project/`, `refs/`, or `tags/`; and names that are invalid as Git branch names.

`commit_types` overrides the default commit type for each item type. The values are the same 11 kinds as `commit_type` of a ticket (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `build`, `ci`, `style`, and `revert`). An empty string or a value outside the list causes an error when the settings are loaded. Keys that are not specified are resolved in the order “`commit_type` of the ticket → `repos[].commit_types` → `projects.<project-id>.commit_types` → default mapping”. `commit_scope` is used only when it is specified in the ticket.

In the default mapping, `issue` is `fix`; `todo`, `change-request`, and `epic` are `feat`; and `decision`, `note`, `handoff`, `question`, and `risk` are `docs`. An unknown type falls back to `chore`. For example, when you set `"commit_types": { "todo": "chore", "issue": "fix" }` in the project and `"commit_types": { "todo": "docs" }` in a repo for documents, a todo in that repo is `docs` and a todo in other repos is `chore`. If you specify `commit_type` explicitly in a ticket, it takes priority over the settings.

`commit_subject_template` and `merge_message_template` can be specified independently for each product repository. Without the settings, the first line of a commit has the Conventional Commits form, such as `feat: add a feature`, and a merge commit has Git's standard `Merge branch '<work branch>' into <integration destination>`. They do not apply to records such as start, review, wait, and merge in the repository of SpecDojo records.

To restore the earlier defaults of the work branch, commits, and merge commits (`exec/<project-id>-<ID>` and `exec(register <ID>): <title>`, without a body), add the following 5 settings to the element of `repos`.

```json
{
  "branch_template": "exec/{project}-{id}",
  "commit_subject_template": "exec(register {id}): {title}",
  "commit_subject_source": "item",
  "merge_message_template": "exec(register {id}): {title}",
  "commit_body": false
}
```

The following 8 variables can be used. An unknown variable, an unmatched curly brace, or a template with only whitespace is a settings error. Curly braces in a value are not expanded again.

| Variable    | Value                                                                                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `{id}`      | The ID of the register item (e.g. `PJR-AB12`)                                                                                                                                              |
| `{project}` | The project ID (e.g. `prj-0001`)                                                                                                                                                           |
| `{topic}`   | The topic part of the ticket file name `pjr-ab12-<topic>.md`. If there is no ticket path, the item ID in lowercase                                                                         |
| `{type}`    | The commit type resolved in the priority order of ticket, repo, project, and default mapping                                                                                               |
| `{scope}`   | `commit_scope` of the ticket. An empty string if not specified                                                                                                                             |
| `{title}`   | In a commit, the summary of the change that the executor reported (`commit_subject_source`); in a merge, the title of the item. Whitespace such as line breaks is collapsed into one space |
| `{branch}`  | The actual name of the work branch of that product                                                                                                                                         |
| `{target}`  | The actual integration destination of that product, including the override by the run                                                                                                      |

When the scope of a commit or merge is empty, `({scope})` written in the template is removed together with the parentheses. For example, `{type}({scope}): {title}` becomes `feat: add a feature`. A commit template is made into one line by collapsing whitespace and line breaks into one space. A merge template keeps the line breaks of the body. For both, the first line is at most 100 characters as before (when it is longer, it is cut and ends with `…`). `Refs: <project-id>:<ID>` is added at the end of the body regardless of the settings. Even if the template itself has the same `Refs:` line, it is placed only once at the end.

When looking for the commits of the same item (counting re-runs, determining the language of the subject, `register log`, `register show`, and so on), the following three forms of `Refs:` are read.

| Form                                   | Example                          | Condition for counting it as your own item                        |
| -------------------------------------- | -------------------------------- | ----------------------------------------------------------------- |
| `<ID>`                                 | `Refs: PJR-AB12`                 | The ID is the same                                                |
| `<project-id>:<ID>`                    | `Refs: prj-0001:PJR-AB12`        | The project ID and the ID are the same                            |
| `<repository-value>/<project-id>:<ID>` | `Refs: a1b2c3/prj-0001:PJR-AB12` | In addition to the above, the value is the one of your repository |

The repository value is 6 alphanumeric characters that tell apart project repositories that use the same project ID. This version only reads the form with a value and does not write it. It learns its own value from the newest recording commit with a value (a recording of the register or of a run) on the local and remote-tracking branches of the project repository. When there is no such commit, no commit with a value is counted as your own item.

For `{title}` in a commit, the runner uses the summary of the run's change that the executor wrote for each repository it changed, in the `commit_subjects` field of its report (an array of `{"repo":"<name>","subject":"<subject>"}`). The runner adds the type and scope. When the same item is run again, the instructions to the executor include the earlier first lines and require it to write what differs from them.

The language of the subject and the body is decided for each repository in the following order. The runner writes the language to use in the instructions to the executor.

1. If `commit_body_instructions` names a language, that language is used for the subject too.
2. If more than half of the first lines of the recent commits in the history of the work worktree (up to 10) are in Japanese or in English, that language is used. These first lines are also passed to the executor as examples of the wording. Merges, SpecDojo's records, commits by bots, commits of the same item, and ones that are only `Initial commit` or a version number are excluded.
3. If there is no history, or neither language can be determined, `output_locale` is used. For a repository written in a language other than Japanese and English, name the language in `commit_body_instructions`.

The subject is handled as follows.

- The runner removes a repeated type prefix, prefixes such as `fixup!`, a register ID in brackets or at the start, `(run N)`, and a final period.
- The title of the item is used when there is no report, when it is empty or has several lines, when a register ID or a SpecDojo internal term remains, or when the first line would exceed 100 characters. The reason is recorded in `integrate.log` of the run and in the standard output, and the run does not stop. The check for internal terms covers only obvious ones such as `SpecDojo` and `plan.md`, and allows a term that the title of the item, or the first line of an existing commit (other than a merge) of the repository, has too. A register ID is not allowed even if the history has it.
- The instructions to the executor require the subject to start in the same way as the recent subjects of the repository, including upper or lower case. When the `commit-msg` hook still rejects the subject, the commit is retried once with the title of the item, and the reason is recorded in `integrate.log` and in the standard output. When the title of the item is rejected too, or another hook fails, the run stops without a retry.
- When the history of the work worktree has a commit (other than a merge) with the `Refs:` of the same item and the same first line, a space and `(run N)` (N is the sequence number from the second time on) are appended. When the title of the item is used, they are always appended if the item already has a commit. When the first line would exceed 100 characters, the subject side is cut and the number is kept.
- Commits on an earlier work branch that has not been put into the integration destination are not counted. The history that the commit joins does not have the same first line, and the number must not depend on which branches remain locally.
- For a repository that an executor resumed with `--resume` did not report, the report of an earlier attempt of the same run is used.
- This works in the same way when `commit_body` is `false`. A run that does not use the executor/reporter pipeline has no report, so the title of the item is used.
- When `commit_subject_source` is `item`, the executor is not asked for a subject, and the title of the item is always used. The same applies when `commit_subject_template` has no `{title}`.

This is an example of a `repos` element for integrating locally into develop with git-flow. The work branch (`feature/{topic}`) and the form of commits and merge commits stay at their defaults, and `ff` allows only a fast-forward.

```json
{
  "name": "app1",
  "path": "../app1",
  "integration_branch": "develop",
  "integration_strategy": "ff"
}
```

This is an example for keeping the work branch and passing it to PR review with GitHub flow. With `branch-only`, the runner does not create a merge commit, so `merge_message_template` is not used. The commit type and topic of the item are used in the name of the work branch.

```json
{
  "name": "app1",
  "path": "../app1",
  "integration_branch": "main",
  "integration_strategy": "branch-only",
  "branch_template": "{type}/{topic}",
  "commit_subject_template": "{type}: {title}"
}
```

In a repository where `commit_body` is not `false`, the reason and key points of the change, written for upstream readers, are put in the body of the commit. The executor writes the body for each repository it changed, in the `commit_bodies` field of its report (an array of `{"repo":"<name>","body":"<body>"}`). The runner places the body between the first line and the `Refs:` line, and does not put it in merge commits. The form is the same regardless of the integration method (`merge`, `ff`, or `branch-only`).

```text
fix: handle date boundaries correctly

Aggregation across the end of a month missed the first day of the next month,
so the comparison at the end point was changed to “less than or equal to”.

Refs: prj-0001:PJR-AB12
```

- The instructions to the executor pass the same rules as the skill `specdojo-commit-message` gives for product repositories. Add the language and writing style of a repository with `commit_body_instructions`, which take precedence (e.g. `"Write the body in English."`).
- The runner removes the runner's record lines from the body (lines that start with `Refs:`, `Register-Event:`, `Integrated-Exec-Commit:`, or `Folded-Exec-Commits:`). Lines that start with `Transition:`, `Status:`, `Reason:`, `Executor:`, or `Reporter:` keep their content and become list items. These words in the middle of a sentence are not changed, and wrapping never puts them at the start of a line.
- The runner tidies trailing whitespace and consecutive blank lines, and wraps lines to at most 100 characters (`body-max-line-length` of commitlint). With any setting, exactly one `Refs: <project-id>:<item-id>` line remains, at the end.
- The commits of a repository for which the executor did not write a body, of a repository where `commit_body` is `false`, and of a run that does not use the executor/reporter pipeline have only the first line and the `Refs:` line.

In a repository where `rerun_commit` is `fixup`, the first line of the commit when the same item is run again is `fixup! <first line of the first commit of the same item>`. Before the PR, you can squash it into the first commit with `git rebase -i --autosquash`. The runner does not rewrite the history of the integration destination. A form that squashes into the previous commit (amends it) is not provided. A subject reported in the re-run is not used.

- The first commit is the oldest of the commits in the history of the work worktree that are not merges, have the `Refs:` of the same item, and have a first line that does not start with `fixup!`. The first line of a `fixup!` commit is not cut even when it exceeds 100 characters, so that autosquash can find the match.
- The body (`commit_body`) and the `Refs:` line are included in the same form as with `numbered`. Re-runs are also counted in the same way, and `fixup!` commits are counted as commits of the same item. `fixup` in autosquash keeps only the message of the commit into which it is squashed, so the commit after squashing keeps the body and the `Refs:` line of the first commit, and the body of the `fixup!` commit does not remain.
- When the first commit is not found (for example, when only `fixup!` commits remain), the commit is made in the `numbered` form, and the reason is recorded in `integrate.log` of the run and in the standard output.
- The combinations with the integration methods are as follows. With `ff`, the `fixup!` commits line up directly on the integration destination; with `merge`, they line up between the merge commits of each integration. In both cases, rebasing without `--rebase-merges` removes the merge commits, puts the commits back in a straight line, and squashes the `fixup!` commits into the first commit. Commits resumed on a work branch kept by `branch-only` can be squashed in the same way. A run newly started without putting the kept work branch into the integration destination uses the form of the first time, because the previous commits cannot be seen from the integration destination.

This is an example of the steps for squashing before a PR. `<base>` is the integration destination of the PR (e.g. `upstream/main`).

```sh
git switch -c pr/<topic> develop
git rebase -i --autosquash <base>
```

With `git config rebase.autoSquash true`, you can omit `--autosquash`. Do not rewrite `develop`, the integration destination, itself; squash on the branch for the PR.

The variables for `branch_template` are the 6 variables `{project}`, `{id}`, `{topic}`, `{type}`, `{scope}`, and `{title}` in the table above. `{branch}` and `{target}` cannot be used. A value that includes neither `{id}` nor `{topic}`, an unknown variable, an invalid curly brace, and a value that includes characters that cannot be used in a Git branch name, such as a space or `..`, are settings errors. The name after expansion is also validated with Git at the start, and the run stops if it has become invalid because of an empty scope or a title that includes spaces. Names are not corrected automatically or given sequence numbers. For tasks other than register, `{topic}` is the task ID in lowercase, `{title}` is the task ID, `{type}` is `feat`, and `{scope}` is an empty string. For an item with an empty title, `{title}` is the ID of the item.

Only for `feature/{topic}`, which is used when `branch_template` is not specified, the characters of the topic that cannot be used in a branch name are replaced with `-`, and the ID in lowercase is used when the topic becomes empty. So a ticket without a topic and a schedule task also get a valid name such as `feature/pjr-ab12`.

The priority of names is: the runner's record on resumption → `exec run --branch <repo>=<name>` → `branch_template` → the default value. When the name is the same as in the record of another item or as an existing branch outside this management, such as a branch created by hand, the run stops before the start of register, with guidance to change the topic, use `--branch`, or set `branch_template`. When the same item is resumed, the recorded name is used even if the settings, the topic, or the default value have changed, and a different `--branch` is refused. A run started with a version whose default value was `exec/{project}-{id}` also keeps using its `exec/` name on resumption. `exec/{project}-{id}` in the SpecDojo repository for recording does not change.

The record of the correspondence is placed in `specdojo/product-branches/` of the Git common administrative directory of each product, and holds the qualified ID of the item, the branch name, and the starting commit. It is shared by all worktrees and projects, and a name is reserved by creating the record exclusively. Resumption and cleanup refer to this record, and work with names that do not start with `exec/` too. Only when there is no record because the run is old is the conventional name searched for, for compatibility.

`ff` advances the integration destination to the tip of the work branch, and does not create a merge commit. When the integration destination is not an ancestor of the work branch, the run shows the reason and stops before integrating any repository. The ancestor relationship is also checked immediately before the integration, and an integration destination that is not checked out is updated by compare-and-swap. On resumption too, the integration destination is not automatically merged into an `ff` worktree, and no rebase is done. The user cleans up the history and then resumes the same run. The default behavior of `merge` does not change.

For a repository that requires PR review, such as with GitHub flow, specify `"integration_strategy": "branch-only"`. `integration_branch` is the base from which the exec branch is created, and indicates the integration destination for creating the PR on the product side. The runner does not merge into the integration destination, and does not push or create a PR (including with `gh`). When the commit in the product and the recording in the project succeed, the project side moves on to `review` as usual, and leaves `branch-only` (not integrated), the exec branch name, and the trace key in the result. It does not mean that the review or release on the product side has been completed.

After success, all worktrees are removed, and only the `branch-only` exec branch is kept. The user pushes that branch with the necessary approval, and creates a PR by the procedure of the product side. So that it can be traced even with a squash merge, keep `Refs: <project-id>:<item-id>` in the commit message. On failure, the worktree and branch are kept and the run is resumed with `--resume`; the integration destination is not automatically brought into the `branch-only` worktree. When the same item is newly run, the run stops if there is a kept branch, so either resume the existing run, or finish the work on the product side, move aside or delete the branch, and then run. `exec worktree prune` does not delete branches that have not been integrated.

```json
{
  "base_path": "docs/ja/projects/prj-0001",
  "project_register_path": "controls/project-register",
  "repos": [
    {
      "name": "app1",
      "path": "../app1",
      "integration_branch": "main",
      "integration_strategy": "branch-only",
      "setup": { "install": true, "build": false }
    }
  ]
}
```

In `targets` (ticket and job), `paths` (job), and `base_path`, `path`, and `evidence_refs[].path` of the deliverable catalog, specify a path in a product repository with `<repo>:<path>` (e.g. `app1:src/auth/token.ts`). All of them go through the same resolution (`src/shared/repo-resolver.ts`), and values are distinguished by the following rules.

- If the prefix before `:` is a declared repository name, the value is treated as a relative path from the root of that repository. An empty path, an absolute path, and a path that goes outside the repository (one that includes `..`, or one that points outside the repository through a symlink) are errors.
- Other values are as before. In `targets` they are treated as doc ids (e.g. `prj-0001:pjr-index`, `ifx-cmd`), and in `paths` as paths in the project repository.
- `base_path`, `path`, and `evidence_refs[].path` of the catalog are not places to write doc ids, so writing an undeclared repository name (a prefix of `[a-z0-9-]`) as `<name>:` causes an error in `catalog validate`.
- A relative `base_path` or `path` under a `base_path` of `<repo>:` in the catalog is resolved within the same repository. A value that starts with `/` goes back to the root of the project repository, as before.
- The checks on whether `evidence_refs[].path` exists and whether it is a file with only re-exports are done in the declared repository.
- The doc ids of documents in product repositories do not go into `.specdojo/doc-index.json`. `index lookup` and doc-id `targets` of exec look for an id that is not in the index of the project in `docs/` of the declared repositories, and resolve it to `<repo>:<path>`. `<repo>:<id>` looks only in that repository. An id in the index of the project gives priority to the project side. When an unqualified id is in 2 or more repositories, it is treated as ambiguous and causes an error (in exec, the scope of changes is treated as unknown), with a request to write it as `<repo>:<id>`. The same rules apply to wikilinks on the documentation site (see “Including documents in the documentation site”).
- When a deliverable in the catalog is resolved to `<repo>:<path>`, `targets` in the exec plan and result of the schedule task becomes that `<repo>:<path>`. The commit is made in the task worktree of that repository, and changes in the evidence are also recorded with the same `<repo>:<path>`. The plan and result are placed in `execution_path` of the project repository.
- The catalog search of `grade list` and `grade run` reads the deliverables of a declared repository in that repository. The evaluation results (findings and the latest grade) are saved in `<execution_path>/grade/results/<repo>/` of the project, and nothing is written to the declared repository. Deliverables of a repository that is not at hand are not dropped from the search; they cause an error.

Resolution returns the identification of the repository (the project repository, `repos`, or `external_projects`), the version to refer to (the task worktree of the running exec, or the working tree of the integration destination itself), and the read/write permission (only read, or may be changed by exec). References from the catalog, wikilinks, and `evidence_refs` are only read, and do not change another checkout. What exec may change is only the project repository and the declared repositories included in the worktree of the running task (in an execution without a worktree, the repositories themselves). `external_projects` is always only read.

When a repository is not at hand (it has not been cloned, or `path` is wrong), an operation that reads or checks a file in it raises an error that shows the repository name and the resolved location. In `evidence_refs`, it is reported as “not at hand”, separately from “the path does not exist”. This is because letting a reference that cannot be checked pass would overlook evidence that does not point to an implementation. Loading the settings and operations that do not use that repository are not stopped.

`install` in `setup` is `npm ci` for each tracked `package-lock.json`, and `build` is `specdojo build` when the repository has `.specdojo/specdojo.config.json`. In a repository without these targets, nothing is run even with `true`.

In a project that declares `repos`, `exec run --worktree` and `exec worktree prepare` create the following worktrees for each task. A project without the declaration creates only one, directly at `<worktree_base>/<task-id>/`, as before.

- `<worktree_base>/<task-id>/project/`: The worktree of the project repository. It becomes the working directory (`cwd`) of the agent. This is why `project` is a reserved name.
- `<worktree_base>/<task-id>/<name>/`: The worktree of each declared repository. The exec branch is created from the tip of the integration destination, resolved in the order of `--integration-branch` of the run, `integration_branch`, and the current branch.

The absolute path of each worktree is passed to the agent in the following environment variables.

| Environment variable    | Value                                                                       |
| ----------------------- | --------------------------------------------------------------------------- |
| `SPECDOJO_REPO_PROJECT` | The worktree of the project repository                                      |
| `SPECDOJO_REPO_<NAME>`  | The worktree of `<name>`. `<NAME>` is in uppercase, with `-` changed to `_` |
| `SPECDOJO_REPO_NAMES`   | The declared repository names, separated by commas in the declared order    |

The runner appends to the startup command of the agent, for each provider, the write permission for the product worktrees. You do not need to change `command_template` in `exec-defaults.yaml`.

| provider      | Arguments appended                                                   | Constraints                                                                                                                                         |
| ------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `claude`      | `--add-dir <path>...` and `--allowedTools 'Edit(//<path>/**)'...`    | The `Edit` permission in the settings for each mode is relative to the working directory, so the permission for absolute paths is passed separately |
| `codex`       | `--add-dir <path>` (as many as the number of repositories)           | It is added to the write roots of `--sandbox workspace-write`. `.git` stays read-only because of the specification of codex                         |
| `antigravity` | `--add-dir <path>` and a single `--settings` JSON                    | `agent launch` generates it from the role and the declared worktrees. For review / report, it refuses writing and command / MCP.                    |
| `copilot`     | `--add-dir <path>` (as many as the number of repositories)           | Writing follows `--allow-tool write` in the template                                                                                                |
| `opencode`    | None (`OPENCODE_CONFIG_CONTENT` is added before the startup command) | Permitted with the inline config described below. If `command_template` has no `--agent <name>`, it stops before the start                          |

OpenCode has no startup argument for specifying additional roots, so with `OPENCODE_CONFIG_CONTENT` the runner replaces `permission.external_directory` of the agent selected by `--agent` in the startup command with “deny everything, and allow only the product worktrees”, and adds `permission.edit` for the same worktrees to what is allowed. `external_directory` is matched by absolute path (`<path>/**`), and `edit` by the relative path from the working directory (the worktree of the project) (`../<name>/**`), so each is passed in its own form. The inline config is read after the frontmatter of the agent definition, so it is not overridden. Other fields of an inherited `OPENCODE_CONFIG_CONTENT` are kept.

For the interactive orchestrator, `specdojo orchestrator launch` reads the same `repos` and permits the roots of the product repositories themselves. Claude Code, Codex, and GitHub Copilot follow the same argument rules as in the table above. For OpenCode, in the same form as exec, the inline config at startup replaces `permission.external_directory` of the selected agent with “deny everything, and allow only the declared roots”, and permits `permission.edit` for the declared roots by the relative path from the place of startup. This setting applies only to the process of the orchestrator, and does not rewrite the agent definition or the user's configuration files. In a project that omits `repos`, no additional arguments or settings are passed.

The checks on protected settings (such as `package.json` and CI settings) and on the Git state (HEAD, local config, branches, tags, stash, hooks, and global config) before and after agent execution are also done on the product worktrees with the same list. Changed files in the evidence are recorded as `<name>:<path>` for the product side.

In the integration stage of `exec run --worktree`, the runner commits the changes of the product repositories for each repository, processes the products in the declared order by their configured method, and finally integrates the project. See “Worktrees and integration order for multiple repositories” and “Failure and resumption of multi-repository integration” in the [[specdojo:multi-repository-guide|Multi-Repository Operation Guide]] for the order of integration, the partial state on failure, and resumption. `exec worktree commit` does not integrate the product side, so for a task that has uncommitted changes in a product worktree or commits remaining on its exec branch, it stops before the commit on the project side. Removal is done all together after confirming that the worktrees of all repositories can be removed.

When the settings are read inside an exec worktree (such as when an agent runs `specdojo` in the worktree), the location is resolved to `<worktree_base>/<task-id>/<name>/` of the same task instead of `path`.

In a project that declares `repos`, running `specdojo config scaffold --workspace` generates a VS Code multi-root workspace (`<project-id>.code-workspace`) in the repository root. The project repository (`.`) and each declared product repository (`repos[].path`) are listed in `folders` of the workspace in the declared order, and in VS Code you can operate both repositories at the same time from one window. An existing workspace file is not overwritten unless you add `--force`.

When the settings are loaded, the following mistakes raise an error that shows the target (`projects.<project-id>.repos[<n>]`) and the cause. Mistakes are displayed together for all projects.

- `name` includes characters other than `[a-z0-9-]`, or is duplicated within the same project.
- `name` is the same as one of the project IDs. This is because it would become impossible to tell whether `<name>:<...>` is a doc id or a path in a repository.
- `name` is the reserved name `project`. This is because it would be the same as the directory name of the worktree of the project repository.
- `path` is empty, is an absolute path, or points to something that is not a directory, such as an existing file.
- There is a key that is not in the declaration, `integration_branch` is an empty string, `integration_strategy` is something other than `merge` / `branch-only` / `ff`, or a value of `setup` is not a boolean.
- `preview_branch` is the same name as the integration branch, a reserved name, or invalid as a Git branch name.

A `path` where nothing has been placed yet does not stop loading the settings; a warning with the project ID, the repository name, the `path` in the settings, and the resolved location is output to the standard error. It is judged after the shared and local settings are combined, and the warning for the same declaration and resolved location is output only once within a process. Operations that do not use that repository, such as `exec validate --records-only`, can be run. Operations that use it, such as preparing and integrating worktrees and resolving `<repo>:<path>` to a real path, show the missing repository and the resolved location and stop.

The form of the settings can also be validated with `docs/specdojo/schemas/v1/specdojo-config.schema.yaml`. Duplicates between repository names and project IDs, and whether an existing `path` is a directory, cannot be expressed in the schema, so the validation when the CLI loads the settings is the authoritative source.

### 6.1. Including documents in the documentation site

`build` and `dev` of `@specdojo/docs-site` read `repos` of all projects, and include `docs/ja/product/` of the declared repositories at `/ja/product/<name>/`. The only keys used are `name` and `path`. See “Including documents of product repositories” in the [[specdojo:docs-editing-guide|Documentation Editing Guide]] for an example of checkout in CI and cautions on publication.

When the project of the current working tree has `coordinator.manages`, only `dev` also includes the documents of the managed projects at `/ja/projects/<value in manages>/`, and the documents of the `repos` of each of them at `/ja/product/<name>/`. The project is selected in the order of the environment variable `SPECDOJO_PROJECT`, the name of the branch, and `current_project`. `build` and `dev --without-managed-projects` do not include the documents of the managed projects, or the documents of `repos` that only those projects use. When the environment variable `SPECDOJO_DOCS_SCOPE` is `projects`, `dev` does not include these documents either. Nothing changes in a project without the declaration of a coordinator. See “Viewing the documents of the managed projects together” in the [[specdojo:coordinator-orchestrator-guide|Coordinator Orchestrator Design Guide]] for where the documents are read from and the cautions.

- `path` is resolved by the same rules as in the CLI. Replacements and additions of `repos[]` in the local settings are reflected, and in the project worktree of a multi-repository exec, the neighboring `<worktree_base>/<task-id>/<name>/` is used.
- When several projects declare the same `name`, the declaration that comes first in the order of project IDs is used.
- The ids of the included documents are not put in `.specdojo/doc-index.json`; they are read at the build of the site from the frontmatter of the included Markdown. In addition to the id as declared, an id that does not include `:` can also be looked up with `<name>:<id>`. When the index of the project has the same id, the project side takes priority and a warning is output. When the same unqualified id is in 2 or more repositories, it is treated as ambiguous, is not looked up with the unqualified id, and a warning is output (it can be looked up with `<name>:<id>`).
- For a repository that has no `index.md` in `docs/ja/product/`, an entry page for the section is placed only in the tree for viewing.

In the following cases, a warning is output, that repository is skipped, and the build continues. Unlike the validation when the settings are loaded (described above), the documentation site does not stop even when some repositories have not been checked out.

- The repository that `path` points to, or its `docs/ja/product/`, does not exist.
- The repository of the project itself has `docs/ja/product/<name>/`. The documents on the project side take priority.
- `name` includes characters other than `[a-z0-9-]`.

When no project declares `repos`, the output of the site does not change.

### 6.2. Declaring a private repository

When the project repository is public and a product repository is not, write `private: true` in that repository. The execution records of exec stay on the side of the project repository, so without the declaration, the content of the files that an agent read appears in the records.

```json
"repos": [{ "name": "app1", "path": "../app1", "private": true }]
```

In the runs of a project that declares it, the following is omitted. Where something was omitted, a sentence remains that says it was omitted because of the `private` declaration.

| Target                                                                                                                                                            | How it is omitted                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| The output of agents (`executor.log`, the logs of the reporter, and the output of an executor without a report)                                                   | All of it is omitted, whatever its content.                                                  |
| The output of parent validations run in the declared repository (the summary and the end of the output in `evidence.json`, the logs of failures, and the metrics) | All of it is omitted. The exit code, the timeout, and the duration remain.                   |
| The output of other validations, Jobs, Git, and hooks, the text in `evidence.json`, the body of `result.md`, and the reason for a block                           | It is matched against the text of the declared repository, and the quoted lines are omitted. |

- The output of agents is omitted even in a run that changed only repositories without the declaration. This is because an agent can read every declared repository of the same project.
- Matching covers the files in the working tree (except `node_modules`, and including those that Git does not track) and the lines removed by uncommitted changes. Differences in white space, escapes, line numbers, and diff marks are ignored.
- A short line that has fewer than 24 characters without white space (12 characters for a part that includes 6 or more full-width characters) is omitted only when it is next to an omitted line.

Before the commit for integration, the records in `<execution_path>` and the register item file are matched once more. If a quote remains, the integration stops, and the file and the line are shown. A deliverable may be made for publication, so a quote in it does not stop the integration, and a warning goes to the standard output and `integrate.log`.

In this matching, a matched part is not a quote if the public files of the integration target already have it.

- The public files are the text that Git tracks in the project repository, in the version before the changes of the run. Text that the run added is not included.
- If even one matched part is not in the public files, it is a quote. A line that mixes a public product name and a quote of private text still stops the integration.
- If the public files cannot be read, every match is a quote.

When the integration stops, the matched words are shown only if the standard output is an interactive terminal. They are not left in output that is not a terminal, `integrate.log`, the register, or the execution records.

The following cannot be omitted. A warning is shown every time before integration, so a person must check the changed files before sending them.

- Content that is not text, such as images; summaries, rewordings, and translations; short quotes; and text that is only in past committed versions.
- The repository name, the paths of files, the number of changed lines, and commands.
- The content of files that could not be read for matching, for example because they exceed 5 MB (the number of files is shown in the warning).
- Records made before the declaration.

The output needed for investigation does not remain either, so check the cause of a failure by running the same validation in the retained worktree. When both repositories have the same text, even text that is already public may be omitted from the records. In a project that omits the declaration, the content of the records does not change.

## 7. Local settings

`.specdojo/specdojo.local.config.json` holds the settings for each environment, which are not managed in git. It is read after `specdojo.config.json`, and overrides only the permitted keys. `config init` adds this file to `.gitignore`.

| Permitted key                              | Handling                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`                                  | Fixed to `1`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `projects.<project-id>.repos[]` (existing) | For an element with the same `name` as in the shared settings, only `path` is replaced. Keys other than `name` and `path` are errors.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `projects.<project-id>.repos[]` (added)    | An element whose `name` is not in the shared settings is appended at the end as a local repository. The keys are the same as the keys of `repos`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `external_projects.<alias>` (existing)     | Only when the shared settings have the same alias, its `path` is replaced. `project_id` is inherited from the shared settings, and cannot be rewritten locally.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `external_projects.<alias>` (added)        | An alias that is not in the shared settings is added as a new external project. Write both `path` and `project_id` in local.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `references.<alias>` (existing or added)   | Replaces `path` of the same alias, and adds an alias that is not in the shared settings. The only permitted key is `path`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `sync_worktree_root` (local only)          | The absolute path of the directory in which the dedicated worktrees of the synchronization branches are placed. It is accepted only in the file of the main working tree (and in `SPECDOJO_LOCAL_CONFIG`), and cannot be written in the shared settings or in the file of a linked worktree.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `user.nickname` (local only)               | The nickname of the person who uses this checkout. In settings where the human member roster (`members_path`) exists, it is an error unless it is a nickname or alias in that roster (nicknames in the agent member registry are not accepted). Interactive `init` saves the nickname first without creating a project, so loading the settings and `orchestrator brief` skip the check against the roster and use the saved name while the roster does not exist yet (when `projects` is empty, `members_path` is not set, or there is no roster file). The check is also skipped at the first save. As with `sync_worktree_root`, it is accepted only in the file of the main working tree (and in `SPECDOJO_LOCAL_CONFIG`). Write it with `config set-user --nickname <name>`; `orchestrator brief` checks at startup whether it is set. |

After the overrides, `repos`, `external_projects`, and `references` go through the same validation as in the shared settings. A project that is not in the shared settings, a key that is not permitted, and a type mistake raise an error that shows the file and key of the local settings. A repository added locally is also treated as a repository declared in `repos`, and is subject to the resolution of `<name>:<path>`, the creation of a product worktree, and the scope of permitted commits. An external project added locally is also combined with the shared ones, and `register add --project <alias> --commit` and `orchestrator launch` can refer to it.

```json
{
  "version": 1,
  "projects": {
    "prj-0001": {
      "repos": [
        { "name": "app1", "path": "../app1-local" },
        { "name": "tools", "path": "../tools" }
      ]
    }
  },
  "external_projects": {
    "customer": { "path": "../customer-specdojo" },
    "specdojo-upstream": { "path": "../specdojo", "project_id": "prj-0001" }
  },
  "references": {
    "library": { "path": "../shared-library-local" },
    "manuals": { "path": "../vendor-docs" }
  }
}
```

The files to read are determined in the following order.

1. In the main working tree, `.specdojo/specdojo.local.config.json` of that repository is read. The environment variable `SPECDOJO_LOCAL_CONFIG` is not used.
2. In a linked worktree, if the environment variable `SPECDOJO_LOCAL_CONFIG` exists, it is used with the highest priority, and the files of that worktree and of the main working tree are not read (use absolute paths; to overlay several, join them from left to right with the path delimiter of the OS; `none` means no local settings). The runner passes the settings actually in effect in the working tree it was started from, in `SPECDOJO_LOCAL_CONFIG`, to the child processes of the task worktree (build, agent, and job), so a file placed inside the task worktree is not read.
3. In a linked worktree without the environment variable, `.specdojo/specdojo.local.config.json` of the main working tree is read, `.specdojo/specdojo.local.config.json` of the worktree is overlaid on it, and only the replaced keys are overridden. If the worktree has no file, only the file of the main working tree is read.

When `projects` in the local settings inherited from the main working tree has a project that the shared settings of the worktree do not declare, it is not treated as a mistake, and only the part for that project is skipped (projects in the shared settings are checked). In the local settings read in the main working tree itself, the local settings inside a worktree, and the local settings passed with `SPECDOJO_LOCAL_CONFIG`, a project without a declaration is a mistake.

The local settings are not copied to task worktrees. They are included in what is protected from agents (under `.specdojo/`), and if an executor rewrites them, the run stops before the integration. In the main working tree, or when the worktree has no file and there is no environment variable, `config show` and `where exec` display `local-config: <path>` and `local`. When a file of the worktree was read or `SPECDOJO_LOCAL_CONFIG` was used, they add `(main)`, `(worktree)`, or `(env)` to each file that was read, and display the origin of each replaced key as `local: main`, `local: worktree`, or `local: env`. `local_config_overrides` in the executor evidence of `exec run` records the replaced `repos` (`path` and `added`), `external_projects` (`external-path` and `external-added`), and `references` (`reference-path` and `reference-added`). `sync_worktree_root` is displayed in `config show`, and is not recorded in `local_config_overrides`.

### 7.1. Location of the dedicated worktrees of the synchronization branches

The dedicated worktrees of `sync` are created by default under `run.worktree_base` of the project, at `<worktree_base>/.sync/<repository-identifier>/sync/<kind>/<identifier>/worktree`. When `sync_worktree_root` is set in the local settings, they are created under `<sync_worktree_root>` instead of `<worktree_base>/.sync`. The repository identifier is made from the path of the Git common directory, so several repositories can share the same directory.

- The worktrees of exec are created at `<worktree_base>/<task-id>/`, and a task ID named `.sync` is not accepted. The cleanup of exec worktrees (`exec worktree remove`, the removal after integration, and `exec worktree prune`) deletes only the worktrees of exec branches, so the dedicated worktrees under `.sync/` are not deleted.
- If there is already a worktree that has the branch checked out, it continues to be used even when the location changes, and the same branch is not checked out in two places. The same applies to a worktree in the former default location (`specdojo/sync/<kind>/<identifier>/worktree` in the Git common directory). See the [[specdojo:register-operation-guide|Register Operation Guide]] for the steps for moving to the new location.

`sync_worktree_root` is handled as follows.

- Among the local settings, it is accepted only in the file of the main working tree (and in `SPECDOJO_LOCAL_CONFIG`). Which location is fast depends on the file system of the machine, and the dedicated worktrees are also shared as one for the whole repository, per Git common directory, so writing it in the shared settings or in `.specdojo/specdojo.local.config.json` of a linked worktree causes an error (the value in the main working tree is also inherited by linked worktrees).
- Only an absolute path is accepted. A location inside the main working tree causes an error, because it would appear in the main working tree as untracked files.
- Locks stay under the Git common directory regardless of the location. Even if the local settings are misread, processes of the same repository take the same lock.

The Dev Container distributed by `specdojo init --devcontainer` places `worktree_base` in a named volume, so with the default location, file scans of the dedicated worktrees do not go through a bind mount. In a Dev Container that does not place `worktree_base` in a volume, when the repository is on a bind mount of the host, pointing `sync_worktree_root` to a directory inside the container (e.g. `/home/node/.cache/specdojo-sync`) keeps file scans such as `git status` in the dedicated worktrees from going through the bind mount. The objects and the administrative information of the worktrees remain in the Git common directory. The location disappears when the container is recreated, but the next synchronization recreates it from the branches.

```json
{
  "version": 1,
  "sync_worktree_root": "/home/node/.cache/specdojo-sync"
}
```

## 8. Configuration example for moving on to catalog, schedule, and exec

To move from the minimal configuration for register on to the deliverable catalog and Schedule, add the necessary keys to the target project. The following is a representative example from the Quick Start.

When you use agent execution, you can specify `"agent_members_path": ".specdojo/agent-members.yaml"` at the top level, separately from this project object. When omitted, the same path is the default.

```json
{
  "base_path": "docs/ja/projects/prj-0001",
  "catalog_path": "010-deliverables-catalog",
  "schedule_path": "schedule",
  "execution_path": "execution",
  "members_path": "030-project-management/pm-members.yaml",
  "roles_path": "030-project-management/pm-roles.yaml",
  "viewpoints_path": "030-project-management/pm-review-viewpoints.yaml",
  "project_register_path": "controls/project-register",
  "project_context": ["prj-overview"],
  "run": {
    "exec_defaults": ".specdojo/exec-defaults.yaml",
    "worktree_base": "../app1-specdojo-worktrees"
  }
}
```

At the stage of using routine / Job, add `routines_path` and `jobs_path` to the same project settings. You do not need to fill in unused keys from the beginning.

## 9. What to check, in order, when a setting is missing

1. Check whether the key displayed in the error is in the target project.
2. Check whether the location obtained by joining `base_path` and the target path is the intended one.
3. When there are several projects, specify the target explicitly, as in `npx specdojo <command> --project <project-id>`.
4. Check the projects and the resolved paths of Schedule / execution with `npx specdojo project list`.

`catalog_path not set` is displayed because `config init` generates only the minimal configuration for register. Add `catalog_path`, and then run `catalog scaffold` again.
