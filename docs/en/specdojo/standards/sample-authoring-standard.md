---
specdojo:
  id: specdojo:sample-authoring-standard
  type: standard
  status: draft
  translated_from:
    locale: ja
    source_hash: aac9dc9ff1dfe2f3c90a9db6c7359898c5aab3f6f0d1f4b3b0cd34b3e4d09bea
    date: "2027-01-02"
---

# Sample Authoring Standard

This standard defines the structure, writing rules, prohibited content, and maintenance rules that each `*-sample.(md|yaml|json)` directly under `docs/ja/specdojo/samples/` and under `docs/ja/specdojo/samples/<authority>/` must follow. For the Frontmatter (metadata), it covers only the points specific to samples.

## 1. Scope of application

- Target: All `*-sample.(md|yaml|json)` directly under `docs/ja/specdojo/samples/` and under `docs/ja/specdojo/samples/<authority>/`
- Out of scope: `job-sequence.yaml`, the example of a Job definition. It has no corresponding rulebook, and it is copied and used as is as a definition whose `id` and file name must be the same, so place it in the same location without `-sample`. Do not place any other out-of-scope file there
- Purpose: Unify the structure and writing quality of samples, and provide minimal completed examples from which readers can check the level of detail, the writing style, and how to write tables
- Primary basis: The corresponding rulebook directly under `docs/ja/specdojo/rulebooks/` or under `docs/ja/specdojo/rulebooks/<authority>/`. When `template` in the Frontmatter of the rulebook declares a full ID, also use that template as the authoritative source for the skeleton of the heading order, tables, and entry fields
- Authoritative source for the Frontmatter conventions: [document-metadata-standard.md](document-metadata-standard.md)
- File name and ID rules: `local-id of kata documents` in the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]]

## 2. Purpose of the set of samples

A sample is a format example of an individual document, and at the same time part of a series of completed examples that show, on the theme of a single project, how the deliverables of needs, design, implementation, testing, and operation connect.

- Present a minimal example that satisfies the required elements of the rulebook, and turn abstract conventions into concrete descriptions.
- Share the background, terms, characters, constraints, and numerical targets across several samples, so that readers can see the traceability between deliverables.
- Use a small theme that is easy to understand, so that readers can learn the differences in the role and level of detail of each document type.
- Do not add functions or characters that are not used to explain the required items of the corresponding rulebook or an optional section that was adopted.

A sample is not a record of a real project. The values in it include assumptions made for learning and illustration, but when the same assumption is used in several documents, keep its value and meaning consistent.

## 3. Shared sample context

### 3.1. Background of the story

The main character is Sota Sanno, a sixth-grade elementary school student who attends CoderDojo. At Kinuya Candy Shop, run by his grandmother Kinu Sanno, problems with sales records, inventory checks, and so on have increased because of the forgetfulness that comes with age. Sota therefore decides to create a system that supports his grandmother and the running of the shop.

This shared scenario covers solving the problems of the candy shop, and the process in which Sota learns system development with advice from the people around him. In the samples of business deliverables, do not bring story-like expressions to the front; describe only the necessary background, stakeholders, and basis for decisions, as a business document.

### 3.2. Project overview

The project name is “Building the Kinuya Candy Shop Sales Management System”. Kinuya Candy Shop, long loved by the children of the neighborhood, relies on a notebook and the shop owner's memory for its sales records, inventory management, and management of the sales on credit of its regular customers.

The main problems are as follows.

- Stockouts of popular products are increasing.
- The timing and quantity of purchasing depend on intuition, which causes excesses and shortages of inventory.
- The management of regular customers' sales on credit is vague, which causes missed entries and takes effort to check balances.
- When someone other than the shop owner does the shopkeeping, that person cannot check the state of sales, inventory, and sales on credit by the same procedure.

### 3.3. Purpose and necessity

- Manage candy sales, inventory, customer information, and outstanding credit balances simply in one place.
- Provide screens and an operation flow that the shop owner can use alone without strain.
- Make it possible for family members to handle sales and inventory checks by the same procedure when they do the shopkeeping.
- Create a state in which the shop can keep running without depending only on the experience and memory of the shop owner.
- In the initial release, make daily recording stable, and accumulate the base data for later purchasing improvement and analysis.

### 3.4. Expected benefits

| Viewpoint                | Initial target                                                    | How to measure                                                          |
| ------------------------ | ----------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Reducing stockouts       | Reduce the monthly number of stockouts of popular products by 50% | Decide the target products, and record stockouts daily                  |
| Optimizing inventory     | Reduce the annual amount of wasted inventory by 20%               | Total up disposal, markdowns, and long-stagnant stock monthly           |
| Managing sales on credit | An outstanding credit balance can be checked within 1 minute      | Measure the time from the customer search to the balance check          |
| Continued operation      | Keep recording on 90% or more of business days                    | Check daily whether sales, inventory, and sales on credit were recorded |

The numbers are initial hypotheses used across the set of samples. Make the measurement period and the assessment conditions concrete according to the purpose of the deliverable, but when you change a number to a different value, also make the related samples consistent at the same time.

### 3.5. Premises

- For the time being, the system is operated in a single shop, and expansion to several shops is out of scope.
- The device used in the shop is assumed to be one tablet.
- How the shop is operated is not greatly changed, and operations close to the current sales procedure are given priority.
- The initial release covers over-the-counter sales, inventory, and the management of sales on credit; e-commerce, full-scale accounting, and system integration with suppliers are out of scope.
- The shop owner makes the final business decisions, and the system supports recording and checking.
- State undecided matters, such as the release schedule, the cost limit, and operation while offline, explicitly in the target deliverable as `_UNDECIDED_:` or `_ASSUMPTION_:`. For how to add who decides and when, follow “Context markers” in the [[specdojo:document-metadata-standard|Document Metadata Standard]].

### 3.6. Shared characters

| Name             | Age | Gender | Role in samples                | Description of the role                                                                                                       | nickname                     | Description of the person                                                                                                      |
| ---------------- | --- | ------ | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Sota Sanno       | 12  | Male   | Developer                      | Is in charge of the design, implementation, and operation checks for realizing the requirements                               | `developer`                  | The main character. A sixth-grade boy genius. Is good at programming and attends CoderDojo                                     |
| Kinu Sanno       | 75  | Female | Shop representative            | Is responsible for the purpose, priorities, business requirements, and final decisions of the project                         | `shop-owner`                 | Sota's grandmother. The owner of Kinuya Candy Shop. Is very forgetful but kind                                                 |
| Susumu Donomae   | 32  | Male   | Technical mentor               | Advises on the design and implementation policy, and supports technical decisions and problem solving                         | `technical-mentor`           | A mentor at CoderDojo. Is Sota's teacher and his adviser on design and development                                             |
| Mai Odorikawa    | 12  | Female | User representative            | Gives opinions on ease of operation, understandability, and acceptance criteria for the people who use the system in the shop | `user-representative`        | Sota's childhood friend. Is good at dancing, and is a regular at the candy shop who supports Sota                              |
| Rena Kaneda      | 12  | Female | Customer representative        | Provides viewpoints on the service, checkout, and management of sales on credit that a customer expects                       | `customer-representative`    | Sota's friend from elementary school. A daughter of a wealthy family who is, in fact, a regular at the candy shop              |
| Daichi Goriki    | 12  | Male   | Contributor of risk viewpoints | Provides viewpoints on risks such as operation mistakes, misuse, and unexpected behavior                                      | `risk-reviewer`              | Sota's classmate. Loves pranks and looks rough, but gets lonely easily                                                         |
| Hayato Kazama    | 12  | Male   | Peer reviewer                  | Checks deliverables and the implementation from a third party's viewpoint, and presents improvements and competing proposals  | `peer-reviewer`              | Sota's classmate. Sees Sota as a rival, but secretly respects him                                                              |
| Nao Aoba         | 55  | Male   | Representative of local shops  | Provides opinions on sales and inventory work from experience of running a small shop                                         | `local-shop-owner`           | The owner of the greengrocer Aoba Seika. Is cheerful and caring, and often helps with the activities of the Sanno family       |
| Chikara Nikuyama | 50  | Male   | Local supporter                | Gives practical support, such as work in the shop, preparation for introduction, and coordination with the community          | `community-supporter`        | The owner of the butcher shop Nikuyama Seinikuten. Is big-hearted and strong. A regular of the Sanno family and the candy shop |
| Tetsuko Kanamori | 60  | Female | Shop operations advisor        | Advises from the viewpoints of shop operation, handoff, response to failures, and continued operation                         | `operations-advisor`         | The owner of the hardware store Kanamori Kanamonoten. Is reliable and caring, and supports the Sanno family                    |
| Sakura Haruno    | 24  | Female | Family user representative     | Provides viewpoints on shopkeeping by family members and on ways of use that are easy even for children to understand         | `family-user-representative` | Sota's cousin. A nursery teacher with a cheerful and kind personality, loved by children                                       |

Manage the names of people only in this ledger of shared characters and in story documents (e.g. [[specdojo:needs-to-implementation-philosophy|Needs to Implementation Philosophy]]), and do not write them in the body, tables, or IDs of the samples directly under `docs/ja/specdojo/samples/` or under `docs/ja/specdojo/samples/<authority>/`. In each sample, describe only the people related to the target deliverable, identifying them in the following ways.

- In the body, display names in tables, and stakeholder names, use role names such as “Shop representative”, “Developer”, and “User representative”.
- For an item that needs a stable identifier of a Member or an executing party, use the role-based `nickname` defined in the table.
- For an item that represents a responsibility, such as `owner` in the schedule, the RACI, and the responsibility for approval, use a Role code such as `PO` / `BA` / `ARC` / `DEV` / `QE`.
- Do not use a nickname made by altering a person's name, initials, or a pet name. Make a nickname a role-based name whose meaning does not change even when the person is replaced.
- Follow the distinction between Role / Member / Task owner in [people-and-organization-definition-standard.md](people-and-organization-definition-standard.md) for whether to use the role name, the nickname, or the Role code.

## 4. Output format and naming

- Use `<prefix>-sample.md` / `<prefix>-sample.yaml` / `<prefix>-sample.json` as the file name, matching `target_format` of the corresponding rulebook.
- For the file names and IDs of samples that create a series of documents on one theme, follow `IDs when creating a series of documents on one theme` in the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]].
- When `target_format` is not written, treat markdown as the target.
- Satisfy `Required fields of deliverables` in the [[specdojo:document-metadata-standard|Document Metadata Standard]], and make `type` the type of the deliverable that the sample serves as an example of. Show that it is a sample by `-sample` in the `id` and the file name.
- For Markdown, place the Frontmatter at the beginning, and use only one H1 in the file.
- For YAML / JSON, satisfy the leading metadata fields, root keys, and required keys defined by the corresponding rulebook.

## 5. Principles of structure

- Follow `Content requirements` of the corresponding rulebook for the required sections and tables. In a family that declares a template, match the heading order and the form of the tables to the template. Do not create a section structure of the sample's own.
- Start Markdown headings from `##`, number sections consecutively from 1, and add `.` at the end.
- Place all required sections, and include an optional section only when it helps understanding as a completed example.

## 6. Writing guidance

- Keep terms consistent with the rulebook being referred to, and do not bring in naming variations.
- Keep the business context consistent with `Shared sample context`. When a premise is lacking, make a reasonable assumption in the same context, and reflect in this standard any assumption that affects several documents.
- Do not write in the body the assignment of roles that create, check, or approve the document (e.g. “ARC is in charge of the structure proposal, and BA checks it”), or progress such as the range of approval, reservations, and sending back. Track approvals and reservations in the register ticket. This rule does not apply when the document deals with roles as its content, such as the RACI, the team structure, user contact points, and who is in charge of business operations.
- Do not stop at ambiguous words such as “appropriately” and “sufficiently”; write descriptions that readers can assess.
- Write a link when the file exists, and put the name in backticks as a placeholder when it does not.
- Before a mapping table, write in one sentence what the table maps to what; before a check-and-accept table, write in one sentence what is checked and what must be satisfied for acceptance. Tell which tables fall under these with `Tables that need one sentence before them`. This is not required for other tables.
- Use words for the column names and viewpoints of a table with which readers do not have to guess the content. Do not use the terms of a neighboring specification as headings as they are.

### 6.1. Tables that need one sentence before them

Only the following two kinds are covered. Tell them apart by what readers learn from each row of the table, not by the names of the subsection or the columns.

| Kind                   | How to tell                                                                                                                                                                                                  | Examples of tables that fall under it                                                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mapping table          | Each row links two or more things that were decided separately, and shows which corresponds to which                                                                                                         | Statuses of a neighboring specification and storage locations, business events and individual specifications, verification targets and requirements               |
| Check-and-accept table | Each row names something to check, and the results decide whether to pass, accept, or finalize. A table falls under this whether the pass criteria are in its columns, in another table, or in the body text | Acceptance criteria, assessment methods of scenarios, verification and acceptance viewpoints, measurement and verification methods of non-functional requirements |

The following tables do not fall under these.

- Lists of items with explanations (such as inputs, outputs, data, undecided matters, and lists of documents with their references)
- Tables that decide the requirements or rules themselves, and examples of applying a rule
- Tables that arrange work in the order of steps or time. Even with a column of completion conditions, a table does not fall under these if it only shows whether the work has ended
- Tables in the samples of documents that a `specdojo` command generates. Do not add a sentence, because the generated form is itself the model

Place the sentence in the paragraph directly before the table. When tables of the same kind continue in each subsection, the sentence may be written only once at the beginning of the parent section.

### 6.2. Examples of the sentence before a table and of column names

- Good example (mapping table): “The neighboring specifications define the records and the statuses of products, and this document decides only where to place them. The following table shows in which storage location of this document each record and status of the neighboring specifications is found.” The column names are “What that specification decides” and “Correspondence with the storage locations of this document”.
- Good example (check table): “Check that the storage locations in this document and the decisions on whether something may be deleted do not conflict with the neighboring specifications and can be used in actual situations. Perform the following steps before finalization, and the document may be finalized once all pass criteria are met.” The column name for the viewpoints is “What to confirm”, and each row is written as a sentence, such as “Every record and status has a place to be stored”.
- Bad example: There is no explanation before the table, and readers have to guess what the table is for and what is to be accepted, because the subsection names are “Mapping table” and “Verification”, and the column names for the viewpoints are words such as “Coverage” and “Management unit, authoritative source category, and responsibility for updates”.

## 7. Enriching the content (preventing thin documents)

- In each required section, fill in all the concrete items that the corresponding rulebook requires.
- In a section that requires a table, show at least one row of a real example with the columns filled in.
- In a section that covers numbers and indicators, make it possible for readers to tell the measurement method and the premises of the assessment.

## 8. Prohibited content

The rules on headings and section numbers are shown in `Principles of structure`, those on the names of people in `Shared characters`, and those on the business context, the description of roles and approval, and links in `Writing guidance`.

| Prohibited content                                                                                                         | Reason                                                                                                   |
| -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Copying the body of a rulebook as it is                                                                                    | It causes duplicate maintenance of the conventions, and does not serve as a completed example either     |
| Writing implementation-dependent details (full SQL, concrete class names, and detailed API design) in the body of a sample | The model of how to write the deliverable and the implementation get mixed, which makes maintenance hard |
| Including descriptions that violate the prohibited content of the corresponding rulebook                                   | The same violation spreads to deliverables created by referring to the model                             |

## 9. Maintenance rules

- When `Content requirements` of the corresponding rulebook or the skeleton of the template change, update the section structure and required tables of the sample to follow them.
- When `Shared sample context` is updated, check the consistency with the related existing samples.
- When you add or rename a sample, update the `sample` declaration in the Frontmatter of the corresponding rulebook (follow `Frontmatter conventions` in the [[specdojo:rulebook-authoring-standard|Rulebook Authoring Standard]] for how to write it). Also declare the samples that create a series of documents on one theme, and list them after the default example in the `sample` array.
- After creating or changing a sample, follow `Validation` in the [[specdojo:document-metadata-standard|Document Metadata Standard]] and run the checks for the format (Markdown, YAML, or JSON).
- Align tables with the `SpecDojo: Format Markdown Table` command as necessary.
