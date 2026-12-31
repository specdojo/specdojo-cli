# SpecDojo

English | [日本語](https://github.com/specdojo/specdojo-cli/blob/main/README.ja.md)

**Record, give it form, and keep sharpening it.**

SpecDojo is a dojo for practicing Continuous Specification Engineering (CSpE, nicknamed Spec-Dō, "the way of specification"). You record decisions and work in a register, turn them into specifications, designs, and code together with AI, and keep them current through operations. For spec-driven development tools, SpecDojo covers the specification and design system upstream of them.

It is also an open-source toolkit that aims to make civic tech sustainable by reducing comprehension debt: the extra effort caused by losing why something was built and decided. Its kata help you reconstruct specifications from existing code and records, separate evidence from assumptions, and confirm them with people. See the [Civic Tech Starter Guide](https://docs.specdojo.org/en/specdojo/guides/civic-tech-starter-guide.html).

## What you can do

- **Keep a register**: record work, decisions, issues, questions, and risks as one Markdown file each. The files stay readable in Git even without SpecDojo.
- **Work through conversation**: tell the bundled orchestrator what you want, and it runs the CLI for you. It asks for approval before changing state. It never runs `git push` directly; with your approval, it pushes only the branches that `guarded-push` allows.
- **Delegate to AI in isolation**: agents work in a separate Git worktree, and you review the result before closing the item.
- **Grow into kata**: create deliverables with more than 100 writing rules, procedures, samples, and templates, adding only what you need. Kata without an English version yet are used in Japanese (`kata list` marks them `ja (fallback)`).
- **Grade and review**: `grade run`, included in the npm package, evaluates document quality, and `review` judges whether a task is complete. `grade` is experimental: its options and output may change between versions.

| Dojo term | SpecDojo mechanism                                                                |
| --------- | --------------------------------------------------------------------------------- |
| Kata (型) | Rulebooks, recipes, samples, and templates that define how to create deliverables |
| Waza (技) | The `specdojo` CLI for recording, creating, grading, and reviewing                |
| Ryu (流)  | The `approach` that decides, per task, how closely the work follows the kata      |

## Getting started

You need Node.js 22.17 or later, npm, Git, and the CLI of your AI agent. This example adds an FAQ section to an existing website repository, `landing-page`, with Claude Code. For OS-specific setup (including Windows), other agents, and Dev Containers, see the [Environment Setup Guide](https://docs.specdojo.org/en/specdojo/guides/environment-setup-guide.html).

1. **Install.** Create a project repository next to `landing-page/`, so that SpecDojo's records stay out of the product's Git history.

   ```sh
   cd landing-page-workspace   # the directory that contains landing-page/
   mkdir landing-page-specdojo
   cd landing-page-specdojo
   git init -b main
   npm init -y
   npm install --save-dev specdojo
   ```

2. **Set up.** Choose the language (`ja` or `en`), then answer with `claude` as the provider and a nickname of your choice. Commit the resulting foundation to `main` yourself.

   ```sh
   npx specdojo init
   git add .
   git commit -m "chore: initialize SpecDojo"
   ```

3. **Start the orchestrator.** From here on, you can ask it in your own words, for example "Create a project and file a todo to add an FAQ section". The orchestrator creates the project, creates the integration branch `project/prj-0001/develop` from `main`, and switches to it. It does not commit to `main`. The commands below do the same by hand.

   ```sh
   npm run orch:opus
   ```

   ```sh
   git switch -c project/prj-0001/develop main
   npx specdojo init --exec --provider claude --project prj-0001
   git add .
   git commit -m "chore: add project prj-0001"
   ```

4. **File the work.** The command prints the item ID. Use it in place of `PJR-XXXX` below.

   ```sh
   npx specdojo register add --project prj-0001 --type todo \
     --title "Add a frequently asked questions (FAQ) section" --topic add-faq-section --commit
   ```

5. **Connect the product repository.** Add `repos` to `projects.prj-0001` in `.specdojo/specdojo.config.json`. Set `integration_branch` to the branch that receives finished work (`develop` if you use Git flow).

   ```json
   "repos": [{ "name": "landing-page", "path": "../landing-page", "integration_branch": "main" }]
   ```

6. **Write the done criteria** in the item file under `docs/ja/projects/prj-0001/controls/project-register/`, then commit both changes and let AI do the work. `init` always places projects under `docs/ja/`, whatever language you chose, because that is its fixed default location; the files themselves are written in your language.

   ```sh
   git add .
   git commit -m "chore: connect landing-page and define done criteria"
   npx specdojo exec run --project prj-0001 --register PJR-XXXX --worktree
   ```

7. **Check and close.** Review the commit and the page yourself, then close the item. Closing stops when the item's work items table has a row where `_TODO_` remains, or a row that is not `done` and has no reason in the notes column, so fill those in and commit before you close. A `_TODO_` left in any other section only gives a warning, and the close goes ahead. File anything you noticed as the next item.

   ```sh
   git -C ../landing-page log -1 --stat --first-parent
   npx specdojo register close --project prj-0001 --id PJR-XXXX \
     --conclusion "Added the FAQ section and checked it locally" --commit
   ```

To upgrade, inspect the plan with `npx @specdojo/update --dry-run`, then run `npx @specdojo/update`. To check only distributed files, use `npx specdojo update --files-only`. Changes are listed in the [CHANGELOG](https://github.com/specdojo/specdojo-cli/blob/main/CHANGELOG.md) (Japanese).

## Documentation

The details live on the documentation site. The [English edition](https://docs.specdojo.org/en/) is a translation; the [Japanese edition](https://docs.specdojo.org/ja/) is the source of truth.

- [specdojo.org](https://specdojo.org/) (Japanese): the ideas behind SpecDojo and how to begin
- [Environment Setup Guide](https://docs.specdojo.org/en/specdojo/guides/environment-setup-guide.html): preparing macOS, Linux, WSL, Windows, and Dev Containers
- [Quick Start guide](https://docs.specdojo.org/en/specdojo/guides/quick-start-guide.html): from installation to schedules and routines
- [Overview Guide](https://docs.specdojo.org/en/specdojo/guides/specdojo-overview-guide.html): the big picture, and what to read for each purpose
- [SpecDojo's philosophy](https://docs.specdojo.org/en/specdojo/philosophy/specdojo-philosophy.html): the definition of CSpE and comprehension debt
- [Orchestrator Operation Guide](https://docs.specdojo.org/en/specdojo/guides/orchestrator-operation-guide.html): launch settings per agent, approvals, and pushing
- [CLI Command Reference](https://docs.specdojo.org/en/specdojo/references/command-reference.html) and [Configuration Reference](https://docs.specdojo.org/en/specdojo/references/specdojo-config-reference.html)

## License and feedback

SpecDojo is released under the [MIT License](https://github.com/specdojo/specdojo-cli/blob/main/LICENSE). [Issues](https://github.com/specdojo/specdojo-cli/issues) are welcome. Because SpecDojo distributes instructions for AI agents and reviewing external changes carries a high verification burden, we are not accepting pull requests at this time. Please submit change proposals through an issue (see [CONTRIBUTING.md](https://github.com/specdojo/specdojo-cli/blob/main/CONTRIBUTING.md) for details).
