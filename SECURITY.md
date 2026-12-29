# Security Policy

## 1. Supported Versions

Security fixes are made on the latest minor release line of the `specdojo` npm package. Please update to the latest version before reporting.

| Version              | Supported |
| -------------------- | --------- |
| Latest minor release | Yes       |
| Older releases       | No        |

## 2. Scope of Reports

SpecDojo protects the integrity of the development process. Report problems in these four categories:

| Category                          | In scope                                                                                                                                                   |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A: SpecDojo's own execution paths | A SpecDojo command or the runner executes or loads agent-written input with broader privileges, including through Git, hooks, or startup command expansion |
| B: Agent permissions              | An agent changes its own or a subsequent agent's permissions, rules, or startup settings                                                                   |
| C: Integration contents           | Unchecked changes reach an integration branch or privileged configuration such as CI, or changes are hidden from the runner's checks                       |
| D: Records                        | An agent falsifies state, approval or promotion, results, or validation records, or the runner exposes credential values in its records                    |

SpecDojo does not confine agent processes. The following are outside its protection scope and belong to the execution environment and its operator:

- Reading credentials, writing outside the worktree, or communicating over the network with the permissions already granted to the agent or its code.
- Bypassing command allowlists by running code through permitted test or script commands.
- Bypassing before/after comparisons when an agent can execute arbitrary code with the runner's privileges, or irreversible actions taken before comparison.

Parent validations can execute agent-written code outside the agent sandbox before review. This is a known, unresolved exception, not a guarantee of isolation; a mechanical test-code scan does not resolve it. Operators must isolate parent validations or exclude code-executing checks. Distributed permission settings reduce mistakes and shortcuts; they are not an OS security boundary. See the scope of responsibilities and environment choices in [[specdojo:exec-config-guide|exec Configuration Guide]].

If you are unsure whether a problem is in scope, report it privately. How maintainers choose a fix, documentation, or no change is described in [CONTRIBUTING.md](CONTRIBUTING.md#15-新しい抜け道への対応の基準).

## 3. Reporting a Vulnerability

Please do not report security vulnerabilities through public issues, discussions, or pull requests.

Report them privately through GitHub's private vulnerability reporting: open the [Security tab](https://github.com/specdojo/specdojo-cli/security) of this repository and choose "Report a vulnerability".

Include as much of the following as you can:

- The affected version and environment (OS, Node.js version, editor version where relevant)
- Steps to reproduce, or a proof of concept
- The impact you expect (for example, what an attacker could read, write, or run)

We aim to acknowledge a report within 7 days and to share a plan for a fix after we confirm it. Please keep the report confidential until a fix is released.

日本語での報告も受け付けます。
