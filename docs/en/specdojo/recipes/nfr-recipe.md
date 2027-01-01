---
specdojo:
  id: specdojo:nfr-recipe
  type: recipe
  status: draft
  rulebook: specdojo:nfr-reliability-rulebook
  sample: specdojo:nfr-reliability-sample
  translated_from:
    locale: ja
    source_hash: 5b8c4af7e1618f9b053a4c7d0c1412d8d83c4cc371d3f65b0803224a0766fe11
    date: "2027-01-02"
---

# Non-Functional Requirements (Shared by the Separate Volumes) Recipe

This recipe shows how to write the 8 separate volumes of the non-functional requirements (reliability, availability, maintainability, integrity, security and safety, performance, operations, and usability) as requirements for which anyone who measures reaches the same pass or fail.

## 1. How to use this recipe

- A separate volume inherits from the basis documents the impact when business operations stop, go wrong, or leak (Why); defines the level to protect with requirement IDs, indicators, and criteria (What); and makes it possible to decide pass or fail with the measurement methods (How). Make the impact, requirement, measurement, and verification destination traceable by the same requirement ID (Trace). Leave the means of achieving them (the selection of products, the number of retries, and the full text of procedures) to the design and operations documents.
- Write one separate volume at a time. Decide the volume with “Choosing the separate volume”, and place the sections according to the row of that volume in “Sections and tables of each separate volume”.
- Prepare “Information to collect” in notes, and write in the order of “Order of writing”. After writing, reread with “Viewpoints” and check with “Final checks”.

## 2. Information to collect

Leave in the notes _TODO_ for what cannot be confirmed, _UNDECIDED_ for what has not been decided, and _ASSUMPTION_ for provisional premises.

| Item                             | Information to collect                                                                                                                                                   | Where to get it                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| Operations to protect and impact | Business operations for which stopping, delay, or errors would be a problem, the people affected, and the impact on money, records, and trust                            | Project overview, business flows, users                  |
| Basis of the numbers             | Target values of the business, actual numbers of transactions and visits, and periods required by laws and regulations                                                   | Project overview, records of actual results, regulations |
| Hours                            | Business hours, busy hours, closing times, and times at which planned stops are possible                                                                                 | Business flows, operations policy                        |
| Users and permissions            | User categories, proficiency, and usage environment, and the operations permitted and not permitted for each category                                                    | Stakeholders, business flows                             |
| Team structure                   | The roles that respond to incidents and the number of people, and the hours at which they can be contacted                                                               | Member definitions, operations policy                    |
| External parties                 | The SLA, response time, and advance notice of stops of external services                                                                                                 | Contract documents, terms of provision                   |
| Records that remain              | Among times, counts, and results: what the current mechanisms record, what is recorded by hand, and what does not remain                                                 | Log design, incident records, change records             |
| Where the same values are held   | The separate volumes, acceptance criteria, contract list, and operations policies and procedures that use the same times, rates, and periods                             | `sac-*`, `cbt-contracts`, `opd-*`, `opr-*`               |
| People who decide                | The people who decide the criterion values, the roles that decide pass or fail from the measurement results, and the people who approve exceptions (security and safety) | Member definitions, asking the users                     |
| When it is decided               | After which occurrence (such as the end of the trial or the conclusion of a contract) a value that has not been decided yet can be decided                               | Schedule of the stages, asking the users                 |

## 3. Overall procedure

### 3.1. Order of writing

1. Collect from the basis documents the business operations to protect and the business impact when they cannot be protected, apply “Choosing the separate volume” to them one by one, and choose what is written in this volume. For what is written in other volumes, note only the destination.
2. Write “Overview (target and purpose)” from the chosen impacts.
3. Decide the scope of application and premises. The denominators, starting points, and test participants of the later requirements are determined from here, so finish it before the table of requirements.
4. Derive requirements one row at a time for each impact, and decide the indicator, criterion, and aggregation period. For rates and averages, decide the numerator and denominator of the formula, and also the handling of periods in which the denominator is 0.
5. For each requirement ID, decide the measurement method and assessment timing. For a requirement for which the records needed for measurement do not remain, add how to keep the records to the premises, or replace the indicator with one that can be measured.
6. Compare the criteria in the list of requirements with how they are measured and the pass criteria in the measurement and verification methods, one row at a time. If the unit, aggregation period, target, or aggregation differs, correct the list of requirements and align the measurement with it.
7. Gather the values that have not been decided, and write the interim assessment and when they are decided.
8. For security and safety, check whether there are requirements that cannot be satisfied by the deadline, and write “Exception management”.
9. List the documents that hold the same values in “Links to related documents”.

### 3.2. Choosing the separate volume

When one occurrence concerns more than one separate volume, divide where to write it with the following table. Write a requirement in only one separate volume, and refer to it from the other by document ID and requirement ID.

| Pair that is hard to tell apart  | What to write in one                                                                                                         | What to write in the other                                                                                                        |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Availability and reliability     | Availability: how much stopping is tolerated, and by when and to which point it is restored                                  | Reliability: failures and malfunctions of processing while the system is running, and automatic recovery                          |
| Integrity and security           | Integrity: the correctness and consistency of records, the detection of tampering, and the history of changes                | Security and safety: restrictions that prevent tampering and leaks, such as authentication and authorization, and access auditing |
| Maintainability and availability | Maintainability: the time of the work for isolating, correcting, rolling back, and changing                                  | Availability: the operating rate, RTO (recovery time objective), and RPO (recovery point objective)                               |
| Reliability and integrity        | Reliability: the rate at which the processing of records failed                                                              | Integrity: the number of omissions, duplicates, and mismatches in the records that remained                                       |
| Operations and availability      | Operations: the time to notice an abnormality and get the notification through, the success of backups, and passes in drills | Availability: the time to recover, and the range of data lost                                                                     |
| Performance and usability        | Performance: the time from when the system receives a request until it responds                                              | Usability: the time from when a person starts operating until the work is finished                                                |
| Operations and maintainability   | Operations: the time until an abnormality reaches the person in charge and that person responds                              | Maintainability: the time taken by the work of narrowing down the range of the cause, correcting it, and rolling back             |

### 3.3. Sections and tables of each separate volume

Start every separate volume with “1. Overview (target and purpose)”, and place the sections of the following table in the order listed. Unless otherwise noted, make the columns of the list of requirements `Requirement ID` / `Content` (`Description` for security and safety, and for usability) / `Indicator` / `Criterion` / `Notes`.

| Separate volume (document ID and requirement ID)           | Second section                                   | Third section                            | Differences in the columns of the list of requirements                                                                 | Sections from the fourth on                                                                                |
| ---------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Reliability (`nfr-reliability`, `nfr-rel-001`)             | Scope of application and premises                | List of reliability requirements         | None                                                                                                                   | Measurement and verification methods, Links to related documents                                           |
| Availability (`nfr-availability`, `nfr-avl-001`)           | Scope of application and exclusion conditions    | List of availability requirements        | 6 columns: `Requirement ID` / `Scope` / `Indicator` / `Criterion` / `Basis and business impact` / `Technical premises` | Measurement and verification methods, Links to related documents, Unresolved matters (only when there are) |
| Maintainability (`nfr-maintainability`, `nfr-mnt-001`)     | Scope of application and premises                | List of maintainability requirements     | None                                                                                                                   | Measurement and verification methods, Links to related documents                                           |
| Integrity (`nfr-integrity`, `nfr-int-001`)                 | Scope of application and premises                | List of integrity requirements           | None                                                                                                                   | Measurement and verification methods, Links to related documents                                           |
| Security and safety (`nfr-security-safety`, `nfr-sec-001`) | Scope of application and threat premises         | List of security and safety requirements | None                                                                                                                   | Measurement and verification methods, Exception management, Links to related documents                     |
| Performance (`nfr-performance`, `nfr-perf-001`)            | Scope of application and load conditions         | List of performance requirements         | None                                                                                                                   | Measurement and verification methods, Links to related documents, Unresolved matters (only when there are) |
| Operations (`nfr-operations`, `nfr-ops-001`)               | Scope of application and team structure premises | List of operations requirements          | Add `Area` (monitoring, backup, procedures, and team structure) after `Requirement ID`                                 | Measurement and verification methods, Links to related documents                                           |
| Usability (`nfr-usability`, `nfr-usb-001`)                 | Scope of application and user premises           | List of usability requirements           | None                                                                                                                   | Measurement and verification methods, Links to related documents                                           |

Make “Measurement and verification methods” a table by requirement ID, and always place the measurement method and assessment timing. The other columns differ by separate volume as follows.

| Separate volume               | Additional columns and guidance                                                                                                                                              |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reliability                   | Separate `Method` and `How it is measured`, and add `Role code of who judges` and `Verification destination`                                                                 |
| Availability                  | Add `Measurement period` and `Where to record`. Write the RTO and RPO starting and end points in `Method of calculation and measurement`                                     |
| Maintainability and usability | Add `Judged by` for maintainability and `Assessor` for usability                                                                                                             |
| Integrity                     | Add `Pass/fail condition` and `Role code of who judges`                                                                                                                      |
| Performance                   | Add `Measurement environment and conditions` and `Pass criterion`. Write the environment, measurement time, and number of trials in `Measurement environment and conditions` |
| Operations                    | Add `Judged by` and `Handling when it is not met`                                                                                                                            |
| Security and safety           | Add `Verification destination` (the document where results are recorded). The role performing the check is decided at the verification destination                           |

## 4. Writing each section

### 4.1. Overview (target and purpose)

Questions:

- Whose business operations are protected, and which ones? When the requirements cannot be met, what stops, and what is lost?
- Where, in which document, are the targets and facts that determined the strictness of the criteria?
- For security and safety, which information and operations are protected from which occurrences? For usability, whose hesitation and operating errors are reduced?

Tips:

- If you start to write “stable”, “safe”, or “easy to use”, ask what happens in the shop or office on the day it breaks down, and write that occurrence.
- When no requirement corresponds to an impact you wrote, or there is a requirement without an impact, one of them is superfluous or something is missing.

### 4.2. Scope of application and premises

This corresponds to the second section. Decide here, only once, the conditions used repeatedly in the rows of requirements.

Questions:

- Which functions, data, and screens are the target, and what is out of scope? What is the reason for leaving it out of scope?
- During which hours are occurrences counted? Are closed days, planned stops, and times outside those hours counted or excluded?
- For each separate volume, have the following premises been decided?
  - Performance: The number of concurrent operations, number of items processed, and data volume in normal and peak times, and their basis. Is the delay of external services included?
  - Availability: The SLA of external services, and the difference from your own criteria. When the SLA is below the criterion, which of them is revised?
  - Integrity: Between which data is consistency kept? For how many years is the history of changes kept, and what is the basis?
  - Security and safety: The assumed threats, the applicable regulations, and the operations permitted and not permitted for each subject (user categories, operators, and external systems).
  - Operations: The hours monitored. To whom, within how many minutes, and in which order is an abnormality notified?
  - Maintainability: The roles that perform isolation, correction, and rollback, and the records that keep the times.
  - Usability: The business knowledge of the users, their experience with the system, and the device and posture they use. Does the criterion change by category?
  - Reliability: The processing that is counted as a failure, and the processing that is not counted (such as cancellation by the user).

Tips:

- Consider whether changing one premise changes pass or fail. If it does, write it here and not in the notes of the requirement.
- For permissions, do not stop at “administrators and general users”; make a table that goes as far as the operations that are not permitted. Without the table, “operations outside the permissions” is not determined.

### 4.3. List of requirements

Place one indicator per row, and make it possible to decide pass or fail by reading only that row and the scope of application.

Questions (all requirements):

- What is the unit? Is it at or above, at or below, or below?
- What is counted as 1? Are retries, reacquisitions, duplicate notifications, and redone work combined into 1, or counted separately? In which day or month are they included?
- From when to when are the values collected (such as per occurrence, per business day, or per calendar month)? In which period is something that spans periods included?
- By which are the values of that period represented: all of them, the maximum, the average, or a percentile?

Questions (rates and averages):

- The numerator and the denominator are each the number or time of what? Is the numerator a part of the denominator?
- Are there periods in which the denominator is 0 (a month with 0 changes, a month with 0 failures, or a month of closure)? If so, is that period left out of pass or fail as “not applicable”, or regarded as satisfied? In either case, in which record is it kept that the number was 0?
- Are there periods in which the denominator is a single digit? If 1 failure falls below the criterion, can the criterion be a number instead of a rate?

Questions (time):

- At which time in which record are the starting point and end point? Which does it refer to: “occurrence”, “detection”, “receipt of the notification”, or “start of the response”?
- Is the time outside business hours and on closed days included in the elapsed time?

Examples of indicators for each separate volume, and what to decide about how to count them, are as follows.

| Separate volume     | Examples of indicators                                                                                                                           | What to decide                                                                                                                                                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Reliability         | Failure rate, processing success rate, and mean time between failures (MTBF)                                                                     | Whether processing that succeeded on a retry is counted as a failure. The handling of a month with 0 failures, for which MTBF cannot be calculated, such as regarding it as satisfied if the target time is at or above the criterion                                          |
| Availability        | Monthly operating rate, RTO, and RPO                                                                                                             | The time excluded from the operating rate, and whether short interruptions are included in stops. The starting point (detection of the failure) and end point (resumption of business) of RTO, and the starting point from which RPO goes back (the time the failure occurred) |
| Maintainability     | Time for initial isolation, rollback time, change lead time, and MTTR                                                                            | How the detection time is determined, such as making it the earlier of the monitoring notification and the contact from a user. The handling of a month with 0 failures                                                                                                        |
| Integrity           | Number of consistency violations, number of duplicate records, rate of missing audit trails, and number of missed detections                     | The handling of the missing rate in a month with 0 changes. The range compared (that day only, or all past records)                                                                                                                                                            |
| Security and safety | Number of successful operations outside the permissions, rate of missing audit logs, and rate of meeting the deadline for fixing vulnerabilities | The population of the rate of meeting the deadline (the month of publication, or the month in which the deadline came). The handling of a month with 0 targets. How to count during an exception with a deadline                                                               |
| Performance         | P95 and P99 of the response time, number of items processed, and completion time of batches                                                      | Whether communication, screen rendering, and external services are included between the starting and end points of the response. Whether the time of failed requests is included in the aggregation                                                                            |
| Operations          | Detection time (MTTD), number of false detections, backup success rate, and coverage of procedures                                               | Whether a day on which reacquisition succeeded is counted as a success. The handling of the reacquisition rate in a month with 0 failures. The starting point of the detection time (the start of the stop, or the first lack of response)                                     |
| Usability           | Task completion rate, completion time, operating error rate, and time to become proficient                                                       | Which of operations, tasks, and users is the denominator. Whether assisted trials and cancellations for the person's own reasons are counted                                                                                                                                   |

Tips:

- If you start to write a setting of a tool (3 retries, a backup every night) instead of a target, ask what it protects, and make that result the indicator.
- When you can only say “generally” as the basis of a value, decide it backward from the impact. Asking, for example, “After how many minutes of stopping do you switch to paper?” brings out a value from the business side.
- Divide authentication, authorization, information protection, and auditing into separate rows. For operations, look at the 4 areas in order, and write the reason that an area is not placed as out of scope in the scope of application.

### 4.4. Measurement and verification methods

Questions (how to measure):

- From which record, test, or review is the value taken? Does that record remain now?
- How is a case handled for which the time of the starting point or end point does not remain (left out of pass or fail, or regarded as not satisfied)?
- For values that cannot be measured until operation starts, what is checked before acceptance (a drill, a rehearsal, or a short trial)? Is that result regarded as a pass, or is only the ability to measure checked?
- If it is measured both before acceptance and during operation, is the aggregation period the same? If not, did you also write each period in the list of requirements?

Questions (number of times and aggregation):

- How many times is it measured? When it is measured more than once, does it pass if all of the runs satisfy the criterion, or is it decided by the worst run, a percentile, or the average?
- If it is decided by a percentile, is it calculated for each run, or by combining the values of all runs? Are there enough values (with fewer than 20 values, P95 is the same as the slowest one)?
- If people are the test participants, how many are there for each attribute? Must all of them satisfy it, how many out of how many, or the average? How many times does 1 person try?

Questions (conditions and assessment):

- Are the environment, the number of data items, and the load applied at the same time the same as the premises in the scope of application? If not, how are the values converted?
- When is pass or fail decided? In the separate volumes with a column for who judges, is it clear who decides by a Role code in the member definitions, and not by a job title or an agent? For reliability and security and safety, has the verification destination been decided? For availability, has the record destination been decided?
- When the requirement is not met, what is recorded, and where? Who decides whether to take corrective action or to revise the criterion? What occurrence leads to a revision of the criterion?

Tips:

- Do not copy the value of the criterion; write “within the criterion”. Then, even if only the list of requirements is corrected, no old value remains on the measurement side.
- Hide the row of the measurement first, and try to say how pass or fail is decided from the list of requirements alone. If the answer differs from the row of the measurement, the aggregation period or the aggregation is missing from the list of requirements.
- A mismatch such as “monthly” in the list of requirements and “per failure” in the measurement means that the targets of the values differ. Go back to the business impact, and decide which one you want to promise.

### 4.5. Exception management (security and safety only)

Questions:

- Which requirements cannot be satisfied by the deadline? Why can they not be satisfied now?
- What is done instead in the meantime? Until when? Who approved it?
- How is it handled when the deadline has passed? During the exception, what is counted in the measurement of that requirement?

Tips:

- Make the columns `Exception ID` (`nfr-sec-ex-001`) / `Target requirement` / `Reason` / `Compensating control` / `Deadline` / `Approver`, and gather exceptions in this table without scattering them in the notes of the requirements. Write “None” if there are none.
- For the measurement during an exception, write in the row of the same requirement in “Measurement and verification methods” whether it is checked against the value of the compensating control or left out of the assessment. If you do not write it, the requirement always fails during the period of the exception.

### 4.6. Links to related documents

Questions:

- If a criterion value in this document is changed, which value in which document becomes outdated?
- Did you list those that apply among the overall entry point (`nfr-index`), the acceptance criteria (`sac-*`), the contract list (the rows of “Quality of service” in `cbt-contracts`), the operations policies and procedures (`opd-*` and `opr-*`), the separate volumes that share a boundary, and the `decision` items in the register that decided the values? For usability, did you list the screen specifications (`uis-*`)?

Tips:

- Make a table of type, document ID, and purpose, and include the requirement IDs in the purpose, as in “pass or fail assessment of `nfr-perf-001`”.
- If the same value is also written in another document, decide which one is the authoritative source, and hand over that the other is to be corrected to a reference to the requirement ID.
- For a document that does not exist yet, place the document ID enclosed in backticks.

### 4.7. Values that have not been decided

For availability and performance, gather them in the section “Unresolved matters”; for the other separate volumes, write them in the notes of the list of requirements.

Questions:

- Is it the value, a premise, or the means of measurement that has not been decided?
- Until it is decided, how is that requirement assessed? Is it assessed with an interim value, or only recorded and not assessed?
- After which occurrence is it decided, and by whom? When it is decided, which requirement IDs are corrected?

Tips:

- Do not write a value without a basis as a settled criterion. Place `_UNDECIDED_` in the criterion, and if an interim value is used, add `_ASSUMPTION_` to it and write it alongside.
- Write when it is decided as an occurrence that can be recognized from outside, such as “when the actual results of the first month of the trial are available”. In the section “Unresolved matters”, do not add a column; include it in the sentence of the interim handling.
- Write who decides and when in the form “Decided by: `PO`; decided when: the actual results of the first month of the trial are available”. When they are common to the markers in the same section, write them once in a paragraph of the section. Follow “Context markers” in the [[specdojo:document-metadata-standard|Document Metadata Standard]] for how to write them.

## 5. Going deeper

If the requirements feel shallow, check them one row at a time in the following order.

1. Say who and which business operations are in trouble on a day on which that requirement was not met. If you cannot, remove the requirement or go back to “Overview (target and purpose)”.
2. Try calculating the value of next month with made-up records. Try 3 cases, with a count of 0, 1, and many, and find cases in which it cannot be calculated or pass or fail is split.
3. Look for words for which another person counting the same records is likely to give a different answer (“failure”, “success”, “detection”, and “completion”), and add the starting point or what is counted.
4. Suppose that the measurement was performed 2 or more times and missed the criterion only once, and say whether it is a pass or a fail. If you cannot, add how the results are aggregated.
5. Suppose that one value was changed, and trace the documents to correct from the navigation links. If there is a document that cannot be traced, add it to the navigation links.

## 6. Good and bad examples

| Viewpoint                                | Good example                                                                                                                                                                                                                        | Bad example                                                                                                                 |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Business impact                          | “When the acceptance of reservations stops, people are taken up with answering telephone calls, and waiting at the counter gets longer”                                                                                             | “Operate the system stably”                                                                                                 |
| Periods in which the denominator is 0    | “The rate of failed nightly backups that could be taken again on the same day. A month with 0 failures is left out of pass or fail as not applicable, and it is kept in the record of the monthly inspection that the number was 0” | “Reacquisition rate: 100% per month” (a month without failures cannot be calculated)                                        |
| How retries are counted                  | “A day on which a backup was taken again and succeeded is not counted as a day of success. Taking it again is covered by another requirement”                                                                                       | “Success rate: 95% or more” (whether a day of reacquisition is counted differs by person)                                   |
| Starting point of the time               | “From the earlier of the time the monitoring notification was received and the time a user made contact, to the time the range of the cause was written in the incident record”                                                     | “Within 30 minutes from the occurrence of the failure to isolation” (the time of occurrence does not remain in the records) |
| Assessment over multiple runs            | “Apply a 30-minute load 3 times, and pass if the P95 of every run is within the criterion”                                                                                                                                          | “Measure 3 times and check P95” (pass or fail is not determined when 1 run misses it)                                       |
| Test participants                        | “5 counter staff with no experience of the system each perform it once, and it passes if 4 or more finish without assistance”                                                                                                       | “Have several users try it, and they can mostly complete it”                                                                |
| Consistency of criterion and measurement | For the requirement “within 30 minutes for each failure (assessed per failure)”, the measurement “calculate the difference for each failure, and fail if even 1 exceeds it”                                                         | For the requirement “within 30 minutes for each failure”, the measurement “calculate the monthly average”                   |
| Values that have not been decided        | “_UNDECIDED_: within ○○ seconds. Until it is decided, the value is only recorded and not assessed. Decided by: `PO`; decided when: the actual results of the first month of the trial are available”                                | “Within 3 seconds” (it looks like a settled value although there is no basis)                                               |
| Sharing of values                        | “The recovery time follows `nfr-avl-002`”                                                                                                                                                                                           | Writing “within 60 minutes” in both availability and maintainability                                                        |

## 7. Viewpoints

| Viewpoint                       | What to check                                                                                                                                                                                                                             |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| From impact to requirements     | Whether there is a requirement for each business impact in the overview, and no requirement without a business impact                                                                                                                     |
| Boundaries of the volumes       | Whether requirements that should be written in another separate volume are mixed in, and whether the same requirement is written in 2 separate volumes                                                                                    |
| Premises decided first          | Whether the denominators, starting points, loads, and test participants of the requirements are determined from the scope of application and premises                                                                                     |
| Whether it can be calculated    | Whether the numerators and denominators of rates and averages are defined, and the handling of periods in which the denominator is 0 and of retries and reacquisitions can be read                                                        |
| Definition of times             | Whether the records of the starting point and end point are determined uniquely for each time indicator                                                                                                                                   |
| Assessment over multiple runs   | Whether requirements measured multiple times or with multiple people state which of all runs, a percentile, and the average decides                                                                                                       |
| Consistency with the criterion  | Whether the target, unit, period, and aggregation are the same in the criteria of the list of requirements and in the measurement and verification methods                                                                                |
| Handling of what is undecided   | Whether each value that has not been decided has the interim assessment, who decides, when it is decided, and the requirement IDs to correct                                                                                              |
| Delegation and what is affected | Whether the means and procedures are left to the design and operations documents, the documents that hold the same values are connected by reference, and what to correct when a value is changed can be traced from the navigation links |

## 8. Final checks

- The names and order of the sections are the same as the row of that separate volume in “Sections and tables of each separate volume”.
- The requirement IDs correspond without excess or omission between the list of requirements and “Measurement and verification methods”.
- “Sufficient”, “appropriate”, “promptly”, “in principle”, and “periodically” do not remain in the criteria and measurements.
- For every indicator that is a rate or an average, you can say pass or fail with the count set to 0.
- `_ASSUMPTION_` or `_UNDECIDED_` is added to numbers without a basis, and it is clear who decides and when.
- For security and safety, “Exception management” has a table or “None”, and for availability and performance, there is “Unresolved matters” only when there are values that have not been decided.
