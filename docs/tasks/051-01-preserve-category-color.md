# Task 051-01: Preserve category color on restore

Status: approved by the user's ongoing direction to complete the compatible web
and mobile backup workflow.

1. Add a failing mobile backup round-trip test for category color.
2. Restore `color` from a valid category record without changing other fields.
3. Run focused tests and the relevant quality checks.

## Result

- The category restore allowlist now keeps an optional string `color`.
- The focused backup suite passes with the new round-trip regression test.
