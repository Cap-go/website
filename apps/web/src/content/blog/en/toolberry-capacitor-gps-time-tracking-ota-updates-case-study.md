---
slug: toolberry-capacitor-gps-time-tracking-ota-updates-case-study
title: How ToolBerry Uses Capgo for GPS and OTA Updates
description: How a free, offline-first field service app for trade crews uses Capgo Background Geolocation, Capacitor Updater, and Social Login for GPS and OTA fixes.
author: Stasi
author_image_url: https://toolberry.net/_astro/home.DQp3zOsk.png
author_url: https://toolberry.net/
created_at: 2026-12-23T09:00:00.000Z
updated_at: 2026-12-23T09:00:00.000Z
head_image: /blog-images/how-background-tasks-work-in-capacitor.webp
head_image_alt: Illustration of background tasks and live update control in a Capacitor app
keywords: Capacitor, Capgo, background geolocation, live updates, OTA updates, Google sign-in, offline-first, field service app
tag: Case Study, Capacitor, Mobile
published: true
locale: en
origin: human
next_blog: ''
---

*Guest post by Stasi, founder of [ToolBerry](https://toolberry.net/).*

## Introduction

I am Stasi, founder of ToolBerry. ToolBerry is a free field service app for trade crews: jobs, quotes, invoices, scheduling, timesheets and checklists in one place. We build it in San Diego, California, with Vue 3, Quasar and Capacitor, and one codebase runs on iPhone, iPad, Android and the web.

ToolBerry is offline-first. Every record lives on the device in SQLite, so a crew in a crawl space or on a rural site keeps working, and nothing waits on a server. The free app has every feature and syncs through the owner's own Dropbox.

Three Capgo plugins are part of that app:

- [Background Geolocation](/plugins/capacitor-background-geolocation/) runs our GPS time tracking.
- [Capacitor Updater](/plugins/capacitor-updater/) sends web fixes to phones without a new store build.
- [Social Login](/plugins/capacitor-social-login/) powers the Google Drive sign-in we are adding next.

## Why we picked Capgo

We are a small team, and a field service app needs a lot of native work: GPS in the background, camera, files, contacts, payments, notifications. I did not want us to write and maintain native modules for problems other people have already solved.

When we planned GPS time tracking, the design doc said it plainly: prefer a maintained plugin over a custom native module, and keep a thin layer around it so we could swap it later. Capgo met that bar three times. The plugins are built for Capacitor first, they are open source, so we can read the Swift and Kotlin when something surprises us, and the over-the-air service comes from the same people.

## GPS time tracking with Background Geolocation

Crew members forget to clock in. They are on a ladder, not in an app. So we let the phone do it.

While tracking is on, the phone records where the crew member was during working hours and matches it to the customer's sites and the scheduled jobs. Later, the crew member sees a timeline of the day, fixes anything that looks wrong, and submits it as draft timesheets. The raw location history stays on the phone. Only the timesheets sync.

[Background Geolocation](/plugins/capacitor-background-geolocation/) does the hard part. We start one watcher with a background notification ("Time tracking") and a 25 meter distance filter, so the phone reports a new point only when it has moved. Each point is saved in local SQLite, so no point needs a connection.

iOS taught us one lesson: in the background it can reload the WebView, and the JavaScript that receives the points goes away for a while. The plugin is open source, so we added a small native buffer in our build. The plugin writes each point to a file, and the app saves those points into SQLite as soon as its JavaScript runs again. Each point carries its workspace ID, so it can never land in the wrong workspace.

## Over-the-air updates with Capacitor Updater

Most of ToolBerry is web code, and a store review for a one-line fix is slow for everyone. [Capacitor Updater](/plugins/capacitor-updater/) sends the web bundle straight to installed apps.

We decide the path with one question: does the app binary on the phone already contain everything this change needs?

- If yes (JavaScript, Vue, CSS, translations, config), the change goes out over the air.
- If no (a new plugin, a permission, an icon, anything under ios/ or android/), it goes through the stores.

The upload is a GitHub Actions workflow that we start by hand. It builds the same web bundle the store build uses, encrypts it end to end with our own key, and uploads it to a qa channel. We test there first, and then we promote it to production. Changes to dialogs and wizards get a check on real iPhone and Android devices before they reach production.

Capacitor Updater also has a safety net: if a new bundle does not report that it started, the plugin rolls back to the last good one. So the report is the first thing our boot code does on every native launch:

```ts
export default boot(() => {
  if (!Capacitor.isNativePlatform()) return

  // Every native launch, never behind a feature flag:
  // without this call, Capgo rolls the bundle back.
  CapacitorUpdater.notifyAppReady().catch((error: unknown) => {
    log.error('Failed to notify Capgo that the app is ready', error)
  })

  // Then tag error reports with the running bundle,
  // so we can tell errors before and after a fix.
  void tagOtaBundle()
})
```

## Google Drive sign-in with Social Login, next

Today the free app syncs through the owner's own Dropbox. Next, owners can pick Google Drive, and its sign-in runs on [Social Login](/plugins/capacitor-social-login/).

On iPhone and Android, the plugin shows Google's own sign-in sheet, which is what Google asks native apps to use. We run it in offline mode, so the plugin returns a one-time code, and we trade that code for tokens. Web, iOS and Android all end with the same kind of token. We ask Google only for access to the files the app creates, nothing else in the owner's Drive.

## What we learned

1. Ship native pieces early. Social Login is native code, so it went into our store builds before Google Drive is switched on. When Drive is ready, turning it on is a web change that Capacitor Updater can carry.
2. Protect the rollback. Never put notifyAppReady() behind a flag or after slow work.
3. Read the source. Open-source plugins mean you are never stuck waiting. When iOS surprised us, the fix was a small patch, not a rewrite.
4. Keep raw data on the device. GPS points never leave the phone. Only the timesheets the crew submits do.

## Conclusion

Capgo lets a small team ship native features we did not have time to build ourselves, and fix the web layer without waiting on a store review.

> ToolBerry runs on Capacitor, and Capgo gives us GPS time tracking and over-the-air updates today, with Google Drive sign-in next. One small team, and problems we did not have to build ourselves.

Stasi, founder, [ToolBerry](https://toolberry.net/)

Stasi is the founder of ToolBerry, the free field service app for trade crews, built in San Diego, California. The free app is free forever. Try it at [toolberry.net](https://toolberry.net/).