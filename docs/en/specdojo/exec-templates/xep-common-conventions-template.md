## edit: conventions for editing deliverables

<!-- plan-essentials:start -->

- The source of truth for judging redundancy is `vp-arc-conciseness` in [[specdojo:pm-review-viewpoints|Common review viewpoints]].
- Do not write repetitions of the same point, explanations given both in a table and in the text, sentences that trace a diagram, background the purpose does not need, or restatements of a source of truth. Remove existing ones, merge them, or replace them with a reference.
- Keep the background, constraints, exceptions, and done criteria that a decision needs, and do not cut text only for its length.
- Do not correct a generated copy (a file that a commit hook or a generation script rebuilds from its source of truth). Correct the source of truth. If you correct only the copy, it goes back to the content of the source of truth at commit time, the change is lost, and the run stops at integration. If the source of truth is protected configuration that you cannot correct, leave the copy as it is too, and write the proposed change in the handoff (in a pipeline, the `handoff` of the report).
- When you edit a YAML deliverable, write it according to the schema `_SCHEMA_REF_`. Only when `package.json` has a `validate:schema:file` script, check it against the schema with `npm run validate:schema:file -- --schema _SCHEMA_REF_ --data <target file>`. If a check you ran reports an error, fix it before you complete the task.

<!-- plan-essentials:end -->

- If the plan has a Project context chapter, the documents listed there are references for the premises shared across the project. Do not copy them to `based_on` in the frontmatter of the deliverable. Reflect the premises you took from them in the text.
- `based_on` in the frontmatter of a deliverable can hold only the preceding deliverables in the transitive closure of its `depends_on`. If you write an ID outside the closure, `catalog validate` reports an error that `based_on` is not in the transitive closure of `depends_on`, and the commit is blocked. If you need to add to `based_on`, do not copy the ID yourself. Record it in the result as a missing basis.
- When you edit a Markdown deliverable, format it with `npx prettier --write <target file>` only when Prettier is installed. Run `npx markdownlint <target file>` only when `markdownlint-cli` or `markdownlint` is installed. In a repository that uses `markdownlint-cli2`, run the CLI2 command that the repository defines. If a check you ran reports an error, fix it before you complete the task.
