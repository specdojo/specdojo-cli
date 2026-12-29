---
specdojo:
  id: specdojo:tsd-rulebook
  type: rulebook
  deliverable_type: architecture
  status: draft
  recipe: specdojo:tsd-recipe
  sample: specdojo:tsd-sample
  template: specdojo:tsd-template
  translated_from:
    locale: ja
    source_hash: cee2f0f8e642e9c0c5f50c8d1e4fc5961950700bece0023cede765ec2cc522b0
    date: "2026-12-29"
---

# Detailed Technology Stack Definition by Technology Area (TSD) Rulebook

`tsd-<term>.md` defines the structure, settings, and usage procedures of the adopted technologies and execution platform. In initial setup, connection settings, and daily use, it is a document for judging whether the structure can be reproduced in the target environment, and whether the adopted settings have been applied and everything is working normally.

## 1. General policy

- Make the unit of one document a technology area, a connection relationship, or a series of usage situations. One document may include multiple technologies that share a purpose.
- Distinguish adopted values, recommended values, optional choices, and unresolved matters, and do not fill in product names, versions, capacities, or degrees of parallelism that have no basis. For an unresolved matter, write the open question and its impact (the interim handling).
- Split initial setup, connection settings, and daily use into separate documents as needed, and keep one authoritative source for each setting.
- Write the settings, commands, and auxiliary scripts needed for reproduction. The internal design of the application, detailed API specifications, and the full text of SQL are out of scope.
- **Common operation**: Follow the member definitions of the adopting project for the roles of creation, maintenance, and checking, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the business operation check.
- **What to update on a revision or retirement**: When you revise or retire a TSD, check the list in `tsd-index` (adopted technologies, categories, and navigation links), the separate documents for connection settings and daily use whose `based_on` includes this document, and the descriptions of differences from the TSD of the platform that this document presupposes.

## 2. Position in the documentation

| Document or information                             | Division of roles with the TSD                                                                              |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `tsd-index`                                         | Leads to the details from the list of adopted technologies, categories, and responsibilities                |
| `tsd-<term>`                                        | The authoritative source for the structure, adopted settings, and reproduction procedure of the target area |
| Separate document for connection settings           | Client settings that presuppose the installation of the platform                                            |
| Separate document for daily use                     | Connecting, reconnecting, starting, and stopping after the initial setup                                    |
| Higher-level design and non-functional requirements | The demarcation of responsibilities, the quality needs, and the basis for adoption decisions                |
| Operations design and operations procedures         | The team structure, SLOs, incident response, and backup policy                                              |

- In a separate document, show at the beginning the situation it covers (initial setup, connection settings, or daily use), the prerequisite documents, and the start conditions, and write only the differences that the document defines. Refer to the common settings and the technology stack index, and even when a procedure is delegated to another separate document, keep the method of checking that it is complete.
- The operations design is authoritative for the policy that it decides (such as the purpose, retention period, and number of generations of backups). In the TSD, write the commands for taking, transferring, and restoring backups, the setting values that reflect the policy (such as the retention period and the time at which backups are taken), and how to check them. When you write a value that reflects the policy in the TSD, also show the operations design as its basis.

## 3. File naming and IDs

- Use `tsd-<term>.md` for the file name, and make `<term>` lowercase letters, digits, and hyphens that represent the target technology, platform, or connection relationship.
- You may distinguish the use, such as `tsd-<technology>-<client>.md` for connection settings and `tsd-<environment>-usage.md` for daily use.
- Make the `id` correspond to the stem of the file name, and for the location, follow the structure of the project and place the document in the same set of documents as `tsd-index.md`.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                      | Required | Description                                                                                                                                                                                                                                                                                                |
| ---------- | ---------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `architecture`                                             | Yes      | Type of the design deliverable                                                                                                                                                                                                                                                                             |
| `rulebook` | `specdojo:tsd-rulebook`                                    | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                                                                                           |
| `part_of`  | Array of IDs such as that of the `tsd-index` it belongs to | Optional | An array of IDs such as that of the `tsd-index` it belongs to is recommended                                                                                                                                                                                                                               |
| `based_on` | Higher-level design or platform definition                 | Optional | Specify when there is a direct basis for the structure or settings. In a separate document for connection settings or usage procedures, include the platform document that it presupposes. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

The following are requirements for the content, and combining, splitting, and reordering sections is permitted.

| Content                                     | Required    | Purpose and writing requirements                                                                                                                                                                                         |
| ------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Overview and position in the documentation  | Yes         | Shows for which work and decisions the document is used, its purpose, the scope and what is out of scope, and the division of responsibilities with other documents                                                      |
| Target environment and prerequisites        | Yes         | Shows the OS, execution environment, necessary permissions, installed dependencies, and necessary resources. For an item with no special prerequisite, states that fact                                                  |
| Overall structure and connection paths      | Conditional | When multiple hosts, processes, or clients are used, shows the placement, roles, direction of communication, and range of exposure                                                                                       |
| Adopted technologies and settings           | Yes         | Maps the use, the version, model, and setting values to adopt, the scope of application, the reason, and the constraints                                                                                                 |
| Installation and initial settings           | Conditional | When initial setup is covered, shows the place of execution, the order, what is changed, and how to integrate with existing settings                                                                                     |
| Connection settings and handling of secrets | Conditional | When connecting to an external service or another execution environment, shows the connection method, the authentication method, the correspondence of identifiers, and how secrets are obtained, stored, and referenced |
| Operation check                             | Yes         | Separates the check of the prerequisites from the check of final use, and shows the check method, the expected result, and where to go to isolate the cause on failure                                                   |
| Continued use and operation                 | Conditional | When matters such as resident processes, long-running execution, and reconnection are covered, shows starting, stopping, and resuming, the persistence of settings, and the state lost on a rebuild                      |
| Constraints and troubleshooting             | Yes         | Shows the known constraints, the places to check by symptom, and the workarounds. Leaves unchecked conditions in a form that shows they are unchecked                                                                    |
| Update, recovery, and removal               | Conditional | When an existing environment is changed, shows how to switch back, whether it can coexist with the old method, and the range of settings and data to keep or delete                                                      |
| Reference information                       | Optional    | Shows the official information that is the basis for decisions and procedures, the versions and dates checked, and navigation links to related documents                                                                 |

## 6. Writing guidance

### 6.1. Target environment and demarcation of responsibilities

- Distinguish the connection source terminal, the host, and the containers in a structure diagram or a mapping table, and make the names consistent with the place of execution of each operation.
- Identify where to install, where settings are saved, the working directory, and the executing user.
- Tie the constraints of the OS, hardware, resources, and degree of parallelism to the reasons for adoption, and separate the verified structure from general recommendations.
- Good example: “Start it on the host, and check connectivity from the connection source container.” Bad example: Only “execute it on the terminal”, without identifying the place.

### 6.2. Table of adopted settings

| Column                    | What to write                                                                     |
| ------------------------- | --------------------------------------------------------------------------------- |
| Target and use            | The component or usage situation to which it applies                              |
| Setting item              | The name of the item in the product or settings file                              |
| Adopted value and version | The value, unit, version, model ID, and so on                                     |
| Scope of application      | The range in which it is effective, such as the user, the project, or the process |
| Reason and constraints    | The basis for adoption, compatibility, and constraints on resources               |
| How to apply and check    | Whether a restart is needed, and how to check the effective value                 |

Show the order of priority of settings files and environment variables and where they are applied, and for GUI settings, the names of the items on the screen, where they are saved, and the conditions under which they are applied. The decision criterion is that a row of the table can be traced to the operation that applies it and to the check result. Good example: List the adopted value, scope of application, and check command for `max_connections`. Bad example: Write only “set it to the recommended value”, without showing the value and the check method.

### 6.3. Installation and change procedures

- In ordered steps and code blocks with a language identifier, show the shell, the place of execution, and the preconditions.
- Distinguish an addition, a partial change, and a full replacement, and write how to integrate with the existing provider and user settings.
- Separate installation, starting, restarting, and stopping, and attach the impact of permission changes and data deletion and the checks to make beforehand.
- For a migration, show how to stop the old method, avoid conflicts, and switch back; for a removal, separate keeping and deleting settings, authentication state, and data.
- Good example: Keep the existing connection destinations and add the target item. Bad example: Replace the whole existing file with the setting example unconditionally.

### 6.4. Operation check and isolating causes

| Column                        | What to write                                                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------------------- |
| What is checked               | The connection, application of settings, functions used, and so on                                 |
| Place of execution and method | A command, GUI operation, log check, and so on                                                     |
| Expected result               | The conditions for the assessment, such as output items, states, and response content              |
| Where to check on failure     | The prerequisite dependencies, storage locations, logs, and the next steps for isolating the cause |

- Depending on the target, check startup, connectivity, authentication, the identifiers of models and providers, and final use in stages.
- For the expected result, avoid copying the display as it is, and show the items for judging pass or fail according to the version and environment.
- Show the environment of the check, the unchecked conditions, and the remaining check methods, and do not treat what has not been done as a success.
- Good example: Write the item for the assessment, such as “`SHOW timezone;` returns `Asia/Tokyo`”. Bad example: Paste the full output at execution, without showing where pass or fail is judged.

### 6.5. Continued use and saving of state

- Distinguish reconnecting, resuming processing, restarting a process, and the range of automatic recovery.
- Show the settings, authentication state, data, and sessions that are kept and lost on a restart and a rebuild.
- For resource constraints and long-running execution, show the items to monitor, the normal range, and the conditions for reducing processing.
- Good example: Distinguish reconnecting after a disconnection from resuming the processing. Bad example: State that processing in progress also resumes automatically as long as the history is saved.

### 6.6. Connection settings and handling of secrets

- Write the connection method, publishable ports, generic host names, and the API base if they are needed for reproduction.
- For specific host names, accounts, and URLs, decide whether they may be published, and if they are confidential, make them placeholders.
- For credentials, show how to obtain, store, and reference them instead of the actual values, and handle them the same way in setting examples and output examples.
- Good example: Place `<TOKEN>`, and show how to inject it from secret management at execution. Bad example: Paste a URL with an actual token or the full text of the authentication settings.

## 7. Prohibited content

| Prohibited content                                                                                             | Reason                                                                      |
| -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Listing procedures with different places of execution or conditions of application without distinguishing them | Settings are changed in the wrong environment or with the wrong permissions |
| Writing an unchecked structure as checked, or settings that have not been adopted as adopted                   | The premises of execution and decisions become wrong                        |
| Managing the settings of the technology stack index or other TSDs as authoritative in multiple places          | The structures disagree at an update                                        |
| Packing unrelated technology areas or independent purposes of use into one document                            | The scope of application and the unit of maintenance become unclear         |
| Instructing to stop, delete, or rebuild without showing the impact on state and data                           | State needed for recovery and continued use is lost                         |
