---
specdojo:
  id: specdojo:prj-fact-ledger-template
  type: template
  status: draft
  rulebook: specdojo:prj-fact-ledger-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: project
      status: draft
      rulebook: specdojo:prj-fact-ledger-rulebook
  translated_from:
    locale: ja
    source_hash: cab0f066b001b61f0ebc508ca2c3dc5e4907be404f50798623658b3e1e1d2988
    date: "2026-12-24"
---

# Fact Ledger: _SUBJECT_NAME_

_TODO_: Write in 1 to 2 sentences the subject, and the set of documents to be created with this ledger as an input.

## 1. Scope of the subject

| ID        | Category     | Fact   | Source      |
| --------- | ------------ | ------ | ----------- |
| _FACT_ID_ | Start        | _TODO_ | _SOURCE_ID_ |
| _FACT_ID_ | End          | _TODO_ | _SOURCE_ID_ |
| _FACT_ID_ | Included     | _TODO_ | _SOURCE_ID_ |
| _FACT_ID_ | Not included | _TODO_ | _SOURCE_ID_ |

## 2. Business facts

| ID        | Viewpoint        | Fact   | Source      |
| --------- | ---------------- | ------ | ----------- |
| _FACT_ID_ | Form of business | _TODO_ | _SOURCE_ID_ |
| _FACT_ID_ | Scale            | _TODO_ | _SOURCE_ID_ |
| _FACT_ID_ | Flow of money    | _TODO_ | _SOURCE_ID_ |
| _FACT_ID_ | Trigger          | _TODO_ | _SOURCE_ID_ |
| _FACT_ID_ | Deadline         | _TODO_ | _SOURCE_ID_ |

## 3. Neighboring systems and parties

| ID        | Neighboring system / party | Facts it holds / what it can pass on | Facts it does not hold / what it cannot do | Source      |
| --------- | -------------------------- | ------------------------------------ | ------------------------------------------ | ----------- |
| _FACT_ID_ | _TODO_                     | _TODO_                               | _TODO_                                     | _SOURCE_ID_ |

## 4. Kinds and statuses of items

| ID        | Item   | All the kinds | All the statuses | Differences in handling | How it was confirmed that these are all | Source      |
| --------- | ------ | ------------- | ---------------- | ----------------------- | --------------------------------------- | ----------- |
| _FACT_ID_ | _TODO_ | _TODO_        | _TODO_           | _TODO_                  | _TODO_                                  | _SOURCE_ID_ |

## 5. Classification of work

Classify the work as “Once only” or “Recurring”.

| ID        | Work   | Classification | Starting point / cycle | Person in charge | 0 items / days off / boundaries between periods | Source      |
| --------- | ------ | -------------- | ---------------------- | ---------------- | ----------------------------------------------- | ----------- |
| _FACT_ID_ | _TODO_ | _TODO_         | _TODO_                 | _TODO_           | _TODO_                                          | _SOURCE_ID_ |

## 6. Conditions and exceptions

| ID        | What the condition is for | Conditions that must hold (all) | Cases where they do not hold and the handling | Numbers / deadlines | Source      |
| --------- | ------------------------- | ------------------------------- | --------------------------------------------- | ------------------- | ----------- |
| _FACT_ID_ | _TODO_                    | _TODO_                          | _TODO_                                        | _TODO_              | _SOURCE_ID_ |

## 7. Missing facts

Set the handling to one of “Record only”, “Provisional”, “`question` (provisional)”, and “`question` (wait)”.

| ID           | Missing fact | Documents and content affected | Handling and provisional value | Marker in the documents | Person who has the answer / deadline | Tracked in |
| ------------ | ------------ | ------------------------------ | ------------------------------ | ----------------------- | ------------------------------------ | ---------- |
| _MISSING_ID_ | _TODO_       | _TODO_                         | _TODO_                         | _TODO_                  | _TODO_                               | _TODO_     |

## 8. Sources

Set the type to one of “Answer from a person”, “Document”, “Implementation”, “Actual thing”, and “External material”.

| ID          | Type   | Where it is | Date / version checked |
| ----------- | ------ | ----------- | ---------------------- |
| _SOURCE_ID_ | _TODO_ | _TODO_      | _TODO_                 |
