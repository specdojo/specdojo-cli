---
specdojo:
  id: specdojo:clis-rulebook
  type: rulebook
  deliverable_type: ui
  status: draft
  target_format: markdown
  template: specdojo:clis-template
  sample: specdojo:clis-sample
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: 8699d9681e9eb743522b3ea9612d212a234709122e711e56ff64d21d769ed3fe
    date: "2026-12-28"
---

# CLI Specification (CLIS) Rulebook

These rules define the criteria for defining, for the group of CLI commands that the system itself provides, the purpose of use, the operation flow, the key points of input and output, and the decisions and recovery at exit.

## 1. General policy

- Make one file cover the group of commands of one business purpose or functional area, and map the issues of the users to the results achieved.
- For direct operation by people and for the setup and monitoring of automatic execution, describe the intended users, the start conditions, and how to check the results.
- Classify a CLIS as `ui`, as the operation specification on the user side, and classify a contract by which the system calls an external command as `api`, as `ifx-cmd`.
- The command reference is the authoritative source for syntax, arguments, and default values, and the file specifications, schemas, and interaction contracts are the authoritative sources for the values and structure of data; leave the key points needed to choose operations and judge results.
- Show common matters in the higher-level index, and the differences and references in the individual specifications. If the index has not been created, record that fact and what to compare after it is created.
- The columns of the recommended tables may be merged as long as the required information is kept.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation

The CLIS takes the business process specifications and system functions as input, and defines the operation boundary between the user and the system.

```mermaid
graph TD
    SF["System function (sf)"] --> CLIS["CLI specification (clis)<br/>operation flow from the user's viewpoint, input and output information, next action"]
    CLIS -.->|"Reference to the authoritative source for syntax and arguments"| CMDREF["Command reference (command-reference)<br/>authoritative source for command syntax and option details"]
    CLIS -.->|"Reference to the authoritative source for the content"| IN["Specification of the input information<br/>authoritative sources for files, APIs, external commands, and so on"]
    CLIS -.->|"Reference to the authoritative source for the content"| OUT["Specification of the output information<br/>authoritative sources for files, APIs, external commands, and so on"]
```

## 3. File naming and IDs

Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the common principles of naming.

- Make the filename `clis-<feature-or-command-group-name>.md`. Example: `clis-exec-commands.md`.
- Make the ID `clis-<kebab-case>` for a product document, `<project-id>:clis-<kebab-case>` for a project document, and one with `specdojo:` for the bundled completed example.
- The file name `clis-index.md` and the ID `clis-index` (`<project-id>:clis-index` for a project document) are reserved for the index of the command groups; do not use them for an individual command group.
- Make the H1 a name that identifies the target functional area, not only a command name.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                             | Required | Description                                        |
| ---------- | ----------------------------------------------------------------- | -------- | -------------------------------------------------- |
| `type`     | `ui`                                                              | Yes      | Corresponds to `deliverable_type` of this rulebook |
| `rulebook` | `specdojo:clis-rulebook`                                          | Yes      | Declares the ID of this rulebook                   |
| `part_of`  | The index it belongs to (`clis-index`)                            | Optional | Use it when there is an index that it belongs to   |
| `based_on` | Business processes, system functions, and so on used as the basis | Optional | Compare it with the dependencies in the catalog    |

Record in “Notes / future issues” dependencies that have not been created and the reasons why a basis cannot be connected.

## 5. Content requirements

Structure the document in the following order, and divide “Key points of input and output” into “Input information” and “Output information”.

| Section                                               | Required / optional | Purpose and content requirements                                                                                                                                                                             |
| ----------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Overview                                              | Required            | Shows in one or two sentences the results achieved with the group of commands and the scope                                                                                                                  |
| Purpose of use and intended users                     | Required            | Shows the issues of the intended users, the operations out of scope and where they are handed over, and who checks the procedure and the decision on completion                                              |
| Operation flow                                        | Required            | Shows the start conditions, standard path, branches, interruption and resumption, and the results to check at completion                                                                                     |
| Operations and command references                     | Required            | Maps the operations and commands to the authoritative source for the syntax. A description column is optional if the meaning is clear from the flow                                                          |
| Key points of input and output                        | Required            | Separates what is received from what is sent out, and shows the target, role, and authoritative source, and the handling when input fails                                                                    |
| Exit codes, error display, and the user's next action | Required            | Shows the assessment of normal, warning, and abnormal results, the key points of the display, and the recovery conditions and operations. Also covers no target and skipping                                 |
| Notes / future issues                                 | Optional            | Shows references that have not been created, behavior that has not been confirmed, and the open questions of unresolved matters with their impact and interim handling. Do not omit it if any of these apply |

## 6. Writing guidance

See `sample` in the frontmatter for the completed example.

### 6.1. Overview

- Decision criterion: The results achieved and what is handed off are clear. Do not include internal processing.
- Good example: “A group of commands that connects the preparation of work instructions to execution, checking progress, and resuming, and hands off the results and decisions to the next person in charge.”
- Bad example: “A CLI that parses arguments and calls internal functions.” The results that the user obtains cannot be judged.

### 6.2. Purpose of use and intended users

- Decision criterion: The intended users and the results achieved correspond, and the roles of operating, checking results, and agreeing are clear. For automatic execution, also show who sets it up and monitors it.
- Good example: “The operator checks the status of the stopped work and the remaining outcomes, and resumes it. The person in charge of review confirms from the records that the done criteria are met.”
- Bad example: “The intended users are all users. The purpose is to execute commands.” The issue, the results achieved, and the verifier cannot be identified.

### 6.3. Operation flow

- Decision criterion: The user can proceed from before the start to checking the results, and can choose among the branches. For an interruption, distinguish resuming the same trial from starting over anew, and show the outcomes kept and where to resume.
- Use an ordered list or Mermaid, and when you use both, divide between them content such as the branches and the conditions for choosing. For terms specific to statuses and executing parties, define them or guide readers to the authoritative source at the first appearance.
- Good example: “Check the situation → choose the target and execute → check the results from the records and differences. On an interruption, check the saved trial and outcomes, and resume from the stage concerned.”
- Bad example: “It is always complete after execution. If it fails, execute it from the beginning.” The check of completion in the business and the handling of existing outcomes are missing.

### 6.4. Operations and command references

- Decision criterion: The command and the authoritative source for its syntax can be identified from the operation. Connect to the matching subsection if there is one, and to the section if there is not.
- The recommended columns are “Operation”, “Target command”, and “Authoritative reference”. Put commands in separate rows if combining them would make it impossible to choose by use, and add here the meaning of operations that are not in the flow.
- Good example: “Check the situation → `exec status` → [[specdojo:command-reference-exec#_1-run|CLI Command Reference (exec): Run]]”.
- Bad example: Copy the types, default values, and combinations of all flags into the table. Changes to the syntax have to be maintained in two places.

### 6.5. Key points of input and output

The decision criterion is that the direction of the information, the operation that uses it, the purpose, and the authoritative source for the content can be traced. Divide input and output into separate tables, and identify the operation in a dedicated column or in the target column. Combine operations with the same handling, and do not create rows for “not applicable”.

#### 6.5.1. Input information

- Input is what the CLI receives. The required information is “Type”, “Target”, “Role”, “Reference to the authoritative source”, and “Handling when missing / damaged / not delivered”. Check files, standard input, dialogs, environment variables, API responses, and the results of external processing.
- On failure, distinguish stopping, substituting, entering again, and continuing with a warning, and connect them to the error section by the name of the corresponding event or a reference. If the handling differs between missing and damaged, show them separately.
- Good example: “The settings file is used to resolve the execution conditions. Refer to the schema for the content; when it is missing, use the default settings, and when it is damaged, stop as ‘Invalid settings’.”
- Bad example: “Read the settings. If there are none, process them appropriately.” It cannot be judged whether to stop or continue.

#### 6.5.2. Output information

- Output is what the CLI sends out. The required information is “Type”, “Target”, “Role”, and “Reference to the authoritative source”. Cover standard output and standard error, the creation and update of files, and sending to the outside and starting external processing.
- Match where things are displayed to the contract, and also distinguish cases in which diagnostics appear in standard output. Limit the key points of the display to what the user checks.
- Good example: “Save the execution record, so that the next person in charge checks the results and the stage to resume from. Refer to the schema of the record for the fields and format.”
- Bad example: List all fields of the JSON to be saved or the payload of the API. It duplicates the authoritative source for the content.

#### 6.5.3. How to choose the authoritative source and the boundary of references

| Target                   | Authoritative source to which the content is left                                                                                                      | Information for decisions to leave in the CLIS                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Files                    | The rulebook or schema of the target                                                                                                                   | Which operation reads or writes it, the use, and the handling when missing or damaged                                                |
| External API             | The contract that follows the [[specdojo:ifx-api-rulebook\|External API Specification Rulebook]]                                                       | The purpose of the call, the direction of sending and response, and the handling of a connection failure, a timeout, and a rejection |
| API of the system itself | The internal API definition that is linked from the index that follows the [[specdojo:sysd-index-rulebook\|System Design Index (SYSD Index) Rulebook]] | The name and use. If the definition has not been created, do not assume the details                                                  |
| External command         | The contract that follows the [[specdojo:ifx-cmd-rulebook\|External Command Integration Specification Rulebook]]                                       | The purpose of starting it, what is passed, the result received, and the handling on failure                                         |

- Sending to an API is output, and the response is input. List a call that both retrieves and updates in both. For an external command as well, list the start as output and the execution result as input.
- For an authoritative source that has not been created, show the ID or filename in inline code, and record that fact and the impact. For things that do not need an independent authoritative source, such as the display of dialogs, state that there is no reference, with the reason.
- In the body of the deliverable, you may refer to the sample of another kata as an example of a contract. Distinguish learning examples from actual projects, and show the target operation and use. This is separate from the declaration of the corresponding sample, recipe, and template of this kata.

### 6.6. Exit codes, error display, and the user's next action

- Decision criterion: Completion and recovery can be judged from the conditions for occurrence, the meaning of the exit code, the key points of the display, and the next check or operation. Add causes that cannot be known from the display.
- Follow the authoritative source of the target command for the values and propagation of exit codes, and do not apply the codes of external processing uniformly to the whole CLI. For continuing with a warning, no target, and skipping, show whether they can mean not carried out or not complete even though the exit is normal.
- Show the status, the outcomes kept, and the person in charge to check before a retry. When re-execution can cause double processing or the loss of outcomes, describe the conditions for avoiding it.
- Good example: “A normal exit with no target does not mean that new work is complete. The operator checks the dependencies and target conditions, and then makes the selection again.”
- Bad example: “If it is non-zero, execute it again.” The removal of the cause, the remaining outcomes, and where to resume cannot be judged.

The input and output section covers where things are displayed and their role, and the following recommended table covers the decision and recovery for each event.

| Column                    | What to write                                                                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Event / condition         | The condition that separates normal, warning, and abnormal. Map it to the event names in the input section                                             |
| Exit code                 | The value defined in the authoritative source, or a reference to it. When it differs by path, add the condition for applying it                        |
| Key points of the display | The information by which the user identifies the event. When the output goes to different places, show that distinction                                |
| The user's next action    | The person in charge, what is checked, operations such as resuming, entering again, and handing off, and the result by which recovery can be confirmed |

### 6.7. Notes / future issues

- Decision criterion: The finalized specification is distinguished from undetermined matters, and the affected operations and recovery paths and the interim handling are clear.
- Good example: “The contract for the external agent has not been created. Until the exit statuses and the conditions to resume are decided, put the acceptance decision for the path on hold.”
- Bad example: “Will be considered in the future.” The open question and the affected paths are unclear.

## 7. Prohibited content

| Prohibited content                                                                                 | Reason                                                                                                      |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Restating the authoritative sources for syntax, values, structures, and implementation details     | To avoid duplicate maintenance of argument tables, payloads, internal classes, SQL, and so on               |
| Mixing in contracts for external command integration or GUI layouts                                | To keep the responsibility limited to the CLI operations of users                                           |
| Confusing input with output, or links that hide that the authoritative source has not been created | It causes the direction of the information and the finalized range of the specification to be misunderstood |
| Listing errors without a next action, or uniform instructions to execute again                     | The recovery conditions cannot be judged, and it leads to double processing or the loss of outcomes         |

## 8. Maintenance rules

- For changes only to the command syntax, reflect them in the authoritative source and check the references. When the purpose of use, operation flow, key points of input and output, decisions at exit, or recovery conditions change, also revise the CLIS.
- In the acceptance check, trace the standard path and branches, and input failures, warnings, and abnormal results, and compare the display, exit codes, outcomes kept, and next operations with the authoritative sources.
- The document passes if completion and recovery match the expected results, and the conditions for a retry that avoid double processing and the loss of outcomes can be confirmed.
