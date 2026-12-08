---
slug: build-mobile-apps-from-your-phone-without-a-computer
title: "Build, Test, and Install Mobile Apps Entirely From Your Phone — No Computer Needed"
description: >-
  Capgo now brings together Cloud Terminal with GitHub sync, per-app stored signing keys, Cloud Simulators, direct phone install links, and Capgo MCP in OpenAI (with more marketplaces coming soon) so you can build and ship real native iOS and Android apps straight from your phone.
author: Martin Donadieu
author_image_url: 'https://avatars.githubusercontent.com/u/4084527?v=4'
author_url: 'https://x.com/martindonadieu'
created_at: 2026-12-08T13:00:00.000Z
updated_at: 2026-12-08T13:00:00.000Z
head_image: /capgo_social.png
head_image_alt: "Build, test, sign, and install native iOS and Android apps from your phone with Capgo Cloud Terminal, Simulators, MCP, and direct install links"
keywords: build mobile app from phone without computer, Capgo Cloud Terminal, direct install link iOS Android, Capgo MCP OpenAI ChatGPT, GitHub code sync cloud terminal, per-app signing credentials Capgo, cloud iOS Android simulator, Capacitor AI app builder
tag: Product, Cloud, Mobile
published: true
locale: en
origin: human
next_blog: ''
takeaways:
  - "You can now go from a prompt on your phone to a real signed native iOS or Android app on your home screen—no laptop, no Mac, no Xcode, no TestFlight, and no Expo Go."
  - "Capgo MCP is available in OpenAI (ChatGPT) and coming soon to other AI marketplaces, alongside direct OAuth 2.1 connections for Claude, Cursor, VS Code, and Lovable."
  - "Cloud Terminal gives your AI assistant a dedicated Linux VM with GitHub Code Sync, while Capgo stores your signing credentials per app and uses them automatically for Cloud Builds and the CLI."
  - "Preview builds on Cloud iOS & Android Simulators in your browser, then tap a direct install link to put the real app on your iPhone or Android phone and keep updating it over the air."
cta:
  title: "Build your next mobile app straight from chat"
  text: "Connect the hosted Capgo MCP, start a free trial with included Cloud Terminal and build minutes, and install your first native app on your phone."
  href: "/phone-install/"
  label: "See Phone Install"
faq:
  - question: "Can I really build and install an iOS app using only my phone?"
    answer: "Yes. Connect the hosted Capgo MCP in ChatGPT, Claude, or another remote MCP client on your phone. Save your GitHub repo and Admin App Store Connect API key once in Builds > Credentials from your phone browser, register your iPhone from a 7-day Safari link, and let your assistant write the app in Cloud Terminal, compile and sign it with Capgo Cloud Build, and send you a one-tap Safari install link."
  - question: "Is Capgo MCP available in OpenAI and other marketplaces?"
    answer: "Yes. Capgo MCP is available in OpenAI (ChatGPT) and is coming soon to other AI marketplaces. You can also connect the hosted server directly at https://api.capgo.app/mcp in Claude, Cursor, VS Code, Lovable, or any remote MCP client with OAuth 2.1 sign-in and automatic token refresh."
  - question: "How does Capgo handle my GitHub token and signing keys safely?"
    answer: "You never paste secrets into chat or MCP arguments. Both Code sync (GitHub) and Build signing credentials live per app in your signed-in Capgo console (MFA supported) under Builds > Credentials. Your GitHub token is encrypted with AES-256-GCM and exposed only to root git inside the terminal sandbox, and your signing keys are encrypted at rest, viewable/deletable anytime, and used automatically by Cloud Builds and the CLI."
  - question: "Do I need a Mac or a physical test device to test my build?"
    answer: "No. You can launch real cloud iOS and Android simulators directly from Builds > Simulators in the Capgo console, from saved builds, from the CLI, or via MCP—each with its own shareable URL—or install Ad Hoc iOS and APK Android builds directly onto your phone from a link."
---

For years, shipping a real mobile app meant sitting at a desk with a Mac, Xcode, Android Studio, signing certificates scattered across keychains, and a cable plugged into your phone.

Today, that entire loop works **straight from your phone — without a computer**.

Over the last few releases, we shipped six pieces that fit together into one end-to-end mobile workflow:

1. **Capgo MCP in OpenAI (and soon more marketplaces)** — connect your Capgo account directly inside ChatGPT and other AI clients.
2. **Cloud Terminal** — a real, isolated Linux VM workspace your AI assistant drives from chat.
3. **GitHub Code Sync for Cloud Terminal** — save your repo once per app and push or pull commits securely across sessions.
4. **Per-app Stored Signing & Build Keys** — keep iOS and Android credentials stored by app in Capgo, automatically used by builds and the CLI.
5. **Cloud Simulators** — real iOS and Android simulators in the browser and over MCP.
6. **Direct Phone Install Links** — one-tap over-the-air Ad Hoc install on iPhone and direct APK download on Android, no TestFlight and no Expo Go.

Put them together and you can pull out your phone, describe an app in chat, watch your assistant write it, push it to GitHub, compile and sign it on Capgo Cloud Build, test it on a cloud simulator, tap a link to install the real native app on your home screen, and ship instant live updates afterwards.

## 1. Capgo MCP in OpenAI — and coming soon to more marketplaces

Our hosted [Capgo MCP server](/mcp/) (`https://api.capgo.app/mcp`) is now available in **OpenAI (ChatGPT)**, and we are rolling it out to **additional AI marketplaces soon**. You can also connect it directly today in Claude, Cursor, VS Code, Lovable, and any remote MCP client.

- **One-click OAuth 2.1 with refresh tokens**: sign in through the Capgo console consent page (with SSO and MFA support), choose which organizations the client can access, and stay connected with rotating refresh tokens.
- **Per-client revocation**: each connected client gets its own `MCP · <client>` key on your API keys page, inheriting your exact RBAC roles, rate limits, and audit logs.
- **Full Capgo Skills library included**: the hosted MCP exposes our workflow guides and the full [Capgo Skills](/skills/) library so your assistant knows current Capacitor conventions, plugins, and store rules out of the box.

## 2. Cloud Terminal: a real Linux workspace driven from chat

With [Capgo Cloud Terminal](/cloud-terminal/), your AI assistant no longer stops at generating code snippets you have to copy onto a laptop. It starts a dedicated, ephemeral Linux VM (`capgo_start_terminal`) with Node.js 24, `npm`, `npx`, `git`, and `curl`, writes files, installs packages, runs builds, and ships through Capgo.

- **Pre-authenticated with your Capgo permissions**: each session is locked to the user who created it and receives their `CAPGO_TOKEN`, so `npx @capgo/cli` works inside the terminal with the exact permissions of that user's key.
- **Isolated and ephemeral**: commands run as an unprivileged `capgo` user (no `sudo`, no Docker), and the VM is automatically torn down and wiped after 10 idle minutes or at the plan's session limit.
- **Included in every plan**: 60 terminal minutes in the free trial, 300 on Solo, 1,000 on Maker, 5,000 on Team, and 20,000 on Enterprise — then $0.01/minute from usage credits.

## 3. Connect GitHub directly to Cloud Terminal

Ephemeral workspaces should not mean throwaway code. You can now connect a **GitHub repository per app** right from your phone browser in **Builds > Credentials** (`#code-sync`).

- **Secrets never touch chat**: save your repository and a fine-grained personal access token once in the signed-in Capgo console (MFA supported). Capgo stores it **AES-256-GCM encrypted** and passes it only to root `git` inside the sandbox — never visible to chat, MCP arguments, or unprivileged sandbox commands.
- **Explicit push and pull**: your assistant runs `capgo_terminal_git_push` to commit and push your changes to GitHub before a session ends, and `capgo_terminal_git_pull` in a fresh session to pick up right where you left off.
- **Your repo, your history**: you can switch seamlessly between building from your phone in chat and pulling the exact same repository onto a laptop or CI pipeline later.

## 4. Store signing and build keys by app in Capgo

Managing `.p12` certificates, provisioning profiles, and Android keystores used to be the hardest reason you needed a laptop. Now Capgo stores your **signing and build credentials per app** under **Builds > Credentials**.

- **Manage everything from the console**: view stored credentials per platform, spot provisioning profile expiry warnings, add or update keys, and delete them anytime from the Capgo console.
- **Used automatically by default**: both [Capgo Cloud Build](/native-build/) and the [Capgo CLI](/capgo-cli/) automatically pick up your Capgo-stored credentials whenever no CLI flag or environment variable overrides them (`CLI flags > environment variables > Capgo-stored credentials > local saved file`; pass `--use-stored-credentials` to require the stored set or `--use-local-credentials` to opt out) — no more copying secret files between machines or CI jobs.
- **Server-side iOS & Android signing**: for iOS, save an Admin App Store Connect API key once in **Builds > Credentials** and `capgo_setup_ios_signing` generates the distribution certificate and Ad Hoc or App Store provisioning profiles on the server. For Android, `capgo_setup_android_signing` creates an RSA 2048 PKCS#12 keystore server-side and returns its SHA-256 fingerprint for Firebase, Google Sign-In, or App Links.
- **Encrypted OTA Key Vault (beta)**: store your end-to-end Live Update signing key encrypted per app as well, keeping key custody clean across teams and automation.

## 5. Cloud Simulators for iOS and Android

Before you install a build on your phone — or when you want to test an iOS build without owning a Mac or an iPhone — launch a [Capgo Cloud Simulator](/simulator/).

- **One URL per device**: start iOS or Android simulators straight from **Builds > Simulators** in the Capgo console, from saved build history (including iOS pull request builds), or from the CLI. Each running session gets its own URL you can open or share.
- **Agent-controllable over MCP**: iOS simulator sessions expose a dedicated MCP endpoint so AI agents can open your app, take screenshots, and tap through flows to verify changes visually.
- **Same builder billing**: a running simulator uses one builder slot and standard build minutes, with automatic idle shutdown when you finish testing.

## 6. Direct Phone Install Links — no TestFlight, no Expo Go

Once your native build finishes, [Capgo Phone Install](/phone-install/) puts the **real native app** straight onto your phone from a single link — with your own app name, icon, bundle ID, and native Capacitor plugins.

- **On iPhone**: `capgo_get_ios_device_registration_link` creates a 7-day Safari registration link (supporting up to 100 iPhones per Apple Developer account per year, shared across apps using that account). Tap to enroll your iPhone, let Capgo sign an Ad Hoc build, then open the signed link from `capgo_get_build_install_link` in Safari and tap **Install** (`itms-services` over-the-air install). When you are ready for the public, switch `distribution` to `app_store` for TestFlight and App Store submission.
- **On Android**: build an APK with `outputUploadEnabled: true`, open the link from `capgo_get_build_install_link`, and tap **Download**. No device registration and no device limit.
- **Instant updates after install**: once the native shell is on your phone, ask your assistant for web-code changes (HTML, CSS, JavaScript, and web assets) and ship them in seconds with [Capgo Live Updates](/live-update/) — no rebuild and no reinstall. Adding or removing a native plugin, or changing native project configuration, still requires a new native binary.

## The entire phone-only loop in 60 seconds

Here is what building a mobile app without a computer looks like today:

1. **Connect Capgo MCP** in ChatGPT (OpenAI), Claude, or any remote MCP client on your phone.
2. **One-time setup in your phone browser**: open your app's **Builds > Credentials** tab in the Capgo console to connect your GitHub repo and (for iOS) save your App Store Connect API key.
3. **Prompt your assistant**: *"I only have my iPhone. Build me a habit tracker app with Capacitor, push it to GitHub, and install it on my phone."*
4. **Watch it ship**: your assistant writes the code in Cloud Terminal, pushes to GitHub, sets up server-side signing, runs Capgo Cloud Build, optionally checks it on a Cloud Simulator, and sends you a signed install link.
5. **Tap Install**: your native app lands on your home screen.
6. **Iterate from anywhere**: ask for changes in chat and receive instant Live Updates directly inside the installed app.

## Try it today

Every Capgo plan — including the free trial — includes Cloud Terminal minutes, native build minutes (for both Cloud Builds and Cloud Simulators), per-app stored credentials, and hosted MCP access.

- [Start building from your phone with Phone Install](/phone-install/)
- [Explore Capgo Cloud Terminal](/cloud-terminal/)
- [Launch Cloud iOS & Android Simulators](/simulator/)
- [Connect Capgo MCP](/mcp/)
- [Read the Phone Install step-by-step docs](/docs/ai/phone-install/)
