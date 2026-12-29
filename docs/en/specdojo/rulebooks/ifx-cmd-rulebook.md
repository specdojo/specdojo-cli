---
specdojo:
  id: specdojo:ifx-cmd-rulebook
  type: rulebook
  deliverable_type: api
  status: draft
  target_format: yaml
  recipe: specdojo:ifx-cmd-recipe
  sample: specdojo:ifx-cmd-sample
  template: specdojo:ifx-cmd-template
  translated_from:
    locale: ja
    source_hash: baa33fda43400b711640ce9d5af5e5e88c5b433fc688b8c59b6604c49e2e39ba
    date: "2026-12-28"
---

# External Command Integration Specification Rulebook

This document defines the criteria for defining the execution contract with an external CLI process, its inputs and outputs, the judgment of its exit, side effects, failure handling, and the injection of authentication in one YAML file.

## 1. General policy

- **One file per integration**: Make the purpose of execution and the input/output contract the unit, and split even the same CLI if the purpose, permissions, or output contract differ. When you group multiple providers, show the common contract and the authoritative source for the differences.
- **Divide the authoritative sources**: Leave common matters to the higher-level external system interface list and design, the constraints on structure and values to the schema, and the startup method to the settings and references, and concentrate on the information for decisions at the process boundary.
- **Match the startup form to the facts**: As a rule, do not go through a shell. Follow “Command and reference to the authoritative source” for the conditions of the exception.
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters to the register. Handle the formatting, lint, and structure validation of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation

- Define the contract at the process boundary where `spec_ref` in `ifx-index` (external system interface list) leads. When a CLI is used as the means of operating an API, file, or message integration, the specification of each method is the authoritative source.
- Choose the authoritative source of the startup method by the target. For the commands of SpecDojo itself, refer to the command reference; for an AI provider CLI that SpecDojo starts, to `command_template` in the startup settings and the [[specdojo:exec-config-guide|exec Configuration Guide]]; and for other external CLIs, to the official reference or the product manual.

## 3. File naming and IDs

- Make the filename `ifx-cmd-<term>.yaml`, and the local part of the ID `ifx-cmd-<term>`. Make `<term>` a kebab-case name that represents the purpose of the integration or the external CLI, and follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the location and the range of ownership of the ID.
- Set `interfaces[].kind` in `ifx-index` to `Command`, and make the ID of this specification uniquely resolvable from `interfaces[].spec_ref`. `TBD` may be used only while the detailed specification has not been created.
- When you separate the contracts of the same CLI, such as reading and updating, add the purpose, as in `ifx-cmd-git-read` / `ifx-cmd-git-write`. Do not include a version or status in the ID.
- The ID of the bundled completed example, `specdojo:ifx-cmd-sample`, is an exception to the naming, and is not used as a reference from an actual `ifx-index`.

## 4. Recommended frontmatter

Because the file is standalone YAML, place the metadata at the root. For the metadata and the metadata of the template itself, follow “Metadata of standalone YAML data files” and “Metadata template for generated files (`metadata_template`)” in the [[specdojo:document-metadata-standard|Document Metadata Standard]], and follow `ifx-cmd.schema.yaml` for the details of the keys and types. In a template, place the fields of the deliverable inside `metadata_template`.

| Field                        | Value                                                       | Required | Description                                                                                 |
| ---------------------------- | ----------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------- |
| `id`                         | -                                                           | Yes      | -                                                                                           |
| `type`                       | `api` (`template` for the template itself)                  | Yes      | -                                                                                           |
| `title`                      | Display name                                                | Yes      | Identifies the target and the purpose of execution                                          |
| `status`                     | `draft` / `ready` / `deprecated`                            | Yes      | -                                                                                           |
| `rulebook`                   | `specdojo:ifx-cmd-rulebook`                                 | Yes      | Declares the ID of this rulebook                                                            |
| `based_on`                   | IDs of the basis of creation                                | Optional | The basis of creation. Distinguish it from `command.reference`                              |
| `command.reference`          | Reference to the authoritative source of the startup method | Yes      | Reference to the authoritative source of the startup method. Distinguish it from `based_on` |
| `version`                    | Version                                                     | Optional | Represents revisions of the call contract                                                   |
| `command.version_constraint` | Supported versions of the CLI                               | Optional | Represents the supported versions of the CLI. Distinguish it from `version`                 |

## 5. Content requirements

`docs/specdojo/schemas/v1/ifx-cmd.schema.yaml` is the authoritative source for the structure, types, and allowed values. The following are the requirements for the content of the contract; describe an item that is optional in the schema if this document makes it required.

| Target key       | Requirement level                                            | What to define as the contract                                                                                                                                                                                                              |
| ---------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `command`        | Required                                                     | The purpose of execution, how to identify the executable, and the startup form. In `reference`, always show the authoritative source from which the startup method can be resolved                                                          |
| `streams`        | Required                                                     | Whether stdin is needed, the content received from stdout and what is parsed, and the diagnostic use of stderr. State the format and meaning of each stream explicitly, and use UTF-8 for text as a rule                                    |
| `files`          | Required when there is file input or output                  | The paths of the files passed and the files created or the rules for resolving them, their format and use, and the party that creates or updates them. For the structure of the content, refer to the corresponding schema or specification |
| `side_effects`   | An explanation of whether there are side effects is required | Changes to external state and the local environment, and consumption of the usage quota. Gather them in either the root or `execution.side_effects`, and if there are no side effects, write so                                             |
| `exit_codes`     | Required                                                     | Exit codes of success and representative failures, identification conditions, common categories, and whether automatic retry is allowed                                                                                                     |
| `authentication` | Required                                                     | The authentication method, the injection mechanism, the reference names, the management boundary of the supplier, and the masking policy. Even when authentication is not needed, state so explicitly                                       |
| `execution`      | Required                                                     | The working directory, the constraints on time, parallel execution, and the network, and the conditions under which idempotency holds or the reason why it cannot be guaranteed                                                             |
| `error_handling` | Required                                                     | What is retried, the upper limit, and how to wait, and the individual handling of a timeout, a failure to parse the output, and an authentication failure                                                                                   |

`arguments` is a definition for backward compatibility with existing specifications. Existing specifications use `argument` / `option` / `positional` for `kind`, and `literal` / `generated` / `config` / `secret` / `user_input` for `value_source`. When you newly create or revise a specification, do not have an argument table, and unify it into `command.reference` and the input/output contract.

## 6. Writing guidance

### 6.1. Unit of integration and metadata

- **Decision criterion**: The purpose in `ifx-index` corresponds to the state after success, and one file can be verified as one contract. Do not repeat a list of providers or setting values in multiple keys.
- **What to compare for impact**: Compare the row in `ifx-index` that refers to this specification, the conditions for business completion and recovery of the caller, the startup settings and the input/output processing, and the verification of the normal case, abnormal cases, and retries.
- **Good example**: Give reading and updating separate IDs, and write the target and purpose in `title`. When the executable changes by provider, show in `executable` that it is resolved from the relevant key in the settings, and leave the list itself to the settings.
- **Bad example**: Mix reading, registration, and deletion in one specification. Copy the list of providers in the settings into each of the purpose, the executable, and the comments.

### 6.2. Command and reference to the authoritative source

- **Decision criterion**: Show in `purpose` the state after success as seen from the caller, and identify in `reference` the authoritative document, settings key, and target operation. Normally, separate the executable and the subcommand, and use `shell: false`.
- **Exception for startup through a shell**: When the caller expands managed startup settings and a shell is necessary, `shell: true` is allowed. Show the reason, the authoritative source of the template and its management boundary, and where to refer to for the validation and restriction of the expanded values. Unrestricted evaluation of user input as shell syntax is not allowed. Do not copy the full template or the processing steps of multiple commands.
- **Good example**: For an AI provider CLI, show in `reference` `providers.<provider>.command_template` in `.specdojo/exec-defaults.yaml` and the exec Configuration Guide. Explain the reason for `shell: true` as the conversion from stdin to a startup argument, and refer to the contract in the same guide for the protection of the settings and the validation of the expanded values.
- **Bad example**: Write `false` although a shell is actually used. Make it `true` only for the reason “because it is an external CLI”. Join arguments or pipes to `executable`, and manage the full text of a command separately from the startup settings.

### 6.3. Streams

- **Decision criterion**: Write the input content and its end for stdin, the range adopted for stdout, and the diagnostic use for stderr. Even when stdin is not used, state explicitly whether it is needed and its format. Leave the detailed structure of the output to the authoritative source, and keep the meaning necessary for the judgment.
- **Good example**: For stdout in which progress is mixed, show the range from which the structured report at the end is extracted, and the handling when it is missing or cannot be parsed. If completion is judged by both the exit code and the content of the report, write the range that each guarantees.
- **Bad example**: Write that the whole of stdout is JSON because there is a structured part. Write only “the default output of the CLI”. Judge success if stderr is empty.

### 6.4. Files

- **Decision criterion**: For each of input and output, identify the base of the path, the supplier and format of the variable parts, the file format, the parties that create, update, and read the file, and the authoritative source of the content specification. Explain them in existing fields such as `description`, and do not add dedicated keys or a list of fields. Distinguish the files generated by the CLI from the execution records of the caller.
- **When there is no input or output**: Represent the array of the side without input or output with `[]` or by omission; either means that there is no such input or output. If there is no input or output at all, `files` itself can be omitted. Do not confuse this with the case in which it has not been checked.
- **Good example**: Show the relative path of the input, what the variable part is resolved from (the identification information of a finalized transaction), the party that creates it (the caller), and the authoritative source of the content specification. In an example in which the CLI does not create an output file, use `outputs: []`, and separate it from the saving of logs by the caller.
- **Bad example**: Write only “various files” for the output. List logs saved by the caller or a result created in another stage as output of the same CLI. The party that creates the input file, or what the variable part is resolved from, is not written.

### 6.5. Exit status and identification conditions

- **Decision criterion**: The next action of the caller can be judged from each exit code. When the same code has multiple meanings, write in `meaning` the additional signals, the order of judgment, and the handling when it cannot be classified. It is enough that the structured errors defined in the authoritative source or the detection conditions for stdout / stderr can be referred to; do not copy the list of detection patterns.
- **When to use each category**: `success` represents the success of the process; if there is another condition for business completion, distinguish it. `input_error` requires correction of the input, `authentication_error` requires re-authentication, `authorization_error` requires revisiting the permissions, and `permanent_failure` requires resolution of the cause. `rate_limit` is a usage limit, and `transient_failure` is a temporary failure; define the conditions under which they can be retried in the failure handling.
- **Good example**: Treat it as a usage limit only when a nonzero exit matches a configured detection signal, and stop on any other nonzero exit as a generic failure. If the implementation cannot detect authentication failures individually, also write that constraint and the handling by a manual check.
- **Bad example**: Treat every generic exit 1 as a temporary failure. Declare that automatic branching by cause is possible although there is no identifying signal. Regard even the verification of the deliverable as successful from exit 0 alone.

### 6.6. Side effects and idempotency

- **Decision criterion**: Show the permanent changes, the impact on the usage quota and charges, and the range that must not be changed. `idempotency` represents the guarantee for re-execution with the same input; when you retry automatically, state explicitly the conditions that prevent double processing. If there is no guarantee, write how to handle the existing state before resuming.
- **Good example**: For order registration, make deduplication by the same request ID a condition. For nondeterministic editing, do not guarantee idempotency, and show the conditions for taking over the differences in the same working directory, checking them, and resuming.
- **Bad example**: Treat the whole business processing as idempotent only because it writes to the same filename. Give no explanation of double registration or additional consumption of the usage quota caused by retries.

### 6.7. Injecting authentication

- **Decision criterion**: In `method` and `injection`, separate the type of authentication and how it is passed, and write the necessary reference names in `names`. Do not embed authentication values in startup arguments or standard input. Write the management boundary in `secret_source`, and in `log_policy`, what is masked among the arguments, environment variables, stdout, stderr, and saved logs, and when. The expression used when authentication is not needed must also satisfy the constraints of the schema.
- **Good example**: When the login profile of the CLI is used, show the profile name and the management boundary responsible for its storage, and write that the caller does not inject secret values. When they are passed with environment variables, show only the variable names.
- **Bad example**: Show as examples the actual value of an authentication token, a URL that contains a secret value, or the actual path of an authentication file in a personal environment. Write environment variable injection although a profile is used.

### 6.8. Execution constraints and failure handling

- **Decision criterion**: Base the constraints on the working directory, time, parallel execution, and the network on a published contract or on implementation and settings that have been checked. If the schema cannot express a reference value or no upper limit and the decision has not been made, leave the current behavior, the missing decision, the impact, and where to check with the permitted placeholders and common labels, and do not fill it in with a fictional fixed value.
- **Retry and recovery**: Compare `retryable` with `retry.on_categories`, and align the target conditions, how the upper limit of attempts is counted, and how to wait. Even among usage limits, distinguish a short-term limit from exhaustion of the usage quota, and leave the actual conditions for stopping, waiting, and switching to the authoritative source. Define individually the child processes and partial output at a timeout, the existing changes at a failure to parse the output, and where to check at an authentication failure.
- **Good example**: If the timeout is undecided, write separately that it currently waits until the end, and that the upper limit and the termination handling have to be decided. When the output is abnormal, stop automatic retry, keep the changes, and leave it to a human to check or resume.
- **Bad example**: Make up a time or a degree of parallelism only to pass the schema. Write only “Retry on failure”. Treat authentication, authorization, or invalid input as a temporary failure that recovers just by waiting.

### 6.9. Verification procedure for the deliverable

- **Decision criterion**: The contract in the specification YAML that you created or revised can be compared with the authoritative sources it refers to and with the entry points for verifying startup, input and output, and report parsing. Leave the details of verification that starts the CLI to the reference.
- **Checking procedure**: Compare the existence and scope of application of the authoritative sources, and the creators, variable paths, and content specifications of the files, and trace the normal case, different failures with the same code, missing output, and re-execution after a failure partway. Leave the input, the observed signals, the expected results, the references to the verification entry points, and the results of the check in the execution record.
- **Pass criterion**: In each case, the judgment of business completion, the next action, the side effects, and the recovery conditions match the contract. A failure that cannot be identified leads to a manual check without being classified automatically, and for an unresolved matter, the current behavior and the impact can be traced. For a mismatch, correct the specification or the reference, and check the case concerned again.
- **Good example**: Classify the same exit 1 by additional signals and the order of judgment, and compare with the authoritative source and the verification results, as far as the conditions that prevent double processing on re-execution after a failure partway.
- **Bad example**: Regard passing the schema alone as also guaranteeing business completion and the safety of retries. Say “operation checked” without showing the verification entry points.

## 7. Prohibited content

| Prohibited content                                                                                                                                   | Reason                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Managing an argument table, the full startup template, or a list of detection patterns separately from the authoritative source                      | The authoritative source of the startup method is in the settings and references, and it would be maintained in duplicate |
| Using `shell: true` without meeting the conditions of the exception for startup through a shell, or hiding the actual startup form and using `false` | The startup form must match the facts                                                                                     |
| Confusing stdout / stderr, process exit / business completion, or the files generated by the CLI / the records of the caller                         | -                                                                                                                         |
| Asserting a cause from an exit code alone without additional signals, or retrying automatically without recovery conditions for the side effects     | -                                                                                                                         |
