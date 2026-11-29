# Google Play setup for Petriverse

Prepared 2026-11-29. Delivery remains on `phase-02-foundation`. This is preparation for an internal Android beta, not a public release.

Henri's selected workflow is **Expo builds the signed `.aab`; Henri downloads it and uploads it manually in Google Play Console**. This workflow needs no Google Cloud project or Google service-account key. Automated submission remains an optional future choice.

## Prepared in the repository

- Android package: `com.aiengineerhub.petriverse`.
- Existing Expo project: [Petriverse](https://expo.dev/accounts/henrihubert/projects/petriverse-mobile), ID `77b3b2d9-55c8-4604-b96e-89a230456887`.
- Build profile: `production`, Android App Bundle (`.aab`), Release/store distribution, remote version-code increments, current Expo build image.
- Optional automated-submit profile: `play-internal`, track `internal`, release status `draft`. It is not used for the selected manual-upload workflow. A draft upload does not make a build available to testers until its release is completed in Play Console.
- Generated native Android configuration blocks microphone, overlay and legacy shared-storage permissions, declares category `game`, and applies native dark mode through `expo-system-ui`.
- Settings includes a full offline privacy policy with a working contact link. The public HTML is generated from the same content at [privacy-policy.html](privacy-policy.html).
- Common credential files are excluded from Git and the build upload. Do not put keys into source or chat.

TypeScript, production Android JavaScript export and Android Prebuild passed after these changes. The generated manifest/resources contain the intended permission removals, game category and dark mode. Native library compilation, final merged AAB permissions/alignment and Android device behavior still need validation.

## Account-owner steps

### 1. App record created

Henri confirmed creation of **Petriverse** in Google Play Console on 2026-11-29, with a screenshot of its dashboard. Reuse that record in the existing developer account. Intended listing values are:

| Field | Value |
| --- | --- |
| App name | Petriverse |
| Default language | English, matching the current game |
| App or game | Game |
| Free or paid | Free |
| Package when referenced | `com.aiengineerhub.petriverse` |
| Initial audience | Internal testers |

The package is normally associated with the app through its first bundle upload; do not substitute a different identifier. The account owner completes developer declarations, account verification or terms if requested. Do not change the existing developer account or create a duplicate app.

### 2. Build and download the signed Android App Bundle

The existing Expo connection was asked to build Android with profile `production` and automatic submission disabled:

| Item | Value |
| --- | --- |
| Source commit | `4d1465ad543d9ff1886b8442dec426167aece511` |
| Build ID | `13497f45-4405-4d75-8dc2-f0bc9bbeaafb` |
| Profile/platform | `production` / Android |
| Automatic submission | Disabled |
| Recorded state | Failed during native compilation; no AAB produced |

[Open the first Expo build](https://expo.dev/accounts/henrihubert/projects/petriverse-mobile/builds/13497f45-4405-4d75-8dc2-f0bc9bbeaafb). It reached native compilation after credentials and JavaScript bundling succeeded, then the Gradle daemon disappeared while R8 and native compilation overlapped. This is consistent with memory pressure but does not prove an out-of-memory kill.

The [second build](https://expo.dev/accounts/henrihubert/projects/petriverse-mobile/builds/7a41b828-50bf-4db7-98c6-0abe8ebc31a7), from `695b0f425fd895eb9e04f5c922c713620922a7b3`, also failed with a disappearing Gradle daemon. Its two-worker Gradle limit was applied, but the last task was Skia's arm64 native bridge compilation. The logs did not report a compiler error or prove an out-of-memory kill. No AAB was produced by either attempt.

The next controlled attempt adds a depth-one CMake/Ninja pool for Skia's bridge compilation and linking, verifies the generated Ninja rules before compiling, and records numeric build-memory diagnostics and accessible cgroup OOM counters. It preserves the standard worker, 4 GB JVM heap, two Gradle workers, dependency versions, all ABIs and release optimization. The diagnostics are build-only and do not enter the app. Launch one Android production build with automatic submission disabled, then let Henri report its completion rather than repeatedly polling it. Verify a successful build's project, package, source commit, version code and `.aab` artifact before downloading.

Android still requires an upload signing key. Reuse Expo's existing valid managed upload keystore if configured. If Expo requests first-time signing setup, the account owner completes its official guided credential flow privately. Do not reset or revoke unrelated keys. This signing key is separate from a Google service account for automated submissions.

### 3. Upload the bundle manually in Google Play Console

1. Open the existing **Petriverse** app, then **Testing > Internal testing**. The dashboard's **Start testing now / Jetzt mit Tests beginnen** tasks also lead there.
2. Choose **Create new release**. If asked to configure Play App Signing, the account owner completes that setup, using Google's generated app-signing key for this new app and preserving any already configured signing.
3. Under **App bundles**, choose **Upload** and select the downloaded `.aab`. Confirm the package is `com.aiengineerhub.petriverse` and inspect any validation messages.
4. Enter a release name and release notes, then review the release. Resolve blocking errors before completing the internal rollout.
5. Select or create the intended tester list, save it, and use the internal test's opt-in link when the build is available. Sharing invitations and any public rollout are separate owner actions.

This route does not use EAS Submit, Google Cloud service-account setup or a JSON submission key. The upload is performed through Henri's signed-in Play Console session. Internal testing is the initial destination; do not promote to production as part of this setup.

### 4. Publish the prepared privacy policy

Publish [privacy-policy.html](privacy-policy.html) as a public page on the existing website. For Hostinger Website Builder, the text can be copied into a normal page titled **Petriverse Privacy Policy**; retain all policy sections and the contact link. The public URL must open without login and must not be a PDF or an editable document. Send back the final URL so it can be checked and entered in Play Console. No unpublished policy URL is embedded in the app: the full policy is already available offline under Settings.

The page describes the implemented local saves, settings, optional resident nicknames, OS-managed backups, deletion behavior and support contact. The existing website's own hosting/cookie practices remain governed by its website policy. If actual game data handling changes, update `src/privacy/privacyPolicy.ts` and regenerate the HTML:

```sh
node --import tsx scripts/generate-privacy-policy.ts
```

## Future builds and optional automated submission

For subsequent builds, use the existing Expo connection with an exact verified source commit, Android profile `production` and automatic submission disabled. Download each successful `.aab` and upload it through the same internal-testing screen. Remote version-code increments give each bundle a new version code.

For an optional CLI route using an already authenticated account:

```sh
npx --yes eas-cli@latest build --platform android --profile production
```

The CLI command does not select a Git revision automatically; run it only from the verified clean development checkout. The Expo plugin's build tool can select the exact commit directly.

If Henri later chooses automatic uploads, a Google service account can be configured following [Expo's official guide](https://github.com/expo/fyi/blob/main/creating-google-service-account.md). Reuse an appropriate existing account/key where possible, grant access only to Petriverse and the required testing operations, and upload any JSON key privately to Expo. Assign it to Android identifier `com.aiengineerhub.petriverse` for Expo Submit. Do not put credentials in chat, source or build archives, or broaden account roles merely to bypass an error. Push-notification/FCM credentials are not needed for this game.

The prepared `play-internal` submit profile is available for that future route. Verify the exact finished Android build before submission and use the explicit profile to preserve draft status:

```sh
# Optional future automated route only; requires submission credentials.
npx --yes eas-cli@latest submit --platform android --profile play-internal --id BUILD_ID
```

The Expo plugin's submit tool exposes the track but not draft status, so verify the resolved submission settings or use the explicit profile above. A successful upload does not itself establish tester availability or public release.

## Store information prepared for later public release

Suggested short description (under 80 characters):

> Draw living loops, protect your colony and explore a microscopic world.

Draft full description:

> A little universe, alive. Guide a tiny colony through a world of drifting organisms, living currents and unexpected discoveries.
>
> Draw loops between your cells to gather food. Protect Mother, avoid dangerous captures and choose adaptations as your journey unfolds across 15 encounters. Discover 44 kinds of microscopic life, revisit their narrated introductions in the Field Journal, and give rescued residents a home in your Home Pond.
>
> Play in landscape with pinch-to-zoom and pan controls, or try tap-to-connect controls. Adjust sound, visual quality, text size, contrast and motion to make the pond comfortable for you. Local automatic saves let you continue your journey later.
>
> Petriverse is free to play offline, with no advertisements or in-app purchases. No game account is required.
>
> Original Petriverse by Marco van Hylckama Vlieg. Mobile adaptation by Henri Hubert / AI Engineer Hub. Original game and artwork licensed under CC BY-NC 4.0.

Use real Android screenshots and a feature graphic before production. The game category may be Puzzle or Strategy depending on the final listing choice. Do not invent a content rating, audience age range, trader declaration or answers to account-specific requirements; the owner completes those questions based on the game and intended audience.

Current code supports **no ads**, **no in-app purchases** and **no login required** declarations. Data safety answers must be checked against the final compiled app and included SDKs; the game itself does not transmit local saves or run analytics. OS backups and optional support/store diagnostics are separately explained in the policy. Internal testing and a prepared policy do not constitute Google approval.

## Android test gate

Before public release, check the AAB's API level, 64-bit libraries, merged permissions and 16 KB memory-page alignment, then test graphics/performance, audio interruption, Android Back, landscape keyboard/naming, pinch/pan, save recovery and tablet/cutout layouts. Review Play's pre-launch report. Any account-specific closed-testing requirement must also be completed.

Sources: [Expo manual Android submission](https://docs.expo.dev/submit/android-manual/), [Expo automated Android submission](https://docs.expo.dev/submit/android/), [Google service-account setup](https://github.com/expo/fyi/blob/main/creating-google-service-account.md), [Play privacy-policy requirements](https://support.google.com/googleplay/android-developer/answer/10144311), [personal-account testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465).
