---
specdojo:
  id: specdojo:needs-to-implementation-philosophy
  type: philosophy
  status: draft
  supersedes:
    - concept-system-philosophy
  translated_from:
    locale: ja
    source_hash: 2611d65c997f1d00c5fde6a78c51938b7cc1b82252ecc4ace30f45684422dc8d
    date: "2026-12-23"
---

# Needs to Implementation Philosophy

This document organizes the differences and relationships among the content described as needs, requirements, specifications, design, and implementation.
The concepts here are for distinguishing content; they do not fix the phases of a project, the classification of deliverables, or the actual order of creation.
This document is not normative (must); it covers the definitions of the concepts and typical mistakes. Each rulebook is the authoritative source for the writing rules of its deliverable.

**Audience**

- Business staff, engineers, and reviewers who sort out the differences among needs, requirements, specifications, design, and implementation

**What you will learn from this document**

- What the chain from needs to implementation means from the viewpoint of comprehension debt and Continuous Specification Engineering (CSpE)
- The purpose and target of each concept, the relationship of Why, What, and How, and the typical anti-patterns of each concept

**What to read next**

- See the [Documentation Structure Guide](../guides/docs-structure-guide.md) for the classification, life cycle, and location of documents, and the [Deliverables Reference](../references/deliverables-reference.md) for concrete deliverables.
- See the [Track Design Guide](../guides/track-design-guide.md) for the structure of tracks and the order of execution.

**What this document does not cover**

- The classification and location of product documents and project documents
- The order in which a project selects and examines deliverables, and GO/NOT GO decisions
- The order of execution, owners, dates, and iterations in a Schedule

The relationship from needs to implementation represents the logical chain in which Why is made concrete as What, and What is realized by How. In practice, you iterate, going back to earlier concepts through verification and change.

The examples for each concept use the shared sample context “Building the Kinuya Candy Shop Sales Management System”. In this scenario, Sota Sanno uses a system to support the sales, inventory, and sales-on-credit management that his grandmother Kinu Sanno, the shop owner, has kept up with her memory and a notebook. See `Shared sample context` in the [Sample Authoring Standard](../standards/sample-authoring-standard.md) for details of the background.

## 1. Comprehension debt and the chain from needs to implementation

The central problem that SpecDojo solves is comprehension debt. `The problem SpecDojo solves: comprehension debt` in the [[specdojo:specdojo-philosophy|SpecDojo Philosophy]] is the authoritative source for its definition and symptoms. This section shows comprehension debt as seen from the concepts from needs to implementation, and its relationship with CSpE.

### 1.1. A broken chain becomes comprehension debt

Comprehension debt appears as a state in which the Why → What → How chain has been lost. The implementation (How) remains, but it is no longer clear which needs (Why) and which requirements and specifications (What) it came from.

What can be recovered from the implementation is mainly the specifications and design, that is, “what it does” and “how it does it”. The “why” of the needs cannot be recovered. In the candy shop example, how the outstanding credit balance is recorded can be read from the program, but why that rule was chosen remains only in a notebook outside the system or in the shop owner's memory. If you modify the system without knowing the reason, you break even the purpose that should have been protected.

### 1.2. From one-time documentation to continuously keeping understanding

Even if needs, requirements, specifications, design, and implementation are all written once, their relationships drift as changes continue. CSpE (defined in `The field: Continuous Specification Engineering` in the [[specdojo:specdojo-philosophy|SpecDojo Philosophy]]) keeps the system of deliverables aligned with changes throughout operation. For needs to implementation, this means correcting this drift at every change and keeping the relationships intact.

| Viewpoint             | One-time documentation                                                     | CSpE (continuously keeping understanding)                                                                    |
| --------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Handling of documents | Written all together at the end of a phase, and then finished              | At every change, update the documents of the affected concepts                                               |
| Chain                 | Only the Why → What → How at the time of writing remains                   | Record the decisions on changes, so that you can trace from which need to which implementation a change went |
| Direction of return   | The implementation fills in the specifications, and the documents go stale | Go back to earlier concepts through verification and change, and fix from the needs and specifications       |
| What was checked      | What was checked is not distinguished from guesses                         | Separate what was checked against a basis from guesses, and a person determines it                           |

### 1.3. Relationship with Kata, Waza, Ryu, and Sustainable Participation

- Kata holds the criteria for which deliverable and in what form each concept from needs to implementation is written. With kata, specifications and requirements can be drawn up from existing code and records. However, the “why” of the needs is separated from guesses, and a person determines it.
- Waza keeps the chain by leaving the decisions, execution, and results of changes that cross concepts in the register and execution records.
- Ryu decides how far kata are used as the criteria, depending on how well the kata are in place.
- Sustainable Participation does not require writing every concept to the same depth. Distinguishing the concepts is a basis for deciding which documents are needed.

See the [[specdojo:specdojo-philosophy|SpecDojo Philosophy]] for details of the role of each concept.

## 2. Overall concept map

| Term           | Essence (question)                    | 5W1H              | Target              | Definition                        | Typical SpecDojo deliverables                                                                     |
| -------------- | ------------------------------------- | ----------------- | ------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------- |
| Needs          | Why do we want to do it?              | Why               | Business and people | Purpose, value, problems          | Project overview                                                                                  |
| Requirements   | What must be satisfied?               | What (conditions) | Business + system   | Conditions that must be satisfied | Non-functional requirements, business acceptance criteria, system acceptance criteria             |
| Specifications | How should it behave?                 | What (behavior)   | Business + system   | Definition of behavior            | Business process specification, business rule, UI specification, external interface specification |
| Design         | How is it realized?                   | How (method)      | Business + system   | Method of realization, structure  | C4 diagrams, technology stack index, system design                                                |
| Implementation | Apply it in reality and make it stick | How (embodiment)  | Business + system   | Execution, application            | Code and tests (written according to the coding rules), operations procedures                     |

The typical deliverables are examples for grasping the mapping, and one deliverable may contain several concepts. See the [Deliverables Reference](../references/deliverables-reference.md) for the list of deliverables.

## 3. Particularly dangerous anti-patterns across concepts

| Anti-pattern                     | Impact                                 |
| -------------------------------- | -------------------------------------- |
| No trace of Why → What → How     | Does not withstand change              |
| Mixed levels of detail           | Cannot be read or updated              |
| No term definitions              | Misunderstanding by both people and AI |
| Non-functional aspects postponed | A finished product that cannot be used |

Many failures are caused not by a lack of ability but by going ahead without distinguishing the purpose (Why), the conditions (What), and the method (How). Just as someone who sets out walking without a map gets lost farther the faster they walk, this document is a way of organizing thinking to prevent that confusion.

## 4. Needs

The concept that defines the purpose and value of the business

| Viewpoint          | Content (candy shop example)                                |
| ------------------ | ----------------------------------------------------------- |
| Problem            | Mental arithmetic and inventory management have become hard |
| Reason to continue | Interaction with children, a place for the community        |
| Goal               | Being able to keep the candy shop going without strain      |

### 4.1. Anti-patterns of needs

| Anti-pattern                                       | Cause                     | Resulting problem                                | Candy shop example                                    |
| -------------------------------------------------- | ------------------------- | ------------------------------------------------ | ----------------------------------------------------- |
| Writing a “means” while believing you wrote a need | Confusing Why and How     | The purpose is unclear                           | “We want to introduce a tablet” becomes the need      |
| Ending the need with a one-sentence slogan         | Shallow agreement         | No basis for decisions remains                   | Only “we want to keep the shop going”, with no reason |
| Leaving the needs entirely to engineers            | Misunderstanding of roles | The value is not reflected in the implementation | “Just make it work nicely”                            |

### 4.2. The essential failure of needs

The essential failure of needs is not putting the purpose into words. If the purpose is clearly shared, the voyage can continue even if the route or the means change. If the Why is not left as a document, you can no longer judge what is right along the way.

## 5. Requirements

The concept that defines the conditions for satisfying the needs

| Type                       | Requirement (example)                                                                               |
| -------------------------- | --------------------------------------------------------------------------------------------------- |
| Business requirement       | A checkout of 5 products can be finished within 1 minute                                            |
| Business requirement       | At closing time, the total of the cash sales records matches the increase in cash                   |
| System requirement         | The total amount matches the sum of unit price × quantity of the selected products                  |
| Non-functional requirement | It takes 2 seconds or less from the operation that finalizes the checkout to the completion display |
| Constraints and premises   | The shop owner, after one explanation of the operation, can complete a checkout without help        |

Non-functional requirements (such as performance and usability) and constraints and premises are also stated explicitly as requirements.

### 5.1. Anti-patterns of requirements

| Anti-pattern                    | Cause                               | Resulting problem  | Candy shop example              |
| ------------------------------- | ----------------------------------- | ------------------ | ------------------------------- |
| Skipping requirements           | Wanting to build quickly            | Scope collapse     | Jumping straight into UI design |
| Abstract requirements           | Little awareness of verification    | Cannot be accepted | Only “easy to use”              |
| Mixing design into requirements | Confusing What (conditions) and How | Cannot be changed  | “Manage inventory with SQLite”  |

### 5.2. The essential failure of requirements

The essential failure of requirements is that the conditions to be satisfied cannot be verified. A condition that cannot be measured can be neither managed nor verified, and becomes neither an agreement nor a promise.

## 6. Specifications

The concept that defines the behavior for satisfying the requirements. Business specifications and system specifications are distinguished.
Business specifications set the rules of the workplace, including human judgment. System specifications set the behavior that can be observed as inputs, states, and outputs.

### 6.1. Business specification

| Condition                    | Business behavior                        |
| ---------------------------- | ---------------------------------------- |
| When a child brings products | The shop owner presents the total amount |
| When the money is not enough | The sale is not made                     |
| When a sale is made          | Reduce the inventory                     |
| At closing time              | Check the day's sales                    |

### 6.2. System specification

| Condition                      | System behavior                 |
| ------------------------------ | ------------------------------- |
| When a product is selected     | Display the total amount        |
| When the checkout is finalized | Reduce the inventory count by 1 |
| When the inventory is 0        | Make it unselectable            |
| When the date changes          | Aggregate the daily sales       |

### 6.3. Anti-patterns of specifications

(Business specifications and system specifications)

| Anti-pattern                              | Cause                            | Resulting problem          | Candy shop example                                  |
| ----------------------------------------- | -------------------------------- | -------------------------- | --------------------------------------------------- |
| Not writing business specifications       | Assuming tacit knowledge         | Does not fit the workplace | How to check sales is undefined                     |
| Thinking UI specification = specification | Bias toward the visual           | Missing rules              | No exception handling                               |
| Not writing exceptions and boundaries     | Thinking only of the normal case | Work on site stops         | The case where the money is not enough is undefined |

### 6.4. The essential failure of specifications

Traffic does not work with only the instruction “drive carefully”; it becomes a rule only once concrete behavior such as signals, right of way, and stop lines is defined. The essential failure of specifications is not defining behavior concretely.

## 7. Design

The concept that decides how the specifications are realized. It is organized into business design and system design.

| Viewpoint      | Business design                       | System design                       |
| -------------- | ------------------------------------- | ----------------------------------- |
| Checkout       | Check out products together at once   | Checkout processing component       |
| Inventory      | Check inventory after closing         | Inventory management data structure |
| Operation      | Confirm aloud                         | Large-button UI                     |
| Responsibility | Make the shop owner's decisions clear | Automate the processing             |

### 7.1. Anti-patterns of design

| Anti-pattern                          | Cause                   | Resulting problem    | Candy shop example                              |
| ------------------------------------- | ----------------------- | -------------------- | ----------------------------------------------- |
| Design = IT design only               | Neglecting the business | The business breaks  | A new register slows down checkout              |
| Changing the specifications in design | Reversing the concepts  | Agreement collapses  | Changing the checkout rules at the design stage |
| Not considering future changes        | Short-sightedness       | Cannot be maintained | Every product addition needs a modification     |

### 7.2. The essential failure of design

Just as a fence should not be torn down while you do not know why it is there, changing the design (How) without understanding the specifications (What) breaks even the purpose that should have been protected. The essential failure of design is How rewriting What on its own.

## 8. Implementation

The concept that applies what was designed in reality. Business implementation and system implementation are distinguished.

| Viewpoint    | Business implementation                       | System implementation        |
| ------------ | --------------------------------------------- | ---------------------------- |
| Checkout     | Get used to the new checkout procedure        | Implement the checkout logic |
| Inventory    | Stop using paper notes                        | Inventory update processing  |
| Operation    | Check sales every day                         | Daily aggregation function   |
| Verification | Whether it works without problems in practice | Unit and integration tests   |

### 8.1. Anti-patterns of implementation

| Anti-pattern                                    | Cause                              | Resulting problem             | Candy shop example                  |
| ----------------------------------------------- | ---------------------------------- | ----------------------------- | ----------------------------------- |
| Done once it is built                           | Neglecting business implementation | It is not used                | No explanation of the new procedure |
| No on-site verification                         | Bias toward testing                | Operational accidents         | In reality, the buttons are small   |
| Filling in the specifications in implementation | Lack of documentation              | Knowledge tied to individuals | Exceptions are handled verbally     |

### 8.2. The essential failure of implementation

Just as a prescription does not cure a patient merely by being written, and takes effect only once the medicine is taken and continued, what was designed has no meaning unless it is applied in reality. The essential failure of implementation is that what was designed is not applied in reality.
