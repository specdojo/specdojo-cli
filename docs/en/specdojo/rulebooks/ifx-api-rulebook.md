---
specdojo:
  id: specdojo:ifx-api-rulebook
  type: rulebook
  deliverable_type: api
  status: draft
  target_format: yaml
  recipe: not-needed
  template: specdojo:ifx-api-template
  sample: specdojo:ifx-api-sample
  translated_from:
    locale: ja
    source_hash: 078ed96d0e416075a47bf521ae7f76974d4937105208fc4a030f057a6a675dc2
    date: "2026-12-28"
---

# External API Specification Rulebook

This document defines the criteria for defining one REST API interface that integrates synchronously with an external system (such as headquarters, suppliers, accounting, and logistics) in one YAML file in OpenAPI format.

## 1. General policy

- **One file per integration**: Make one file the contract for the REST API used by one row of `ifx-index` (one external integration). Even with the same partner, use separate files for integrations whose state after success and impact of failure differ.
- **The minimum sufficient for agreement with the external side**: Write only the items used for the decision on agreement. The minimum sufficient means that, with this file alone, the partner can create requests and decide the next action for each state of the response.
- **Out of scope**: Define asynchronous message integration in `ifx-msg` ([[specdojo:ifx-msg-rulebook|External Message Specification Rulebook]]), file exchange in `ifx-file`, and the startup of an external CLI in `ifx-cmd` ([[specdojo:ifx-cmd-rulebook|External Command Integration Specification Rulebook]]).
- **Common operation**: Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for promotion of `status` and approval, and for revision and retirement; they are not restated in this document.

## 2. Position in the documentation

- This is the detailed specification that `interfaces[].spec_ref` in `ifx-index` ([[specdojo:ifx-index-rulebook|External System Interface List Rulebook]]) points to. Decide the purpose, direction, and handling of failures of the integration in the list, and decide the contract of the requests and responses in this specification.
- Order of creation: Place the row of the integration in `ifx-index`, create this specification with the unresolved matter left as `spec_ref: TBD`, and then put the created ID in `spec_ref`. Do not first create the API specification of an integration that is not in the list.
- Parties to the agreement: DEV (the developer) on the side of your own system creates the contract with advice from ARC (the technical mentor), and agrees on it with the contact point of the partner system. The PO decides whether to adopt it for the business and its promotion to `ready`. Follow the role definitions of the adopting project for the definitions of the Roles.

## 3. File naming and IDs

- Location: `020-external-interface-specs/` in the product documents. Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the directory structure.
- Make the filename `ifx-api-<term>.yaml` (e.g. `ifx-api-sales.yaml`), and the local part of the ID `ifx-api-<term>`. Make `<term>` a kebab-case name that represents the purpose of the integration, and do not include a version or status.
- When you change the id or filename, align `spec_ref` in `ifx-index`, the other specifications that refer to it in `based_on`, and the display page of the YAML (`generated/<name>.md`, regenerated with yaml-pages) in the same change. Follow the revision and retirement in the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the handling of the old id.
- The ID of the bundled completed example, `specdojo:ifx-api-sample`, is an exception to the naming, and is not used as a reference from an actual `ifx-index`.

## 4. Recommended frontmatter

Because the file is standalone YAML, place the metadata in `x-spec-meta`. Place `# specdojo-schema: none reason=external-openapi` on the first line of the file. This line shows that the structure of OpenAPI is not validated with a SpecDojo schema; the check of `x-spec-meta` is not skipped (see the [[specdojo:document-metadata-standard|Document Metadata Standard]]).

| Field      | Value                                               | Required | Description                                                                                                                       |
| ---------- | --------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `id`       | `ifx-api-...`                                       | Yes      | API specification ID                                                                                                              |
| `type`     | `api`                                               | Yes      | Fixed                                                                                                                             |
| `rulebook` | `specdojo:ifx-api-rulebook`                         | Yes      | Declares the ID of this rulebook                                                                                                  |
| `status`   | Value in the Document Metadata Standard             | Yes      | Status                                                                                                                            |
| `based_on` | List of the IDs of the documents that are the basis | Yes      | List of the IDs of the documents that are the basis. Include at least the ID of the `ifx-index` that refers to this specification |

## 5. Content requirements

The default version of OpenAPI is 3.0.3. DEV chooses 3.1.x, in agreement with ARC, only when it has been confirmed that the validators and code generation on the partner side support 3.1. Write the chosen version in `openapi`.

| Target key                   | Requirement level                     | What to define as the contract                                                                                                                       |
| ---------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openapi`                    | Required                              | `3.0.3`, or the agreed `3.1.x`                                                                                                                       |
| `info.title`                 | Required                              | Name from which the purpose of the integration is clear                                                                                              |
| `info.version`               | Required                              | Version of the contract (`MAJOR.MINOR.PATCH`)                                                                                                        |
| `info.description`           | Required                              | Name of the corresponding integration in `ifx-index`, premises of the integration, matters to agree on, and unresolved matters                       |
| `x-spec-meta`                | Required                              | The keys in the table of Recommended frontmatter                                                                                                     |
| `servers`                    | Required (one or more)                | Type of the connection destination. If the actual connection destination is undetermined, use an example domain (`example.com`)                      |
| `paths`                      | Required (one or more)                | Only the endpoints actually provided or used. Place `operationId` and `responses` in each operation                                                  |
| `responses`                  | Required in each operation            | The success response, and each code in the table of error responses. The next action of the caller can be judged from `description` of each response |
| `components/schemas`         | Required                              | Schemas of the requests, responses, and errors. Refer to them from the operations with `$ref`                                                        |
| `components/securitySchemes` | Required when there is authentication | Method of authentication. Apply it with `security` of the operation or of the whole. If authentication is not needed, write so in `info.description` |

For error responses, refer to a common format (e.g. `components/schemas/ErrorResponse`) from each operation. The following codes are required except when they do not apply to the operation; when you omit one, write the reason for the omission in `info.description`.

| Code  | Meaning                | What to write as the handling by the caller                                           |
| ----- | ---------------------- | ------------------------------------------------------------------------------------- |
| `400` | Invalid input          | The items to correct and send again                                                   |
| `401` | Authentication failure | Whether re-authentication is needed                                                   |
| `403` | Authorization failure  | Where to check the permissions                                                        |
| `404` | No resource            | Whether the target was specified incorrectly or is not registered on the partner side |
| `409` | Conflict               | Relationship with the existing registration (whether the existing ID is returned)     |
| `429` | Usage limit            | Whether it is possible to wait and retry                                              |
| `500` | Internal error         | Whether a retry is possible, and whether to treat it as an unknown result             |

## 6. Writing guidance

### 6.1. Operations and schemas

- Make `operationId` unique, in camelCase with English letters (e.g. `createSale`).
- Make the property names of the payload snake_case (e.g. `sale_id`, `transaction_id`). For fields of identifiers and codes, write the format with `pattern` or `maxLength`.
- For a field for which the calculation by the partner changes depending on whether it is sent, such as an amount, tax, or total, also write in `description` which side calculates it when it is not sent.
- When `enum` of a response includes values that represent failure, write in `description` how their use is divided from that of the HTTP status codes.

### 6.2. Retries and unknown results

- For a registration operation, write the field with which duplicates are judged (e.g. the transaction ID), and whether the existing registration is returned with `409`.
- Write the means of inquiry when the result is not known because of a timeout or the like (an inquiry operation, or `_UNDECIDED_` as undecided).
- Good example: Return the existing `sale_id` in the `409` response, and the caller treats it as already registered.
- Bad example: Write only “Retry on failure”, with no condition for preventing double registration.

### 6.3. Versions and revision

- For a change that keeps compatibility (adding an optional field, or adding a field to a response), raise MINOR of `info.version`. Write in `info.description` the premise that the receiving side ignores unknown fields in a response.
- For a change that breaks compatibility (removing or renaming a field, making it required, or changing its meaning), raise MAJOR, and also raise the version in the path (`/v1` → `/v2`). Agree with the partner on the period in which the old version coexists and on the notice of retirement, and also leave them in the notes of `ifx-index`.
- Proceed with a revision in the order of changing this specification, updating the notes of `ifx-index`, and recording the agreement with the partner.

### 6.4. Unresolved matters and verification

- Write unresolved matters with `_UNDECIDED_`, provisional content with `_ASSUMPTION_`, and unchecked matters with `_TODO_` in comments, and show where to check and the matters to resolve before making the specification `ready`.
- The structure of this file is not validated by `validate:schema`. Each time you create or revise it, check the structure with a validator that supports the version of OpenAPI (e.g. Redocly CLI or Spectral), and leave the validator used and the result in the execution record.

## 7. Prohibited content

| Prohibited content                                                                | Reason                                                                              |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Writing physical DB table names, physical column names, or full SQL statements    | They are internal implementation, and are not a matter to agree on with the partner |
| Writing implementation class or function names, or the internal module structure  | The contract would have to be revised each time the implementation changes          |
| Listing UI operations word for word                                               | They duplicate the authoritative source of the screen specifications                |
| Writing the credentials or API key values of an actual connection destination     | Secrets leak from the document                                                      |
| Placing an operation without `responses`                                          | The partner cannot decide the next action for each response                         |
| Making a change that breaks compatibility without raising MAJOR of `info.version` | The partner does not notice the impact, and the integration breaks                  |
