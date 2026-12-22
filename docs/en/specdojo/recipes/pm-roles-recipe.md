---
specdojo:
  id: specdojo:pm-roles-recipe
  type: recipe
  status: draft
  rulebook: specdojo:pm-roles-rulebook
  sample: specdojo:pm-roles-sample
  translated_from:
    locale: ja
    source_hash: 5f8c15174743a6efe7b90664d5b58faab2bf2a6de825191b2c328d7012e58808
    date: "2026-12-23"
---

# Role Definition Recipe

This recipe shows how to finish a role definition so that the PO can approve, hold, or send back all role codes and the project-specific notes.

## 1. How to use this recipe

- The role definition inherits the adoption decisions in the organization definition (Why), copies the set of role codes to adopt (What), and adds only project-specific handling (How) in `project_note`. Trace the basis for adoption by `based_on`, and downstream use by the role code references in the schedule, RACI, and member definitions (Trace).
- Prepare “Information to collect” as notes first, and then write in the order of “Overall procedure”.

## 2. Information to collect

| Item                        | Information to collect                                                                                                 | Where to get it                             |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Adopted set                 | Adopted and unadopted role codes, usable `owner` values, and rationale for adoption                                    | Organization definition                     |
| Formal names                | Formal name of each role code                                                                                          | People and Organization Definition Standard |
| Downstream reference values | Role codes actually in use, and who uses them                                                                          | Schedule, RACI, and member definitions      |
| Project-specific handling   | Responsibilities to emphasize, conditions for considering a dedicated person, and cautions for deciding on publication | Confirmation with the PO and PM             |
| Identification information  | `project_id`, name, and version                                                                                        | Project where the file is placed            |

## 3. Overall procedure

1. Read the organization definition, confirm the adopted set, and then connect it to `based_on`. Unless the adopted set is decided, the range of `roles` cannot be decided.
2. List the downstream reference values, and find their differences from the adopted set first. If you find them after copying, the decision on which side to correct is delayed.
3. Copy the adopted set to `roles`, and map each `code` to its formal name.
4. Add to `project_note` only the specific handling that the PO needs for a decision.
5. Last, complete the metadata fields. Once the basis for adoption is decided, you do not have to fill `based_on` with documents you have not checked.

## 4. Writing each section

### 4.1. Metadata fields and basis

Questions:

- Is each ID in `based_on` a document in which you actually confirmed the adopted set?
- Can what the deliverable conforms to be identified from the deliverable itself?

Tips:

- When you feel like putting all documents in the same directory in `based_on`, narrow them down to those used for the adoption decision.
- Do not copy the text of the rationale for adoption from the organization definition; replace it with a reference by ID.

### 4.2. `roles`

Questions:

- Have you dropped a role code without a dedicated member by mistaking it for an unadopted one?
- Are there role codes used downstream but not in the adopted set?

Tips:

- If you count roles from “the people we have now”, roles held concurrently are easily missed. Ask the PO and PM “Which roles do we need as vocabulary even if no one is assigned?”
- When you change or remove a role code, first ask which downstream documents use it and who uses it, and decide where its responsibilities move before you change it.

### 4.3. `roles[].project_note`

Questions:

- Without this note, what can the PO not judge when deciding on approval or hold?
- Is it handling specific to this project, or a general responsibility that applies to any project?

Tips:

- When you feel like writing the name of a person in charge or an agent, move it to the member definitions. If you write it in a note, you have to correct the list each time an assignment changes.
- When you are about to write “as needed”, ask the PO “What has to happen for you to consider a dedicated person?” and write that condition.
- Do not fill in by guesswork a point you cannot decide; confirm with the PO who decides it and when.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Check which adoption decision in the organization definition each role code in `roles` corresponds to, and remove codes without a counterpart.
2. Check whether each downstream reference value is in `roles`, and find undefined codes.
3. Check which decision of the PO each `project_note` is used for, and remove notes that are not used for a decision.

## 6. Good and bad examples

| Viewpoint               | Good example                                                                         | Bad example                                               |
| ----------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Decision on publication | Leave the final decision on whether to publish to the PO                             | An agent decides whether to publish                       |
| Downstream reference    | Use `roles[].code` for `owner` in the schedule                                       | Use a member nickname for `owner`                         |
| What it conforms to     | Keep `rulebook` in the deliverable itself                                            | Omit it from the deliverable because it is in the catalog |
| Dedicated person        | Write “If implementation tasks keep increasing, consider a dedicated person for DEV” | Write “Revise the team structure as needed”               |

## 7. Viewpoints

| Viewpoint                  | What to check                                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Correspondence of adoption | Whether each role code corresponds to an adoption decision in the organization definition, and no unadopted code is mixed in                           |
| Downstream connection      | Whether all values used by the schedule, RACI, and member definitions are in `roles[].code`                                                            |
| Boundary of delegation     | Whether general responsibilities, rationale for adoption, and assignments of executing parties are delegated to their respective authoritative sources |

## 8. Final checks

- The basis for adopting each role code can be traced from `based_on`, and its downstream use from the reference values.
- `project_note` contains no names of persons in charge or agents, and no assignment of multiple roles.
- The document consists only of information that may be published, and the final decision stays with the PO.
