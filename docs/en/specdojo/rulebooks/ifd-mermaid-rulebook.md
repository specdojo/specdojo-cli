---
specdojo:
  id: specdojo:ifd-mermaid-rulebook
  type: rulebook
  deliverable_type: architecture
  status: draft
  target_format: markdown
  recipe: specdojo:ifd-recipe
  sample: specdojo:ifd-sample
  template: specdojo:ifd-template
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: beacd401c017c21ec6ad31a6e00c4c1eaf80d0a1f04af47f326e1e6731965b00
    date: "2026-12-28"
---

# Infrastructure Diagram (IFD) Rulebook Using Mermaid

This document defines the rules for agreeing on the execution environment, the network and trust boundaries, and the main communication paths.

## 1. General policy

- Map the higher-level elements to execution locations, and distinguish facts, assumptions, and unresolved matters about the placement.
- Even on the same host, distinguish boundaries whose managing party or range of reachability differs.
- Show communication at a level of detail at which the range affected by a failure and the verification targets can be identified.
- Do not include CIDRs, IP addresses, ports, numbers of machines, versions, authentication values, firewall or IAM settings, or command syntax; delegate them to the authoritative sources for technology configuration, integration, and operations.
- Common operation: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for promotion of `status` and approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the verification viewpoints of the deliverable.

## 2. Term definitions

| Term                           | Meaning in this document                                                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Network boundary               | A division at which the route of access or the connection conditions change. It does not necessarily match the physical configuration |
| Logical zone                   | A division for considering the managing party, the range of publication, and the conditions for taking information out                |
| Higher-level structure diagram | An input that defines responsibilities. Do not equate logical containers with runtime containers                                      |

## 3. File naming and IDs

- The filename must be `ifd-<target>.md`, and `id` must correspond to its stem. The [[specdojo:docs-structure-guide|Documentation Structure Guide]] is authoritative for the common rules.
- Separate the node IDs of Mermaid from the display names, and keep the IDs of the same elements and paths when you revise the diagram.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field                    | Value                               | Required | Description                                                                                                                                                                                                                     |
| ------------------------ | ----------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rulebook`               | `specdojo:ifd-mermaid-rulebook`     | Yes      | Specify the ID of this rulebook                                                                                                                                                                                                 |
| `based_on`               | Higher-level structure diagram      | Optional | The higher-level structure diagram that is the direct basis. Do not include documents that are only references. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |
| `part_of` / `supersedes` | ID of the parent or the old version | Optional | Write when there is a membership or replacement relationship                                                                                                                                                                    |

## 5. Content requirements

The template is the authoritative source for the skeleton. The following are the conditions that the content must satisfy.

| Content                                                      | Requirement level | Assessment condition                                                                                                                                                                                                                             |
| ------------------------------------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Overview                                                     | Required          | The target environment, what is decided with the diagram, the higher-level input, and what is out of scope can be identified                                                                                                                     |
| Infrastructure diagram                                       | Required          | Shows the execution locations, the necessary boundaries, and the main paths in Mermaid, and explains directions, line types, and omissions in a legend                                                                                           |
| Definitions of placement and boundaries                      | Required          | Maps the managing party, the information kept, and the reachability conditions to each element, and shows whether each higher-level element is placed or out of scope. For an alternative placement, shows the conditions under which it applies |
| Communication paths and information boundaries               | Required          | The path IDs, starting points, and end points correspond between the diagram and the body, and the purpose, the key points of the information, the conditions of use, and the authoritative source for details can be traced                     |
| Technical premises, constraints, and verification viewpoints | Required          | Shows the premises of isolation, authentication, and publication, and the impact of failures and what to observe for each boundary                                                                                                               |
| Notes / future issues                                        | Conditional       | When there are assumptions or unresolved matters, leaves the open questions and their impact (interim handling)                                                                                                                                  |

### 5.1. Rules for drawing in Mermaid

- Use `flowchart LR`. Point arrows from the main starting point to the end point, and include the response in the same line. Use a separate line only for an independent start in the opposite direction.
- Use at most three levels of `subgraph`, draw only the necessary boundaries, and state explicitly what each frame divides.
- Make the role the subject of a display name, and add the product name in the form “Inference service (product name)”.
- As a rule, use a rectangle for a process, a cylinder for a DB, and a rounded rectangle for file storage, and do not let meaning rest only on shape, color, or emoji.
- Give each path label an ID and the purpose of the communication, and do not use only a protocol name. When you use different line types, define them in the legend.
- When you omit a relay and draw a single line, explain the relay and the reachability conditions near the diagram, so that it is not misread as a direct connection.
- For colors, unify the classification of roles with `classDef`. When crossings get in the way of decisions, split the range, and map the shared elements and path IDs.
- Checking the diagram: Check the syntax of all Mermaid blocks in the “Infrastructure diagram (Mermaid)” section with `npx specdojo-docs-lint mermaid`, and check in a rendered preview that the display names, path labels, and frame names can be read, and that the containment of the frames matches “Definitions of placement and boundaries”.

## 6. Writing guidance

### 6.1. Overview

Choose the target environment and the range of decisions first. A good example is “Shows the range that can be reached from the shop device to the shared service, and is used to isolate the cause when communication is lost”. A bad example is “Explains the whole system”.

### 6.2. Infrastructure diagram

Decide how to separate the frames by which of the execution location, the connection conditions, and the managing party changes each time you cross a frame. A good example is “Put the shop device and the external storage service in separate frames, and make the record that is sent the label”. A bad example is “Put the external service in the frame of the device too, because it is the same product”.

### 6.3. Definitions of placement and boundaries

Add the management responsibilities and the information kept that are not in the diagram. The recommended columns are “Environment and element in the diagram”, “Higher-level element”, “Managing party”, and “Information and reachability conditions”. A good example is “A proposal in which work records stay on the device, and only what is to be sent is passed outside”. A bad example is “It is safe because it is in a Private frame”.

When an alternative placement is an option, check what information will be kept and what will be reachable after the replacement. A good example is “Execute the same role on the host, and check the range that can be written again”. A bad example is “Put a process with the same name in both environments, and do not show the conditions under which each runs”.

### 6.4. Communication paths and information boundaries

Do not mix conditional external dependencies with paths that are always required. The recommended columns are “Path ID”, “Starting point → end point”, “Purpose and information”, and “Conditions of use and where details are delegated”. A good example is “Send a copy outside only when sharing, and define the contract for connection and authentication in the integration specification”. A bad example is “Synchronize all data”.

### 6.5. Technical premises, constraints, and verification viewpoints

Connect the conditions under which a boundary holds with what to observe when it breaks. A good example is “Observe separately that another host cannot be reached, that a response is missing, and that saving failed”. A bad example is “The tunnel connects, so the work succeeds too”. Distinguish the input to the verification design from the evidence of what has been verified, and do not redefine thresholds or recovery commands.

### 6.6. Notes / future issues

Make the impact specific by where the unclear point takes effect: the placement, the boundaries, or the paths. A good example is “Because where to publish is undecided, the publication path is an assumption, and the frame and path are corrected once it is decided”. A bad example is “Consider later”.

## 7. Prohibited content

| Prohibited content                                                                                                                                     | Reason                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Changing the responsibilities in the higher-level diagram, or deciding business decisions, whether to publish, or adoption of products without a basis | -                                                                                                         |
| Guaranteeing isolation, authentication, or that no information is kept, only from the existence of a logical zone or a tunnel                          | -                                                                                                         |
| Duplicating the values, syntax, or structure of detailed settings, schemas, or references                                                              | They are delegated to the authoritative sources for technology configuration, integration, and operations |
| Including secret values or connection destinations specific to an individual                                                                           | -                                                                                                         |
