---
slug: update-the-plugin
title: How to Update the Plugin in Capacitor Apps Safely
description: 'Step-by-step guide to update the plugin in Capacitor apps: classify changes, run migrations, test locally, ship via CI/CD and verify rollback.'
author: Martin Donadieu
author_image_url: 'https://avatars.githubusercontent.com/u/4084527?v=4'
author_url: 'https://github.com/riderx'
created_at: 2026-12-07T10:16:00.798Z
updated_at: 2026-12-07T10:18:54.000Z
head_image: 'https://cdnimg.co/c504846a-b33a-4018-bc93-5bfa9be0f3af/d5219129-c7f5-413c-aea0-65f56189e803/update-the-plugin-software-update.jpg'
head_image_alt: How to Update the Plugin in Capacitor Apps Safely
keywords: 'update the plugin, Capacitor plugin, Capgo live updates, plugin migration, mobile release testing'
tag: 'Mobile, Updates, Tutorial'
published: true
locale: en
next_blog: ''
---
An email lands in your inbox: a plugin your Capacitor app depends on has shipped a new version, and the changelog mentions a security fix. You have a live update channel that can reach devices in minutes, a store release already sitting in review, and a plugin upgrade that touches the native layer on both platforms. Two of those can move tonight. One of them can't.

The instinct is to run the package manager command, watch the build pass, and push the bundle. That works often enough to be dangerous, because a green JavaScript build tells you nothing about whether the native bridge inside the app already installed on a user's phone still matches the JavaScript you just shipped.

Treating **update the plugin** as a release-safety decision changes the order of the work. You classify the change first, migrate and test the native side second, and confirm you can get back to the previous version before anything reaches a device.

## Table of Contents
- [Sort Your Update Into Web or Native Changes](#sort-your-update-into-web-or-native-changes)
  - [The package upgrade is the native change](#the-package-upgrade-is-the-native-change)
- [How to Upgrade the Plugin Step by Step](#how-to-upgrade-the-plugin-step-by-step)
- [Run Migrations Without Breaking Native Builds](#run-migrations-without-breaking-native-builds)
  - [The native rename work is where breakage hides](#the-native-rename-work-is-where-breakage-hides)
  - [Treat the Android toolchain as a pair](#treat-the-android-toolchain-as-a-pair)
- [Test Locally Before Anything Ships](#test-locally-before-anything-ships)
  - [What to actually do on each device](#what-to-actually-do-on-each-device)
- [Confirm the Rollback Path Before You Release](#confirm-the-rollback-path-before-you-release)
  - [Verify provenance before you adopt](#verify-provenance-before-you-adopt)
  - [Test the rollback, not just the update](#test-the-rollback-not-just-the-update)
  - [Write the criteria down first](#write-the-criteria-down-first)
- [Ship the Update Through CI/CD and Staged Rollout](#ship-the-update-through-cicd-and-staged-rollout)

<a id="sort-your-update-into-web-or-native-changes"></a>
## Sort Your Update Into Web or Native Changes

Every plugin update resolves into one of two release routes, and the route decides the rest of the work.

| Change | Live update possible | Needs store release |
| --- | --- | --- |
| JavaScript or TypeScript code | Yes | No |
| CSS, copy and static assets | Yes | No |
| capacitor.config.ts changes | No | Yes |
| Native plugin configuration | No | Yes |
| Native package install or upgrade | No | Yes |
| Capacitor major version upgrade | No | Yes |

The table looks obvious until you apply it to a real diff. Teams read their changes as one release and discover halfway through that they're shipping two.

<a id="the-package-upgrade-is-the-native-change"></a>
### The package upgrade is the native change

Here's where teams get burned. You fix a layout bug in JavaScript, bump `@capgo/capacitor-updater` to the latest version in the same branch, and push the whole thing as a live bundle. The CSS fix is web-safe. The package upgrade is not. It changes the native code compiled into your iOS and Android projects, so it belongs in a signed store build, not in a web bundle.

The same logic applies to `capacitor.config.ts`. Edits there never travel through a live update. If you change a plugin's configuration object, a permission string or an app ID, you've created a native release whether or not you touched a single line of Swift or Kotlin.

A useful way to read the diff is file by file. Anything under `ios/` or `android/`, any dependency in `package.json` that ships native code, and any config file the native layer reads at startup all point to the store route. Everything else, meaning JavaScript, TypeScript, CSS and assets, can go out through a channel.

> **Rule of thumb:** if you can't explain why the change is safe for an app that was built six weeks ago, it isn't a live update.

Dependency work is easy to postpone, and the cost of postponing it is measurable. A [large study of third-party library maintenance in Android apps](https://group.cispa.io/bugiel/publication/derr-17-ccs/derr-17-ccs.pdf) examined 1,264,118 applications and found that **85.6% of libraries could be upgraded by at least one version without changing application code**, yet roughly **70% of third-party libraries in those apps were severely outdated**. The upgrades were technically feasible and operationally neglected. That's a release discipline problem, not a compatibility problem.

The route also determines the queue you join. [Apple's 2025 App Store Transparency Report](https://www.apple.com/legal/app-store/transparency/2025/) counted **9,100,620 app submissions reviewed during 2025**, which is the line every native change stands in. A web bundle skips it entirely.

The split exists because of how [plugin architecture in Capacitor](https://capgo.app/blog/what-is-plugin-architecture) works. A JavaScript proxy calls into a native implementation that was compiled into the binary the user installed. Change either side without the other and the contract breaks.

Write down which route your update takes before you open a terminal. The steps that follow depend on it.

<a id="how-to-upgrade-the-plugin-step-by-step"></a>
## How to Upgrade the Plugin Step by Step

The sequence below is the order I'd run it in. It's deliberately front-loaded with the boring parts, because the boring parts are what make a failure attributable later.

![A step-by-step guide illustrating how to safely upgrade Capacitor plugins in a software development project.](https://cdnimg.co/c504846a-b33a-4018-bc93-5bfa9be0f3af/cc15e528-78d3-46eb-aff3-608cd3b03763/update-the-plugin-upgrade-process.jpg)

1. **Branch and record the baseline versions.** Write down the Capacitor CLI, core, iOS, Android, Gradle, Kotlin and JDK versions in the branch or a short README. When something breaks three days later, that record turns a day of guessing into a five-minute comparison. Skipping it is the single most common reason teams can't tell whether a regression came from the plugin or from their own code.

2. **Build the untouched app cleanly first.** Run a full build from a clean checkout before you change a single dependency. You need one known-good artifact to compare against, and a cached build from last week doesn't count.

3. **Install the new version deliberately.** Run `npm install @capgo/capacitor-updater@latest` for the newest release, or pin the exact version your team has tested. Pinning matters more than people admit: `latest` means something different tomorrow, and a lockfile that drifts without notice turns a reproducible upgrade into an unrepeatable one.

4. **Run `npx cap sync`.** This is the step people forget. The npm install only updates the JavaScript side. `cap sync` copies the updated plugin code into the iOS and Android projects and refreshes the native dependency files. Skip it and you're running new JavaScript against old native code, which is exactly the mismatch that produces phantom bugs no one can reproduce.

5. **Confirm `notifyAppReady()` still runs after your app loads.** The updater needs that call to mark the bundle as healthy. If a refactor moves your bootstrap code or throws before it runs, the next launch can roll your bundle back on its own, and you'll spend an afternoon debugging a feature that vanished.

6. **Run the official migration utility where one exists, and keep its output.** Save the diff and read it. Generated edits are a starting point, not a review substitute.

7. **Commit the lockfile and every changed native file as one change.** Splitting the JavaScript commit from the native commit feels tidy and makes review harder, because the reviewer can no longer see that the bridge and the proxy moved together.

Capgo's setup follows this same shape. You install the open-source updater plugin once and keep your normal native release flow, so the plugin install is a one-time native change rather than something you repeat on every release.

Success looks specific: both platforms build from the same commit, the app launches, and the console shows no updater errors on first run. If you can't get that on a clean checkout, you're not ready to ship anything.

<a id="run-migrations-without-breaking-native-builds"></a>
## Run Migrations Without Breaking Native Builds

The dangerous failure mode in a plugin upgrade is a build that passes. TypeScript compiles, lint is clean, the app boots in the simulator, and the native incompatibility is still sitting there waiting for a device with the wrong OS version.

A plugin update is a coordinated migration across the API surface, the native build and the runtime, not a version number change. For a major version, read every generated diff before you accept it. Automated edits are confident and occasionally wrong.

| Old API or setting | Replacement | Where it applies |
| --- | --- | --- |
| `pluginId` | `identifier` | iOS plugin class using `CAPBridgedPlugin` |
| `success()` | `resolve()` | Plugin method callbacks |
| `error()` | `reject()` | Plugin method callbacks |
| Removed platform helpers | `getPlatform()` and `isNativePlatform()` | JavaScript code |
| `kotlinOptions {}` | `compilerOptions {}` | Android `build.gradle` files |
| `kotlin-android-extensions` | Remove the plugin, use view binding or `findViewById` | Android build files |

<a id="the-native-rename-work-is-where-breakage-hides"></a>
### The native rename work is where breakage hides

Capacitor's own [plugin migration documentation](https://capacitorjs.com/docs/v5/updating/plugins/5-0) lists the changes that catch teams out: iOS plugin requirements moving to instance-level `CAPBridgedPlugin` properties, `pluginId` becoming `identifier`, removed `success()` and `error()` calls replaced by `resolve()` and `reject()`, and removed platform helpers replaced by `getPlatform()` and `isNativePlatform()`. None of those break a JavaScript build. All of them break a plugin at runtime.

This is the same class of work as migrating a Cordova-style plugin, where the [barcode scanner plugin walkthrough](https://capgo.app/blog/barcode-scanner-cordova) shows how much of the job lives in native configuration rather than in the JavaScript call site.

<a id="treat-the-android-toolchain-as-a-pair"></a>
### Treat the Android toolchain as a pair

Upgrading a Gradle plugin usually forces a Gradle upgrade or build-file changes, and Android's compatibility matrix ties Android Gradle Plugin versions to specific Gradle, SDK Build Tools and JDK versions, sometimes Kotlin as well. Upgrade AGP and Gradle together as a tested pair, run the Android Studio AGP Upgrade Assistant, and clear deprecated DSL usage before you touch application code.

For Capacitor 8, Kotlin 2.2 is a real break from Kotlin 1.x. The `kotlinOptions {}` block is deprecated in favor of `compilerOptions {}`, and `kotlin-android-extensions` is gone. A build that works on a laptop with an older JDK will fail in CI or during cloud signing, and the fix is version locks in your build files rather than another retry.

Three outputs confirm the migration: a clean TypeScript compile, an Android release build and an iOS archive. Anything less is a partial answer.

<a id="test-locally-before-anything-ships"></a>
## Test Locally Before Anything Ships

Order the test layers from cheapest to most expensive, so a failure stops you before you've spent an hour flashing devices.

| Test layer | Runs on | What it catches |
| --- | --- | --- |
| TypeScript compile and lint | Changed source files | Type and import breaks |
| Unit tests | Plugin wrapper calls | Logic regressions |
| Android debug and release builds | Locked toolchain | Gradle, AGP and Kotlin mismatches |
| iOS archive build | Xcode with signing | Bridge and deployment target errors |
| Oldest supported Android device | Permissions and lifecycle | Native API failures |
| Current Android and iOS devices | Deep links and background work | Platform behavior changes |
| Upgrade from previous build | Installed app data | Storage and migration bugs |

The device matrix is where the time goes, and it's where teams cut corners. One API-level boundary device, one older supported Android device, and one current device per platform is the minimum that catches anything meaningful.

<a id="what-to-actually-do-on-each-device"></a>
### What to actually do on each device

On every device, walk the same short script: trigger each permission prompt, background the app and bring it back, force process death and relaunch, open a deep link, let a background task run, and put the device in airplane mode to see how the plugin behaves offline. Those six checks catch the majority of native regressions, and they take minutes rather than hours.

Then run the upgrade path. Install the previous build, use it enough to write real data, and install the new build over the top. Storage migrations and schema changes only fail when old data is present, which is exactly the condition a fresh install never reproduces.

> **Practical rule:** a fresh install proves the plugin works. An upgrade proves your users will keep working.

Research on package ecosystems is reassuring here, if you use it correctly. A [study of dependency update behavior](https://dl.acm.org/doi/fullHtml/10.1145/3447245) found that developers reported upstream breaking changes relatively rarely, with a median below once per year, and only about a quarter hit one in a given year. The lesson isn't that updates are safe. It's that risk is unevenly distributed, so classify the update first and spend your device time on the handful that cross a native boundary.

Before trusting any result, check the compatibility points that fail most often: minimum OS versions, an AGP or Xcode change, permission behavior and transitive dependencies. Watch install failures and crash rates during this phase, not just whether the build turned green. A [structured QA pass for app releases](https://capgo.app/blog/app-quality-assurance) is the difference between a checklist and a habit.

<a id="confirm-the-rollback-path-before-you-release"></a>
## Confirm the Rollback Path Before You Release

Not every release should go out the day it appears. That sentence sounds like caution for its own sake until you've watched a plugin update take down a login screen for a subset of Android devices at 2am.

Security-critical fixes justify fast adoption. Feature updates, and any plugin with access to credentials, source code or production systems, deserve a short delay and a real check. The [software supply chain security guidance from NIST](https://csrc.nist.gov/csrc/media/presentations/2026/takeaways-on-software-supply-chain-security/images-media/20260923_williamstakeaway.pdf) is blunt about why: plugins and agent skills are now treated as attack vectors, the ecosystem is effectively reinventing package management, and transitive dependencies plus weak approved-path controls add risk on top. The same guidance recommends pinning a known-good version and delaying adoption of new releases so a malicious update can be detected before it reaches everyone.

![A diagram outlining release strategies for software updates, including security fixes, feature updates, and plugin management.](https://cdnimg.co/c504846a-b33a-4018-bc93-5bfa9be0f3af/91a65140-5e60-4db7-9c4f-6c0279fd3da7/update-the-plugin-release-strategy.jpg)

<a id="verify-provenance-before-you-adopt"></a>
### Verify provenance before you adopt

Four checks, in order of how often they catch something. Compare checksums or signatures where the publisher provides them. Confirm the maintainer or owner hasn't changed hands, since a transfer is a classic precursor to a malicious release. Read the changelog for anomalies, especially a version that fixes one thing and touches forty files. And review the dependency diff, because a plugin update that pulls in two new transitive packages is a different risk than the one you reviewed.

"Latest" can be less safe than a briefly delayed, verified version. That's the contrarian position, and it holds most strongly for plugins that touch your build tooling or your credentials.

<a id="test-the-rollback-not-just-the-update"></a>
### Test the rollback, not just the update

Many developers test the forward path and assume the reverse one works. Install the new bundle, then trigger a rollback to the last compatible bundle or native build, and confirm the app returns to a working state and reports the old version. If you've never executed that path, you don't have a rollback plan, you have a rollback intention.

Capgo's Live Updates support channels, staged rollouts and one-click rollback, which means the rollback test is something you can run from the dashboard or the CLI rather than a manual rebuild under pressure.

<a id="write-the-criteria-down-first"></a>
### Write the criteria down first

Define, before release, what would make you pull it: a rising install-failure rate, plugin-call errors shortly after launch, or crashes concentrated on one device class. Keep the rollout staged so a rollback only affects the group that received the update. Then name the person who can make the call. A rollback decision that needs three approvals at midnight is a rollback that happens too late.

> "The most underserved angle is that update the plugin is not simply a maintenance task. It is a trust and incident-response decision."

That framing changes what you keep. Tag the last known-good version, keep its artifacts reachable, and confirm the path back in a [rollback plan you've actually rehearsed](https://capgo.app/blog/what-is-rollback) rather than one you've documented.

<a id="ship-the-update-through-cicd-and-staged-rollout"></a>
## Ship the Update Through CI/CD and Staged Rollout

The pipeline is where a locally successful build goes to die. Lock the JDK, Gradle wrapper, AGP and Kotlin versions in your CI configuration, and run clean builds that don't reuse cached artifacts. Android's own [AGP release guidance](https://developer.android.com/build/releases/about-agp?hl=en) recommends upgrading Gradle whenever the Gradle plugin is upgraded, and its compatibility tables list required toolchain versions rather than permitting arbitrary combinations. A version mismatch between your laptop and the runner is a real failure, not a formatting issue.

![A man sitting at a desk looking at a laptop screen showing a staged rollout process.](https://cdnimg.co/c504846a-b33a-4018-bc93-5bfa9be0f3af/30b1c0ea-cf1d-4377-8167-a14359cd53b0/update-the-plugin-staged-rollout.jpg)

1. **Lock the toolchain and build clean.** Pin JDK, Gradle wrapper, AGP and Kotlin in the pipeline config, then build without reusing caches. This is the step that prevents the "works on my machine, fails in cloud signing" loop.

2. **Produce both artifacts from that environment.** The Android release build and the iOS archive should come out of the same locked configuration, so a toolchain difference can't masquerade as a code bug.

3. **Validate the artifact before it leaves CI.** Confirm the version number, the signing identity and the plugin list match the baseline you recorded on day one. A mismatch here is worth stopping for.

4. **Upload web bundles to a channel.** Teams upload a bundle with `capgo bundle upload` from CI or a laptop, and Capgo validates, signs and publishes it to a channel such as beta. Devices pull it on their next launch or background check, and most of your active users are running the new bundle within a day.

5. **Start staged and widen slowly.** Release to a small share of users on that channel, watch install failures and plugin-call errors, and only widen while the numbers hold. The point of staging isn't ceremony. It's that a bad bundle reaches a few hundred people instead of everyone.

6. **Keep native builds on the store track.** A live update never replaces a store release. Native changes still go through review, and treating the two as interchangeable is how teams end up with a binary and a bundle that disagree about the API.

If you're automating the wider release flow, the [release automation patterns for Capacitor apps](https://capgo.app/blog/app-release-automation) cover the surrounding steps: versioning, signing and promotion between channels.

When a rollback criterion trips, stop the rollout and fall back to the last compatible bundle or native release immediately. Don't diagnose first and roll back second. The diagnosis is easier once users are on a working version.

---

Capgo gives Capacitor teams the release controls this whole workflow depends on: live updates that push JavaScript, CSS and asset fixes to users in minutes, with channels, staged rollouts and one-click rollback, alongside native builds for the changes that still need a store review. If you're still deciding whether your next plugin update is web-safe or native, [visit Capgo](https://capgo.app) and see how the updater plugin, channels and rollback fit into the release process you already run.
