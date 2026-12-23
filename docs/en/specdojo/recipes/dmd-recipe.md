---
specdojo:
  id: specdojo:dmd-recipe
  type: recipe
  status: draft
  rulebook: specdojo:dmd-rulebook
  sample: specdojo:dmd-sample
  translated_from:
    locale: ja
    source_hash: 5668cf9ead828e2c3b016b966feecf6f354f9425459bfeb5f7ac5f4a04eee901
    date: "2026-12-23"
---

# Data Migration Design Recipe

This recipe shows how to make the migration of each data area specific, down to “what is moved, from where, to where, and under which conditions” and the criteria for pass or fail, in a form that gives the same result even when it is executed again.

## 1. How to use this recipe

- The `type` of this document is `recipe`, and the `type` of the deliverable you create is `data`. See the [[specdojo:dmd-sample|Data Migration Design sample]] for a completed example. The H1 of the completed example is `# Data Migration Design: Customer Ledger and Outstanding Credit Balances`; make the H1 of the deliverable `# Data Migration Design: <target name>`.
- The DMD inherits the reason for the migration and the success conditions from the higher-level migration plan (Why), defines the scope, mapping, conversions and exclusions, and pass criteria (What), and shows the execution order, the method of re-execution, and the method of comparison (How). Make these traceable by target name, step number, and verification item (Trace).
- Decide the scope and the basis of the counts first, then write the mapping and conversions, and write the procedure and verification last. If you write the procedure while the scope is ambiguous, the design cannot be reproduced.
- The entry point document holds the common policy. In this document, write only the values specific to the target; do not write a value that is inconsistent with the common policy, and instead request an update on the entry point side. In a migration for which no entry point document is created, decide the common policy in this document as well.

## 2. Information to collect

| Item                    | Information to collect                                                                                                                                 | Where to get it and whom to ask             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| Higher-level agreement  | Where the agreement on the migration method, migration period, success conditions, and tolerances is recorded                                          | Migration plan, PO and BA                   |
| Common policy           | Handling of the extraction method, `run_id` conventions, method of idempotency, and types of verification                                              | Entry point of the data migration design    |
| Migration source        | Target tables, collections, and business documents; the period; and the fields that can be used for increments                                         | Person in charge of the current system, DEV |
| Migration destination   | List of fields, keys, reference relationships, and constraints on the loading order                                                                    | Design of the new system, DEV               |
| Basis of the counts     | Estimated counts and where they come from (actual results, samples, or an estimation formula)                                                          | Person in charge of operations, DEV         |
| Actual state of quality | Tendencies in real examples of records that need conversion or exclusion, such as variations in codes, missing values, duplicates, and expired records | Person in charge of current operations, BA  |
| Execution constraints   | Means that can be used (manual, batch, or tool), time for which operations can be stopped, and location of the logs                                    | Person in charge of operations, ARC         |
| What to compare against | Values on the old side to compare, the person who decides pass or fail, and the storage location of the evidence                                       | Migration plan, QE                          |

## 3. Overall procedure

1. Read the higher-level success conditions and the common policy, and note the conditions that concern this target. For a small migration, decide whether to create a verification plan by looking at the following. Can a person compare all the records? If they do not match, can the data be entered again within the allowable downtime? Can what is not known without trying be checked before production?
2. Write “Target data details” first. Make the items for which the target, period, method, increment basis, or basis of the counts cannot be decided `_UNDECIDED_`.
3. Write “Data mapping”, and decide the primary keys, referential integrity, and loading order.
4. Look at the tendencies of the actual data, and write “Conversion rules” and “Exclusion rules”. Go back to the corresponding rows, and add the fields that were missed.
5. Write “Migration procedure”, and decide the input, output, and unit of execution of each step.
6. Write “Performance / time estimates” and “Logs / re-executability” for each step.
7. Write “Verification method”. Decide what to compare against and the pass criterion for each verification item, and add the reason to the criterion.
8. Write “Overview” last. If you write it after the scope and the undecided matters are settled, you can state the premises and what is out of scope definitively.
9. In “Related documents”, place navigation links to the entry point, the migration plan, and the verification plan. For a document that is not created, write the reason.

## 4. Writing each section

### 4.1. Overview

Questions:

- Which range of which data area do you migrate? What range is not covered?
- From where in the higher-level documents do you inherit the migration method and the success conditions?

Tips:

- Do not copy the higher-level success conditions; write only a reference and the key points of the part that affects this target.
- In 1 to 3 lines, check that the scope, the method, and the success conditions are all there.

### 4.2. Target data details

Questions:

- Have you written the target, period, extraction conditions, method, and increment basis at a level of detail at which a third party can extract the same range again?
- Have you also written from what the estimated counts were estimated?

Tips:

- For a count, place not only the number but also its basis in the same row. Do not write a count whose basis cannot be shown; make it `_UNDECIDED_`, and add who decides it and when.
- For a migration source without an increment basis (paper, or replacement of all records), write the reason why there is no basis, and use full.

### 4.3. Data mapping

Questions:

- To which new field does each old field go? Where do one-to-many relationships split, and where do many-to-one relationships gather?
- Are the keys kept or renumbered? If they are renumbered, where is the correspondence between old and new left?
- What is the loading order of the side that is referred to and the side that refers?

Tips:

- Trace back from the required fields on the new side, and find the fields that have no counterpart on the old side. For the fields you find, write the handling of the default value.
- In the additional information column, point to the item name in the conversion rules, not to the specific content of the conversion.

### 4.4. Conversion rules

Questions:

- Which rules are applied to which fields, and in which order? Is there a basis for the rules (a reference table or a specification)?
- How are values that cannot be converted handled (default value, moving aside to the notes, or exclusion)?

Tips:

- If you write the rules for each field in the form “example of input → output”, you can use the same examples in the verification.
- Pick up the variations in the conversion source from the tendencies of the actual data. Do not write only variations you imagined.

### 4.5. Exclusion rules

Questions:

- What are the conditions for exclusion? Is the reason one of business or one of quality?
- What impact does the exclusion have on the business and on references after the migration? Is there an alternative means?

Tips:

- For the conditions for exclusion, write as far as the point in time at which they are assessed and the fields used for the assessment.
- Decide how to keep a note of the excluded records (the count, the reason, and how to identify the rows). Otherwise, the difference in the count comparison cannot be explained.

### 4.6. Migration procedure

Questions:

- From which number to which number do the steps run, and in what order do they depend on each other? What are the input and output of each step?
- Is the unit of execution manual, a batch, or a tool? Who does it?
- When the input is not complete, or when the comparison of a preceding step does not match, where do you return? From where does it become a decision of the migration plan (such as postponement or an alternative procedure)?

Tips:

- Do not write the content of the execution commands or scripts; keep to references to their names and locations.
- Write the steps that can be done in advance in the preparation separately from the steps that are done only within the downtime.

### 4.7. Performance / time estimates

Questions:

- For the time required for each step, how many records are assumed to be processed, at what degree of parallelism, and at what speed?
- Is there a target time? What are the measures for the steps that are likely to exceed it?

Tips:

- Take the counts from the estimated counts in the target data details, and write the counts in the premises of the estimate.
- Do not fill in an undetermined time with a guess; make it `_UNDECIDED_`, and add the occasion for measuring it (the rehearsal). Write assumptions used in the calculation in the premises, separately from the time values.

### 4.8. Logs / re-executability

Questions:

- With which identification key, and where, is the record of the execution left?
- When it fails, which range can be loaded again, and with which method? Is there a point after which it cannot be redone?

Tips:

- Choose a method in the common policy, and write only the values for this target (the location, and the conditions for whether re-execution is possible).
- Decide and write whether to keep or delete the record of a failed run.
- In a migration in which data is entered by hand, give a name to each round of entry. If you gather the values of the migration source, the values entered, and the results of the comparison under that name, you can tell which round was adopted even after entering the data again.

### 4.9. Verification method

Questions:

- Which success condition does each verification item serve? Does any verification without a corresponding success condition, or any success condition without a verification item, remain?
- What do you compare with what in each of the count comparison, the sample comparison, and the key value comparison?
- Is the pass criterion a difference of 0 or a tolerance? What is the reason? If it is a tolerance, what are the value, the unit, and what is compared?
- Where is the evidence left?

Tips:

- Place one verification item in one row, and state what to compare against as a value on the old side.
- A tolerance is a decision on acceptance, so add where the agreement is recorded. Do not use a criterion without a value (“roughly matches”).
- If you create a verification plan, leave the verification procedure and the way of taking evidence to it, and place the targets and pass criteria here.
- If you do not create a verification plan, assume that one value was entered incorrectly, and trace the following. When is it noticed? Who notices it? To which step do you return? Add what is needed where you cannot answer.

### 4.10. Related documents

Questions:

- For each of the entry point document, the basis of the migration decisions, and the document that covers the verification of this target, is there a navigation link or a reason for not creating it?

Tips:

- Write documents that have not been created provisionally in backticks.
- When you change the mapping, conversions, exclusions, or migration procedure, revise the verification viewpoints in `mtp-<term>` and the procedure on the day in `cop-<term>`. If you do not create a verification plan, revise the verification method in this document.

## 5. Going deeper

When the content is shallow, fill in what is missing with the questions and tips for “Target data details” and “Verification method” in “Writing each section”, and look for claims without a counterpart in the following order.

1. For each field on the new side, check whether there is a source on the old side (or its default value), and add the fields that have no counterpart.
2. For each conversion rule, check which of the following it serves: variations in the values of the old field, the specification and constraints of the migration destination (units, codes, numbers of digits and rounding, and character types), or business requirements. Keep a normalization, code conversion, rounding, character type conversion, or the like that serves any one of them, even if there are no variations in the values. If the basis is unknown, make it `_UNDECIDED_`, and add who checks it and when.
3. For each exclusion rule, check whether there is a reason of business or quality, and the target and range to exclude. Keep an exclusion that has a business reason, such as records past the retention period and line items that are not used after the migration, even if there are no variations in the values. If the reason or range is unknown, make it `_UNDECIDED_`, and add who checks it and when.
4. Make one step fail, and trace the range that can be loaded again and how the records at that point remain. For a step you cannot trace, add the method.

## 6. Good and bad examples

| Viewpoint               | Good example                                                                                                                                                           | Bad example                                   |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Scope                   | “orders / order date is 2024-01-01 or later / full / no increment basis (all records are replaced every time)”                                                         | “The whole set of order data”                 |
| Basis of conversion     | Shows an example of input and the output for each field, and states by reference that it follows the conversion in the common policy                                   | “Convert appropriately”                       |
| Impact of exclusion     | Writes the exclusion conditions, the reason, the impact on the business, and the alternative means of reference                                                        | “Remove unnecessary data”                     |
| Procedure               | Each step has its input, output, unit of execution, and the person who executes it                                                                                     | “Migrate by batch”                            |
| Undetermined values     | Makes the premise of the time required `_UNDECIDED_`, and adds who decides it and when                                                                                 | Fills in a time without a basis               |
| Fields for manual entry | The increment basis is “None (it is a paper notebook and has no update date and time)”, and the unit of execution is “Manual (the shop representative, early January)” | Leaves the field blank, or deletes the column |
| Pass criterion          | Adds the reason, as in “A discrepancy of 0 yen, because the balance is the amount due itself”                                                                          | “Acceptable if it roughly matches”            |
| Evidence                | Writes only a reference to the storage location                                                                                                                        | Pastes the values of actual records           |

## 7. Viewpoints

| Viewpoint                | What to check                                                                                                                                |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Reproducibility          | Whether a third party can reproduce the same result from the scope, conditions, conversions, and exclusions                                  |
| Missing counterparts     | Whether the required fields on the new side and the records on the old side are explained by one of the mapping, conversions, and exclusions |
| Judging the verification | Whether pass or fail can be judged mechanically for every verification item, from what to compare against and the pass criterion             |
| Boundary of delegation   | Whether values inconsistent with the common policy are written, and whether implementation code or long SQL is pasted                        |
| Handling of information  | Whether the body or the evidence fields contain values of actual records, personal information, or connection information                    |

## 8. Final checks

- Each value of a time or a tolerance has either a basis or `_UNDECIDED_`.
- Each row of the conversions and exclusions can be traced to a row of the target data details.
- For each unresolved matter, the person who decides it, when, and the work that stops are clear.
- The verification items of the migration do not include running the formatting or lint of documents.
