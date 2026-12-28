---
specdojo:
  id: specdojo:cdr-rulebook
  type: rulebook
  deliverable_type: architecture
  status: draft
  target_format: markdown
  recipe: not-needed
  sample: specdojo:cdr-sample
  template: specdojo:cdr-template
  translated_from:
    locale: ja
    source_hash: ebd9db7b93fe911d0031a603d57be02a50dab14b136a8854086a356c0f5aa8f5
    date: "2026-12-28"
---

# Coding Conventions (Instructions for Agents) Rulebook

These rules define the requirements for the authoritative source for each language and framework and for the thin wrappers for each environment, so that an implementing agent can implement and verify under the same conventions in any environment.

## 1. General policy

- Make this the only kind of kata for the implementation stage, and limit it to “how to write” and “how to verify” with the technologies already selected.
- Write for the agents that implement and the people who review, with rules in the imperative and verification commands that can be executed.
- Provide wrappers only for the environments in use, as given in the member definitions and execution settings of the adopting project.
- **Common operation**: Follow the member definitions of the adopting project for roles, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository. Follow “How to write testing and verification” for how to check the frontmatter.

## 2. Position in the documentation and term definitions

- `tsd-index` and `tsd-<term>` are the authoritative sources for technology selection and the execution platform, and `cpd` and `sysd-*` for the division into modules, boundaries, dependency directions, and cross-cutting policy. Refer to them from the coding conventions, and do not place a separate design document for the implementation.
- Make `.github/instructions/<language>.instructions.md` the only authoritative source for the text of the rules. Copilot reads it directly according to `applyTo`, and the other environments use wrappers.
- `eslint.config.*`, `tsconfig.json`, `.editorconfig`, and similar files are the authoritative sources for the detailed rules enforced by machine.

## 3. File naming and IDs

- Place the authoritative source in `.github/instructions/<language>.instructions.md` at the repository root. Make `<language>` a language name (`typescript`, `csharp`, `python`) or a framework name (`vitest`, `nextjs`, `unity-csharp`) in lowercase letters, digits, and hyphens.
- Make one file one scope of application (the glob of `applyTo`). Split files only when the target files and the rules differ. When scopes overlap, write only the additional rules in the narrower one, and do not contradict the broader one.
- Make the `id` `<language>-instructions` (e.g. `typescript-instructions`).
- In the deliverable catalog, make the `base_path` of the group `/.github/instructions`, the `path` of each deliverable `<language>.instructions.md`, and the `rulebook` `specdojo:cdr-rulebook`. Do not list the wrappers in the catalog.

## 4. Recommended frontmatter

Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the common required fields, types, and reference format. Place `applyTo` of Copilot at the top level, and the SpecDojo fields under `specdojo:`.

| Field               | Value                                                                                                   | Required    | Description                                                                                                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `specdojo.type`     | `architecture`                                                                                          | Yes         | Represents coding conventions                                                                                                                                                                  |
| `specdojo.rulebook` | `specdojo:cdr-rulebook`                                                                                 | Yes         | Declares the ID of this rulebook                                                                                                                                                               |
| `applyTo`           | The glob to apply to (e.g. `"{src,tests}/**/*.ts"`)                                                     | Yes         | Declares the range in which Copilot reads the authoritative source                                                                                                                             |
| `specdojo.based_on` | An array of the IDs of the premises, such as `tsd-index`, `tsd-<term>`, and `sysd-cross-cutting-policy` | Recommended | Shows the technology selection and cross-cutting policy that are the premises. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

The template is the authoritative source for the order of the headings and the entry fields. The purpose of each section and whether it is required are as follows.

| Section                  | Required    | Purpose and content requirements                                                                                                                                                                                          |
| ------------------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opening sentence         | Yes         | Directly after the H1, write the target language or framework and the scope of application in one or two sentences                                                                                                        |
| Basic policy             | Yes         | Write in three to five items the policies that are the premises of all rules, such as the strictness of type checking, following the way existing code is written, and minimizing changes                                 |
| Modules and imports      | Yes         | Write the module system, how to write imports, the constraints on the direction of dependencies, and the mechanism that checks those constraints (such as the rule names of the linter)                                   |
| Types                    | Conditional | Required for languages with static types. Write the declaration of types, the handling of unknown external input, and the limits on type assertions. For dynamically typed languages, substitute the policy on type hints |
| Error handling           | Yes         | Write when to use exceptions and when to use return values, the context to include in error messages, and the prohibition of swallowing errors                                                                            |
| Naming                   | Yes         | Write the rules for upper and lower case in identifiers, the handling of abbreviations, and the names of booleans                                                                                                         |
| Testing and verification | Yes         | Write the commands to execute after a change, for each target (type checking, lint, unit tests, integration tests) and execution condition                                                                                |
| Prohibited content       | Yes         | Write in a table the ways of writing that cause great damage when used, and the reasons. Do not repeat in the body sections the prohibitions written in the table                                                         |

- Do not rephrase the content of the prohibited content table in the body sections, even in the affirmative (such as “handle as integers” for “do not calculate in floating point”). Place rules that show the damage and the reason only in the table.
- “Types” may be omitted only when the language is dynamically typed and type hints are not used either. When type hints are used, keep the section and write the policy on type hints. When you omit it, write the reason in one line in the opening sentence or the basic policy.
- You may add up to one or two sections specific to a framework (e.g. the life cycle in Unity, or the boundary between server and client in Next.js) after the required sections above.

## 6. Writing guidance

### 6.1. How to write rules

- Write one rule per item. A good example is “Receive values of unknown type as `unknown`, and validate them”; a bad example is “Handle types as safely as possible” (whether it was followed cannot be judged). Add the reason in one sentence only when a decision could otherwise go wrong.
- Use a code example only when words alone do not convey the form, keep it to about 10 lines, and do not include business logic or API details.
- For rules enforced by machine, give only references to the settings file name, the rule name, and the check command.
- As a guideline, keep one file to about 300 lines; when it exceeds that, consider splitting the scope of application.

### 6.2. How to write testing and verification

| Column              | What to write                                                               | Example                                                 |
| ------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------- |
| Command             | A command already defined in, for example, `package.json` of the repository | `npm run typecheck`                                     |
| Target              | What is checked                                                             | Type checking (`src`, `tests`)                          |
| Execution condition | For which changes to execute it                                             | When TypeScript is changed (every time)                 |
| On failure          | The action the agent takes when it fails                                    | Fix the type errors. Do not hide them with `@ts-ignore` |

- If a command is not defined, add it, or write that there is no corresponding check.
- For heavy checks that use real Git, child processes, or external services, write how execution is divided between the sandbox and the parent runner or CI.
- In the acceptance check of the conventions, compare the body with the higher-level design and the settings, and execute each command in the specified environment. The pass criterion is that they match and that the prescribed checks succeed.
- The location of the authoritative source (`.github/instructions/`) is easily left out of the targets of the frontmatter lint for documents. Confirm with `specdojo catalog validate` that `based_on` resolves, and compare `applyTo`, `specdojo.id`, and `specdojo.rulebook` with “Recommended frontmatter” and with the ID and path in the deliverable catalog; the pass criterion is that all of them match. For undecided rules and checks that are not provided, write the open question, the impact on application, and the interim handling at the place concerned.

### 6.3. How to create the wrappers for each environment

Write only the scope of application and the reference to the authoritative source in a wrapper. Make `<language>` for Claude Code the same as in the authoritative source.

| Environment       | Location of the wrapper            | How to have the authoritative source read                                                                                                     | Declaration of the scope of application |
| ----------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| GitHub Copilot    | Not needed                         | Reads the authoritative source directly                                                                                                       | `applyTo` of the authoritative source   |
| Claude Code       | `.claude/rules/<language>.md`      | Write the one line `@../../.github/instructions/<language>.instructions.md` in the body                                                       | `paths` in the frontmatter              |
| Codex and similar | `AGENTS.md` at the repository root | List the paths and scopes of application of the authoritative sources, and instruct the agent to read them before editing the files concerned | Body of `AGENTS.md`                     |
| Gemini CLI        | `GEMINI.md`                        | Read it with `@.github/instructions/<language>.instructions.md`                                                                               | Body of `GEMINI.md`                     |

Example of a wrapper for Claude Code:

```markdown
---
paths:
  - "{src,tests}/**/*.ts"
---

# TypeScript Rules

@../../.github/instructions/typescript.instructions.md
```

Example of the reference section in `AGENTS.md`:

```markdown
## Coding Rules

Before editing the following files, read and follow the corresponding conventions.

- `src/**/*.ts`, `tests/**/*.ts`: `.github/instructions/typescript.instructions.md`
```

- Make the scope of application, such as `paths`, the same glob as `applyTo` in the authoritative source, and synchronize them when they change. Check with files in scope and files out of scope for each environment in use; the pass criterion is that the authoritative source is read only for the files in scope.
- In a revision that replaces existing conventions with new ones (`supersedes`) or a retirement (`deprecated`), align the ID and path in the deliverable catalog, `applyTo` of the old conventions, and the wrappers and reference sections such as `AGENTS.md` and `GEMINI.md` in each environment with the conventions after the revision. Move the old conventions aside to where they are not applied automatically, and carry out the reading check above. The done criteria for the revision or retirement are that the old conventions are not read and that the new conventions take effect in the specified range.
- For unresolved matters, reading problems, and references that were not updated, write the affected environments and range of files and the interim handling.

### 6.4. Applying the rules to other languages and frameworks

- Keep the section structure, and fit the content to the customs of the language.
- Place the rules of a framework (such as adding Next.js rules to TypeScript) in the specific sections, and when the scope of application differs, split the file according to “File naming and IDs”.
- For C# in Unity and the like, handle the naming and life cycle of the engine in “Naming” and the specific sections. Divide verification into checks that do not need the editor (such as `dotnet format`) and checks that need it to be started.

## 7. Prohibited content

| Prohibited content                                                                                | Reason                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Writing the reasons for selecting a language or library, or its version                           | Because it duplicates the maintenance of `tsd`, and the conventions are left behind when the selection changes                                              |
| Designing the division into modules or the boundaries of components                               | Because it is the responsibility of the design stage (`cpd`, `sysd-*`), and goes against the policy of not placing a design document for the implementation |
| Writing the text of the rules in a wrapper, or duplicating the authoritative source               | Because the rules drift apart between environments, and each agent produces a different implementation                                                      |
| Making the scope of application of a wrapper different from `applyTo` in the authoritative source | Because the files to which the conventions apply change with the environment                                                                                |
| Writing verification commands that cannot be executed or are not defined                          | Because the agent fails the verification or skips it                                                                                                        |
| Restating in the body detailed rules already enforced by the linter                               | Because the body is left behind when the settings change                                                                                                    |
