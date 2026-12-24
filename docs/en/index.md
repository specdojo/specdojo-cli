---
specdojo:
  translated_from:
    locale: ja
    source_hash: 7972d6d4d8e90be5d88c829641efe55275260e639d18839c4e6373584ae22819
    date: "2026-12-25"
---

# SpecDojo English Documentation

SpecDojo is a dojo for Spec-Dō, "the way of specification".
It systematizes the specifications and designs needed to build and improve products, so that people can understand the reasons behind decisions, and generative AI and tools can create, verify, and update deliverables reliably. For spec-driven development tools, SpecDojo covers the specification and design system upstream of them.

**Record, give it form, and keep sharpening it.**

## Role of this page

This page is the entrance to the English documentation site.
It gives an overview of SpecDojo and leads to the guides and references that fit your purpose.

The authoritative sources are `README.md` for the overview of the repository and how to get SpecDojo, the [Quick Start Guide](./specdojo/guides/quick-start-guide.md) for the specific setup procedure, and the [Documentation Structure Guide](./specdojo/guides/docs-structure-guide.md) for where documents are placed. This page does not repeat their details.

## Getting started

Start with the document that fits your purpose.

| Purpose                                                          | Document to read                                                                       |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Understand the overall picture of SpecDojo                       | [Overview Guide](./specdojo/guides/specdojo-overview-guide.md)                         |
| Install the tools for your environment                           | [Environment Setup Guide](./specdojo/guides/environment-setup-guide.md)                |
| Set up the CLI and try the basic flow                            | [Quick Start Guide](./specdojo/guides/quick-start-guide.md)                            |
| Look up configuration keys and the commands you need             | [SpecDojo Configuration Reference](./specdojo/references/specdojo-config-reference.md) |
| Decide the classification, life cycle, and location of documents | [Documentation Structure Guide](./specdojo/guides/docs-structure-guide.md)             |
| Check the role of the CLI and its typical operations             | [Waza Guide](./specdojo/guides/waza-guide.md)                                          |
| Look up the types and purposes of deliverables                   | [Deliverables Reference](./specdojo/references/deliverables-reference.md)              |
| Look up the location of each file                                | [Directory Layout Reference](./specdojo/references/directory-layout-reference.md)      |

To find documents from what you want to do, see "What to read next by purpose" in the [Overview Guide](./specdojo/guides/specdojo-overview-guide.md).

## Main areas of the documentation

| Area                     | Content                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `specdojo/`              | Policies, common conventions, rules for each deliverable, creation procedures, templates, samples, and guides |
| `projects/<project-id>/` | The purpose, plans, decisions, and execution records of each project                                          |
| `product/`               | The current requirements, specifications, design, quality assurance, and operations of the product            |
