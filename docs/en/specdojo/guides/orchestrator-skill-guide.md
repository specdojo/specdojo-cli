---
specdojo:
  id: specdojo:orchestrator-skill-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: 67bdc05e8db2f3726b2a464b2dd0611ec806f5a356515e7df75f677a9be3426c
    date: "2026-12-28"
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

Orchestrator: This repository has no initial project settings yet. An ID is `prj-` followed by 4 or more digits; I recommend `prj-0001`.
  The ID cannot be changed later. The name can be any clear one (you can change it later). Is `prj-0001` all right for the ID?

You: Yes. Name it "Inventory Management".

Orchestrator: Here is the diff that creates the settings, the register, and the people roster. I'll write it once you approve.
```

For a person newly joining an existing project, `specdojo-joining` guides them through the overview, the roster and settings, and the first piece of work.

```chat
You: I'm joining this project. Where should I start?

Orchestrator: Here is what I put together.
  - Overview: the project's purpose, progress of open epics, and decisions of the last 2 weeks
  - Documents to read first: the project overview, how to use the register, and the operation notes
  - Candidates to start on: 2 `easy` todos and 1 `review` item waiting to be checked (each with a reason)
  Next, I'll add you to the roster. What nickname would you like to use?
```

## 2. Moving items forward

When writing or fixing the done criteria of a ticket, use `specdojo-criteria-writing` to make concrete what is checked and how.

```chat
You: Please sort out the done criteria for this item.

Orchestrator: I drafted them from the ticket's overview and input.
  - Add a total row to the CSV output. With zero records, output only the header
  - Check both with unit tests, and pass the parent validations
  - Leave `CHANGELOG.md` unchanged, and write the proposed wording in the ticket results
  May I write these to the ticket and commit?
```

When you or a subagent implement an item within the conversation, follow `specdojo-exec-in-session` from checks through integration.

```chat
You: Please implement this item yourself.

Orchestrator: I implemented it on a worktree and a feature branch, and committed it.
  - Files changed: 2
  - Checks: the same ones as the parent validations all passed
  - Changes to protected settings: none
  May I merge it into the integration branch?

You: Yes.

Orchestrator: I merged it, wrote the ticket results, and removed the worktree. I verified every done criterion, so may I close it?
```

If a run stops because it is waiting or has failed, or a claim is left behind, use `specdojo-exec-recover` to sort out the cause and confirm the appropriate way to resume.

```chat
You: The run has stopped. Can it be resumed?

Orchestrator: I read the ticket, the result, and the run log. The cause is a lint failure in the parent validations.
  I recommend redoing it from the executor with the failure carried over (`--resume --resume-from executor`). May I resume?

You: Yes.

Orchestrator: I resumed it.
```

When committing, follow `specdojo-commit-message`: state what changed in the subject, and why in the body.

```chat
You: Please commit this change.

Orchestrator: I read the diff and propose the following.
  - Subject: `fix: keep the first day of the next month in month-spanning totals`
  - Body: The end day was excluded from the comparison, so sales of that first day were missing from the total.
  May I commit with this message?
```

Before close, use `specdojo-close-check` to compare the done criteria, the diff, the ticket, the result, and the state after integration.

```chat
You: Can this item be marked as done?

Orchestrator: I checked the 4 done criteria against the diff, the ticket results, and the result file. 3 are met.
  I can't verify "it works on a real Windows machine" from here, so I'll leave it in `review` without closing.
  Please run the output command on a real machine and tell me whether the file is created.
```

## 3. Adapting skills to your own operation

1. Check the location in the adopting repository in the [[specdojo:skill-reference|Skill Reference]], and edit the target `SKILL.md` to fit your operation. Also check the relationship with the Claude Code wrapper in the same reference.
2. Check the difference from the distributed original with `npx specdojo update --files-only`. To keep your local changes, choose `k` in the dialog, and record that decision.
3. After upgrading SpecDojo, revisit the difference from the new distributed original with the same command, bring the needed changes into your local copy, and then record again the decision to keep your local changes. After updating, restart the orchestrator. See the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]] for details of updating.

The orchestrator's main text calls skills according to the situation, and the skills carry the concrete steps. When you adjust the steps, check that they are consistent with the main text. See “Structure of the configuration files” in the [[specdojo:orchestrator-operation-guide|Orchestrator Operation Guide]] for the authoritative source and the synchronization method when maintaining the distributed originals of SpecDojo itself.
