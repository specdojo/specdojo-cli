---
specdojo:
  id: specdojo:orchestrator-skill-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: 92291d424cd185acf625a063087774bedc8e0155caa32ae112a72ebfdb18a0be
    date: "2026-12-27"
---

# Orchestrator Skill Guide

This guide explains which skill is used in each situation when you talk with the orchestrator, and how to adapt skills to your own way of operating.

**Audience**

- People who carry a project forward with the orchestrator

**What you will learn from this document**

- How skills are used along the flow of work
- How to change distributed skills and how to revisit them on update

**What to read next**

- See the [[specdojo:skill-reference|Orchestrator Skill Reference]] for names, invocation conditions, locations, and distribution destinations.
- See the [[specdojo:orchestrator-operation-guide|Orchestrator Operation Guide]] for the flow of startup and approval.

## 1. Starting and joining

On a first installation, `specdojo-onboarding` guides you through the settings of stages 0 to 2, creating the project, and the first filing. It is also used when missing settings are found during operation.

```chat
You: I want to start this project for the first time.

Orchestrator: I'll check the current stage and guide you from the required settings to the first filing.
```

For a person newly joining an existing project, `specdojo-joining` guides them through the overview, the roster and settings, and the first piece of work.

```chat
You: I'm joining this project. Where should I start?

Orchestrator: I'll check the roster and settings, and guide you through the project overview and your first piece of work.
```

## 2. Moving items forward

When writing or fixing the done criteria of a ticket, use `specdojo-criteria-writing` to make concrete what is checked and how.

```chat
You: Please sort out the done criteria for this item.

Orchestrator: I'll check the deliverables and verification methods, and propose conditions that can be judged.
```

When you or a subagent implement an item within the conversation, follow `specdojo-exec-in-session` from checks through integration.

```chat
You: Please implement this item while we talk.

Orchestrator: I'll check the ticket and the targets, and after implementing, go through the steps of checks and integration.
```

If a run stops because it is waiting or has failed, or a claim is left behind, use `specdojo-exec-recover` to sort out the cause and confirm the appropriate way to resume.

```chat
You: The run has stopped. Can it be resumed?

Orchestrator: I'll check the run's state and cause, and propose how to resume.
```

When committing, follow `specdojo-commit-message`: state what changed in the subject, and why in the body.

Before close, use `specdojo-close-check` to compare the done criteria, the diff, the ticket, the result, and the state after integration.

```chat
You: Can this item be marked as done?

Orchestrator: I'll decide after comparing the done criteria with the actual output and verification records.
```

## 3. Adapting skills to your own operation

1. Check the location in the adopting repository in the [[specdojo:skill-reference|Skill Reference]], and edit the target `SKILL.md` to fit your operation. Also check the relationship with the Claude Code wrapper in the same reference.
2. Check the difference from the distributed original with `npx specdojo update --files-only`. To keep your local changes, choose `k` in the dialog, and record that decision.
3. After upgrading SpecDojo, revisit the difference from the new distributed original with the same command, bring the needed changes into your local copy, and then record again the decision to keep your local changes. After updating, restart the orchestrator. See the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]] for details of updating.

The orchestrator's main text calls skills according to the situation, and the skills carry the concrete steps. When you adjust the steps, check that they are consistent with the main text. See “Structure of the configuration files” in the [[specdojo:orchestrator-operation-guide|Orchestrator Operation Guide]] for the authoritative source and the synchronization method when maintaining the distributed originals of SpecDojo itself.
