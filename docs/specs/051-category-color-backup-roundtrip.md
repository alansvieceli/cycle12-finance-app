# Category color backup round trip

## Goal

Preserve an optional category color when a valid `.c12f` backup is restored.

## Problem

`Category` already supports `color`, and backup export serializes the complete
finance state. The restore validator rebuilt categories from an explicit
allowlist but omitted that field, silently discarding a valid color. This breaks
the web-to-mobile backup workflow.

## Scope

- Add the optional string `color` to the restored category value.
- Prove the complete mobile backup round trip preserves it.

## Non-goals

- Do not add a new color picker or change the backup format.
- Do not change behavior for missing or invalid optional colors.

## Acceptance criteria

- A backup with a category color restores the same color.
- A backup with no category color remains valid.
- Existing backup validation and quality checks pass.
