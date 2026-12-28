---
specdojo:
  id: specdojo:pm-members-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: yaml
  recipe: specdojo:pm-members-recipe
  sample: specdojo:pm-members-sample
  template: specdojo:pm-members-template
  based_on:
    - specdojo:people-and-organization-definition-standard
  translated_from:
    locale: ja
    source_hash: 1e65b6c5860e7dd1dab300309bf74a7fe4cf0083e3e194d4b3f8b5793c5d7ff5
    date: "2026-12-28"
---

# Project Member Definition Rulebook

These criteria define the human executing parties and their corresponding Role codes in `pm-members.yaml`.

## 1. General policy

- The target is the human member roster of a project. Do not include the execution definitions of agents.
- Follow the [[specdojo:people-and-organization-definition-standard|People and Organization Definition Standard]] for the distinction between Role, Member, and `owner`, and for the handling of published information.
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository.

## 2. Position in the documentation and term definitions

| Information                                                       | Authoritative source             |
| ----------------------------------------------------------------- | -------------------------------- |
| Identity, contact information, and multiple roles held, of humans | `pm-members.yaml` of the project |
| Identity and selection attributes of agents                       | `.specdojo/agent-members.yaml`   |
| Startup commands of providers                                     | `.specdojo/exec-defaults.yaml`   |

## 3. File naming and IDs

- The filename is `pm-members.yaml`, and the recommended location is `docs/ja/projects/<project-id>/030-project-management/`.
- `id` must be `<project-id>:pm-members`, and `project_id` must match the project ID of the location.
- `members[].nickname` must be 1 to 63 characters; the first is a lowercase letter or a digit, and the rest are lowercase letters, digits, `_`, and `-`.

## 4. Recommended frontmatter

Because the file is standalone YAML, put the metadata fields at the root. `docs/specdojo/schemas/v1/pm-members.schema.yaml` is the authoritative source for the allowed keys and types.

| Field        | Value                                             | Required | Description                            |
| ------------ | ------------------------------------------------- | -------- | -------------------------------------- |
| `id`         | `<project-id>:pm-members`                         | Yes      | Document ID                            |
| `type`       | `project`                                         | Yes      | Document type                          |
| `status`     | `draft` / `ready` / `deprecated`                  | Yes      | Status                                 |
| `title`      | `Member Definition: <project-name>`               | Yes      | Display name                           |
| `rulebook`   | `specdojo:pm-members-rulebook`                    | Yes      | ID of this rulebook                    |
| `based_on`   | Array of the IDs of the documents it is based on  | Optional | Documents it is based on               |
| `supersedes` | Array of the IDs of the old documents it replaces | Optional | Replacement relationship               |
| `version`    | Integer of 1 or more                              | Yes      | Version                                |
| `project_id` | Target project ID                                 | Yes      | Matches the project ID of the location |

## 5. Content requirements

| Element   | Required | Content                                                      |
| --------- | -------- | ------------------------------------------------------------ |
| `members` | Yes      | Array of human members                                       |
| `rules`   | Optional | Operating rules specific to the project for using the roster |

The corresponding schema takes precedence for which fields of `members[]` are required. Although `roles` is optional in the higher-level People and Organization Definition Standard, it is required in this format, with one or more entries. The schema passes `[]`, but the higher-level standard defines `[]` as being for general-purpose agents, so do not use it for a human member.

| Field                | Required | Content                                                                                             |
| -------------------- | -------- | --------------------------------------------------------------------------------------------------- |
| `nickname`           | Yes      | Stable identifier used in the CLI and the history                                                   |
| `display_name`       | Yes      | Display name that can be published                                                                  |
| `email`              | Optional | Contact information that can be published, or `null`                                                |
| `roles`              | Yes      | One or more Role codes that exist in `pm-roles.yaml`, without duplicates                            |
| `type`               | Yes      | Fixed to `human`                                                                                    |
| `persona`            | Optional | Short label that shows the attitude to work                                                         |
| `focus`              | Optional | Array of the viewpoints given weight                                                                |
| `scheduler_strategy` | Optional | `critical-first` / `fifo`                                                                           |
| `note`               | Optional | Additional information that can be published, such as availability and the range of final decisions |

## 6. Writing guidance

### 6.1. Human members

- When personal names are not needed, use role-based nicknames such as `po` or `store-owner`, and role-based display names.
- Write multiple roles as in `roles: [PO, BA]`.
- When contact information cannot be published, do not fill it in by guessing; use `email: null`.

### 6.2. Verification and consistency with the combined roster

- Check conformance to the schema by confirming that `npx specdojo-docs-lint yaml-schema --schema docs/specdojo/schemas/v1/pm-members.schema.yaml --data <path of pm-members.yaml>` ends with exit code 0.
- The specdojo CLI checks the uniqueness of nicknames after combination when it loads the rosters. It is a pass if an exec command that takes `--by` does not stop with `Duplicate member nickname '<nickname>' across ...`; if it stops, change one of the nicknames.
- Use only the registered values of `members[].nickname` in `--by` and execution events.
- When `type: agent` remains in `pm-members.yaml`, move it manually to `.specdojo/agent-members.yaml`.

### 6.3. Maintenance rules

- Limit `rules` to publication constraints and the handling of a replacement that are specific to the project, and do not restate common standards or the schema.

## 7. Prohibited content

| Prohibited content                                                                                        | Reason                                                                         |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Writing a member with `type: agent`                                                                       | The responsibility boundary with the protected settings is lost                |
| Writing `provider`, `command`, `mode`, or `stage_role`                                                    | The execution settings of agents could be changed from a deliverable           |
| Changing a nickname after it has been recorded in the execution logs (on a replacement, add a new member) | What the history refers to becomes unclear                                     |
| Writing a human member with `roles: []`                                                                   | It can no longer be distinguished from the notation for general-purpose agents |
