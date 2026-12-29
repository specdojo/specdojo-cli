---
specdojo:
  id: specdojo:people-and-organization-definition-standard
  type: standard
  status: draft
  translated_from:
    locale: ja
    source_hash: 1d5f4cfd7cdbd3caf279268bf0deaba5555a072c252907346bc132a586da6b0e
    date: "2026-12-29"
---

# People and Organization Definition Standard

This standard is for defining the roles, members, task owners, RACI, and stakeholders of a project separately. Use it when you decide the team structure, and when you write owners in the schedule, the RACI, and the member definitions.

## 1. Purpose

This standard keeps “who is responsible”, “who executes”, and “who is consulted or informed” from being mixed, and makes it possible to expand them consistently into the schedule and execution logs with the **Role as the central concept**. The meaning of each concept is shown in “Term definitions”.

- Target: The documents listed in “Responsibilities by file”, `owner` in the WBS and schedule, and `--by` at execution.
- Out of scope: Leave the section structure, location, and examples of each file to the corresponding rulebook, and the keys, types, and allowed values to the corresponding schema.
- Minimum scope of application: For an individual or small-scale project, defining only Role, Member, and Task owner first is enough. You do not need to manage a stakeholder register and a RACI from the start.

## 2. Basic policy

### 2.1. Center on the Role

A Role is not the name of a person, department, or agent; it is a logical role that represents responsibilities, decision authority, and expertise in the project.

Connect the schedule, the RACI, and the member definitions all on the basis of the Role code.

```mermaid
flowchart LR
  ROLE["Role<br/>Responsibilities and decision authority"]
  MEMBER["Member<br/>Executing party"]
  TASK["Task<br/>owner: Role"]
  EXEC["Execution<br/>--by nickname"]
  RACI["RACI<br/>When necessary"]
  STH["Stakeholder<br/>When necessary"]

  ROLE --> MEMBER
  ROLE --> TASK
  MEMBER --> EXEC
  TASK --> EXEC
  ROLE --> RACI
  STH -.When necessary.-> ROLE
```

### 2.2. Use `owner` only on the task side

`owner` represents the **primary responsible role** in the schedule. Always write a Role code as its value.

```yaml
tasks:
  - id: T-SCOPE-010
    name: Organize the scope
    owner: BA
```

In this case, `BA` is the primary responsible role of this task. Specify who actually executes it with `--by <nickname>`, not with `owner`.

### 2.3. Use `roles` on the Member side

Represent which Roles a Member corresponds to with the `roles` field. Define humans in `pm-members.yaml` and agents in `.specdojo/agent-members.yaml`, separately. Examples are shown in “Minimal configuration example”.

### 2.4. The Executor is decided at execution

The Executor is the Member that actually claims / executes the task.

In the CLI, specify it with `--by <nickname>` as follows.

```bash
specdojo exec claim --project prj-0001 --task T-SCOPE-010 --by ba-agent
```

If `owner` of the schedule task is `BA` and `roles` of `ba-agent` contains `BA`, they correspond naturally.

## 3. Standard roles

In SpecDojo, use the following standard roles as the basis regardless of the size of the project.

| Role code | Formal name                  | Main responsibilities                                                                                                 | Role that also takes it on when it is not independent |
| --------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `PO`      | Project Owner                | Purpose, scope, priorities, publication policy, and final decisions                                                   | None (always assign it)                               |
| `PM`      | Project Manager              | Planning, progress, issues, risks, and execution management                                                           | `PO`                                                  |
| `BA`      | Business Analyst             | Requirements, business specifications, acceptance criteria, the user's viewpoint, and coordination among stakeholders | `PO`                                                  |
| `ARC`     | Architect                    | Structure policy, technical policy, design decisions, and non-functional viewpoints                                   | No fixed role takes it on                             |
| `DEV`     | Developer                    | Implementation, configuration, change work, and creation of technical deliverables                                    | No fixed role takes it on                             |
| `QE`      | Quality Engineer             | Quality criteria, review policy, verification viewpoints, and acceptance checks                                       | No fixed role takes it on                             |
| `UX`      | UX / Documentation Designer  | User navigation, explanations, the document experience, and readability                                               | `BA` or `PO`                                          |
| `OPS`     | Operations / Release Manager | Release, operation, publication, distribution, and change management                                                  | `PO` or `PM`                                          |

Follow “Adoption patterns by scale” for which roles to make independent.

### 3.1. Do not add too many roles

Define roles to make responsibility boundaries clear. Do not turn every job title of a worker or every temporary piece of work into a role.

The guidelines for adding a role are as follows.

- There are several tasks with that responsibility.
- Its decision criteria differ from those of other roles.
- The RACI or the responsibility for approval needs to be separated.
- It needs to be used as `owner` in the schedule.

### 3.2. Add project-specific roles

Add a responsibility that the standard roles cannot express to `pm-roles.yaml` as a project-specific role. Like a standard role, the added Role code can be used in `roles` of the rosters, `done_criteria.roles` of the deliverables catalog, `owner` in the schedule and the register, `--owner`, and `role` of the review viewpoints.

| What to decide            | Rule                                                                                                                                         |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Characters and length     | 2 to 8 characters of upper-case letters and digits only, starting with an upper-case letter (e.g. `SEC`, `DATA2`). No symbols, no lower case |
| Upper and lower case      | Write definitions in upper case only. A value given to `--owner` or `SPECDOJO_OWNER` is changed to upper case before it is compared          |
| Overlap with the standard | A standard Role code means the standard role only. Give a project-specific role another code, and do not write the same code twice           |
| Undefined values          | A code that is not in `pm-roles.yaml` cannot be used, except for the standard roles. The CLI stops and shows the usable codes and the fix    |
| Removed standard roles    | `owner` in the schedule strategy can use only the codes written in `pm-roles.yaml`. A removed standard role cannot be used                   |

A project without `pm-roles.yaml` can use the standard roles only. In a project whose configuration has no `roles_path`, the CLI does not compare `owner` in the schedule strategy, so a human checks it.

## 4. Adoption patterns by scale

The recommended role structures by scale are as follows. Follow “Standard roles” for the responsibilities of each Role and the handling of holding multiple roles.

| Role code               | Small scale | Medium scale   | Large scale    |
| ----------------------- | ----------- | -------------- | -------------- |
| `PO`                    | Required    | Required       | Required       |
| `PM`, `BA`, `ARC`, `QE` | Optional    | Recommended    | Required       |
| `DEV`, `UX`, `OPS`      | Optional    | When necessary | When necessary |

At small scale, start with the “Optional” roles adopted when you introduce SpecDojo, and you may remove the ones you do not use. Adopt a role marked “When necessary” when you want to separate its responsibilities.

### 4.1. Small-scale projects

In an individual project, an initial verification, or a small-scale project centered on AI support, start by adopting all eight standard roles, with the first person holding all of them. `init` creates `pm-roles.yaml` and `pm-members.yaml` in this form.

- You may later remove a role that turns out not to be used. When you remove it, decide which role takes on its responsibilities by referring to “Standard roles”, and delete it from both `pm-roles.yaml` and `roles` in the rosters.
- While `pm-organization.md` does not exist yet, treat the eight roles in `pm-roles.yaml` as the adopted set. Decide which roles to adopt when you create `pm-organization.md`, and match `pm-roles.yaml` to it.
- When a person joins, assign to the new person only the roles that person takes on. Choose at that time whether to remove those roles from the first person or let both hold them.

Even when one person holds multiple roles, write in `owner` of the schedule the Role code closest to the nature of the work.

Example:

```yaml
tasks:
  - id: T-REQ-010
    name: Organize the requirements
    owner: BA

  - id: T-QUALITY-010
    name: Organize the review viewpoints
    owner: QE
```

In practice, the same person may execute the tasks of both `BA` and `QE`. Separating the responsibilities as Roles makes the nature of each task clear.

### 4.2. Medium-scale projects

When there are several people, reviews, approvals, or regular progress management, make `PM` independent.

At medium scale and above, consider introducing a RACI to separate the responsibility for creation from the responsibility for approval.

### 4.3. Large-scale projects

When there are several teams, external stakeholders, audits, OSS publication, or release management, separate the roles clearly.

In a large-scale project, using the documents listed in “Responsibilities by file” together is recommended.

## 5. Term definitions

| Term        | Meaning                                                                                      | Typical examples                                 |
| ----------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Role        | A logical role that represents responsibilities, decision authority, and expertise           | Business Analyst                                 |
| Role code   | A short identifier that represents a Role. Its shape follows “Add project-specific roles”    | `PO`, `PM`, `BA`, `ARC`, `DEV`, `QE`             |
| Member      | A party that actually does or supports the work. A human or an agent                         | `po`, `ba-agent`                                 |
| nickname    | The stable identifier of a Member used in the CLI and execution logs                         | `ba-agent`                                       |
| `roles`     | The list of Role codes that a Member corresponds to                                          | `roles: [PO, PM, OPS]`                           |
| Task owner  | The primary responsible role in the schedule. Written in `owner` as a Role code              | `owner: BA`                                      |
| Executor    | The Member that actually claims / executes a task                                            | `--by ba-agent`                                  |
| Stakeholder | A person, group, or external platform that affects the project or is affected by it          | Future users, contributors, publication platform |
| RACI        | A division of responsibilities that separates work, approval, consultation, and notification | `R`, `A`, `C`, `I`                               |

## 6. Responsibilities by file

| Document                       | Responsibility                                                                                                   | Authoritative source for how to write it and its structure                                                                                          |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pm-organization.md`           | Defines the adoption decisions for roles and the responsibility boundaries                                       | [[specdojo:pm-organization-rulebook\|Organization Definition Rulebook]]                                                                             |
| `pm-roles.yaml`                | Copies the adoption results in `pm-organization.md` in a machine-readable form. The CLI uses it to check `owner` | [[specdojo:pm-roles-rulebook\|Role Definition Rulebook]], [pm-roles.schema.yaml](../../../specdojo/schemas/v1/pm-roles.schema.yaml)                 |
| `pm-members.yaml`              | Defines the human executing parties for each project                                                             | [[specdojo:pm-members-rulebook\|Project Member Definition Rulebook]], [pm-members.schema.yaml](../../../specdojo/schemas/v1/pm-members.schema.yaml) |
| `.specdojo/agent-members.yaml` | Defines the agent executing parties in common for the repository                                                 | [agent-members.schema.yaml](../../../specdojo/schemas/v1/agent-members.schema.yaml)                                                                 |
| `pm-raci.md`                   | Defines the division of responsibilities for each deliverable and process                                        | [[specdojo:pm-raci-rulebook\|RACI Rulebook]]                                                                                                        |
| `prj-stakeholder-register.md`  | Manages external stakeholders, expectations, concerns, and matters to agree on                                   | [[specdojo:prj-stakeholder-register-rulebook\|Stakeholder Register Rulebook]]                                                                       |
| `pm-communication-plan.md`     | Manages reporting, sharing, agreement, and escalation                                                            | [[specdojo:pm-communication-plan-rulebook\|Communication Plan Rulebook]]                                                                            |

### 6.1. `pm-organization.md`

Do not restate the common definitions of Role, Member, Task owner, Executor, and RACI that are given in this standard. Write in `pm-organization.md` only the content specific to the project, such as the adoption decisions in the target project, the `owner` values that can be used, and the revision triggers. Follow “Content requirements” in the [[specdojo:pm-organization-rulebook|Organization Definition Rulebook]] for the items to write.

### 6.2. `pm-members.yaml`

The CLI validates `pm-members.yaml` and `.specdojo/agent-members.yaml`, and uses them combined. In public documents, setting `members[].email` to `null` is recommended.

### 6.3. `pm-raci.md`

Use `pm-raci.md` in medium-scale projects and above (“Adoption patterns by scale”).

The RACI manages the division of responsibilities by deliverable, process, or main task. In a small-scale project, you may omit creating the RACI when responsibilities can be judged from `owner` in the WBS or schedule alone.

| Symbol | Meaning     | Description                                 |
| ------ | ----------- | ------------------------------------------- |
| `R`    | Responsible | Is in charge of the actual work             |
| `A`    | Accountable | Holds the final responsibility and approves |
| `C`    | Consulted   | Takes part in consultation and review       |
| `I`    | Informed    | Is informed of the results                  |

### 6.4. `prj-stakeholder-register.md`

Use the stakeholder register in large-scale projects.

A stakeholder is different from a Role. A Role represents responsibilities and the party that decides, and a Stakeholder represents interests, expectations, concerns, and matters to agree on.

Do not define in the stakeholder register values to be used directly as `owner` in the schedule. Decide the responsibilities to expand into the schedule through Roles and, when necessary, the RACI.

## 7. Expanding owners into the schedule

### 7.1. Basic rules

SpecDojo has no dedicated file for a WBS. A WBS item corresponds to a deliverable in the deliverable catalog (`dct-*.yaml`), and you write its `owner` in `owner_rules[].owner` of the schedule strategy (`sch-strategy-<track>.yaml`).

When you create schedule tasks from a WBS item, decide the owner in the following order.

1. If `owner` of the WBS item is stated, carry that Role code over to `owner` of the schedule task.
2. If `owner` of the WBS item is undefined and there is a RACI, use `R` in the RACI by deliverable as `owner` of the schedule task.
3. If there is more than one `R`, use the Role closest to the action of the task as `owner`, and separate the rest into review or consultation tasks or into notes.
4. If the same Role takes on both the actual work and the approval, as in `A/R`, use that Role as `owner` of the work task.
5. If you split approval, review, or external waiting into schedule tasks, create a separate Task / Milestone whose owner is `A` or `C` in the RACI.
6. Do not make `I` an owner in the schedule. Handle notification and sharing in the communication plan or with execution events.

In a small-scale project, applying only rule 1 is enough. In medium-scale projects and above, also apply rules 2 to 6.

### 7.2. Difference between `owner` and `--by`

| Item    | Meaning                                      | Example values          | Where it is managed             |
| ------- | -------------------------------------------- | ----------------------- | ------------------------------- |
| `owner` | The primary responsible role of the task     | `PO`, `BA`, `ARC`, `QE` | Schedule                        |
| `roles` | The list of roles that the member can handle | `[BA]`, `[PO, PM, OPS]` | Rosters of humans and agents    |
| `--by`  | The party that claims / executes the task    | `ba-agent`              | Combined roster / execution log |

Principles:

- Specify in `--by` a nickname in the combined roster of humans and agents (except for the reserved actors of the CLI).
- It is recommended that `roles` of the member contain `owner` of the task.
- When a general-purpose agent not fixed to a specific Role (`roles: []`) executes a task, state the target Role explicitly in the context at execution.

## 8. Policy on delegation to agents

An agent supports execution; it does not replace human decisions or accountability.

| Type of work                               | Delegation to an agent | Final decision                      |
| ------------------------------------------ | ---------------------- | ----------------------------------- |
| Creating a draft                           | Allowed                | The human in the corresponding Role |
| Checking notation inconsistencies          | Allowed                | The human in the corresponding Role |
| Detecting omissions                        | Allowed                | The human in the corresponding Role |
| Mechanical updates based on existing rules | Allowed                | The human in the corresponding Role |
| Scope change                               | Not allowed            | `PO`                                |
| Priority change                            | Not allowed            | `PO`                                |
| Deciding whether to publish                | Not allowed            | `PO`                                |
| Final decision on the technical policy     | Not allowed as a rule  | `ARC`                               |
| Final decision on the quality criteria     | Not allowed as a rule  | `QE`                                |
| Deciding whether to release                | Not allowed as a rule  | `PO` or `OPS`                       |

## 9. Consistency rules

Follow the rulebooks listed in “Responsibilities by file” for the check procedure for each file.

| Rule                                                                                                                                           | How to check                                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `owner` in the schedule must be a Role code adopted in `pm-organization.md` and copied to `pm-roles.yaml`                                      | In a project that sets `roles_path`, the CLI compares it with `pm-roles.yaml` when generating the strategy. A human checks that the adoption decisions and the copy match |
| A Role code in `pm-roles.yaml` must have the decided shape and be unique in the file                                                           | The CLI checks it in `catalog validate`, when generating the strategy, and when checking `--owner`                                                                        |
| `done_criteria.roles` of the deliverables catalog must be a standard role or a Role code in `pm-roles.yaml`                                    | The CLI compares it in `catalog validate`                                                                                                                                 |
| Do not write more than one `owner` in one schedule task. Split the task when the actual work of several Roles is needed                        | The schema checks that the value is single. A human decides whether to split the task                                                                                     |
| `members[].roles` must be a list of Role codes that exist in `pm-roles.yaml`, with at least one for a human. `[]` is also allowed for an agent | The schema of the roster checks the notation, and the CLI checks the first role at claim time. A human checks the rest                                                    |
| A nickname must be unique across the rosters of humans and agents                                                                              | The CLI checks it when loading the rosters                                                                                                                                |
| A Role code used in a column of the RACI must exist in `pm-organization.md`                                                                    | A human checks it                                                                                                                                                         |
| As a rule, use the same Role code for `owner` in the WBS and `owner` in the schedule                                                           | A human checks it                                                                                                                                                         |

## 10. Minimal configuration example

In a small-scale project, you may first operate with only the following configuration. When you introduce SpecDojo, one person holds all eight roles.

`pm-roles.yaml` (an excerpt of `roles`):

```yaml
roles:
  - code: PO
    name: Project Owner
  - code: PM
    name: Project Manager
  - code: BA
    name: Business Analyst
  - code: ARC
    name: Architect
  - code: DEV
    name: Developer
  - code: QE
    name: Quality Engineer
  - code: UX
    name: UX / Documentation Designer
  - code: OPS
    name: Operations / Release Manager
```

Create `pm-organization.md` when you decide which roles to adopt, for example when you remove the roles you do not use, and write the adopted roles and the roles not adopted as project-specific decisions.

`pm-members.yaml`:

```yaml
id: prj-0001:pm-members
type: project
status: draft
title: "Member Definition: Sample Project"
rulebook: specdojo:pm-members-rulebook
version: 1
project_id: prj-0001
members:
  - nickname: po
    display_name: Project Owner
    roles: [PO, PM, BA, ARC, DEV, QE, UX, OPS]
    type: human
```

`.specdojo/agent-members.yaml`:

```yaml
version: 1
members:
  - nickname: ba-agent
    display_name: Business Analyst Agent
    roles: [BA]
    type: agent
    provider: custom
    capabilities: []
    proficiency: normal
    priority: 1
```

Schedule (an excerpt of `tasks`):

```yaml
tasks:
  - id: T-LAUNCH-PJD-SCOPE-010
    name: Create prj-scope
    duration_days: 0.5
    depends_on: []
    owner: BA
```

## 11. Revision triggers

Revisit the People / Organization definitions at the following times.

| Update trigger                                         | What to revisit                                                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Change in the project scope                            | Stakeholder, Role, RACI                                                                                      |
| Change in the adopted roles                            | `pm-organization.md`, `pm-roles.yaml`, `roles` in the rosters, the RACI, and `owner` in the WBS and schedule |
| Change in the deliverable catalog or the WBS           | RACI, schedule owner                                                                                         |
| Addition of a track to the schedule                    | Role, Member, scheduler strategy                                                                             |
| Addition or removal of an agent                        | `.specdojo/agent-members.yaml`, the delegation policy, agent overrides                                       |
| Start of operation by several people                   | The `PM` role, the RACI, the responsibility for approval                                                     |
| Start of involvement of external users or contributors | The stakeholder register, communication requirements                                                         |
| Before publication                                     | Personal information, confidential information, contact details that may be published                        |

When you are asked to change a nickname that exists in execution logs, respond as follows.

- Human: Keep the existing member, and add a member with the new nickname.
- Agent: Register a member with the new nickname. Either link the old nickname to the new one with `aliases`, or keep the old member with `disabled: true`.

## 12. Prohibited content

| Prohibited content                                                                                                      | Reason                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Writing a person's name, a member nickname, an agent name, or a stakeholder ID in `owner` of the schedule               | Responsibilities and executing parties get mixed, and the primary responsible role can no longer be identified |
| Writing the roles a member corresponds to as `owner` in `pm-members.yaml` (`roles` is correct)                          | They can no longer be distinguished from the primary responsible role of a task                                |
| Changing a nickname in `pm-members.yaml` after it has been recorded in the history                                      | It becomes unclear whom the execution logs refer to                                                            |
| Giving an agent the final responsibility for approval                                                                   | An agent does not replace human decisions or accountability                                                    |
| Blurring the responsibility boundaries of the RACI because someone holds multiple roles                                 | The distinction between decisions and work is lost                                                             |
| Writing unnecessary personal names, private email addresses, or non-public organization information in public documents | It leaks personal or confidential information                                                                  |
