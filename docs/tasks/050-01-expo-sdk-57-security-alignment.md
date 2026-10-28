# Task 050-01: Align Expo SDK dependencies

Status: approved by the user's request to resolve the mobile audit findings.

1. Run `npx expo install expo@^57.0.9 --fix --npm`.
2. Remove direct `@expo/config-plugins` and install `expo-font` through Expo.
3. Run `npx expo-doctor`, `npm audit`, project quality checks, and Android
   Gradle assembly. Document the validation result.

## Result

- Expo SDK 57.0.31, React Native 0.86.3, and compatible Expo packages are
  installed. The direct internal config-plugin dependency was removed.
- `expo-font` and `expo-asset` are now explicit dependencies required by the
  icon test path; Android native files were regenerated with `expo prebuild`.
- The Android splash config plugin now consumes the supported
  `expo/config-plugins` export, so it does not require a direct internal
  package dependency.
- `npm audit fix` removed 17 of 20 findings, including the critical finding.
  The remaining three high findings are the `zod` and `deepmerge` advisories
  nested through Expo CLI and Jest's development dependency path. npm proposes
  an invalid downgrade to Expo SDK 51; no safe fix is currently available in
  the SDK 57 dependency line.
- Expo Doctor reports no dependency or Hermes regression issue. The Knip script
  was renamed to `knip:all` to avoid its executable-name collision. All 224
  tests, TypeScript validation, linting, Knip, and the Android debug build pass.
