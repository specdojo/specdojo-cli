---
specdojo:
  id: specdojo:prj-overview-sample
  type: project
  status: draft
  rulebook: specdojo:prj-overview-rulebook
  based_on: []
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 714518bae6cc763b809b195f807f52d91d352d94af8fb963ac9f51058e20e99a
    date: "2026-12-25"
---

# Project Overview: Kinuya Candy Shop Sales Management System

The Kinuya Candy Shop sales management system is a business support system for small shops that manages over-the-counter sales, inventory, and the sales on credit of regular customers in one place, and makes it easier for the shop representative to keep up daily operations even alone.

## 1. Background

Kinuya Candy Shop, loved by local children for many years, relies on a notebook and memory for sales records and inventory management. As the shop representative grows older, purchasing decisions, inventory checks, and checks of outstanding credit balances more often take time. The shop representative mainly minds the shop, and the family takes turns when the shop representative is absent.

The following problems are occurring now. The frequencies are rough estimates from interviews with the shop representative and the family user representative, and are not values based on records. They are replaced with actual values from the baseline measurement for one month before operation starts.

| Problem                                                                                                                               | Frequency and impact (rough estimate)                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stockouts of popular products (such as Umaibo snacks and ramune candy) are increasing                                                 | About once a week, a stockout is noticed only when a visitor asks, and the sale is lost on the spot                                                   |
| The timing and quantity of purchasing rely on intuition, and inventory is very uneven                                                 | Several products a month are disposed of or discounted because they pass their best-before date                                                       |
| The management of sales on credit for regular children and neighborhood adults is unclear, and missed entries occur                   | Several times a month, the balance in the notebook does not match what the customer believes, and checking takes time                                 |
| When someone other than the shop representative minds the shop, the status of sales, inventory, and sales on credit cannot be checked | On days when the family minds the shop, requests to buy on credit and inquiries about inventory are put on hold until the shop representative returns |

## 2. Necessity

If the operation based on memory and paper continues as it is, losses from stockouts and excess inventory increase, and the risk to shop continuity rises. In addition, the same decisions cannot be made when someone other than the shop representative minds the shop, and the business remains dependent on one person.

_ASSUMPTION_: The busy season is the summer vacation of schools (usually from late July to the end of August). In this period, visits and transactions by children concentrate, and the burden of checking stockouts, inventory, and sales on credit rises sharply. For this reason, the initial release and the adoption of recording (2 weeks after operation starts) need to be finished before the busy season begins. The date of the initial release is _UNDECIDED_: it is decided in the plan for the initial release.

The central hypothesis is that, if sales, inventory, and sales on credit can be recorded and checked with the same procedure, stockouts and inventory waste decrease while the burden of daily operation stays within an acceptable range, and the shop can keep operating even when the shop representative is absent. The central hypothesis is divided into the following three value hypotheses.

1. The shop representative and the family can record and check sales, inventory, and sales on credit with the same procedure, even without explanation (checked by the initial-release indicators).
2. The recording operation is not a burden on shopkeeping, and can be continued every business day (checked by the short-term indicators).
3. When the accumulated records are used for purchasing and handoff, stockouts and inventory waste decrease, and the shop can operate even when the shop representative is absent (checked by the medium- and long-term indicators).

## 3. Guiding principles

1. **Record First**: Continuing to record sales, inventory, and sales on credit every day has priority over advanced analysis. If records are missing, the medium- and long-term benefits cannot be measured, so whether to add a function is decided by whether it would interfere with continued recording.
2. **Simple Operation (operate without hesitation)**: Keep the number of screens and input items to a minimum so that the shop representative can use the system even alone. A state in which the same decisions can be made even when the family minds the shop has priority over adding input items.
3. **Small Start, Improve Later**: The initial release (provision of the first version put into use in the shop) is limited to the in-shop operation of a single shop, and purchasing support and analysis are added after recording is stable. Whether to extend is decided by looking at the results of the short-term indicators.

## 4. Intended outcomes

- Manage the sales of candy, the inventory, and the sales on credit of regular customers in one place with a simple system.
- Provide screens and an operation flow that the shop representative can use without strain even alone.
- Even when the family minds the shop, make it possible to check the inventory status and the outstanding credit balances with the same procedure.
- Establish a base of sales and inventory records that makes stockouts and excess inventory noticeable, so that it can lead to later purchasing support and analysis.

The detailed scope and what is out of scope are handled in the [[specdojo:prj-scope-sample|Project Scope]].

## 5. Expected benefits

The target values below are initial hypotheses. The finalized success assessment, including the acceptance criteria and assessment timing, is managed in the [[specdojo:prj-success-criteria-and-acceptance-criteria-sample|Success Criteria and Acceptance Criteria]]. The target values in this document are revised in that document on the basis of actual values.

For the number of stockouts and inventory waste, the results for one month before operation starts are the baseline. Influences such as the season, purchasing conditions, and the number of visitors are also recorded, and improvement is evaluated as a contribution, without asserting that it is the result of this system alone.

### 5.1. Initial-release indicators

Before the initial release, a trial of the representative scenarios checks whether the shop representative and the family user representative, who actually mind the shop, can complete the main operations. What is assessed is not the number of functions, but whether a whole sequence of work can be finished without stopping.

| Viewpoint                     | Indicator                                                                                                                                                                 | Target                                                                                      | Measurement method                                                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Task completion               | Completion rate of the required tasks of recording sales, checking inventory, and checking outstanding credit balances                                                    | 100% for both the shop representative and the family user representative                    | Carry out the representative scenarios without an explanation of the operation, and record completion, time taken, and support given            |
| Usability                     | Number of serious dead ends from which the user cannot recover alone and cannot continue a required task                                                                  | 0                                                                                           | Observe hesitation, operating mistakes, questions, and how the user recovers during operation, and assess the severity                          |
| Agreement of decisions        | Percentage of the same records of sales, inventory, and sales on credit for which the results checked by the shop representative and the family user representative agree | 100%                                                                                        | Each of them checks the same records, and their answers on the sales content, inventory quantity, and outstanding credit balance are compared   |
| Management of sales on credit | Time taken from the customer search to the display of the outstanding credit balance                                                                                      | Within 1 minute in all trials by the shop representative and the family user representative | In the check of outstanding credit balances in the representative scenarios, measure from the start of the search to the display of the balance |

### 5.2. Short-term indicators

Two weeks after operation starts, it is assessed whether the main operations have been adopted in daily shopkeeping and can be used without increasing the burden on the shop representative.

| Viewpoint             | Indicator                                                                                                                          | Initial target                      | Measurement method                                                                                                                          |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Adoption in operation | Percentage of business days on which records of sales, inventory, and sales on credit are kept                                     | 90% or more of business days        | Check for each business day whether there are records of the three types, and aggregate with the number of business days as the denominator |
| Burden of operation   | Additional operation time taken for recording and checking sales, inventory, and sales on credit in one business day               | 10 minutes or less in total per day | Measure the time taken for recording and checking every day during the initial operation period                                             |
| Use by the family     | Number of times the family user representative minded the shop and completed the records without help from the shop representative | 3 or more                           | Record the shopkeeping day, the records made, the support needed, and the unfinished matters                                                |

### 5.3. Medium- and long-term indicators

It is checked whether the accumulated records have been useful for purchasing decisions, the management of sales on credit, and handoff to people other than the shop representative, and have contributed to the continuity of shop operations. The reduction in stockouts, the management of sales on credit, and shop continuity are assessed 6 months after operation starts. Inventory optimization is assessed 12 months after operation starts, so as to include one full cycle of seasonal variation.

| Viewpoint                     | Indicator                                                                                                                                                | Initial target                                                      | Measurement method                                                                                                                                                                                        |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reduction in stockouts        | Monthly number of stockouts of the target popular products                                                                                               | 50% reduction from the baseline                                     | Fix the target products, and compare the monthly number of stockouts in the 6th month after operation starts with the one month of the baseline                                                           |
| Inventory optimization        | Inventory waste from disposal, discounts, and long-held stock (quantity and amount)                                                                      | 20% reduction on an annualized basis                                | Compare the total of the monthly aggregation for the 12 months after operation starts with the annualized value, which is the one month of the baseline multiplied by 12                                  |
| Management of sales on credit | Number of missed entries or balance mismatches carried into the next month without being resolved                                                        | 0 per month                                                         | At the end of each month, compare the records with the results of the check, and record mismatches, causes, and the status of resolution. Assess it for each month of the 6 months after operation starts |
| Shop continuity               | Percentage of the shopkeeping days without the shop representative on which the family completed the management of sales, inventory, and sales on credit | 90% or more of the shopkeeping days without the shop representative | With the shopkeeping days without the shop representative in the 6 months after operation starts as the denominator, check the completion of the required records and handoff                             |

As reference indicators, sales, the number of visitors, purchasing conditions, seasonal factors, and how heavy the burden feels to the shop representative and the family are recorded, and the background of changes in the indicators and the contribution of the system are checked. When the one month of the baseline falls in the busy season, the handling of the comparison is revised in the success criteria on the basis of the records of seasonal factors.

## 6. Premises

Of the operating team structure and how the business is carried out, the premises that will not change in this project are as follows.

- The target is limited to over-the-counter sales, in-shop inventory, and the management of sales on credit for regular customers in a single shop (Kinuya).
- In the initial release, e-commerce integration, management of multiple shops, full-scale accounting integration, and integration with supplier systems are out of scope.
- The current operating team structure, in which the shop representative and the family mind the shop, and the customer service procedure of the shop do not change, and an input procedure close to the current operation has priority.

For this project to be viable, it depends on the following conditions.

- One tablet for use in the shop can be provided.
- Stockouts and disposal, discounts, and long-held stock can be kept as handwritten records, as the baseline for the one month before operation starts.
- The family user representative can take part in the trial before the initial release and in shopkeeping after operation starts.

A delay in the initial release because a tablet is not secured, the impossibility of assessing the indicators for improvement in stockouts and inventory because of insufficient baseline records, and a delay in the trial and in assessing the indicator for use by the family because the family user representative does not take part are carried over to the [[specdojo:prj-assumptions-constraints-dependencies-sample|Assumptions, Constraints, and Dependencies]] as risks or unresolved matters.

Responsibility for decisions, the publication policy, and the selection policy are as follows.

- The shop representative makes the final business decisions, and the system is positioned to support recording and checking. The system does not automatically decide purchasing quantities or the handling of sales on credit.
- The names and outstanding credit balances of customers are kept only in the sales management system and the records inside the shop, and are not taken outside. They are not included in shared documents (including this document). Contact information of customers is not managed.
- For requests that do not fall within the range of the initial release, only a record is kept, and after the short-term indicators are assessed, whether to adopt them is decided by whether they would interfere with continued recording.
- The policy for offline operation is _UNDECIDED_: it is decided in the plan for the initial release.
