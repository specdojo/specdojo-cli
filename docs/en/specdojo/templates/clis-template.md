---
specdojo:
  id: specdojo:clis-template
  type: template
  status: draft
  rulebook: specdojo:clis-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: ui
      status: draft
      rulebook: specdojo:clis-rulebook
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: ab5d097e347e65824ca63b93ec92219b843704885eb6a23f22ac82feb48e3b7a
    date: "2026-12-29"
---

# _DELIVERABLE_NAME_

<!-- Make the H1 a name from which the target functional area is clear, not only the command name. Add `part_of` to the frontmatter only when there is an index it belongs to. -->

## 1. Overview

_TODO_: Based on the following overview, write in 1 to 2 sentences the results achieved with the group of commands, the scope, and what is handed over. Do not write internal processing: _DELIVERABLE_OVERVIEW_

## 2. Purpose of use and intended users

The following table shows, for each intended user, the issue solved with this CLI, and what is checked and agreed on in this document.

<!-- Add a row for each intended user. If there is automatic execution, also make a row for the person who configures and monitors it. -->

| Intended users | Issue solved and result achieved | What is checked and agreed on |
| -------------- | -------------------------------- | ----------------------------- |
| _USER_ROLE_    | _USER_ISSUE_AND_RESULT_          | _REVIEW_AND_AGREEMENT_ITEMS_  |

Operations out of scope and where they are handed over: _OUT_OF_SCOPE_OPERATIONS_AND_HANDOVER_

## 3. Operation flow

Start condition: _START_CONDITION_

<!-- Increase or decrease the steps according to the number of operations. Write branches so that the condition for choosing them is clear. -->

1. _FIRST_OPERATION_NAME_: _FIRST_OPERATION_AND_CHECK_
2. _NEXT_OPERATION_NAME_: _NEXT_OPERATION_AND_BRANCH_CONDITION_
3. _FINAL_OPERATION_NAME_: _COMPLETION_CHECK_RESULT_

Interruption and resumption: _KEPT_RESULTS_AND_RESUMPTION_POINT_

<!-- Distinguish resuming the same attempt from starting over with a new one. -->

## 4. Operations and command references

The following table maps the target command and the authoritative reference to each operation.

<!-- Do not copy the syntax, arguments, and default values; guide to the subsection of the authoritative source. For a document that does not exist yet, use code notation instead of a link. -->

| Operation        | Target command | Authoritative reference |
| ---------------- | -------------- | ----------------------- |
| _OPERATION_NAME_ | _COMMAND_NAME_ | _COMMAND_REFERENCE_     |

## 5. Key points of input and output

<!-- Write sending to an API and starting an external command in the output, and the response and the execution result in the input. For displays and dialogs that need no independent authoritative source, write “This document” as the reference to the authoritative source. -->

### 5.1. Input information

The following table shows the input of each command, and the handling when the input is missing, damaged, or not delivered.

<!-- Check files, standard input, dialogs, environment variables, API responses, and execution results of external commands. For the handling of failures, distinguish stopping, an alternative, entering again, and continuing with a warning, and connect it to the section on errors by the event name. -->

| Command        | Type         | Target         | Role         | Reference to the authoritative source | Handling when missing / damaged / not delivered |
| -------------- | ------------ | -------------- | ------------ | ------------------------------------- | ----------------------------------------------- |
| _COMMAND_NAME_ | _INPUT_TYPE_ | _INPUT_TARGET_ | _INPUT_ROLE_ | _INPUT_SOURCE_OF_TRUTH_               | _INPUT_FAILURE_HANDLING_AND_EVENT_NAME_         |

### 5.2. Output information

The following table shows the output of each command and its role.

<!-- Check the standard output, the standard error, the creation and update of files, and the sending to and starting of external systems. -->

| Command        | Type          | Target          | Role          | Reference to the authoritative source |
| -------------- | ------------- | --------------- | ------------- | ------------------------------------- |
| _COMMAND_NAME_ | _OUTPUT_TYPE_ | _OUTPUT_TARGET_ | _OUTPUT_ROLE_ | _OUTPUT_SOURCE_OF_TRUTH_              |

## 6. Exit codes, error display, and the user's next action

### 6.1. Decisions at exit

Authoritative source for the exit code values: _EXIT_CODE_REFERENCE_

The following table shows the category of each exit code and the results that the user checks.

| Exit code   | Category        | Results that the user checks |
| ----------- | --------------- | ---------------------------- |
| _EXIT_CODE_ | _EXIT_CATEGORY_ | _RESULT_TO_CHECK_            |

### 6.2. Representative displays and the user's next action

The following table shows, for each representative event, the display, and the user's next action and how to confirm recovery.

<!-- Add rows for each of normal, warning, and abnormal results, and also cover no target and skipping, input failures, authentication failures, and unknown results of external processing. If re-execution can cause double processing or loss of results, write the state to check before re-execution. -->

| Event / condition | Exit code   | Key points of the display | The user's next action and confirmation of recovery |
| ----------------- | ----------- | ------------------------- | --------------------------------------------------- |
| _SUCCESS_EVENT_   | _EXIT_CODE_ | _DISPLAY_POINTS_          | _NEXT_ACTION_AND_RECOVERY_CHECK_                    |
| _WARNING_EVENT_   | _EXIT_CODE_ | _DISPLAY_POINTS_          | _NEXT_ACTION_AND_RECOVERY_CHECK_                    |
| _FAILURE_EVENT_   | _EXIT_CODE_ | _DISPLAY_POINTS_          | _NEXT_ACTION_AND_RECOVERY_CHECK_                    |

## 7. Notes / future issues

<!-- Add rows when there are references that have not been created, behavior that has not been confirmed, or unresolved matters. If there are none of these, delete the whole section. -->

The following table shows the impact and interim handling of each open question.

| Open question | Impact and interim handling              |
| ------------- | ---------------------------------------- |
| _OPEN_ITEM_   | _OPEN_ISSUE_IMPACT_AND_INTERIM_HANDLING_ |
