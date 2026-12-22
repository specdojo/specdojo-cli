---
specdojo:
  id: specdojo:pm-organization-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: markdown
  recipe: specdojo:pm-organization-recipe
  sample: specdojo:pm-organization-sample
  template: specdojo:pm-organization-template
  based_on:
    - specdojo:people-and-organization-definition-standard
  translated_from:
    locale: ja
    source_hash: ad57ec3821d8f24e70b97f92653ecac88e42fe7966a1b5f86bcccd5a43088af1
    date: "2026-12-23"
---

# Organization Definition Rulebook

This document defines the policy for sharing work that the purpose of the project needs, the adoption decisions for Role codes, the `owner` values that can be used, and the revision triggers.

## 1. General policy

- Use the minimal team structure that fits the size, the stakeholders, and the complexity of the decisions, and show the responsibility boundaries of value decisions, execution, quality checks, and publication and operation.
- Separate the adoption of a role from the assignment of a dedicated person, and distinguish final decisions from the actual work even when one person holds multiple roles.
- Show the conditions for expanding to a team structure that shares the work as participants and responsibilities increase.
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation

The [[specdojo:people-and-organization-definition-standard|People and Organization Definition Standard]] is the authoritative source for the common definitions and the consistency rules. The organization definition keeps the adoption decisions specific to the project, and is the starting point for checking that the roles in the schedule and the RACI conform. The machine-readable definition of the adoption results is handled in `pm-roles.yaml`, the executing parties and the multiple roles they hold in the member definition, and the sharing by deliverable and process in the RACI.

## 3. File naming and IDs

- The recommended location is `docs/ja/projects/<project-id>/030-project-management/pm-organization.md`.
- The ID must be `<project-id>:pm-organization`, and the filename must be `pm-organization.md`.
- Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the common naming rules.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                               | Required | Description                                                                                                                          |
| ---------- | ----------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `type`     | `project`                           | Yes      | Type of the deliverable. Match it with `deliverable_type` in this document                                                           |
| `rulebook` | `specdojo:pm-organization-rulebook` | Yes      | Specify the ID of this document                                                                                                      |
| `based_on` | IDs of preceding deliverables       | Optional | Preceding deliverables that are the basis of the adoption decisions. Refer in the body to documents not included in the dependencies |

## 5. Content requirements

All of the following are required. The template declared in the frontmatter is the authoritative source for the order of the headings and the skeleton of the tables and entry fields.

| Requirement                             | Decisions and basis to write                                                                                                                                                                                                                     |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Design of the team structure            | The areas of responsibility that the size and purpose need, the final decisions, execution and checks, the policy on holding multiple roles, and the boundary between humans and AI Agents                                                       |
| Adoption decisions for roles            | Whether each standard role and each role of your own is adopted, the reason, and the handling in the project. For a role not adopted, show who takes over or why it is out of scope, and if no roles are left unadopted, state “None” explicitly |
| `owner` values that can be used         | The set of adopted roles that can be used in the schedule. Consistency with the columns of the RACI and the role definition                                                                                                                      |
| References to the authoritative sources | The responsibility boundary with related definitions. For a document that has not been created, the plan for creating it or the reason for omitting it                                                                                           |
| Revision of the team structure          | The trigger for starting, the matters to confirm, what to update, the Role code of the decision maker, and the check that updates were made. When there are unresolved matters, the open question and the impact on the team structure           |

## 6. Writing guidance

Follow the decision criteria and examples below. For the values and syntax of Role codes, refer to the People and Organization Definition Standard and the schema of each YAML file.

### 6.1. Organization model

- Decision criterion: No area of responsibility that the purpose needs is missing, and the confirmation of value by the parties concerned and the users can be distinguished from internal management responsibility.
- The columns of the recommended table are “Area of responsibility”, “Design policy”, “Final decision”, and “Execution and checks”. Make those responsible consistent with the RACI.
- Good example: “`BA` receives the operation check by the shopkeeper, and `PO` decides on acceptance. At first, one person holds both roles”.
- Bad example: “We are small, so everyone takes responsibility”. The decision maker and the sharing of execution and checks are unclear.

### 6.2. Role and owner policy

- Decision criterion: The basis for whether to adopt each role and the `owner` values that can be used are identified, and the schedule and the columns of the RACI can be compared.
- The columns of the recommended table are “Role code”, “Adopted / Not adopted”, “Reason for the decision and handling in the project”, and “Alternative when not adopted”. Do not copy the common formal names and responsibilities.
- Good example: “`PO` and `BA` are adopted and used for `owner`. `PM` is not adopted, and `PO` takes on managing the plan and progress”. Write whether each of the other standard roles is adopted as well.
- Bad example: “`PM` is not adopted because there is no dedicated person, but is used for `owner`”. This confuses adoption with assignment.

### 6.3. Authoritative sources and responsibility boundaries

- Decision criterion: Where the information is updated is unique, and the adoption decisions of this document are not delegated elsewhere.
- The columns of the recommended table are “Information”, “Authoritative source”, and “What this document handles”. Follow the responsibility boundaries in “Position in the documentation”.
- Good example: “This document decides the adoption, and the adoption result is reflected in the role definition”.
- Bad example: Write only “See the role definition for the roles that can be used”, or duplicate the roster or the detailed RACI. The basis for adoption is missing, or what to update becomes scattered.

### 6.4. Revision triggers

- Decision criterion: From changes in the purpose and scope, the stakeholders, the participants, the backlog of work, and the responsibility for publication and operation, the conditions for starting a change of the team structure can be judged. Before adding a role, consider redistributing the existing responsibilities.
- The columns of the recommended table are “Trigger”, “What to check”, “What to update”, and “Decision maker”. What has to follow is the role definition, the member definition, the RACI, the WBS, and the schedule; check the places affected by a change of adoption.
- Good example: “When waiting for approval because of holding multiple roles exceeds a due date in the schedule, consider redistributing the roles. Check that no missing owner or role that cannot be used remains in the RACI and schedule to be changed”.
- Bad example: “Strengthen the team when we get busy”. The condition for starting, what to update, and the decision maker are unclear.

## 7. Prohibited content

| Prohibited content                                                                                                                                         | Reason                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Omitting the Role codes that are adopted and not adopted and the `owner` values that can be used, and settling for only a reference to the role definition | The adoption decisions specific to the project and the basis for the conformance check are lost |
| Restating the common role definitions, the member roster, or the detailed RACI                                                                             | The authoritative sources become scattered                                                      |
| Using a Role code that is not adopted or not defined for `owner` in the schedule or a column of the RACI                                                   | The adoption decisions and the vocabulary of responsibilities become inconsistent               |
| Adding Role codes or levels without showing that they are necessary                                                                                        | It increases the burden of small-scale operation                                                |
