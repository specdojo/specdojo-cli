---
specdojo:
  id: specdojo:pm-members-recipe
  type: recipe
  status: draft
  rulebook: specdojo:pm-members-rulebook
  sample: specdojo:pm-members-sample
  translated_from:
    locale: ja
    source_hash: f961bd094d49d2b32138dd5339247f8575aa0fcb4ef5f0ab5184d5cec4dc51e5
    date: "2026-12-24"
---

# Member Definition Recipe

This recipe shows how to make a roster of the human executing parties and the Role codes they can take on, with nicknames that do not change over the history.

## 1. How to use this recipe

- The roster takes over from the organization definition where final decisions are concentrated (Why), decides who can take on which Role (What), and `--by` and the execution logs point to people by nickname (Trace). The roster does not hold agent definitions.

## 2. Information to collect

| Item                  | Information to collect                                                                                          | Where to get it                      |
| --------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Final decisions       | On whom approval, acceptance, and whether to publish are concentrated, and the policy on holding multiple roles | Organization definition              |
| Role codes            | List of the Role codes that can be used in the roster                                                           | Role definition                      |
| Names in use          | Nicknames already recorded in the execution logs, and the nicknames of agents                                   | Execution logs and agent definitions |
| Permission to publish | Whether the display name and contact information may be published                                               | Ask the person                       |

## 3. Overall procedure

1. Decide first who takes on the final decisions. Once this is decided, the range of holding multiple roles is decided.
2. Collect the nicknames in use before you decide on names. If you change them later, the references in the history break.
3. Assign the Role codes of each person, and write last, in `rules`, only the constraints specific to the project.

## 4. Writing each section

### 4.1. members

Questions:

- Who makes the last decision on approval, acceptance, and whether to publish?
- After that person is replaced, does the nickname already recorded still point to the previous person?
- Which `display_name` may be put in a published document?

Tips:

- If personal names are not needed, make both the nickname and the `display_name` names of roles, such as `po` and “Shop representative”. Ask the person whether publication is permitted, and if there is no answer, leave the contact information empty.
- Write the range of final decisions in one sentence in `note`, and do not copy the organization definition.

### 4.2. rules

Questions:

- Which publication constraints and which handling of a replacement apply only to this project?

Tips:

- When you feel like adding common standards or the startup settings of agents, replace them with a reference to the authoritative source.

## 5. Going deeper

1. Check whether the final decisions in the organization definition can be traced from the Role codes of each member.
2. Check whether each line of `rules` is a constraint specific to this project, and remove common content.

## 6. Good and bad examples

| Viewpoint           | Good example                                                    | Bad example                                      |
| ------------------- | --------------------------------------------------------------- | ------------------------------------------------ |
| nickname            | Add a new member on a replacement                               | Rename a nickname that has already been recorded |
| Contact information | `email: null` if publication has not been confirmed             | Write a guessed private address                  |
| `rules`             | Write only “Do not write personal names in published documents” | Copy the startup settings of agents              |

## 7. Viewpoints

| Viewpoint                   | What to check                                                                                                        |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Where responsibility lies   | Whether the humans who take on the final decisions can be read from the roster                                       |
| Uniqueness                  | Whether no nickname is duplicated even when combined with the agent definitions                                      |
| Suitability for publication | Whether it contains no personal names, private contact information, or organizational information that is not public |

## 8. Final checks

- The Role codes of each member do not disagree with the range of final decisions in the organization definition.
- `rules` contains no restatement of common standards or agent settings.
