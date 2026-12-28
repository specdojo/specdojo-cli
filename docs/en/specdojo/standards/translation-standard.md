---
specdojo:
  id: specdojo:translation-standard
  type: standard
  status: draft
  based_on:
    - specdojo:standard-authoring-standard
    - specdojo:id-and-file-naming-standard
  translated_from:
    locale: ja
    source_hash: 9d0dc6cfe5fd72a56f07e12284744fc978dc91a3a3be1f777889ed5b7345ddd3
    date: "2026-12-28"
---

# Translation Standard

This standard defines the rules for translating into English the documents and kata of SpecDojo, for which Japanese is the authoritative source. It covers the translated terms, the writing style, what is not translated, and the structure that must not differ from the source.

## 1. Purpose and scope of application

- Target: The English versions of the documents and kata in `docs/ja/` (files at the same relative path in `docs/en/`, including YAML and `exec-templates` as well as Markdown)
- Purpose: Make translations use the same terms, the same strength, and the same structure even when the person or agent who translates changes
- Out of scope: The display and error messages of the CLI, and the project documents in `docs/ja/projects/`
- IDs, the location of files, and how to write the version of the source: Follow `ID policy for multilingual documents (language scope)` in the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]]. For where to write the version of the source of translations of YAML and `exec-templates`, which cannot carry frontmatter, follow the [[specdojo:document-metadata-standard|Document Metadata Standard]]

## 2. Basic policy

- Treat the Japanese source as the authoritative source, and do not add to, remove from, or summarize its content in the translation. Do not make it more concrete than the source either (e.g. turning `端末` (device) into `tablet`, or adding a calculation method or processing order that is not in the source). Do not compensate in the translation for errors or ambiguous descriptions in the source; correct the source, and then translate it.
- The glossary is the authoritative source for translated terms; do not create a separate translation table.
- Match the strength of the rules (required, prohibited, recommended, and optional) and the structure of the document to the source.

## 3. Translated terms

- Translate a word that corresponds to `term` or `aliases` in the glossary with `englishName`. You may use English `aliases` when they fit the context.
- Treat changes of word form, such as plurals and verb forms, as the same translated term (e.g. `delegation` and `delegate`).
- When one word corresponds to several terms, choose the translated term of the term that fits the meaning in the source.
- Translate `完了条件` and `完成条件` as `done criteria` (the same words as the configuration key `done_criteria`) for those of tasks and deliverables, and as `completion condition` for those of business processes.
- For `確定`, use `finalize` for documents and tasks, and `decide` or `determine` for decisions and facts. If there is a more natural verb in the context, use it.
- When you use a word that is not in the glossary repeatedly, add it to the glossary first, and then translate it. Do not decide a translated term only within a document.
- Refer to the following glossaries.

| Words                                                                            | Glossary to refer to                                                                  |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Names of kata sections, words about how to write, and deliverable names          | [[gl-kata\|Glossary (Writing of Kata)]]                                               |
| Words used in several areas                                                      | [[gl-common\|Glossary (Common)]]                                                      |
| Words about the register, planning, execution, evaluation, and settings          | `gl-*.yaml` for each area, in the same folder as the [[gl-common\|Glossary (Common)]] |
| Business words about sales, inventory, and sales on credit in completed examples | `docs/ja/specdojo/samples/gl-sample.yaml`                                             |

## 4. Writing style

| Subject                 | Rule                                                                                                            | Example                                    |
| ----------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Body                    | Write in the present tense. Give priority to the active voice with a clear subject                              | `BR defines the result for the inputs.`    |
| Polite and plain styles | Do not distinguish them; translate both in the same style                                                       | `定めます` and `定める` are both `defines` |
| Rules and procedures    | Write in the imperative without a subject                                                                       | `Use one document per decision.`           |
| Document title          | Capitalize the first letter of the main words                                                                   | `# Business Rule Rulebook`                 |
| `##` and below          | Capitalize only the beginning of the sentence and proper nouns, and keep the numbers as in the source           | `## 5. Content requirements`               |
| Quotation marks         | Change `「」` to `“ ”`. When referring to the title of a section, use the same string as the translated heading | `“Content requirements”`                   |
| Spelling                | Use American English                                                                                            | `behavior`, `organize`                     |
| English name line       | Omit the English name line directly under the title of the source, because it duplicates the translated H1      | -                                          |

## 5. Strength and phrasing

Always translate the strength of a rule as shown in the following table. Do not use `should` for a required rule.

| Source                                           | Translation                                                      | Strength    |
| ------------------------------------------------ | ---------------------------------------------------------------- | ----------- |
| `〜する`, `〜とする` (rule)                      | The imperative, or `must`                                        | Required    |
| `〜しない`, `〜してはならない`                   | `Do not ...`, or `must not`                                      | Prohibited  |
| `〜を推奨する`                                   | `... is recommended`, or `should`                                | Recommended |
| `〜してよい`, `〜できる` (permission)            | `may`                                                            | Optional    |
| `〜できる` (ability)                             | `can`                                                            | -           |
| `○` / `任意` / `条件付き` (tables)               | `Yes` / `Optional` / `Conditional`                               | -           |
| `必須` / `条件付き` / `選択` (requirement level) | `Required` / `Conditional` / `Optional`. Do not use `Selectable` | -           |

Translate frequently used phrases as follows.

| Source                                         | Translation                                                                                                                                                                                               |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `〜を正本とする`                               | `... is the authoritative source for ...`                                                                                                                                                                 |
| `〜に従う`                                     | `Follow ...`                                                                                                                                                                                              |
| `〜を参照する`                                 | `See ...` (guiding readers), `Refer to ...` (rules)                                                                                                                                                       |
| `〜の場合だけ`, `〜に限り`                     | `Only when ...`                                                                                                                                                                                           |
| `該当がなければ「なし」`                       | `Write “None” if nothing applies`                                                                                                                                                                         |
| `良い例:` / `悪い例:`                          | `Good example:` / `Bad example:`                                                                                                                                                                          |
| `〜など` (illustration)                        | `such as ...`. Do not lose the fact that it is an illustration                                                                                                                                            |
| `見直す` (consider again in order to correct)  | `revise`, or `revisit`. Use `review` only for a review (checking as a phase, role, or viewpoint)                                                                                                          |
| `補う`                                         | `add`, `fill in`, `complete`, and so on, to fit the context. Do not always use `supplement`                                                                                                               |
| `根拠のない具体化`                             | Wording that shows that details without a basis are being added, such as `adding unsupported details`                                                                                                     |
| `見送る`                                       | `defer`, or `leave as is`. Do not use `pass over`                                                                                                                                                         |
| `共通の項目の型・許可値・必須は〜を正本とする` | `... are the authoritative sources for the types and allowed values of the common fields, and for which fields are required`. Do not use `required status`, which is confused with `status` of a document |
| `追加・削除・変更`                             | `add`, `remove`, `change`. Do not translate `削除` (removal) as `reduce`                                                                                                                                  |
| `〜しやすい` (a mistake that is easily made)   | Wording that shows that it is a mistake to avoid, such as `A common mistake is to ...` and `... is easily missed`. Do not use `It is easy to ...`, which reads as a recommendation                        |

Do not squeeze a sentence with three or more interrogatives into one sentence; divide it into a series of questions (e.g. translate `誰が・何を・いつ確かめるか` as `Who checks? What is checked? When is it checked?`).

## 6. What is not translated

| What is not translated                                                                         | Example                                 |
| ---------------------------------------------------------------------------------------------- | --------------------------------------- |
| Command names, arguments, and options                                                          | `specdojo build --only index`           |
| File names, paths, and globs. Do not change the path in a link to a translated document either | `br-rulebook.md`                        |
| Document IDs, term IDs, and item IDs                                                           | `specdojo:br-rulebook`, `PJR-AB12`      |
| Configuration keys, frontmatter keys, and enum values                                          | `depends_on`, `draft`                   |
| Markers and placeholders                                                                       | `_TODO_`, `_UNDECIDED_`, `<project-id>` |
| Product names, names of technical standards, and identifiers in code                           | `Contract-Based Testing`, `Mermaid`     |

In a code block, translate only the lines that contain Japanese, such as comments, labels in diagrams, and utterances in dialogues, and do not change the number of lines. For the speaker names in dialogues, use `You` for `あなた`, and `Orchestrator` for `オーケストレーター`.

In a wikilink, do not change the ID; translate only the display name after `|`.

Outside code blocks too, keep a value in backticks as it is even when it is Japanese, and add an English explanation (e.g. `` `受付済み` (accepted) ``).

## 7. Structure that must not change, and its checks

Match the following structure to the source. `specdojo-docs-lint translation-structure` checks it, and reports a mismatch as an error. This check looks only at Markdown, so check a YAML translation against the source.

| Structure             | What to match                                                                                                                                            |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headings              | Number, order, and levels                                                                                                                                |
| ID                    | `specdojo.id`                                                                                                                                            |
| Links                 | The IDs of wikilinks, the paths of link targets, and the number of times each appears. The language folder and the part from `#` onward are not compared |
| Code blocks           | The number, the language identifiers, the number of lines, and the content of the lines that contain no Japanese                                         |
| Tables                | The number, and the number of rows and columns of each table                                                                                             |
| Version of the source | `source_hash` and `date` exist in `translated_from`, and `source_hash` is the same as that of the current source                                         |

Terms are reported as warnings. When a heading or a column name of a table matches a word in the glossary, it is compared with the translation of that word. A word that appears three times or more in the body of the source is compared with the whole translation. The words whose translated term is not found are shown. For a warning, check in the source whether the word is used in the meaning of the glossary, and correct it only when it is. The naturalness of the translation, the strength of rules, and omissions of content cannot be checked by the tool, so check them against the source.

## 8. Prohibited content

| Prohibited content                                                                      | Reason                                                                                               |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Creating a translation table separate from the glossary                                 | There would be two authoritative sources for translated terms, and they would become inconsistent    |
| Merging or omitting sections, table rows, links, or examples to make translation easier | The translation can no longer be compared with the source, and updated parts can no longer be traced |
| Weakening a required or prohibited rule with `should` or `may`, or the reverse          | Different deliverables would be created from the same kata                                           |
| Matching only `source_hash` to the current source without correcting the translation    | An old translation would be treated as a new one                                                     |

As an exception, when the only change in the source is `status` in the frontmatter and `source_hash` matched the source until just before the change, you may match `source_hash` to the current source without correcting the translation (`specdojo kata confirm` does this automatically only in this case).

## 9. Maintenance rules

- After translating, run the following check until there are no errors. With `--strict`, the exit code is 1 even for warnings.

  ```sh
  npx specdojo-docs-lint translation-structure docs/en/specdojo/rulebooks/br-rulebook.md
  ```

- List the translations that became outdated by changes in the source with `specdojo index stale-translations`. Refer to `index stale-translations` in the [[specdojo:command-reference-deliverables|CLI Command Reference (Deliverables and Planning)]] for how to use it.
- When you change `englishName` in the glossary, check the term warnings of the translations, and correct the translations that use it accordingly.
