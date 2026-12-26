---
specdojo:
  id: specdojo:kata-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: 000d5bdfe87bd49fc5c00832450efe9316d24624cc5cc02c98b29b372c09358b
    date: "2026-12-26"
---

# Kata Guide

This guide explains when to use rulebook / recipe / sample / template when creating, updating, or reviewing a deliverable, and the conditions for creating and revising these documents. Below, they are called kata. See `The three concepts and their roles` in the [[specdojo:specdojo-philosophy|SpecDojo Philosophy]] for the definitions of the terms.

**Audience**

- People and agents who create, update, or review deliverables

**What you will learn from this document**

- The roles of rulebook, recipe, sample, and template, and when to use each when writing a deliverable
- The conditions for creating and revising kata, and how agents review kata phase by phase before they are finalized
- How to set up Slidev and verify Slidev kata, and the location and copying of the supplementary files of kata

**What to read next**

- See the [[specdojo:ryu-guide|Ryu Guide]] for how to choose an `approach` according to the readiness of the kata.
- See the [[specdojo:practice-system-composition-guide|Kata Composition Guide]] for the composition and roles of the eight types of kata.
- See the [[specdojo:document-set-guide|Document Set Guide]] for how to proceed when you create connected documents together.

## 1. Which kata to use when applying kata

The [[specdojo:practice-system-composition-guide|Kata Composition Guide]] is the authoritative source for the role of each type. This section shows what to check in each when writing a deliverable.

| Type     | What to check when writing a deliverable                                             |
| -------- | ------------------------------------------------------------------------------------ |
| rulebook | Check the structure, required items, and prohibited content                          |
| recipe   | Build up the content following the questions, viewpoints, and steps for going deeper |
| sample   | Match the level of detail, the writing style, and the way tables are written         |
| template | Use the template as the starting point, and fill in the placeholders                 |

Refer to the kata of SpecDojo itself from the installed npm package (`specdojo`). You do not need to copy them into your repository. The version of the kata is the same as the version of the package, and the lockfile pins them together with the CLI. To update them, raise the version of the package. Copy SpecDojo’s own kata with `specdojo kata eject` only when you need to modify them in your repository (see “Supplementary files of kata”). Copied kata do not follow updates of the package, so check the differences with `specdojo kata status`.

Not all four types are always available. Use `approach` to switch how far to refer to them according to their readiness. See `When to use this guide and the Kata Guide` in the [[specdojo:ryu-guide|Ryu Guide]] for which guide to consult about the use of kata and about `approach`.

## 2. Conditions for creating and revising kata

Do not create all of rulebook / recipe / sample / template mechanically; judge whether each is needed by the policy for each deliverable type. The deliverable catalog holds only the mapping between deliverables and rulebooks. Whether a recipe / sample / template is needed and where it is located are distinguished by the following declarations in the rulebook frontmatter.

| Need           | Readiness        | Declaration in the rulebook frontmatter      |
| -------------- | ---------------- | -------------------------------------------- |
| Not yet judged | Not yet in place | `undecided`                                  |
| Needed         | Not yet in place | Omit the field                               |
| Needed         | In place         | ID of an existing recipe / sample / template |
| Not needed     | Out of scope     | `not-needed`                                 |

`undecided` is the state in which the need has not been judged yet. Omitting the field is the state in which the kata has been judged necessary but its document ID cannot be declared yet. Do not use one for the other.

| Type     | Policy and conditions for creating                                                                                                                                                                                                                                               | Conditions for not creating                                                                |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| rulebook | Create one when the structure, required items, or prohibited content involve judgments that the schema alone does not convey                                                                                                                                                     | The structure is completely specified by the schema, and there is no room for judgment     |
| recipe   | Judge independently of the other kata. Create one for a family where satisfying the conventions alone does not ensure quality and at least one of the following applies: quality differs by writer; the content tends to be shallow; or the same findings are repeated in review | The content is determined almost uniquely by satisfying the conventions and the schema     |
| sample   | Create one uniformly for every deliverable family that has a rulebook. It shows the level of detail, the writing style, and the way tables are written as a completed example                                                                                                    | A YAML deliverable whose structure is completely determined by the schema                  |
| template | Judge per rulebook family, not per individual deliverable. Create one when there is a fixed skeleton and deliverables of the same family always start from the same section structure                                                                                            | The composition changes for each target, and a fixed template would rather be a constraint |

Judge the need at the first `bootstrap`. For an `undecided` kata, if it is needed, omit the field and prepare the necessary kata together with the deliverable; if it is not needed, update the declaration to `not-needed`. When you retire an existing kata or change `not-needed` to needed, also update the declaration in the rulebook frontmatter at the same time, on the basis of the actual deliverables, the review findings that have occurred repeatedly, and the range the schema can express.

Choose the approach for creating kata as follows.

- When creating a deliverable and its kata as a set for the first time, use `bootstrap`.
- When creating only kata (when deriving reusable kata from existing deliverables, and when creating them without an authoring source), use `rulebook-authoring` / `recipe-authoring` / `sample-authoring` / `template-authoring`.

File authoring work as a todo in the register with `register add`, and specify the approach in `--approach`, the new kata ID in `--target`, and the authoring source in `--source` (optional, repeatable). See the [[specdojo:deliverable-authoring-guide|Deliverable and Kata Authoring Guide]] for the steps from filing to execution. See `register add` in the [[specdojo:command-reference-register|CLI Command Reference (register)]] for the format for specifying authoring sources and the limit on their number, and for updating the kata references on the authoring source side.

For the ID of a kata that users create, use the `kata_authority` of the repository. See `IDs of kata documents` in the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]] for the location rules and examples. `specdojo:` is reserved for SpecDojo itself, and new kata cannot be created with it in a user repository. This lets several projects in the same repository share kata without colliding with bundled kata of the same name that may be added in the future.

See `kata` in the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]] for the handling of the old location `docs/ja/kata/<type>s/` and for the resolution order of the language of the bundled kata (`kata_locale`).

Do not apply kata to deliverables with `kind: generated`. Do not place a kata declaration for each of these deliverables; the non-application is derived from `kind`. Express a deliverable that has no rulebook with `rulebook: not-needed` in the deliverable catalog.

### 2.1. Conditions for revising kata

Revisit existing kata using as material the actual deliverables, repeated review findings, grade findings caused by kata, and `condense` records caused by kata. Revise a kata when an inconsistency with the conventions or authoring standards, or any of the following problems, can be supported by evidence.

| Target   | Conditions for revising                                                                                                                                                       |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| rulebook | The section structure, required items, prohibited content, or assessment criteria cannot express the necessary deliverable, or require unnecessary descriptions               |
| recipe   | The questions, viewpoints, or steps for going deeper are insufficient, and quality differences by writer or the same review findings are repeated                             |
| sample   | The level of detail, the writing style, or the way tables are written does not match the conventions or the actual deliverables, and it cannot be used as a completed example |
| template | The section structure or placeholders are missing something or contain too much, which hinders starting to write in line with the rulebook                                    |

When the need for a kata changes, also update the declaration in the rulebook frontmatter against the creation conditions in this section. When the basis for resolving a finding or the next change cannot be determined, leave in the result the materials checked, the missing basis, and the next action. See `How to maintain kata` in the [[specdojo:ryu-guide|Ryu Guide]] for the steps for carrying out the revision as a Ryu.

## 3. Verifying Slidev kata

Only when you create a sample or template of slides, set up Slidev yourself in the repository where SpecDojo is installed. You can then build and check the kata. `--slidev` of `init` and `config scaffold` makes the same settings as steps 1 to 4 of “Setting up Slidev yourself”, but it is deprecated and will be removed in a later version.

### 3.1. Setting up Slidev yourself

If a settings file does not exist, create it with the following content. If it already exists, add only the missing items. See “How existing markdownlint settings are handled” in the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]] for how to migrate when you already have markdownlint settings.

1. Add the dependencies to `devDependencies` in `package.json`, and run `npm install`.
   Keep the items that are already in `dependencies` or `devDependencies` as they are.

   ```json
   {
     "devDependencies": {
       "@slidev/cli": "^53.0.0",
       "prettier-plugin-slidev": "^1.0.5",
       "prettier": "^3.8.4"
     }
   }
   ```

2. Add the formatting for Slidev to `.prettierrc`. Prettier gives priority to later matches, so place it at the end of `overrides`.

   ```json
   {
     "overrides": [
       {
         "files": [
           "docs/ja/specdojo/samples/**/*-slidev-sample.md",
           "docs/ja/specdojo/templates/**/*-slidev-template.md"
         ],
         "options": { "parser": "slidev", "plugins": ["prettier-plugin-slidev"] }
       }
     ]
   }
   ```

3. Create the markdownlint settings. If there is a `.markdownlint.yaml` created by `init`, move its rules to the following `.markdownlintrc` and then delete it. If it remains, `overrides` of CLI2 does not take effect.

   ```json
   {
     "MD013": false,
     "MD024": false,
     "MD033": false,
     "MD036": false,
     "MD041": false,
     "MD060": false
   }
   ```

   Add the override for Slidev to `.markdownlint-cli2.yaml`. CLI2 uses only the first match, so place it at the beginning of `overrides`.

   ```yaml
   config:
     extends: .markdownlintrc
   overrides:
     - filter:
         - docs/ja/specdojo/samples/**/*-slidev-sample.md
         - docs/ja/specdojo/templates/**/*-slidev-template.md
       combine: merge
       config:
         MD001: false
         MD022: false
         MD025: false
         MD031: false
         MD032: false
   ```

4. Add the following lines to `.markdownlintignore` to exclude the slides from the commit hook and the result check.

   ```text
   docs/ja/specdojo/samples/**/*-slidev-sample.md
   docs/ja/specdojo/templates/**/*-slidev-template.md
   ```

5. To preview slides in VS Code, install the extension `antfu.slidev`. In a Dev Container, add it to the list of extensions in `.devcontainer/devcontainer.json` and recreate the container. `update` does not suggest removing the extension you added. To recommend it to other users, also add it to `recommendations` in `.vscode/extensions.json`.

   ```json
   { "customizations": { "vscode": { "extensions": ["antfu.slidev"] } } }
   ```

The targets of the above settings are `docs/ja/specdojo/samples/**/*-slidev-sample.md` and `docs/ja/specdojo/templates/**/*-slidev-template.md`. For example, if the `kata_authority` of the user is `edu-scratch`, place the sample at `docs/ja/specdojo/samples/edu-scratch/lesson-slidev-sample.md`. For a kata with another name such as `lsd-sample.md` or a kata in the old location, add its actual path in three places: `files` in the Prettier overrides, `overrides.filter` in `.markdownlint-cli2.yaml`, and `.markdownlintignore`.

If a Slidev file is formatted as normal Markdown, the settings immediately after a page break may turn into body text, so apply the `slidev` parser and `prettier-plugin-slidev` only to Slidev files. The way of setting this follows the [explanation of the official plugin](https://github.com/slidevjs/prettier-plugin). CLI2 turns off some of the rules on headings and blank lines in order to allow a heading level and an H1 for each slide, and blocks adjacent to page breaks.

When you no longer use Slidev, run `npm uninstall @slidev/cli prettier-plugin-slidev`, and delete only the items for Slidev that were added in steps 2 to 5. Keep `prettier` and `.markdownlintrc`, because they are used for formatting and checking other documents.

### 3.2. Building and displaying a sample

The user chooses and installs the theme. Add the development dependency that matches `theme` in the Slidev frontmatter at the beginning of the sample. For example, when using `theme: default`, do the following.

```bash
npm install --save-dev @slidev/theme-default
./node_modules/.bin/slidev build docs/ja/specdojo/samples/edu-scratch/lesson-slidev-sample.md --out "$PWD/tmp/slidev-dist"
./node_modules/.bin/slidev docs/ja/specdojo/samples/edu-scratch/lesson-slidev-sample.md
```

Confirm that the exit code of `build` is 0, open the displayed local URL in a browser, and check the page breaks, layouts, Japanese text, and components. See the [official Slidev CLI reference](https://sli.dev/builtin/cli) for the arguments of the CLI. When opening it over SSH or a Dev Container, add `--remote` to the command of the development server and forward port 3030. `tmp/` is an output destination for verification, so add `/tmp/` to the `.gitignore` of the user to exclude it from version control.

### 3.3. Activity-specific parts and templates

The user prepares, from the product repository, activity-specific components such as `ScratchBlocks.vue`, additional dependencies such as `scratchblocks`, images, styles, and setup. When a sample depends on such parts, copy the sample to `tmp/slidev-check/slides.md`, place `components/`, `public/`, and so on of the same activity next to it to reproduce the relative references, and then run `./node_modules/.bin/slidev build tmp/slidev-check/slides.md --out "$PWD/tmp/slidev-dist"`. For a template, use the same steps with a copy for verification in which the placeholders are filled in, and keep the original kata.

The above steps do not include Playwright and Chromium, which are used for exporting PNG / PDF, or their OS libraries and Japanese fonts. If you also run `slidev export`, add them yourself. First perform the build and check the display in a browser.

## 4. Supplementary files of kata

`kata list` and `kata status` display as kata only files in formats from which an ID can be read (`.md`, `.mdx`, `.yaml`, `.yml`, and `.json`). When a file in one of these formats has no ID declaration, the file name is used as the ID, as before. Files in other formats, such as CSS and images, are not displayed as independent kata.

Place a supplementary file in the same directory as the kata, with the same name except for the last extension. For example, `lsd-sample.md` can have `lsd-sample.css`. Several images and parts can be put together under a directory of the same name, `lsd-sample/`. Files under `generated/` are out of scope. A file in one of the five formats from which an ID can be read is treated as a separate kata even if it has the same name or is in the directory, and is not included in the supplementary files of the parent kata. You do not need to declare supplementary files in the frontmatter.

```text
samples/
  lsd-sample.md
  lsd-sample.css
  lsd-sample/
    images/
      example.png
```

`specdojo kata eject --id <id>` copies a bundled kata and its supplementary files to the same relative paths. With `--dry-run`, it also displays the supplementary files one file at a time, and does not write anything. Each existing file becomes `skip`, and is overwritten when `--force` is added. Even when the kata itself already exists, supplementary files that have not been placed are copied. `kata install --all` also copies supplementary files by the same rules.

When you use the kata in another place after copying, place the supplementary files together with it so that the relative references are preserved. For CSS that applies to all pages of Slidev, name `lsd-sample.css` `style.css` when copying it next to the `slides.md` for verification. `kata eject` itself does not change names.

`kata status` compares an ejected kata and its supplementary files together with the package. A change, addition, or loss of only a supplementary file is also displayed as `modified` in the row of the parent kata. When the kata itself is not in the package, it is `package-missing`; when the kata is being referred to from the package, it is `-`. The difference for a custom kata that belongs to the user’s `kata_authority` is `-`, as before.

## 5. Reviewing kata with an agent

Before a human finalizes a kata, the agent review goes through what a human review would cover (whether the content is sufficient and not excessive for the purpose, the composition, the readability, the correctness, and the consistency with other documents). The human checks the proposals the agent has applied and decides whether to adopt or revert them. grade shows the level of quality by scoring each viewpoint, while the review in these phases shows the proposed corrections and their basis. Use it as a cross-cutting check after the samples are broadly complete.

### 5.1. Phases and the material to pass

Perform the review in the following five phases in order. Each phase reads the version corrected by the previous phase, and does not repeat the findings of the previous phase. Correct only the target kata; leave anything to be corrected in other kata as a finding without correcting it.

| Phase                      | What to check                                                                                                                                                                                      | Material to pass (range to read)                                                                                                                                                                                        | Output                                                                           |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| R1 Fitness for the purpose | Whether, given the responsibility of the type and the purpose of the rulebook, needed content is missing or unneeded content is included                                                           | The target kata, the corresponding rulebook, the authoring standard of the type (such as the [[specdojo:sample-authoring-standard\|Sample Authoring Standard]]), and `done_criteria` of the deliverable catalog         | Diff of additions and deletions, and findings                                    |
| R2 Composition             | Whether the order and level of detail of the sections and the placement of tables and body text follow the content structure of the rulebook and can be read in order from premises to conclusions | The target kata, the content structure of the rulebook, and the template                                                                                                                                                | Diff of moving, splitting, and merging sections, and findings                    |
| R3 Readability             | Whether it satisfies the `Checklist for writing`                                                                                                                                                   | The target kata, the `Checklist for writing`, and `Matching conciseness and length to the responsibility` in the [[specdojo:specdojo-philosophy\|SpecDojo Philosophy]]                                                  | Diff of corrected sentences, and findings                                        |
| R4 Correctness             | Whether the facts written (commands, options, keys, default values, enumerated values, paths, and behavior) match the authoritative source                                                         | The target kata, the schemas (`docs/specdojo/schemas/v1/`), `src/`, the [[specdojo:command-reference\|CLI Command Reference]], and the execution of the commands needed for checking (`--help` and validation commands) | Check of each claim, and diff of corrected errors                                |
| R5 Consistency             | Whether it is free of discrepancies with the samples of the same family, the references, and the glossaries                                                                                        | The target kata, samples with the same prefix (index and individual), the references in wikilinks and `based_on`, the glossaries (`docs/ja/product/010-business-specs/060-glossary/`), and the `Shared sample context`  | Diff of corrected discrepancies, and proposals for correcting the other document |

See `Format of the report to humans` for how to write the check of each claim in R4.

### 5.2. Checklist for writing

`Matching conciseness and length to the responsibility` in the [[specdojo:specdojo-philosophy|SpecDojo Philosophy]] is the authoritative source for one claim per sentence, the number of points in a paragraph or bullet list, and the division between tables and body text; the [[specdojo:rulebook-authoring-standard|Rulebook Authoring Standard]] is the authoritative source for the consistency of terms within a file; and the [[specdojo:sample-authoring-standard|Sample Authoring Standard]] is the authoritative source for ambiguous words and the one sentence before a table. In R3, check the following in addition to these.

| No  | Item                                | What to check                                                                                                                                                                                                                                          | Example of correction                                                                                      |
| --- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| W1  | Explicit subject                    | Who does it, or what becomes so, is determined uniquely from the surrounding sentences                                                                                                                                                                 | Change “check” to “the shopkeeper checks the inventory”                                                    |
| W2  | Agreement of subject and predicate  | The subject and predicate agree                                                                                                                                                                                                                        | Change “The purpose manages the inventory” to “The purpose is to make it possible to manage the inventory” |
| W3  | Sentence length                     | For a sentence with more than three commas or of more than about 80 characters (counted in Japanese text), check whether the meaning is kept when it is divided into the condition, the reason, and the conclusion (a guideline, not a pass criterion) | Move the condition to the preceding sentence, and shorten the sentence of the conclusion                   |
| W4  | What demonstratives refer to        | What “this”, “that”, or “the above” refers to is determined uniquely from the immediately preceding sentence                                                                                                                                           | Replace the demonstrative with the noun it refers to                                                       |
| W5  | What modifiers apply to             | A long modifier cannot be read as applying to two or more words                                                                                                                                                                                        | Move the modifier immediately before the word it modifies, or divide the sentence                          |
| W6  | Negation and passive voice          | There are no double negatives, and no passive voice that hides who does it                                                                                                                                                                             | Change “when it has not been checked” to “when the shopkeeper has not checked it”                          |
| W7  | Stating the range definitively      | After “and so on”, “as appropriate”, or “as necessary”, the range or the decision criterion can be understood                                                                                                                                          | Make the list with “and so on” exhaustive, or write the criterion for inclusion                            |
| W8  | Notation consistent with glossaries | Words in the glossaries follow the notation of the glossaries, and an abbreviation is accompanied by its full name at its first appearance                                                                                                             | Change the first appearance of “PJR” to “project register (PJR)”                                           |
| W9  | Tables, bullet lists, and numbers   | Use a table when lining up three or more items that have two or more attributes, a bullet list when there is one attribute, and a numbered list for steps that have an order                                                                           | Turn a bullet list that lines up “name, deadline, and owner” into a table                                  |
| W10 | Consistent writing style            | The polite style (desu / masu) and the plain style (de aru) of Japanese are not mixed within a file (except for noun-ending phrases in table cells and bullet lists)                                                                                   | Align the sentence endings of the body with the majority style of the file                                 |

### 5.3. Set of viewpoints for kata

In the review of each phase, use only the following viewpoints that suit kata from the [[specdojo:pm-review-viewpoints|Common Review Viewpoints]].

| Phase      | Viewpoints to use                                                                                                |
| ---------- | ---------------------------------------------------------------------------------------------------------------- |
| R1         | `vp-po-purpose-alignment`, `vp-arc-single-responsibility`, `vp-qe-kata-conformance` (responsibility of the type) |
| R2         | `vp-arc-document-structure`, `vp-qe-omissions-consistency`                                                       |
| R3         | `vp-ux-readability`, `vp-ux-language-consistency`, `vp-arc-conciseness`                                          |
| R4         | `vp-arc-technical-constraints`, `vp-dev-implementation-readiness`, `vp-dev-testability`, `vp-qe-verifiability`   |
| R5         | `vp-qe-kata-conformance` (between kata, and with where they are applied), `vp-dev-change-impact`                 |
| All phases | `vp-po-publication-accountability`, `vp-ops-agent-boundary` (the phase that finds a blocker reports it)          |

The following viewpoints are not used in the phase reviews of kata.

| Viewpoint                                                                              | Reason for exclusion                                                                                                                                                   |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vp-po-decision-readiness`, `vp-ops-release-readiness`                                 | The approval of kata and their promotion to ready are tracked in the register, and the body of a kata is not required to contain information for the approval decision |
| `vp-pm-plan-feasibility`, `vp-pm-dependency-risk`, `vp-pm-control-reporting`           | Plans, dependencies, and reports are questioned in individual deliverables, and do not express how good the content of a kata is                                       |
| `vp-ba-business-value`, `vp-ba-requirements-completeness`, `vp-ba-stakeholder-clarity` | The business content of a sample is checked with `vp-qe-kata-conformance` in R1 and R5 as what the rulebook requires, and is not checked again under other viewpoints  |
| `vp-ops-operability`                                                                   | The procedures for updating and regenerating kata are held by this guide and the authoring standards, not by the body of a kata                                        |

### 5.4. Combining the writer with a different model

Entrust each phase to an agent of a provider different from that of the agent that wrote the kata. Determine the writer by the executor of the phase that last changed the target kata (including `condense`).

| Provider of the writer  | Agent to entrust the phase to                                           |
| ----------------------- | ----------------------------------------------------------------------- |
| claude (opus, sonnet)   | `sol-executor` of codex                                                 |
| codex                   | `opus-executor` of claude                                               |
| Local model of opencode | `sol-executor` of codex (because R4 reads `src/` and executes commands) |

Designate the agent with `agent` in the phase of the strategy. The reporter may be of the same provider as the writer.

Define each of these review phases as a phase of the strategy. Although it is a review, set `mode` to `edit`. Only `edit` can output the table of findings (`findings`) and the corrected diff; `review` cannot. `approach` is the `<type>-maintenance` of the target type. The following is an example of R1 for a sample; line up R2 and later in the same form in the order of the phases.

```yaml
phase_sets:
  kata-agent-review-pass:
    - id: kata-review-r1
      name: R1 Fitness for the purpose
      execution: agent
      mode: edit
      approach: sample-maintenance
      agent:
        executor: opus-executor
        reporter: sonnet-reporter
      agent_pipeline:
        stages:
          - stage_role: executor
            proficiency: expert
          - stage_role: reporter
            proficiency: normal
      task_suffix: "110"
      duration_days: 0.25
      description: Perform R1 of “Reviewing kata with an agent” in the kata-guide, and follow the format of the report.
```

See `executor / reporter pipeline` in the [[specdojo:schedule-design-guide|Schedule Design Guide]] for how to write the strategy, and the [[specdojo:schedule-operation-guide|Schedule Execution Operation Guide]] for executing the tasks that are created.

### 5.5. Format of the report to humans

The report of each phase remains in the result. The table of findings appears in `Work performed`, and the check of each claim in R4 appears in `Handoff`. A human reads the results in order from R1 to R5, checks the commit of each phase as a diff, and reverts the diffs that are not adopted.

- executor: Write each finding as one entry in `handoff` of the report (the format of an entry is `No: phase / location / finding / fix / basis / mark`). Do not pack the text of a table into one entry.
- reporter: Pass the findings in `handoff` to `findings` of the output, one set (`no`, `stage`, `location`, `finding`, `fix`, `basis`, and `mark`) per finding. Do not write a table, and do not repeat the findings in `summary` and `handoff`.
- runner: Renders `findings` only once as a Markdown table after `Work performed` in the result. The runner corrects `|` and line breaks in cells. From `handoff` of the executor and the reporter, it removes from the handoff the entries in the finding format above whose No and phase match `findings`. It keeps handoff entries other than findings, such as mentions of numbers, validation results, and the reasons for `Decision needed`.

Write findings as follows.

- Table of findings: The columns are `No`, `Phase`, `Location` (name of the section), `Finding`, `Fix` (summary of the diff; `-` when not correcting), `Basis` (viewpoint ID or No of the checklist item), and `Mark`.
- Mark: The agent attaches `Decision needed` to a finding it was unsure about, and writes in the basis column why it was unsure and the alternatives it did not choose. For a finding it was not unsure about, use `-`.
- For anything to be corrected outside the target kata, put it in the table of findings with `-` in `Fix`, and write the other document and the proposed correction in the basis column.

For the check of each claim in R4, the executor makes each claim one entry in `handoff`, and writes it in the form `No: R4 / claim / authoritative source / how it was checked / result / basis`. Make the No distinct from the No of the findings, as in `R4-C1` (if they overlap, the runner removes the entry from the handoff). The reporter does not copy these entries, and the runner puts them in `Handoff` of the result. Write the following in each field.

- Claim: The place in the body and the content
- Authoritative source: The path of the file, or the command
- How it was checked: What was read, or the command that was executed
- Result: Match, mismatch, or cannot be checked
- Basis: The relevant line or output. Also keep the entries of claims that could not be checked, and write here what is needed to check them.

```text
| No | Phase | Location | Finding | Fix | Basis | Mark |
| ---- | -- | ------ | ---------------------------------------- | -------------------------------- | ------------------- | ------ |
| R3-1 | R3 | 2. Purpose | “Check” has no subject | Changed to “the shop representative checks” | W1 | - |
| R3-2 | R3 | 4. Scope | The range of “and so on” is not clear | Listed the 3 target items exhaustively | W7 | Decision needed |
```

## 6. Related documents

- [[specdojo:ryu-guide|Ryu Guide]]: How to choose an `approach`, the common principles for using references, and applying approaches in maintenance and review
- [[specdojo:approach-reference|approach Reference]]: Reference policy and corresponding template of each value of `approach`
- [[specdojo:practice-system-composition-guide|Kata Composition Guide]]: The eight types of kata and their roles
- [[specdojo:prj-overview-recipe|Project Overview Recipe]]: An example of a recipe (questions, steps for going deeper, tips for being concrete, and review viewpoints)
- [[specdojo:review-guide|Review Guide]]: How to proceed with review and how to use kata
