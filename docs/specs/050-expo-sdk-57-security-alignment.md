# Expo SDK 57 security alignment

## Goal

Remove resolvable dependency vulnerabilities while keeping the Cycle12 Finance
native application compatible with Expo's supported package set.

## Scope

- Upgrade Expo SDK 56 to SDK 57 using Expo's package resolver.
- Remove the direct internal `@expo/config-plugins` dependency.
- Add the required direct `expo-font` peer dependency.
- Align all Expo, React Native, and test packages with the selected SDK.
- Validate the dependency tree, automated checks, and Android native build.

## Non-goals

- No product behavior, finance data, or UI changes.
- No forced `npm audit` downgrade or arbitrary transitive overrides.

## Acceptance criteria

- `npm audit` has no safely resolvable vulnerabilities; any remaining upstream
  advisory must be documented with its package path and why the suggested
  change is incompatible.
- `npx expo-doctor` has no dependency or Hermes regression finding.
- Existing quality checks and Android build pass.
