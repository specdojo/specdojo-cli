_FRONTMATTER_

# Edit Plan: _TASK_ID_

## 1. What to do in this phase

_PHASE_DESCRIPTION_

## 2. Target deliverable

- `name`: _DELIVERABLE_NAME_
- `depends_on`: _DELIVERABLE_DEPENDS_ON_
- `overview`: _DELIVERABLE_OVERVIEW_
- `path`: `_DELIVERABLE_PATH_`
- `result`: `_RESULT_REF_`

_PROJECT_CONTEXT_

## 3. Points to write from the owner role

Write the deliverable from the perspective of the role given in `owner` in the frontmatter. The responsibilities of the owner role, and the review viewpoints that the role emphasizes, are as follows.

- owner role: **_OWNER_ROLE_LABEL_**
- Responsibilities: _OWNER_ROLE_NOTE_

Review viewpoints that this role emphasizes:

_OWNER_ROLE_VIEWPOINTS_

## 4. Approach

As a rule, this approach is not bound by the rulebook / recipe / sample / template, so build the content from the context of the target deliverable. Decide the content in the following steps.

1. Read the deliverables listed in `depends_on`, understand the premises, decisions, terms, and constraints, and make the content consistent with them.
2. From `name`, `overview`, and the review viewpoints, form a hypothesis of the questions this deliverable must answer and the items it must contain. Always include text that meets each review viewpoint.
3. Check the project context (background, purpose, and intent of the stakeholders) in the `depends_on` deliverables and the related documents, and support the hypothesis or correct it.
4. If there are general viewpoints, terms, or standards that cannot be judged from internal information alone and the executing agent can search the web, get the related information and cite the source. If it cannot search the web, judge within the internal information available, and record in the result what could not be confirmed.
5. Write the deliverable from the hypothesis and the information you gathered. Where you are unsure, leave a _TODO_ / _ASSUMPTION_, and write the basis and the next action.

Observe the following when you write.

- If the target deliverable has existing text, first check its content. Discard text that contradicts the latest decisions in `depends_on` or the project context, or that is outdated because the premises have changed. Make use of text that is not outdated, and add and strengthen what is missing. Leave the rationale for discarding and adding text in the `Approach and use of kata` section of the result.
- Give priority to actual examples of similar deliverables in the target domain and to the project context over the kata, and use the kata only as a reference as far as they do not contradict these.
- If the kata contradict the project context, give priority to the project context and record the reason.
- Use meeting the phase description and the review viewpoints of this plan as the main basis.

This section contains everything about how to proceed with freeform that is needed to carry out this task. Only if you want to check, refer to [[specdojo:approach-reference]] for the definition of the approaches as a whole (the comparison with other approaches), and to [[specdojo:ryu-guide]] for their use in review.

### 4.1. Record the rationale

Leave the rationale based on the hypothesis and the information you gathered in the result. Record it in the following place.

- The basis for the hypothesis, the `depends_on` deliverables you referred to, the web sources, the examples and project context you gave priority to, the rationale when you used the kata as a support, the places where the kata contradicted the project context and you gave priority to the project context with the reason, and the basis for discarding and adding to existing text: the `Approach and use of kata` section of the result.

## 5. Completion goals

The goals this deliverable must meet (`done_criteria` in the deliverable catalog) are shown in two groups: the goals of the owner role, and fitness as input for the downstream roles. While building the content as described under “Approach”, aim to meet the goals of the owner as the goals of creation. For the items of the downstream roles, go only as far as making the document work, at the minimum, as input from which each role can create the deliverables it is responsible for, and do not build the content that belongs to each of those roles into the deliverable (one document, one responsibility). Do not verify the fitness for the downstream roles, and do not run self-reviews or correction loops by viewpoint. Leave the verification from multiple viewpoints to the independent review task that follows.

_DONE_CRITERIA_GOALS_

## 6. Completion steps

1. Update the deliverable as described under “What to do in this phase” and “Approach”.
2. Check whether the “Completion goals” are met, and add to or strengthen the text where something is missing (do not run self-reviews or re-check loops by viewpoint).
3. Run the formatting and static checks that the common conventions require.
4. Fill in the work done, the changed files, and the approach and use of kata in the result. This is required to complete the task, so do not finish with a _TODO_ left (see the common conventions for details).

## 7. When to exit with an error

- Exit with an error (exit code 1) if a dependency is unresolved, the target files are unknown, or a lint/test failure is not resolved.
- Write the reason to standard error (for example, `blocked: <reason>; need=<next action>; ref=<path>`).
- The agent itself does not record claim / complete / reopen / block, and returns the outcome to the runner through the exit code and standard error.

_COMMON_CONVENTIONS_
