---
specdojo:
  id: specdojo:specdojo-philosophy
  type: philosophy
  status: draft
  supersedes:
    - documentation-philosophy
  translated_from:
    locale: ja
    source_hash: 991149da66c8af6e0ebd32f52d0db56fbda462331095630aadcf7a8e2d4ff149
    date: "2026-12-26"
---

# SpecDojo Philosophy

This document presents comprehension debt, which is the central problem that SpecDojo solves, and the answer to it, together with the definition of Continuous Specification Engineering (CSpE), the field that SpecDojo practices. It is the authoritative source for the definitions of comprehension debt and CSpE, and of the terms kata, application of kata, Waza, and Ryu. It also presents the basic policies (Docs as Code / Kata, Waza, and Ryu / Human & AI Readability), the relationship of the three concepts in the dojo metaphor, and the principles of design and operation for applying them to structured documentation. This document is not normative (must); it covers the design reasons behind the conventions and the principles for decisions. Each guide is the authoritative source for policies specific to execution and agents, and each standard is the authoritative source for conventions that can be judged as met or not met.

**Audience**

- Users who design and maintain the documentation system of SpecDojo, and authors of standards, rulebooks, and guides

**What you will learn from this document**

- The definition and symptoms of comprehension debt, SpecDojo's answer, and how it relates to CSpE, Kata, Waza, Ryu, and Sustainable Participation
- The defining statement of CSpE, its relationship to similar concepts, and how to write its name and abbreviation
- The definitions of the terms kata, application of kata, Waza, and Ryu
- The basic policies, the reasons for separating Kata, Waza, and Ryu and connecting them, and the design reasons and decision criteria for authoritative sources, structure, metadata, conventions and settings, and traceability

**What to read next**

- See the [Documentation Structure Guide](../guides/docs-structure-guide.md) for the classification and location of documents, and the [Document Metadata Standard](../standards/document-metadata-standard.md) for the rules on metadata.
- See the [[specdojo:kata-guide|Kata Guide]], the [[specdojo:waza-guide|Waza Guide]], and the [[specdojo:ryu-guide|Ryu Guide]] for how to use Kata, Waza, and Ryu respectively.

## 1. The problem SpecDojo solves: comprehension debt

### 1.1. What is comprehension debt?

**Comprehension debt** is a state in which future understanding, change, and handoff take extra effort because the background, intent, and premises of what was built or decided were not sufficiently shared, recorded, or updated. SpecDojo treats it as the central problem to solve.

The problem is not a lack of documents. It is that the link between the history of decisions and the deliverables is lost. Even with many documents, the debt does not decrease if you cannot trace which decision led to which deliverable.

What can be recovered from code and deliverables is mainly “what it does”. The “why”, such as the difficulties of the affected people, the reasons for the design, and the decisions on what to leave out of scope, cannot be recovered. When AI fills in the “why” plausibly, the result is a specification that people only think they understand, and the debt becomes even harder to see.

### 1.2. Symptoms of comprehension debt

| Symptom                                             | What is happening                                                                                                       |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Nobody knows why it was decided                     | The options and the reasons for the decision are buried in meetings and chats                                           |
| Nobody knows which specification is correct         | Documents, implementation, and operation drift apart little by little, and nobody can decide which one is authoritative |
| Work does not move forward without a certain person | Knowledge is concentrated in individuals, and people investigate from scratch at every handoff                          |
| Nobody can explain what AI built                    | Deliverables increase, but what was checked and what was adopted cannot be traced                                       |

### 1.3. Building fast alone leaves nothing for the future

If you ask AI, both code and documents take shape faster than before. However, building fast and keeping things understandable are different matters. The faster AI builds deliverables, the faster the parts whose reasons are unknown also accumulate.

What is needed is not to increase the volume of documents, but to make it possible to trace later what was aimed for, why it was decided, what was built, and how it was checked.

### 1.4. SpecDojo's answer: record, give it form, and keep sharpening it

SpecDojo expresses its answer for not increasing comprehension debt in the following 3 stages.

| Stage           | Meaning                                                                                                                                                                    |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Record          | Leave observations, questions, decisions, and work in the register, one by one, together with their reasons and done criteria                                              |
| Give it form    | Link register items to deliverables such as needs, specifications, designs, and implementation, and give them a form in which plans, executions, and results can be traced |
| Keep sharpening | Check the deliverables, record the decisions and results, and connect points for improvement to the next work                                                              |

Not finishing these 3 stages once but keeping them going during operation as well is the practice of CSpE, the field that SpecDojo practices. `The field: Continuous Specification Engineering` is the authoritative source for the definition and abbreviation of CSpE. See the [[specdojo:needs-to-implementation-philosophy|Needs to Implementation Philosophy]] for the relationship with each concept from needs to implementation.

For deliverables in which debt has already accumulated, recover understanding in the following 4 stages, following the Kata. See `Comprehension debt and kata` in the [[specdojo:civic-tech-starter-guide|Civic Tech Starter Guide]] for how to proceed in each stage.

| Stage                  | Content                                                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Reconstruction         | Following the Kata, write specifications and requirements from existing code and records                          |
| Verification status    | Show the parts of that content that have been checked against evidence separately from the parts that are guesses |
| Finalization by people | Affected people or people with experience check the guesses and finalize them                                     |
| Recording              | From then on, leave each “why” in the register, so that it is not lost in the first place                         |

### 1.5. Relationship with each concept

| Concept                   | Role it plays against comprehension debt                                                                                                                                                                                                            |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CSpE                      | Does not finish “record, give it form, and keep sharpening it” in one pass, but keeps understanding maintained in line with changes                                                                                                                 |
| Kata (form)               | Holds the basis for what to leave and in what form. People and AI who come later can trace the content from the same place, and reconstruct it, without asking those who came before                                                                |
| Waza (technique)          | Records registration, execution, and evaluation, and leaves decisions, plans, and results linked to the deliverables                                                                                                                                |
| Ryu (approach)            | Decides how closely to follow the kata according to their readiness, and keeps recording going even when the kata are not yet in place                                                                                                              |
| Sustainable Participation | Counts people's time and the burden of continuing as costs too, and chooses only the documents that are needed. This is because trying to make people write everything, so that the work cannot be sustained, is also a cause of comprehension debt |

The details of Kata, Waza, and Ryu are covered in `The dojo metaphor: Kata, Waza, and Ryu`. Sustainable Participation is one of SpecDojo's principles for decisions, and `Do not require every kata` in the [[specdojo:civic-tech-starter-guide|Civic Tech Starter Guide]] shows how to use it.

### 1.6. Relationship to similar terms

There are other terms for the loss of understanding and intent in development that uses AI. They relate to comprehension debt in SpecDojo as follows.

| Term           | Meaning in the source                                                                                                              | Relationship with comprehension debt                                                                                             |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Cognitive debt | Osmani gives it as another name for comprehension debt. Storey describes it as “the erosion of shared understanding across a team” | A similar term that refers to almost the same problem                                                                            |
| Intent debt    | Storey describes it as “the absence of externalized rationale that developers and AI agents need to work safely with code”         | Included in comprehension debt. SpecDojo also treats not recording the reasons and intent behind decisions as comprehension debt |

Osmani describes comprehension debt as “the growing gap between how much code exists in your system and how much of it any human being genuinely understands”. Comprehension debt in SpecDojo covers not only the understanding of code but also the recording of the background, intent, and assumptions of what was decided. This is because, even if the people who are here now understand, people and AI who come later cannot trace the reasons unless they are recorded.

The sources are the following 2. The descriptions by Storey are based on the abstract of the paper.

- Addy Osmani, “Comprehension Debt - the hidden cost of AI generated code” (2026): <https://addyosmani.com/blog/comprehension-debt/>
- Margaret-Anne Storey, “From Technical Debt to Cognitive and Intent Debt: Rethinking Software Health in the Age of AI” (2026): <https://arxiv.org/abs/2603.22106>

### 1.7. Typical mistakes

| Mistake                                                                     | What happens                                                                                                               | Decision criterion                                                                                                    |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Thinking that increasing the volume of documents reduces comprehension debt | The burden of writing grows and cannot be sustained, and the links between decisions and deliverables are not left         | Judge not by volume but by whether you can trace what was aimed for, why it was decided, and how it was checked       |
| Treating a “why” recovered from code or from guesses by AI as a fact        | Specifications that people only think they understand get mixed into the authoritative source, and the debt is hard to see | Separate content that has not been checked against evidence by its verification status, and have a person finalize it |
| Writing a specification once and leaving it at that                         | At every change, documents, implementation, and operation drift apart, and nobody knows which specification is correct     | Keep the relationships intact in line with changes (CSpE)                                                             |

## 2. The field: Continuous Specification Engineering

The field that SpecDojo advocates and practices is Continuous Specification Engineering (CSpE). Its official name is the English “Continuous Specification Engineering”; `継続的仕様工学` is its Japanese name, and `Spec道` (Spec-Dō, the way of specification) is its nickname. SpecDojo is a dojo for practicing this field. This section is the authoritative source for the definition of the field. The README, the [[specdojo:specdojo-overview-guide|Overview Guide]], and the landing page refer to this section when they describe the positioning.

### 2.1. Definition

- Japanese: `継続的仕様工学（Continuous Specification Engineering; CSpE）は、プロダクトの構築と運用に必要な要求・要件・仕様・設計を、相互に参照できる成果物の体系として整え、判断とその理由を記録し、型に沿って作成して評定で品質を確かめ、運用の間も変更に合わせて保ち続ける分野である。`
- English: Continuous Specification Engineering is the field of organizing the needs, requirements, specifications, and designs that a product requires as a system of interlinked deliverables, recording decisions and their rationale, authoring them with shared kata and verifying their quality through grading, and keeping them current throughout operation.

“Specification” in the name may sound as if it refers only to specification documents, but the scope is the four elements given in the defining statement (the system of deliverables, the recording of decisions, kata and grading, and maintenance during operation). “Continuous” expresses not finishing after writing once, but continuing to sharpen during operation as well.

### 2.2. Relationship to similar concepts

| Concept                             | What it mainly covers                                                                                                                | Relationship with CSpE                                                                                                                                                                                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SDD (spec-driven development)       | Starting from the specification for each change, AI agents create the design, tasks, and code                                        | CSpE is upstream of it. CSpE prepares the system of specifications and designs that SDD takes as input, and also covers the recording of decisions, grading, and maintenance during operation. It is used together with SDD tools, not as a replacement for them         |
| Docs as Code                        | A method of keeping documents in Git and managing them with the same discipline as code (review, generation, and machine validation) | CSpE adopts it as a method (one of the `Basic policies`). Docs as Code is a way of managing; what to write, which kata to create it with, and how to grade it are covered by this field                                                                                  |
| Continuous Requirements Engineering | A research field that continuously elicits and revises requirements during both development and operation                            | CSpE shares the idea of “keeping continuously”. It differs in that it does not limit the target to requirements but widens it to specifications, designs, records of decisions, and project management deliverables, and in that it checks quality with kata and grading |

### 2.3. How to write the name and abbreviation

The official abbreviation is CSpE. It is pronounced “see-spec-ee” (`シー・スペック・イー` in Japanese). In a Japanese document, write `継続的仕様工学（Continuous Specification Engineering; CSpE）` at the first occurrence, and CSpE from the second occurrence on. Keep the nickname in Japanese as `Spec道`.

- CSE, CSEng, and ConSE were avoided because they can be confused with Computer Science and Engineering and with Continuous Software Engineering.
- With “Sp” in it, CSpE can be read as the field of Specification.

## 3. Basic policies

SpecDojo has the following 3 basic policies. So as not to increase comprehension debt, they aim for documentation that is “managed with the same discipline as code, created following kata, and readable by both people and AI”.

- **Docs as Code**: Keep the authoritative source in Git, and manage it with the same discipline as code through structure, a single authoritative source, generation, and machine validation.
- **Kata, Waza, and Ryu (form, technique, and approach)**: Prepare how deliverables are made as Kata (forms), and apply rulebook / recipe / sample / template in the exec plan; plan, execute, and verify with Waza (technique: the `specdojo` CLI); and choose with Ryu (approach: `approach`) how to proceed according to the readiness of the kata and the purpose.
- **Human & AI Readability**: Use a structure in which people can understand the reasons for decisions, and AI and tools can parse, generate, and validate.

The principles and decision criteria for applying each policy to structured documentation are gathered in `Principles for designing and operating documentation`. The reasons for separating Kata, Waza, and Ryu and connecting them are shown in `The dojo metaphor: Kata, Waza, and Ryu`, and each guide is the authoritative source for the details of each of the three.

## 4. The dojo metaphor: Kata, Waza, and Ryu

SpecDojo likens the way deliverables are made to the structure in which skills are acquired in a dojo, and treats the three concepts involved separately. The relationship is: learn the forms (Kata), carry out the work with techniques (Waza), and choose how to proceed as a school of practice (Ryu). The three names are nicknames and classifications for explanation, and do not change the command names of the CLI, the values of `approach`, or the field names of the frontmatter.

What is distinctive about SpecDojo is that it maintains these three as separate authoritative sources while connecting them mechanically. By not mixing the basis for content (Kata), the means of carrying out the work (Waza), and the decision on how closely to follow the basis (Ryu), work does not stop even when the kata are not yet in place, and as the kata mature, the quality of the work rises with the same mechanism.

### 4.1. The three concepts and their roles

This section is the authoritative source for the definitions of the terms kata, application of kata, Waza, and Ryu.

| Term                | Definition                                                                                                                                                                 |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kata                | All of the documents that support how deliverables are made. They consist of the 8 types philosophy / standard / rulebook / recipe / template / sample / guide / reference |
| Application of kata | An exec plan creating a deliverable on the basis of the 4 types rulebook / recipe / sample / template. Do not create another name for these 4 types                        |
| Waza (technique)    | The way of running the planning, execution, state management, and validation of deliverables. register / schedule / routine + Job and the CLI handle it                    |
| Ryu (approach)      | The way of working (`approach`) chosen according to the purpose of the task and the readiness of the kata                                                                  |

The three concepts each answer a different question.

| Concept | Meaning   | Question it answers                                                                                 | What it is in SpecDojo                                                                                                       | Authoritative source                                                                                          |
| ------- | --------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Kata    | Form      | What do you write in this deliverable? How do you create it? What does the finished form look like? | Applying kata: rulebook / recipe / sample / template                                                                         | [Kata Composition Guide](../guides/practice-system-composition-guide.md), [[specdojo:kata-guide\|Kata Guide]] |
| Waza    | Technique | How do you carry out planning, execution, state management, and machine validation?                 | The `specdojo` CLI: catalog / schedule / exec / register / routine / grade and so on                                         | [[specdojo:waza-guide\|Waza Guide]], [CLI Command Reference](../references/command-reference.md)              |
| Ryu     | Approach  | How closely do you follow the kata, according to their readiness and the purpose?                   | `approach`: fully-guided / recipe-guided / freeform, and retrofit / bootstrap / the maintenance family / the finalize family | [[specdojo:ryu-guide\|Ryu Guide]], [Schedule Design Guide](../guides/schedule-design-guide.md)                |

Kata hold the basis for “what to write and how” as documents. Waza does not define the basis itself; it expands the deliverable catalog into the Schedule, tasks, plans, and results, carries out the work, and records and validates the results. Ryu stands between the two, and decides how closely to follow the Kata in the task at hand.

### 4.2. Relationship among the three

The three are not a one-way hierarchy; they circulate as the work is carried out.

```mermaid
flowchart LR
  K["Kata (form)<br/>rulebook / recipe / sample / template"]
  G["Waza: grade<br/>Judge how trustworthy the kata are"]
  R["Ryu (approach)<br/>Derive the approach from purpose and readiness"]
  E["Waza: exec<br/>Create and update deliverables following the plan"]
  D["Deliverables"]
  M["Ryu: maintenance family<br/>Revise the kata from the deliverables"]

  K --> G --> R --> E --> D
  D --> M --> K
```

- `grade`, a Waza, evaluates the content of the Kata, and judges whether they can be trusted as the basis for creation and update.
- Ryu derives the `approach` from the purpose of the task (`approach_rules` of the strategy) and the grade results of the Kata. If the necessary kata are all available and trustworthy, it follows the kata fully; if there is only a recipe, it bases the work on the recipe; and if there are no kata to rely on, it proceeds without being bound by kata.
- `exec`, a Waza, records the derived `approach` in the plan, creates and updates the deliverables following the plan, and leaves the result and evidence.
- As deliverables accumulate, the maintenance family of Ryu revises the Kata from the actual state of the deliverables. Kata are not fixed norms, but something to be developed by going back and forth with the deliverables.

Because of this circulation, you do not need to replace the procedure even when the readiness of the kata changes. With the same Waza, only the decision of the Ryu and the content of the Kata change.

### 4.3. Reasons for separating the three, and decision criteria

| Pair to separate | Reason for separating                                                                                                                                                      | What happens if they are not separated                                                                                                                                                                                                               |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kata and Ryu     | To make whether kata exist and how mature they are independent of the decision on how closely to follow them, so that work can proceed even when the kata are not in place | If following the kata is required uniformly, either the errors of immature kata spread to the deliverables, or work stops until all the kata are available                                                                                           |
| Kata and Waza    | To maintain the basis for content as documents, without making it depend on the implementation or version of the CLI                                                       | The basis is buried in code and settings, and a change of the tool becomes a change of the content conventions. People can no longer read the reasons for the basis                                                                                  |
| Ryu and Waza     | To state the decision on how to proceed explicitly as an `approach`, and record it in the plan so that it can be reproduced and compared                                   | How closely the kata are followed becomes an implicit decision by whoever carries out the work, the way of proceeding is not consistent between people and AI or between last time and this time, and differences in the results cannot be explained |

When you are unsure about a decision, base it on the following.

- Place decisions about whether the content is correct on the Kata side. Do not embed “what should be written” in the CLI.
- Express the decision on how closely to follow the kata as the `approach` of the Ryu, and leave it in the plan. Whoever carries out the work must not widen or narrow the scope of reference on their own.
- When you feel that the kata are insufficient, neither force the kata nor ignore them; revisit the `approach`, or develop the kata themselves with the maintenance family of Ryu.

### 4.4. Typical mistakes

| Mistake                                                                               | What happens                                                                                                                                           | Decision criterion                                                                                                                             |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Mistaking Kata for norms (must)                                                       | Errors in the kata spread to the deliverables as they are. Deliverables that have no kata can no longer be created                                     | `grade` judges how trustworthy the kata are, and the Ryu decides how closely to follow them. The norms are the standards and rulebooks         |
| Thinking that only the template is the Kata                                           | People only fill in the template, and the basis for the section structure (rulebook), the steps (recipe), and the finished form (sample) are missing   | The 4 types used in the application of kata are one set. Each answers a different question                                                     |
| Treating `approach` as a fixed value                                                  | Specifying fully-guided for a deliverable that has no kata makes the execution break down. The approach stays freeform even when the kata have matured | Derive `approach` from the purpose and the readiness. Follow what is generated from the strategy                                               |
| Choosing bootstrap because even one kata is missing                                   | Even unnecessary kata are created all at once, and the number of things to maintain swells                                                             | Decide the necessary kata against the creation conditions, and declare unnecessary kata as `not-needed`                                        |
| Editing files generated by Waza (generated, plan, result) as the authoritative source | The edits disappear at regeneration. The relationship between the authoritative source and what is derived from it breaks down                         | The authoritative sources are the deliverables and the Kata. Waza recreate the generated files                                                 |
| Confusing Kata, Waza, and Ryu with identifiers                                        | People look for command names and field names that do not exist                                                                                        | The three are nicknames and classifications. What actually exists is the commands of the CLI, the values of `approach`, and the document types |

## 5. Principles for designing and operating documentation

SpecDojo documentation is designed not as mere text but as structured information assets for defining, managing, executing, and verifying a project. Each subsection of this section is a principle that shows, as one unit, the design decisions for putting the `Basic policies` into practice and the operating criteria to follow when you are unsure. The following table shows which basic policy each principle corresponds to (the names in parentheses are the corresponding widely known principles).

| Principle of design and operation                                                                                  | Corresponding basic policy           |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| Deciding on one authoritative source, and using references and generation elsewhere (Single Source of Truth / DRY) | Docs as Code                         |
| Using a structure that both people and AI can read (Structured Documentation / AI Readability)                     | Docs as Code, Human & AI Readability |
| Treating documents as deliverables, and dividing them by responsibility                                            | Cross-cutting (all policies)         |
| Making documents identifiable by file location and ID (ID as Identity / Traceability)                              | Docs as Code                         |
| Separating the responsibilities of conventions and settings (Convention as Defaults, Configuration)                | Docs as Code                         |
| Matching conciseness and length to the responsibility (Concise but Complete)                                       | Human & AI Readability               |
| Starting small, and extending as needed                                                                            | Cross-cutting (all policies)         |
| Leaving the reasons for changes (Git as Source of Truth)                                                           | Docs as Code                         |
| Handling exceptions explicitly                                                                                     | Cross-cutting (all policies)         |

The 3 cross-cutting principles (all policies) are not tied to a specific basic policy; they are cross-cutting decision criteria that are needed repeatedly when applying several policies in practice. Kata, Waza, and Ryu are policies on how deliverables are made and how the work is carried out, so they are covered in `The dojo metaphor: Kata, Waza, and Ryu`, not in the principles of design and operation in this section.

### 5.1. Deciding on one authoritative source, and using references and generation elsewhere

Do not manage the same information as authoritative in more than one place. For each piece of information, decide on one document as the authoritative source, and clearly separate it from the derived documents that refer to it, summarize it, or are generated from it.

- Make the authoritative source the target of decisions, approval, and change management. Treat what is derived as lists, views, reports, and generated files, and do not directly write content in it that differs from the authoritative source.
- Treat information that can be derived mechanically from the authoritative source, such as lists, aggregations, progress views, and dependency views, as generated files wherever possible. Mark automatically generated documents as `generated` to distinguish them, and avoid an operation in which they are edited directly.
- When the same information exists in more than one place, first decide which document is the authoritative source. If there is an existing authoritative source, update it, and limit other documents to references, summaries, and excerpts. Keep a summary from contradicting the authoritative source, and when a summary would easily become out of date, use a reference instead.
- Avoid a structure in which several documents must be kept synchronized by hand. Even when generation is not possible, state the relationship between the authoritative source and the derived information, and when it is updated by hand, make the timing of updates and the responsibility for them clear.

### 5.2. Using a structure that both people and AI can read

Write documents in a structure that is easy for people to understand and easy for AI and tools to parse. Do not put ease of machine processing first and make documents hard for people to read, and do not rely only on free-form text and make documents that AI and tools cannot parse.

- Write the reasons for decisions, background, and intent in the Markdown body, and write status, classification, references, and dependencies as structured fields.
- Follow the conventions of each document type for the section structure, and write important attributes in the Frontmatter or in the structured fields defined by the schema.
- Write information that is easier to compare in a table as a table, and move long tables and lists out to YAML or generated files as needed.
- Aim for descriptions that can be judged, not only ambiguous expressions, and use the same field names and expressions for the same meaning so that AI can process them easily.

Divide the role of each format and the way it holds metadata as follows.

| Format   | Main role                                                         | How metadata is held                                           |
| -------- | ----------------------------------------------------------------- | -------------------------------------------------------------- |
| Markdown | Explanations, decisions, policies, and what was agreed on         | YAML Frontmatter at the beginning of the file                  |
| YAML     | Management data and definition data that people create and update | Top-level fields at the beginning of the file                  |
| JSON     | Tool integration, execution records, and machine-generated data   | Top-level structured fields defined by the schema for each use |

By separating metadata from the body and structuring it, you can identify and classify documents, judge their status, resolve references, and validate them against schemas without parsing the body. It also separates the responsibilities of the explanations that people read and the management information that AI and tools use, and limits the effect that a change of wording has on identification and processing.

The
[Document Metadata Standard](../standards/document-metadata-standard.md)
is the authoritative source for the concrete fields, required conditions, and formats.

### 5.3. Treating documents as deliverables, and dividing them by responsibility

Treat documents as deliverables of the project, not as supplementary material for the work. For this reason, define clearly for each document its purpose, its responsibility, whether it is an authoritative source, and its reference relationships, and do not give one document too many responsibilities.

- Make clear what the document decides, explains, or manages, and keep its responsibility from overlapping with that of other documents. Distinguish the information that is updated in it from the information that is only referred to.
- Give documents that should be managed as deliverables metadata suited to the format, such as `id`, `type`, and `status`.
- In principle, give one document one main purpose, and split a document that becomes too large into an index document and individual documents. Among the split documents, make clear where the authoritative source is and how they refer to one another, but do not let excessive splitting hinder the reader's understanding.
- When you are unsure about structure or splitting, give priority to the form that the end users can understand easily. Check whether a first-time reader can understand the purpose of the document and whether stakeholders can reach the information they need; add a summary or index when there are too many references, and split into individual documents when there is too much detail.

### 5.4. Making documents identifiable by file location and ID

Judge the identity of a document not by its file name but by `id` in the metadata defined for each format. Treat file names and directories not as the authoritative identifier of the document but as supplementary information that improves readability, classification, and ease of finding.

- Divide directories based on the responsibility and life cycle of documents, and give files names from which the document type and target can easily be guessed. Use `*-index.md` for documents that serve as entry points, and include a word that represents the target in individual documents.
- Use `id` for logical references. For links in the body intended for people, use a relative path together with it as needed.
- Even when the file name or location changes, keep `id` as long as it is the same document. When the meaning or responsibility of the document changes greatly, assign a new `id`, and state the relationship with the old document explicitly with `supersedes` or the like.
- State supporting documents explicitly in structured fields such as `based_on`, and in principle use `id` when validating reference relationships.

### 5.5. Separating the responsibilities of conventions and settings

Do not make reducing settings a goal in itself; let the common conventions and the project-specific settings each have one responsibility.

| Information                                                                           | How it is managed                    |
| ------------------------------------------------------------------------------------- | ------------------------------------ |
| File naming, document types, and metadata structure                                   | standard, rulebook                   |
| Standard paths, standard statuses, and the default behavior when settings are omitted | Conventions and default values       |
| The target project, actual paths, and features to enable                              | Project settings                     |
| The agents to use, permissions, and execution policy                                  | exec settings                        |
| Schedule, members, and project-specific choices                                       | Structured settings and deliverables |

- Define structures that are common to several projects and do not change as conventions or default values. State choices that vary by project, environment, or execution explicitly as settings.
- When a setting exists, AI and tools refer to it as the authoritative source, and do not override it with guesses from the location of documents or surrounding information. For fields whose setting can be omitted, define in the conventions a unique default value and the order of resolution.
- Validate settings with a schema, so that the allowed fields, types, and enum values can be judged mechanically.
- Avoid settings that merely restate the default values of the conventions without changing them, and structures that manage the same setting value in more than one place. When an exceptional setting is necessary, state its reason, its scope of application, and its difference from the default behavior.

### 5.6. Matching conciseness and length to the responsibility

Conciseness means keeping the necessary points and the basis for decisions while removing duplication and descriptions that are not needed for decisions. Do not make reducing the number of characters or lines a goal in itself; judge the number of sentences and items according to the type of deliverable, the readers, the risk, and the accountability.

- Handle one claim in one sentence, and split the sentence when the conditions, reasons, and conclusions divide into several claims.
- Handle one point in one paragraph, and use a separate paragraph or subheading when the point changes.
- In a bullet list, show one decision, condition, or piece of work per item, and do not mix content that is not parallel at the same level.
- Put information that is compared on the same items, such as comparisons, correspondences, and states, in a table; in the body, do not paraphrase every cell of the table, and add only the background and the reasons for decisions that cannot be read from the table.
- Do not delete, for the sake of shorter text, content that is necessary for the background, the reasons for decisions, exceptions, constraints, traceability, or satisfying `done_criteria`.

The following numbers are recommended guides for starting a revision, and are not uniform pass criteria.

| Target      | Recommended guide                                | What to check when the guide is exceeded                                                                                                  |
| ----------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Sentence    | One claim per sentence                           | Check whether the meaning and the causal relationship are kept when the conditions, reasons, and conclusions are separated                |
| Paragraph   | One point, about 2 to 4 sentences                | Check for mixed points, repetition of the same claim, and content that can be moved under a subheading                                    |
| Bullet list | One point per item, about 3 to 7 items per group | Check whether classifying the items, prioritizing them, converting them to a table, or moving them to another section helps understanding |
| Table       | One target or one decision per row               | Check for the same target scattered over rows, several points in one cell, and restatement of the whole table in the body                 |

The following ways of applying this to each format are recommended.

| Format                  | How to make it concise                                                                                                                                                                                                     | Content to keep                                                                                                              |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Text-centered Markdown  | Separate the points by heading, and place the conclusion, the reason, and the necessary additional explanation close together. When the details are in another authoritative source, use a minimal summary and a reference | The background of the decision, reasons, exceptions, constraints, and the context readers need to choose where to refer      |
| Table-centered Markdown | Make the responsibility of each row uniform, and do not restate all the content of the table in the body. Place in the body only the premises and the reasons for decisions that are common to the whole table             | Identification of each row, the columns needed for judgment, and common premises that are hard to express in the table alone |
| YAML / JSON             | Express the content with the fields, IDs, and references that the schema allows, and do not add fields only for explanation. Delegate detailed explanations to the document that has the responsibility for them           | Required fields, values needed for validation, reference relationships, and constraints in the schema                        |

Do not delete content or judge pass or fail only because of the number of characters, lines, sentences, or items. Even when a guide is exceeded, keep content that is necessary for the background, the reasons for decisions, exceptions, constraints, traceability, or satisfying `done_criteria`, and improve readability as needed by splitting documents or referring to authoritative sources.

### 5.7. Starting small, and extending as needed

Do not aim for the documentation system to have every document type, field, and view from the beginning; add the necessary documents according to the scale and risk of the project, the number of stakeholders, and the frequency of changes.

- For required fields, give priority to those related to identification, responsibility, status, basis, and references, and add optional fields at the stage when they become necessary.
- In a small project, start with a minimal structure while keeping the same conventions. Split and add documents and fields when complexity increases, so that even a large project can be extended under the same conventions.
- Revisit documents and fields that are not used, and check added conventions for consistency with the existing documents.

### 5.8. Leaving the reasons for changes

Manage documents in Git so that their change history can be traced. For important changes, make it possible to understand not only what was changed but also why.

- Leave the reason for a change in the commit message, the Pull Request, or a related document.
- Associate changes that involve decision-making with supporting documents or records of decisions.
- For changes that affect specifications, scope, deliverables, or schedules, check the scope of impact.
- Reflect temporary discussions and notes in formal documents as needed.

### 5.9. Handling exceptions explicitly

When you deviate from a convention, do not handle it implicitly; state it explicitly as an exception.

- Record why the convention is not followed, and limit the scope of application of the exception.
- Distinguish whether the exception is temporary or permanent.
- When the same exception is repeated, consider revising the convention itself.

### 5.10. Typical mistakes

| Principle                                                                           | Mistake                                                                                             | What happens                                                                                                                          | Decision criterion                                                                                                                                         |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deciding on one authoritative source, and using references and generation elsewhere | Writing the same information as authoritative in several documents, and synchronizing them by hand  | Only one is updated and they come to differ, and nobody can decide which one is authoritative                                         | Decide on one authoritative source for each piece of information, and limit the others to references, summaries, and generation                            |
| Using a structure that both people and AI can read                                  | Writing status, classification, and references only as free-form text in the body                   | Tools cannot judge the status or resolve references, and the document is missed by machine validation                                 | Put the reasons for decisions in the body, and status, classification, and references in structured fields                                                 |
| Treating documents as deliverables, and dividing them by responsibility             | Giving one document several main purposes                                                           | The scope of updates and the location of the authoritative source become ambiguous, and responsibilities overlap with other documents | Give one document one main purpose, and when it grows large, divide it into an index document and individual documents                                     |
| Making documents identifiable by file location and ID                               | Referring to file names or paths as the identifier of a document                                    | References break at every rename or move                                                                                              | Make logical references with `id`, and treat paths as an aid for people to find documents                                                                  |
| Separating the responsibilities of conventions and settings                         | Copying default values into the settings, or filling in with guesses even though there is a setting | The same value is scattered over several places, and missed changes and overrides by guesses occur                                    | Use conventions and default values for structures that are common and do not change, and settings for choices that vary, and give priority to the settings |
| Matching conciseness and length to the responsibility                               | Making the reduction of the number of characters or lines a goal in itself                          | The reasons for decisions, exceptions, and constraints are cut, and decisions can no longer be made later                             | Remove duplication and descriptions that are not needed for decisions, and keep the basis for decisions                                                    |
| Starting small, and extending as needed                                             | Preparing every document type and field from the beginning                                          | Documents and fields that are not used increase, and maintenance cannot be sustained                                                  | Add them when they become necessary, according to the scale, the risk, and the number of stakeholders                                                      |
| Leaving the reasons for changes                                                     | Leaving only what was changed, and not why                                                          | The history of the change cannot be traced, and it becomes comprehension debt                                                         | Leave the reason in a commit, Pull Request, or related document, and associate it with a record of the decision                                            |
| Handling exceptions explicitly                                                      | Implicitly handling something in a way that deviates from a convention                              | Exceptions and conventions can no longer be told apart, and the scope of exceptions spreads                                           | Record the reason and the scope of application, and lead repeated exceptions to a revision of the convention                                               |
