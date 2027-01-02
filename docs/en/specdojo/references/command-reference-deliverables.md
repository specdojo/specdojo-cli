---
specdojo:
  id: specdojo:command-reference-deliverables
  type: reference
  status: draft
  part_of:
    - specdojo:command-reference
  translated_from:
    locale: ja
    source_hash: 821f2b736eff7069dd463fd23138eb47b565d5a14161fe7158d2caf045a8f78c
    date: "2027-01-02"
---

# CLI Command Reference (Deliverables and Planning)

This document describes the uses, typical examples, and main options of `catalog`, `deliverable`, `schedule`, `timeline`, `index`, `watch`, `build`, `trace`, and `test-docs`.

**Scope**

- The commands `catalog`, `deliverable`, `schedule`, `timeline`, `index`, `watch`, `build`, `trace`, and `test-docs`

**What you can look up here**

- The use and execution examples of each command, the main options, and the form of the inputs and outputs

**Where to find details**

- See the [[specdojo:command-reference|CLI Command Reference]] for the common options, the stability categories, and where the other commands are described.
- See the guides listed in “Related guides” for operational decisions and procedures.

## 1. catalog / deliverable

`catalog` handles the deliverable catalogs (`dct-*.yaml`).

| Command                      | Use                                                                                           | Example                                                                                          |
| ---------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `catalog scaffold`           | Generates `dct-*.yaml` from templates                                                         | `specdojo catalog scaffold --project prj-0001`                                                   |
| `where catalog`              | Shows the paths related to the catalog                                                        | `specdojo where catalog --project prj-0001`                                                      |
| `catalog validate`           | Validates `dct-*.yaml`                                                                        | `specdojo catalog validate --project prj-0001`                                                   |
| `catalog rewrite-repo-paths` | Rewrites catalog paths to `<repo>:<path>`, and moves grade results to `grade/results/<repo>/` | `specdojo catalog rewrite-repo-paths --project prj-0001 --map '/docs/ja/product/=cli' --dry-run` |
| `build --only catalog`       | Generates `generated/dct-*.md`                                                                | `specdojo build --only catalog --project prj-0001`                                               |

Main options:

| Option                         | Use                                                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `--size <size>`                | Selects the `small` / `medium` / `large` / `full` set of deliverables (described later)                       |
| `--project-id <id>`            | Overrides the project ID embedded in the generated files                                                      |
| `--domain <domain>`            | Narrows the targets of `catalog scaffold` by the `domain` of the template (repeatable, or comma-separated)    |
| `--var <NAME=value>`           | Replaces the `_NAME_` placeholder in `catalog scaffold` (repeatable)                                          |
| `--plan`                       | Generates deterministically from the saved `dct-plan-<domain>.yaml`                                           |
| `--dry-run`                    | Shows the differences between the result generated with `--plan` and the existing files, without writing      |
| `--dct <name>`                 | Narrows the targets of `deliverable scaffold` to specific `dct-*.yaml` files (described later)                |
| `--target <doc-id>`            | Makes `deliverable scaffold` create a skeleton of just one specific deliverable (cannot be used with `--dct`) |
| `--target-path <path>`         | The path where a deliverable not in the catalog is placed (used with `--target` and `--target-rulebook`)      |
| `--target-rulebook <rulebook>` | The rulebook document ID of a deliverable not in the catalog (used with `--target` and `--target-path`)       |
| `--force`                      | Overwrites existing files                                                                                     |

When `output_locale` in the settings is `en`, the headings, table columns, and explanatory text of `generated/dct-*.md` and the index, and the on-screen display and errors of `catalog`, are written in English ([[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]). The names and summaries written in the catalog are not translated. The instructions to the agent that `catalog plan prompt` outputs are also written in the same language.

### 1.1. catalog scaffold

When `--domain` is omitted, `catalog scaffold` targets all DCT templates, as before. When it is specified, only the templates whose internal `domain` matches are generated; the filename is not used for the match. When a domain that does not exist is specified, the command ends with an error without generating anything partially.

`--var` replaces `_NAME_` in the strings of the template. `local_id`, `path`, `depends_on`, names, summaries, and notes are also expanded with the same value. `PROJECT_ID` is reserved; use `--project-id` to override the project ID. Deliverables in which a placeholder remains after the variables are specified are not put in the catalog; the screen shows which deliverables remain and examples of the commands that add them once their names are decided.

When `--size` is omitted, `size` in `dct-index.yaml` is used. See “How to decide the metadata and the size” in the [[specdojo:dct-index-rulebook|Deliverables Catalog Index Rulebook]] for the kata set of each size and when to choose it. A `depends_on` that points to a deliverable outside the size is reconnected to what that deliverable depends on. No file is created for a domain that has no deliverables to create.

Existing `dct-*.yaml` files are not changed, and only missing files are created. With `--force`, they are rewritten from the templates, but a file from which a deliverable in the current catalog would disappear is not rewritten; the `local_id` values that would disappear are shown, and the exit code is 1. If the domain of a created file is not in `dct-index.yaml`, guidance to declare it is shown.

```bash
specdojo catalog scaffold \
  --project prj-0001 \
  --size full \
  --domain data-flow,data-model \
  --domain business-model \
  --var TERM=specdojo \
  --var DOMAIN=specdojo
```

### 1.2. catalog validate

`catalog validate` compares `done_criteria[].viewpoint` of each deliverable with the viewpoint definitions of the project (the result of resolving the inheritance of `viewpoints_path`; the common viewpoint definitions if it is not set). A viewpoint that is not in the viewpoint definitions is an error, and the file, the `local_id`, and the viewpoint ID are shown. For items graded as deliverables, a viewpoint whose `grade_targets` does not include `deliverable` (e.g. `vp-qe-kata-conformance`, which has `grade_targets: [kata]`) is also an error, because it cannot be used in grading deliverables. A viewpoint that omits `grade_targets` passes. Items in the locations of kata (`rulebooks`, `recipes`, `samples`, and `templates` in `docs/ja/specdojo/`) and items of `trash` are not graded as deliverables, so only the existence of the viewpoint is checked. In a project that specifies `viewpoints_path` but has no such file, the viewpoint check is skipped and one warning is shown.

When a deliverable item points to a document with `status: deprecated` or under `trash`, a warning shows the file, the `local_id`, and the path (the exit code does not change).

`done_criteria[].roles` is compared with the Role codes of the standard roles and of the role definition of `roles_path` (`pm-roles.yaml`). A code that is in neither is an error, and the file, the `local_id`, and the usable codes are shown. A code in the role definition that does not have the decided shape, or the same code written twice, is also an error that shows the place and how to fix it. See “Add project-specific roles” in the [[specdojo:people-and-organization-definition-standard|People and Organization Definition Standard]] for the shape of a code.

### 1.3. catalog rewrite-repo-paths

`catalog rewrite-repo-paths` is a migration tool to be run only once, on the day the repositories are split. Pass the mapping with `--map <prefix>=<repo>[:<replacement>]` (repeatable). `<repo>` is a name in `repos`; `cli` and `vscode` are not hard-coded. When `<replacement>` is omitted, the path including the prefix is kept as is after `<repo>:`; when it is empty (`vscode:`), the prefix is removed. Longer prefixes take priority.

- Among `base_path`, `path`, `trash`, and `trash_path` of the catalogs (including `evidence_refs[].path`), it rewrites the values that match a prefix to `<repo>:<path>`. Comments and formatting are kept. Values that do not match the mapping, and values already qualified with a repo in the mapping, are not changed. A `<name>:` prefix that is not in the mapping is not changed and is output in `skipped`.
- Among the results directly under `execution/grade/results/`, it moves those whose `path` matches the mapping to `grade/results/<repo>/`, and corrects the relative path of `$schema=` on the first line to be one level deeper. It also rewrites `path` in the body of the result to a relative path from the project root, based on the `path` declared in `repos` (e.g. `../specdojo-cli/docs/ja/specdojo/samples/bdd-sample.yaml`). This is because the readers of grade results (such as `grade validate`, the list of results, and the selection for re-evaluation) compare paths in this form. The hash of the document content (`content_hash`) and the other fields are not changed.
- A result whose repo in the mapping is not declared in `repos` is not moved, because `path` in its body cannot be created; it is output in `skipped`. Declare `repos` first.
- For a result that has already been moved to `grade/results/<repo>/` but still has the old form of `path` in its body (one moved with an earlier version of the tool), only `path` in the body is corrected in place.
- Catalog plans (`plans/dct-plan-*.yaml`) are out of scope. `inputs[].path` and `template.path` in a plan are records of the inputs read at the time of the judgment, and `catalog scaffold`, which creates a catalog from a plan, and `catalog plan validate` do not open these paths, so they are kept as history in the form of that time.
- `--dry-run` outputs the counts and targets of rewrites and moves as JSON, and does not change files. `gradeResultMoves` is the number of moves, `gradeResultPathRewrites` is the number of rewrites of `path` in the body, and each element of `gradeResults[]` outputs `pathFrom` and `pathTo`. The second time, the counts are 0. When a file with the same name exists at the destination, the command stops with exit code 1 without changing anything. It does not stage or commit.

### 1.4. deliverable

`deliverable` handles the deliverable files themselves, which the catalog points to and people edit.

| Command                | Use                                                                                  | Example                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `deliverable scaffold` | Generates the deliverable files themselves that `dct-*.yaml` points to               | `specdojo deliverable scaffold --project prj-0001`                          |
| `deliverable trash`    | Moves deprecated deliverable files to the `trash` directory (the id does not change) | `specdojo deliverable trash --project prj-0001 --local-id cdfd-deprecation` |

`--dct <name>` narrows the targets to specific `dct-*.yaml` files. `name` matches with or without the `dct-` prefix and `.yaml`, and also matches as a domain name (e.g. `project-definition`). Several catalogs can be targeted by separating them with commas or by specifying the option several times. If no `dct-*.yaml` matches the specified name, the command ends with an error.

The template that `deliverable scaffold` uses is resolved by following the `rulebook` of each deliverable, from the `template` document ID in the rulebook frontmatter. Deliverables that refer to the same rulebook can share a template. With `template: not-needed`, `template: undecided`, or the field omitted, no template is used and a minimal skeleton is generated. A template with the same name as the `local_id` is not searched for implicitly.

```bash
specdojo deliverable scaffold --project prj-0001 --dct project-definition
specdojo deliverable scaffold --project prj-0001 --dct dct-project-definition.yaml,dct-project-management.yaml
```

With `--target <doc-id>`, you can specify just one deliverable and create its skeleton (it cannot be used with `--dct`). For a deliverable registered in the catalog, only one skeleton is generated, from the location, rulebook, and template information in the catalog.

For a deliverable not in the catalog, you can create a skeleton by also specifying `--target-path <path>` and `--target-rulebook <rulebook>`. The path is validated (whether it is inside the repository, whether it is a filename, and whether another document uses it) by the same rules as `--target-path` of register.

When `--dry-run` is specified, nothing is written to files, and only what would be created (`Would create: <path>`) is shown. Existing files are skipped unless `--force` is specified.

```bash
# Create a skeleton of just one deliverable in the catalog
specdojo deliverable scaffold --project prj-0001 --target prj-charter

# Create a skeleton of a deliverable not in the catalog
specdojo deliverable scaffold --project prj-0001 --target my-spec \
  --target-path docs/ja/product/my-spec.md \
  --target-rulebook specdojo:cdfd-rulebook
```

See “Generation policy of deliverable scaffold” in the [[specdojo:waza-guide|Waza Guide]] for the generation policy of `deliverable scaffold` and the reason why it is not included in `specdojo build`, “Standard verbs for generation” in the same guide for how to choose among the generation verbs, and “Division of responsibilities with the deliverable catalog” in the [Schedule Design Guide](../guides/schedule-design-guide.md) for the expansion from the deliverable catalog to the Schedule.

### 1.5. catalog plan (judging deliverable instances)

`catalog plan` handles the result (`dct-plan-<domain>.yaml`) of an agent judging which deliverable instances are needed, based on upstream deliverables such as data-flow. The judgment result is saved in `plans/` under the catalog directory and becomes the input of the subsequent deterministic generator.

| Command                 | Use                                                                                              | Example                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `catalog plan prompt`   | Outputs the judgment instructions to pass to the agent (input documents and output conventions)  | `specdojo catalog plan prompt --project prj-0001 --domain data-flow`   |
| `catalog plan scaffold` | Creates a skeleton of the judgment plan, or validates and saves the judgment result of the agent | `specdojo catalog plan scaffold --project prj-0001 --domain data-flow` |
| `catalog plan validate` | Validates the saved `dct-plan-*.yaml`                                                            | `specdojo catalog plan validate --project prj-0001`                    |

Main options:

| Option              | Use                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------ |
| `--domain <domain>` | Specifies the target domain (required for `prompt` / `scaffold`)                           |
| `--input <path>`    | Explicitly specifies an upstream deliverable other than data-flow as an input (repeatable) |
| `--from <path>`     | Validates the judgment plan output by the agent and saves it to the canonical path         |
| `--out <path>`      | Writes the output of `catalog plan prompt` to a file                                       |
| `--dry-run`         | Shows the differences without writing                                                      |
| `--force`           | Overwrites the existing judgment plan                                                      |

The operating procedure is as follows.

```bash
specdojo catalog plan prompt --project prj-0001 --domain data-flow --out logs/dct-plan-prompt.md
# Have the agent judge with the instructions above, and write the output YAML to a candidate location for saving
specdojo catalog plan scaffold --project prj-0001 --domain data-flow --from <agent-output>.yaml
specdojo catalog plan validate --project prj-0001 --domain data-flow
specdojo catalog scaffold --project prj-0001 --domain data-flow --plan --dry-run
specdojo catalog scaffold --project prj-0001 --domain data-flow --plan
```

When `--from` is omitted, `catalog plan scaffold` creates a skeleton in which only the input documents and the undecided matters are filled in. If a judgment plan already exists, it does not overwrite the plan; it shows the differences and ends. Explicitly request overwriting with `--force`.

For a domain that has no data-flow deliverable to use for the judgment, the command ends with an error unless an upstream deliverable is explicitly specified with `--input`. Deprecated deliverables moved to `trash/` are not included in the inputs. For a domain that already has `dct-<domain>.yaml`, the existing catalog is recorded in the inputs as the baseline, and a warning prompts you to review the differences.

In addition to conformity to the schema, validation checks the correspondence with templates, the resolution of placeholders, the consistency of pattern A / pattern B, duplicates of `local_id`, and the resolution of `depends_on`. Unresolved placeholders and decisions without a basis are errors, and you are prompted to move them to `open_questions`.

`catalog scaffold --plan` reads all templates with the same `domain` as the judged plan, and generates `dct-<domain>.yaml` by the same rules for `min_size`, placeholders, `part_of`, groups, and base paths as a normal scaffold. Physically split templates are generated as `dct-<domain>-<part>.yaml`, as they are. If there is even one validation error or conflict with an existing file, none of the files of that domain is written. To change existing content, check the differences with `--dry-run` and then specify `--force`.

To validate a judgment plan against the schema alone, run the following.

```bash
npm run validate:schema:file -- \
  --schema docs/specdojo/schemas/v1/dct-plan.schema.yaml \
  --data "docs/ja/**/plans/dct-plan-*.yaml" --allow-empty
```

## 2. schedule

`schedule` generates `sch-track-<track>.yaml` from `sch-strategy-<track>.yaml`.

| Command                 | Use                                            | Example                                                                    |
| ----------------------- | ---------------------------------------------- | -------------------------------------------------------------------------- |
| `build --only schedule` | Generates the track schedule from the strategy | `specdojo build --only schedule --project prj-0001 --track launch --force` |
| `where schedule`        | Shows the paths related to the schedule        | `specdojo where schedule --project prj-0001`                               |

When `output_locale` in the settings is `en`, the titles, the names of phases and milestones, and the notes of the generated strategy and track, and the on-screen errors and warnings, are written in English ([[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]). The `description` of a phase (the instruction to the agent) is also written in the same language. The names of the phases and milestones of a track are copied from the strategy, so after switching the language, recreate the strategy with `schedule strategy generate --force` and then generate the track. Titles and notes written by hand are not changed even when the files are recreated.

### 2.1. build --only schedule

Main options:

| Option            | Use                                              |
| ----------------- | ------------------------------------------------ |
| `--track <track>` | Specifies the track to generate                  |
| `--force`         | Overwrites the existing `sch-track-<track>.yaml` |
| `--dry-run`       | Checks what would be generated                   |

Only `sch-track-<track>.yaml` specified with `--track` is generated and overwritten. `sch-milestones.yaml`, which is common to the project, is rebuilt from all `sch-strategy-*.yaml` files in the same `schedule_path`, so the milestones of tracks that were not specified are also kept. The display order of existing IDs is kept, and new IDs are added at the end. If any of the strategies is invalid, the project ID does not match, or milestone IDs are duplicated, the command stops without writing the generated files. If `scope.catalogs` and `include_kinds` of the strategy yield no deliverables, it also stops with exit code 1 without writing an empty track.

See the [Schedule Design Guide](../guides/schedule-design-guide.md) for details of Schedule design.

### 2.2. schedule strategy (deterministic generation of a strategy)

`schedule strategy generate` generates `sch-strategy-<track>.yaml` from the DCTs, the epic, `approach_rules` of the strategy, the saved grades of the kata, and the standard strategy profile. A distributed kata without a grade record (one that has not been ejected) is regarded as usable and is shown in `WARN:`. The range is resolved in the order of the scope of the existing strategy, `domains` of the epic of the target track, and `tml-index.yaml` for compatibility. Declare the scope and the intent for each deliverable in the strategy first.

```bash
specdojo schedule strategy generate \
  --project prj-0001 \
  --track data-model \
  --default-owner ARC \
  --gate-owner PM \
  --milestone-owner PM \
  --dry-run
specdojo schedule strategy generate \
  --project prj-0001 \
  --track data-model \
  --default-owner ARC \
  --gate-owner PM \
  --milestone-owner PM
```

Main options:

| Option                     | Use                                                                                                       |
| -------------------------- | --------------------------------------------------------------------------------------------------------- |
| `--owner <local_id=ROLE>`  | Explicitly specifies the main owner of one deliverable (repeatable)                                       |
| `--default-owner <ROLE>`   | The default main owner of deliverables that cannot be resolved from the existing strategy                 |
| `--gate-owner <ROLE>`      | The owner of the generated phase gates                                                                    |
| `--milestone-owner <ROLE>` | The owner of the generated group milestones                                                               |
| `--pass-owner <ROLE>`      | The main owner of a cross-deliverable pass that spans several owners                                      |
| `--no-bootstrap-ordering`  | Disables the default behavior of placing non-bootstrap deliverables after the representative bootstrap    |
| `--dry-run` / `--force`    | Shows only the differences / Overwrites the existing strategy with the differences that have been checked |

The main owner is resolved in the order of `--owner`, `owner_rules` of the existing strategy, and `--default-owner`. `done_criteria.roles` of the DCT are the review owners and are not duplicated as main owners. If the main owner or the owner of a gate, milestone, or pass cannot be determined, or does not exist in `pm-roles.yaml`, the command stops without guessing.

Before writing, it validates the coverage and duplicates of intents, the additional parameters, the facts collected each time, the required grades, the coverage of all `kind: work` selected by the scope, the existence of `scope.catalogs[].local_ids`, the strategy schema, the project ID, the references, duplicates of milestone IDs, and the equivalent of `schedule build --dry-run`. When `local_ids` of a catalog is omitted, all deliverables of the target kinds are generated, as before; when it is specified, only that subset is generated. If anything is missing, the command stops and does not proceed with provisional values. An existing strategy is protected without `--force`, and regeneration with the same content is reported as `Unchanged` and not written. After the generation, run the existing commands in the order of `schedule build --track <track> --force` and `exec refresh`.

## 3. timeline (deprecated)

`tml-index.yaml` and `timeline_path` are deprecated, and `timeline build` and `timeline where` were removed in 0.10.0. The overall plan is managed with epics, and `dashboard build` generates, in `execution/generated/`, the tables and the list of catalogs not yet created. Use `specdojo where timeline` to check the storage location. A track without an epic does not appear in the overall plan. See the [[specdojo:register-operation-guide|Register Operation Guide]] for the handling of periods and scope, and the [[specdojo:timeline-design-guide|Guide to Migrating from Timeline]] for the migration steps.

| Command                  | Use                                                                | Example                                              |
| ------------------------ | ------------------------------------------------------------------ | ---------------------------------------------------- |
| `build --only dashboard` | Generates the dashboard, including the overall plan based on epics | `specdojo build --only dashboard --project prj-0001` |
| `where timeline`         | Shows the paths related to the timeline kept for compatibility     | `specdojo where timeline --project prj-0001`         |

## 4. index

`index` handles the index of `id` in the frontmatter and file paths.

`nested_id_files[].file` in `.specdojo/index-config.yaml` accepts a relative path or glob from the repository root. Example: `docs/ja/projects/*/030-project-management/pm-review-viewpoints.yaml`. The same `collect_from` is applied to each matching file, and nothing is collected if no file matches.

| Command                     | Use                                                                                                                                                  | Example                                                 |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `build --only index`        | Generates `.specdojo/doc-index.json` (checks it against `doc-index.schema.yaml` before writing, and fails without writing a form that does not pass) | `specdojo build --only index`                           |
| `index kata-column --check` | Checks whether the “Kata” column of the deliverables reference is up to date, and the status of the kata that `ready` rulebooks refer to             | `specdojo index kata-column --check`                    |
| `index lookup`              | Returns the path from an ID                                                                                                                          | `specdojo index lookup specdojo:prj-overview-rulebook`  |
| `index replace`             | Expands `[[id]]` into a Markdown link or path                                                                                                        | `specdojo index replace --format path <plan-path>`      |
| `index stale-translations`  | Lists the translations that have become older than the authoritative source                                                                          | `specdojo index stale-translations`                     |
| `index history`             | Outputs the change history of a document from its doc id                                                                                             | `specdojo index history specdojo:prj-overview-rulebook` |
| `index broken-refs`         | Counts all references that point to no document, in the product documents and the project documents                                                  | `specdojo index broken-refs --project prj-0001`         |

### 4.1. build --only index

Together with the index, `build --only index` updates the “Kata” column of the deliverables reference (`docs/ja/specdojo/references/deliverables-reference.md`) from the frontmatter of the rulebooks. `index kata-column --check` does not rewrite the column; if the column is out of date, it exits with exit code 1 and tells you to run `build --only index` (`npm run check:kata-column`). `index kata-column` without `--check` still writes the column as before, but it is deprecated and outputs a warning to standard error.

`index kata-column` also outputs a warning to standard error for each pair in which `recipe`, `sample`, or `template` of a `ready` rulebook points to a kata that is not `ready`. The exit code does not change. Rulebooks that are not `ready`, such as `deprecated` ones, and fields with `not-needed` or `undecided` are out of scope.

```text
Warning: ready rulebook specdojo:tsd-rulebook references sample specdojo:tsd-sample (status: draft)
```

### 4.2. index lookup

`index lookup <id>` searches for an ID that is not in the index in `docs/` of the repositories declared in `repos` of the project, and returns it as `<repo>:<path>` (select the project with `--project <id>`). If an unqualified ID is in two or more repositories, it is treated as ambiguous and is an error, and you are told to write it as `<repo>:<id>`. It is also an error to specify a repository that is not available locally with `<repo>:<id>`.

### 4.3. index history

For the document of the doc id, `index history <id>` follows renames with `git log --follow` and outputs the commit date, the short hash, the subject, and the register item IDs in `Refs:` of the commit message (e.g. `PJR-AB12`), newest first. For a commit that renamed the file, it also outputs the path before the change. Commits of recording in the register (status transitions such as `start`, `review`, and `close`, publication of responses, and merges from the dedicated branch of `chore(register)`) are excluded by default and are included with `--include-register`. `--limit <n>` limits the number of entries, and `--json` gives machine-readable output. The history is created from git each time, and no generated file is saved. If the ID is not in the index, the exit code is 1.

### 4.4. index stale-translations

`index stale-translations` compares `specdojo.translated_from.source_hash` of a translation with the current SHA-256 of the whole file of the authoritative source (the same path in `docs/<locale>/`; the default of `locale` is `ja`). When translating, record the value obtained with `sha256sum <path of the authoritative source>` and the translation date `date` (`YYYY-MM-DD` in quotation marks). The frontmatter is also included, so the range is the same as that of `content_hash` of grade. If a translation is stale, you can check the changes with `git log -p --since=<translation date> -- <path of the authoritative source>`. Also check uncommitted changes with `git diff -- <path of the authoritative source>`.

Translations that cannot hold the record in their frontmatter (YAML files, and the templates for plans and results in `exec-templates`) are recorded in the list `docs/<locale>/translated-from.yaml`. The key is the relative path from `docs/<locale>/`, and the value is `source_hash` and `date`. A YAML file is counted as a translation only when a file at the same path exists in the authoritative source, or when it is in the list. For Markdown, the record in the frontmatter is used first, and the list is read only when there is none.

```yaml
files:
  specdojo/samples/gl-sample.yaml:
    source_hash: <SHA-256 of the authoritative source>
    date: "2026-12-24"
```

- `missing-translated-from`: There is no valid `source_hash` or `date` in either the frontmatter or the list. When there is only `commit` in the old format, also check the content of the translation before updating the record.
- `source-missing`: There is no file of the authoritative source.

By default, the command only outputs the list as a warning, with exit code 0. With `--strict`, the exit code is 1 if there is even one translation that is not up to date. It does not automatically rewrite translations or file items for corrections.

### 4.5. index replace

Immediately before passing a plan to the agent, `exec run` performs processing equivalent to `index replace --format path --missing keep`.

### 4.6. index broken-refs

`index broken-refs` looks for references that point to no document in all product documents and project documents, and outputs the document, line, and ID of each one and the total. It only reads files, and does not use `.specdojo/doc-index.json` either. You can use it for the check before a release.

```text
docs/ja/projects/prj-0001/020-project-definition/prj-scope.md:42: prj-0001:prj-goals (wikilink, not-found)
app1:docs/ja/product/020-sales/bps-order.md:8: bds-cart (based_on, ambiguous)
Broken references: 2 in 2 documents (checked 310 references in 48 documents)
```

| Target                | Content                                                                                                                                                                                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Documents checked     | Markdown and YAML files of the documents of the project given by `--project` (the current project when omitted), and of the product documents (`docs/` except the kata and `projects/`) in the project repository and the repositories declared in `repos` |
| References checked    | `[[id]]`, `[[id\|display name]]`, and the document IDs in `rulebook`, `part_of`, `based_on`, `supersedes`, `relations`, `targets`, and similar fields of the frontmatter and of the metadata in YAML                                                       |
| Documents not checked | `trash/`, execution records (`execution_path`), `events/` of the register, and `generated/`                                                                                                                                                                |
| Notations not counted | Text in code blocks and inline code, explanations of the notation such as `[[...]]` and `[[<id>]]`, and register item IDs (`PJR-XXXX`)                                                                                                                     |

- An ID is looked for in the repository of the project, the documents bundled with SpecDojo, the repositories in `repos`, and `external_projects`, in this order. For a reference in a product document, the documents of its own repository are looked at first. For `[[id#heading]]`, only whether the document exists is checked.
- The parentheses show where the reference is (`wikilink` or the name of the metadata field) and the reason. `not-found` means that the ID is nowhere, `ambiguous` means that it is in two or more repositories and cannot be decided, and `wrong-prefix` means that it exists without the project prefix (a project was added to the ID of a product document).
- A reference to another project whose documents are not available locally cannot be checked, so it is shown separately under `Unverified references` and is not included in the count.
- If a repository in `repos` is not available locally, the command stops with exit code 1 so that nothing is left uncounted. Documents whose metadata cannot be read are shown under `Unreadable documents`, and the exit code is 1.
- The exit code is 0 if there are no broken references, and 1 if there is at least one. `--json` outputs JSON with `total`, `broken`, `unverified`, `unreadable`, and other fields.
- Without the list of the register, `part_of` of each item looks broken. The command stops if there is no list, so run `specdojo build --only register` first.

## 5. watch / build

| Command                   | Use                                                                 | Example                                            |
| ------------------------- | ------------------------------------------------------------------- | -------------------------------------------------- |
| `watch`                   | Watches for file changes and runs the target build                  | `specdojo watch --project prj-0001 --scope exec`   |
| `build`                   | Regenerates the generated files in order, according to the settings | `specdojo build --project prj-0001`                |
| `build --only <category>` | Generates only the specified category                               | `specdojo build --only catalog --project prj-0001` |

### 5.1. build

`build` runs the configured stages in the order of `exec refresh` → catalog → register → yaml-pages → dashboard → index. When `--project` is omitted, register targets all projects that have a register. However, for a project whose `project_register_path` folder does not exist in the current working tree, one line shows that the register stage is skipped and why, and the build continues (the same applies with `--only register`, `--dry-run`, and `--skip-fresh`). When `--project <id>` is explicitly specified and the folder does not exist, the command directs you to `register scaffold` and stops with exit code 1. For a category selected with `--only`, only that stage is run, and the generated files it presupposes are not generated automatically. If a stage fails, the subsequent stages are stopped and exit code 1 is returned.

| Category of `--only` | What is generated                                        | Specific options                                                                         |
| -------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `catalog`            | Markdown view of the catalog                             | None                                                                                     |
| `schedule`           | Track YAML and milestones, from the strategy             | `--track <track>` (required), `--force` (overwrites the existing track)                  |
| `register`           | List and derived views of the register                   | `--register-scope register\|controls\|all` (default `all`)                               |
| `dashboard`          | Dashboard and list of catalogs not yet created           | None                                                                                     |
| `yaml-pages`         | Display pages of YAML                                    | `--root <path>` (default `docs`)                                                         |
| `index`              | Document ID index                                        | `--root <path>` (default `docs`), `--output <path>` (default `.specdojo/doc-index.json`) |
| `exec`               | Recalculation of the execution state with `exec refresh` | None                                                                                     |

The headings, table columns, and notes of the display pages of YAML are written in the language selected with `output_locale` in the settings ([[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]).

schedule is not included in a `build` of everything at once, because it requires an explicit track and a decision about overwriting. Generate it with `specdojo build --only schedule --project prj-0001 --track launch --force`; to update the execution state as well, run `exec refresh` afterwards.

For all categories, `--dry-run` only shows the child commands that would be run, and does not write files. Combine a specific option with the corresponding `--only`. The old `build --scope <category>` and `--scope all` are deprecated. This version accepts them and outputs an example of the replacement to standard error. Replace `--scope <category>` with `--only <category>`, and for `--scope all`, omit the specification. `--only` and `--scope` cannot be used together.

`build --skip-fresh` runs only those of the default stages whose inputs have changed since the last success with `--skip-fresh`. It is used by `specdojo-docs-site generate --skip-if-fresh`, which runs before `docs:dev`. A key is created for each stage from the paths, sizes, and update times of the input files, the implementation of the CLI, the settings in `.specdojo/`, the `SPECDOJO_*` environment variables, and the result of the check of the preceding stages it depends on, and is compared with the key recorded in `node_modules/.cache/specdojo/build-steps.json`. Generated files in `generated/` are not counted as inputs. exec, register, and dashboard are also recreated when the date changes. A stage is recreated when its recorded output is missing, when a preceding stage it depends on is recreated, or when there are `repos` and the inputs cannot be counted within the repo. The default stages do not read the separate repositories of `external_projects`, so the check is made even when there are `external_projects`. It cannot be used with `--only`. `build` without `--skip-fresh` runs all stages, as before.

### 5.2. build --only dashboard

`build --only dashboard --project <id>` regenerates `execution/generated/dashboard.md` and the list of catalogs not yet created. The dashboard first shows the items that need human action (review, awaiting decisions, waiting, and human tasks), the recommended register items (the top 10 items whose preceding items are satisfied), and the active epics (start date, end date, and working days, and the progress of each phase and the tasks that can be run next). The table of items that need human action has columns for the kind, item, content, and next action. For a register item, the content is the title of its ticket. For a task of the schedule, it is the name of the target document, chosen in the order of the deliverable name in the task definition, the filename in the deliverable catalog, and `local_id`; if there is none of these, it is the task name, or `-` (the task name is not shown when it would duplicate the next action). After these, it shows, collapsed with `::: details`, the closed epics (a list with start dates, end dates, and working days), the list of routine definitions, the table of all grades, and the overall summary (Schedule progress and register summary). Each item has a relative link that can be opened on the documentation site, and a section without items shows that there are none. In the sections that use the register, the reason is shown instead when the register cannot be read, and the count and file names are shown when there are tickets that cannot be read. The grade section does not include results whose document body has changed after the grade in the counts by verdict; it counts them separately and marks them in the table. Regardless of the `target` of the grade, results of documents in the kata directories (`rulebooks`, `recipes`, `samples`, and `templates` under `docs/<locale>/specdojo/`) that currently have `status: deprecated` (including documents in YAML) are left out of the counts by verdict, the results to recheck, the lowest 5 scores, and the table of all results; only the number left out is shown. For grade results that cannot be read, the count, file names, and reasons are shown. When `output_locale` in the settings is `en`, the headings, table columns, and explanatory text are written in English ([[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]).

### 5.3. watch

For `--scope` of watch, specify `exec`, `catalog`, `register`, `index`, or `all`.

### 5.4. Build entry points for internal compatibility

`index build`, `catalog build`, `schedule build`, `register build`, `dashboard build`, and `yaml-pages build` keep their arguments and behavior for hooks, jobs, routines, watch, the runner, and existing scripts. They are not shown in the command list of the help, and users use `build --only <category>`. `--help` of the internal entry points can still be shown. `register build --scope <scope>` corresponds to `build --only register --register-scope <scope>`. `--dry-run` of the internal entry points works as before, and differs from the display of what would be run in `build --dry-run` of the root.

## 6. trace

### 6.1. trace specs

`trace specs` generates the whole of the requirements-to-specs trace (`trc-requirements-to-specs`) from `relations.satisfies` in the frontmatter of the spec documents, the requirement item IDs written in the body (`@req:<requirement-document-id>:<item-id>`), the requirement documents, and the generation settings. There are no sections written by hand, and the previous version at the output destination does not affect the result. Follow `trc-requirements-to-specs-rulebook` for the sections and columns of the generated document and for how to write the relations.

```bash
npx specdojo trace specs --config docs/ja/specs/trace/trc-requirements-to-specs.yaml
npx specdojo trace specs --config docs/ja/specs/trace/trc-requirements-to-specs.yaml --check
```

| Option              | Use                                                                                                                                                        |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--config <path>`   | The generation settings (YAML). Write the paths in the settings as relative paths from the current directory                                               |
| `--check`           | Does not write; if the generated result differs from the existing document, shows `outdated` and exits with exit code 1                                    |
| `--fail-on <kinds>` | Lists, separated by commas, the kinds of checks that make the exit code 1. The default is `unknown-id,unsatisfied`; with `none`, no kind stops the command |

Write the settings in the following form. The fields of `requirements` are the same as in the old-format settings of `test-docs generate` (`path`, `item_pattern`, `items`, `population`, and `id`). `trc-requirements-to-specs-sample` is the document generated from this example (only `id` in the frontmatter differs).

For `out`, `controls/generated/traceability/` directly under the project is recommended. A mapping table placed here is a document specific to the project, so write a value prefixed with `<project-id>:` in `id` (commented out in the example). The output destination can be changed with `out`. The settings file is written by hand, so the example places it outside `generated/`.

```yaml
requirements:
  - path: docs/ja/specs/req-2026-r1.md
    items: [REQ-001, REQ-002, REQ-003, REQ-004]
specs:
  - path: docs/ja/specs/sales/
    id_pattern: "^(sf|bes|ifx)-"
  - docs/ja/specs/common/bes-audit-log.md
out: docs/ja/projects/prj-0001/controls/generated/traceability/trc-requirements-to-specs.md
# id: prj-0001:trc-requirements-to-specs
title: "Kinuya Candy Shop: Mapping Between Requirements and Specifications (Initial Release)"
status: draft
purpose: |
  This document shows the mapping between the checkout, inventory, discount, and audit requirements covered by the initial release and the specifications that satisfy them. Use it to find missed requirements and missed specifications at the specification review, and to check who and what are affected when a requirement or specification is changed.

  If development starts while requirements without a specification remain, nobody notices when the records of checkouts and inventory disagree while the shop is minded in the absence of the shop representative, and operation falls back to relying on the memory of the shop representative.
out_of_scope:
  - target: Requirements of the next release (purchasing improvement and analysis)
    reason: They are not used to check the scope of the initial release, and the requirements are not settled yet
  - target: Requirements for managing sales on credit
    reason: They are covered in the separate volume `trc-requirements-to-specs-credit`, together with the specifications of credit sales and settlement
  - target: Numeric targets of the non-functional requirements (`nfr-*`)
    reason: "`req-2026-r1`, the population, has only functional requirements, and whether the numeric targets are satisfied is covered by each `nfr-*`"
context:
  Version of the generation source: "`7c41e9d` of `main`"
```

| Field                | Content                                                                                                                                                                 |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `specs[]`            | A file of a spec document, or a directory under which `*.md` files are read recursively. Documents without `specdojo.id` are not read                                   |
| `specs[].id_pattern` | A regular expression for the id (the part without the namespace) of the documents to treat as specs                                                                     |
| `out`                | The output destination. The requirement documents and the output destination are excluded from the extraction of specs                                                  |
| `id`, `title`        | The id and H1 of the output document. The defaults are `trc-requirements-to-specs` and `Requirements traceability (requirements to specs)`                              |
| `status`             | `status` in the frontmatter (`draft`, `ready`, or `deprecated`). The default is `draft`                                                                                 |
| `purpose`            | The purpose written in “Purpose and scope” (Markdown). If it is not written, fixed text is created from the requirement documents and the extraction range of the specs |
| `out_of_scope[]`     | What is out of scope (`target`) and the reason (`reason`), written in “Purpose and scope”. Both are required. They do not change the population or the extraction range |
| `based_on`           | IDs to add to `based_on` in the frontmatter. The requirement documents of the population and the matched specs are included automatically                               |
| `context`            | Rows to add to “Trace premises” (such as the version of the generation source)                                                                                          |

- What counts for an item is a pair in which the requirement document is declared in `relations.satisfies` and `@req:` is written in the body. For a requirement document whose item IDs fit the form of an ID reference, a spec that writes an item ID directly in `relations.satisfies` is also counted for that item.
- The status is `satisfied` when all matched specs are `ready` and no `_UNDECIDED_` or `_TODO_` remains in their bodies. The “Gaps” section shows the requirements that are not `satisfied` and the reasons.
- The output is formatted with prettier.
- When `output_locale` in the settings is `en`, the sections, table columns, statuses, gap text, default of `title`, and display of the checks are written in English ([[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]). The summaries of requirements, `purpose` in the settings, and similar text are not translated. A mapping table created in one language can be recreated with the setting for the other language.

If sections written by hand in the earlier format (“Purpose and scope”, “Gaps and responses”, and “Change history and update rules”; excluding sections with only a `_TODO_` placeholder) remain at the output destination, the command stops with exit code 2 without writing, and shows the remaining sections and where to move them on standard error output. The same applies with `--check`. Move them in the following order.

1. Write the purpose in `purpose` of the settings, and what is out of scope and the reasons in `out_of_scope`. To keep a `status` other than `draft`, write it in `status` of the settings.
2. Write the responses (how to fix, owner, and due date) in register items. The change history remains in Git, so it is not moved.
3. Delete the sections shown from the previous document, and run the command again.

| Kind                  | What it detects                                                                                                | Stops by default |
| --------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------- |
| `unknown-id`          | `relations.satisfies` and `@req:` in the body that point to a requirement document or item that does not exist | Yes              |
| `unsatisfied`         | Requirement items in the population with no matching spec (requirements without a spec)                        | Yes              |
| `out-of-population`   | Specs that point to a requirement item that exists but is outside the population                               | -                |
| `undeclared-relation` | The requirement document of `@req:` in the body is not in `relations.satisfies` (not counted)                  | -                |
| `document-only`       | Specs that declare a requirement document but do not write any item ID of that document in the body            | -                |
| `unmapped-spec`       | Specs that do not correspond to any requirement item in the population                                         | -                |

### 6.2. trace stale / trace confirm

For documents that use the implementation as their basis through `evidence_refs` in the deliverable catalog, these commands compare the record of the version that was checked against (the baseline) with the current implementation, and list the documents whose basis has changed. Follow `dct-rulebook` for how to write `evidence_refs` and `symbol`.

```bash
npx specdojo trace stale
npx specdojo trace stale --json
npx specdojo trace confirm docs/ja/product/040-system-design/sysd-job-execution.md --by naoji --reason "Only the wording of the log changed, and the description of the design is not affected"
```

The baseline is held in `evidence_baseline` of the grade result of the document (the YAML in `<execution_path>/grade/results/`). This places it together with the assessment at the time of the check, and avoids adding a file for each document.

| Field          | Content                                                                                                                     |
| -------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `recorded_at`  | The time of the check                                                                                                       |
| `method`       | `grade` (`pass` of grade) or `confirm` (confirmation by a person)                                                           |
| `run_id`, `by` | The run id of grade and the grader, or the person who confirmed                                                             |
| `reason`       | The reason why the document does not need to be corrected (required for `confirm`)                                          |
| `content_hash` | `content_hash` of the document at the time of the check                                                                     |
| `refs[]`       | `path` and `symbol` of each of the `evidence_refs`, and the hash of the basis (`<repo>:<path>` is taken in that repository) |

- When grade gives `pass`, the baseline is recorded with the basis at that time. With anything other than `pass`, the previous baseline is kept. When the repository of the basis is not available locally, a warning is shown and the previous baseline is kept, and the grade result is written.
- `trace confirm <path>` is used when a person decides that the document does not need to be corrected even though its basis changed. It records the reason and the person who confirmed, and updates the baseline with the current basis. `<path>` is `path` in the catalog (`<repo>:<path>` for a document in a declared repository). For a document without a grade result, run grade first.
- The hash of the basis is taken as follows: when there is a `symbol`, only from its declaration; for a TypeScript or JavaScript file, from the syntax tree; for a directory, from each file under it; for other files, from the whole file (with line breaks normalized to LF). Because syntax trees are compared, differences only in whitespace, line breaks, comments, quotation marks, trailing commas, semicolons, or redundant parentheses do not appear in the list.
- To leave the locations of generated files, such as `dist`, out of a directory basis, write them in `evidence.exclude` in the settings (“Keys of `evidence`” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]).

When you add or change `evidence.exclude`, the hash changes for each directory basis whose excluded range changed, and its document appears in the list even if the implementation is the same. Record the baseline again in the following order.

1. Before changing the setting, run `trace stale`, and check and settle the documents that are already in the list. After the change, they cannot be told apart from the documents listed because of the setting.
2. Change the setting and run `trace stale` again. The documents that newly appear in the list are those affected by the setting.
3. For each of these documents, run `trace confirm <path> --reason <text> --by <name>` with the change of the setting as the reason. If you also correct the document, correct it and run grade.

The output of `trace stale` shows the following for each document.

- The basis that changed (`changed`), the basis added to the catalog after the baseline (`added`), and the basis removed from the catalog (`removed`), by file and `symbol`.
- The time and method of the baseline, and the commits that changed the files of the basis after it (`git log --since` in the repository of the basis). The commits are listed per file, and include commits not related to the `symbol` and commits that changed only locations excluded with `evidence.exclude`. If there is no commit, it shows that the change is uncommitted.
- In the `Summary` line, the counts of the documents compared (`checked`), the documents whose basis changed (`stale`), the documents without a baseline (`no-baseline`), the documents not yet written (`not-created`), the documents that cannot be compared because the repository of the basis or the document is not available locally or the grade result cannot be read (`unavailable`), and the catalogs that cannot be read (`skipped-catalogs`).
- For a catalog that cannot be read (broken YAML, or no `groups`), the file name and the reason are shown, the remaining catalogs are checked, and the command ends with exit code 1. For a grade result that cannot be read, only that document is shown as `unavailable` with the reason, and the rest are checked.

| Option            | Use                                                                                                                                                   |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--project <id>`  | The target project (the default is `SPECDOJO_PROJECT`, the name of the current branch, `current_project`, and the first of `projects`, in this order) |
| `--json`          | Outputs the list as JSON (including the list of documents without a baseline)                                                                         |
| `--verbose`       | Also lists the documents without a baseline                                                                                                           |
| `--fail-on-stale` | Makes the exit code 1 if there is a document whose basis changed                                                                                      |
| `--report`        | Also writes the list as a morning report to `<execution_path>/reports/trace-stale/trace-stale-<time>.md`                                              |

The morning report and the lines for catalogs that cannot be read are written in the language selected with `output_locale` in the settings. The other lines of the list on the screen and the field names of the JSON are the same with any setting.

`trace confirm` requires `--reason <text>` (the reason) and `--by <name>` (the person who confirmed). `--project <id>` can also be used.

### 6.3. trace touched

When a change touches the basis of a document with `status: ready` (a file or `symbol` in `evidence_refs`), this command warns which document it is the basis of. It is called from the commit hook and CI, and a warning alone does not stop them. The exit code is 1 only when a catalog cannot be read or the command itself fails.

```bash
npx specdojo trace touched --staged
npx specdojo trace touched --base origin/project/prj-0001/develop --format github
```

- `--staged` compares the index with `HEAD`, and `--base <rev>` compares the merge base of `<rev>` and `HEAD` with `HEAD`. Specify one of the two.
- The comparison is the same as that of the hashes of the basis in `trace stale`. It does not warn about changes only in formatting, changes that do not reach the declaration of the `symbol`, or changes in locations excluded with `evidence.exclude`. It warns about changes that delete a file.
- Only the basis in the repository where the command is run is covered. The basis in a declared repository (`<repo>:<path>`) is checked when the command is run in that repository.
- What could not be checked is shown with its name and the reason, and is counted in `skipped` on the last line. This covers catalogs that cannot be read, documents whose metadata cannot be read, documents whose basis cannot be resolved, and documents whose repository is not available locally. Documents not yet written and documents without metadata are not counted.
- `--format github` outputs GitHub Actions annotations (`::warning file=...::`) for each changed file. If something could not be checked, one annotation with the count is added. `--json` outputs the result as JSON.

When a warning appears, read the document and update the record in one of the following ways.

1. If the document needs to be corrected, correct it and run grade. `pass` of grade updates the baseline to the current basis.
2. If it does not need to be corrected, leave the reason with `trace confirm <path> --reason <text> --by <name>` after the commit.

Until the record is updated, the document remains in the list of `trace stale` (the “Grade” subsection of the dashboard and the morning report).

## 7. test-docs

`test-docs` (experimental) compares the contract list (`cbt-contracts`) and the journeys table of the smoke tests (`cbt-smoke`), both written by people, with the test inventories and execution reports, and creates a derived report for CI. The kata involved can be traced from the [[specdojo:cbt-policy-rulebook|Testing Policy (Contract-Based Testing) Rulebook]].

| Command    | Role                                                                                                            | When to run                                           |
| ---------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `collect`  | Collects the list of tests that have to be run (the test inventory) into JSON that does not depend on the tool  | Before the tests, at the same commit as the tests     |
| `stamp`    | Records in JSON, for each report, what was run and where (the run record)                                       | Immediately after the tests, including when they fail |
| `generate` | Compares the contracts, journeys, and requirements with the test inventories and results, and writes the report | After all records are in place                        |

### 7.1. test-docs generate

```bash
npx specdojo test-docs generate --config test-docs.yaml --commit "$(git rev-parse HEAD)"
npx specdojo test-docs generate --config test-docs.yaml --check
```

| Option              | Use                                                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--config <path>`   | The settings (YAML). Write the paths in the settings as relative paths from the current directory                                                                    |
| `--commit <sha>`    | Checks that the test inventories and all run records are from this commit (in the unabbreviated form)                                                                |
| `--check`           | Does not write; compares the recreated content with the current output. If they differ, shows `outdated`                                                             |
| `--fail-on <kinds>` | Lists, separated by commas, the kinds of diagnostics that make the exit code 1. The defaults are as in the table below. With `none`, no diagnostic stops the command |

Write `kind: cbt-report` at the top level of the settings. Settings without `kind` are handled as the deprecated old format (“Old-format settings (deprecated)”).

```yaml
kind: cbt-report
version: 1
contracts: docs/ja/product/cbt-contracts.md
smoke: docs/ja/product/cbt-smoke.md
documents: [docs/ja/product/]
requirements:
  - path: docs/ja/product/bac-checkout.md
test_files: ["tests/**/*.test.ts"]
inventories:
  - path: reports/inventory/vitest.json
suites:
  - name: own
    stage: Own contract tests
    environments: [ci]
    runs: reports/own/
  - name: scenario-release
    stage: Scenario contract tests
    frequency: Before release
    in_scope: false
  - name: consistency
    stage: Contract consistency
    evidence: external
  - name: smoke
    stage: Smoke tests
    environments: [store]
    runs: reports/smoke/
manual_records: records/manual-tests/
internal_tests: tests/internal/
out_dir: reports/cbt/
```

| Field                      | Content                                                                                                                                                                                                                                                                           |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contracts`, `smoke`       | The documents of the contract list and the smoke tests. `smoke` may be omitted if no `suites` has the stage `Smoke tests`                                                                                                                                                         |
| `documents`                | The range in which to check whether the document IDs of the sources of truth exist (files or directories)                                                                                                                                                                         |
| `requirements`             | The requirement documents. Besides `path`, you can write `id` (the short ID written in tags) and `item_pattern` (a regular expression for the form of the item IDs; needed for forms such as `SAC-PERF-01`). Write the population in the table of “Overview” in the contract list |
| `test_files`               | The range of all tests (glob). It is used to find files that match but are not in the test inventory                                                                                                                                                                              |
| `inventories`              | The test inventories written by `collect`                                                                                                                                                                                                                                         |
| `suites[].stage`           | The part before the parentheses in “Stage” of the contract list. Write what is in the parentheses in `frequency`. Only one of the `suites` can have the same stage and frequency                                                                                                  |
| `suites[].environments`    | The environments whose results have to be in place. If even one has no record, the check cannot be performed                                                                                                                                                                      |
| `suites[].runs`            | The directory from which the run records written by `stamp` are read                                                                                                                                                                                                              |
| `suites[].in_scope: false` | A stage not run in this run. Its rows are shown as “Out of scope of this run”                                                                                                                                                                                                     |
| `suites[].evidence`        | For a stage verified by a check that is not a test, such as a type check, write `external`. Its rows are shown as “Verified by another check”                                                                                                                                     |
| `manual_records`           | The location of the records of tests performed by people. A row of a contract whose location is here points to one record file                                                                                                                                                    |
| `internal_tests`           | The location of tests of internal components, which are placed outside the matching                                                                                                                                                                                               |
| `out_dir`                  | The output destination. Do not manage it with Git (put it in `.gitignore`)                                                                                                                                                                                                        |

The following 2 files are written to `out_dir`. If there is a file with the same name that is not an output of this command, it is not overwritten, and the check cannot be performed.

- `cbt-report.json`: The primary output. `docs/specdojo/schemas/v1/cbt-report.schema.yaml` is the authoritative source for its form.
- `cbt-report.md`: A display rendered only from the content of the JSON.
- The generation date and time, absolute paths, and failure messages are not included. Test names appear as they are in the test inventory, so do not put values that must not be output in the names of table-driven tests.

Standard output shows the following 3 lines after the diagnostics. The success of the check and the results of the tests are separate, and test failures do not change the exit code.

```text
output: unchanged (reports/cbt/cbt-report.json, reports/cbt/cbt-report.md)
check: pass (errors 0, warnings 1)
results: passed 12, failed 1, skipped 0, flaky 0, retry_unknown 0, not_run 0
```

| Exit code | Meaning                                                                                                                                                           |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0         | The check passed. It is 0 even if there are failures in the test results                                                                                          |
| 1         | There is a diagnostic of a kind in `--fail-on`, or the output is out of date with `--check`                                                                       |
| 2         | The check cannot be performed (errors in the settings, tables, or inputs; missing records or shards; or differences in the commit or SHA-256). Nothing is written |

Results are shown for each pair of a test and an environment in the rows of the contracts and journeys.

| Result          | Meaning                                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------------------------- |
| `passed`        | Passed the first time                                                                                             |
| `failed`        | Failed                                                                                                            |
| `skipped`       | Skipped                                                                                                           |
| `flaky`         | Passed on a retry by the tool or a re-run in CI. The failures of earlier attempts are not erased                  |
| `retry_unknown` | Passed, but `retry` in the test inventory is 1 or more, and the JUnit XML does not show whether there was a retry |
| `not_run`       | In the test inventory, but there is no result in the report                                                       |

- `all_passed` of a row is true only when the source of truth is decided, there is at least one test, and the result is `passed` in all target environments. Decide whether the gate is passed not only from this value but by the conditions in the testing policy.
- If the same file has a failure that cannot be tied to a test (such as a failure of the file or of `beforeAll` or `afterAll`), `all_passed` is made false even if all tests pass, and the file is shown in `unbound_failure_files`.
- For records of tests performed by people, only whether there is a record is shown. The pass or fail in the record is not read (`result_read` in the JSON is always `false`), and the row is not counted as passed.
- The counts do not include tests that are not tied to any row (such as the tests of `internal_tests`).

The kinds of diagnostics are as follows.

| Kind                   | What it detects                                                                                                                    | Fails by default |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `unknown-source`       | The document ID of the source of truth of a contract is not in `documents` (excluding rows whose source of truth is `_UNDECIDED_`) | Yes              |
| `unknown-id`           | A tag or source of truth that does not fit the format or points to a requirement that does not exist                               | Yes              |
| `contract-untested`    | A contract without a test in the test inventory, or a contract verified by people without a record                                 | Yes              |
| `journey-untested`     | A journey without a test in the test inventory                                                                                     | Yes              |
| `unlisted-test`        | A `describe` that is not in the table compared against, a test outside a `describe`, or a record that no row points to             | Yes              |
| `misplaced-test`       | A test whose `describe` is in the table but whose location differs                                                                 | Yes              |
| `ambiguous-contract`   | A match that applies to several rows                                                                                               | Yes              |
| `journey-name-missing` | A row of a journey without the name of the top-level `describe`                                                                    | Yes              |
| `no-suite`             | A row whose stage and frequency do not match any of the `suites`                                                                   | Yes              |
| `duplicate-test`       | There are 2 or more tests with the same name in the same file and project                                                          | Yes              |
| `duplicate-result`     | There are two results of the same test in the same attempt and environment                                                         | Yes              |
| `uncollected-file`     | A file that matches `test_files` but is not in the test inventory                                                                  | Yes              |
| `uncollected-test`     | A test that is in the report but not in the test inventory (including failures such as those of `beforeAll`)                       | Yes              |
| `missing-attempt`      | In the same CI run, there is a record of a later attempt but no record of an earlier attempt                                       | Yes              |
| `run-error`            | `errors` of a whole Playwright report, or errors that vitest did not catch. The messages are not output                            | Yes              |
| `requirement-untested` | A requirement in the population has neither a row of a scenario contract nor a test with its tag                                   | Yes              |
| `req-tag-misplaced`    | A requirement tag attached to a test that is not of a scenario contract                                                            | Yes              |
| `req-tag-mismatch`     | The requirement of the tag differs from the source of truth of the row of the tied contract                                        | -                |
| `out-of-population`    | A tag that points to a requirement that exists but is outside the population                                                       | -                |
| `undecided-source`     | A row whose source of truth is `_UNDECIDED_`                                                                                       | -                |
| `requirement-unlisted` | A requirement item for which the population table says neither that it is in the population nor that it is excluded                | -                |

- When nested locations (`tests/a/` and `tests/a/b/`) have rows with the same contract name, a test that matches both becomes `ambiguous-contract` and is not tied to either row. If the inner row has no other test, `contract-untested` is also output.
- Rows of journeys are tied only to `suites` of `Smoke tests` without `frequency`.
- `--check` also compares the value of `--fail-on` and the commit of the repository that has the documents. Run it with the same arguments as when the output was created, against the same version.

#### 7.1.1. Language of the output, and names in the input tables

When `output_locale` in the settings is `en`, the headings, table columns, and explanatory text of `cbt-report.md`, and the names of sections, columns, and values that appear in diagnostics and errors, are written in English ([[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]). Contract names, test names, summaries of requirements, and similar text are not translated.

The contract list and the journeys table are read with either of the following names, regardless of the value of `output_locale`. The names of the fixed stages are regarded as the same stage even when the language differs between `suites[].stage` in the settings file and the contract list. The names of other stages and `frequency` are compared as written.

| Kind                            | Japanese                                                                       | English                                                                                                  |
| ------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Sections                        | `概要`, `契約一覧`, `道筋`                                                     | `Overview`, `Contract list`, `Journeys`                                                                  |
| Columns of the population table | `要求の文書`, `項目`, `扱い`, `理由`                                           | `Requirement document`, `Items`, `Treatment`, `Reason`                                                   |
| Values of “Treatment”           | `母集団`, `外す`                                                               | `Population`, `Excluded`                                                                                 |
| Values of “Items”               | `すべて`, or code spans separated by `、`                                      | `All`, or code spans separated by `,`                                                                    |
| Columns of the contract list    | `契約`, `自分か相手か`, `階層`, `正本`, `確かめること`, `段`, `テストの置き場` | `Contract`, `Own or counterpart`, `Layer`, `Source of truth`, `What to verify`, `Stage`, `Test location` |
| Values of “Own or counterpart”  | `自分`, `相手`                                                                 | `Own`, `Counterpart`                                                                                     |
| Values of “Layer”               | `構文`, `振る舞い`, `同期`, `サービスの品質`                                   | `Syntax`, `Behavior`, `Synchronization`, `Quality of service`                                            |
| Fixed stages                    | `導通テスト`, `シナリオの契約のテスト`                                         | `Smoke tests`, `Scenario contract tests`                                                                 |
| Columns of the journeys table   | `道筋`, `通る部品と相手`, `観測点`, `根拠の契約`, `テストの置き場`             | `Journey`, `Components and counterparts`, `Observation points`, `Supporting contracts`, `Test location`  |

The keys of `cbt-report.json` and the values of results, states, and kinds of diagnostics are the same with any setting. `side`, `layer`, and `stage` contain the values in the language written in the contract list and the settings file. `stage` of a journey without `suites` to tie to, and `message` of diagnostics, are written in the language of `output_locale`.

### 7.2. test-docs collect

```bash
npx specdojo test-docs collect --tool vitest --output reports/inventory/vitest.json
npx playwright test --list --forbid-only --reporter=json > reports/playwright-list.json
npx specdojo test-docs collect --tool playwright --input reports/playwright-list.json \
  --output reports/inventory/playwright.json
```

| Option                   | Use                                                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------------------------- |
| `--tool <tool>`          | `vitest` or `playwright`. For other tools, create JSON in the same form yourself                     |
| `--output <path>`        | Where to write the test inventory. The form is `docs/specdojo/schemas/v1/test-inventory.schema.yaml` |
| `--input <path>`         | The JSON of the Playwright list (only with `playwright`)                                             |
| `--vitest-config <path>` | A vitest configuration other than the default (only with `vitest`)                                   |

All tests are collected. When there is filtering, sharding, `.only`, or a loading failure, or when not a single test is collected, the command stops with exit code 2 and writes nothing.

- vitest: The tests are not run, but the test files, setup, and globalSetup are loaded. Do not put processing there that connects to the outside just by being loaded.
- To use requirement tags with vitest, declare all tags to be used in `test.tags` of the configuration, in the form `{ name: "@req:bac-checkout:BAC-01" }`. A tag that is not declared is an error by the default of vitest (`strictTags`).
- Playwright: `--forbid-only` is always required. The JSON of the list keeps no mark of `test.only`, so output created without it is not accepted.
- The Playwright list keeps no commit. Run the creation of the list and `collect` in succession at the same commit.
- What cannot be detected: `grep` written as a single regular expression in the Playwright configuration file, and `retries` changed with `test.describe.configure`, are not kept in the JSON of the list. Do not use them.
- For the number of retries, use only the value in the configuration file. If you override it with a command argument, such as `vitest run --retry=2` or `playwright test --retries=2`, it is not kept in the test inventory, and a test that passed on a retry looks like `passed`. With vitest, setting `retry` to 0 keeps `retry_unknown` from appearing.
- Put the test inventories, reports, run records, and `out_dir` in `.gitignore`. If there are uncommitted files, `dirty` becomes true, and `generate` treats this as a check that cannot be performed.

### 7.3. test-docs stamp

```bash
npx specdojo test-docs stamp --suite own --environment ci \
  --report reports/own/junit-1.xml --format junit --started-at "$started" \
  --run-id "$GITHUB_RUN_ID" --attempt "$GITHUB_RUN_ATTEMPT" --output reports/own/run-1.json
```

| Option                         | Use                                                                                                                                                                                                                         |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--suite`, `--environment`     | The name in `suites` of the settings, and the environment                                                                                                                                                                   |
| `--report`, `--format`         | The report and its format. `junit` for vitest, `playwright` (JSON reporter) for Playwright                                                                                                                                  |
| `--run-id`, `--attempt`        | The CI run, and the attempt number of the re-run (from 1)                                                                                                                                                                   |
| `--shard <index/total>`        | When the tests are sharded (such as `2/4`)                                                                                                                                                                                  |
| `--started-at <date-time>`     | The start date and time. Required for `junit`, because it is not kept in the JUnit XML. For Playwright, it is read from the report                                                                                          |
| `--deployed-version <version>` | The version deployed for the smoke tests. Required for the stage `Smoke tests`. If it is a tag, the command checks that the commit it points to is the same as the current commit. If it is not a tag, also pass `--commit` |
| `--path-prefix <path>`         | The prefix that makes the file paths in the report relative to the repository root. When omitted, it is decided automatically                                                                                               |
| `--output <path>`              | Where to write the run record. It does not write to a file that already exists. The form is `docs/specdojo/schemas/v1/test-run.schema.yaml`                                                                                 |

- Run it even when the tests fail. Keep the records and reports in separate files for each attempt and shard. If there is no record of an earlier attempt, `missing-attempt` results.
- A record points to its report with a relative path from the record. When you move them, move them together.
- For sharded tests, the records of all shards are needed for each attempt. If only the failed shards are re-run, the check cannot be performed, so re-run all shards.
- When the same test is run in several projects with vitest, set `suiteNameTemplate: "{displayName}"` in the JUnit reporter. This is because the project is not kept in the JUnit XML.

### 7.4. Example of CI steps

This is an example for GitHub Actions. The test job performs the collection, execution, and recording, and the report job also gathers the artifacts of earlier attempts and generates the report. When the attempt is included in the artifact names, the earlier attempts remain even after a re-run.

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: npx specdojo test-docs collect --tool vitest --output reports/inventory/vitest.json
      - name: Own contract tests
        run: |
          base="reports/own/$GITHUB_RUN_ATTEMPT"
          started=$(date -u +%Y-%m-%dT%H:%M:%SZ)
          status=0
          npx vitest run tests/own/ --reporter=junit --outputFile="$base/junit.xml" || status=$?
          npx specdojo test-docs stamp --suite own --environment ci \
            --report "$base/junit.xml" --format junit --started-at "$started" \
            --run-id "$GITHUB_RUN_ID" --attempt "$GITHUB_RUN_ATTEMPT" --output "$base/run.json"
          exit "$status"
      - uses: actions/upload-artifact@v4
        if: ${{ !cancelled() }}
        with:
          name: test-results-${{ github.run_attempt }}
          path: reports/
  report:
    needs: test
    if: ${{ !cancelled() }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - uses: actions/download-artifact@v4
        with:
          pattern: test-results-*
          merge-multiple: true
          path: reports/
      - run: npx specdojo test-docs generate --config test-docs.yaml --commit "$(git rev-parse HEAD)"
      - uses: actions/upload-artifact@v4
        if: ${{ !cancelled() }}
        with:
          name: cbt-report-${{ github.run_attempt }}
          path: reports/cbt/
```

- How to keep the artifacts: For normal runs, leave the default retention period of the CI. Only for the run used for a release, keep the derived report, the original reports, the test inventories, and the run records in the same place as the deployment record.
- For tests run only at night or before a release, do not merge them into the report of each commit; make a separate report for each run. Separate the settings file for each kind of run as well, and write `in_scope: false` for the stages that are not run. This is so that results from different points in time do not look like one pass or fail.

### 7.5. Old-format settings (deprecated)

With settings without `kind`, the documents for each test target (`<level>-<term>`, e.g. `atc-cash-sale`) and the trace table (`trc-requirements-to-tests`) are generated from the test reports (JUnit XML and the JSON reporter of Playwright) and the tags and annotations in the test code. Follow the rulebook of each stage (such as `atc-rulebook`) and `trc-requirements-to-tests-rulebook` for the sections and columns of the generated documents.

Because these rulebooks were deprecated (`status: deprecated`), the old-format settings are also deprecated. A notice is output to standard error at each generation. The output, the diagnostics, and the exit codes (1 also for errors in the settings) do not change. The old format is planned to be removed in version 0.21.0 or later. The cases and responses written by hand in the generated documents are neither moved nor deleted automatically, so a person must move what is needed.

```bash
npx specdojo test-docs generate --config test-docs.yaml
npx specdojo test-docs generate --config test-docs.yaml --check
npx specdojo test-docs generate --config test-docs.yaml --fail-on unknown-id
```

| Option              | Use                                                                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--config <path>`   | The generation settings (YAML). Write the paths in the settings as relative paths from the current directory                                            |
| `--check`           | Does not write; if the generated result differs from the existing document, shows `outdated` and exits with exit code 1 (for checking in CI)            |
| `--fail-on <kinds>` | Lists, separated by commas, the kinds of checks that make the exit code 1. The default is `unknown-id,untested`; with `none`, no kind stops the command |

Write the settings in the following form. Put one entry in `catalogs` for each stage (`level`).

```yaml
requirements:
  - path: docs/ja/projects/prj-0001/bac-cash-sale.md
  - path: docs/ja/projects/prj-0001/prj-success-criteria-and-acceptance-criteria.md
    items: [SC-01, AC-01, AC-02]
catalogs:
  - level: atc
    index: docs/ja/projects/prj-0001/atc-index.md
    out_dir: docs/ja/projects/prj-0001/atc
    based_on: [tsp-index, atc-index]
    reports:
      - path: reports/at/results.json
        format: playwright
        path_prefix: tests/acceptance/
    context:
      Release candidate version: "`v1.0.0-rc2`"
    targets:
      - term: cash-sale
        title: Over-the-counter cash sales
  - level: utc
    index: docs/ja/projects/prj-0001/utc-index.md
    out_dir: docs/ja/projects/prj-0001/utc
    reports:
      - path: reports/unit/junit.xml
        format: junit
trace:
  out: docs/ja/projects/prj-0001/trc-requirements-to-tests.md
  levels: [atc, stc]
```

| Field                                 | Content                                                                                                                                                                                                             |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `requirements[].path`                 | A requirement document. The item IDs at the beginning of headings and in the first column of tables (the default form is 2 or more uppercase letters, a hyphen, and digits, such as `BAC-01`) become the population |
| `requirements[].item_pattern`         | The form of the item IDs (a regular expression). Specify it for documents in which the default form does not pick up the IDs or picks up too many                                                                   |
| `requirements[].items`                | The item IDs to include in the population. The other items are handled as requirements that exist but are not included in the population (outside the population)                                                   |
| `requirements[].population`           | When `false`, all items of the document are outside the population                                                                                                                                                  |
| `requirements[].id`                   | The requirement document ID written in tags. When omitted, it is `id` in the frontmatter without the namespace (`bac-sample` for `specdojo:bac-sample`)                                                             |
| `catalogs[].index`                    | The catalog overview (`<level>-index`). The term, the overview, the requirement items to verify, and the supporting specs are read from the target table that has the column `Test code location`                   |
| `catalogs[].targets`                  | Overrides of rows of the target table (`title`, `id`, `requirements`, and `test_paths`), and additions of targets not in the table                                                                                  |
| `catalogs[].reports`                  | The reports. `format` is `playwright` or `junit`. `path_prefix` is added before the file paths in the report (it makes the relative paths from `testDir` of Playwright relative to the repository)                  |
| `catalogs[].traceable`                | Whether the stage is tied per requirement item. By default, it is `true` only for `atc` and `stc` (the requirement and priority columns and the checks on requirements are output)                                  |
| `catalogs[].context`, `trace.context` | Rows to add to “Generation premises” (such as the version, the period of execution, and the acceptance check record)                                                                                                |
| `trace`                               | The output destination of the trace table. When `levels` is omitted, the `traceable` stages are scanned                                                                                                             |

- “Test names and contracts” in the [[specdojo:cbt-test-code-rulebook|Test Implementation (Contract-Based Testing) Rulebook]] is the authoritative source for the format of tags. Write a tag as `@req:<requirement-document-id>:<item-id>`, and the priority as `@p0`, `@p1`, or `@p2`. For Playwright, tags and annotations (`<requirement-document-id>:<item-id>` in the description of `type: "req"`) are read. For JUnit XML, the tags embedded in test names, and `<property name="tags">` and `<property name="req">`, are read. The separator between the describe and the test name is `›` (Playwright) or `>` (Vitest).
- Tests are arranged in the order in which they are written in the files under `Test code location` in the target table, with the rows of the same viewpoint (the top-level describe) kept together. A test without a result in the report (such as one in a report of `playwright test --list --reporter=json`) is `not run`. When the same test has several results (one for each project of Playwright, or several reports), they are combined into one: `failed` if there is any failure, then `flaky`, `passed`, and `skipped` in this order, and `not run` only when there is no other result. A test that passed in a re-run is also `failed` when the report of the earlier failure is listed.
- An unknown `status` of Playwright and a JUnit element that cannot be read as XML are errors, because the result cannot be decided, and no document is written (exit code 1).
- The parts written by hand are carried over from the previous version of the document. The “Manual test cases” section is kept in the documents for each target, and the “Purpose and scope”, “Gaps and responses”, and “Change history and update rules” sections are kept in the trace table. The columns `case_id`, requirement, priority, and result in the table of manual test cases are counted in the counts of the summary, `relations.verifies`, and the trace table. If you correct a generated section by hand, the correction is lost at the next generation.
- `status` in the frontmatter keeps the value of the previous version, and a newly created document is `draft`. The output is formatted with prettier.
- When `output_locale` in the settings is `en`, the generated sections, table columns, and explanations of results are written in English. The columns of the target table are also read with the names `Requirement items to verify`, `Test code location`, `Supporting specs`, and `Display name`. A document created in one language can be recreated with the setting for the other language. Sections and tables written by hand are not translated and are carried over as they are.

The kinds of checks are as follows. The summary of the generated document also shows the tests and requirement items concerned.

| Kind                 | What it detects                                                                                                                         | Stops by default |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `unknown-id`         | Tags, manual test cases, and requirement items in the target table that point to an ID that does not exist in the requirement documents | Yes              |
| `untested`           | Requirement items in the population that have neither a test nor a manual test case in any stage (requirements without a test)          | Yes              |
| `out-of-population`  | Tags that point to a requirement that exists but is outside the population                                                              | -                |
| `unassigned-in-term` | Tags that point to a requirement not assigned to that term in the target table (only for `traceable` stages)                            | -                |
| `missing-in-term`    | Requirement items assigned to that term that have neither an active test nor a manual test case                                         | -                |
| `unmapped-test`      | Tests that are not under `Test code location` of any target                                                                             | -                |

## 8. Related guides

| Details                               | See                                                                         |
| ------------------------------------- | --------------------------------------------------------------------------- |
| Overview of the CLI and initial setup | [[specdojo:waza-guide\|Waza Guide]]                                         |
| Schedule design                       | [Schedule Design Guide](../guides/schedule-design-guide.md)                 |
| Schedule execution operation          | [Schedule Execution Operation Guide](../guides/schedule-operation-guide.md) |
| plan/result                           | [plan/result Life Cycle Guide](../guides/plan-result-lifecycle-guide.md)    |
