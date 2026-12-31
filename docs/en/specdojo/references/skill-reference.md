---
specdojo:
  id: specdojo:skill-reference
  type: reference
  status: draft
  translated_from:
    locale: ja
    source_hash: 82a02feafa211cb480751183799532354997bcceed421dd0cceb6f9fa6d71658
    date: "2026-12-31"
---

# Orchestrator Skill Reference

**Scope**

- The distributed skills that the orchestrator invokes

**What you can look up here**

- The invocation conditions, scope, location, and distribution destinations of each skill
- How skills are invoked, and how to handle them when you change them

**Where to find details**

- See the [[specdojo:orchestrator-operation-guide|Orchestrator Operation Guide]] for how to operate the orchestrator.

## 1. Distributed skills

This section lists the skills that the instruction body of the orchestrator invokes. `<name>` in a location is the name in the table. The authoritative source is `.agents/skills/<name>/SKILL.md`, and the distributed originals are `templates/agent-skills/<name>/SKILL.md` and the Claude Code wrapper `templates/claude/skills/<name>/SKILL.md`. In the adopting repository, `.agents/skills/<name>/SKILL.md` is placed for all providers, and `.claude/skills/<name>/SKILL.md` is also placed for Claude Code. The providers that the skills are distributed to are Claude Code, Codex, Copilot, OpenCode, and Antigravity.

| Name                        | When it is invoked                                                                                              | Scope                                                                                                                                                            | Location        | Distributed to |
| --------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | -------------- |
| `specdojo-onboarding`       | In stages 0 to 2 at the start, or when missing settings are found during operation                              | Asking whether to use a coordinator, creating the project, the integration branch, preparing the remote and `sync`, the first filing, and the necessary settings | As stated above | The 5 above    |
| `specdojo-joining`          | In stage 3, when the nickname is not set, for a person not in the roster, or for a person who asks for guidance | An overview for the participant, the roster and settings, and guidance on the first work to start                                                                | As stated above | The 5 above    |
| `specdojo-criteria-writing` | When writing or correcting the done criteria of a ticket                                                        | Verifiable done criteria and checks, protected settings, and unresolved matters                                                                                  | As stated above | The 5 above    |
| `specdojo-close-check`      | Before closing an item                                                                                          | Comparing the done criteria with the diff, ticket, and result, and checking after integration                                                                    | As stated above | The 5 above    |
| `specdojo-exec-recover`     | When a run has stopped because it is waiting or has failed, or when a claim remains                             | Identifying the cause, and resuming                                                                                                                              | As stated above | The 5 above    |
| `specdojo-exec-in-session`  | When the orchestrator implements an item itself or with a subagent                                              | Editing for a register item within the conversation, from checks through to integration                                                                          | As stated above | The 5 above    |
| `specdojo-commit-message`   | When writing or revising a commit message                                                                       | The subject, the body, wording for reruns, differences between repositories, and `Refs:`                                                                         | As stated above | The 5 above    |

## 2. Invocation and changes

The instruction body invokes a skill in the form “Follow the skill `<name>` (`.agents/skills/<name>/SKILL.md`)”. To change a distributed file, compare it with the original by using `npx specdojo update --files-only`; choosing `k` in the interactive prompt records the decision to keep your local content. See the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]] for details.
