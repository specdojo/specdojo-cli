---
specdojo:
  id: specdojo:exec-config-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: a48ce5410a7e5b999f8e3c0db31de2ec86de2b35a13c472846d1f79077aa8c46
    date: "2026-12-26"
---

# exec Configuration Guide

For agent execution, SpecDojo defines work requirements in the phases of `sch-strategy-<track>.yaml`, and selects who executes from the agent definitions in `.specdojo/agent-members.yaml`. The human member roster is kept separately in `pm-members.yaml` of each project, and common execution policies such as rate limits in `exec-defaults.yaml`.

**Audience**

- Operators who design and change exec settings such as agent selection, providers, permissions, and retries

**What you will learn from this document**

- The division of responsibilities among the Schedule, members, and common exec settings, how agents are resolved, permission settings, and the steps for changing settings

**What to read next**

- See the [[specdojo:exec-operation-guide|exec Operation Guide]] for the execution steps that use the settings, and the [[specdojo:schedule-design-guide|Schedule Design Guide]] for the execution requirements on the Schedule side.

You do not need to read every section for the initial setup.

| Purpose                                                                | Sections to read                                                                                                                                                                |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Run one agent                                                          | `Division of roles among the configuration files`, `Execution requirements of a phase`, `Defining agents`, `exec-defaults`, `Distribution and scaffolding of provider settings` |
| Adjust rate limits, the number of parallel executions, and time limits | `Execution flow`, `Settings for the whole run`, `Settings per provider`                                                                                                         |
| Choose parent validations                                              | `Adding and excluding parent validations per project`, `Parent validation settings`                                                                                             |
| Compose an executor / reporter pipeline                                | `Composition of the executor / reporter pipeline`                                                                                                                               |
| Check the permission boundaries of unattended execution                | `Agent permissions and measures against prompt injection`, `Antigravity (agy) provider`                                                                                         |
| Change existing settings                                               | `Steps for making changes`                                                                                                                                                      |

## 1. Division of roles among the configuration files

| File                           | Role                                                                                          | Level of detail |
| ------------------------------ | --------------------------------------------------------------------------------------------- | --------------- |
| `sch-strategy-<track>.yaml`    | `mode`, `approach`, execution requirements, and optional `agent` / `agent_pipeline` per phase | Track           |
| `pm-members.yaml`              | Identity, contact information, and corresponding Role codes of humans                         | Project         |
| `.specdojo/agent-members.yaml` | Identity, capabilities, proficiency, priority, and optional `stage_role` of agents            | Repository      |
| `.specdojo/exec-defaults.yaml` | Difficulty routing, startup commands per provider, rate limit policy, and concurrency limits  | System          |

Normally, `sch-strategy` states in a phase “what capabilities are needed”, and an agent is selected automatically from the candidates in `.specdojo/agent-members.yaml`. You may designate an individual agent with `agent` only in a phase for which you plan the usage quota of a provider.

## 2. Execution requirements of a phase

For a phase with `execution: agent`, define `mode`, `capabilities`, and `proficiency` directly as needed. `mode` is the kind of plan/result, not a capability of the agent.

```yaml
phase_sets:
  first-pass:
    - id: enrich
      name: Investigate and enrich
      execution: agent
      task_suffix: "020"
      mode: edit
      proficiency: normal

  research-first-pass:
    - id: enrich
      name: Investigate and go deeper
      execution: agent
      task_suffix: "020"
      mode: edit
      capabilities: [web_search]
      proficiency: expert

  review-pass:
    - id: review
      name: Review
      execution: human
      task_suffix: "030"
      mode: review
```

| Field            | Required | Description                                                                                                                                                                                                                                                                                                                                                          |
| ---------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `execution`      | Optional | `agent` or `human`. `agent` when omitted                                                                                                                                                                                                                                                                                                                             |
| `mode`           | Optional | `edit` or `review`. `edit` when omitted                                                                                                                                                                                                                                                                                                                              |
| `approach`       | Optional | `draft` / `fully-guided` / `condense` / `recipe-guided` / `freeform` / `bootstrap` / `catalog-planning` / `strategy-planning` / `retrofit` / `cross-deliverable-dedup` / `cross-deliverable-check` / `rulebook-maintenance` / `recipe-maintenance` / `sample-maintenance` / `template-maintenance` / `finalize` / `bootstrap-finalize`. `*-authoring` cannot be used |
| `capabilities`   | Optional | List of necessary tools. Omit it when no tools are needed                                                                                                                                                                                                                                                                                                            |
| `proficiency`    | Optional | Necessary level of quality. `low` / `normal` / `high` / `expert` / `frontier`. When omitted, the levels other than `frontier` are candidates                                                                                                                                                                                                                         |
| `agent`          | Optional | Nicknames of the `executor` (required) and `reporter` (optional). Takes priority immediately after the CLI stage override                                                                                                                                                                                                                                            |
| `agent_pipeline` | Optional | The two stages, executor and reporter, and the `capabilities` / `proficiency` of each stage. When omitted, the conventional single-agent flow                                                                                                                                                                                                                        |

See the [[specdojo:approach-reference|approach Reference]] for the meaning of each value of `approach` and the policy for referring to the rulebook / recipe / sample / template.

`*-authoring` expresses a new kata ID and an authoring source by the order of `--target` in register, so it cannot be used in a phase of the Schedule. When it is specified in the strategy, plan generation stops.

In a pipeline, define `agent_pipeline.stages` in the order `executor`, `reporter`. Each stage has `stage_role` and optional `capabilities` / `proficiency`. In a phase that uses specific members, specify `agent.executor` / `agent.reporter` together with this. For an example of the structure of a pipeline, see `executor / reporter pipeline` in the [[specdojo:schedule-design-guide|Schedule Design Guide]].

The order of resolution is `--executor-by` / `--reporter-by`, then `agent` of the phase, then automatic selection by `capabilities` / `proficiency` / `priority`. Use the CLI for urgent replacement. A specified member must have the corresponding `stage_role`, and `schedule build` validates the nicknames and roles of the phase. The stage override cannot be used in a conventional single-agent task.

## 3. Defining agents

For a member in `.specdojo/agent-members.yaml`, define `type: agent` and `provider`, `capabilities`, `proficiency`, and `priority`. For an entity that represents a specific agent model, also define `model`. Define the reasoning effort not in the member but as `effort` in `command_params` (`by_proficiency`, `by_nickname`) of `exec-defaults.yaml`. The schema also accepts `effort` in a member, but it is not used to expand the startup command. Normally, the startup command is not written in the member; it is resolved by expanding `providers.<provider>.command_template` in `.specdojo/exec-defaults.yaml` with the member attributes (`{nickname}`, `{model}`, `{mode}`, `{proficiency}`, and the variables of `command_params`). Use `command` of a member only as an override for special setups that cannot be expressed with the template.

The following is an example of a whole registry. The top-level `version` is required. `mode` and `model` are needed when `command_template` of the provider uses them. This example can be started with the opencode `command_template` in “Local LLM setup (same provider for executor and reporter)” (which uses `{model}`, and `{agent}` chosen from `mode`).

```yaml
version: 1
members:
  - nickname: edit-agent
    display_name: Edit Agent
    email: null
    roles: []
    type: agent
    provider: opencode
    model: ollama-local/gemma4:31b-mlx-work-64k
    mode: edit
    capabilities: []
    proficiency: normal
    priority: 10

  - nickname: expert-web-agent
    display_name: Expert Web Agent
    email: null
    roles: []
    type: agent
    provider: opencode
    model: ollama-local/gemma4:31b-mlx-work-64k
    mode: edit
    capabilities: [web_search]
    proficiency: expert
    priority: 10
```

Give an entity that has a model a `nickname` made of the model family and the role, without the model version (e.g. `opus-executor`, `sol-review-executor`). Record the version in `model`. When using the same model family from a provider other than the default, put the provider name in front, as in `copilot-opus-executor`. Place names that point to an entity, such as conventional names, in the top-level `aliases`, and point to the entity or another alias with `alias_of`.

```yaml
version: 1
members:
  - nickname: sol-executor
    display_name: Sol Executor
    email: null
    roles: []
    type: agent
    provider: codex
    model: gpt-6.1-sol
    mode: edit
    stage_role: executor
    capabilities: [web_search]
    proficiency: expert
    priority: 10

aliases:
  - nickname: codex-expert-executor
    alias_of: sol-executor
```

Aliases can be chained, but the chain must not be circular, and its end must be an existing, enabled member. `loadMemberRoster` validates this consistency at loading. The conventional form without `aliases` also remains valid.

Both entity names and aliases can be used in `--by`, `--executor-by`, `--reporter-by`, `--fallback-executor-by`, and `--fallback-reporter-by`, and in `agent` of the Schedule / Job / routine. An alias is resolved to the entity before the command is composed, and `{nickname}` and `{model}` receive the values of the entity. Automatic selection takes entities as candidates from the start. Only the entity name is recorded as the actor of events, pipeline state, and results, so that the model that actually worked can be traced. The specified alias is not saved in a separate field of the actor; the agent member registry is the authoritative source for the correspondence.

For an agent dedicated to pipelines, specify `stage_role: executor` or `stage_role: reporter`. An existing agent that omits `stage_role` is only for the conventional single-agent flow. Automatic selection excludes agents with a stage role from conventional tasks, and excludes agents without a stage role and agents with a different stage role from a pipeline stage. This lets you add new pipeline agents without changing the existing agent definitions.

`exec run --auto` takes as candidates the agents that have all the `capabilities` of the phase or pipeline stage. When `proficiency` is specified, only matching agents are candidates; when it is not specified, the levels other than `frontier` are included in the candidates. The sort keys of the candidates are evaluated in the following order.

1. Agents in the busy state (in charge of a task that is `doing` in the event log) are placed last. This is to keep `--parallel` execution from concentrating on the same top agent and falling into a rate limit.
2. Ascending order of `priority` (if equal, go to the next).
3. Ascending order of the number of surplus capabilities.

`frontier` is the highest level, above `expert`. In automatic selection, it is a candidate only when the task or pipeline stage explicitly specifies `proficiency: frontier`. This condition does not change even when all the normal candidates are busy or when switching to the next candidate because of a rate limit. With the CLI that designates by name, `routing`, and `agent` of sch-strategy / Job, it can be used regardless of the proficiency requirement of the task.

After the sort, for a provider for which `providers.<provider>.max_concurrency` in `exec-defaults.yaml` is set, the candidates of that provider are excluded if the agents currently running have reached the limit. If candidates of another provider remain, one of them is moved up as the one that executes. When the providers of all candidates have reached their limits, the task is postponed without claiming it or creating a worktree (the task is kept as `todo` and is not lost). In `--loop` execution, the slot of the provider is released when an agent ends, and the next Ready task is put into the free `--parallel` slot. For the scope of application other than automatic selection and how to count, see “Settings per provider”.

For the rate limit of an agent designated by name in the phase or with `--executor-by` / `--reporter-by`, you can choose the handling with `--on-rate-limit stop|wait|fallback`. `stop` (default) puts it in the waiting state as before. `wait` waits until reset / retry-after of the provider (`cooldown_seconds` if there is none), and resumes the same stage once with the same agent. When the waiting time exceeds `pinned.max_wait_seconds` (8 hours by default), or when the resume time cannot be obtained, it stops. `fallback` switches only once to the agent specified with `--fallback-executor-by` / `--fallback-reporter-by` (or the default described later), and stops when none is specified or when the fallback also reaches a rate limit. The same specification can be used with `exec resume`.

## 4. Execution flow

Each project’s `exec-run.lock` prevents runs started manually, by routines, or by CI from overlapping for the duration of the run. `--parallel` operates within this lock, inside a single run. The exception is a run that joins a register worktree execution with `exec run --register ... --worktree --join` (see “Joining a running register worktree execution later” in the [[specdojo:exec-operation-guide|exec Operation Guide]]).

The default of the manual CLI when busy is `--if-busy fail`. Specify `wait` or `skip` explicitly as needed. A routine always passes `--if-busy skip` so as not to occupy a cron worker by waiting, and leaves the retry to the next cron tick.

When a rate limit is detected in automatic selection, it first switches to the next agent in priority order without waiting and executes again (the next candidate is assumed to be of another account/provider). Only when all candidates are at a rate limit does it perform another pass with the wait+backoff of `rate_limit_policy.on_critical.retry`, and repeats up to `max_attempts` times (counting the first pass as the first). This retry applies to all tasks, whether critical or non-critical.

When an agent is designated with `agent` of the phase or the CLI, the candidates are fixed to that one, and the above switching and additional passes are not performed. By default (`stop`) it stops, and only when `wait` or `fallback` is chosen does it follow the behavior of `--on-rate-limit` shown in “Defining agents”.

`rate_limit_policy.on_non_critical.action: skip` is a required item for compatibility with the existing schema, and is not referred to at execution. Setting it does not skip non-critical tasks. Keep this item in existing settings. The same handling applies to `rate_limit_policy` per provider.

```mermaid
flowchart LR
  T["ready task\nmode / capabilities / proficiency"]
  F1["agent-members\ncapabilities filter"]
  F2["proficiency filter\n(if specified)"]
  S["Sort by busy last → priority → surplus count"]
  M0["candidates[i]\nrun command"]
  RL{"rate limit?"}
  OK(["complete"])
  NX{"Next candidate?"}
  MN["candidates[i+1]\nswitch immediately"]
  WT{"Pass limit?"}
  WB["wait+backoff\nthen another pass"]
  BL(["block & log"])

  T --> F1 --> F2 --> S --> M0 --> RL
  RL -->|No| OK
  RL -->|Yes| NX
  NX -->|Yes| MN --> M0
  NX -->|No| WT
  WT -->|Not reached| WB --> M0
  WT -->|Reached| BL
```

## 5. exec-defaults

`.specdojo/exec-defaults.yaml` defines the execution policies common to all tracks. For the fixed validations that the parent runner executes outside the sandbox of the executor, specify only allowlist IDs in `pipeline.parent_validations`. In a separate-repository setup, you can also specify a pair of an ID and the repository in which to run it (`{ id, repo }`).

The former locations (`.specdojo/exec-agent.yaml`, and `rate_limit_policy` of `exec-strategy-*.yaml` under `execution_path`) are not read from 0.19.0 onward. If either remains, exec does not run with the defaults, and stops with an error that shows where to move the settings. `doctor` also shows the same content in the `agent settings` line. Move the values to `exec-defaults.yaml`, and then delete the old file or key.

```yaml
pipeline:
  parent_validations:
    - validate-schema
    - typecheck
    - test-unit
    - test-integration
  parent_validation_concurrency: 1 # Also 1 when omitted (serializes parent validation within a run and across joined runs)

run:
  max_concurrent_runs: 4 # Also 4 when omitted (total of the first run and the --join runs)
  git_index_lock_wait_seconds: 1200 # Also 1200 when omitted (seconds to wait for the release of index.lock)

rate_limit_detection:
  exit_codes: []
  stderr_patterns:
    - "rate limit"
    - "429"

# For the text when the provider API cannot be reached, settings per provider are recommended
connection_error_detection:
  stderr_patterns:
    - "ECONNREFUSED"

rate_limit_policy:
  cooldown_seconds:
    rate_limit: 900
  pinned:
    action: stop # stop | wait | fallback. --on-rate-limit of the CLI takes priority
    max_wait_seconds: 28800 # The default is also 8 hours
    # fallback_executor_by: claude-expert-executor
    # fallback_reporter_by: claude-reporter
  on_non_critical:
    action: skip
  on_critical:
    action: try_next
    retry:
      max_attempts: 3
      initial_wait_seconds: 60
      backoff_multiplier: 3
      max_wait_seconds: 600
    on_exhausted: block
```

While waiting with `wait`, it holds the execution lock of the project to protect the same worktree and the state of register / pipeline from another run. A `--join` execution of a register worktree can continue to work within the range of the shared slots. The resume time and the switching source and destination of wait / fallback are recorded in the pipeline state and the executor evidence.

### 5.1. Adding and excluding parent validations per project

When multiple projects refer to the same `exec-defaults.yaml` and you add parent validations to only some projects, use `projects.<id>.run.parent_validations` in `.specdojo/specdojo.config.json`. This array does not replace `pipeline.parent_validations` of the shared defaults; it is added after it in the specified order.

```json
{
  "projects": {
    "prj-0001": {
      "run": { "exec_defaults": ".specdojo/exec-defaults.yaml" }
    },
    "prj-0002": {
      "repos": [{ "name": "specdojo-lp", "path": "../specdojo-lp" }],
      "run": {
        "exec_defaults": ".specdojo/exec-defaults.yaml",
        "parent_validations": [
          { "id": "typecheck", "repo": "specdojo-lp" },
          { "id": "lint-ts", "repo": "specdojo-lp" }
        ]
      }
    }
  }
}
```

In this example, the validations of the shared defaults apply to both projects, and the two for `specdojo-lp` apply only to runs of `prj-0002`. `prj-0001` is not affected even though it does not have `specdojo-lp` in `repos`. When the same pair of ID and `repo` is written on both the shared side and the project side, it is an error before the agent starts, as a duplicate after the combination. The parent runner also executes project-specific validations with a fixed argv, and `source: runner` and the `repo` in which they ran are recorded in the evidence.

To reduce the validations of the shared defaults, specify the validations to exclude in `projects.<id>.run.parent_validations_exclude`. For example, when the shared list is `lint-fm`, `lint-md`, `lint-ts`, `typecheck`, `test-unit`, `test-integration`, and `validate-schema`, the settings that remove the validations of the main product only in `prj-0002`, which handles documents and the LP, are as follows. You do not need to duplicate `exec-defaults.yaml`.

```json
{
  "projects": {
    "prj-0001": {
      "run": { "exec_defaults": ".specdojo/exec-defaults.yaml" }
    },
    "prj-0002": {
      "repos": [{ "name": "specdojo-lp", "path": "../specdojo-lp" }],
      "run": {
        "exec_defaults": ".specdojo/exec-defaults.yaml",
        "parent_validations_exclude": [
          "lint-ts",
          "typecheck",
          "test-unit",
          "test-integration",
          "validate-schema"
        ],
        "parent_validations": [{ "id": "typecheck", "repo": "specdojo-lp" }]
      }
    }
  }
}
```

The effective list is obtained in the order “exclude from the shared defaults → add those of the project”. In `prj-0002` of this example, only `lint-fm`, `lint-md`, and `typecheck` of `specdojo-lp` are executed, and the seven of `prj-0001` do not change. When the exclusion is omitted or set to `[]`, the conventional appending behavior is kept. The settings of the shared defaults other than the validations are also kept.

An element of the exclusion is also an ID or `{ id, repo }`. An ID alone is the same as `repo: project`, and does not exclude a validation with the same ID for a product repository. What can be excluded is limited to pairs of an ID and an execution destination that exist in the shared list, and nothing is excluded from the additional list of the project. An unknown ID, an invalid element, the exclusion of a pair that does not exist in the shared list, and a duplicate pair in the exclusion list or the final list are configuration errors before the agent starts. The shared list itself before the exclusion is also validated, so an exclusion cannot hide an invalid shared setting. You may put an excluded pair back at the end with the additional list.

### 5.2. Difficulty routing of register

`routing` defines, for each `difficulty` (`hard` / `medium` / `easy`) of a ticket, the executor and reporter of the register pipeline, and the handling when a designated agent reaches a rate limit.

```yaml
routing:
  hard:
    executor_by: sol-executor
    reporter_by: gemma26-reporter
    on_rate_limit: wait
    fallback_executor_by: opus-executor
    fallback_reporter_by: sonnet-reporter
  medium:
    executor_by: neon-executor
    reporter_by: gemma26-reporter
    on_rate_limit: fallback
    fallback_executor_by: sol-executor
    fallback_reporter_by: sonnet-reporter
  easy:
    executor_by: qwen-executor
    reporter_by: gemma26-reporter
    on_rate_limit: fallback
    fallback_executor_by: neon-executor
    fallback_reporter_by: sonnet-reporter
```

`exec run --register` uses this specification only when the ticket has `difficulty` and there is a corresponding table. When the ticket has no difficulty, or there is no corresponding table, it returns to the conventional automatic selection by `stage_role` and `priority`. For `--executor-by`, `--reporter-by`, `--on-rate-limit`, and the fallback specifications of the CLI, only the specified items take priority over the table. Even with `on_rate_limit: wait`, the fallback is used as the switching destination when a connection cannot be made.

In normal execution (including `--force-restart`), it resolves the routing of all the selected items, and checks the fallbacks of the designated executor and reporter before recording start, generating the plan/result, and creating the worktree. When a stage specification in the CLI results in the same agent as the fallback of the routing, it also stops with exit code 1 as a configuration error. Specify another fallback explicitly, or change the agent specification of the stage, and then execute again.

The `easy` example above that uses `qwen-executor` presupposes an operation limited to work whose range of changes is completed inside docs, src, and tests and that changes nothing outside them. Decide the difficulty not from the priority but from the necessary reasoning and judgment and the safe range of changes.

`specdojo init --exec` generates the table of the three levels to match the members of the selected provider. When multiple providers are selected, the executor / reporter of a subsequent provider are also used as examples of the fallback.

### 5.3. Parent validation settings

Parent validation is the validation that the parent runner executes outside the sandbox of the executor. After the executor succeeds and before the reporter starts, it executes the validations of the IDs listed in `pipeline.parent_validations`.

#### 5.3.1. IDs that can be specified

An ID is resolved to a fixed command with the built-in allowlist, and the parent runner executes it with a fixed argv and `shell: false`. A command or arguments cannot be written in the settings or the executor evidence. An unknown ID and a duplicate ID are configuration errors before the agent starts. The following 14 IDs are permitted, and `ParentValidationId` in `src/exec/parent-validation.ts` is the authoritative source.

| ID                 | Command                    | What is checked, and premises                                                                                                                                                                  |
| ------------------ | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `validate-schema`  | `npm run validate:schema`  | Schema validation                                                                                                                                                                              |
| `typecheck`        | `npm run typecheck`        | Type check of TypeScript. Vitest does not check types. If this is not specified, type errors are not found until the pre-commit hook at integration. Place it before `test-unit` to stop early |
| `test-unit`        | `npm run test:unit`        | Unit tests                                                                                                                                                                                     |
| `test-integration` | `npm run test:integration` | Integration tests                                                                                                                                                                              |
| `test-docs`        | `npm run test:docs`        | Only the tests that read the actual documents in `docs/ja/specdojo/**` and `docs/specdojo/**`                                                                                                  |
| `lint-ts`          | `npm run lint:ts`          | ESLint. As with `lint-fm` and `lint-md`, if this is not specified, errors are carried over until `npm run check` after integration                                                             |
| `lint-fm`          | `npm run lint:fm`          | Lint of frontmatter                                                                                                                                                                            |
| `lint-md`          | `npm run lint:md`          | Lint of Markdown                                                                                                                                                                               |
| `lint-fm-changed`  | `npm run lint:fm:changed`  | Lint of the frontmatter of only the Markdown changed in the working tree                                                                                                                       |
| `lint-md-changed`  | `npm run lint:md:changed`  | Lint of only the Markdown changed in the working tree                                                                                                                                          |
| `lint-mermaid`     | `npm run lint:mermaid`     | Syntax of Mermaid diagrams. markdownlint and remark do not check the content of diagrams. The Mermaid dependency used for the check is needed                                                  |
| `lint-d2`          | `npm run lint:d2`          | Syntax of D2. The dependencies of docs-site and D2 CLI v0.9.0 on the PATH are needed. When the CLI is not installed or its version differs, it fails as unchecked                              |
| `build`            | `npm run build`            | Check of the build. It can be confirmed before integration even in an environment where npm cannot be run in the sandbox of the agent                                                          |
| `format-check`     | `npm run format:check`     | Check of code formatting. The use is the same as `build`                                                                                                                                       |

#### 5.3.2. Repository that runs the validation

In a separate-repository setup in which `repos` is declared in a project of `specdojo.config.json`, you can write `{ id, repo }` in an element of `pipeline.parent_validations` to assign the repository in which to run the validation. An element with only an ID runs in the project repository. In `repo`, write `project`, which represents the project repository, or the name of a product repository declared in `repos`.

```yaml
pipeline:
  parent_validations:
    - lint-md # Project repository (lint of documents)
    - validate-schema # Project repository (schema validation)
    - { id: typecheck, repo: app1 } # Product repository app1
    - { id: test-unit, repo: app1 }
    - { id: test-unit, repo: app2 } # The same ID can also be assigned to another repository
```

- The parent runner runs the validation with the task worktree of the assigned repository (`<worktree_base>/<task-id>/<repo>/`) as `cwd`. It is not omitted even when that repository has no changes. This is to detect breakage of the integration destination.
- `repo` is recorded in the results of parent validation in the evidence. It is recorded when the task has a product repository, or when the element is `{ id, repo }`. When only an ID is written in a project without `repos`, the evidence and the execution location are the same as before.
- When the executor reports a validation of a product repository as `not_run` or `not_applicable`, it includes the target repository in the command, as in `npm --prefix <repo> run <script>`, `<repo>:<path>`, or `$SPECDOJO_REPO_<NAME>` / `${SPECDOJO_REPO_<NAME>}`. The runner matches by the pair of command and repository, and a success in another repository does not substitute for it (see “Judging validation results”).
- In logs and block reasons, a validation of a product repository is shown as `<repo>:<id>` (e.g. `app2:test-unit`).
- A validation assigned to a repository that has no worktree for the task becomes `failed` without starting the command. The same applies when a name not in `repos` is written.
- A duplicate pair of `id` and `repo`, a key other than `id`, `repo`, `paths`, `parallel`, and `related`, and an object with only `id` are configuration errors before the agent starts. `paths`, `parallel`, and `related` are explained in “Choosing validations according to the change”.
- The command executed is a fixed argv per ID in every repository (e.g. `test-unit` is `npm run test:unit`). No means of specifying a command or npm script name per repository is provided. When the npm script name of a product repository differs, provide a script with the same name as in the allowlist (such as `test:unit`) in `package.json` on the product side. Do not assign to that repository a validation for which you cannot provide one. If you assign it without the script, `npm run` fails and the parent validation becomes `failed`.

#### 5.3.3. Choosing validations according to the change

When you write `paths` in an element, you can choose validations by the kind of change. The parent runner compares the files that the executor changed with the globs of `paths` (`**`, `*`, `?`, and `{a,b}`, relative to the assigned repository), and if no file matches, it does not run the validation and records it as `not_applicable`. `not_applicable` is not treated as a failure, and it does not block even when the executor reports the same validation as `not_run`. In the following cases, the validation runs even with `paths`.

- A validation for which `paths` is not written (when in doubt, do not write it, and run it every time as before).
- When there is no list of changes, or it was cut off at the limit of the evidence (1,000 entries).
- Revalidation after merging the integration destination before the reporter is resumed.

```yaml
pipeline:
  parent_validations:
    - lint-md
    - validate-schema # Runs even for a change to documents only
    - { id: typecheck, paths: ["{src,tests,tools}/**", "tsconfig*.json"] }
    - { id: test-unit, paths: ["{src,tests,tools}/**", "docs/ja/specdojo/**", "vitest.config.*"] }
```

When you write `parallel: true` in an element, it runs at the same time as the elements with `parallel: true` immediately before and after it. Elements without it run one at a time in the order of the settings as before. The results are recorded in the order of the settings. Use it only for light validations such as lint, and do not add it to test validations that use vitest.

The validation of a run that changed only documents can be made lighter with the following IDs.

- The range of `lint-md-changed` and `lint-fm-changed` is the same as that of the hook of the integration commit. If there are no changes, they do nothing and succeed. In a run that changed settings or lint rule files, also run the full `lint-md` / `lint-fm` with `paths`.
- When using `test-docs`, remove documents from the `paths` of `test-unit` and `test-integration`, and run this validation for changes to documents only.

```yaml
pipeline:
  parent_validations:
    - { id: lint-md-changed, parallel: true }
    - { id: lint-fm-changed, parallel: true }
    - { id: lint-md, paths: ["packages/docs-lint/**", ".markdownlint*"], parallel: true }
    - { id: test-docs, paths: ["docs/ja/specdojo/**", "docs/specdojo/**"] }
```

When you write `related: true` in an element of `test-unit` or `test-integration`, only the test files related to the changed files are run. If you do not write it, all of them are run as before. The parent runner traces, from each test under `tests/`, the relative imports (excluding `import type` / `export type` statements, which disappear at execution; `typecheck` checks changes to types across everything) and the files that the test starts as a child process (such as `src/specdojo.ts`; `dist/<name>.js` is regarded as `src/<name>.ts`), and passes the test files that depend on the changed files after `--` of the fixed npm script. To avoid oversights, all of them are run in the following cases.

- When there is no list of changes, or it was cut off at the limit of the evidence.
- When no related test is found.
- When the foundation or settings of the tests were changed (`vitest.*`, `tests/helpers/**`, `tests/setup/**`, `tests/fixtures/**`, `package.json`, `package-lock.json`, `tsconfig*.json`, `lefthook.yml`, `.specdojo/**`, and `docs/specdojo/**`).
- When a file other than code (such as YAML or a snapshot) was changed under `src/`, `tests/`, `tools/`, `packages/`, or `scripts/`.

Imports do not connect a change to a test that scans directories of sources or documents to check a rule. The parent runner recognizes such scans automatically from the test and the helper code under `tests/` that it imports. A test that calls something that lists a directory (such as `readdir`, `glob`, or `git ls-files`) and starts from the real repository (such as `process.cwd()` or `import.meta`) is regarded as scanning the directories written in its code (such as `src` or `docs/en`), and it is also run when a file in them was changed. If the range cannot be read from the code, it is regarded as the whole repository. Tests that read only temporary directories are not included. When only scanning tests match the change, all of the tests are run, as when no related test is found.

Because this is judged from the text of the code, the following scans are not recognized. A test is selected if you write the listing call and the paths of the scanned directories directly in it.

- A scan done only inside a command or tool started as a child process.
- A scan that an imported function delegates to yet another module.
- A scan by a function called through `require` or an alias.
- A scan for which only part of the range is written in the code and the rest is decided at execution.

The result of the selection remains in `test_selection` of the evidence of that validation. It consists of `mode` (`related` or `full`), `reason` (the reason for narrowing or reverting, changed files on which no test depends, and the tests added because of a scan with the directories that matched the change; anything beyond 1,000 characters is cut off), `selected_tests` (the tests that were run), and `omitted_tests` (the tests that were not run). `related tests only (...)` or `full run (...)` is also added at the beginning of `summary`. A validation that was narrowed and became `passed` also satisfies `covered_by` of `commit_hook_skips`, so the full hooks of the integration commit (such as `npm test`) are not run either.

```yaml
pipeline:
  parent_validations:
    - {
        id: test-integration,
        paths: ["{src,tests,tools,scripts,packages}/**", "vitest.*"],
        related: true,
      }
```

`related: true` is for speeding up the check before integration, and does not substitute for running all of them. “Executing and recovering the executor / reporter pipeline” in the [[specdojo:exec-operation-guide|exec Operation Guide]] is the authoritative source for when to run all of them (at night and before a release) and how to fix a failure.

### 5.4. Settings for integration and creating the result

`pipeline.commit_hook_skips` declares Git hooks (command names of lefthook) that are not run again in the integration commit of the runner. Only when all the parent validations listed in `covered_by` are `passed` in that run is the commit executed with `LEFTHOOK_EXCLUDE`. `not_applicable` and failed validations do not substitute for a hook, so the hook is run in those cases. The hooks when a human commits by hand do not change.

```yaml
pipeline:
  commit_hook_skips:
    - { hook: typecheck, covered_by: [typecheck] }
    - { hook: test, covered_by: [test-unit, test-integration] }
    - { hook: test, covered_by: ["cli:test-unit", "cli:test-integration"] }
```

The labels in `covered_by` determine for which repository the hook is skipped.

- An element that lists only `<id>` takes effect on commits to the repository of the project, and an element that lists only `<repo>:<id>` takes effect on commits to that product repository. The result of `cli:test-unit` does not skip hooks of other repositories.
- An element that mixes labels of multiple repositories does not skip a hook in any commit. When skipping a hook with the same name in multiple repositories, separate the elements per repository, as in the example above.
- In a commit of a product repository, the hook is skipped only when the content (`HEAD` and uncommitted changes) is the same at the start of parent validation and at the commit. If the content has changed, such as after merging the integration destination at resumption, the hook is run.

Skipped hooks appear in the log as `commit hooks skipped (covered by passed parent validations): ...`, and hooks not skipped because the content changed appear as `commit hooks kept (...)`. The lines of a product repository start with `<repo>:`.

`pipeline.post_integration` specifies, as `{ id, paths }`, the processing that the parent runner runs after the integration commit of a worktree execution. The IDs are a fixed allowlist, and at present there is only `build-dist` (`npm run build`). An unknown ID, missing or empty `paths` or an empty string in it, extra items such as `command` / `args` / `repo`, and a duplicate ID are refused when the settings are loaded. The processing runs only when the diff of the integration commit matches `paths`, and runs while holding the exec lock, so it does not overlap the integration of runs running at the same time. Even when it fails, the integration is not reverted; it places `dist/.specdojo-build-failed` and stops the next `exec` with the dist-freshness judgment. The result remains in `post-integration.log` of the records of the run as `passed` / `failed` / `skipped` (`paths` did not match).

```yaml
pipeline:
  post_integration:
    - id: build-dist
      paths: ["src/**", "tsconfig*.json"]
```

When `pipeline.mechanical_result` is set to `true`, the runner creates the edit result without starting the agent of the reporter. This targets only an edit whose outcome is completion and for which the executor returned `final_message`. The work performed is each line of `final_message`, and how the work proceeded states that the runner created it. For a review, a block, and a rendering failure, the reporter writes the result as before. The default is `false`.

### 5.5. Settings for the whole run

`run.grade_execution` is the default execution location of `grade run`. As with `run.register_execution`, specify `worktree` or `in-place`; when omitted, it is `in-place` as before. `--worktree` / `--in-place` of the CLI overrides the setting. With `worktree`, the results are committed to the branch of a dedicated worktree and merged once into the current branch at the end of the run, so the working tree is kept clean while it is running. The entry points that work inside a worktree of exec (the grade before review, and `job-grade-kata` and `job-grade-deliverable`) specify `--in-place` explicitly and are not affected by this setting. See `grade run` in the [[specdojo:command-reference-grade|CLI Command Reference (grade)]] for details of the merge.

`run.grade_same_agent` is the behavior when the grader of `grade run` is the same subject as the agent that wrote the document (the same agent in the roster; this includes an alias and does not include a match of the model alone). `warn` (when omitted) outputs a warning, continues the evaluation, and keeps the match in `editor_match` of the evaluation result. `stop` ends with an error without starting an agent. It is `warn` when omitted so that a project with only one usable agent can still evaluate. A document written by a person and a document whose writer is unknown are evaluated without the comparison with either value. See `grade run` in the same reference for how the comparison is made.

`run.max_concurrent_runs` is the limit on the number of `exec run` processes that can run at the same time in the same project. It is counted as the total of the first run and the runs that join a register worktree execution with `--join`. Only a positive integer can be specified, and it is `4` when omitted or when the value is invalid. Specifying `1` disables `--join`. You can check the number currently in use with `exec slots --project <project-id>`.

`run.git_index_lock_wait_seconds` is the number of seconds for which git operations of the runner, such as integration and recording, wait for the release of an `index.lock` held by another process (such as the pre-commit hook of a commit made by hand). Only an integer of 0 or more can be specified, and it is `1200` (20 minutes) when omitted. An invalid value is an error when the settings are loaded. It retries at 1.5-second intervals for the first 10 times and at 5-second intervals after that, and while waiting it outputs `warning: waiting for index.lock to be released (elapsed <elapsed> / limit <limit>, lock: <path>, ...)` every 30 seconds. When the limit is exceeded, it fails with the path of the lock and the candidate causes (a hook is running, or an old lock left by a git that ended abnormally). After the first 10 times, when the lock file remains but not a single git process is running, it regards the lock as old and fails with `index.lock looks stale` without waiting for the limit. This judgment uses `/proc` of Linux. In an environment where it cannot be read (macOS and Windows), a lock file last updated more than one hour ago is regarded as old, and for a newer one it waits until the limit. The runner does not delete the lock file. A human deletes it after confirming that no git process is running. A hook failure is not regarded as contention. Even when the output of a hook contains the text `index.lock`, the command is not retried and the failure of the hook is returned.

This value also determines the limit of the scheduler lock, with which integrations and recordings of the runner wait for each other (`run.git_index_lock_wait_seconds` plus 20 minutes; 40 minutes by default). See “merge” in the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]] for how it waits.

`pipeline.parent_validation_concurrency` is the limit on the number of items for which parent validation can be executed at the same time within one `exec run` process. Only a positive integer can be specified, and it is `1` when omitted. Even when multiple items are executed in parallel with `--parallel`, parent validation is executed serially, one item at a time. Because vitest starts multiple workers per validation, overlapping validations cause timeouts unrelated to the deliverables through the load on the container. The default is meant to prevent this. The limit targets only parent validation, and the executor and reporter work in parallel according to `--parallel`. An item waiting for a free slot outputs `Waiting for parent validation slot: <item> (<validation ID>); running: <running item>` to the log, and outputs `Parent validation slot acquired: <item>` when it obtains the slot.

This serialization applies to all paths within the same `exec run` process. The targets are validation after the executor succeeds, re-execution of validation before the reporter is resumed, and the validation of `exec trial`. `exec run` of the same project is made exclusive for the whole run by `exec-run.lock`, so normally validations of separate processes do not overlap. Runs that joined a register worktree execution with `--join` work in parallel with each other, so a process that obtained `exec-run.lock` or a joining slot also obtains a slot with the same limit in `exec/.locks/parent-validation/`. This keeps parent validation to at most `parent_validation_concurrency` even across joined runs. An item waiting for a slot of another process outputs `Waiting for parent validation slot held by another exec run: <item> (<validation ID>)` to the log. The slot is a lock with a heartbeat; when the process ends abnormally, it is regarded as stale 30 seconds after the heartbeat stops, and a subsequent run takes it over. Therefore, an unrelated run does not remain stopped because of a slot that was not released. When runs of different projects are started at the same time, the locations of the locks differ, so their validations can overlap. Validations that the executor runs in the sandbox are outside the management of the runner. For this reason, move `test-unit` / `test-integration`, which use vitest, to `parent_validations`, and do not have the executor run them.

#### 5.5.1. Execution location of register

`run.register_execution` is the default execution location of `exec run --register`. Specify `worktree` or `in-place`. When omitted, it is `in-place` for compatibility with existing repositories. `--worktree` / `--in-place` of the CLI overrides the setting, and specifying both at the same time is an error.

#### 5.5.2. Review after integration and automatic close

`run.register_post_review` is a boolean that specifies whether to execute a read-only review pipeline after the worktree integration of register, and to automatically close a todo / issue or move it to `waiting` according to the verdict. The default is `false`. You can also enable it for only one run with `--post-review` of the CLI. The default of the review executor is `claude-expert-review-executor`, and `--review-by` takes priority. For the detailed judgment, and the rule that an item that changed the runner itself is not closed automatically, see the [[specdojo:exec-operation-guide|exec Operation Guide]].

### 5.6. Settings per provider

Place settings whose behavior differs per provider in `providers.<provider>`. Each key completely replaces the corresponding global value, and unspecified keys fall back to the global value. `<provider>` corresponds to `provider` of a member in `.specdojo/agent-members.yaml`. The keys that can be specified are as follows.

- `command_template`: The command template that starts the agents of the provider. `{nickname}`, `{model}`, `{mode}`, `{proficiency}`, and the variables of `command_params` are expanded with the member attributes. A conventional member without `model` can use `model` of `command_params` as before. It has no global default.
- `command_params`: The table of additional variables of the template. Place pairs of a variable name and a value in `by_mode.<mode>`, `by_proficiency.<proficiency>`, and `by_nickname.<nickname>`. For the same variable, the order of priority is `by_nickname`, `by_proficiency`, `by_mode`.

A provider that starts a `frontier` member requires `command_params.by_proficiency.frontier`. If it is not defined, it stops before startup, showing the member name and the missing configuration path. The same check is performed for the `command` override of a member. If no additional variables are needed, you can write `frontier: {}`. The template of `specdojo init --exec` provides `{ effort: xhigh }` for Codex and `{}` for the other standard providers. In an existing repository, add this setting before adding the member.

- `rate_limit_detection`: Detection signals specific to the provider (`stderr_patterns` takes priority).
- `connection_error_detection`: Detection signals for when the provider API or a local LLM cannot be reached (`stderr_patterns` takes priority).
- `rate_limit_policy`: The retry / fallback / block policy specific to the provider.
- `rate_limit_policy.cooldown_seconds`: The explicit number of seconds of deferral, used only for a retryable signal without reset / retry-after. For an unspecified kind, the resume time is not estimated.
- `max_concurrency`: The limit on running agents of the provider at the same time in one round (a positive integer). When unspecified, 0 or less, or not an integer, it is treated as “no limit”.
- `agent_timeout_seconds`: The limit on the time from starting the CLI of an agent of the provider once until it ends (seconds, an integer from 1 to 2147483). If unspecified, there is no limit, and it waits until the CLI ends. A value out of range or not an integer stops with an error before startup.
- `allow_commands`: Commands additionally permitted to the edit executor of claude and opencode. For how to write them, see “Commands permitted to the edit executor of claude” and “Commands permitted to the edit executor of opencode”.

`{lower_snake}` such as `{nickname}` is a runtime variable expanded at each execution, and the finished form is the state in which the notation remains as is in the file. It is a notation separate from `_UPPER_SNAKE_`, the fill-in placeholder of template deliverables (which disappears once filled in). `When to use other placeholder notations` in the [[specdojo:template-authoring-standard|Template Authoring Standard]] is the authoritative source for choosing between them.

```yaml
providers:
  claude:
    command_template: "claude -p --verbose --agent {agent} --model {model} --settings .specdojo/claude/settings.{mode}.json"
    command_params:
      by_mode:
        edit: { agent: claude-executor }
        review: { agent: claude-review-executor }
        report: { agent: claude-reporter }

  codex:
    command_template: 'codex exec --ephemeral --sandbox workspace-write -c approval_policy="never" -c sandbox_workspace_write.network_access=false --model {model} -c model_reasoning_effort="{effort}"'
    command_params:
      by_proficiency: # Uses model of the entity member, and switches only effort
        normal: { effort: medium }
        expert: { effort: high }
        frontier: { effort: xhigh }
      by_nickname:
        sol-review-executor: { effort: xhigh }
```

`by_nickname` is for replacing the model and so on for only some members of the same provider. A variable of the same name across layers is permitted as an intentional override. On the other hand, `nickname`, `mode`, and `proficiency` are built-in variables, so they cannot be redefined in any layer of `command_params`.

For Claude Code and OpenCode, separate the identity of the member from the role definition chosen with `--agent`. `model` of the entity member is expanded into `{model}` and `agent` of `command_params` into `{agent}`, so that multiple models share the same role file. For edit / review / report, override `agent` with `by_mode`; for roles that are not determined uniquely by mode alone, such as expert and grade, override it with `by_proficiency` or `by_nickname`.

`connection_error_detection` detects failures to reach the provider API or a local LLM with the same mechanism of exit codes and output patterns as `rate_limit_detection`. If there is a corresponding fallback in `--fallback-executor-by` / `--fallback-reporter-by` or `rate_limit_policy.pinned`, it switches only once to the substitute agent, independently of the value of `--on-rate-limit`. When there is no fallback, it stops as a normal agent failure. For a connection error, `wait` for the same agent is not performed. The cause of the switch is recorded in the pipeline state, the executor evidence, and the result. The text differs per provider, so placing it in `providers.<provider>.connection_error_detection` is recommended.

Use `max_concurrency` to keep a provider that shares a single model on the same host (e.g. `opencode` with a local Ollama) from becoming unstable through memory contention and waiting for model loading when multiple agents start at the same time. You can serialize only that provider without lowering the global `--parallel`. The scope of application and how to count are as follows.

- Automatic selection (`exec run --auto`): Counted within one `exec run` process.
- The executor / reporter pipeline executed in the worktree mode of register (including `--parallel` / `--resume`): Each stage individually obtains a slot of `exec/.locks/provider-<provider>/`, and waits until one is free. It is counted across runs joined with `--join`. You can serialize only the reporters of the same provider while running executors of different providers in parallel.
- `agent` of a Schedule phase, explicit specification with `--by` / `--edit-by` / `--review-by` / `--executor-by` / `--reporter-by`, and resume execution of a Schedule task: Not applied. Designation in the worktree execution of register follows the item above.

```yaml
providers:
  opencode:
    # Limits opencode to one running at a time (other providers remain parallel according to --parallel).
    max_concurrency: 1
```

`agent_timeout_seconds` keeps a frozen agent from continuing to occupy the run and the execution slot. The runner starts the CLI of a provider for which a limit is set in a dedicated process group. When the limit is reached, it sends SIGTERM to that group, and sends SIGKILL if processes still remain 10 seconds later. Grandchild processes that the CLI started are also in the same group, so they do not remain. After stopping it, it does not apply the detection of rate limits and connection errors, and does not switch to another agent or retry either. The run becomes blocked, and `agent timed out after <seconds>s (providers.<provider>.agent_timeout_seconds)` remains as the reason. The targets are the startups of agents of the executor, reporter, in-place, and Job. A provider for which no limit is set is started in the same process group as the runner, as before.

```yaml
providers:
  claude:
    # Stops and blocks when one startup exceeds 2 hours.
    agent_timeout_seconds: 7200
```

#### 5.6.1. Startup on Windows

The agent commands (`command_template`, and `command` of a member) run with `/bin/sh` on Linux and macOS, and with `bash.exe` of Git for Windows on Windows. This is the same even when `specdojo` is started from PowerShell or `cmd.exe`. It applies to `exec trial`, the diagnosis of the watch, and the triage of the inbox as well as to the executor and reporter. Single quotes, environment variables before the command, `"$(cat)"`, and paths that contain spaces can be written in the same way as on Linux and macOS. The steps of jobs and routines still run with `cmd.exe` ([[specdojo:job-sequence-guide|Examples of Sequential Jobs]]).

`bash.exe` is searched for in the following order. Those that start WSL, such as `C:\Windows\System32\bash.exe`, are not selected.

1. The absolute path in the environment variable `SPECDOJO_GIT_BASH`. When the value cannot be used, it stops without moving on to the other candidates.
2. `bin\bash.exe` in the installation location of Git for Windows, obtained from `git --exec-path`.
3. `bin\bash.exe` in the default installation locations (`Program Files\Git`, and `%LOCALAPPDATA%\Programs\Git` for an installation per user).

When it is not found, `doctor`, and `exec run`, `exec resume`, and so on before they start an agent, show how to install it and stop with exit code 1. `exec run --dry-run` does not check this, because it does not start an agent.

Note the following points on Windows.

- So that Git Bash does not rewrite arguments and environment variables that it regards as paths, the command is started with `MSYS_NO_PATHCONV=1`, `MSYS2_ARG_CONV_EXCL=*`, and `MSYS2_ENV_CONV_EXCL=*`. These environment variables are also inherited by the agent and by the Git Bash that the agent opens. A path of the form `/c/...` or `/tmp/...` passed to a Windows executable is not converted, so use a relative path or a path converted with `cygpath -w`.
- A command line on Windows is limited to 32,767 characters. A provider to which the prompt is passed as an argument with `"$(cat)"` (copilot and antigravity) can fail to start with a long plan. claude, codex, and opencode, to which it is passed through stdin, do not reach this limit.

### 5.7. Remedies of the watch

`watch` selects the remedy to apply for each kind of stop classified by `orchestrator watch-scan`. The default of every remedy is `none`, and if `watch` is not written, the watch only records and reports. No remedy is applied to stops that need a decision, interruptions, and stops that could not be classified, regardless of the settings. “Applying remedies to stopped executions” in the [[specdojo:exec-watch-guide|Execution Watch Guide]] is the authoritative source for the behavior and records of the remedies.

```yaml
watch:
  remedies:
    usage_limit:
      action: wait # none | wait | fallback
      fallback_executor_by: sonnet-executor
      fallback_reporter_by: sonnet-reporter
      switch_after: 12h # Switches to the substitute agent if the release is later than this
      unknown_resume_wait: 1h # Time to wait when the release time cannot be read
    load_timeout:
      action: rerun # none | rerun
    needs_target_sync:
      action: sync # none | sync
  max_attempts: 3
  attempt_window: 24h
```

| Key                                        | Content                                                                                                                                                  |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `remedies.usage_limit.action`              | `wait` resumes with the same agent after the release time has passed. `fallback` immediately runs it again with the substitute agent                     |
| `remedies.usage_limit.fallback_*_by`       | Nicknames of the substitute executor and reporter. `fallback` requires at least one of them. When written with `wait`, it switches only for a long limit |
| `remedies.usage_limit.switch_after`        | With `wait`, if the release time is later than this, cancels the claim and runs it again with the substitute agent. The default is `12h`                 |
| `remedies.usage_limit.unknown_resume_wait` | When the release time cannot be read, waits for this long from the time it stopped. The default is `1h`                                                  |
| `remedies.load_timeout.action`             | `rerun` resumes from the stage where it stopped, and runs the failed parent validation again                                                             |
| `remedies.needs_target_sync.action`        | `sync` synchronizes the worktree with the integration destination and then resumes                                                                       |
| `max_attempts`                             | The limit on the remedies applied to the same target during `attempt_window`. When it is reached, the remedies stop. The default is `3`                  |
| `attempt_window`                           | The period over which the number of times is counted. The default is `24h`                                                                               |

Write a period as `<positive integer><m|h|d>`. An invalid value is an error when `exec run` or the like reads exec-defaults.

### 5.8. Diagnosing stops that need a decision

When you specify a read-only member for diagnosis (`mode: review`) in `watch.diagnosis.by`, the watch requests a diagnosis and a proposal for the next step for `needs_decision` stops. When omitted, it is not started. The startup command is resolved from the normal registry and `command_template` and `command_params` of the provider (or `command` of the member).

```yaml
watch:
  diagnosis:
    by: watch-diagnoser
    max_per_night: 3
    timeout_seconds: 300
```

`max_per_night` is 1 to 100 (3 by default), and `timeout_seconds` is 1 to 3600 seconds (300 by default). One night is from noon to the next noon in the time zone of the dates of the register, and the count is not reset by the change of date in the middle of the night. Failures, timeouts, and interruptions also count as one. No further diagnosis is requested for the same stop key, even on the next night. Only if the first watch was interrupted may one additional diagnosis run within the limit. The repeated diagnosis also counts toward the limit of the night in which it was started. A stop whose time or state has changed is a separate case. For the behavior and records of the diagnosis, see “Proposed diagnosis of stops that need a decision” in the [[specdojo:exec-watch-guide|Execution Watch Guide]].

Before enabling it, prepare read-only permissions with the startup command of the member dedicated to diagnosis and the provider settings. `mode: review` and the prompt alone do not limit the write permissions of the OS. Do not let it inherit the write permissions of general executors and reporters, and prohibit writes and state changes by shell, editing tools, and MCP. The agent reads the playbook and the record of the stop passed on standard input, and returns a proposal to standard output. The watch writes to the morning report on its behalf, so the agent does not need permission to write files. A human checks and applies the protected settings.

## 6. Composition of the executor / reporter pipeline

A pipeline executes one task in two stages: the executor, which edits and validates deliverables, and the reporter, which composes the result from the evidence. The settings are divided among three places, the phase (`agent_pipeline.stages`), the member (`stage_role`), and the provider (`command_template`), and the responsibility of each is the same as in `Division of roles among the configuration files`.

### 6.1. Local LLM setup (same provider for executor and reporter)

This setup executes both stages with the same model (e.g. Gemma) of a local Ollama. Do not write nicknames in the phase; define only the requirements of each stage.

```yaml
phase_sets:
  first-pass:
    - id: draft
      name: Draft
      execution: agent
      task_suffix: "010"
      mode: edit
      agent_pipeline:
        stages:
          - stage_role: executor
            proficiency: normal
          - stage_role: reporter
            proficiency: normal
```

On the member side, define the agents of both stages with the same provider and `model`, and separate `stage_role` and `mode`. `model` is used for `{model}` in the `command_template` below, and `mode` is used to choose `{agent}` from `command_params.by_mode`, so the command cannot be built if they are omitted. Set `mode` of the reporter to `report`. Existing single agents without `stage_role` remain, only for the conventional flow.

```yaml
version: 1
members:
  - nickname: gemma-executor
    display_name: OpenCode Gemma Executor
    email: null
    roles: []
    type: agent
    provider: opencode
    model: ollama-local/gemma4:31b-mlx-work-64k
    mode: edit
    stage_role: executor
    capabilities: []
    proficiency: normal
    priority: 1

  - nickname: gemma-reporter
    display_name: OpenCode Gemma Reporter
    email: null
    roles: []
    type: agent
    provider: opencode
    model: ollama-local/gemma4:31b-mlx-work-64k
    mode: report
    stage_role: reporter
    capabilities: []
    proficiency: normal
    priority: 1

aliases:
  - nickname: opencode-executor
    alias_of: gemma-executor
  - nickname: opencode-reporter
    alias_of: gemma-reporter
```

Both stages share a single model on the same host, so set `max_concurrency: 1` for the provider to serialize them (see “Settings per provider”).

```yaml
providers:
  opencode:
    max_concurrency: 1
    command_template: "opencode run --agent {agent} --model {model}"
    command_params:
      by_mode:
        edit: { agent: opencode-executor }
        review: { agent: opencode-review-executor }
        report: { agent: opencode-reporter }
```

### 6.2. Mixed setup of a cloud executor and a local reporter

In a phase that needs complicated editing decisions, you can make only the executor an expert agent of a cloud provider, and keep sharing the local reporter. When assigning the usage quota of a provider per phase, fix the agents with `agent`; when any agent will do, define only the requirements of each stage.

```yaml
phase_sets:
  deep-pass:
    - id: draft
      name: Draft
      execution: agent
      task_suffix: "010"
      mode: edit
      agent:
        executor: codex-expert-executor
        reporter: opencode-reporter
      agent_pipeline:
        stages:
          - stage_role: executor
            capabilities: [web_search]
            proficiency: expert
          - stage_role: reporter
            proficiency: normal
```

The executor is chosen from candidates across providers by `capabilities` / `proficiency` / `priority`. On the cloud provider side, use the existing command template as is, and define in the member `stage_role: executor` and the `model` that goes into `{model}` of the template. `{effort}` of codex is chosen from `command_params.by_proficiency`. As in “Defining agents”, `codex-expert-executor` is an alias of the concrete member `sol-executor`.

```yaml
version: 1
members:
  - nickname: sol-executor
    display_name: Codex Sol Executor
    email: null
    roles: []
    type: agent
    provider: codex
    model: gpt-6.1-sol
    mode: edit
    stage_role: executor
    capabilities: [web_search]
    proficiency: expert
    priority: 1

aliases:
  - nickname: codex-expert-executor
    alias_of: sol-executor
```

Save the fixed agents of normal operation in `agent` of the phase. Replace them with `--executor-by` / `--reporter-by` only in an emergency. When only one is specified, the other uses the by-name specification of the phase or, if there is none, automatic selection by requirements and priority.

```sh
specdojo exec run --project <project-id> --task <task-id> \
  --executor-by codex-expert-executor \
  --reporter-by opencode-reporter
```

### 6.3. Policy for passing evidence and logs

The output of the executor is not passed to the reporter as is; it is organized into evidence per run and saved. “Executing and recovering the executor / reporter pipeline” in the [[specdojo:exec-operation-guide|exec Operation Guide]] is the authoritative source for where it is saved and the content of each file. The stdout / stderr of a failed parent validation remains in `parent-validation-attempt-<n>-<id>.log` in the same directory.

#### 6.3.1. Information passed to the reporter

- Only the plan, the content of `evidence.json`, and the output JSON Schema are passed to the reporter. The body of logs and raw diffs are not passed. The judgment of the runner is passed in `runner_context`, which is only for the reporter. `runner_managed_attempt_changes` contains the paths and states of the runner-managed records that actually changed during the attempt of the executor; the reporter does not ask for confirmation merely because the final message of the executor mentioned such a change and it is not in `changed_files`. `mechanically_not_applicable` lists the validations that the runner established as not applicable; the reporter does not ask in the handoff for the same validation to be executed.
- Logs appear only as references (path, number of bytes, and whether truncated) in `log_refs` of `evidence.json`. It is humans who read the body of logs.

#### 6.3.2. Saving logs and masking confidential values

- The stderr of the executor and reporter is left in the execution record regardless of the exit code. The stderr of the executor is saved in `executor.log` together with stdout, and the stderr of a successful reporter is saved in `reporter-attempt-<n>.stderr.log` only for attempts in which it is not empty, with the same masking and size limits as the evidence applied.
- Limits are applied before saving. `executor.log` is limited to 64KiB as a whole, and for the logs of a failed reporter, each file of stdout / stderr is limited to 64KiB. For a failed parent validation, up to 1MiB each of stdout / stderr is obtained, and both are saved in one log. For a stream that exceeds 1MiB, the beginning and end are kept and the middle is omitted. The final message and the diff summary are limited to 4,000 characters each, validation results to 50 entries, and changed files to 1,000 entries. The fact that the excess was truncated is left in `log_refs.truncated`.
- Confidential values are masked before saving. The targets are `Bearer`, keys and tokens of OpenAI, Anthropic, GitHub (including fine-grained), AWS, Google, and Slack, JWTs, whole PEM blocks of private keys, credentials in URLs, and named values such as `api_key` / `access_token` / `password` / `secret` / `token`. Prefixed names such as `DB_PASSWORD` and `client_secret` are included. The value of `token` is a target only when it has 8 or more characters, and references and placeholders such as `${NAME}` and `<value>`, as well as the lock tokens in execution records, are not targets. This applies to the evidence and the logs of the executor / reporter.
- When the reporter failed with a non-zero exit or a format error, each format attempt within the same reporter stage is saved in `reporter-attempt-<n>.stdout.log` and `reporter-attempt-<n>.stderr.log`. When the same run is resumed and fails again, these files and `log_refs` are replaced with the content of the most recent failure.
- For parent validation, the output is saved only on failure, and only a summary is recorded on success. The failure log is referred to from `log_refs` as `parent-validation-output`. In resumption of the same run and revalidation at the integration stage, the attempt number is increased and a new log is added, and the previous failure logs are not overwritten. The summary of parent validation keeps the beginning and end within 1,000 characters, so you can check from the evidence the names and number of the failed cases that appear at the end.
- The evidence directory is managed by Git. The logs of a run that succeeded and was integrated remain in the history, and in a failing worktree they are kept uncommitted. When the worktree is discarded with `--force-restart` or the like, uncommitted logs are also lost, so perform the necessary investigation first. Known patterns are masked before saving, but considering that secrets of unknown formats may remain, check the content before sharing logs externally.

#### 6.3.3. Report of the executor

- When the executor returns a structured final report, it outputs JSON (`final_message`, `validations`, and the optional `completion_status` and `handoff`) in the `<specdojo_executor_evidence>` tag on standard output. `validations[].status` is one of `passed` / `failed` / `not_run` / `not_applicable` / `requires_human`. Use `not_applicable` when the repository does not meet the conditions of application of the check, and always record the reason in `reason`. Use `requires_human` only for a check that cannot be executed from the sandbox of the agent, such as starting an actual agent CLI, an operation that consumes a usage quota or incurs charges, or an operation that needs credentials or is on the host side. Do not use it for a validation that could be executed but was omitted; record that as `not_run`. When there is no tag, the rest of standard output is treated as the final message.

#### 6.3.4. Judging validation results

The executor prompt states explicitly the IDs set for parent validation and the corresponding commands. The executor does not execute those commands or versions limited to the target in the sandbox, and may leave them out of validations. The results of parent validation are saved in the same `validations` array with `source: runner` and the `id` of the allowlist.

If even one parent validation is `failed`, the run is blocked. The validations recorded by the executor of an edit are judged with the following table, and if even one of them falls under blocked, the run is blocked.

| Record of the executor       | Condition                                                                                                     | Judgment                                                                                                                                                                                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `failed`                     | None                                                                                                          | blocked. It is not canceled out by the success of parent validation or a judgment of not applicable                                                                                                                                                       |
| `requires_human`             | None                                                                                                          | Does not block. The command and summary are appended to the handoff as “needs human confirmation”. The item proceeds to review, and is closed after a human confirms it                                                                                   |
| `not_run` / `not_applicable` | The parent validation of the same command in the same repository succeeded, or was not run because of `paths` | Satisfied. The result of parent validation is authoritative                                                                                                                                                                                               |
| `not_run` / `not_applicable` | `specdojo index build` (regardless of the form of startup)                                                    | Satisfied. The agent cannot write `.specdojo/doc-index.json`, and the runner regenerates it when preparing the worktree and before integration (if this fails, the run stops). `not_run` is appended to the handoff as “validation handled by the runner” |
| `not_run`                    | It is a composite command, and each command that composes it has passed                                       | Satisfied                                                                                                                                                                                                                                                 |
| `not_run`                    | The runner can establish that it is not applicable                                                            | Does not block. It is appended to the handoff as “validation not applicable (judged by the runner)”                                                                                                                                                       |
| `not_run`                    | None of the above applies                                                                                     | blocked                                                                                                                                                                                                                                                   |
| `not_applicable`             | There is a reason, and the runner cannot establish that it applies                                            | Does not block. The command and reason are appended to the handoff as “validation not applicable”                                                                                                                                                         |
| `not_applicable`             | There is no reason, or the runner can establish that it applies                                               | blocked as a false declaration                                                                                                                                                                                                                            |

A review judges completion with the verdict, so `not_run` and `not_applicable` of the executor are not made a reason for a block.

The conditions under which the runner establishes that a check is not applicable are as follows. A check without a condition on the kind of change, such as `typecheck`, is judged only by whether the script exists.

| Command                                                                                                           | Condition for establishing that it is not applicable                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run <name>`, `npm test`                                                                                      | There is no corresponding script. The placeholder `test` script that `npm init` creates is regarded as absent                                                                                                            |
| `npx <package>`                                                                                                   | The package is not in `dependencies` / `devDependencies`                                                                                                                                                                 |
| `npm run validate:schema:file`                                                                                    | There is no change to `*.yaml` / `*.yml`. YAML with a mark that skips the schema check is not counted                                                                                                                    |
| Prettier                                                                                                          | There is no change to `*.md` / `*.ts` / `*.js` / `*.json` / `*.yaml` / `*.yml`                                                                                                                                           |
| `npm run lint:md`, markdownlint (including `markdownlint-cli2`)                                                   | There is no change to `*.md`                                                                                                                                                                                             |
| `validate:history-links` (including `specdojo-docs-lint history-links`)                                           | There is no change to history files. The targets are tickets (`pjr-*.md` excluding `pjr-index.md`), and `plan.md` and `result.md` that the executor itself changed (including the old `exec/plans/` and `exec/results/`) |
| `specdojo catalog validate` (including `npm run validate:catalog` and `tools/catalog-validate-if-configured.mjs`) | The target project has no `catalog_path`, or the changes do not reach `docs/ja/projects/`                                                                                                                                |

The ranges used for the judgment are decided as follows.

- Range of changes: Management records that the runner generates and updates, such as those under `exec/`, are excluded. For a rename, both before and after the change are looked at. A command of a product repository is judged only by the changes in that repository.
- Target repository: A command that contains any of a `<repo>:<path>` argument, `--prefix <repo>` (the repository name or `path` in the settings), or `$SPECDOJO_REPO_<NAME>` / `${SPECDOJO_REPO_<NAME>}` is judged by `package.json` of that repository declared in `repos` of the target project.
- Target project: Decided in the order `--project <id>` of the command, the target project of the run, `current_project`.
- Subcommands of SpecDojo: `specdojo`, `npx specdojo`, and direct startup of the source or the distributed CLI are treated as the same. They are not judged by whether the package exists.
- When it cannot be established: When the settings cannot be read, the target project cannot be identified, or the subcommand has no defined conditions of application, whether it applies is not established. `not_run` is blocked, and `not_applicable` with a reason follows the declaration of the executor.

A composite command is a script that only connects npm scripts with `&&`, such as `npm run check`. It is expanded from `package.json` of the target repository, and is satisfied if each command that composes it has passed in the parent validation of the same repository or the validation of the executor itself. `npm test` is satisfied by both `npm run test:unit` and `npm run test:integration`. It is also satisfied when the executor directly executed and passed the content of the script of a command that composes it (differences in how `tsx` startup is written are normalized before comparison). A script that contains arbitrary shell is not expanded.

#### 6.3.5. Conditions for stopping as incomplete

When the executor could not finish the work of the plan, it sets the optional field `completion_status` (`complete` / `incomplete`) to `incomplete`, and writes the reason in `final_message` and the remaining work in `handoff`. An existing report without the field is treated as `complete`, and a value that does not match these two values is saved as `incomplete`, on the safe side.

Regardless of exit code 0 or the success of parent validation, the runner stops as incomplete a run that falls under any of the following.

- Declaration of incompleteness: `completion_status` is `incomplete`. `block_reason` records the gist of `final_message` with masking and the character limit applied.
- Missing items that the approach requires in the report: `condense_records`, which an edit of `condense` requires, is missing or its format is not correct. At present, this item is the only target. The reason and the operation to resume are left in `block_reason` and the result.
- An edit without product changes: Although the item targets a product repository, the worktree of that product has neither uncommitted changes nor commits on the exec branch. A product repository is regarded as a target when `<repo>:<path>` appears in `targets` of the plan or `target_path` / `targets` of the ticket, or when the body of a plan without an approach refers to `<repo>:<path>`. `block_reason` starts with `no product changes in <repo>`, and it also appears in the summary of the runner and in `warnings (no product changes):` at the end of `exec status`.
- An edit with a refusal by tool permissions: The output of the executor (excluding the inside of the report tag) contains `deny` of a permission rule of opencode, `Permission to use ... has been denied` of Claude Code, or the like. `Permission denied` of the shell is not a target.
- An edit that did nothing: No file was changed in this attempt, and `final_message` is also empty. `block_reason` starts with `executor produced no changes and no output`, and includes the line if there is a known stderr with which the provider shows that “there is no output” (such as `no output produced` of agy). When it was reported in `final_message` that no change was needed, it proceeds to the reporter.

The state of a stopped run is as follows.

- The evidence is `completion_status: incomplete`, and the executor of the pipeline is `blocked`. `stage.status` and `exit_code` of the evidence remain the actual process results.
- The item of register is set to `waiting`. In worktree execution, the changes and evidence are kept, and it is not integrated.

Resumption starts from the executor stage. The previous reason, `handoff`, and the changes made so far are handed off to the executor, and it proceeds to review and integration after completion is declared again and the necessary validations pass.

- schedule: `exec resume --task <id> --resume-from executor`
- register: `exec run --register <id> --worktree --resume --resume-from executor`
- When changing the agent, add `--executor-by`.
- A run that was recorded before the check of `condense_records` existed and stopped at the reporter stage is also returned to the executor stage by the same check at resumption.

#### 6.3.6. Handoff and creating the result

- `handoff` is an array of strings in which the executor hands off the reasons for decisions, proposed changes to protected settings, next actions, and so on. Up to the first 100 entries of up to 4,000 characters each are masked and saved in the evidence, and empty strings and elements other than strings are excluded. Existing reports and evidence that omit it are also valid. This field is also passed to the reporter, and the runner mechanically copies it to “Handoff” of the edit result together with the additions of the reporter. Identical strings are not duplicated, and the records of the executor are kept even if the reporter omits them. When the done criteria of register require a record in the result, the executor of a pipeline writes it in both the “Results” section of the ticket and `handoff` of the report. Before close, check both the “Results” section of the ticket and the result.
- The output of the reporter is strictly validated with the JSON Schema. When the format is invalid, only the reporter is re-executed at most 3 times with the same plan and evidence, and the executor is not re-executed.
- The runner keeps the frontmatter of the result as it scaffolded it, and renders the body by combining the validated text of the reporter with facts derived from the evidence. The reporter does not write files.
- The paths in `changed_files` of the result are generated mechanically by the runner from `changes` of the evidence, excluding the runner-managed records (the evidence of execution, the project register and its derived views, and the result concerned).
- The descriptions of the changes of an edit are received from the reporter paired with the paths of the list of changes after the exclusion. The runner matches them by path, so the order of the descriptions does not matter. The description of a path not in the list is discarded. For a path that lacks a description, the change metadata of Git (addition, change, deletion, or rename, and the number of lines) is recorded, and when there are many changed files (more than 50), they are aggregated per directory.
- `outcome` and `block_reason` are generated mechanically from the state of the stages, the exit codes, the reasons saved by the protection mechanisms, and the judgment of the validation results. The JSON Schema of the reporter accepts only the text fields and the paths for matching, so the text of the reporter does not change the judgment.

#### 6.3.7. Resuming the reporter and parent validation

- In resuming the reporter stage, the executor evidence is reused only when the parent validations that match the currently configured IDs are all present in the saved evidence. When `{ id, repo }` is used, the pair of ID and repository must match. At re-execution too, the worktree of each repository is used as `cwd` with the same assignment. If all the saved parent validations succeeded, they are not re-executed. If there is `failed` / `not_run`, the parent runner re-executes the parent validations of the fixed allowlist in the current worktree, replaces the results with the same ID in the evidence, and then passes it to the reporter. Past parent validation logs are not replaced, and only new failure logs are added. Validations derived from the executor are not re-executed or replaced. When the configured IDs have changed or results are missing, Schedule execution starts over as a new executor run, and register execution refuses the resumption, prompting for an explicit re-execution.

## 7. Distribution and scaffolding of provider settings

For the provider-specific settings that agents read at exec execution (agent definitions and permission settings), `templates/<provider>/` in the npm package is the distribution original, and you copy it into the project that uses it. Worktree execution creates the worktree from committed content, so always commit the copied settings.

The placement rules are determined mechanically from the provider name (under `agents/` → `.<provider>/agents/`, under `rules/` → `.<provider>/rules/`, under `skills/` → `.<provider>/skills/`, `opencode.json` → `opencode.json` directly under the repository, other files → `.specdojo/<provider>/`, and `README.md` is not copied). The exception is the definition of the orchestrator of Copilot, which is placed in `.github/agents/`, where it is searched for. The content distributed per provider is as follows.

| provider    | Distributed content                                                                                                                                                                                                                  | Destination                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| claude      | `agents/*.md` (agent definitions per role), `settings.edit.json` / `settings.orchestrator.json` / `settings.review.json` / `settings.report.json`                                                                                    | `.claude/agents/`, `.specdojo/claude/`                |
| codex       | `agents/*.toml` (definitions of the subagents that the parent Codex spawns), `rules/*.rules` (command rules), `orchestrator.md` (instructions to the orchestrator at startup)                                                        | `.codex/agents/`, `.codex/rules/`, `.specdojo/codex/` |
| opencode    | `agents/*.md` (agent definitions including permission frontmatter), `opencode.json` (Ollama connection and model settings)                                                                                                           | `.opencode/agents/`, `opencode.json`                  |
| copilot     | Reference snippets `agent-members-snippet.yaml` (agent definitions) and `exec-defaults-snippet.yaml` (command template and rate limit detection of `providers.copilot`), `specdojo-orchestrator.md` (definition of the orchestrator) | `.specdojo/copilot/`, `.github/agents/`               |
| antigravity | `settings.edit.json` / `settings.orchestrator.json` / `settings.review.json` / `settings.report.json`, `orchestrator.md`, `agent-members-snippet.yaml` and `exec-defaults-snippet.yaml`                                              | `.specdojo/antigravity/`                              |

For the five providers above, skills that the orchestrator reads according to the situation are also distributed. There are six: `specdojo-exec-in-session` (implement a register item in the conversation), `specdojo-exec-recover` (resume a stopped run), `specdojo-close-check` (check before close), `specdojo-onboarding` (arrange the settings right after introduction), `specdojo-joining` (guide a person who joins a project already in operation), and `specdojo-criteria-writing` (write done criteria). The authoritative `templates/agent-skills/<name>/SKILL.md` is placed in `.agents/skills/<name>/SKILL.md`. For providers other than Claude Code, only the authoritative version is placed. Claude Code reads only `.claude/skills`, so the wrapper `templates/claude/skills/<name>/SKILL.md`, which makes it read the authoritative version, is also placed in `.claude/skills/<name>/SKILL.md`. In both cases, existing files are not overwritten without `--force`.

See `templates/<provider>/README.md` of each provider for the introduction steps and manual settings (such as adjusting `.codex/config.toml` and the connection URL, and creating local derived tags with a Modelfile).

In `providers.claude.command_template` of `.specdojo/exec-defaults.yaml`, specify `--settings .specdojo/claude/settings.{mode}.json`. Do not use `--permission-mode bypassPermissions`. To refuse startup with this option, write `"disableBypassPermissionsMode": "disable"` under `permissions` in `.claude/settings.json` of the repository. `init` and `config scaffold` do not distribute `.claude/settings.json`, so startup is not refused unless you write it.

`mode` of a Claude member is also used to expand this `{mode}` into the permission profile name. Specify `edit` for an edit executor, `review` for a review executor, and `report` for a reporter. The eligibility of a reporter is determined not by the task mode but by `stage_role: reporter`, and `settings.report.json` denies Edit/Write and `git add` / `git commit`.

By default, `settings.edit.json` permits Edit on the whole repository so that it can also handle setups specific to the user's repository (such as deliverables directly under the root, and `app/` and `lib/`). On the other hand, it denies `.specdojo/`, agent settings, CI settings, `package.json` directly under the root, and so on, with which the permissions of agents or what the parent runner, hooks, and CI execute could be changed. For the range of deny, unit tests check it against the same protected targets as the agent-config-write check of the runner, layering the advance refusal of Claude Code and the check afterward by the runner.

`settings.orchestrator.json` is only for `orch:opus` and `orch:sonnet`, which `init` and `config scaffold` add. An interactive orchestrator also changes protected settings with the approval of the user, so it does not inherit the path deny of `settings.edit.json`. Instead, it denies `git push` and write operations of the GitHub CLI, and allows only read commands for PRs, workflow runs, releases, and so on.

### 7.1. scaffold command

This placement is automated with the `--provider <name>` option of `config scaffold`, which is in the flow of the initial setup.

```sh
specdojo config scaffold --provider claude
```

The former `specdojo exec scaffold` was discontinued in 0.19.0. When run, it writes nothing, shows the replacement `config scaffold` specification in standard error, and stops with exit code 1.

The behavior is as follows.

- `--provider <name>` of `config scaffold` is required. It copies by the placement rules above, with `templates/<name>/` in the package as the distribution original.
- The distribution original is resolved from the root of the installed package. When a provider for which `templates/<name>/` does not exist is specified, it is an error with the list of providers that can be specified.
- When a file with the same name exists at the destination, it is not overwritten, and `Skipped (already exists):` is output. It is overwritten only when `--force` is specified. `Written:` / `Skipped:` is output one line per file (matching the output format of the existing scaffold commands).
- When `--dry-run` is specified, it does not write, and displays the list of files to be copied.
- The destination is inside the repository. Generating user-level settings is not supported for any provider.
- After the copy is completed, it outputs the following three points as guidance messages: commit the placed files (a premise of worktree execution), define `command_template` of the selected provider in `.specdojo/exec-defaults.yaml`, and define members in `.specdojo/agent-members.yaml`.
- Adjusting the `Edit(...)` / `Write(...)` path patterns in `settings.*.json` is left to the user. scaffold does not rewrite them based on the path settings in `.specdojo/specdojo.config.json` (the templates are distributed on the premise of the de facto recommended layout).
- When adding a provider in the future, add `templates/<provider>/` and include it in `files` of `package.json`. For copying into the repository, the directory is resolved from the provider name.

### 7.2. Two-part structure of the agent rosters and migration

The agent member registry that `specdojo init --exec` and `config scaffold` distribute has, from 0.4.0, the two-part structure of entities and aliases shown in “Defining agents”. The conventional names are kept as aliases. The agent definitions of claude and opencode are one file per role (executor, review executor, and reporter) and have no `model`. See “Settings per provider” for how a definition is chosen and how the model is passed.

| provider    | Entities that init generates                                                                                          | Aliases (conventional names)                                                                | Where the model is written                                                                            |
| ----------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| claude      | `sonnet-executor`, `sonnet-review-executor`, `sonnet-reporter`                                                        | `claude-executor`, `claude-review-executor`, `claude-reporter`                              | `model` of the entity (`sonnet`)                                                                      |
| claude      | `opus-executor`, `opus-review-executor` (expert)                                                                      | `claude-expert-executor`, `claude-expert-review-executor`                                   | `model` of the entity (`opus`)                                                                        |
| codex       | `luna-executor`, `luna-review-executor`, `luna-reporter`                                                              | `codex-executor`, `codex-review-executor`, `codex-reporter`                                 | `model` of the entity (`gpt-6-luna`, effort is in `by_proficiency`)                                   |
| codex       | `sol-executor`, `sol-review-executor` (expert)                                                                        | `codex-expert-executor`, `codex-expert-review-executor`                                     | `model` of the entity (`gpt-6.1-sol`, effort is in `by_proficiency`)                                  |
| opencode    | `gemma-executor`, `gemma-review-executor`, `gemma-reporter`, `qwen-executor`, `qwen-review-executor`, `qwen-reporter` | `opencode-executor`, `opencode-review-executor`, `opencode-reporter`                        | `model` of the entity (including the provider name in `opencode.json`, in principle `*-mlx-work-64k`) |
| antigravity | `neon-executor`, `neon-review-executor`, `hydrogen-reporter`                                                          | `agy-executor`, `agy-review-executor`, `agy-reporter`                                       | `model` of the entity (`gemini-4-neon-medium`; the reporter is `gemini-4-hydrogen-medium`)            |
| antigravity | `carbon-executor`, `carbon-review-executor` (expert)                                                                  | `agy-expert-executor`, `agy-expert-review-executor`                                         | `model` of the entity (`gemini-4-carbon-high`; review is `gemini-4-carbon-medium`)                    |
| copilot     | `copilot-executor`, `copilot-review-executor`, `copilot-reporter`                                                     | None (not named by family, because the model is selected automatically with `--model auto`) | `--model auto` in `command_template`                                                                  |

claude, codex (from 0.4.6), and antigravity have two levels, normal and expert. Entities of expert are given `proficiency: expert`. The routing table (`routing`) that init writes sets hard to the alias of expert (`claude-expert-executor`, `codex-expert-executor`, or `agy-expert-executor`) and medium and easy to the alias of normal, and sets the reporter to the alias of normal for every difficulty. A provider without the expert level (such as opencode) uses the alias of normal for hard too. The reasoning effort of codex is `medium` for normal and `high` for expert in `by_proficiency`, and Ultra is not assigned because `gpt-6-luna` accepts only up to Max.

init writes only the entities of the selected provider in the registry, and keeps only the aliases whose target entities were selected. The guidance on the next steps (`--executor-by` / `--reporter-by`) shows aliases.

`gpt-6-astra` is not included in the defaults of the template. To use it, add an entity with `proficiency: frontier` to the registry as follows, and designate it with `--executor-by astra-executor` or `routing`. Add `providers.codex.command_params.by_proficiency.frontier: { effort: xhigh }` to the existing startup settings.

```yaml
members:
  - nickname: astra-executor
    display_name: Codex Astra Executor
    email: null
    roles: []
    type: agent
    provider: codex
    model: gpt-6-astra
    mode: edit
    stage_role: executor
    capabilities: [web_search]
    proficiency: frontier
    priority: 1
    persona: task-executor
    scheduler_strategy: critical-first
```

Neither init nor scaffold rewrites a registry created by init up to 0.4.5 (entities of `gpt-5.6-terra` such as `terra-executor`, and `orch:terra`). To align it with the new names, rename `terra-*` in `.specdojo/agent-members.yaml` to `luna-*` (`model: gpt-6-luna`), add `sol-*` or set its `model` to `gpt-6.1-sol`, and align the targets of `codex-*` in `aliases`. In `package.json`, running `config scaffold --provider codex` adds `orch:luna`. Delete `orch:terra`, which is no longer needed, by hand, and correct the existing `orch:sol` to `-m gpt-6.1-sol` by hand, because it is not overwritten.

The distributed `templates/codex/agents/*.toml` are also aligned with the same two levels of GPT-6 as the registry (`codex-executor` and `codex-review-executor` of normal are `gpt-6-luna`; `codex-expert-executor` and `codex-expert-review-executor` of expert, and `specdojo-orchestrator`, are `gpt-6.1-sol`). `.codex/agents/*.toml` of existing users are not overwritten by scaffold either, so place the distribution originals again with `specdojo config scaffold --provider codex --force`, or manually rewrite `model` in each `.codex/agents/*.toml` (`gpt-5.4-mini`, `gpt-5.5`, or `gpt-5.6-terra`) to `gpt-6-luna` / `gpt-6.1-sol`.

The one-part registry of existing users (members that have neither `aliases` nor `model`, and a `command_template` with `--agent {nickname}`) works as is without changes.

- A member without `model` is started with `model` of `command_params` (such as `by_proficiency`) as before. Only when the member has `model` does that take priority.
- init does not overwrite the existing `.specdojo/agent-members.yaml` and `.specdojo/exec-defaults.yaml`. scaffold also does not overwrite existing agent definitions unless `--force` is specified.
- Take care when you have replaced the definitions of claude / opencode with the definitions per role (which have no `model`) with `--force`. If the conventional `--agent {nickname}` remains, the model is not passed, and it starts with the default model of the provider. When replacing them, move to the two-part structure by the following steps.

The steps for moving from one part to two parts are as follows. `.specdojo/` is a protected setting that agents cannot rewrite, so a human (or an orchestrator that has obtained the approval of the user) performs them.

1. For each member, decide the name of the entity by the naming rules in “Defining agents” (if `claude-expert-executor` is opus, `opus-executor`), change `nickname` to the name of the entity, and add `model` (the ID including the version).
2. Add the conventional names to the top-level `aliases` as pairs of `nickname` and `alias_of` (the name of the entity). The names in Jobs, routines, `sch-strategy`, documents, and scripts may be left unchanged, because they are resolved as aliases.
3. Remove `model` in `command_params.by_proficiency` and so on of `.specdojo/exec-defaults.yaml`, and make `model` of the member authoritative. Keep values other than the model, such as the reasoning effort of codex.
4. For claude and opencode, install the role definitions from `templates/<provider>/agents/` with `config scaffold --provider <name> --force` (if there are definitions you have modified, after checking the diff), and revise `command_template` to the form of `--agent {agent} --model {model}` and `command_params.by_mode`. Delete the definition files duplicated per model (such as `claude-expert-review-executor.md`) once they are no longer referred to from aliases.
5. With `npx specdojo exec run --register <id> --executor-by <alias> --reporter-by <alias> --dry-run` or the like, confirm that the entity is chosen from the alias and that the value of `--model` goes into the startup command, and then commit the changes.

### 7.3. Commands permitted to the edit executor of claude

`claude -p` cannot ask for approval, so commands not in the allow of `settings.edit.json` are refused. In addition to `Edit(**)`, the distributed `settings.edit.json` permits `npm run`, `npm test`, `npx prettier`, `npx markdownlint-cli2`, `npx markdownlint`, `npx eslint`, `npx tsc`, `npx vitest`, `npx slidev`, and `specdojo`. It also permits the read commands `git status`, `git diff`, `git log`, `git show`, and `git grep`, and `git rm` and `git mv` for deletions and moves that remain in the diff. `-r`, `-f`, `--force`, and `--cached` of `git rm`, `-f` and `--force` of `git mv`, `git push`, and `gh` are refused because deny takes priority. `git reset`, `git checkout`, `git commit`, and `rm` are refused because they are not in allow.

`settings.edit.json` has `CLAUDE_BASH_MAINTAIN_PROJECT_WORKING_DIR=1` in `env`. Even when the executor runs a check with `cd <product worktree>`, the working location of Bash returns to the worktree of the project at the next call. Without this, rules with relative paths, such as `Edit(**)` and `Edit(.specdojo/**)` of deny, are matched from the location after `cd`, and Edit on a ticket in the worktree of the project is refused.

Write validation commands that differ per repository in `providers.claude.allow_commands` of `.specdojo/exec-defaults.yaml`, in the form `Bash(<command> *)`. They are added to the startup command of edit mode as `--allowedTools`, so they remain even when `settings.edit.json` is applied again with `config scaffold --force`. They are not added to review and report modes.

```yaml
providers:
  claude:
    allow_commands:
      - "Bash(npx playwright test *)"
      - "Bash(make lint)"
```

Quotation marks, backslashes, and line breaks cannot be used in the rules.

### 7.4. Commands permitted to the edit executor of opencode

The executor of opencode refuses commands not in `permission.bash` of `templates/opencode/agents/opencode-executor.md`. The distributed definition permits the read commands of git, `npm run`, `npm test`, `npx prettier`, `npx markdownlint`, `npx markdownlint-cli2`, `npx eslint`, `npx tsc`, `npx vitest`, `npx ajv`, `npx specdojo`, and `specdojo`, and also `git rm` limited to under `docs/`, `src/`, and `tests/`. It does not permit `git rm -r`, `-f`, or `--force`, `git push`, `rm -rf`, or `gh`.

Write validation commands that differ per repository in `providers.opencode.allow_commands`, in the same form `Bash(<command> *)` as for claude. They are added before the startup command of edit mode as the environment variable `OPENCODE_CONFIG_CONTENT`, which contains allow rules for `permission.bash` of the agent to be started, so they remain even when `.opencode/agents/` is applied again. The rules are lined up after `"*": deny` of the definition, and only the added commands pass. The global `OPENCODE_PERMISSION` is not used, because it is lined up before `"*": deny` of the definition and has no effect. They are combined into one value with the permission of additional directories (`OPENCODE_CONFIG_CONTENT`), and both are kept. They are not added to review and report modes.

```yaml
providers:
  opencode:
    allow_commands:
      - "Bash(npx playwright test *)"
```

## 8. Agent permissions and measures against prompt injection

The plan of exec is generated from `done_criteria` and the body of deliverables, and agents run unattended. Permissions are designed on the premise of the risk that instructions embedded in deliverables or documents under review (prompt injection) cause an agent to rewrite files outside the task or take information out.

### 8.1. Common structural measures

Regardless of the provider, the execution structure of exec itself provides the following boundaries.

| Measure                                | Content                                                                                                                                                                                                    |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Worktree isolation                     | The agent works in a worktree dedicated to the task, and does not write directly to the working tree of the root                                                                                           |
| Separation of git operations           | The specdojo CLI performs `git add` / `commit` / `merge` in the parent process, and agents are not given git permissions                                                                                   |
| Guard of the Git environment and state | Removes the repository-specific environment, detects changes to HEAD, the local config, branches, tags, the stash, hooks, and the global config before and after the agent, and blocks                     |
| Making promotion to ready human-only   | Detects at commit the promotion of `status` to `ready` in deliverables and kata under `docs/`, and blocks it in agent execution. Fixtures such as those in `tests/` are out of scope                       |
| Exclusion from what is committed       | Does not commit the plan, execution records other than the target run, and so on. “commit” in the [[specdojo:exec-worktree-guide\|exec worktree Operation Guide]] is the authoritative source for the list |
| Overlap guard of merge                 | Does not merge when uncommitted changes on the root side overlap the paths to be merged                                                                                                                    |

### 8.2. Permission settings per provider

**claude** is limited per path with `--settings` per role of the pipeline. The executor, review executor, and reporter deny `git push` and all of `gh`. For the settings only for the interactive orchestrator and the handling of `bypassPermissions`, see “Distribution and scaffolding of provider settings”.

**codex** has no mechanism of permissions per path, and is controlled at the level of the sandbox (`read-only` / `workspace-write` / `danger-full-access`). In a review in the single-agent flow, the agent fills in the result, so `read-only` is not used, and `workspace-write` is used for both edit and review. The review executor and reporter of a pipeline do not write the result. An example of `command_template` is in “Settings per provider”, and the meanings of the specifications related to permissions are as follows.

- `--sandbox workspace-write`: Limits writes to the worktree (under the cwd) and temporary directories. Do not use `danger-full-access`, because it is equivalent to bypassPermissions of claude.
- `-c sandbox_workspace_write.network_access=false`: Blocks direct network access from inside the sandbox. It is disabled by default too, but it is fixed in the command so that a settings change does not open it unintentionally. `web_search` works outside the sandbox as a tool on the model side, so it is not affected by this setting.
- `--ephemeral`: Does not persist the session, and prevents context from being carried over between executions.
- `.codex/config.toml` is the default for interactive sessions (such as `approval_policy = "on-request"`), and the `-c` overrides in the command template are authoritative for the permissions of unattended execution. This corresponds to the division between `settings.local.json` (for interactive use) and `--settings` (for unattended execution) of claude.
- scaffold also places `.codex/rules/specdojo.rules`, and sets `git push` and all of `gh` to `forbidden`. In unattended execution this is layered with disabling the network, and in interactive sessions too it forms a boundary that keeps agents from using shared GitHub credentials. A project-local rule is loaded in a trusted project.

For **opencode**, `permission` in the frontmatter of the agent definitions (`.opencode/agents/*.md`) is authoritative. It has a level of detail equal to or finer than the settings of claude (`edit` per path, `bash` per command pattern), so both agents are defined with the allowlist method.

| agent                    | `edit`                                                        | `bash`                                                                                          |
| ------------------------ | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| opencode-executor        | Permits `docs/**`, `src/**`, and `tests/**`                   | Allowlist of read commands of git, `npm run` commands, `specdojo`, and so on. Others are denied |
| opencode-review-executor | Denied entirely (changes neither deliverables nor the result) | Allowlist of read and validation commands. Others are denied                                    |
| opencode-reporter        | Denied entirely (the runner reflects content in the result)   | Denied entirely                                                                                 |

`bash` is made an allowlist based on deny in order to block arbitrary commands including `git add` / `git commit`, for which a denylist (listing `git push` and so on) is not sufficient. The executor and review executor explicitly deny `git push` and all of `gh` at the end too, so that future additions to the allowlist do not open them unintentionally. For the interactive orchestrator, permissions can be separated per agent definition, so it allows `edit` on the whole repository, and allows only reading of PRs, workflow runs, releases, and so on. `gh api` and write subcommands are explicitly denied, and everything else is refused by the deny at the beginning.

Codex project-local rules apply to all roles, so the orchestrator in the same repository cannot be exempted on its own. Codex keeps the complete refusal of `gh` for all agents. Claude and OpenCode can have settings only for the orchestrator, so they permit only read operations for that role, and pipeline executors and reporters refuse all of `gh`.

**copilot** (GitHub Copilot CLI) controls permissions with flags of the command. deny always takes priority over allow, and can override even `--allow-all-tools`. Define the startup command in `providers.copilot.command_template`. When you create the copilot members with `init --exec --provider copilot`, they are written to `.specdojo/agent-members.yaml` enabled. The members in the snippet that `config scaffold --provider copilot` places (`.specdojo/copilot/agent-members-snippet.yaml`) have `disabled: true`; change it to `disabled: false` when you copy them into the registry to use them. To keep them from being started until you have finished checking them, write `disabled: true` in the members of the registry, whichever way you created them. Keep the following setup for enabled members.

```yaml
providers:
  copilot:
    command_template: >-
      copilot -p "$(cat)" --no-color --no-ask-user --model auto
      --sync-session=off --disable-builtin-mcps
      --allow-tool write
      --allow-tool 'shell(git status)' --allow-tool 'shell(git status:*)'
      --allow-tool 'shell(git diff)' --allow-tool 'shell(git diff:*)'
      --allow-tool 'shell(git log)' --allow-tool 'shell(git log:*)'
      --allow-tool 'shell(git show)' --allow-tool 'shell(git show:*)'
      --allow-tool 'shell(npm run)' --allow-tool 'shell(npm run:*)'
      --allow-tool 'shell(npm test)' --allow-tool 'shell(npm test:*)'
      --allow-tool 'shell(specdojo:*)'
      --deny-tool 'shell(git add)' --deny-tool 'shell(git add:*)'
      --deny-tool 'shell(git commit)' --deny-tool 'shell(git commit:*)'
      --deny-tool 'shell(git push)' --deny-tool 'shell(git push:*)'
      --deny-tool 'shell(git reset)' --deny-tool 'shell(git reset:*)'
      --deny-tool 'shell(specdojo guarded-push)' --deny-tool 'shell(specdojo guarded-push:*)'
      --deny-tool 'shell(npx specdojo guarded-push)' --deny-tool 'shell(npx specdojo guarded-push:*)'
```

- Do not use `--allow-all` / `--yolo` / `--allow-all-tools` / `--allow-all-paths` / the environment variable `COPILOT_ALLOW_ALL` (equivalent to bypassPermissions of claude).
- File access is limited by default to under the cwd (= the worktree) and temporary directories. Not using `--allow-all-paths` makes a boundary equivalent to `workspace-write` of codex.
- `write` cannot be narrowed per path (it can write anywhere in the worktree), so `write` is permitted in review too (the review agent of the single-agent flow fills in the result), and the boundary of changes is made with the commit allowlist.
- shell is an allowlist of `--allow-tool 'shell(...)'`. List only read and validation commands, and explicitly deny `git add` / `git commit` / `git push` / `git reset` and the entry points of `guarded-push` with `--deny-tool` (insurance that uses the priority of deny; it prevents opening them by mistake with an addition to the allowlist). `shell(<command>)` without `:*` at the end may not match a command with arguments, so line up both the plain form and the form with `:*` for allow and deny alike. This is because `:*` matches the form in which a space follows the beginning of the command, and the official description does not say whether it matches the plain command without arguments.
- Close the paths for sending data externally: The built-in GitHub MCP server has external actions such as creating issues / PRs, so disable it with `--disable-builtin-mcps`. Stop the synchronization of the session history with `--sync-session=off`. Remote operation cannot be enabled in a startup with `-p`, so no startup argument is placed for it (`--no-remote` was discontinued, and `--no-remote-export` was renamed to `--sync-session=off`). URL access requires confirmation by default, so do not add `--allow-url` (only when giving the `web_search` capability, allow the necessary domains individually).
- `-p` requires an argument, so receive the plan passed on stdin with `-p "$(cat)"`. Disable the question tool with `--no-ask-user`, so that unattended execution does not stop.
- Adjust the level of detail of matching of shell patterns (such as whether `shell(npm run)` permits all of `npm run <script>`) by checking the permission log in the first task when adding a member.

### 8.3. Allowlist of what is committed

`workspace-write` can write anywhere in the worktree, so with codex the provider side cannot prevent “a review agent rewriting deliverables” or “an edit agent rewriting files outside the task, such as `.github/`”. The specdojo CLI side closes this path. For what is committed, an edit derived from schedule and all reviews use the method of an allowlist per mode. An edit derived from the register (`origin: register`) does not use the allowlist, and commits with the exclusion list method even when it declares `targets`. It does not stop merely because of a change outside `targets`, so confirm the range by checking the ticket and in review.

| Origin, execution / mode                              | Paths permitted to be committed                                                                                                                                                                            |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| agent / review (schedule and register)                | The result of the target task, and the records of that run                                                                                                                                                 |
| agent / edit of schedule                              | The result of the target task, and the deliverable paths resolved from `targets` in the plan frontmatter                                                                                                   |
| human / edit of schedule                              | The result of the target task, and the deliverable paths resolved from `targets` in the result frontmatter                                                                                                 |
| edit of schedule (maintenance / bootstrap approaches) | In addition to the above, the kata directories (rulebooks / recipes / samples / templates)                                                                                                                 |
| edit of register                                      | Changes that do not match the exclusion list. For the list of exclusions and the conditions for stopping on new files, see “commit” in the [[specdojo:exec-worktree-guide\|exec worktree Operation Guide]] |

- If changes outside the allowlist of the agent remain, it outputs `commit-scope: integration blocked` and the paths concerned, and stops the commit, the integration, and the normal removal of the worktree. It leaves the paths concerned and the next action in the handoff of the result and `integrate.log`, and keeps the worktree. The same check is applied at resumption. A schedule task of a human keeps the selection by the result.
- Even with `bootstrap` and `*-maintenance`, the deliverable catalog, schemas, and the kata menu of the documentation site are not permitted all at once. These affect other deliverables and the behavior of the parent runner, so only files that can be resolved with explicitly specified `targets` are committed. If a file is not a target, do not change it; write the reason for the change, the path concerned, the proposed diff, and the necessary validation in the “Results” section of the ticket (for a register task) and `handoff` of the executor report, and reflect it by revisiting the targets or in a separate task.
- The existing exclusion list (such as `plan.md` and execution records other than the target run) continues to apply inside the allowlist too.
- The mode / approach / `targets` of an agent are read from the plan on the **HEAD side before the agent starts** in the worktree (the version that the CLI made a checkpoint commit of). The runner compares HEAD before and after the agent, and blocks before integration when it detects a commit or checkout by the agent itself, so the derivation of the allowlist is resistant to tampering.
- A human has no plan, so the allowlist is derived from `execution: human`, the mode, the approach, and `targets` of the result on the HEAD side. No hostile agent exists for a human, so the requirement of making the plan an independent tamper-resistant boundary does not apply.
- The doc id in `targets` is resolved to a path with the doc-index on the HEAD side, and when it is not registered (a new deliverable not yet created), it falls back to the path that the catalog (`dct-*.yaml`) declares. For an id that cannot be resolved with either, it outputs `unresolved target doc id (no individual path; approach directory permissions still apply)`, and does not add permission for the individual path of that id. Files in the kata directories that the approach permits are committed independently of the resolution of the id. A change to a file that has no directory permission either is subject to the stop guard above.
- `evidence_refs` of `retrofit` are expanded in the body of the plan as read-only input for investigation, but are not converted into `targets` or permission of the kata directories. Changes to implementation evidence are not committed.
- When the task identification cannot be restored from the frontmatter, such as when an agent has no plan in HEAD or a human has no result in HEAD, it also falls back to the exclusion list method. Via the CLI, the authoritative plan / result is checkpointed, so this branch cannot be induced from the agent side.
- This allowlist takes effect only on commits made by the specdojo CLI, so **not permitting `git commit` to the agent itself** is a premise common to all providers. If an agent commits directly on the exec branch, the commit reaches the merge without going through the allowlist. claude does not include `git add` / `git commit` in the allow of its settings (in `-p` execution, unpermitted tools are refused automatically); for codex, the sandbox blocks the write because the shared `.git` is outside the worktree; opencode blocks it with the allowlist of `bash`.
- It is the main measure for providers that do not constrain the inside of the worktree per path (codex / copilot), and at the same time functions for claude / opencode as defense in depth independent of the provider settings. It is an implementation on the specdojo CLI side that does not depend on the provider.

### 8.4. Guard against changes to settings used by the parent runner and to the Git state

The commit allowlist alone cannot protect the exclusion list method derived from register, or the path by which the parent runner starts validation before the commit. Therefore, with the fixed definitions in `src/exec/agent-protected-config.ts` (`PROTECTED_DIRECTORY_PREFIXES` and so on are the authoritative source), the following paths are prohibited from being written, in common for all providers.

- `package.json`, `lefthook.yml` / `.lefthook.yml`
- `tools/specdojo-*.mjs`, `tools/install-lefthook.mjs` (the scripts that the distributed `lefthook.yml` calls, and the hook installer. Other files in `tools/` are out of scope)
- `node_modules/**`. What is compared before and after the start is `node_modules/specdojo`, `node_modules/@specdojo`, and `node_modules/.bin`, which parent validation and hooks start
- `.specdojo/**`. `agent-members.yaml` in it includes the identity, startup overrides, and selection attributes of agents, so this keeps an agent from rewriting the definition of itself or other agents
- `.agents/rules/**`, `.agents/skills/**`
- `.claude/**`, `.codex/**`, `.opencode/**`, `.github/agents/**`
- `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`
- `.github/instructions/**`, `.github/copilot-instructions.md` (the authoritative source of the rules for agents)
- `opencode.json`, `.npmrc`, `.remarkrc.yaml`, `.gitattributes` (settings read by the provider, npm, the checks, and Git)
- `.devcontainer/**`
- `commitlint.config.*`, `.commitlintrc*`
- `.github/workflows/**`, `.gitlab-ci.*`, `.gitlab/ci/**`, `.circleci/**`, and the settings of Azure Pipelines / Jenkins

The runner compares file contents before and after each attempt of an agent, and if there is a diff, blocks without starting parent validation and the reporter. Before the commit of the worktree, it checks the Git status and the committed diff of the exec branch again, so it is not merged even with the exclusion list method of register or a commit by the agent itself. On a violation, it outputs `agent-config-write:` and the paths concerned to standard error. This definition cannot be lifted or extended from `exec-defaults.yaml` or the member settings.

Among the prohibited targets above, the following known generated files are excluded only when they also match the ignore rules of the repository. `GENERATED_PATHS` and `GENERATED_DIRECTORY_PREFIXES` in `src/exec/agent-protected-config.ts` are the authoritative source for the list.

- `.specdojo/doc-index.json` (regenerated by `index build`)
- `.claude/settings.local.json`, `.claude/worktrees/**`
- `.gitignore`, `package.json`, `package-lock.json`, `bun.lock`, and `node_modules/**` in `.opencode/` (created by opencode at startup)

If any ignored target were excluded, an agent could evade the guard by creating `.gitignore` and a new setting at the same time, so the exclusion is limited to the fixed list. `.specdojo/specdojo.local.config.json` is a setting even though it is ignored, so it is protected. The judgment uses `git check-ignore --no-index`, and treats the files as generated even in a worktree where they were tracked in the past. When the judgment by Git fails, only `.specdojo/doc-index.json`, which does not work as a setting, is excluded, and the rest are treated as protected. The targets actually blocked are determined with `agentProtectedConfigPaths()`, and the snapshots before and after the agent and the recheck before the commit share this judgment. `pm-members.yaml` is a normal deliverable that accepts only humans by its schema, so it is not included in these protected targets.

When starting the child processes of agents and parent validation, `gitEnvironment()` removes `GIT_DIR`, `GIT_WORK_TREE`, `GIT_COMMON_DIR`, and the repository-specific environment variables related to index, object, and replace. `GIT_LOCAL_ENV_VARS` in `src/shared/git-environment.ts` is the authoritative source for what is removed. All three Vitest configurations also use a common setup to remove the same variables from the workers before the test modules are loaded, so even when `npm test` is started via a Git hook, test fixtures refer to the temporary repository of the cwd, and do not refer to the gitdir of a linked worktree or the shared config.

The common setup of Vitest also removes `SPECDOJO_PROJECT` inherited from the shell. This lets the unit and integration workers and their child processes resolve the project from the settings on the fixture side, even when the target project of the orchestrator does not exist in the settings of the test fixture. `SPECDOJO_PROJECT` that a test that verifies project selection sets itself after the setup is effective.

In places where TypeScript tests, tools, and product code start Git directly with `spawnSync`, `spawn`, `execFileSync`, or `execFile`, an AST check permits only `env` created from `gitEnvironment()`. `env: process.env` or a mere `env` property is not treated as isolated. Git startup in shell scripts and npm scripts is out of scope of this AST check, but the current hook path always goes through the Vitest setup, and there is no test script that starts Git directly from a hook. When adding such a path in the future, add a dedicated check that removes the equivalent of `GIT_LOCAL_ENV_VARS` at the entry point.

The executor prompt of the executor / reporter pipeline states explicitly that the parent runner owns the commit and the repository settings, and prohibits `git commit` and changes to the local / global / system config (including `user.name` / `user.email`). The test identity used for fixture commits is injected only into the environment variables of the Vitest workers and child processes, and is not written to the local config of any repository, including fixtures.

In addition, `src/exec/agent-git-state.ts` records the Git state resolved from the cwd of the agent immediately before each agent attempt, and compares it immediately after the end. All worktrees share the branches, tags, stash, hooks, and local config, and there is one global config per user, so what parallel work (other runs, the runner, the synchronization of the register, and operations by people) ordinarily changes does not stop the run.

| Field           | Changes that stop the run                                                                                                                                                                                                                   | Changes that do not stop the run                                                                                                                                                                                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HEAD`          | A change to the commit or the symbolic ref of the agent worktree                                                                                                                                                                            | Commits in another worktree                                                                                                                                                                                                                                                           |
| `local-config`  | A diff compared keeping the order and duplicates (changes related to the behavior of the repository, such as `core.bare`)                                                                                                                   | `branch.*.vscode-merge-base`, which VS Code adds for display; the creation and deletion of tracking branches; the addition of a remote                                                                                                                                                |
| `branches`      | A move of a branch that existed before the start whose reflog record is not in one of the forms on the right (`git branch -f`, a push to the local repository, `git fetch <src>:<branch>`, a `git update-ref` without a message, and so on) | The creation and deletion of branches. A move by a Git command in the worktree where the branch is checked out (commit, merge, pull, rebase, cherry-pick, revert, am, reset). The integration and folding that the runner performs with a reflog starting with `exec:` or `specdojo:` |
| `tags`          | A move or deletion of a tag that existed before the start                                                                                                                                                                                   | The creation of a tag (a release or a fetch)                                                                                                                                                                                                                                          |
| `stash`         | A stash pushed from the branch of the agent worktree (its reflog starts with `WIP on <branch>:` or `On <branch>:`)                                                                                                                          | A stash pushed from another branch; popping and dropping a stash                                                                                                                                                                                                                      |
| `hooks`         | The addition or removal of a file directly under the hooks directory (the shared `.git/hooks` or `core.hooksPath`, resolved with `git rev-parse --git-path hooks`), and a change to its content or executable bit                           | A change to `*.sample`; installing the same content again (`lefthook install` and so on)                                                                                                                                                                                              |
| `global-config` | A change in the output of `git config --global --includes --list`                                                                                                                                                                           | None                                                                                                                                                                                                                                                                                  |

For the global config, only a hash of the output is kept, and neither keys nor values are recorded or displayed. If there is a diff, it outputs `agent-git-state-write:` and the changed fields to standard error, and blocks without proceeding to parent validation, the reporter, the commit, or the merge. The same boundary applies not only to normal worktree execution but also to in-place, `exec trial`, and `exec worktree agent`.

This comparison tells changes apart by the state before and after and by the reflog records, so the following range remains.

- Changes that are not detected: a commit or reset that the agent performed inside another worktree; a move whose reflog message imitates the forms in the right column; the creation of a branch or tag; the deletion of a branch; popping or dropping a stash pushed from another branch; a move of a branch in a repository that keeps no reflog (such as a bare repository); a stash pushed from an agent worktree with a detached HEAD. Remote-tracking refs, `refs/replace`, notes, the system config, and per-worktree settings are not compared.
- Operations that stop the run even though the agent did not make them: a move of a branch by a person during the run with `git branch -f` or `git fetch origin <branch>:<branch>`; moving or deleting an existing tag; installing hooks with different content (for example, when a dependency update changes the version of the hook manager); a change to the global config. In in-place execution, a stash that a person pushed in the same working tree also stops the run. Check the cause, and then resume with `--resume`.

In a task that needs a settings change, the agent writes the path concerned, the reason for the change, the proposed diff, and the validation needed after the change in the handoff of the result, and blocks. Outside agent execution, a human or an interactive orchestrator runs `specdojo exec handoff apply --project <project-id> --register <PJR-ID>`, checks the displayed proposed diff, and applies and commits it to the integration destination. Interactive input requires `y` / `yes`, and non-interactive execution requires `--yes`; without the confirmation, nothing is changed. When the dependency definitions in `package.json` were changed, follow the guidance of the command to regenerate and commit the corresponding lock file, and then resume with `exec run --register ... --worktree --resume`. When there is no proposed diff, it is truncated, it does not match the path concerned, or it cannot be applied safely to the integration destination, it is not applied automatically and is an error. There is no lifting flag for agents.

However, a block is established without waiting for the agent to write, so if the writing were left only to the compliance of the agent, the handoff would remain `_TODO_`. Therefore, at the time of the block, `src/exec/protection-handoff.ts` automatically records the following in the handoff section of the result from the mechanism side (for both `agent-config-write` and `agent-git-state-write`).

- The name of the protection mechanism, and the same block message as the one output to standard error.
- The paths concerned (`agent-config-write`) or the fields concerned (`agent-git-state-write`).
- The proposed diff. `agent-config-write` records the `git diff` of the paths concerned and, for new files confirmed to be untracked, the current content as added lines. When obtaining the Git status or diff fails, it does not fall back to the full text of the file, and records only the fact that it could not be obtained and the reason for the Git failure. `agent-git-state-write` records before / after of HEAD and the added and removed keys of the local config. For the local config, only key names are output, because the values may contain credentials. For branches and tags it records the ref name and the commits before and after (for a branch, also the reflog messages used for the judgment); for the stash, the entries pushed; for hooks, only file names; and for the global config, only the fact that it changed.
- The reason for the change and the validation needed after the change. The mechanism cannot restore these, so if the agent wrote the handoff, it shows “see what the agent wrote”, and if not, it states explicitly “nothing written by the agent”.

The automatic record is written to the handoff section of the edit result (a dedicated section at the end if there is none), and is added after the handoff that the agent wrote, which is kept. When the same result is blocked again, the previous automatic record is replaced. The frontmatter and other sections (including the placeholders of `Work performed` / `Changed files`) are not changed, so the judgment that treats an unfilled result as a block and the contract of the exit code remain as they are. In a run that has no result to record in, the automatic record is not made, and that is output to the execution log. `exec trial` has no exec result, so a violation remains only in the evidence of the trial and standard error.

### 8.5. Validating values in agent-members.yaml (measure against nickname injection)

`nickname` is expanded without escaping into `{nickname}` of `providers.<provider>.command_template`, and the expanded command is executed in a shell (`bash.exe` of Git for Windows on Windows). The following three layers prevent abuse of this.

- Write boundary: The agent definitions are placed in the protected `.specdojo/agent-members.yaml`.
- Input validation: `loadMemberRoster` validates against `agent-members.schema.yaml` at execution, and refuses a `nickname` that does not match `^[a-z0-9][a-z0-9_-]{0,62}$`.
- Defense in depth at execution: `resolveMemberCommand`, which composes the startup command, validates it again with the same pattern immediately before expanding `{nickname}`.

Keep the pattern of the revalidation identical to `nickname` in `agent-members.schema.yaml` (`pm-members.schema.yaml` uses the same pattern; when you change one, align the others).

## 9. Steps for making changes

When adding a new work requirement, first add `capabilities` / `proficiency` to the phase in `sch-strategy-<track>.yaml`. A human or an orchestrator authorized to change protected settings adds an agent only if `.specdojo/agent-members.yaml` has no agent with the necessary capabilities.

Define differences in how to proceed, such as `approach: rulebook-maintenance`, directly in the phase too. Do not implicitly mix kata maintenance into normal deliverable work; state it explicitly as a necessary phase.

After making changes, check them in the following order, and then commit. Worktree execution reads committed content, so if you commit before checking, a run starts with wrong settings.

1. When you changed `.specdojo/agent-members.yaml` or `.specdojo/exec-defaults.yaml`, check it with the schema (`@specdojo/docs-lint` must be installed). It passes if `valid` is displayed and it ends with exit code 0.

   ```sh
   npx specdojo-docs-lint yaml-schema --data .specdojo/agent-members.yaml \
     --schema docs/specdojo/schemas/v1/agent-members.schema.yaml
   npx specdojo-docs-lint yaml-schema --data .specdojo/exec-defaults.yaml \
     --schema docs/specdojo/schemas/v1/exec-defaults.schema.yaml
   ```

2. When you changed a phase, rebuild the track and validate it. It passes if both end with exit code 0.

   ```sh
   specdojo build --only schedule --project <project-id> --track <track> --force
   specdojo exec validate --project <project-id>
   ```

3. For any change, resolve an affected task with `--dry-run`. For a register item, specify `--register <PJR-ID>` instead of `--task`. The agent is not started. It passes if the displayed executor and reporter are the intended entities, and the model, effort, and permission specifications in the startup command are as intended. For a task of the schedule, do not add `--worktree` or `--auto`. If you add them, only the command of the executor is displayed, and you cannot check the reporter.

   ```sh
   specdojo exec run --project <project-id> --task <task-id> --dry-run
   ```

If it does not pass, do not commit; fix it according to the following table, and start over from step 1.

| Output                                         | What to fix                                                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Error of the schema check                      | The name, type, or value of the item shown                                                                          |
| `was not found uniquely in agent-members.yaml` | The nickname in `agent` of the phase, or the member or `aliases` in the registry                                    |
| `must have stage_role: ...`                    | Designate a member with the `stage_role` that matches the stage                                                     |
| `No agent found` / `Agent command not found`   | Whether there is an enabled member that meets the requirements of the phase, and `command_template` of its provider |
| `Cannot resolve {...}`                         | The attribute of the member that corresponds to the variable in the template, or `command_params`                   |

## 10. Antigravity (agy) provider

`config scaffold --provider antigravity` places the settings per role and the snippets in the repository. `init --provider antigravity --exec` also prepares the registry and the following startup settings. `--global` is not supported.

```yaml
providers:
  antigravity:
    command_template: 'specdojo agent launch --provider antigravity --role {mode} -- --sandbox --model {model} -p "$(cat)"'
    rate_limit_detection:
      stderr_patterns: [rate limit, "429", quota, RESOURCE_EXHAUSTED]
```

`agent launch` adds the permissions of the declared worktrees to the edit / review / report profile, and starts the official `agy` with a single `--settings` JSON. When started as an evaluator of `grade run`, it passes the repositories declared in `repos` as read-only (`--reference-dir`). They are not passed to a custom startup command that calls `agy` directly, so use the form above when evaluating documents of the declared repositories. review / report refuse commands, MCP, and writes, so validation is delegated to the parent runner. The relative reset time of `rate limit` is also converted to a resume time by the common limit processing.

In an environment where `--sandbox` of agy does not work, such as a Dev Container (paths under `/proc` are masked, or user namespaces cannot be used), `agent launch` determines this before startup and starts it without `--sandbox`. The fact that it was removed and the reason appear in standard error, and remain in the log of the executor. The permission rules remain in effect as they are. To stop instead of removing it, set the environment variable `SPECDOJO_AGY_SANDBOX_FALLBACK=fail`.

See the [[specdojo:orchestrator-operation-guide|Orchestrator Operation Guide]] for the conditions of use and migration, and `node_modules/specdojo/templates/antigravity/README.md` for the constraints on permissions and the steps when user-level settings are needed.

How the arrays in `--settings` are merged with existing global and project settings has not been verified on an actual machine, so do not treat it as confirmed isolation equivalent to Claude. Check what each role is permitted and refused, in an environment without confidential information and with harmless files, before applying it to operation.
