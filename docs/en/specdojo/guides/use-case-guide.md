---
specdojo:
  id: specdojo:use-case-guide
  type: guide
  status: draft
  based_on:
    - specdojo:specdojo-overview-guide
    - specdojo:quick-start-guide
  translated_from:
    locale: ja
    source_hash: 67246c0e6013e038df1bcb08d5391da34a7cec606c11e9eb72a59df3b65cd5ef
    date: "2026-12-25"
---

# Use Case Guide

This guide shows how to proceed with development using SpecDojo and the orchestrator according to the product you want to build. It starts from three representative products: a landing page (LP), a Next.js web service, and a Unity game. For each, it walks through the conversations from the first consultation to defining the specifications, creating and verifying deliverables with AI, and handling changes and operation.

**Audience**

- Developers and project managers who have finished the [[specdojo:quick-start-guide|Quick Start Guide]] and want to know a practical development flow for the product they want to build (such as an LP, a web service, or a game)

**What you will learn from this document**

- The intended result and prerequisites of each case: an LP, a Next.js web service, and a Unity game
- The concrete conversation flow with the orchestrator: consulting, confirming, proposing, approving, and executing
- The order of creating the required deliverables (specifications, design documents, and catalogs), and how to progress through register / schedule
- The flow of checking completion, testing, and routine operation in each case
- Quality management, review, isolated execution, and branch operation common to all product development

**What to read next**

- See the [[specdojo:quick-start-guide|Quick Start Guide]] to go once through the common initial setup and basic operations.
- See the [[specdojo:orchestrator-operation-guide|Orchestrator Operation Guide]] for how the orchestrator works in detail and its safety design.
- See `What to read next by purpose` in the [[specdojo:specdojo-overview-guide|Overview Guide]] for the index that looks up documents by topic, and the [[specdojo:command-reference|CLI Command Reference]] for the details of commands and options.

## 1. How to use this guide and choose a case

While the [[specdojo:quick-start-guide|Quick Start Guide]] is an introduction that goes once through the common operations, this guide focuses on how to define specifications, compose deliverables, and proceed with the conversation according to the type of product you want to build.

Developers proceed while talking with the orchestrator. The orchestrator does not decide important matters such as owners, due dates, and the technologies to adopt on its own; it registers and executes only after confirming what is missing, proposing options, and obtaining the approval of the user.

The owners (alice, bob, and carol), due dates, and adopted technologies in the following conversations are fictional examples of agreements for explaining the flow. In an actual project, replace them with what you have confirmed, and leave undecided matters as questions or items to investigate.

From the following quick-reference diagram and links, go to the case of the product that applies to you.

- [Build an LP](#case-lp)
- [Build a Next.js web service](#case-nextjs)
- [Build a Unity game](#case-unity)

```mermaid
flowchart TD
  Q{"What do you want to build?"}
  Q -->|Landing page| C1["Case 1: Landing page (LP)<br/>Static site, appeal, inquiries"]
  Q -->|Web service or SaaS| C2["Case 2: Next.js web service<br/>Full stack with authentication, API, and DB"]
  Q -->|Game development| C3["Case 3: Unity game<br/>2D/3D, C# logic, state management"]

  C1 --> D1["1. First consultation and points to confirm<br/>2. Deliverable definition and catalog<br/>3. Progress through register / schedule<br/>4. Preview check and operation"]
  C2 --> D2["1. Confirm requirements and technology stack<br/>2. Data model and API specification<br/>3. Schedule for documents and todos for implementation<br/>4. Test verification and operation"]
  C3 --> D3["1. Game rules and division of roles<br/>2. System and state design<br/>3. Isolated execution for C# scripts<br/>4. Play mode check and adjustment"]

  classDef caseNode fill:#e7f5ff,stroke:#1971c2,color:#000;
  classDef detailNode fill:#f8f9fa,stroke:#adb5bd,color:#000;
  class C1,C2,C3 caseNode;
  class D1,D2,D3 detailNode;
```

Every case uses the management of unplanned issues and decisions (register), review and finalization by humans, isolated execution in worktrees, and periodic execution with routines. These are put together in “[Operation and quality management common to product development](#common-operations)”.

<a id="common-setup"></a>

### 1.1. Preparation common to the cases

For the common setup, use the steps in “Installation and starting the orchestrator” and “Managed repository and Git flow setup” in the [[specdojo:quick-start-guide|Quick Start Guide]]. The conversations below take place after that preparation is finished.

- Use an existing repository for the product, or create one with the official generator of each framework or with Unity Hub. Record the version and additional settings used at generation.
- Confirm that both repositories have an initial commit, that the `develop` branch for work exists on the SpecDojo side, and that the agreed integration destination branch exists on the product side.
- Agree on the connection target of the product, the integration method, and how to prepare the worktree, and commit the settings approved by the user to `develop` on the SpecDojo side before starting exec. Follow the Quick Start and the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for the steps for changing settings.
- Confirm the agents to use, and the procedures for validation, dependency installation, and builds that can be run in the product. Add tests or CI that are not yet introduced only after agreeing on the preparation work.

No templates for individual uses are provided, so this guide uses ordinary projects created with an official generator or Unity Hub.

The project ID `prj-0001` in this guide is an example. Replace it with your own project ID. Run the commands in the repository on the SpecDojo side, and replace `<…>` with values such as the IDs you have created.

<details>
<summary>Example of the configuration changes for connecting a product</summary>

This example adds the following `repos` to the existing `projects.prj-0001`. Do not replace the whole configuration. Declare `name` and `path` in each element of the array. The path must point to a product repository that actually exists.

```json
{
  "repos": [
    {
      "name": "lp-site",
      "path": "../lp-site",
      "integration_branch": "develop",
      "integration_strategy": "ff",
      "branch_template": "feature/{topic}",
      "setup": { "install": true, "build": false }
    }
  ]
}
```

This is an example of an agreement for the LP. Change it to `saas-app` / `../saas-app` for Next.js and `unity-game` / `../unity-game` for Unity, and also judge the integration method and `setup` individually. `install: true` runs `npm ci` for the tracked `package-lock.json`. For Unity, check the preparation of LFS, the editor, and the test environment separately, and use `install: false` if no Node.js dependencies need to be installed. See the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]] for details.

</details>

<a id="document-and-product-flow"></a>

### 1.2. Connecting document plans with product implementation

In each case, first record in the register the decisions, investigations, and document creation that arise from the consultation. When the documents to manage continuously increase, declare the ID, path, and done criteria of each document in the deliverable catalog (`dct-*.yaml`), and expand them from the strategy into the schedule. A specification becoming `ready` does not by itself generate implementation tasks such as the Hero or an API.

- **Path for creating documents**: The starting point is the epic of the track. Create the catalog with the child todo of `catalog-planning` and `sch-strategy-<track>.yaml` with the child todo of `strategy-planning`, and then plan the creation, review, and finalization of the documents with `build --only schedule --track <track>` (see “Advanced: from an epic to a schedule” in the [[specdojo:quick-start-guide|Quick Start Guide]] for the steps). Sort out the targets and progress so that the schedule does not repeat work already covered by a document-creation todo in the register. See the [[specdojo:document-set-guide|Document Set Guide]] for how to decide the number of documents to create, and how to proceed with the cross-check, grading, and read-through after they are created.
- **Path for implementation**: With the finalized documents as input, file in the register a todo that has the range of changes in the declared product repository, the done criteria, and the verification method, and execute it by specifying the ID it was assigned.

Labels such as `uis` attached to the list of deliverables in each case are the prefixes of kata IDs. Check the purpose and content of the kata in the [[specdojo:deliverables-reference|Deliverables Reference]]. The frontmatter of each document is the authoritative source for the ID of a deliverable document. `dct-*.yaml` is the file name of a catalog, not the ID of the UI specification or the data model specification itself. The names of documents below that have not been created are candidates for creation.

After filing, make the target paths, the acceptance criteria, and the validations to run concrete in the done criteria of the register ticket, confirm the document references, the owner, and the due date, and then execute. If a decision or preparation it depends on is not completed, resolve that first.

An executed todo becomes `review`. After you check the diff, the validation record, and the deliverable and accept them, complete it with the following command, and then proceed to the subsequent todo. In `--by`, pass the nickname of the person who decided on the acceptance.

```bash
npx specdojo register close --project prj-0001 --id "<PJR-ID>" --conclusion "<acceptance result>" --by "<nickname of the person>" --commit
```

A decision is not adopted just by filing it. Record the approver and the reason for the decision in the ticket, and complete it with `register close --status decided --conclusion <conclusion> --by <nickname of the approver>` (see “Comparing approaches and deciding (decision)” in the [[specdojo:quick-start-guide|Quick Start Guide]] for the steps).

<details>
<summary>Example of creating and executing a schedule for documents</summary>

This example assumes that the catalog, strategy, owners, dependencies, and agent settings of the `lp` track are ready. For Next.js or Unity, specify the track you actually defined.

```bash
npx specdojo build --only schedule --project prj-0001 --track lp --dry-run
# Check the generated content, and then write it
npx specdojo build --only schedule --project prj-0001 --track lp
npx specdojo exec refresh --project prj-0001
npx specdojo exec status --project prj-0001 --state todo
# Specify an agent task confirmed as Ready in the output of refresh and execution/generated/ready.json
npx specdojo exec run --project prj-0001 --task "<generated task ID>" --worktree
```

Follow the [common review procedure](#review-and-finalize) for the finalization tasks of humans. See the [[specdojo:schedule-design-guide|Schedule Design Guide]] for design, and the [[specdojo:schedule-operation-guide|Schedule Execution Operation Guide]] for execution.

</details>

<a id="case-lp"></a>

## 2. Case 1: Creating a landing page (LP)

### 2.1. Intended result and prerequisites

- **Intended result**: A fast, responsive landing page that conveys the value of a service or product clearly and aims to gain inquiries and advance registrations.
- **Prerequisites**:
  - A Detached Unit setup in which the product repository (e.g. `../lp-site`) and the SpecDojo project repository (e.g. `../lp-specdojo`) are placed side by side.
  - The Node.js environment required by the adopted generator and the [common preparation](#common-setup) are in place.

### 2.2. First consultation, and matters to confirm and decide

The user starts consulting the orchestrator about creating an LP. The orchestrator asks for the necessary information, and proceeds after obtaining the approval of the user.

```chat
You: I want to create a landing page to announce a new service. How should I structure the work?

Orchestrator: A landing page, understood. Let's organize the specifications and proceed so that the implementation can be delegated to AI smoothly.
  First, please let me confirm your wishes and premises on the following points:
  1. **Main sections**: I assume a Hero (top appeal), features and strengths, pricing plans, an FAQ, and an inquiry / advance registration form. Is there anything you want to include?
  2. **Technology stack**: The options include Astro + Tailwind CSS, which suits fast static generation, Next.js, and simple HTML/CSS. Do you have a preference?
  3. **Where to publish (hosting)**: The candidates include Cloudflare Pages, GitHub Pages, and Vercel.
  4. **Owner and target due date**: Please tell me the nickname of the owner and the target date to record in the project management record (register ticket).
  Based on your answers, I will draft and present proposals for filing the decision on technology selection and the project definition (todo).

You: 1. For the sections, please use a Hero, three features, a pricing plan table, an FAQ, and an inquiry form.
  2. For the technology, I want to go with Astro + Tailwind CSS.
  3. I plan to publish on Cloudflare Pages.
  4. The owner is alice, and the due date is 2026-12-15.

Orchestrator: Understood. May I file the following in the register?
  - **decision**: `Adopt an LP setup with Astro + Tailwind CSS and Cloudflare Pages` (owner: alice, due: 2026-12-15)
  - **todo**: `Create the project definition documents and the UI specification of the LP` (owner: alice, due: 2026-12-15)
  If you approve, I will run the filing commands.

You: Yes, I approve. Please run them.
```

### 2.3. Required deliverables and creation order

The recommended deliverables for creating an LP and their creation order are as follows.

1. **Project definition ([[specdojo:prj-overview-rulebook|prj-overview]] / [[specdojo:prj-scope-rulebook|prj-scope]] / [[specdojo:prj-success-criteria-and-acceptance-criteria-rulebook|prj-success-criteria-and-acceptance-criteria]])**: Write the purpose, the target audience, and the target conversion rate (CVR) in the overview, what is published and what is out of scope in the scope, and the assessment criteria for success, including the CVR, in the success criteria.
2. **UI specification ([[specdojo:uis-rulebook|uis]])**: The display items, operations, transitions, error displays, and draft wording of each section, and the differences in display between PCs and smartphones. Do not make wireframes into documents; create a prototype from the UI specification and the design system ([[specdojo:dss-rulebook|dss]]), and place it in the product repository.
3. **System design and deployment specification ([[specdojo:sysd-index-rulebook|sysd-index]])**: Navigation links to the authoritative sources for the Astro project structure, the Tailwind settings, and the Cloudflare Pages deployment procedure.
4. **Deliverable catalog (`dct-*.yaml`)**: The definition that declares the ID, path, and done criteria of each document to manage, and connects them to the schedule for documents.

### 2.4. Progress through register and schedule

Following the [paths for documents and implementation](#document-and-product-flow), create and review documents such as the UI specification through the register or the schedule for documents. For the form, confirm where it is sent, how personal information is handled, and what is displayed on success and failure, and leave anything undecided as a question / decision.

```chat
You: I have finalized the UI specification. Please proceed with implementing the components.

Orchestrator: I will check the finalized UI specification and the connected `lp-site`. First, I propose a todo for implementing the wording of the Hero and its display on PCs and smartphones. The targets are the Hero component and the related styles, and the done criteria are that the display follows the UI specification and that the agreed validations succeed. The form will be a separate todo after the sending method is decided. May I carry over the owner alice and the due date 2026-12-15?

You: Yes. Please file it with that range, and execute it in a worktree.

Orchestrator: I will execute it by specifying the PJR-ID from the filing result. After it is completed, I will ask you to check the diff, the validation record, and the preview.
```

#### 2.4.1. Conversation for checking after execution

```chat
Orchestrator: Here are the diff and the validation record of the Hero. Please check the display on PCs and smartphones and the wording, and decide whether you can accept it. Checking that the form is sent is in the range of a subsequent todo.

You: The heading is too long on smartphones. Please shorten the wording, and then proceed to the remaining sections.

Orchestrator: I will propose a correction of the wording and how to reflect it in the UI specification, record the agreed change, and validate again. Once your acceptance is confirmed, I will complete the todo with `register close` and proceed to the next todo.
```

### 2.5. Checking completion, and moving on to changes and operation

- **Local check**: With the preview procedure prepared in the product (`npm run dev` if there is a `dev` script), check the display on PCs and smartphones, and the input validation and sending result of the form. Publish only after the user has checked the content and where it is published.
- **Managing changes**: When there is a request to change the copy or adjust the design, do not fix the code without agreement; file it and leave a history. Use `register add --type change-request` for a request whose adoption is undecided, and `register add --type todo` for work that has been decided on.
- **Automating operation**: For checking dead links and security updates of libraries, prepare the necessary inspection jobs and an external scheduler following the [[specdojo:routine-operation-guide|routine Operation Guide]]. See “[Operation and quality management common to product development](#common-operations)” for the common change management and review.

### 2.6. Collapsed commands and configuration changes

<details>
<summary>Expand the example commands and settings of the LP project</summary>

This example records the agreement in “First consultation, and matters to confirm and decide” of this case after the [common preparation](#common-setup) is finished.

```bash
npx specdojo register add --project prj-0001 --type decision \
  --title "Adopt an LP setup with Astro + Tailwind CSS and Cloudflare Pages" --topic lp-stack \
  --description "Record whether to adopt the setup that uses Astro, Tailwind CSS, and Cloudflare Pages, and the reason" \
  --input "Publish a Hero, three features, pricing, an FAQ, and an inquiry form. Confirm the sending method separately" \
  --owner alice --due 2026-12-15 --by specdojo-orchestrator --commit
npx specdojo register add --project prj-0001 --type todo \
  --title "Create the project definition documents and the UI specification of the LP" --topic lp-ui-spec \
  --description "Document the intended readers, the appeal, the screen layout on PCs and smartphones, and the acceptance criteria" \
  --input "Take the agreed LP setup as the premise. Confirm and record where the form is sent and how personal information is handled" \
  --owner alice --due 2026-12-15 --by specdojo-orchestrator --commit
```

After the documents are complete, create a separate todo for implementation based on the agreement in “Progress through register and schedule” of this case. Replace the document path in the input with the actual path of the document you created.

```bash
npx specdojo register add --project prj-0001 --type todo \
  --title "Implement the Hero section" --topic lp-hero \
  --description "Change the Hero and the related styles of lp-site, and verify that the wording and the display on PCs and smartphones follow the finalized specification" \
  --input "Finalized specification: <path of the created LP UI specification>. The target of the change is lp-site. List the validations that can be run in the done criteria of the ticket" \
  --owner alice --due 2026-12-15 --by specdojo-orchestrator --commit
# Check the done criteria, target paths, and verification method of the filed ticket, and then execute
npx specdojo exec run --project prj-0001 --register "<PJR-ID from the filing result of the Hero>" --worktree
```

</details>

<a id="case-nextjs"></a>

## 3. Case 2: Creating a Next.js web service

### 3.1. Intended result and prerequisites

- **Intended result**: A full-stack web service (such as SaaS or a business application) with user authentication, a dashboard, database integration, and a CRUD API.
- **Prerequisites**:
  - A Detached Unit setup of the product repository (e.g. `../saas-app`) and the SpecDojo repository (e.g. `../saas-specdojo`).
  - The Node.js environment required by the adopted version of Next.js and other tools, the development environment of the agreed DB, and the [common preparation](#common-setup).

### 3.2. First consultation, and matters to confirm and decide

```chat
You: I want to develop a web service with Next.js that has user authentication and data management features. Please guide me through the flow from deciding the specifications to implementation.

Orchestrator: A full-stack web service, understood. Security and data consistency are important, so let's settle the specifications step by step.
  Could you tell me your current assumptions on the following matters?
  1. **Main functional requirements**: I assume user registration and login, a dashboard, and listing, registering, editing, and deleting data. Are any other features needed?
  2. **Technology stack for authentication and the DB**: Do you have preferences for the authentication method, such as NextAuth (Auth.js) / Supabase / Clerk, the ORM, such as Prisma / Drizzle, and the DB (such as PostgreSQL / SQLite)?
  3. **Deployment environment**: Do you have an assumption such as Vercel, Cloudflare (OpenNext), or AWS?
  4. **Owner and due date**: Please tell me the nickname of the owner for project management and the target completion date.
  Based on the conditions you give me, I will propose a decision for examining the architecture and a todo for defining the requirements.

You: 1. The features are user registration and login, listing and creating projects, and CRUD management of items.
  2. I want to use NextAuth.js for authentication, Prisma for the ORM, and PostgreSQL for the DB.
  3. I plan to deploy to Vercel.
  4. The owner is bob, and the due date is 2026-12-31.

Orchestrator: Thank you. I have organized the content.
  May I file the following?
  - **decision**: `Adopt an authentication and DB foundation with NextAuth.js + Prisma (PostgreSQL)` (owner: bob, due: 2026-12-31)
  - **todo**: `Create the data model specification (CCD/CDSD) and the API specification` (owner: bob, due: 2026-12-31)
  I will file them if you approve.

You: Yes, I approve.
```

### 3.3. Required deliverables and creation order

For a Next.js application, create the deliverables in the following order to make the boundary between the frontend and the backend clear.

1. **Scope and functional requirements ([[specdojo:prj-scope-rulebook|prj-scope]] / [[specdojo:sf-index-rulebook|sf-index]] / [[specdojo:sf-rulebook|sf]])**: Write what is in scope and out of scope in the scope, and the list of functions and the processing requirements of each function in the system functions.
2. **Data model specification ([[specdojo:ccd-mermaid-rulebook|ccd]] / [[specdojo:cdsd-rulebook|cdsd]])**: The relationships between business entities (such as User, Account, and Item) and the list of conceptual data stores. Do not make table definitions and indexes into individual documents; the Prisma schema and migrations are the authoritative source for them.
3. **API specification**: The input and output types of Route Handlers / Server Actions, and error handling. For internal APIs, the definitions in the code are the authoritative source and are reached from [[specdojo:sysd-index-rulebook|sysd-index]]; define API integration with external systems in [[specdojo:ifx-api-rulebook|ifx-api]].
4. **UI specification ([[specdojo:uis-rulebook|uis]])**: Screen transitions, the display items and operations of each page, and the input checks and error displays of forms.
5. **Non-functional requirements and security ([[specdojo:nfr-security-safety-rulebook|nfr-security-safety]])**: The range of permissions for each user role (such as general and administrator), CSRF/CORS measures, session management, and rate limiting.

### 3.4. Progress through register and schedule

Create the documents through the [common paths](#document-and-product-flow). Define the dependencies between documents in the catalog and the strategy, and for implementation, divide the todos with the following order as a candidate.

- **Phase 1 (building the foundation)**: Creating the Prisma schema, the DB migration scripts, and the NextAuth authentication settings.
- **Phase 2 (implementing the backend and API)**: The data access layer, the implementation of Server Actions / API routes, and unit tests.
- **Phase 3 (implementing the frontend)**: Screen components, form validation, and data fetching hooks.

```chat
You: I have finalized the data model and the API specification. Please start by implementing the project list API.

Orchestrator: I will check the connection of `saas-app`, and the preparation of the authentication foundation and the development DB. This todo targets the list API, the permission check, and the related tests. May I proceed with bob and 2026-12-31 unchanged? Changes to the production DB will be decided separately.

You: Yes. Please file it with that range and execute it.

Orchestrator: I will make the todo with its assigned ID the target of `exec run --register`, and execute it in a worktree. I will not treat validations that cannot be run, for example because the development DB is not ready, as completed, and will record how to prepare for them.
```

### 3.5. Checking completion, and moving on to changes and operation

- **Integration tests and verification**: Prepare the agreed development DB and test data, and check login, data creation, denial of access to other users' data, and logout. Run the E2E tests if they are ready, and the user decides on acceptance and whether to publish.
- **Security check**: With dependencies, static analysis, and secrets as candidates for inspection, choose the means that suit where it is published and the contract conditions. Present proposed changes to CI or repository settings to the user, and prepare the approved means.
- **Triage of defects and improvements**: File defects that occur during development with `register add --type issue`, and have AI investigate the cause and fix them. See the [[specdojo:register-operation-guide|Register Operation Guide]] and “[Operation and quality management common to product development](#common-operations)” for details.

### 3.6. Collapsed commands and configuration changes

<details>
<summary>Expand the example commands and settings of the Next.js project</summary>

This example files the agreement in “First consultation, and matters to confirm and decide” of this case only once. Generate Next.js and other parts and install additional packages with the official procedures of the adopted versions, and finish the [common preparation](#common-setup) beforehand.

```bash
npx specdojo register add --project prj-0001 --type decision \
  --title "Adopt an authentication and DB foundation with NextAuth.js + Prisma (PostgreSQL)" --topic saas-auth-db \
  --description "Record whether to adopt NextAuth.js, Prisma with PostgreSQL, and Vercel, their composition, and the reasons for the selection" \
  --input "Example of an agreement to provide user registration, listing and creating projects, and item CRUD" \
  --owner bob --due 2026-12-31 --by specdojo-orchestrator --commit
npx specdojo register add --project prj-0001 --type todo \
  --title "Create the data model specification (CCD/CDSD) and the API specification" --topic saas-data-api-spec \
  --description "Document the entities, ownership and permissions, and the inputs, outputs, and failure behavior of the API" \
  --input "Confirm the unresolved matters for user registration and login, listing and creating projects, and CRUD management of items. Also sort out the follow-up work on the UI specification and the non-functional requirements" \
  --owner bob --due 2026-12-31 --by specdojo-orchestrator --commit
```

After checking the documents, record in the implementation todo the range agreed in “Progress through register and schedule” of this case.

```bash
npx specdojo register add --project prj-0001 --type todo \
  --title "Implement the project list API" --topic saas-project-list-api \
  --description "Implement the list API and the permission check of saas-app, and verify the normal case and access denial with the prepared development DB" \
  --input "Finalized specifications: <paths of the created data model specification and API definition>. Do not change the production DB. State the validations to run and the target paths in the done criteria" \
  --owner bob --due 2026-12-31 --by specdojo-orchestrator --commit
npx specdojo exec run --project prj-0001 --register "<PJR-ID from the filing result of the API>" --worktree
```

</details>

<a id="case-unity"></a>

## 4. Case 3: Developing a Unity game

### 4.1. Intended result and prerequisites

- **Intended result**: A 2D/3D action game with player operation, enemy characters, state management, score display, and scene transitions.
- **Prerequisites**:
  - **Git LFS** (Large File Storage) is installed in the product repository (the Unity project `../unity-game`).
  - A Detached Unit setup with the SpecDojo project repository (`../unity-game-specdojo`).
  - Unity Hub, the editor and build environment of the adopted version, and the [common preparation](#common-setup) are in place.

### 4.2. First consultation, and matters to confirm and decide

In game development, you need to make clear at the beginning how assets and binaries are handled, and how manual work in the editor and script implementation by AI are divided.

```chat
You: I want to make a 2D action game with Unity. I want to do the specification design and proceed while leaving the implementation of the C# scripts to AI.

Orchestrator: A Unity game, understood. Let's proceed by sorting out the division of roles between building Scenes and Prefabs in the editor, and the C# scripts and data design that AI handles.
  Please let me confirm the following matters:
  1. **Core rules of the game**: Please tell me the genre, the basic actions (such as moving, jumping, and attacking), and the conditions for clearing and game over.
  2. **Range that AI handles**: Is what you leave to AI the C# logic (such as player operation, enemy state machines, and score management) and the parameter definitions (ScriptableObject)? Am I right in assuming that a human handles placing Prefabs in Scenes and drawing sprites?
  3. **Version and packages**: Please tell me the Unity version (e.g. 2022.3 LTS) and whether you use the new Input System package.
  4. **Owner and due date**: Please tell me the nickname of the owner to record and the due date of the target milestone.
  Once you confirm, I will file a decision on the division of roles and the basic architecture, and a todo for designing the game specifications.

You: 1. It is a 2D side-scrolling action game in which you aim for the goal by moving, jumping, stomping on enemies, and collecting coins.
  2. Yes, I leave creating the C# scripts and ScriptableObjects to AI, and I do the Scene placement, the animation settings, and the Sprite placement in the editor.
  3. I use Unity 2022.3 LTS and the Input System package.
  4. The owner is carol, and the due date for completing the prototype is 2027-01-31.

Orchestrator: I understand the policy. With the boundary between editor work and AI script generation made clear, may I file the following?
  - **decision**: `Agree on adopting Input System and the boundary between AI and human work` (owner: carol, due: 2027-01-31)
  - **todo**: `Create the game system design document (state machines and parameter definitions)` (owner: carol, due: 2027-01-31)
  I will run it if you approve.

You: I approve. Please file them.
```

### 4.3. Required deliverables and creation order

In Unity development, prepare the following deliverables in order so that the logic and the editor settings do not diverge.

1. **Game overview and scope ([[specdojo:prj-overview-rulebook|prj-overview]] / [[specdojo:prj-scope-rulebook|prj-scope]])**: The game concept, rules, and target platforms (such as PC / mobile).
2. **Game system design document ([[specdojo:sysd-rulebook|sysd]])**: Define the following three points in one document. Place the authoritative sources for the types and default values of ScriptableObjects and for the Input Actions bindings in the code and assets of `unity-game`, and refer to them from the document.
   - State machines: player states (Idle, Run, Jump, Fall), enemies (Patrol, Chase, Attack), and the game loop (Title, Playing, GameOver, StageClear)
   - Parameters: the meaning of parameters such as movement speed, jump force, and enemy HP, and the policy for adjusting them
   - Input: the mapping between operations (such as Move, Jump, and Pause) and state transitions
3. **Testing policy and contract list ([[specdojo:cbt-policy-rulebook|cbt-policy]] / [[specdojo:cbt-contracts-rulebook|cbt-contracts]])**: What to verify at which stage, and what a human checks in Play mode. Do not write cases and concrete values in the documents; the EditMode / PlayMode test code of the Unity Test Framework (UTF) is the authoritative source for them.

### 4.4. Progress through register and schedule

Create and review the specifications through the [schedule for documents](#document-and-product-flow), and separate the implementation as register todos that change `unity-game`. The candidates are as follows.

- **Implementing the Player Controller**: A script that receives input from Input System and controls Rigidbody2D.
- **Implementing the Enemy State Machine**: A script that follows a player within the detection range, based on the state transition pattern.
- **Linking the Game Manager & UI**: An event-driven mechanism that updates the number of coins collected and the remaining lives.

```chat
You: I have finalized the game system design document. Please start by implementing movement and jumping.

Orchestrator: I propose a todo that targets the Player Controller and the related tests of `unity-game`. With the agreement that carol makes the connections with the Scene, Prefabs, and input assets, may I carry over the owner carol and the due date 2027-01-31?

You: Yes. Please file the implementation of the script and execute it. I will connect it in the editor and check it.

Orchestrator: I will execute it in a worktree by specifying the todo with its assigned ID. Inspections that need a Unity license or a batch execution environment, and the operation check in Play mode, will be done in an environment where they can be run, and I will leave the unchecked items in the result.
```

### 4.5. Checking completion, and moving on to changes and operation

- **Integration check in the Unity editor**: Attach the C# scripts created by AI to Prefabs and GameObjects, and check the feel of operation and the collision detection in Play mode of the editor.
- **Running unit tests**: For the logic part (such as state transitions and damage calculation), run the EditMode / PlayMode tests after preparing the Unity Test Framework and the execution environment. A human checks the feel of operation and the conditions for clearing the game in Play mode, and decides on acceptance and whether to distribute.
- **Parameter adjustment and bug reports**: Fine-tune the jump force and movement speed on ScriptableObjects. When you find a defect in the behavior, file it with `register add --type issue` together with logs and the expected values, and fix and recheck it within the agreed range. See “[Operation and quality management common to product development](#common-operations)” for the common operation.

### 4.6. Collapsed commands and configuration changes

<details>
<summary>Expand the example of Git LFS and repository settings of the Unity project</summary>

Set `.gitignore` and the necessary LFS targets in the project created with Unity Hub, and decide the policy for managing assets and `.meta`. After preparing the initial commit and the integration destination branch, connect it following the [common preparation](#common-setup). Check the preparation of the Unity license, LFS, and tests in the environment you use.

```bash
npx specdojo register add --project prj-0001 --type decision \
  --title "Agree on adopting Input System and the boundary between AI and human work" --topic unity-input-roles \
  --description "Record the adoption of Input System, and the division in which AI handles C# and data definitions and a human handles editor work such as Scenes" \
  --input "Example of an agreement to prototype 2D side-scrolling movement, jumping, stomping, and coin collection with Unity 2022.3 LTS" \
  --owner carol --due 2027-01-31 --by specdojo-orchestrator --commit
npx specdojo register add --project prj-0001 --type todo \
  --title "Create the game system design document (state machines and parameter definitions)" --topic unity-system-spec \
  --description "Document the state machines, the parameters, and the mapping between input and state transitions" \
  --input "AI creates the C# scripts and ScriptableObjects, and carol does the Scene placement, animation settings, and Sprite placement in the editor. Confirm the undecided rules" \
  --owner carol --due 2027-01-31 --by specdojo-orchestrator --commit
```

After the agreement in “Progress through register and schedule” of this case, file a todo for implementing the script.

```bash
npx specdojo register add --project prj-0001 --type todo \
  --title "Implement player movement and jumping" --topic unity-player-controller \
  --description "Create the Player Controller and the related tests of unity-game, and verify the state transitions in line with the finalized specification" \
  --input "Finalized specification: <path of the created game system design document>. carol checks the connections with the Scene and Prefabs. Write the target paths and the verification method in the done criteria" \
  --owner carol --due 2027-01-31 --by specdojo-orchestrator --commit
npx specdojo exec run --project prj-0001 --register "<PJR-ID from the filing result of the Player Controller>" --worktree
```

</details>

<a id="common-operations"></a>

## 5. Operation and quality management common to product development

Whichever product you build, the principles of issue management, quality assurance, isolated execution, and branch operation in SpecDojo are the same. See the following guides together with the details of each case.

### 5.1. Managing unplanned issues, decisions, and investigations (register)

Register defects, technical doubts, requests for specification changes, and unplanned tasks that arise during development in the register before touching the code directly. See “Choosing a type”, “Status transitions and commands”, and “Creating a ticket” in the [[specdojo:register-operation-guide|Register Operation Guide]] for how to choose the type (`type`), the status transitions, and the steps for filing.

<a id="review-and-finalize"></a>

### 5.2. Going through review and finalizing deliverables as ready

Ensure the quality of deliverables (specifications and design documents) by combining the `grade` evaluation by AI and the final check by humans.

1. **Quality assessment (grade)**: Evaluate the quality following the target rulebook and the viewpoints. Machine validation of syntax, links, and so on is also performed separately.
2. **Review task (mode: review)**: Refer to the grade results as facts, and check the changes and whether the done criteria are satisfied.
3. **Finalization by humans (finalize)**: A human checks the conditions for making it `ready`, and makes the final approval and decides whether to publish. An ordinary edit executor does not promote to `ready` on its own. For a human task, check and finalize with the result as the entry point. The [[specdojo:exec-operation-guide|exec Operation Guide]] also has a path for executing a human task by specifying a registered agent explicitly with `--by`, but distinguish delegating the operation from the final decision by a human.

See the [[specdojo:review-guide|Review Guide]] for details.

### 5.3. Isolating and integrating work safely in worktrees

When delegating implementation work to an AI agent, use isolated execution in a Git worktree (`--worktree`) as the basis so that your local environment is not affected during the work.

- A dedicated branch and an independent directory are created for each task.
- The executor handles editing and validating the deliverables, and the runner performs the configured parent validations, the commit, and the integration. The validations that can be run are limited to those for which scripts, dependencies, and the execution environment are prepared in each repository.
- The integration destination and method follow the approved settings. With `branch-only`, the work branch is kept and passed to PR review (see “Keys of `repos`” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]). On failure, check the result and the remaining worktree, then fix and resume.

See the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]] for details.

### 5.4. Periodic execution and daily rounds with routines

Automate periodic operation work (daily sweeps, vulnerability checks of dependencies, and checks for overdue tasks) with the routine feature.

- Define the jobs to execute in `rtn-*.yaml`.
- Call `npx specdojo routine run --due` periodically from an external scheduler such as GitHub Actions or cron.

See the [[specdojo:routine-operation-guide|routine Operation Guide]] for details.

### 5.5. Operating multiple projects and branches in parallel

When you proceed with multiple projects (e.g. `prj-0001` and `prj-0002`) or multiple feature branches at the same time, unify the rules for branch operation.

- **Separating the integration lines**: Distinguish the integration line of the project on the SpecDojo side from the integration destination of each product declared in `repos`, and isolate the work branch of each task.
- **Preventing conflicts**: To avoid conflicts in shared files (CHANGELOG and configuration files), schedule the executions in the exec queue (`exec queue`), run them in order, and integrate them (see “exec queue” in the [[specdojo:command-reference-exec|CLI Command Reference (exec)]]).

See the [[specdojo:branch-workflow-guide|Branch Workflow Guide]] for details.
