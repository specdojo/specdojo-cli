---
specdojo:
  id: specdojo:ifx-cmd-recipe
  type: recipe
  status: draft
  rulebook: specdojo:ifx-cmd-rulebook
  sample: specdojo:ifx-cmd-sample
  translated_from:
    locale: ja
    source_hash: 4a994d5a0091ffab4b90d76772b6962a7de80b9d3c1eb145b0a64ce94966f7ec
    date: "2026-12-23"
---

# External Command Integration Specification Recipe

This recipe shows how to turn the process boundary with an external CLI into a contract with which the caller can tell success from failure and decide on exactly one next action.

## 1. How to use this recipe

- This specification takes over the purpose of the integration from `ifx-index` (external system interface list) (Why), defines the state that the caller obtains after success and the promises about input, output, and exit status (What), and decides the identifying signals, retries, and how authentication is passed (How). The startup method is a reference to the authoritative document and settings key, and the specification itself can be reached from `spec_ref` in `ifx-index` (Trace).
- Prepare “Information to collect” as notes first, then write in the order of “Overall procedure”. Use “Going deeper” to look into only the items on which a decision has stalled.

## 2. Information to collect

| Item                                       | Information to collect                                                                                                                           | Where to get it                                                                                                                         |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Purpose of the integration                 | The caller and the integration target, the state that remains after success, and the operations to separate into another contract                | The target row of `ifx-index`, asking the person in charge of the caller                                                                |
| Authoritative source of the startup method | The document and settings key that decide the startup method, the supported version, and the reason for using a shell                            | For an AI provider CLI, the startup settings and the exec Configuration Guide; for others, the command reference and official materials |
| Input and output                           | The content and end of stdin, the range of stdout that is adopted, the use of stderr, and the paths and creators of files                        | The authoritative source, one actual output, asking the person who implements the caller                                                |
| Exit status                                | The published exit codes, the additional signals that separate failures with the same code, and where those signals are defined                  | The authoritative source, the settings that define the detection signals                                                                |
| Side effects and re-execution              | The changes that remain, the consumption of usage quota, the state that remains after a failure partway, and the means of preventing duplication | The authoritative source, asking the person in charge of operations                                                                     |
| Authentication                             | The authentication method, how it is passed, the reference name, the supplier, and where logs are saved                                          | Asking the person who manages authentication (do not collect the secret values themselves)                                              |
| Constraints                                | The working directory; the limits on time, parallelism, and the network; and whether each is fixed, depends on settings, or is undecided         | The startup settings, asking the person who implements the caller                                                                       |

## 3. Overall procedure

1. Decide the unit of integration first, and map the purpose in `ifx-index` to the state after success in one sentence. If operations with different purposes, permissions, or outputs remain mixed, a single set of exit statuses and side effects cannot be defined.
2. Decide the authoritative source of the startup method in `command`. How far you write the executable, arguments, and providers is determined by what the authoritative source holds.
3. In `streams` and `files`, separate the signals for observing success from the output that later processing adopts.
4. Write `exit_codes`. The observation signals decided in the previous step become the material for separating failures with the same code.
5. Write `side_effects` and idempotency. Unless you know the state that remains after a failure partway, you cannot decide whether a retry is allowed.
6. Write `authentication`.
7. Write `execution` and `error_handling` last. Choosing what to retry after the exit status and side effects are decided avoids retries without a condition for recovery.

## 4. Writing each section

### 4.1. Unit of integration and metadata

Questions:

- What on the caller's side has to be finished for this integration to be a success?
- Even if several operations or providers are grouped, can they be checked with the same success condition?

Tips:

- Asking the person in charge of the caller “What has to remain for this to be a success?” reveals the operations to separate.
- When you feel like copying the higher-level background, replace it with a reference to the target row of `ifx-index`.

### 4.2. Command and reference to the authoritative source

Questions:

- From which document and settings key is the startup method resolved?
- When a provider is added, which parts of this specification have to be corrected?

Tips:

- When you feel like listing provider names in parentheses or a comment in `executable`, or in parentheses in `purpose`, do not write them. The keys of the startup settings hold the list; in `executable`, write only that it is resolved from the first element. If you correct several places every time a provider is added, a copy remains.
- When you remove the list, a common mistake is to delete the reference names for authentication as well. Keep the reference names, because they are needed to identify what is authenticated.
- Check whether a shell is used by looking at the actual startup settings, rather than relying on the declaration.

### 4.3. Streams

Questions:

- By what do you judge the end of the process and the completion of the business operation, respectively?
- Which part of stdout does later processing adopt?

Tips:

- The fact that a structured report is output does not necessarily mean that the whole of stdout is structured. Look at one actual output, and check whether progress is mixed in.
- Do not copy the list of fields in the report; leave only the meaning used for decisions.

### 4.4. Files

Questions:

- Relative to what, and from what, is the path of each file determined?
- Does the CLI or the caller create each file?

Tips:

- A common mistake is to count logs and reports saved by the caller as output of the CLI. Ask the implementer who creates them, and separate them.

### 4.5. Exit status and identification conditions

Questions:

- By which additional signals are failures that return the same exit code separated?
- What does the caller do when no signal matches?

Tips:

- Many implementations cannot detect authentication failures and the like individually. Do not assert a cause that cannot be detected; leave it for a person to check.
- When you feel like copying the detection patterns, replace them with a reference to the settings that define them.

### 4.6. Side effects and idempotency

Questions:

- When it fails partway, what remains in external state, files, and usage quota?
- Who checks what before re-execution?

Tips:

- A common mistake is to think “It writes to the same file, so running it again is safe”. Ask about and check the additional consumption of usage quota and the differences of nondeterministic edits.

### 4.7. Injecting authentication

Questions:

- Who prepares the authentication value, and by which path is it passed to the process?
- Who masks it, and where: in arguments, stdout, stderr, or saved logs?

Tips:

- Ask the person in charge only about the mechanism and the reference name, not the secret value. Do not use actual values or paths of personal environments in examples either.

### 4.8. Execution constraints and failure handling

Questions:

- Are the limits on time and parallelism fixed, dependent on settings, or undecided?
- After a timeout or a failure to parse the output, how are child processes, partial output, and existing changes handled?

Tips:

- When a limit is not decided, a common mistake is to make up a value to pass a check. Separate the current behavior from the decision to be made, and leave it as _UNDECIDED_.
- For a usage limit, ask whether it is a short-term limit or exhaustion of the usage quota. How to wait differs.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. List the failure that each constraint and measure prevents, and remove those not connected to the purpose in `ifx-index`.
2. For each exit code, line up the input, additional signals, and next action, and look for places where several actions remain for the same observed result.
3. For each case that is retried, check whether there is a condition for recovering from the side effects.
4. Turn places where you wrote the same list, template, or detection patterns as the authoritative source back into references.

## 6. Good and bad examples

| Viewpoint           | Good example                                                                                                                                    | Bad example                                                                                                               |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Unit of integration | Make success of order registration the receipt of the acceptance number, and give it a specification ID separate from the inventory lookup      | Group registration and lookup, so that it is unclear what has to be finished for success                                  |
| List of providers   | In `executable`, write that it is resolved from the first element of the startup settings, and in `purpose`, write only the state after success | List the same provider names in the parentheses of `executable`, the parentheses of `purpose`, and a comment              |
| Stream              | Treat stdout as text that includes progress, and check completion by extracting the report at the end                                           | Treat the whole of stdout as JSON merely because there is a report, and judge completion by exit 0 alone                  |
| Exit status         | Treat it as a usage limit only when a nonzero exit matches a configured detection signal, and stop on anything else as a generic failure        | Treat every exit 1 as a temporary failure, and automatically retry even authentication failures that cannot be identified |
| Failure handling    | If parsing the output fails, stop retrying, keep the changes, and show who checks                                                               | Write only “Retry on failure”                                                                                             |

## 7. Viewpoints

| Viewpoint                    | What to check                                                                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Consistency with the purpose | Whether the state after success is connected to the purpose of the integration in `ifx-index`                                                                |
| Recovery                     | Whether, following re-execution from the state after a failure partway, there are conditions that avoid double processing and consumption of the usage quota |
| Boundary of delegation       | Whether details of APIs, files, and messages, or the startup template, are written separately from the authoritative source                                  |

## 8. Final checks

- No unsupported fixed values, and no declarations that differ from the actual startup method or creator, remain.
- The body, comments, and examples contain no secret values, URLs that contain secret values, or authentication paths of personal environments.
- Undecided items remain in a form from which the current behavior and where to check next can be traced.
