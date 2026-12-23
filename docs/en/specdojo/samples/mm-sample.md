---
specdojo:
  id: specdojo:mm-sample
  type: project
  status: draft
  rulebook: specdojo:mm-rulebook
  translated_from:
    locale: ja
    source_hash: b765617563fc2daa0a776f525c66b17e50b7c020a14641aef8841e6af4feaadf
    date: "2026-12-23"
---

# Meeting Minutes Sample

This is the record of a regular meeting in “Building the Kinuya Candy Shop Sales Management System” to revise the flow of inventory replenishment in order to reduce stockouts of popular products. The progress of the actions is tracked in the progress report `prj-0001:pr-2026-04-26-01`, and the issues that arose from the decisions are tracked in the tickets of the register.

## 1. Meeting information

- Meeting name: Regular meeting on improving the inventory replenishment flow (3rd)
- Date and time: 2026-04-19 10:00-10:45
- Participants: shop representative, shop operations advisor, developer, technical mentor
- Next meeting: 2026-04-26 10:00-10:45 (check of the actions and pending matters)

## 2. Agenda

- Weekly review of the stockouts (2026-04-12 to 04-18)
- Check of the proposal to revise the replenishment timing
- Final check of the targets of next week's release

## 3. Decisions

The weekly review confirmed 7 stockouts of popular products. Of these, 5 occurred because the guideline for replenishment differed among the shopkeepers (inventory of 2 or less, 3 or less, or 5 or less) and replenishment was late. The other 2 occurred because the time of looking at the stockout alert shifted when the shopkeepers changed, and the replenishment instruction was carried over to the next day. The following table shows what was decided in this meeting and the role of the person who decided it.

| No. | Decision                                                                                                                                | Decision maker      |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| 1   | Standardize the threshold for the replenishment decision to “inventory of 3 or less” for all products and all shopkeepers.              | Shop representative |
| 2   | Fix the time of checking the stockout alert to 16:00 every day, and look at it at the same time even when the shopkeepers have changed. | Shop representative |

## 4. Action items

The following table shows who does what by when to reflect the decisions, and the conditions for judging completion.

| No. | Content                                                                                                                   | Person in charge        | Due date   | Done criteria                                                                                  | Related ticket ID |
| --- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ---------- | ---------------------------------------------------------------------------------------------- | ----------------- |
| 1   | Create a draft update of the conditions for the replenishment decision, in line with decision 1.                          | Developer               | 2026-04-22 | The draft revision of the inventory management requirements `prj-0001:req-inventory` is shared | `PJR-A3K7`        |
| 2   | Add the operating procedure for the stockout alert in decision 2 to the handoff notes for shopkeeping, and make it known. | Shop operations advisor | 2026-04-21 | It is recorded that all shopkeepers checked it in the handoff notes                            | None              |
| 3   | Identify the range to check if the change of the replenishment decision is included in next week's release.               | Technical mentor        | 2026-04-24 | The list of the screens and operations to check is shared by the next meeting                  | `PJR-B8M2`        |

## 5. Pending matters

The following table shows the open question on which no conclusion was reached, and the day it is checked next.

| No. | Pending matter                                                                                   | Reason for pending                                                                                                    | Next check date |
| --- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | --------------- |
| 1   | Whether to include the change of the replenishment decision (decision 1) in next week's release. | The draft update (action 1) and the range to check (action 3) are not available yet, and the impact cannot be judged. | 2026-04-26      |
