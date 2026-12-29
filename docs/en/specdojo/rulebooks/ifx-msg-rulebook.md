---
specdojo:
  id: specdojo:ifx-msg-rulebook
  type: rulebook
  deliverable_type: api
  status: draft
  target_format: yaml
  recipe: not-needed
  template: specdojo:ifx-msg-template
  sample: specdojo:ifx-msg-sample
  translated_from:
    locale: ja
    source_hash: 2ec88fceeeadc1cc641b02d15d5c5ae78c522e04958d152cb24ad95dfdb552d0
    date: "2026-12-28"
---

# External Message Specification Rulebook

This document defines the criteria for defining asynchronous message integration with an external system (such as logistics, accounting, and headquarters) in one YAML file of AsyncAPI and CloudEvents. In this document, this YAML is called a “message specification”.

## 1. General policy

- **One file per integration**: Make one file the set of events and channels used by one row of `ifx-index` (one external integration). Even with the same broker, use separate files for events whose publisher, subscriber, or business purpose differs.
- **The minimum sufficient for agreement with the external side**: The minimum sufficient means that, with this file alone, the subscriber can receive the events, and process them while judging duplicates, order, and gaps.
- **Reasons for choosing the formats**: AsyncAPI is used because channels and directions can be written independently of the protocol. CloudEvents is used for the envelope because the names of the event attributes (`id`, `source`, `type`, and `time`) can be shared with the partner, and can be used for judging duplicates and identifying versions.
- **Boundary with synchronous APIs**: Define an integration that waits for a response to a request in `ifx-api` ([[specdojo:ifx-api-rulebook|External API Specification Rulebook]]). This specification covers notifications of facts that have occurred, and instructions that do not wait for a response.
- **Common operation**: Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for promotion of `status` and approval, and for revision and retirement; they are not restated in this document.

## 2. Position in the documentation

- This is the detailed specification that `interfaces[].spec_ref` in `ifx-index` ([[specdojo:ifx-index-rulebook|External System Interface List Rulebook]]) points to. Decide the purpose, direction, and handling of failures of the integration in the list, and decide the contract of the events in this specification.
- Order of creation: Place the row of the integration in `ifx-index`, create this specification with the unresolved matter left as `spec_ref: TBD`, and then put the created ID in `spec_ref`.
- Parties to the agreement: DEV (the developer) on the side of your own system creates the contract with advice from ARC (the technical mentor), and agrees on it with the contact points of the publisher and subscriber. The PO decides whether to adopt it for the business and its promotion to `ready`. The conditions for making it `ready` are that no `_UNDECIDED_` remains and that the check of the structure with a validator is finished.

## 3. File naming and IDs

- Location: `020-external-interface-specs/` in the product documents. Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the directory structure.
- Make the filename `ifx-msg-<term>.yaml` (e.g. `ifx-msg-stock-changed.yaml`), and the local part of the ID `ifx-msg-<term>`. Make `<term>` a kebab-case name that represents the business purpose of the event, and do not include a version or status.
- When you change the id or filename, align `spec_ref` in `ifx-index`, the other specifications that refer to it in `based_on`, and the display page of the YAML (`generated/<name>.md`, regenerated with yaml-pages) in the same change.
- The ID of the bundled completed example, `specdojo:ifx-msg-sample`, is an exception to the naming, and is not used as a reference from an actual `ifx-index`.

## 4. Recommended frontmatter

Because the file is standalone YAML, place the metadata in `x-spec-meta`. Place `# specdojo-schema: none reason=external-asyncapi` on the first line of the file. This line shows that the structure of AsyncAPI is not validated with a SpecDojo schema; the check of `x-spec-meta` is not skipped.

| Field      | Value                                               | Required | Description                                                                                                                       |
| ---------- | --------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `id`       | `ifx-msg-...`                                       | Yes      | Message specification ID                                                                                                          |
| `type`     | `api`                                               | Yes      | Fixed                                                                                                                             |
| `rulebook` | `specdojo:ifx-msg-rulebook`                         | Yes      | Declares the ID of this rulebook                                                                                                  |
| `status`   | Value in the Document Metadata Standard             | Yes      | Status                                                                                                                            |
| `based_on` | List of the IDs of the documents that are the basis | Yes      | List of the IDs of the documents that are the basis. Include at least the ID of the `ifx-index` that refers to this specification |

## 5. Content requirements

The defaults are 2.6.0 for AsyncAPI and 1.0 for CloudEvents. DEV chooses AsyncAPI 3.x, in agreement with ARC, only when it has been confirmed that the validators and code generation of both the publisher and the subscriber support it.

| Target key            | Requirement level      | What to define as the contract                                                                                                                                                        |
| --------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `asyncapi`            | Required               | `2.6.0`, or the agreed version                                                                                                                                                        |
| `info.title`          | Required               | Name from which the business purpose of the event is clear                                                                                                                            |
| `info.version`        | Required               | Version of the contract (`MAJOR.MINOR.PATCH`)                                                                                                                                         |
| `info.description`    | Required               | Name of the corresponding integration in `ifx-index`, the publisher and subscriber, the guarantees of delivery and order, the handling of duplicate reception, and unresolved matters |
| `x-spec-meta`         | Required               | The keys in the table of Recommended frontmatter                                                                                                                                      |
| `defaultContentType`  | Required               | Default format of the messages                                                                                                                                                        |
| `servers`             | Optional               | Protocol and type of the connection destination. If the connection destination is undetermined, omit it or use an example domain (`example.com`)                                      |
| `channels`            | Required (one or more) | Channel name, `description` (the trigger of occurrence), direction (`publish` / `subscribe`), and reference to the `message`                                                          |
| `components/messages` | Required (one or more) | `name`, `title`, `contentType`, and `payload`                                                                                                                                         |
| `components/schemas`  | Required               | Schemas of the CloudEvents envelope and of `data`                                                                                                                                     |

The names of the CloudEvents attributes are fixed by the specification, so do not convert them to snake_case.

| Attribute         | Requirement level | Content                                                                                                    |
| ----------------- | ----------------- | ---------------------------------------------------------------------------------------------------------- |
| `specversion`     | Required          | `"1.0"`                                                                                                    |
| `type`            | Required          | Event type. Add the version to the end (e.g. `com.kinuya.stock.changed.v1`)                                |
| `source`          | Required          | Where the event occurred (URI reference, e.g. `/inventory`)                                                |
| `id`              | Required          | Event ID. Make it unique in combination with `source`; the subscriber judges duplicates by the combination |
| `time`            | Required          | Time of occurrence (RFC 3339)                                                                              |
| `datacontenttype` | Required          | Format of `data`. Fix the value with `enum` (e.g. `application/json`)                                      |
| `subject`         | Optional          | String that identifies the target                                                                          |
| `data`            | Required          | Business payload. Make the property names snake_case                                                       |

## 6. Writing guidance

### 6.1. Direction, and sender and receiver

- In AsyncAPI 2.6.0, `subscribe` represents “the application publishes, and users can subscribe”, and `publish` represents “users send, and the application receives”. To prevent misreading of the direction, write the publisher and subscriber by name in `description` of the channel.
- Good example: Write “Publisher: inventory management on the shop device. Subscriber: inventory aggregation at headquarters”.
- Bad example: Place only `subscribe`, and do not write which system sends.

### 6.2. When to use each format

- The default is the structured mode of CloudEvents (sending the envelope and `data` as one JSON), and `contentType` in `components/messages` must be `application/cloudevents+json`.
- `defaultContentType` represents the default for messages without `contentType`, and `datacontenttype` represents the format of `data`. Write the relationship among the three values in `info.description`.
- When you use the binary mode (sending the attributes in the headers of the protocol), make `contentType` the format of `data`, and write the mapping of the headers in `description` of the message.

### 6.3. Delivery guarantees and duplicates

- Write the delivery guarantee (such as at-least-once) and the range in which the order is guaranteed (e.g. only within the same `subject`) in `info.description`.
- Write the handling, for example that the subscriber discards duplicates by the combination of `source` and `id`, and judges a reversal of order by `time`.
- Write the lower limits of the numerical values in `data` and the format of the identifiers (`pattern`), so that the subscriber can judge invalid values.

### 6.4. Versions and revision

- For a change that keeps compatibility (adding an optional field to `data`), raise MINOR of `info.version`. Write the premise that the subscriber ignores unknown fields.
- For a change that breaks compatibility, raise MAJOR of `info.version` and the version in `type` (`.v1` → `.v2`), agree with the partner on the period in which events of the old version are published in parallel and on the notice of retirement, and leave them in the notes of `ifx-index`.

### 6.5. Unresolved matters and verification

- Write unresolved matters with `_UNDECIDED_`, provisional content with `_ASSUMPTION_`, and unchecked matters with `_TODO_` in comments, and show where to check and the matters to resolve before making the specification `ready`.
- The structure of this file is not validated by `validate:schema`. Each time you create or revise it, check the structure with a validator that supports the version of AsyncAPI (e.g. `validate` of the AsyncAPI CLI), and leave the validator used and the result in the execution record.

## 7. Prohibited content

| Prohibited content                                                                          | Reason                                                                               |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Writing physical DB table names, physical column names, or full SQL statements              | They are internal implementation, and are not a matter to agree on with the partner  |
| Writing implementation class or function names, or the internal module structure            | The contract would have to be revised each time the implementation changes           |
| Listing UI operations word for word                                                         | They duplicate the authoritative source of the screen specifications                 |
| Writing an actual connection destination, credentials, or contract information in `servers` | Connection destinations and secrets leak from the document                           |
| Changing the CloudEvents attribute names to snake_case or the like                          | The partner can no longer interpret them as the attributes in the specification      |
| Making a change that breaks compatibility without raising the version in `type`             | The subscriber cannot distinguish it from the old version, and the processing breaks |
