---
specdojo:
  id: specdojo:pm-orchestrator-playbook-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:pm-orchestrator-playbook
      type: project
      status: draft
      rulebook: specdojo:pm-orchestrator-playbook-rulebook
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 47e47ba22f8085cac74e01e3ef03e463056f4686e822a6d154961ff985df8014
    date: "2026-12-23"
---

# Orchestrator Playbook for _PROJECT_NAME_

## 1. Purpose and scope of application

_TODO_: Write the target project, the range that follows the body of the distributed orchestrator instructions (the core instructions), and the range that this document adds. Do not restate general ways of working.

- _TODO_: Write the period of operation or the version that the descriptions are based on, and the conditions for rewriting them.

## 2. How to choose among agents and their quirks

_TODO_: Refer to the authoritative source (the settings file) for the default routing by difficulty, and write the agents that are not used and the reasons. Do not restate the values.

| Agent            | Quirk or constraint | Response |
| ---------------- | ------------------- | -------- |
| _AGENT_NICKNAME_ | _TODO_              | _TODO_   |

## 3. How to carry out execution

_TODO_: Write how to set up a queue. Show one example of starting it.

```bash
_TODO_
```

- _TODO_: Write the maximum number to run in parallel and its basis, the work that is serialized (such as the build of the documentation site and grade), and how to reserve a queue. Attach to each workaround the ID of the item that fixes it.

## 4. Resuming when stopped

| Way of stopping | Example of the cause | How to resume |
| --------------- | -------------------- | ------------- |
| _TODO_          | _TODO_               | _TODO_        |

## 5. How to check before close

_TODO_: Write what the orchestrator checks itself after integration, as sets of the condition of the items concerned, what to run, and the result to look at. Include the handling of validations that the executor reported as `requires_human`.

## 6. Handling of protected settings

_TODO_: Write the range of settings that agents cannot write (refer to the authoritative settings), and the path when a change is needed (where the proposed change is placed, the approval, and how it is applied).

## 7. How to write the done criteria of register items

_TODO_: Optional. Write the rules on how to write done criteria to avoid conflicts when running in parallel. If there is nothing to write, delete the section and close up the numbering.

## 8. Pitfalls

- _TODO_: Optional. Write cases that occurred, and how to avoid them, that do not belong to the other sections. If there is nothing to write, delete the section and close up the numbering.

## 9. Release procedure

_TODO_: Required in a project that publishes or distributes its deliverables. If nothing is published or distributed, delete the section and close up the numbering.

1. _TODO_: Attach to each step the condition for going on to the next step.

## 10. _PROJECT_SPECIFIC_CHAPTER_

_TODO_: Optional. Place sections specific to the project, such as the division of work with another project or periodic checks. If there are none, delete the section.

- _UNDECIDED_: If there are rules that are not settled, attach the handling until they are decided.
