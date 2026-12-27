---
specdojo:
  id: specdojo:pm-roles-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: yaml
  recipe: specdojo:pm-roles-recipe
  sample: specdojo:pm-roles-sample
  template: specdojo:pm-roles-template
  based_on:
    - specdojo:people-and-organization-definition-standard
  translated_from:
    locale: ja
    source_hash: dfabeada0c96aa8dab054fddf93c7dfe949bb1ca4814b4e0ad2c742cd3cc283f
    date: "2026-12-28"
---

# Role Definition Rulebook

These rules are for recording the role codes adopted in the organization definition as a machine-readable list in `pm-roles.yaml`, and for connecting the schedule, RACI, and member definitions with the same vocabulary of responsibilities.

## 1. General policy

- Separate whether there is a dedicated person from whether the role code is adopted, and keep in the list the roles that are needed as vocabulary of responsibilities.
- Refer to the higher-level standard for common responsibilities and for adoption patterns by scale, and briefly add only project-specific handling.
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation

The [[specdojo:people-and-organization-definition-standard|People and Organization Definition Standard]] is the authoritative source for the common terms and standard roles.

| Managed in                                         | Information and connections it is responsible for                                                                              |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `pm-organization.md`                               | Authoritative source for the adopted and unadopted codes, usable `owner` values, rationale for adoption, and revision triggers |
| `pm-roles.yaml`                                    | Machine-readable destination to which the adopted codes, formal names, and project-specific notes are copied                   |
| `pm-members.yaml` / `.specdojo/agent-members.yaml` | Human / agent executing parties, their corresponding roles, and the multiple roles they hold                                   |
| Schedule / `pm-raci.md`                            | Refer to the codes as `owner` / as the columns of the division of responsibilities                                             |

## 3. File naming and IDs

- The recommended location is `docs/ja/projects/<project-id>/030-project-management/pm-roles.yaml`, the same directory as the organization definition and the member definition.
- The ID must be `<project-id>:pm-roles`, and `project_id` must match the project where the file is placed.
- Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the common rules.

## 4. Recommended frontmatter

Because this is a standalone YAML file, place the metadata fields at the top level at the beginning of the YAML. `docs/specdojo/schemas/v1/pm-roles.schema.yaml` is the authoritative source for the allowed keys, requirement levels, types, and value constraints.

| Field        | Value                                  | Required | Description              |
| ------------ | -------------------------------------- | -------- | ------------------------ |
| `id`         | `<project-id>:pm-roles`                | Yes      | Document ID              |
| `project_id` | ID of the project where it is placed   | Yes      | Target                   |
| `title`      | Display name                           | Yes      | Display name             |
| `type`       | `project`                              | Yes      | Document type            |
| `status`     | `draft` / `ready` / `deprecated`       | Yes      | Status                   |
| `version`    | Version                                | Yes      | Version                  |
| `rulebook`   | `specdojo:pm-roles-rulebook`           | Yes      | ID of this rulebook      |
| `based_on`   | Array of IDs of the basis documents    | Optional | Basis documents          |
| `supersedes` | Array of IDs of old documents replaced | Optional | Replacement relationship |

## 5. Content requirements

The template in the frontmatter is the authoritative source for the skeleton, and the corresponding schema for the structure and types.

| Key                    | Required / optional | Purpose and content requirements                                                                                                  |
| ---------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `roles`                | Required            | Array of all adopted codes. It includes `PO`, and the codes are unique. It matches the adopted set in the organization definition |
| `roles[].code`         | Required            | Identifier that connects the downstream `owner`, RACI, and member definitions                                                     |
| `roles[].name`         | Required            | Identifies the responsibility by the formal name in the higher-level standard                                                     |
| `roles[].project_note` | Optional            | Project-specific handling. Omit it when there is nothing to add                                                                   |

## 6. Writing guidance

### 6.1. Metadata fields and basis

When a catalog is used, limit `based_on` to the transitive closure of the dependencies.

| Decision point         | Good example                                                                             | Bad example                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Selection of the basis | Specify the ID of the organization definition in which the adoption policy was confirmed | List the documents in the same directory without checking them |

### 6.2. Adoption range of `roles`

Do not confuse the adopted set with its subset of usable `owner` values. For the listing order, the definition order of the higher-level standard is recommended. Right after introduction, while there is no organization definition yet, the adopted set is all eight standard roles; when you create the organization definition, match the set to its adoption decisions.

| Decision point                              | Good example                                                            | Bad example                                                       |
| ------------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Minimum structure                           | Copy the adopted set including `PO`, which takes on the final decisions | Look only at the actual work, and list only `BA` and `QE`         |
| Handling when a person holds multiple roles | Keep the adopted `PM` as the vocabulary for management tasks            | Remove `PM` for the sole reason that there is no dedicated person |

### 6.3. `roles[].code` and `roles[].name`

Limit `code` to the standard codes in the schema: `PO`, `PM`, `BA`, `ARC`, `DEV`, `QE`, `UX`, and `OPS`. Map `name` to the formal names in the People and Organization Definition Standard, and do not replace it with a person in charge or a job title.

| Decision point | Good example                                         | Bad example                       |
| -------------- | ---------------------------------------------------- | --------------------------------- |
| Identifier     | Use `code: PM` with the same notation downstream too | Use `code: project-manager-agent` |
| Formal name    | `name: Project Manager`                              | `name: Head of Development`       |

### 6.4. `roles[].project_note`

Describe in one line project-specific handling, such as the focus of a responsibility or the conditions for assigning a dedicated person. Leave general responsibilities and rationale for adoption to their respective authoritative sources. Identify unresolved matters with `_UNDECIDED_:` and matters waiting for confirmation or additions with `_TODO_:`, and show the open question and its impact on the adoption range and downstream references.

| Decision point                      | Good example                                                                                 | Bad example                                                                     |
| ----------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Condition that allows a decision    | If the weekly management keeps falling behind, the PO decides whether to have a dedicated PM | Manage as needed                                                                |
| Project-specific content            | The acceptance check emphasizes stockouts and missed entries in the shop                     | Copy the full text of the quality responsibilities in the higher-level standard |
| Separation from the executing party | Executing parties are managed in the member definitions                                      | A specific individual or agent takes charge of PM                               |

### 6.5. Consequential updates on a change and judging completion

Carry out the acceptance check in the following order.

1. Validate with `pm-roles.schema.yaml`. In the SpecDojo development repository, check that `npm run validate:schema:file -- --schema docs/specdojo/schemas/v1/pm-roles.schema.yaml --data <target-file>` ends with exit code 0.
2. The uniqueness of whole array elements in the schema cannot detect every duplicate code, so separately check that there are no duplicate codes, that the codes match the adopted set in the organization definition, and that the code and formal name pairs match those in the higher-level standard.
3. Compare the references in `owner` of the WBS and schedule, the RACI, the human and agent member definitions, and the viewpoints, and confirm that there are no undefined codes. If the adoption decisions and the downstream references differ, check which to correct; when a role is deleted, also check where its responsibilities are transferred.

| Decision point         | Good example                                                                                        | Bad example                                                      |
| ---------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Completion of a change | The comparison results for the adopted set, names, and downstream references all match              | Treat the change as complete only because the YAML syntax passed |
| Deletion of a role     | Remove it after checking the reference values in use and where its responsibilities are transferred | Delete only the code when the dedicated person leaves            |

## 7. Prohibited content

| Prohibited content                                                                              | Reason                                                                                                            |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Managing rationale for adoption or the assignment of multiple roles with keys not in the schema | It impairs the compatibility of machine processing and the responsibility boundaries of the authoritative sources |
