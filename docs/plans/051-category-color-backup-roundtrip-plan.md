# Plan: preserve category colors in backups

1. Add a failing round-trip test using a category color.
2. Extend the existing category allowlist in `validateCategories` with the
   existing optional-string behavior used by subscriptions and history.
3. Run the focused test and mobile quality gates, then document the result.

Result: complete. The focused backup test, TypeScript, Biome, and duplication
check passed.
