# Google Play setup for Petriverse

Prepared 2026-11-29. Delivery remains on `phase-02-foundation`. This is preparation for an internal Android beta, not a public release.

## Prepared in the repository

- Android package: `com.aiengineerhub.petriverse`.
- Existing Expo project: [Petriverse](https://expo.dev/accounts/henrihubert/projects/petriverse-mobile), ID `77b3b2d9-55c8-4604-b96e-89a230456887`.
- Build profile: `production`, Android App Bundle (`.aab`), Release/store distribution, remote version-code increments, current Expo build image.
- Submit profile: `play-internal`, track `internal`, release status `draft`. A successful draft upload does not make a build available to testers until its release is completed in Play Console.
- Generated native Android configuration blocks microphone, overlay and legacy shared-storage permissions, declares category `game`, and applies native dark mode through `expo-system-ui`.
- Settings includes a full offline privacy policy with a working contact link. The public HTML is generated from the same content at [privacy-policy.html](privacy-policy.html).
- Common credential files are excluded from Git and the build upload. Do not put keys into source or chat.

TypeScript, production Android JavaScript export and Android Prebuild passed after these changes. The generated manifest/resources contain the intended permission removals, game category and dark mode. Native library compilation, final merged AAB permissions/alignment and Android device behavior still need validation.

## Account-owner steps

### 1. Create the app record in Google Play Console

Open [Google Play Console](https://play.google.com/console/) in the existing developer account that should publish the game. If Petriverse already exists, reuse its record. Otherwise choose **Create app**:

| Field | Value |
| --- | --- |
| App name | Petriverse |
| Default language | English, matching the current game |
| App or game | Game |
| Free or paid | Free |
| Package when referenced | `com.aiengineerhub.petriverse` |
| Initial audience | Internal testers |

The package is normally associated with the app through its first bundle upload; do not substitute a different identifier. The account owner completes developer declarations, account verification or terms if requested. Do not change the existing developer account or create a duplicate app.

### 2. Configure Google submission credentials in Expo

A read-only check of [Expo account credentials](https://expo.dev/accounts/henrihubert/credentials) on 2026-11-29 showed **no Google Service Account keys associated with the account**. This is separate from the working Apple credentials. Android upload-key presence has not yet been verified.

If an existing Google service account and JSON key already used for the developer's other games is appropriate, reuse it with access to Petriverse. Otherwise follow [Expo's official Google service-account setup guide](https://github.com/expo/fyi/blob/main/creating-google-service-account.md) privately:

1. In Google Cloud, select an existing suitable project or create one, enable the **Google Play Android Developer API**, and create/select the service account.
2. The account owner creates/downloads any necessary JSON key privately. Never paste the JSON into chat or commit it.
3. In Play Console **Users and permissions**, grant that service account access to **Petriverse** and the permissions needed to view/edit its draft and upload/manage testing releases. Limit permissions to the selected app and testing task; do not give administrator or all-app access merely to bypass an error. Complete initial Play App Signing setup as the owner. If an API operation requests additional rights, inspect that operation before expanding access.
4. Upload the key through the official Expo credentials dashboard. Assign it as the **Google service account key for Expo Submit** for Android application identifier `com.aiengineerhub.petriverse`. Uploading a key at account level alone may not associate it with this app.
5. Reuse an existing valid Android upload keystore if one is configured. If first-time EAS Build requires a new upload keystore, complete the official guided credential flow privately. Do not reset/revoke unrelated keys.

Only the app record URL and confirmation that credential setup is complete are needed in chat, not passwords, JSON files, MFA codes or private keys. Push-notification/FCM credentials are not needed for this game.

### 3. Publish the prepared privacy policy

Publish [privacy-policy.html](privacy-policy.html) as a public page on the existing website. For Hostinger Website Builder, the text can be copied into a normal page titled **Petriverse Privacy Policy**; retain all policy sections and the contact link. The public URL must open without login and must not be a PDF or an editable document. Send back the final URL so it can be checked and entered in Play Console. No unpublished policy URL is embedded in the app: the full policy is already available offline under Settings.

The page describes the implemented local saves, settings, optional resident nicknames, OS-managed backups, deletion behavior and support contact. The existing website's own hosting/cookie practices remain governed by its website policy. If actual game data handling changes, update `src/privacy/privacyPolicy.ts` and regenerate the HTML:

```sh
node --import tsx scripts/generate-privacy-policy.ts
```

## Build and submit after account setup

Use the existing Expo connection to build Android from the verified prepared commit with `production`. Verify the finished build's project, package, source, version code and AAB artifact, then inspect native compatibility and submit that exact build to `internal`.

For an optional CLI route using an already authenticated account:

```sh
npx --yes eas-cli@latest build --platform android --profile production
# Replace BUILD_ID with the verified successful Android build ID.
npx --yes eas-cli@latest submit --platform android --profile play-internal --id BUILD_ID
```

The CLI commands do not select a Git revision automatically; run them only from the verified clean development checkout. The Expo plugin's build tool can select the exact commit directly. Its submit tool exposes the track but not the draft status, so verify that the intended submission configuration is actually used; otherwise use the explicit submit profile above. Do not assume a profile name alone selects a track or rollout status.

Expo's current documentation supports an app's first release directly through EAS Submit once its Play app record and service account are set up. A manual first upload is optional. Inspect the resulting Play release, finish the internal rollout, select the testers and use Play's opt-in link. Tester invitations and any public rollout are separate actions.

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

Sources: [Expo Android submission](https://docs.expo.dev/submit/android/), [Google service-account setup](https://github.com/expo/fyi/blob/main/creating-google-service-account.md), [Play privacy-policy requirements](https://support.google.com/googleplay/android-developer/answer/10144311), [personal-account testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465).
