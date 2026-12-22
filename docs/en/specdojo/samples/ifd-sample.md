---
specdojo:
  id: specdojo:ifd-sample
  type: architecture
  status: draft
  rulebook: specdojo:ifd-mermaid-rulebook
  part_of: []
  based_on: []
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 0125b1099ea2a6bda962de0607557710f278f7101144bd2f782715facfe58569
    date: "2026-12-23"
---

# Kinuya Candy Shop Sales Management System: Infrastructure Diagram

## 1. Overview

This document shows a proposed placement for recording information on sales, inventory, and sales on credit from the tablet of a single shop. With this diagram, the shop representative decides on the information that goes outside the shop and on the dependency on communication. The technical mentor and the developer design the connection boundaries, and the peer reviewer chooses the verification targets for loss of communication, save failures, and restoration. For learning purposes, the responsibilities are mapped as follows: the technical mentor takes on ARC, the developer DEV, the peer reviewer QE, and the shop representative PO, who decides on publication and use.

Following the policy “Record First” in the [[specdojo:prj-overview-sample|Project Overview]], the diagram distinguishes the paths used in the shop, the authoritative source of the records, and the storage location. It does not define business procedures, screens, the data schema, connection settings, or operations procedures.

_ASSUMPTION_: As a placement hypothesis for this example only, the app in the hosting environment is used from the tablet in normal use, and the authoritative source of the records is kept in the DB of the same environment. The cloud product, the cost limit, the range of publication, and offline operation are undecided, and this is not a configuration adopted in a real project. The higher-level structure diagram `cnd-kinuya` is a fictional reference name that is not bundled, and `based_on` is left unconnected.

This example is a placement proposal separate from the [[specdojo:cnd-sample|configuration example with shop-side services and file storage]] and the [[specdojo:clis-sample|operation example of a CLI that uses the headquarters API]], and the storage locations and printing paths of those examples are not a direct design basis for this proposal.

## 2. Infrastructure diagram (Mermaid)

```mermaid
flowchart LR
  subgraph shop["Shop environment: managed by the shop"]
    tablet["In-shop operation device (tablet)"]
  end
  subgraph hosting["Hosting environment: placement undecided"]
    subgraph entry["Entry zone: range of reachability undecided"]
      web["Screen delivery service"]
    end
    subgraph internal["Record processing zone: proposed access through the entry"]
      api["Sales, inventory, and credit recording service"]
      db[("Business record DB")]
      backup["Backup and restoration process"]
    end
  end
  subgraph archive["Separate storage zone: management conditions undecided"]
    storage("Storage service for restoration")
  end

  tablet -->|"PATH-01: Get screens"| web
  tablet -->|"PATH-02: Request recording and lookup"| api
  api -->|"PATH-03: Read and update business records"| db
  backup -->|"PATH-04: Get data for restoration"| db
  backup -->|"PATH-05: Transfer data for restoration"| storage
  backup -.->|"PATH-06: Read data for restoration"| storage
  backup -.->|"PATH-07: Restore records to the destination"| db
```

All paths are placement hypotheses that have not been verified. The arrows are drawn from the starting point to the end point of an operation, reference, or transfer, and one arrow represents a request and its response. Solid lines show paths for in-shop use and backup, and dashed lines show paths used only for restoration; they do not represent constant two-way synchronization. The frames are logical divisions for considering the range of management and reachability, and do not guarantee that communication control is implemented. The recording service is assumed to be called through the entry. The diagram omits how the entry relays requests, and draws the request from the tablet as a single logical line.

## 3. Definitions of placement and boundaries

The following table shows, for each element in the diagram, its correspondence with a higher-level element, its managing party, and the information kept and the reachability conditions.

| Environment and element in the diagram                                  | Correspondence with a higher-level element                                     | Managing party                                                                                 | Information kept and reachability conditions                                                                                                                                                                    |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shop environment / In-shop operation device                             | Proposed to correspond to the point of contact for in-shop operation           | The shop. The developer provides technical support                                             | Tablet used by the shop representative and the family user representative. It is not presumed that a copy of the authoritative DB is kept on the device                                                         |
| Entry zone / Screen delivery service                                    | Proposed to correspond to the element responsible for delivering screens       | The developer for the app, and the provider for the platform                                   | Screen assets that are delivered. Do not mix the credit records of customers into the published assets                                                                                                          |
| Record processing zone / Sales, inventory, and credit recording service | Proposed to correspond to the processing of business records                   | The developer                                                                                  | Requests from the shop and processing results. The proposal is to apply authentication and access control to requests from the shop at the entry; the path for administrative operations is designed separately |
| Business record DB                                                      | Proposed to correspond to the authoritative source of the records              | The shop for the logical data, and the developer for technical management                      | Records of sales, inventory, customers, and sales on credit. Used from the app and the backup and restoration process, and not a direct connection destination of the shop device                               |
| Backup and restoration process                                          | Auxiliary process responsible for backup and restoration                       | The developer                                                                                  | Data for restoration and processing results. Its permissions are separate from those of normal record processing, and restoration is performed only after the shop representative decides what to recover       |
| Separate storage zone / Storage service for restoration                 | Proposed to correspond to the copy of the authoritative source for restoration | The developer and the provider. The shop representative decides whether the data may be stored | Copies for restoration. A separate frame alone does not guarantee independence from failures, restricted viewing, or deletion                                                                                   |

This example is limited to recording in the shop and backup for restoration, and does not draw administration devices, the monitoring platform, development and verification environments, or receipt printing to the shop printer. The placement and permissions of the elements not drawn are handed over to the technology configuration and the operations design before actual operation. The column for correspondence with higher-level elements shows candidate roles that have not been compared with the fictional higher-level diagram.

## 4. Communication paths and information boundaries

The following table shows, for each path, only the type of information that crosses the boundary and the conditions of use. The reference names of the connection contracts, syntax, and data structures given as delegation destinations are fictional names that are not bundled.

| Path ID   | Starting point → end point                                                | Purpose and key points of the information                                                                                  | Conditions of use and where details are delegated                                                                                                                                    |
| --------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PATH-01` | In-shop operation device → screen delivery service                        | Getting the screen assets when operation starts                                                                            | During in-shop use. Where they are delivered from and the conditions at the entry are delegated to `tsd-kinuya-hosting`                                                              |
| `PATH-02` | In-shop operation device → sales, inventory, and credit recording service | Sales line items, inventory checks, customer identification and requests to record sales on credit, and processing results | When the shopkeeper on duty operates the device. Authentication and the range of information are delegated to `ifx-api-kinuya`                                                       |
| `PATH-03` | Sales, inventory, and credit recording service → business record DB       | Reading and updating records, and the save results                                                                         | During business processing. `kinuya-record-schema` is the candidate authoritative source for fields and integrity                                                                    |
| `PATH-04` | Backup and restoration process → business record DB                       | Getting the records needed for restoration                                                                                 | When a backup is performed. What is retrieved and how a consistent point in time is handled are delegated to `ops-kinuya-backup`                                                     |
| `PATH-05` | Backup and restoration process → storage service for restoration          | Sends a copy for restoration to a separate storage location outside the shop                                               | When storing after retrieval. The retention period, permissions, and transfer conditions are delegated to `ops-kinuya-backup`                                                        |
| `PATH-06` | Backup and restoration process → storage service for restoration          | Reads the copy from the point in time that the shop representative chose                                                   | Used only for restoration. The identification of the target copy and the read permission are delegated to `ops-kinuya-restore`                                                       |
| `PATH-07` | Backup and restoration process → business record DB                       | Recovers the records that were read to a restoration destination that has been checked                                     | Proposed to be executed with normal business updates stopped. The isolation of the restoration destination and the decision to resume business are delegated to `ops-kinuya-restore` |

## 5. Technical premises, constraints, and verification viewpoints

### 5.1. Technical premises and constraints

- Normal use presupposes the tablet of a single shop. Because communication with the hosting environment is a condition of use in this proposal, it does not guarantee that recording can continue when communication is lost.
- Information on customers and sales on credit may pass to processing and storage outside the shop. Until the shop representative decides on the range sent, who can view it, and the storage conditions, do not enter real data on the basis of this example.
- Even when the result does not reach the device, the shopkeeper on duty must not assume that it was not saved and record the same sale again. A contract that allows the acceptance result to be compared with the save result in the DB is needed, and no guarantee of automatic resending or deduplication is derived from this diagram.
- Separate the reachability conditions for the app from those for backup and restoration. Drawing the DB inside the frame of the record processing zone does not make a setting that refuses direct connections. Check the permissions and reachability of the entry, the DB, and the storage location individually.
- Distinguish the success of a backup from the ability to restore. Decide the point of retrieval, what is restored, the independence from failures, and the conditions for acceptable downtime and loss in the operations design, and do not restate the values in this diagram.

### 5.2. Verification targets for boundaries and failures

The following table is input to the verification design that is handed over to the peer reviewer and the developer, and is not evidence of verification already performed. A row is Pass when its expected result is met, and Fail when it is violated. If the comparison method or the connection contract is not yet in place, the row is not assessed, and acceptance of that path is put on hold.

| Target path or boundary            | Condition of use or failure, and impact                                                           | Result to observe and expected result                                                                                                                                                                                        | Main roles that check |
| ---------------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `PATH-01` to `PATH-03`             | The shop representative and the family user representative take turns recording                   | The same records of sales, inventory, and sales on credit can be compared with the save results in the DB, and the lookup results after the change of shopkeeper also match                                                  | QE / DEV / PO         |
| `PATH-01` / entry                  | The screens cannot start because of loss of communication in the shop or a delivery failure       | The communication status of the device and the delivery response are observed separately, and being unable to start is not confused with the loss of business records                                                        | QE / DEV              |
| `PATH-02`                          | The recording result cannot be determined because of refused authentication or a missing response | On refused authentication, nothing is updated; on a missing response, it can be identified that acceptance and the save result are awaiting reconciliation. The same record is not resent automatically                      | QE / DEV              |
| `PATH-03` / record processing zone | Recording is not possible because the DB has stopped or refused the update                        | The response of the DB is matched with the notification of the save result, and an unsaved record is not displayed as a success. An interruption before the response is compared as an unknown result                        | QE / DEV              |
| Reachability boundary of the DB    | A direct connection is attempted from the shop device or elsewhere                                | Connection sources that are not permitted are refused, and with the permitted permissions for the app and for backup, only the operations they cover are possible                                                            | ARC / QE              |
| `PATH-04` / `PATH-05`              | The copy for restoration is incomplete because retrieval or transfer failed                       | What was retrieved and its point in time are compared with the copy in the storage location, and an incomplete copy is not reported as restorable. The save results of normal business are separated from the backup failure | QE / DEV              |
| `PATH-06` / `PATH-07`              | Restoration is performed from the copy that the shop representative chose                         | The copy, the restoration destination, and the recovered records correspond, and before business resumes, the shop representative can check the sales, inventory, and sales on credit as of the target point in time         | QE / DEV / PO         |
| `PATH-06` / `PATH-07`              | Records cannot be recovered because the copy is damaged or the restoration destination is wrong   | The failure of reading or verification is identified and resumption of business is put on hold, and a DB that has not been checked is not overwritten                                                                        | QE / DEV / PO         |

The candidates for monitoring are the response of the entry, the business save results, the reachability of the DB, the backup results, and the results of checking restoration. The notification destinations, frequency, thresholds, and incident response operations are defined in `ops-kinuya-monitoring`.

## 6. Notes / future issues

The following table shows, for each unresolved matter in this example, its impact, its owner, and the resolution condition and handover destination. The issue IDs of the handover destinations are fictional names that are not bundled.

| Target and open question                                                        | Impact                                                                                                                                       | Owner          | Resolution condition and handover destination                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| _ASSUMPTION_: Hosting placement and authoritative DB                            | The correspondence with the higher-level elements, the cost, and the operational burden has not been checked                                 | ARC / PO       | Handed over to `kinuya:pjr-i001`. Before acceptance, compare the roles with `cnd-kinuya`, decide on the cost and the burden on the people in charge, and put `tsd-kinuya-hosting` in place                                                    |
| _UNDECIDED_: Information that goes outside the shop and access control          | The range of information and the authentication of `PATH-02` / `PATH-05` are not decided                                                     | PO / ARC       | Handed over to `kinuya:pjr-i002`. Before real data is entered, the shop representative decides on the users and the range of information, and the decision is reflected in `ifx-api-kinuya` and the technology configuration                  |
| _UNDECIDED_: Handling when communication is lost and when the result is unknown | Whether shopkeeping can continue, and the decision on recording again over `PATH-02`, are not decided                                        | PO / BA / DEV  | Handed over to `kinuya:pjr-i003`. Before the trial in the shop, the shop representative decides how to put records on hold in the shop, and the contract for comparing acceptance and the business and operations procedures are put in place |
| _UNDECIDED_: Conditions that must hold for backup and restoration               | The independence, retention period, and restoration destination of `PATH-04` to `PATH-07` are not decided                                    | ARC / DEV / PO | Handed over to `kinuya:pjr-i004`. Before acceptance, decide on the acceptable conditions for loss and downtime, and define how to check them in `ops-kinuya-backup` / `ops-kinuya-restore`                                                    |
| _TODO_: Authoritative sources for details and the administrative path           | The fictional specifications referred to are not bundled. The placement of monitoring and administrative operations is also not yet in place | ARC / DEV      | Handed over to `kinuya:pjr-i005`. Put in place the authoritative sources, including `kinuya-record-schema` and `ops-kinuya-monitoring`, and decide the managing parties and reachability conditions before actual operation                   |

The shop representative decides whether to start actual operation after the matters on hold in the table are resolved.
