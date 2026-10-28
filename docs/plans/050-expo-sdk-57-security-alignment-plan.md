# Plan: Expo SDK 57 security alignment

1. Upgrade `expo` to the supported SDK 57 patch release and run Expo's
   dependency resolver.
2. Remove the direct internal config-plugin package and add `expo-font` as the
   peer dependency required by `@expo/vector-icons`.
3. Check package compatibility with Expo Doctor, audit the resolved tree, then
   run quality checks and an Android Gradle build.

Rationale: `npm audit fix --force` proposes an incompatible Expo downgrade,
whereas Expo Doctor specifically identifies SDK 57.0.9+ as the fix for the
installed Hermes regression and the SDK resolver aligns native dependencies.

The plan does not use an `overrides` entry for the remaining Expo CLI `zod`
advisory: it would force a major Zod API change inside Expo's internal CLI
package without an upstream compatibility guarantee.
