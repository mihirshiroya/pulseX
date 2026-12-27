# Forecast journal

PulseX already tracks trading returns. The journal answers a different question. When I say YES is 70% likely, how often does it actually happen? A signed-in user can practice with zero positions and no credit movement. This is private to that user and separate from public rankings.

## Research and design decisions

- Metaculus puts [private notes](https://github.com/Metaculus/metaculus/blob/92a99d3d4599952dae6dac32db168973d9184b8b/front_end/src/app/%28main%29/questions/%5Bid%5D/components/question_page_shell/tabs/private_notes.tsx) on individual questions. PulseX will attach the reasoning to each probability revision so earlier reasoning survives an edit.
- The Metaculus [calibration chart](https://github.com/Metaculus/metaculus/blob/92a99d3d4599952dae6dac32db168973d9184b8b/front_end/src/app/%28main%29/questions/track-record/components/charts/calibration_chart.tsx) compares predictions to perfect calibration. For small simulator samples, show the mean prediction, observed YES rate and count in each populated band. Avoid a confidence claim.
- The scikit-learn [Brier score reference](https://github.com/scikit-learn/scikit-learn/blob/d7914e80432c3d0ae44911ab67b4aeb0e3c2d391/doc/modules/model_evaluation.rst#brier-score-loss) describes binary mean squared error. Use (probability / 100 − outcome)², where YES = 1 and NO = 0. Lower is better. A 70% forecast scores 0.09 for YES or 0.49 for NO.

## 50 · Record and revise

- [ ] Enter a private YES probability and optional reasoning directly from a market.
- [ ] Capture the latest traded YES price on the server and show the difference in percentage points. Preserve missing quotes.
- [ ] Keep timestamped revisions and allow review after reload without overwriting history.
- [ ] Restrict writes to active, unexpired markets and reject stale edits. Scope all reads to the authenticated account.

## 51 · Review across markets

- [ ] Add a Journal view with one current forecast per market, revision count and outcome.
- [ ] Search by question or latest note and filter by open, waiting, scored or void.
- [ ] Sort by recent update, deadline or absolute difference from the saved quote.
- [ ] Reopen the correct market for review and export the filtered journal as a spreadsheet-safe CSV.

## 52 · Measure accuracy

- [ ] Show individual and mean binary Brier scores for final YES/NO forecasts only.
- [ ] Compare the user and the last trade on exactly the same quoted, settled markets.
- [ ] Show calibration by probability band with sample counts, including 0% and 100%.
- [ ] Surface resolution evidence, explain scoring and reconcile the scorecard with active filters and empty states.

## Verification

Exercise migrations, ownership, concurrency and cutoff rules against PostgreSQL. Verify save, revise, reopen, filter and export in Chromium. Test settled outcomes, missing prices and voids against fixed examples. Verify layout on phones and desktop. Keep the simulator private and preserve the existing launch gates.
