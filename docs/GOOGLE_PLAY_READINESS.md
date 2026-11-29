# Google Play readiness review

Reviewed on 2026-11-29 against `phase-02-foundation` at `b151cf385fc7356513bfa4abb71bb2a550ba535d`.

## Preparation completed after the review

The subsequent Android preparation implements the in-app privacy policy and matching publishable HTML, blocks unnecessary overlay/shared-storage permissions, adds SDK-compatible native dark mode, explicitly identifies the Android app as a game, and configures a `play-internal` draft submission profile. TypeScript, Android JavaScript export and disposable Prebuild pass after these changes. Generated permission-removal directives, game category and dark resources were checked. See [Google Play setup](GOOGLE_PLAY_SETUP.md) for the prepared owner steps and current validation limits.

Henri has created the Play Console app record and selected manual `.aab` upload, so a Google service-account key is not needed. Public policy hosting remains outstanding. Two cloud builds reached native compilation but their Gradle daemons stopped unexpectedly, including the retry with two Gradle workers. A controlled attempt now adds a verified one-job Skia native compiler pool and memory diagnostics. Memory pressure remains a hypothesis pending evidence. Final AAB inspection and Android device testing remain outstanding. The original findings below describe the reviewed baseline rather than unimplemented work.

## Decision

The existing React Native/Expo app is a suitable basis for an Android internal beta. No second port or separate Expo project is needed. Source and local packaging checks found no demonstrated Android runtime blocker, but this is not a production-release sign-off: no signed Android AAB, native Android execution or Google Play acceptance has been verified.

Henri reported successful iPhone testing of TestFlight 0.1.0 (2) today. This confirms the iOS delivery route and device testing, not Android compatibility or every individual regression case.

## Verified checks

| Area | Result |
| --- | --- |
| Expo identity | Existing `@henrihubert/petriverse-mobile`, project `77b3b2d9-55c8-4604-b96e-89a230456887` |
| Android package | `com.aiengineerhub.petriverse` |
| Store artifact configuration | `production` uses store distribution, `android.buildType: app-bundle`, remote version codes and automatic increments |
| Preview configuration | `preview` produces an installable APK for testing outside Play |
| TypeScript | `npm run typecheck` passed |
| Android JavaScript packaging | Production export passed: 1,649 modules, 133 assets and a 4.3 MB Hermes bundle |
| Native project generation | Android Prebuild passed in a disposable source copy with no dependency installation |
| API levels | Generated Gradle settings import the installed React Native catalog: minimum 24, target 36, compile 37, build tools 37.0.0 |
| Native toolchain | Android Gradle Plugin 9.2.1, NDK 27.1.12297006 |
| 64-bit configuration | `arm64-v8a` and `x86_64` enabled, alongside 32-bit variants; final artifact verification outstanding |
| 16 KB readiness signals | React Native, Skia, Reanimated, Worklets and Expo Modules Core enable flexible page sizes; Skia also specifies 16 KB linker alignment. Final ELF and bundle ZIP alignment not verified |
| Runtime source | Android Back handlers, safe-area layout, audio lifecycle, supported playback-rate setter, local assets and local save handling are present |
| Save size probe | Representative 15-encounter in-memory persistence run: largest stored record 51,127 bytes, peak total 255,416 bytes. This is below the installed Android AsyncStorage default of 6 MB, but does not test native storage or unbounded lifetime profile growth |
| Dependencies | Live compatibility query timed out at the environment proxy. Offline SDK comparison reported dependencies up to date, with Expo's offline reliability warning |
| Existing Android builds | Expo returned no Android builds for this project |

The target API setting meets Google's current requirement for new phone apps and updates: Android 16/API 36 or higher. Native page-size support must be checked in the compiled artifact, not inferred solely from the framework version.

## Original review findings

1. **Privacy policy and Data safety.** No in-app privacy-policy text or link exists. Google requires an accessible public policy URL in Play Console and policy text or a link inside the app, including apps that do not access personal or sensitive data. Add a Petriverse-specific policy covering local saves/settings/resident names, retention/deletion and any OS-managed backups. The generated Android manifest currently enables `allowBackup`. The app source has no account, advertising, analytics or remote data-service integration; verify the shipped dependencies and actual behavior before completing the Data safety declaration. Do not invent a policy URL or a collection claim.
2. **Remove unnecessary permissions.** Generated main manifest includes `SYSTEM_ALERT_WINDOW`, `READ_EXTERNAL_STORAGE` and `WRITE_EXTERNAL_STORAGE`; the storage permissions are limited to API 32. The game does not need overlays or shared storage. Add them to `android.blockedPermissions`, then verify the final merged release manifest. Microphone access is already blocked. These extra declarations are cleanup findings, not a demonstrated Play rejection.
3. **Native UI configuration.** Prebuild warns that `userInterfaceStyle` needs `expo-system-ui` on Android. Game colors are explicit, but add the supported native configuration or remove the unsupported preference. Test system bars, keyboard resize and cutouts.
4. **Game category and large screens.** Create the Play listing as a game. The generated manifest currently has no `android:appCategory="game"`. Google documents a games exception to Android 16 large-screen orientation behavior and manages the category with App Bundles/Play App Signing. Verify final category and landscape behavior on tablets/foldables rather than assuming the orientation request is always enforced.
5. **Submission setup.** No explicit Android submit profile exists in `eas.json`. Add a profile targeting `internal` for the first beta. Verify the existing Play Console account/app, Android upload key and app-scoped Google service-account credentials in Expo. Do not assume the Apple credentials also cover Google Play.
6. **Actual Android validation.** Compile a signed Release AAB; inspect the merged manifest, target API, ABIs, permission removals and 16 KB ELF/ZIP alignment. Test on Android and review Play's pre-launch report. Source generation and JavaScript export do not compile native libraries.

Android device checks should include a full journey, Skia effects and low graphics mode, pinch/pan, navigation buttons and Back gestures, naming with the landscape keyboard, audio/background interruption, force-close/reopen save recovery, and tablet/cutout layouts. The generated manifest currently opts out of predictive Back; that is not itself evidence of a submission blocker.

## Delivery route

1. Finish the small Android preparation items above on `phase-02-foundation`.
2. Select or create Petriverse in the existing Google Play Console account, using the configured package, game category and free pricing. Reuse valid signing/service-account setup where available; the account owner completes any missing credential setup privately in official dashboards.
3. Use the existing Expo project and `production` build profile to create the Android AAB from a verified commit.
4. Submit that exact successful build to Play's **internal testing** track. Expo's current documentation supports the first release through EAS Submit once the app record and service account exist; a manual first upload is optional.
5. Test on Android and inspect Play's feedback. Before public release, complete the store listing, screenshots/feature graphic, privacy policy/Data safety, content rating, audience, ads declaration and distribution details.

For personal Play accounts created after 2023-11-13, Google requires an app-specific closed test with at least 12 testers continuously opted in for 14 days before applying for production access. This account's applicability has not been checked. Internal testing does not substitute for that requirement when it applies.

This review did not change app code/configuration, create credentials, start a cloud build, upload an Android release or modify `main`.

## Official sources checked

- [Expo Android submission and first-release setup](https://docs.expo.dev/submit/android/)
- [Google Play target API requirements](https://developer.android.com/google/play/requirements/target-sdk)
- [Android 16 KB page-size guidance and artifact checks](https://developer.android.com/guide/practices/page-sizes)
- [Google Play user-data and privacy-policy requirements](https://support.google.com/googleplay/android-developer/answer/10144311)
- [Google Play personal-account testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465)
- [Android orientation, resizability and games exception](https://developer.android.com/develop/adaptive-apps/guides/app-orientation-aspect-ratio-resizability)
