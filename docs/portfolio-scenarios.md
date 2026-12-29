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

- [ ] Flag concentration above a user-selected percentage, including zero-swing handling.
- [ ] Combine title search, directional filters, concentration review and sorting.
- [ ] Export matching rows with the full outcome matrix, case choices and differences as CSV.
- [ ] Reconcile changes in holdings with case selections, explain resets and support empty states.

## Verification

Check arithmetic against the settlement rule with paired, one-sided, reserved and empty holdings. Use a real simulated fill and a controlled multi-market browser fixture. Verify desktop and phone widths, account isolation, case controls, filtering and CSV. Preserve simulator privacy and existing launch gates. This tool cannot submit orders or alter settlement.
