---
specdojo:
  id: specdojo:ifx-file-rulebook
  type: rulebook
  deliverable_type: api
  status: draft
  target_format: yaml
  recipe: not-needed
  template: specdojo:ifx-file-template
  sample: specdojo:ifx-file-sample
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: ebbff9bd411c8a0d5d8a22d9da6ad568526284063a3f2415263b9987aaa1eb8b
    date: "2026-12-28"
---

# External File Exchange Specification Rulebook

This document defines the rules for writing in YAML the contract for exchanging files with an external system or between independent subsystems and processes (location, naming rules, data format, required fields, writers and readers, means of transfer, and handling of failures). For implementation code and the detailed structure of external schemas, refer to the authoritative sources; this document specifies the required structure and decision criteria of the file exchange contract.

## 1. General policy

### 1.1. Purpose and scope of application

1. **Purpose**: Make the contract for data files and state files exchanged between systems and processes clear in one YAML file, and prevent misunderstandings between the writer (source) and the reader (target) and gaps in the response to abnormal situations.
2. **Scope of application**: Applies to specifications of batch integration, data exchange, and the evidence and state files passed between the stages of an execution pipeline, through files such as CSV, TSV, JSON, and XML.
3. **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for promotion of `status` and approval, revision and retirement, and carrying over unresolved matters to the register. Do not restate them in this document or in the deliverable. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the verification of the business.

### 1.2. Principles of description and responsibility boundaries

1. **The minimum sufficient for external agreement**: Concentrate on the items needed for the reader and the writer to agree on and verify the contract, and do not write internal structures such as physical DB table names or internal implementation class names.
2. **Boundary with other external interface specifications**:
   - The [[specdojo:ifx-api-rulebook|External API Specification Rulebook]] covers contracts for synchronous APIs over a network, and the [[specdojo:ifx-cmd-rulebook|External Command Integration Specification Rulebook]] covers the startup contract of an external CLI process (arguments, standard input and output, and exit codes).
   - When the persistence contract, required fields, or handling of damage of the files themselves that an external command or agent generates or refers to has to be agreed on and verified independently, define it with these rules (`ifx-file`).
3. **Reference to the authoritative source and prevention of duplicate maintenance**: When the complete definition of the data structure exists in an external schema (such as JSON Schema or XSD) or in a type definition in implementation code, refer to the authoritative source with `schema_ref` or `schema.references`, and avoid restating all fields.

## 2. Position in the documentation

```mermaid
flowchart LR
    IFXIDX["External system interface list (ifx-index)"] -->|"Refers with spec_ref"| IFXFILE["External file exchange specification (ifx-file-*)"]
    IFXCMD["External command integration specification (ifx-cmd-*)"] -.->|"Refers to the file exchange contract"| IFXFILE
    IFXFILE -->|"Refers with schema_ref / references"| SCHEMA["Authoritative schema / type definition"]
```

1. **Detailing from the list**: This specification is the detailed specification of a file exchange registered in `ifx-index`, which follows the [[specdojo:ifx-index-rulebook|External System Interface List Rulebook]] (`kind: File`, or a contract for files exchanged in an external command integration or the like).
2. **Correspondence of IDs**: Match the document ID written in `spec_ref` on the `ifx-index` side (e.g. `ifx-file-agent-evidence`) with `x-spec-meta.id` in this specification. For a contract that is not registered in `ifx-index`, such as state and evidence files internal to a CLI, write the referring specification (such as the CLI specification) in `based_on`, and compare against that specification.
3. **Parties to the contract and parties to the file**: `source` / `target` are the source and target of the whole interaction contract, and `writer` / `reader` are the parties that actually write and read an individual file. When the party that produces the content of a report differs from the writer of the file, write the writer of the file in `writer`.

## 3. File naming and IDs

Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the common principles of naming and location.

### 3.1. File location and naming rules

1. **Location**: Place product documents in `docs/ja/product/020-external-interface-specs/`, and project documents in `docs/ja/projects/<project-id>/020-external-interface-specs/`.
2. **Filename**: `ifx-file-<target-data-or-exchange-name>.yaml` (kebab-case of lowercase letters, digits, and hyphens, e.g. `ifx-file-agent-evidence.yaml`).
3. **Level of detail of one file**: As a rule, create one YAML file per file exchange contract (one batch process or one unit of exchange in a pipeline). Multiple files that are generated and referred to together within the same contract (e.g. `evidence.json` and `pipeline-state.json`) may be defined together in one file with the `files` array.

### 3.2. Specification ID rules

1. **Specification ID**: Determined by the location. Use `ifx-file-<kebab-case>` without a namespace for a product document (under `docs/ja/product/`), and `<project-id>:ifx-file-<kebab-case>` for a project document.
2. **Uniqueness**: Match the stem of the filename (the part without the extension) with the local part of the ID, and make it unique in the whole document index.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] is the authoritative source for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

### 4.1. Schema declaration and structure of the metadata (x-spec-meta)

At the beginning of the YAML deliverable, write a modeline comment for schema validation (`# specdojo-schema: none reason=no-ifx-file-schema` when a dedicated schema is not yet in place), and define the metadata under the root key `x-spec-meta`. `none` omits only the validation of the structure; the comparison of `x-spec-meta.type` with the declaration in the rulebook is not omitted in the schema validation of the repository.

```yaml
# specdojo-schema: none reason=no-ifx-file-schema
x-spec-meta:
  id: ifx-file-agent-evidence
  type: api
  status: draft
  title: External File Exchange Specification (agent evidence)
  rulebook: specdojo:ifx-file-rulebook
  based_on:
    - ifx-index
```

### 4.2. Definition of each metadata field

| Field        | Value                                                    | Required | Description                                                                                                                                                                           |
| ------------ | -------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`         | Unique ID of the specification                           | Yes      | Make it correspond to the filename and to `spec_ref` in `ifx-index`.                                                                                                                  |
| `type`       | `api`                                                    | Yes      | Fixed to `api`. Match it with `deliverable_type: api` in this rulebook (do not specify another value such as `file`).                                                                 |
| `status`     | `draft` / `ready` / `deprecated`                         | Yes      | Life cycle state of the document.                                                                                                                                                     |
| `title`      | Japanese name                                            | Yes      | A name that identifies the target file or exchange contract (in a document in another language, follow [[specdojo:document-metadata-standard\|Document language and substitutions]]). |
| `rulebook`   | `specdojo:ifx-file-rulebook`                             | Yes      | ID of the rulebook followed (fixed).                                                                                                                                                  |
| `part_of`    | Array of higher-level document IDs                       | Optional | Shows the higher-level documents it belongs to.                                                                                                                                       |
| `based_on`   | Array of higher-level document IDs (such as `ifx-index`) | Optional | Shows the higher-level documents that are the basis. Do not write documents that have not been created or unrelated IDs.                                                              |
| `supersedes` | Array of old specification IDs                           | Optional | Shows the old specifications that are replaced.                                                                                                                                       |

## 5. Content requirements

### 5.1. Top-level structure

Place the following keys at the root of the YAML.

| Key name          | Required | Type           | Overview                                                                                           |
| ----------------- | -------- | -------------- | -------------------------------------------------------------------------------------------------- |
| `x-spec-meta`     | Yes      | object         | Metadata of the specification (see “Recommended frontmatter”).                                     |
| `file` or `files` | Yes      | object / array | Define a single file with `file`, and a group of files with `files`.                               |
| `source`          | Yes      | string         | System or party that sends or generates the file.                                                  |
| `target`          | Yes      | string         | System or party that receives or uses the file.                                                    |
| `direction`       | Yes      | string         | Direction of the exchange (`source_to_target` / `target_to_source` / `bidirectional`).             |
| `format`          | Yes      | string         | Representative data format (`CSV` / `TSV` / `JSON` / `XML` / `Other`).                             |
| `timing`          | Yes      | string         | Trigger, schedule, or pipeline stage at which the exchange occurs.                                 |
| `transport`       | Yes      | object         | Means of transfer, endpoint where the file is placed, frequency, and safety of writing.            |
| `schema`          | Yes      | object         | Syntax settings for each format, and field definitions or a reference to the authoritative schema. |
| `error_handling`  | Yes      | object         | Missing (`missing`), damaged (`malformed`), and transfer failure (`transport_failure`).            |

### 5.2. Basic file information (file / files)

Define the following items in the `file` object for a single file, or in each element of the `files` array when the same contract handles multiple files.

| Item name         | Required    | Type   | Description                                                                                                                                                                         |
| ----------------- | ----------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`            | Yes         | string | Basic name of the file (e.g. `orders.csv`, `evidence.json`).                                                                                                                        |
| `naming_rule`     | Yes         | string | Fixed name, or a naming rule that includes the date and time, a sequence number, or an identifier (e.g. `orders_YYYYMMDD.csv`, `evidence.json`).                                    |
| `location`        | Yes         | string | Directory where the file is placed, or its logical path. Show variable parts with placeholders such as `<project-id>` and `<run-id>`.                                               |
| `description`     | Yes         | string | Summary of the role of the file and the data it stores.                                                                                                                             |
| `writer`          | Conditional | string | Party that generates or updates the file, and the trigger for writing. Required when `files` handles multiple files or the exchange is `bidirectional`.                             |
| `reader`          | Conditional | string | Party that reads the file, and the purpose of use. Required when `files` handles multiple files or the exchange is `bidirectional`.                                                 |
| `format`          | Optional    | string | Format of the individual file (written when checking or stating the format or character encoding within `files`).                                                                   |
| `encoding`        | Optional    | string | Character encoding of the individual file (e.g. `UTF-8`).                                                                                                                           |
| `schema_ref`      | Optional    | string | Reference path to the authoritative source of the structure of the file (a type definition in the implementation or a schema file; e.g. `src/exec/evidence.ts#ExecEvidence`).       |
| `required_fields` | Optional    | array  | Array of the names of the top-level fields that the reader verifies as required when referring to the authoritative source (e.g. `[schema_version, task_id, run_id, validations]`). |

### 5.3. Direction of the exchange and participants (source, target, direction)

1. `source` / `target`: Write a system name or a component name.
2. `direction`: Use `bidirectional` for an exchange in which both sides write and read, such as transitions between stages or updates of a state file.

### 5.4. Format and trigger of the exchange (format, timing)

1. `timing`: Describe the execution time of a regular batch (e.g. `Every Sunday at 21:30`, `Every day at 21:00 after closing`), or the trigger of an event or state transition (e.g. `Immediately after the executor completes, when parent validation completes, and before and after the reporter starts`), as a verifiable condition.

### 5.5. Transfer method (transport)

1. `method` (required): Specify the means of transfer from `Local file system`, `Shared storage`, `SFTP`, `HTTPS`, `S3`, and `Other`.
2. `endpoint` (required): Describe the path of the storage directory, the host and path to connect to, or the URL to upload to. Do not write the values of credentials or private keys.
3. `frequency` (required): Describe the frequency of the exchange (such as `Each time`, `Each time a task is executed`, `Daily`, and `Weekly`).
4. `atomic_write` (optional): When reading a partly written file or conflicts have to be prevented on a local file system, shared storage, or the like, state explicitly the policy for writing to a temporary file (such as `.tmp`) and atomic replacement (such as `renameSync`).

### 5.6. Structure definition and reference to the authoritative source (schema)

Write the syntax settings for each format, and the definitions of the data fields or a reference to the authoritative source.

1. **Syntax settings for each format**:
   - `schema.csv` / `schema.tsv`: `delimiter` (field separator), `header` (whether there is a header row, boolean), `quote` (quotation character), `encoding` (`UTF-8` as a rule), `line_ending` (`LF` / `CRLF`).
   - `schema.json`: `root_type` (`object` / `array`), `content_type` (such as `application/json`), `encoding` (`UTF-8`).
   - `schema.xml`: `root_element`, `namespace`, `encoding`, `xsd_ref`.
2. **Field definitions (when this specification directly defines the schema agreed on with the external side)**:
   - In the `schema.fields` array, define `name` (required), `type` (required), `description` (required), and `required` (required, boolean) for each field, and write `example`, `constraints` (such as `min`, `max`, `maxLength`, and `pattern`), and `mapping` (such as `csv.column` and `json.pointer`) as needed.
3. **Reference to the authoritative schema or type definition (when an existing schema or a type definition in code is authoritative)**:
   - Write the authoritative source in `schema.references` (an object that maps key names to the paths of authoritative files) and `files[].schema_ref` (the authoritative path of each file), and declare the required fields of each file under the contract with `files[].required_fields`. Do not copy the structure of all the fields already defined in the authoritative source into the YAML.

### 5.7. Handling of failures and error handling (`error_handling`)

Define all three of the following categories. In a contract for a single file, write `action` directly under each category; when there are multiple files (`files`) or the behavior differs by event, create subkeys for each target (e.g. `evidence_json`, `pipeline_state_json`, `io_error`) and write `action` in them.

1. `missing` (when a file is missing): Specify the detection condition when the file does not exist at the scheduled time or the given stage, the decision whether to continue with a fallback or to suspend (such as `blocked`), and the recovery procedure, such as initializing a new file, ordering manually, or guiding re-execution.
2. `malformed` (when the format or schema is invalid): Specify the handling when a syntax error, a missing required field, an invalid type, an exceeded size limit, or the like is detected (stopping the processing or an empty fallback, moving aside or keeping the damaged file, whether to retry automatically, and where it is handed off).
3. `transport_failure` (when transfer or saving fails): Specify the retry policy (interval and maximum number of retries) or the immediate abnormal stop (such as the exit code) for I/O failures such as network interruption, connection timeout, insufficient disk space, insufficient permissions, and lock contention, and the recovery procedure.

## 6. Writing guidance

### 6.1. Decision criteria for the basic file information and responsibility boundaries

1. **Decision criterion**: Who writes the file and when (`source` / `writer`), who reads it and for what (`target` / `reader`), and where and under what name it is placed (`location` / `naming_rule`) can be identified without looking at the implementation code.
2. **Choosing between a single file and multiple files**: Define a group of files that work together in the same unit of execution (e.g. `evidence.json` and `pipeline-state.json`) with `files` (for the level of detail, follow the third item of “File location and naming rules”).
3. **Stating provisional content and premises**: When there are premises about the communication environment or operating arrangements, or technical decisions that have not been made, add `# _ASSUMPTION_:` or `# _UNDECIDED_:` in a YAML comment, and write what has to be decided to resolve it.

### 6.2. Decision criteria for the transfer conditions and the structure definition

1. **Decision criterion**: The downstream implementer can implement the parser, the validator, and the processing that places the files, and the tester can derive test cases for normal data, boundary values, and abnormal data.
2. **Choosing between an inline definition and a reference to the authoritative source**:
   - When the repository has no separate schema definition, as in CSV / JSON exchange with external business partners (such as wholesalers or external systems), describe the types, whether each field is required, the constraints (`constraints`), and the mapping (`mapping`) specifically in `schema.fields`.
   - When a TypeScript type definition or JSON Schema exists as the authoritative source (such as in a contract between a runner and an agent in the same system), refer to the authoritative source, following the third item of “Structure definition and reference to the authoritative source (schema)” for how to describe it.

### 6.3. Decision criteria for the handling of failures

1. **Decision criterion**: For each of `missing`, `malformed`, and `transport_failure`, it can be clearly determined whether to continue or stop the processing, whether to keep or move aside existing work results and damaged files, and whether to retry automatically or hand off to a human.
2. **Safety of re-execution**: So that a retry or `--resume` does not cause double processing or the loss of deliverables, describe separately how the handling differs between a missing state file and missing evidence (e.g. generate a new file the first time, and stop with an error on `--resume`).

### 6.4. Good and bad examples

#### 6.4.1. Good example: Clear references to authoritative sources, writers and readers, and behavior in abnormal situations

This excerpt is limited to the writers and readers, the references to the authoritative source and required fields, and the behavior in abnormal situations.

```yaml
files:
  - name: evidence.json
    writer: SpecDojo runner (extracts and normalizes it from the stdout of the agent, and writes it)
    reader: SpecDojo runner (judges whether validation passed, passes input to the reporter, and reflects it in result.md)
    schema_ref: src/exec/evidence.ts#ExecEvidence
    required_fields: [schema_version, task_id, run_id, stage, changes, validations, final_message]

error_handling:
  missing:
    evidence_json:
      action: If it has not been generated when the executor ends, fall back to an empty structured report, and judge by the exit code and parent validation
  malformed:
    evidence_json:
      action: Output a log of the parse failure, treat the structured report as empty, keep the changes to the deliverables, and hand off to a manual check
  transport_failure:
    io_error:
      action: On insufficient disk space or a permission error, output the reason to standard error, and stop abnormally at once (exit code 1)
```

#### 6.4.2. Bad example: Inconsistent metadata, mixed-in implementation details, and vague handling of abnormal situations

```yaml
x-spec-meta:
  id: ifx-file-bad-example
  type: file # Prohibited: inconsistent with deliverable_type (fixed to api)
  title: Exchange specification
  rulebook: specdojo:ifx-file-rulebook

# Prohibited: source, target, timing, and direction are missing
file:
  name: data.json
  # Prohibited: naming_rule, location, and description are missing
  query: SELECT * FROM orders WHERE status = 'DONE' # Prohibited: writes internal SQL
  handler_class: com.example.OrderHandlerImpl # Prohibited: writes the name of an internal implementation class

transport:
  method: Transfer appropriately # Prohibited: the means, endpoint, and frequency are unclear

error_handling:
  action: Process it so that there is no problem # Prohibited: no missing / malformed / transport_failure categories or specific recovery procedure
```

## 7. Prohibited content

| Prohibited content                                                                                               | Reason                                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Specifying a value other than `api` (such as `file`) in `x-spec-meta.type`                                       | Consistency with `deliverable_type: api` in the rulebook and with schema validation is lost                                                                         |
| Omitting `source`, `target`, `timing`, `direction`, or a required item of `file`                                 | The responsibility boundary, the trigger of the exchange, and the location and naming rules cannot be identified, so implementation and verification are impossible |
| Omitting any of the three categories of `error_handling` (`missing` / `malformed` / `transport_failure`)         | The decision whether to stop or continue when an abnormality occurs, and the procedures for moving aside damaged files and recovery, are not settled                |
| Restating the full text of the authoritative schema or type definition by copying and pasting                    | It is maintained in duplicate with the authoritative source, and causes inconsistencies between specifications when a field changes                                 |
| Writing internal implementation details such as physical DB table names, SQL statements, or internal class names | The responsibility boundary between the external interface contract and the internal design is confused                                                             |
| Directly writing connection passwords, private keys, API tokens, or real personal information                    | To prevent risks to security and the protection of confidential information                                                                                         |
| Vague expressions that cannot be verified, such as “process appropriately” or “make sure there is no problem”    | They do not work as criteria for branches in the implementation or for judging pass or fail                                                                         |

## 8. Maintenance rules

### 8.1. Verification procedure for the deliverable

1. **Comparison with the list and the authoritative sources**: Check that `spec_ref` in `ifx-index` matches `x-spec-meta.id` (for a contract not registered in `ifx-index`, compare it with the referring specification in `based_on`), that the targets of `schema_ref` / `references` exist, and that `files[].required_fields` does not contradict the required fields in the authoritative source. If anything is missing or does not match, even in one place, judge it as a fail, and correct it to match the authoritative source.
2. **Validation of the structure and format**: Run the following commands with `<path>` (the target YAML); exit code 0 is a pass. If the exit code is not 0, correct the reported problems and run the command again, and carry over problems that cannot be resolved to the register.
   - `npx prettier --check <path>`: Checks the format (on a fail, format with `npx prettier --write <path>`).
   - `npx specdojo-docs-lint yaml-schema --schema <schema-path> --data <path>`: Validates the structure when there is a dedicated schema. While the modeline omits the validation of the structure with `no-ifx-file-schema`, do not run this; check with `npx specdojo-docs-lint yaml-schema --modeline` for the whole repository, which includes the comparison of `x-spec-meta.type` with the declaration in the rulebook.
3. **Deriving abnormal cases**: Derive the normal and abnormal cases to check from the three categories of `error_handling` (`missing`, `malformed`, and `transport_failure`) and `required_fields`, and check that in each case the expected results for continuing or stopping, keeping or moving aside files, and retrying or handing off are uniquely determined.

### 8.2. What to update on a change or retirement

Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the procedures for revision and retirement and the handling of `status`. When you change or retire an ifx-file, update the following in the same change. Assign the owners with the member definitions of the adopting project.

| What to update                                                      | What to check                                                                                       | Role code of the owner |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------- |
| `spec_ref` in `ifx-index`                                           | The specification IDs match, and the registration is removed on retirement                          | `BA`                   |
| The referring `ifx-cmd` (the referring specification in `based_on`) | Consistency with the description of the contract for the exchanged files                            | `BA`                   |
| The authoritative source of `schema_ref` / `schema.references`      | The reference exists, and `required_fields` matches the required fields in the authoritative source | `ARC`                  |
| The implementation and tests of the reader and writer               | The naming, location, required fields, and behavior in abnormal situations are reflected            | `DEV`                  |
