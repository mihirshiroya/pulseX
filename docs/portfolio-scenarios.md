# Portfolio scenarios

A trader may own both sides of a market. The existing ticket describes one order. The new Portfolio view answers how many fictional credits could settle across all current holdings, assuming quantities stay unchanged.

## Research and decisions

- [Polymarket's binary pair example](https://github.com/Polymarket/conditional-token-examples/blob/a23ad026cd7e8a3fb5d40e71b245c8d777c5e5ff/src/merge.ts) pairs YES with NO. PulseX can count such pairs without merging or selling anything.
- [Gnosis conditional tokens](https://github.com/gnosis/conditional-tokens-contracts/blob/eeefca66eb46c800a9aaab88db2064a99026fde5/contracts/ConditionalTokens.sol#L218-L249) weight each stake by the outcome payout. [PulseX settlement](../apps/worker/settle.ts) pays 100 per winning share, 0 per losing share and 50 per share for a void. Each pair therefore contributes 100 in all three cases.
- [QuantConnect's sector exposure model](https://github.com/QuantConnect/Lean/blob/8f3a94490795b18b1d72efd5c94e61136236d465/Algorithm.Framework/Risk/MaximumSectorExposureRiskManagementModel.py) groups holdings and compares each group with a threshold. Here each market's share of total payout swing measures concentration. Warnings are informational only.

## 60 · Holdings and payout range

- [x] Add a private Portfolio view fed by the authenticated positions response.
- [x] Group shares by market and show paired shares, directional shares and sell reservations.
- [x] Calculate each market's YES, NO and VOID payout and portfolio low and high totals.
- [x] Rank markets by payout swing and visualize each share of the total swing.

## 61 · Compare outcomes

- [x] Pick independent outcomes for two scenarios for each market.
- [x] Apply minimum, maximum or all-void presets across holdings.
- [x] Compare total payouts and differences, including per-market contributions.
- [x] Copy a case, swap cases and reset to the initial comparison.

## 62 · Review and export

- [x] Flag concentration above a user-selected percentage, including zero-swing handling.
- [x] Combine title search, directional filters, concentration review and sorting.
- [x] Export matching rows with the full outcome matrix, case choices and differences as CSV.
- [x] Reconcile changes in holdings with case selections, explain resets and support empty states.

## Using the view

Sign in and open **Portfolio → Payout scenarios**. The view uses the existing authenticated portfolio response and updates when it refreshes. You need at least one filled position. The numbers are gross fictional credit payouts at settlement. They exclude purchase costs, cash balances and unfilled orders. Shares reserved for sale count until they actually sell.

| Example with 6 YES and 4 NO | Payout |
|---|---:|
| YES wins | 600 cr |
| NO wins | 400 cr |
| VOID | 500 cr |

Here the four matched pairs contribute 400 cr regardless of the outcome. The two remaining YES shares account for the entire 200 cr swing. The portfolio range sums the minimum and maximum per market. It assumes outcomes can vary independently, so a real combination of related events might never reach an endpoint.

Case A starts with all markets void. Case B starts at the maximum. Minimum and maximum presets choose VOID for balanced holdings because every payout is equal. Changing a row overrides its preset. New markets follow the chosen preset. A sale or settlement that removes a market from the refreshed portfolio also removes any override for that market. Choices stay in memory and reset on leaving the view.

The default flag marks a market with more than 50% of all payout swing. The threshold is adjustable. A fully paired portfolio has no swing and no flags. Search, direction, sorting and flagged-only views change the list and export. Totals and percentages always use all holdings. The CSV includes settlement amounts and both case selections for each visible market. A negative net YES quantity means more NO shares are held.

## Verification

Check arithmetic against the settlement rule with paired, one-sided, reserved and empty holdings. Use a real simulated fill and a controlled multi-market browser fixture. Verify desktop and phone widths, account isolation, case controls, filtering and CSV. Preserve simulator privacy and existing launch gates. This tool cannot submit orders or alter settlement.
