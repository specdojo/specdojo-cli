---
specdojo:
  id: specdojo:br-recipe
  type: recipe
  status: draft
  rulebook: specdojo:br-rulebook
  sample: specdojo:br-sample
  translated_from:
    locale: ja
    source_hash: 151549cd3330ff2b1ab543e48b0a602983dd5aad13787da0e30ee3feb97d9eb0
    date: "2026-12-23"
---

# Business Rule Recipe

This recipe shows how to work out the judgments of the people in charge of the business into conditions that give the same result no matter who applies them.

## 1. How to use this recipe

- Inherit from the business process the reason a decision is needed (Why), and decide the mapping between inputs and results (What), and the order of application and the handling in exceptional cases (How). Connect conditions, decision examples, and unresolved matters by ID (Trace).

## 2. Information to collect

| Item                         | Information to collect                                                     | Where to get it                                        |
| ---------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------ |
| Usage situation              | Who decides in which business activity, and what harm a wrong decision has | Business process, the people in charge of the business |
| Information for the decision | Fields used, units, and the point in time at which they are compared       | Conceptual data, the people in charge of the business  |
| Representative examples      | Actual decision cases, and the reasons for their results                   | Interviews with the people in charge of the business   |
| Undecided open questions     | Decisions that cannot be made, and the work that they stop                 | Notes from the interviews                              |

## 3. Overall procedure

1. Write the inputs and results of representative examples in pairs. Starting from the conditions lets conditions without a basis slip in.
2. Turn the reasons for those results into conditions, extend them to examples of equality, ties, and values that are not set, and decide the order of application.
3. Write the fields used by the conditions in the inputs, and the next action of the recipient in the outputs.
4. Decide whether the business continues on invalid input and on failed references, and send the decisions you cannot settle to “Notes / future issues”.
5. Write the overview last. Once the rules are decided, it is easier to cut off what is out of scope.

## 4. Writing each section

| Section                          | Questions for the writer to answer                                                                                                                                                                                                                                           | Tips                                                                                        |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Overview                         | Who is harmed by a mistake? Does it overlap with the business before or after it?                                                                                                                                                                                            | Replace the upstream purpose with a reference instead of copying it                         |
| Inputs                           | Can the decision still be made if one of them is missing? As of when is each value? If a result given in the past is canceled or offset, from which record is the original content obtained? Does the original content stay as it was even if the master data changes later? | Hide the fields one at a time and ask, to find provisional zeros                            |
| Rules (decisions / calculations) | Why is that the result? If several conditions hold at the same time, which comes first?                                                                                                                                                                                      | Ask about just before, exactly at, and just after the boundary side by side                 |
| Outputs                          | What will the recipient choose next?                                                                                                                                                                                                                                         | Remove intermediate values that the consumer does not use                                   |
| Exceptions / abnormal cases      | What happens if you continue with a wrong value? If it is corrected in the next cycle, what do you do when the next cycle cannot be used?                                                                                                                                    | Present both options, stopping and continuing with a substitute value, and have them choose |
| Notes / future issues            | Whose decision is it, and what evidence would settle it?                                                                                                                                                                                                                     | Separate open questions that change the scope from missing confirmation work                |

## 5. Going deeper

Look for claims without a counterpart in the following order.

1. Check which harm in the overview each condition addresses, and remove conditions without a counterpart.
2. Check the conditions that lead to the expected results of the decision examples. For ordering by strings, ask whether the outcome changes with examples that contain upper and lower case letters or digits.
3. Trace each decision example backward from its expected result, and check whether every value used can be picked up solely from the range that the applicability in the input table points to. If not, ask the people in charge of the business whether the range of the inputs or the decision example is wrong, and correct it. Omissions are likely in examples that use the remainder of the previous cycle or corrections of the previous fiscal year.
4. Separate the case where only one field is missing from the case where nothing can be calculated for any record, and ask for the basis for applying the same substitute rule to both.
5. Return expected values that cannot be decided to the unresolved matters, adding the downstream work that changes with each option.

## 6. Good and bad examples

| Viewpoint         | Good example                                                                                                        | Bad example                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Missing input     | “Do not decide, because the sellable quantity cannot be calculated without the reserved quantity”                   | “A blank is probably zero”                   |
| Partially missing | “The order of tasks that lack only the earliest start date is unresolved”                                           | “If something is missing, put it at the end” |
| Consumer          | “Return the shortage decision to the person in charge of the inventory check; that person decides whether to order” | “Order automatically if there is a shortage” |

## 7. Viewpoints

| Viewpoint       | Question to check                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------------------ |
| Terms           | Can the people in charge of the business read the conditions in their everyday words?                  |
| Reproducibility | Is there any room for two people to give different expected values to the same representative example? |
| Handoff         | Can the recipient choose the next business activity from the results and exceptions?                   |

## 8. Final checks

- Each input field is used by at least one condition or exception.
- Each output result arises from at least one condition or exception.
- For each unresolved matter, the affected condition or decision example can be pointed to by ID.
