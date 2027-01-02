---
specdojo:
  id: specdojo:docs-editing-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: 5cd9394066c8bc89fa9d31d74b6f92bfe1fadb727f4ffbdf33710a37253ec545
    date: "2027-01-02"
---

# Documentation Editing Guide

This guide explains how to set up and use Visual Studio Code (VS Code) and other tools that help you edit the documents handled in SpecDojo.

**Audience**

- Users who create and edit SpecDojo Markdown documents in VS Code (extensions, heading numbers, preview, table formatting, and the section on diagrams)
- People who set up document lint (the section “Setting up document lint”)
- People who build and publish the documentation site (the section “Checking the documentation site”)

**What you will learn from this document**

- How to install the VS Code extensions that help with editing documents and the SpecDojo extension, and what each does
- How to number headings, use the Markdown preview, and format tables
- How to set up document lint, and its validation commands
- How to build the documentation site, the range of the sidebar and search, and how to include documents from product repositories and build in CI
- How to create Mermaid and D2 diagrams, and how to look up the change history of a document

**What to read next**

- See the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the location of documents, and the rulebook concerned for what to write in a deliverable.
- See `Validation` in the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the check commands and what they validate.

## 1. Preparing the VS Code extensions

If you use VS Code, install the following extensions as needed. Using the extensions is a recommendation;
you can also edit the SpecDojo documents themselves in an editor other than VS Code.

| Extension           | Extension ID                     | Role                                                                   | Handling                                                                 |
| ------------------- | -------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| remark              | `unifiedjs.vscode-remark`        | Formats Markdown according to the remark settings                      | Recommended extension of `specdojo-cli`                                  |
| markdownlint        | `davidanson.vscode-markdownlint` | Shows violations of Markdown notation while you edit                   | Recommended extension of `specdojo-cli`                                  |
| Markdown All in One | `yzhang.markdown-all-in-one`     | Adds and updates heading numbers                                       | Install it if you use the steps in “Numbering headings”                  |
| SpecDojo            | `specdojo.vscode-specdojo`       | Displays and follows links by document ID, and formats Markdown tables | Install it manually from a VSIX until it is published on the Marketplace |

When you open the `specdojo-cli` repository in VS Code, it suggests installing remark and markdownlint, which are
listed in `.vscode/extensions.json`. If you use the operations in “Numbering headings”, search for the extension ID of
Markdown All in One on the Marketplace and install it.

### 1.1. Installing the SpecDojo extension from a VSIX

The SpecDojo extension is not published on the Marketplace at present, so create a VSIX and install it in VS Code.
The source of the extension is in the `specdojo/specdojo-vscode` repository. Building and using it requires Node.js 22.17 or later, VS Code 1.85
or later, and the `specdojo` CLI 0.14.0 or later (the authoritative source is `README.md` in that repository).
Clone <https://github.com/specdojo/specdojo-vscode>, and run the following at its root.

```bash
npm ci
npm run compile
npm test
npm run package
code --install-extension vscode-specdojo-0.1.0.vsix
```

If the version of the extension has changed, specify the file name of the VSIX that `npm run package` output.
After installation, reload the VS Code window if necessary. After the extension is published on the Marketplace,
replace these steps with installation from the Marketplace, and add SpecDojo to
the recommended extensions in `.vscode/extensions.json`.

### 1.2. What you can do with the SpecDojo extension

The SpecDojo extension resolves document IDs with `.specdojo/doc-index.json` in the workspace.
If a link is not resolved, run `npx specdojo build --only index` at the root of the repository
to update the index.

| Feature                        | Operation                                                                                                       |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Displaying and following links | Click a SpecDojo document link in Markdown to open the target document. Links in the preview are also supported |
| Opening a document by ID       | Run `SpecDojo: Open Document by ID` from the command palette, and enter the document ID                         |
| Formatting a Markdown table    | Place the cursor inside the table, and run `SpecDojo: Format Markdown Table` from the command palette           |
| Previewing a conversation      | Displays `chat` as speech bubbles, and `chat tui` in the style of a TUI                                         |

Write a document link as `[[id]]` or `[[id|display name]]` in the body. Inside a cell of a Markdown table,
write `[[id\|display name]]` to avoid a conflict with the column separator.

Also write a link to a document of a project in another repository as `[[prj-0002:pjr-xxxx-topic|display name]]`, with the project-qualified doc ID as is and without an alias. The documentation site resolves documents of a project that declares `source_url` in `external_projects` to URLs in the other repository. It displays a qualified ID that it cannot resolve as `[[...]]`, and outputs the ID and the path of the document in a warning. See “Wikilinks across repositories” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for the settings and the rules of resolution.

See the section “Markdown table formatting guide” in this guide for details of table formatting and cautions when you also use Prettier.

## 2. Numbering headings

### 2.1. Numbering all at once with a command (the easiest way)

1. Open the command palette
   - Windows / Linux: `Ctrl + Shift + P`
   - macOS: `Cmd + Shift + P`

2. Enter `section numbers`
3. Run `Markdown All in One: Add/Update section numbers`

This turns, for example,

```md
## Section 1

### Subheading
```

into

```md
## 1. Section 1

### 1.1. Subheading
```

### 2.2. When you want “no number on # (the title), and numbers from ## down”

A common need is to leave the document title (`#`) unnumbered and to number 1, 1.1, and so on from `##`.
In that case, set the range of heading levels first, and then run `Add/Update section numbers` above.

Add this to `settings.json`, for example:

```json
"markdown.extension.toc.levels": "2..6"
```

This makes it easier to target `##` to `######` (a practice in which the title `#` is not “where the numbering starts”).

### 2.3. Cautions (easy to get caught by)

- This feature does not “show numbers only in the display”; it rewrites the heading text itself (as in `## 1. Heading`).
  → If you have written links to headings (`[...](#heading)`) by hand, they may stop matching after numbering.

## 3. Using the Markdown preview

In VS Code, you can check how a Markdown file is displayed
in real time while you edit it.

Always use the preview when you create or review a document.

### 3.1. Basic operations

#### 3.1.1. Opening the preview

- Windows / Linux: `Ctrl + Shift + V`
- macOS: `Cmd + Shift + V`

The preview of the current Markdown file opens.

If you install the SpecDojo extension, the following `chat` block is displayed as speech bubbles, with the user on the right and the other side on the left. If you change it to `chat tui`, it uses a dark background and a monospaced font, and adds `>` to what the user says and `●` to what the other side says.

```chat
You: Please check the settings.

Orchestrator: I checked `specdojo.config.json`.
  The project settings were found.
```

The rules for writing it are as follows.

- Leave one blank line between utterances. It can be rendered without blank lines as well.
- Indent continuation lines. Line breaks and indentation are kept in the display.
- Blank lines between continuation lines (including lines with only spaces or tabs) are skipped, and the continuation lines after them are also included in the preceding utterance.
- You can use inline code in an utterance.

The documentation site also supports the same display. On GitHub, or in VS Code without the extension, it can be read as a code block.

#### 3.1.2. Displaying the editor and the preview side by side (recommended)

- Windows / Linux: `Ctrl + K` → `V`
- macOS: `Cmd + K` → `V`

The screen is split into left and right, laid out as follows.

- Left: editing the Markdown
- Right: preview

When you edit in this mode, changes appear in the preview immediately,
so you can work while checking the layout, tables, and heading structure.

### 3.2. Common mistakes

What you write in Markdown is not always displayed as you expect. Check the following in a split preview or similar.

| Mistake                                                 | How to prevent it                                            |
| ------------------------------------------------------- | ------------------------------------------------------------ |
| Broken table layout                                     | Check the columns of the table in the preview                |
| Wrong nesting of bullets                                | Check the levels of indentation in the preview               |
| Wrong heading levels                                    | Check the outline view of the Explorer                       |
| Paragraphs broken by missing line breaks or blank lines | Check where lines break and paragraphs divide in the preview |

## 4. Markdown table formatting guide

With a table formatter that aligns column widths, a change to one row tends to spread over the whole table and enlarge the Git diff. The
`SpecDojo: Format Markdown Table` command of the SpecDojo VS Code extension does not align column widths, which minimizes needless diffs in the table while keeping its form consistent.
It also avoids unintended conversions such as `_` becoming `\_`.

Choose between them as follows.

- Format a table with few columns (as a guide, 5 or fewer) with an extension that aligns column widths, such as Prettier.
- Use this feature for a table with many columns. In a repository that uses Prettier (such as `specdojo-cli`), insert the comment `<!-- prettier-ignore -->` just before the table to avoid a conflict.

### 4.1. What this feature does

When you format a table, the following rules are applied.

- Removes the spaces around the content of each cell, and puts one space on each side
- Makes the separator row take the form `| --- | --- | --- |` (the alignment specifications `:---`, `---:`, and `:---:` remain)
- Does not adjust column widths automatically
- Does not change the content of cells except for the surrounding spaces (characters such as `_`, `*`, and the `\|` in `[[id\|display name]]` are also kept as is)

#### 4.1.1. Example

Before formatting:

```text
|a|bbb|c|
|-|--|----|
|1|  2|3|
```

After formatting:

```text
| a | bbb | c |
| --- | --- | --- |
| 1 | 2 | 3 |
```

### 4.2. How to use it

#### 4.2.1. Step 1: Place the cursor inside the table

Open the Markdown file, and
place the cursor inside the table you want to format.

> Only the table in which the cursor is placed is formatted.
> No other table in the file is changed.

#### 4.2.2. Step 2: Run the command

Open the command palette.

- Windows / Linux: `Ctrl + Shift + P`
- macOS: `Cmd + Shift + P`

Run the following command.

```text
SpecDojo: Format Markdown Table
```

The table is formatted immediately.

### 4.3. (Optional) Setting a shortcut

If you use it often, you can set your own shortcut.

1. Open `Keyboard Shortcuts`

2. Search for the following command

   ```text
   SpecDojo: Format Markdown Table
   ```

3. Assign the key you like

### 4.4. Cautions

- It supports GitHub Flavored Markdown tables
- It does not affect text outside tables

## 5. Setting up document lint

`@specdojo/docs-lint` is an optional package. The features of the CLI itself, such as the register and exec, do not need it. Only in a repository that uses the checks for SpecDojo documents (such as the schemas of the frontmatter and document structure, and the syntax of diagrams), add it to the development dependencies together with the CLI itself.

```bash
npm install --save-dev specdojo @specdojo/docs-lint
```

The checks of `@specdojo/docs-lint` are divided into two groups. The `markdownlint` subcommand (`npm run lint:md` in `specdojo-cli`) takes care of Markdown notation, and remark (the `remark` subcommand; `npm run lint:fm` in `specdojo-cli`) takes care of the schema checks of the frontmatter and document structure. The schema checks work only as remark plugins, so you need the remark settings to check the frontmatter or structure of documents.

The `markdownlint` subcommand also reports, as `MD063`, tags that stop the build of the documentation site. If you write a word such as `<name>` as is in running text, it is read as an HTML tag that is not closed, and the build of the whole site fails. Put the word on the reported line in code formatting. If you wrote it as an HTML tag, make the opening and closing tags match. The pre-commit created with `config scaffold --lefthook` also runs the same check on staged Markdown if `@specdojo/docs-lint` is present.

In `.remarkrc.yaml` at the root of the repository, refer to the remark plugins through their public exports. The following example checks angle-bracket placeholders, the document structure schema, and the frontmatter schema.

```yaml
plugins:
  - remark-parse
  - - remark-frontmatter
    - type: yaml
      marker: "-"
  - remark-gfm
  - remark-lint
  - "@specdojo/docs-lint/remark/no-unescaped-angle-placeholder"
  - - "@specdojo/docs-lint/remark/md-content"
    - schemas:
        docs/ja/specdojo/schemas/v1/guide-content.schema.yaml:
          - docs/ja/specdojo/guides/*-guide.md
  - - "@specdojo/docs-lint/remark/frontmatter-ajv2020"
    - strict: true
      schemaRules:
        - glob: docs/ja/specdojo/guides/**/*.md
          schema: docs/specdojo/schemas/v1/guide-frontmatter.schema.yaml
          require_frontmatter: true
```

If a schema under `docs/specdojo/` or `docs/ja/specdojo/` in the settings is not in the repository, the plugins and the CLI resolve to the schema bundled with the `specdojo` package. Run the validation commands as follows.

```bash
npx specdojo-docs-lint markdownlint "**/*.md"
npx specdojo-docs-lint remark "docs/**/*.{md,mdx}" --quiet --frail
npx specdojo-docs-lint yaml-schema --modeline
npx specdojo-docs-lint glossary-references
npx specdojo-docs-lint rulebook-schema-enums
npx specdojo-docs-lint history-links
npx specdojo-docs-lint mermaid
npx specdojo-docs-lint d2
npx specdojo-docs-lint active-content
npx specdojo-docs-lint md-content \
  --schema docs/ja/specdojo/schemas/v1/guide-content.schema.yaml \
  --data "docs/ja/specdojo/guides/*-guide.md"
```

`yaml-schema --modeline` and `history-links` end with an error (exit code 1) when there are 0 target files, so that a misspelled glob does not pass. In a repository that has no target files yet, add `--allow-empty`.

`mermaid` and `d2` check the syntax of diagrams. `active-content` warns about notation that runs on the documentation site (see “Rendering only documents you can trust”). For all of them, if you omit the path or glob, `docs/**/*.md` is the target.

## 6. Checking the documentation site

In a repository that needs a VitePress documentation site, install the optional package `@specdojo/docs-site`. If you use only `specdojo`, the CLI itself, you do not need this package.

Building requires the D2 CLI v0.9.0. The kata bundled with the package contain D2 diagrams, so the build fails if the D2 CLI is not installed or its version differs, even when your own repository has no D2 diagrams. Install it first, following “Writing and checking D2 diagrams”. If it is not installed, the development server (`dev`) starts and shows a notice in place of each diagram.

```bash
npm install --save-dev @specdojo/docs-site
npx specdojo-docs-site build .
```

Start the development server with `npx specdojo-docs-site dev .`. `build` and `dev` display the following.

- They display the `docs/` of your repository overlaid on the kata, guides, and references bundled with the package. You do not need to run `kata install --all`.
- For documents that have been ejected, the version in your repository takes priority.
- The bundled documents are served at `/ja/specdojo/`.
- Edits, additions, and deletions in `docs/` while `dev` is running are reflected.

The generated files are output under `.vitepress/`. `specdojo config init` adds only the generated directories to `.gitignore`. See the README of `@specdojo/docs-site` (`packages/docs-site/README.md`) for settings specific to the package, such as the output destination, the content of `.gitignore`, and cleaning up the old location.

### 6.1. Range of the sidebar and search

To limit the amount of information on the site, navigation and search use the following ranges.

- The sidebar shows the SpecDojo documents at `/ja/specdojo/`, and the documents of the target project at `/ja/projects/<project-id>/`.
- `plan.md` and `result.md` of execution records (including `execution/exec/plans/` and `execution/exec/results/` in the old location) are not made into pages; links to them are replaced with links to the authoritative files on GitHub.
- Other execution records, such as events, are made into pages by `build` but are not listed in the sidebar. You reach them from the dashboard of the project through `exec-records.md`. `dev` excludes them by default and includes them with `--with-exec-records`.
- Local search uses the register list `pjr-index` as its entry point, and excludes from the search index the tickets, derived views such as the view by status, management logs, and execution records. To find the text of a ticket, go from `pjr-index` to the ticket.

### 6.2. Including documents of product repositories

When a project declares product repositories in `repos`, `build` and `dev` copy `docs/ja/product/` of each declared repository to `docs/ja/product/<repository name>/` in the tree for viewing, and serve it at `/ja/product/<repository name>/`. See “Including documents in the documentation site” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for how the declaration is read, how paths and document IDs are resolved, and what happens when a repository is not found.

- `docs/ja/product/` of the project repository itself stays at `/ja/product/` as before, with URLs separate from those of the included documents. The sidebar is also divided into a section for each repository (`/ja/product/<repository name>/`).
- Edits, additions, and deletions while `dev` is running are reflected without a restart, both in your own repository and on the product side. The sidebar and `[[id]]` links that change because a page was added or deleted, or because its display name or document ID changed, are up to date after you reload the page. Restart the development server (press `r` in the terminal) when you change the settings, or when you want added documents to appear in the search on the site.

To build a public site in CI, check out the project repository, and also the product repositories at the locations that `repos[].path` points to. The following example is for a case in which the shared settings declare `"repos": [{ "name": "app1", "path": "../app1" }]`.

```yaml
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
        with:
          path: project
      # Check out to the location that repos[].path (../app1) points to.
      - uses: actions/checkout@v5
        with:
          repository: example-org/app1
          path: app1
          # For a private repository, store a token with read permission in secrets and pass it here.
          token: ${{ secrets.APP1_READ_TOKEN }}
      - uses: actions/setup-node@v5
        with:
          node-version: 24
      - run: npm ci
        working-directory: project
      # Put the D2 CLI v0.9.0 on the PATH to convert the D2 diagrams in the bundled kata.
      - run: |
          archive=d2-v0.9.0-linux-amd64.tar.gz
          curl -fsSLO "https://github.com/d2lang/d2/releases/download/v0.9.0/$archive"
          echo "5669ddc46b99e942cc96078f4a4e36d5e62103348f4c05179ede27802fdd87a9  $archive" | sha256sum -c -
          tar -xzf "$archive"
          echo "$PWD/d2-v0.9.0/bin" >> "$GITHUB_PATH"
        working-directory: ${{ runner.temp }}
      - run: npx specdojo-docs-site build .
        working-directory: project
      - uses: actions/upload-pages-artifact@v4
        with:
          path: project/.vitepress/dist
```

If you declare a private repository, the content of its `docs/ja/product/` also appears on the public site. Check that you have placed only documents that may be published there. If you do not publish them, do not check out that repository in the build for publication (the build outputs a warning and skips it).

### 6.3. Rendering only documents you can trust

The documentation site treats every document it renders as trusted. It does not stop the HTML, `script`, and Vue expressions in Markdown; they run in the environment that builds the site and in the browsers of the people who view it. Do not build the site from documents that have not been reviewed. The same applies to the documents of repositories included through `repos` and to documents written by agents.

Find mistakes and oversights before you commit with `active-content` of `@specdojo/docs-lint`.

```bash
npx specdojo-docs-lint active-content
npx specdojo-docs-lint changed md
```

`active-content` checks all of `docs/`, or the paths you specify. `changed md` runs markdownlint on the Markdown you changed, and then the same check on the files under `docs/`. It finds the following four things.

- `script` elements
- Event attributes such as `onclick` and `@click`
- `javascript:` links
- Vue expressions (`{{ }}`) outside code

The results are warnings that show the file, the line, and the reason, and the exit code does not become a failure. Put words you want to show as text in code formatting, and remove anything you do not mean to run. You can keep what you wrote on purpose after confirming it in a review.

- This check is for finding mistakes, not for stopping malicious documents. Even with 0 warnings, it does not replace a review.
- `{{ }}` in a code block written with indentation is evaluated on the site, although there is no warning. Write code that contains `{{ }}` in a code block fenced with backticks.
- Building the site does not run this check. For documents included through `repos`, no warning appears unless you run the check in that repository. Install `@specdojo/docs-lint` in each repository you include, and run the check before you commit or in CI.

## 7. Creating diagrams

Mermaid and D2 diagrams are converted to SVG and displayed on the documentation site. To generate only the Mermaid SVGs, use `npx specdojo-docs-site mermaid .`.

### 7.1. Choosing a diagram tool

Choose the tool by the purpose and complexity of the diagram. Agents must also follow these criteria when creating or correcting diagrams.

| Tool    | When to choose it                                                                                                              | Authoritative source                 |
| ------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| Mermaid | Simple diagrams, state transition diagrams, sequence diagrams, and so on, with up to roughly 20 nodes and 20 edges             | `mermaid` code block in the Markdown |
| D2      | Structure diagrams with many nodes and edges, diagrams with much nesting, and diagrams whose layout is hard to read in Mermaid | `d2` code block in the Markdown      |
| draw.io | Still more complex diagrams whose layout a person wants to decide, and diagrams for presentations                              | Uncompressed `.drawio`               |

The figure of 20 is a guide for when to switch. If a diagram is read for more than one purpose, consider splitting it as well as changing the tool. Automatic export from draw.io will be provided separately, so for now prepare the SVG for display by hand.

### 7.2. Composing Mermaid diagrams

Mermaid 12 in docs-site uses ELK as its default layout. ELK divides the elements into layers and routes the edges at right angles even in a complex diagram, so normally do not add a layout specification to each diagram. If an existing diagram specifies `dagre` in `config`, give priority to the intent of that diagram. Do not use other ELK algorithms such as `elk.stress`, because elements may overlap.

If the edges in one diagram exceed about 20, split the diagram by purpose, or use `subgraph` to show which relationships belong together. For a diagram that gathers arrows from the surroundings to a central element, an `architecture` diagram lets you specify the side to connect for each edge. `T` is the top, `B` the bottom, `L` the left, and `R` the right.

```mermaid
architecture-beta
    service top(cloud)[Top]
    service bottom(database)[Bottom]
    service left(internet)[Left]
    service right(disk)[Right]
    service center(server)[Center]

    top:B --> T:center
    bottom:T --> B:center
    left:R --> L:center
    right:L --> R:center
```

To show the name of a relationship, label the edge, as in `left:R -[Registration]-> L:center`. The built-in icons of an `architecture` diagram are `cloud`, `database`, `disk`, `internet`, and `server`. Other Iconify icons require an icon pack to be registered on the display side, so do not use them in an environment where it is not registered.

For a diagram that arranges elements in a grid, you can use a `block` diagram. Elements tend to be packed closely, so put `space` where you want one empty column, and `space:<number of columns>` for several.

```mermaid
block
    columns 3
    a["A"] space b["B"]
    space center["Center"] space
    c["C"] space d["D"]
```

### 7.3. Writing and checking D2 diagrams

`build` and `dev` export `d2` code blocks to SVG. Get the D2 CLI for your OS (Linux, macOS, or Windows) from the [official release of D2 v0.9.0](https://github.com/d2lang/d2/releases/tag/v0.9.0), put it on the PATH, and confirm that `d2 version` shows `0.9.0`. In a Dev Container generated by `specdojo`, it is installed when the container is created. For how to add it to an existing `.devcontainer/`, see “Default settings of the editor, tmux, and the container” in the [[specdojo:remote-host-development-guide|Always-On Host Operation Guide]]. In the Dev Container of `specdojo-specdojo`, it is installed when you rebuild the container. On Linux with `specdojo-cli` cloned, you can also use `sh .devcontainer/install-d2.sh "$HOME/.local/bin"` at its root.

````markdown
```d2
direction: right
client: User
system: System {
  api: API
  db: Database {shape: cylinder}
  api -> db: Read/write
}
client -> system.api: Request
```
````

Note the following when writing a diagram.

- Keep the diagram complete within the code block, and do not import external files.
- Only the root diagram is exported. Do not use layers, scenarios, or steps.
- The Markdown display on GitHub does not convert it to a diagram, so check it on the documentation site.

See the README of `@specdojo/docs-site` for the default layout, the output destination and public URL of the SVG, and the command that generates only the SVG.

Check the syntax with `npx specdojo-docs-lint d2`, or with `npx specdojo-docs-lint d2 '<Markdown path or glob>'` to narrow the targets. It reports the line number of the opening fence and the error, and an invalid diagram makes it exit with code 1. If there is a document that contains D2, it also fails when the CLI is not installed or its version differs. It does not need a browser.

In `specdojo-cli`, D2 is checked by `lint:d2` and `check` of npm, the commit hook (`lefthook.yml`), and CI (`.github/workflows/deploy.yml`). In `specdojo-specdojo`, it is also checked by the parent validation (`lint-d2` in `.specdojo/exec-defaults.yaml`).

## 8. Looking up the change history of a document

In a project with many recording commits for the register, changes to documents are buried when you use `git log` alone. Use `npx specdojo index history <doc-id>`.

- It outputs only the commits related to that document, newest first, following renames.
- From the item ID in `Refs:` on each line, you can trace the change to the ticket in the register.
- To see the recording commits as well, add `--include-register`.

Displaying the last update and history on each page of the documentation site would load every build with as many git calls as there are documents, and the history would be incomplete in a shallow clone. For these reasons it is not built in at present, and this command fills the gap.
