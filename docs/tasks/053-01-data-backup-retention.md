# Task 053-01: data backup retention

Status: approved by the user on 2026-12-04.

Spec: `docs/specs/053-purchase-history.md`
Plan: `docs/plans/053-purchase-history-plan.md`, Task 1 (steps, interfaces and tests are defined there).

## Result

Done 2026-12-04. Added `purchases` and `settings.lastPurchaseChoice` to the data model, local normalization and `.c12f` backup validation (malformed records dropped), reset clearing, and 12-month retention on window advance.
