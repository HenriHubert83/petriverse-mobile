# Petriverse Mobile

An independent, free landscape mobile adaptation of **Petriverse**, originally created by Marco van Hylckama Vlieg.

- Original: https://github.com/TheMarco/petriverse
- Reference fork: https://github.com/HenriHubert83/petriverse
- Pinned reference: `be96d3e0641571cc37255fb8701ea83e20c28aee` (0.3.0)
- Stack: React Native, Expo, TypeScript, React Native Skia.
- Targets: iOS and Android. Offline, no ads, no in-app purchases.

**Status: playable mobile beta; Henri tested TestFlight build 0.1.0 (2) on his iPhone and reported that it works well on 2026-11-29.** The development branch `phase-02-foundation` includes the 15-encounter journey, all 44 creature catalogue entries and narrated films, Field Journal, home pond, habitats and starting colonies, evolution, Experiments, audio, accessibility settings and durable local saves. Original artwork and the shared Skia renderer also drive the living title scene. See [feature parity and remaining verification](docs/FEATURE_PARITY.md).

Henri has playtested the game in Expo Go on his iPhone and confirmed the blank-dish fix. Later sound and menu fixes are included. TestFlight is now the preferred route for device testing. A complete playthrough, audio and native performance/lifecycle coverage in the signed build, and Android testing remain unverified. Automated results and their limits are recorded in the [development log](DEVLOG.md). Desktop Godot save import is not supported.

## TestFlight

The game is linked to the verified [Petriverse Expo project](https://expo.dev/accounts/henrihubert/projects/petriverse-mobile) and GitHub repository. The latest signed beta is **0.1.0 (2)**, built from `5eb043cf07aa1f6d71d927e25ea9b771dd40519c` with the Home Pond naming crash fix. Its native build and App Store Connect upload succeeded on 2026-11-29 CET; Henri subsequently installed and tested build 2 on his iPhone and reported that it works well. Detailed regression coverage and Android device testing remain outstanding. See the [TestFlight guide](docs/TESTFLIGHT.md) for both delivery records and the device regression check. A terminal and Replit are optional. Keep work on `phase-02-foundation`; no merge into `main` is needed.

## Android and Google Play

The selected Android workflow is an Expo production `.aab` build followed by Henri's manual upload in Google Play Console. No Google service-account key is required for that route. **Android version 0.1.0, version code 4, built successfully on 2026-11-29 at 23:11 CET** from `8ca12cc85f1c8feba65564dfc1ab1ce0e0770a8b`. Bundle validation, signature coverage, final manifest checks and 16 KB alignment of all packaged 64-bit libraries passed. The controlled build verified Skia's depth-one native compile/link pool for all four ABIs while preserving the standard worker, dependencies and device support. Two earlier attempts failed with disappearing Gradle daemons; the successful retry does not prove their cause. Henri's manual internal-test upload is next; Google Play acceptance and Android device playtesting remain unverified. Follow the [Google Play setup guide](docs/GOOGLE_PLAY_SETUP.md) and [readiness review](docs/GOOGLE_PLAY_READINESS.md) for the build/download links, remaining policy hosting and Android validation.

## Development
See [encounter engine](docs/ENCOUNTER_ENGINE.md), [technical audit](docs/TECHNICAL_AUDIT.md), [feature parity](docs/FEATURE_PARITY.md), [roadmap](docs/MOBILE_ROADMAP.md), and [development log](DEVLOG.md). GitHub is the source of truth. See [Replit run instructions](replit.md) for the Expo Go tunnel workflow and setup verification. Dependency versions have passed the installed SDK compatibility check; `package-lock.json` records the resolved versions.

On a development host, run `npm ci`, `npm test`, `npm run typecheck`, `npm run check:deps` and `npm run doctor`, then `npm run ios` or `npm run android`. For a physical phone outside Replit's network, use `npm run start:tunnel -- --port 8080` and scan the console QR code with Expo Go supporting SDK 58. A passing CPU test suite does not validate the Expo app or its GPU effects. Runtime artwork, fonts and native audio copies are bundled locally; the source asset importer is not required to run the game.

## Credits and license
See [CREDITS.md](CREDITS.md) and [LICENSE](LICENSE). Preserve third-party notices and record all adaptation changes. Store distribution and third-party asset rights must be verified before publication.
