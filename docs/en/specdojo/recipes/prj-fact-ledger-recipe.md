---
specdojo:
  id: specdojo:prj-fact-ledger-recipe
  type: recipe
  status: draft
  rulebook: specdojo:prj-fact-ledger-rulebook
  sample: specdojo:kinuya-accounting-prj-fact-ledger-sample
  translated_from:
    locale: ja
    source_hash: d3aa146675131870e3142e72bf79ca753a1a3d570ca0066186c23969bb20378f
    date: "2026-12-25"
---

# Fact Ledger Recipe

This recipe shows how to collect, without omissions, the facts needed by the set of documents to be created, and how to turn what is missing into questions to people instead of filling it in by guessing.

## 1. How to use this recipe

- What is missing from the ledger becomes an error in the documents as it is (Why). Collect the facts that the set needs and the missing facts (What) in three ways: asking, looking, and tracing definitions (How). Connect facts, sources, and missing facts by ID (Trace).
- Secure the sources in “Information to collect” first, and write in the order of “Overall procedure”.
- After writing, look for what is missing with “Going deeper”, and check with “Viewpoints” and “Final checks”.

## 2. Information to collect

| Item                              | Information to collect                                                                   | Where to get it for a business subject                                        | Where to get it for a software subject                                                      |
| --------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Documents expected                | The kinds of documents planned, and the people who read them                             | The person who made the request                                               | The person who made the request                                                             |
| State of the business             | Form, scale, flow of money, trigger, and deadline                                        | The person accountable for the business operations                            | The person accountable for the product, public descriptions, and usage records              |
| What the neighbors hold           | The fields of the data passed on, and the fields that are not recorded                   | Screens and business documents of the neighboring system, and the other party | Definitions of the boundary with the outside, and public materials of the connected systems |
| Definitions of kinds and statuses | The whole of each list, and the differences in handling by kind                          | Category fields in business documents, and the person in charge               | Definitions of the lists of values, and the processing that changes the status              |
| Conditions and exceptions         | The conditions for starting, ending, stopping, and rejecting, and the exceptions to them | Situations in which the person in charge recently had trouble                 | Branches, checks, default values of settings, and the conditions of tests                   |

## 3. Overall procedure

1. Decide the start and end of the subject, and write “Scope of the subject”.
2. Ask about the form of business, scale, flow of money, trigger, and deadline, and write “Business facts”.
3. List the systems and parties at the boundary of the scope, and write what they hold and do not hold in “Neighboring systems and parties”.
4. List, as nouns, what is passed on and what is recorded, and list all the kinds and statuses of each.
5. List, as verbs, the work from start to end, and divide it into once only and recurring.
6. For each piece of work, write the conditions for starting, ending, branching, proceeding automatically, and accepting (rejecting), and the cases where they do not hold.
7. Register the source each time you write a fact in the steps above. Do not add the sources all together later.
8. Move the fields that could not be filled in and the inconsistencies between sources to “Missing facts”, decide the handling, and turn them into questions.

## 4. Writing each section

### 4.1. Scope of the subject

Questions:

- What has to happen for it to start, and what has to remain for it to end?
- For what is not included, who does it instead?

Tips: Do not decide that something is not included “because it is outside our responsibility”. After writing “Neighboring systems and parties”, revisit whether the neighbor actually holds that fact.

### 4.2. Business facts

Questions:

- Who does it, and with how many people? How many transactions and how much money move in a day, a month, and a year?
- Where does the money come in from? To whom, when, and with what is it paid? Are there situations in which cash is deposited or withdrawn?
- Why now? What has to be done by when to avoid trouble?

Tips: For a software subject, read the form as the people who use it and the team structure for running it, the scale as the number of users, the number of items, and the frequency, and the flow of money as usage fees, the cost of external services, and upper limits. If no money moves, confirm that, and write “Not applicable”.

### 4.3. Neighboring systems and parties

Questions:

- For what is this neighbor the authoritative source? Which fields are finalized, and when?
- What do you want that this neighbor does not record?
- Can what was passed on be corrected later? What happens if it is passed on twice?

Tips: If existing documents can be read, read them not as models but as the source for what the neighbor holds.

### 4.4. Kinds and statuses of items

Questions:

- How many kinds are there in total? Which one was added last?
- Do the possible statuses, how it starts, how it ends, or who it can be entrusted to differ by kind?
- In which statuses are values such as dates, times, and reasons present? What if the statuses in between are skipped and it is created in that status from the beginning?
- For each value, how many processings write it, how many erase it, and how many do not touch it? After a processing that does not touch it, does the previous value remain?
- How is it read when the field is absent, and how when the field is present but empty? Are they handled in the same way, does a default value apply, or are they rejected?

Tips: Write the number first, and match it against the number listed. For software, count from the definition of the list of values, not from the tables in documents. Kinds added later are often not in the documents.

How to count values (for a business subject, read “processing” as work that touches the record):

1. List the values that the item has (such as dates, times, reasons, and people in charge).
2. List all the processings that create a new item or that change its status or values, and write the number.
3. For each value, divide the processings in 2 into three: those that write it, those that erase it, and those that do not touch it. Go over the processings again until the total of the three numbers matches the number in 2.
4. For each processing that does not touch the value, confirm whether the previous value may remain. Example: if an item is deferred without touching the completion date and time, the previous completion date and time remains.
5. For each value, confirm how it is read when the field is absent and when it is empty, with the processing that reads it or with the person in charge.
6. Write whether the values are present, the values that remain, and how absent and empty fields are read, in “Differences in handling”. If you cannot confirm them, put them in the missing facts.

### 4.5. Classification of work

Questions:

- Is the same work done next month and next year, or is it never done again?
- What is done when there are 0 items, on days off, and at the boundaries between fiscal years or months?
- Who prepares, and when, the information that recurring work reads each time (such as calendars and mapping tables)?

Tips: If one name contains both, as in “migration and monthly import”, divide it into 2 rows.

### 4.6. Conditions and exceptions

Questions:

- Does it always turn out that way with that condition alone? Does it change with the settings, the kind, or the content of the item?
- Where does it proceed without the judgment of a person? If it does not proceed, who does what?
- Do the fields needed at acceptance increase depending on the kind? Which of duplicates, invalid values, empty values, and circular precedence relations are rejected?

Tips: When you see a description of the normal case, such as “It is completed automatically”, look for two cases in which it is not completed. For software, read all the branches of that processing from the top, and match the number of branches with the content of the row. For conditions for rejection, count all the places that return an error in the processing that accepts.

The cross-check phase (`cross-deliverable-check`) takes “Kinds and statuses of items” and “Conditions and exceptions” in the ledger row by row, and compares them with the downstream documents in the condition table. For a condition that is not in the ledger, it is hard to notice with this table that it is missing.

### 4.7. Missing facts

Questions:

- If the answer is different, what changes in which documents? Do even the number of documents, the scope, or the flow change?
- When it is written with a provisional value, can the places to correct if the value turns out to be different be stated exactly by ID?
- Is it in a form in which the person who answers can choose on the spot?

Tips:

- For the handling, first see whether the combination of documents to create, the scope, or the business flow would change; if so, use `question` (wait). If not, apply the following in order: “Record only” if the content of no document changes, “Provisional” if all of the “conditions for proceeding without raising it” in the rulebook are met, `question` (provisional) if the places to correct if the value turns out to be different can be stated exactly by ID, and `question` (wait) if none of these applies.
- Do not ask “What would you like to do?”; give 2 to 3 possible answers and a recommendation.
- The implementation shows the current behavior. But it does not show who is responsible, or whether it should be that way. Ask people about that.

### 4.8. Sources

Questions:

- Can other people look at the same place and confirm the same thing?
- Is that document still correct? Has it been compared with the actual thing at least once?

Tips: Move a row for which you can write only “because it is generally so” to the missing facts.

## 5. Going deeper

After writing, look for what is missing in the following order.

1. Go through one actual case in your head from start to end. Put the places where you get stuck into the missing facts.
2. For each kind, go through the same case once more. If the handling changes, add a row to the conditions and exceptions.
3. For each combination of kind and status, see whether you can state which values are present and absent in the record. If you cannot, go back to how to count values in “Kinds and statuses of items”, and look for processings that do not touch the value and were not counted.
4. For each thing not included in the scope, see whether the person and system that do it instead are in the neighboring systems and parties.
5. Tell from the source whether “None”, “There is no limit”, and “Optional” are the results of confirming, or simply were not written.
6. List the required sections of the documents to create, and match each value to be written there with the ID in the ledger it comes from. The places that cannot be matched are omissions from the missing facts.

## 6. Good and bad examples

| Viewpoint                     | Good example                                                                                                                         | Bad example                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| Facts that the neighbors hold | “Sales management holds the total of the purchases received. It does not hold the date and method of payment”                        | “Purchases are outside sales management, so they are out of scope”             |
| Kinds                         | “There are 9 kinds. Only handoff has 2 possible statuses, not completed and completed”                                               | “Work, questions, issues, and so on”                                           |
| Conditions and exceptions     | “It is completed automatically when the check passes. Questions and risks are not completed automatically, and a person closes them” | “It is completed automatically when the check passes”                          |
| Classification of work        | “Entry of the opening balances is once only, and the monthly import is recurring”                                                    | Write “Migration of the books and import” in 1 row                             |
| Missing facts                 | “Is cash ever deposited in the bank? Answers: yes or no. If yes, add the work of entering it in the books”                           | Do not write it, and state in the document that “All cash is kept in the shop” |
| Sources                       | “Interview with the shop representative (date)”                                                                                      | “Common practice in the retail trade”                                          |

## 7. Viewpoints

| Viewpoint                      | What to check                                                                                                                                                                                                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Usefulness for the set         | Whether the values to write in the required sections of the documents to create can be traced to the ID of a fact or a missing fact                                                                                                                                      |
| Missing kinds                  | Whether the numbers of kinds and statuses match the numbers counted by the method used to confirm them                                                                                                                                                                   |
| Missing values                 | Whether, for each value, the total of the numbers of processings that write it, erase it, and do not touch it matches the number of all processings, and whether how absent and empty fields are read can be stated                                                      |
| Missing exceptions             | Whether the conditions for proceeding automatically, the conditions for accepting, and the boundaries (0 items, days off, and ends of periods) have cases where they do not hold                                                                                         |
| Quality of the questions       | Whether the questions raised as a `question` are in a form in which even people who have not read the ledger can choose                                                                                                                                                  |
| Validity of provisional values | Whether all three of the “conditions for proceeding without raising it” in the rulebook are met (only examples or guideline values would change, it has a basis that has a source, and it does not concern matters such as the payment of money or laws and regulations) |

## 8. Final checks

- Every row of facts has an ID that is in the section on sources.
- There are no blank fields. The fields that cannot be filled in have the ID of the missing fact.
- The rows whose handling is `question` have the item ID or “candidate” written in them.
- The sections and values affected by the rows whose handling is to wait for the answer have not been written yet.
- No personal names, customer names, or confidential information are included.
