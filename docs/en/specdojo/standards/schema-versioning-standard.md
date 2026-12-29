---
specdojo:
  id: specdojo:schema-versioning-standard
  type: standard
  status: draft
  translated_from:
    locale: ja
    source_hash: 7e4e67cdd6f45b917be09c09d9b20a2b060098fdf6992f297c1f805422400ffa
    date: "2026-12-29"
---

# Schema Versioning Standard

This standard defines the conditions for raising the version (`v1` / `v2`) of the schemas under `docs/specdojo/schemas/`, and the rules for migration when it is raised.

## 1. Purpose and scope of application

- Target: The sets of schemas in `docs/specdojo/schemas/v<N>/` (language-neutral) and `docs/ja/specdojo/schemas/v<N>/` (language-specific).
- Represent the version only by the schema directory name `v<N>` (`N` is an integer starting from 1).
- `schema_version` in runtime JSON (such as `exec-evidence` and `pipeline-state`), and `v` in exec events and register events, are versions of those data formats, and are managed independently of the version in this standard (the directory name). Follow the [[specdojo:record-event-versioning-guide|Record Event Versioning and Migration Guide]] for how to raise `v` of an event and `schema_version` of `exec-evidence` and `pipeline-state`. Even when these versions are raised, stay at `v1` as long as the schema also accepts the old format.
- This standard does not cover procedures. Write how to proceed with a migration in the migration notice (`templates/notices/`) and `CHANGELOG.md`.

## 2. Basic policy

- Give priority to not breaking the existing documents and YAML of users, and raise the version only when it is necessary. Until `1.0.0` is released, an exception is allowed only for changes whose correction is determined mechanically.
- The unit in which the version is raised is the whole set of schemas (the directory).
- Always include a change that raises the version in “Migration notes” of the CHANGELOG of a minor or higher version of `specdojo`, and write the reason for raising the version and what has to be rewritten.

## 3. Normative rules

### 3.1. Changes made while staying at `v1` (changes that keep compatibility)

Make the following changes while staying at `v1` (must). The condition is that existing documents and YAML pass the checks with both the schema before the change and the schema after it.

| Change                                                              | Decision                                                                                                                                                           |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Adding an optional key                                              | Compatible. Stay at `v1` as long as it is not put in `required`.                                                                                                   |
| Adding a value to an `enum`                                         | Compatible only when the readers (checks and generation) allow unknown values. When they do not, raise the version to `v2` (exceptions are shown below the table). |
| Adding to or correcting `description` / `examples`                  | Compatible.                                                                                                                                                        |
| Loosening a constraint (widening a `pattern`, lowering `minLength`) | Compatible.                                                                                                                                                        |
| Adding a new schema file                                            | Compatible. The only effect is that new documents and YAML come under the checks.                                                                                  |

- Exception for `enum`: Add values to `type` of exec events and `action` of register events while staying at `v1`, even when an old CLI stops at the unknown value. Follow `Changes that raise the version and changes that do not` in the [[specdojo:record-event-versioning-guide|Record Event Versioning and Migration Guide]] for the cautions in the CHANGELOG.
- How to check the condition: In the SpecDojo repository, without changing the existing documents and YAML, run `npm run validate:schema` (YAML and JSON data) and `npm run lint:fm` (the frontmatter and body structure of Markdown) on everything, once with the schema before the change and once with the schema after it, and confirm that both pass.

### 3.2. Changes that raise the version to `v2` (changes that break compatibility)

Raise the version to `v2` for a change that falls under any of the following (must). Until `1.0.0` is released, this excludes changes that fall under “Exception until 1.0 is released”.

- A change that makes existing documents or YAML fail the checks. Examples: adding a required key (including when the migration that corrects the existing documents is done within the same version), renaming or removing a key, changing a type, removing a value from an `enum`, tightening a constraint, and changing `additionalProperties` from allowed to prohibited.
- A change in the meaning of a key (the same value comes to have a different meaning).

### 3.3. Exception until 1.0 is released

Until `1.0.0` of `specdojo` is released, a change under “Changes that raise the version to `v2`” that makes existing documents or YAML fail the checks may be made while staying at `v1`, only when all of the following are met (may).

- It is included in a minor version of `specdojo`. It is not included in a patch version.
- The correction is determined mechanically, such as adding one line. Changes to the meaning, name, or type of a key are not covered.
- “Migration notes” of the CHANGELOG and the migration notice state the target and the correction.
- The “Results” section of the ticket states the reason for using this exception, and the number of documents that newly fail within the range checked.

From `1.0.0` on, this exception is not used.

### 3.4. Period for keeping `v1` and how schemas are read

- Bundle `v1` from the minor release that issues `v2` until at least the second minor release after it (should).
- After issuing `v2`, freeze the `v1` schemas and do not change their content, including by changes that keep compatibility. Only when an error needs to be corrected, write the reason in the CHANGELOG and correct it.
- Readers check with the version that the following declarations and mappings point to. Until the migration is finished, keep them pointing to `v1`, and do not switch automatically to the latest bundled version.
  - YAML data files: The modeline at the beginning (`# yaml-language-server: $schema=<reference>`). `<reference>` is a relative path if the language-neutral schema is in the repository, and otherwise the published URL (`https://docs.specdojo.org/schemas/v1/<name>.schema.yaml`). At the check, a published URL is read as the installed schema of the same version. Treat YAML that has neither a modeline nor a declaration that skips the check as an error.
  - Markdown: There is no field in the document that declares the version. The version of the schema mapped to the target glob in `.remarkrc.yaml` is used.
- Also include the version that removes `v1` in “Migration notes” of the CHANGELOG, and before the removal, make `doctor` able to report the remaining references to `v1`.

### 3.5. Rewriting references to `$schema`

- In YAML data files, rewrite the reference in the modeline from `v1` to `v2`. Cover both relative paths and published URLs, and make a published URL `https://docs.specdojo.org/schemas/v2/<name>.schema.yaml`.
- For Markdown, reassign the globs of the documents to be migrated to the `v2` schemas in `schemaRules` of `@specdojo/docs-lint/remark/frontmatter-ajv2020` (frontmatter) and in `schemas` of `@specdojo/docs-lint/remark/md-content` (body structure) in `.remarkrc.yaml`. `schemaRules` uses only the first rule that matches, so while old documents remain, place the more specific `v2` globs first.
- Also align to the same version the settings for VS Code (`yaml.schemas` that the `devcontainer` scaffold writes) and the schemas that point to other schemas with `$ref`.
- In SpecDojo itself, also cover the hard-coded schema paths and published URLs in `src/`, `packages/docs-lint/src/`, and `templates/` (the schemas to load, and the modelines of the YAML to generate) and `validate:schema:*` in `package.json`. Also look for places that assemble the path from separate parts, such as `"schemas", "v1"`.
- For rewriting on the user side, do what can be corrected mechanically with a migration tool placed in `dist/migrations/` of the distribution, and write what cannot in `steps` of the migration notice. Write an executable step in `run` of the notice, an operation on configuration keys in `edit_config`, and a step that a human performs in `manual`, so that the update tool `@specdojo/update` can handle them as a plan.

### 3.6. Migration notices and the update tool

[notice.schema.yaml](../../../specdojo/schemas/v1/notice.schema.yaml) is the authoritative source for the fields of a notice and the form of its conditions, and `Migration notices (notice)` in the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]] for how notices are displayed and filed.

- When you raise the version, always add a migration notice to `templates/notices/<id>.yaml` (must).
- In `applies_when`, write that there are files that may refer to `v1`, with conditions on locations and names (such as `dir_has_files` and `files_match`). When you do not use conditions on the content, have the user confirm in `steps` whether references to `v1` actually remain.
- Set `versions.min` to the version that bundles `v2`, and `versions.below` to the version that stops bundling `v1`. Until the version that stops bundling it is decided, do not write `versions.below`, and do not end the notice while `v1` is bundled.
- Write `steps` in the order of the step that confirms the targets and their number (`--dry-run` for a migration tool), the rewriting, and the check. Write in `verification` the checks to pass after the migration (`validate:schema`, `exec validate`, and lint).
- When installing the new version leaves a step that can only be done with the old version, specify `when: before_install` and `version: installed` in `run`. Make the execution order explicit: `edit_config` for rewriting settings, `when: after_install` and `version: target` for a step to run with the new version, and `manual` for work that a human performs.
- `@specdojo/update` shows the plan and runs the steps after confirmation. `--dry-run` only displays it, and `--yes` skips the confirmation but stops at a step that a human performs. A step written as a string is treated as manual work, and is shown before the installation when it has `before_update: true`, and after the installation otherwise.
- Use `npx @specdojo/update` to update from 0.18.x or earlier. `specdojo update` in 0.19.0 and later delegates to the tool. `notice list`, `notice apply`, and `doctor` are responsible for display and filing, and do not run migration commands.

## 4. Prohibited content

- Do not include in `v1`, in order to avoid a change that raises the version to `v2`, a change that does not meet the conditions of “Exception until 1.0 is released” (because a change that breaks compatibility slips into `v1`).
- Do not raise the version at different times for different schemas, such as placing only one file in `v2` (because the consistency of references breaks down).
- Do not give an individual schema file a separate version number (because there would be two ways of representing the version).

## 5. Maintenance and revision rules

- In a change that alters a schema, compare it with “Changes made while staying at `v1` (changes that keep compatibility)”, “Changes that raise the version to `v2` (changes that break compatibility)”, and “Exception until 1.0 is released”, and write how the version is handled in the “Results” section of the ticket.
- Revision trigger: When `v2` is actually issued. When `1.0.0` is released, remove “Exception until 1.0 is released”. When `v2` is issued, check again the following matters that are not yet supported.
- _UNDECIDED_: The current implementation does not support the following matters; decide how to support them before issuing `v2`.
  - Declaring the version in each Markdown document, and selecting the schema by that declaration (at present, it is selected only by glob).
  - Reading `v1` and `v2` separately for the schemas that the CLI itself reads by hard-coded paths.
  - Detecting the remaining references to `v1` with `doctor`.
