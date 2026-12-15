---
slug: migrate-off-shutting-down-ai-app-builder
title: "AI App Builder Shutting Down? Move Your App to GitHub, Cloudflare and Capgo"
description: "Anything and Rocket.new are closing. Export your code, keep it on GitHub, host front and back on Cloudflare, and build and update your iOS and Android app with Capgo."
author: Martin Donadieu
author_image_url: https://avatars.githubusercontent.com/u/4084527?v=4
author_url: https://github.com/riderx
created_at: 2026-12-07T09:00:00.000Z
updated_at: 2026-12-07T09:00:00.000Z
head_image: /capacitor-guide.webp
head_image_alt: "Moving an app off a closing AI app builder to GitHub, Cloudflare and Capgo"
keywords: ai app builder shutting down, migrate ai app builder, anything app builder shutdown, rocket.new shutdown, export vibe coded app, vibe coding alternative, host app on cloudflare, capgo cloud terminal, publish app to app store
tag: Migration, Tutorial, Mobile
published: true
locale: en
origin: human
next_blog: ''
takeaways:
  - "Anything turns off its editor on December 11, 2026 and its hosting on January 4, 2027. Rocket.new closes on December 31, 2026."
  - "Export the full project now, including database, assets and secrets, and put the code in a private GitHub repository."
  - "Host the web front end and the API on Cloudflare, connected to the GitHub repository, so every push deploys."
  - "Open the repository in the Capgo cloud terminal from a chat app, then build signed iOS and Android apps with Capgo Build and ship web changes with Capgo live updates."
faq:
  - question: "Which AI app builders are shutting down?"
    answer: "Anything announced on its closure page that its editor turns off on December 11, 2026, hosting ends on January 4, 2027 and unexported projects are deleted on March 4, 2027. Rocket.new told users it closes on December 31, 2026. Earlier in 2026, Mocha closed on August 1 and Orchids and Bud closed on July 18."
  - question: "Do I need to know how to code to move my app?"
    answer: "It helps, but you can do most of it from a chat. Connect the Capgo hosted MCP server to Claude, ChatGPT or Cursor and the assistant can work in the Capgo cloud terminal, a Linux workspace with Node.js and git. You still create the GitHub, Cloudflare, Apple and Google accounts yourself."
  - question: "Can Capgo turn a React Native or Flutter project into an app?"
    answer: "No. Capgo builds Capacitor apps from a web app inside a native shell. If your builder only gave you a React Native or Flutter mobile project, start from an existing web export if you have one, or rebuild the product as a web app outside the builder (any stack Capacitor can wrap), push it to GitHub, then follow this hub guide from Step 2. For non-Next.js web stacks, use the Cloudflare hosting pattern in Step 3 for your framework, set `MOBILE_BUILD` and `webDir` in Steps 4 and 6 to your static build command and output folder, and skip Rocket-only Next.js wording in the Rocket guide. Rocket.new stopped building on December 6, 2026, so you cannot create new apps there. Otherwise use React Native or Flutter store tooling."
  - question: "Can I update the app after it is in the stores?"
    answer: "Yes, for web code. Capgo live updates replace the JavaScript bundle on installed apps through channels. Changes to native code, such as adding a plugin, still need a new store build."
cta:
  title: "Moving off a closing AI builder?"
  text: "Capgo builds your web app into signed iOS and Android apps in the cloud and ships updates to installed apps without a new store review."
  href: "https://capgo.app/register/"
  label: "Start with Capgo"
---

Several AI app builders are closing in late 2026. If your app lives on one of them, you have a few weeks to get your code, your data and your users onto infrastructure you control. This guide shows one path that keeps you independent: your code on GitHub, your web front end and API on Cloudflare, and your iOS and Android apps built and updated with Capgo.

## Which builders are closing

| Builder | What closes | Key dates | Official or press source | Guide |
|---|---|---|---|---|
| Anything | App building and hosting | Editor off December 11, 2026. Hosting off January 4, 2027. Unexported data deleted March 4, 2027. | [Anything closure page](https://www.anything.com/docs/closure), [TechCrunch](https://techcrunch.com/2026/12/06/vibe-coding-startup-anything-shuts-down-its-ai-app-builder-a-year-after-reaching-100m-valuation/) | [Move off Anything](/blog/anything-shutting-down-migrate-to-capgo/) |
| Rocket.new | The whole platform | Building stopped December 6, 2026. Platform closes December 31, 2026. | [YourStory](https://yourstory.com/2026/11/ai-app-builder-rocketnew-to-shut-down-december-31), [Moneycontrol](https://www.moneycontrol.com/news/business/startup/ai-vibe-coding-startup-rocket-new-informs-users-it-is-shutting-down-by-end-of-year-14091142.html) | [Move off Rocket.new](/blog/rocket-new-shutting-down-migrate-to-capgo/) |
| Mocha | The app builder | Closed August 1, 2026 | [Mocha blog](https://getmocha.com/blog/mocha-shutdown/) | Already closed. If you kept an export, the steps below apply. |
| Orchids and Bud | Both products | Closed July 18, 2026 | [Bud blog](https://www.bud.app/blog/bud-is-joining-figma) | Already closed. If you saved to GitHub, the steps below apply. |

Mocha pointed its users to Anything, which is now closing too. That is a good reason to land somewhere you own this time.

## The target setup

- **GitHub** holds your code. It is the source for every deploy and build.
- **Cloudflare** serves the web front end and runs your API as Workers, deployed from GitHub on every push.
- **Capgo** wraps the web app with Capacitor, builds signed iOS and Android apps in the cloud with [Capgo Build](/docs/builder/), and pushes web changes to installed apps with [live updates](/docs/live-updates/).
- **The Capgo cloud terminal** lets an AI assistant do the code work from a chat. No Mac or Xcode is needed, only a one-time credentials setup on your computer.

## Step 1: Export everything before the deadline

Export the full project, not only the code. You need:

- Source code
- Database export
- Uploaded files and assets
- Secrets and environment variables (API keys, OAuth client IDs, payment keys). Rocket.new exports contain placeholder values only, so copy the real keys from each service.
- Your custom domain, if you bought it through the builder

Each builder's guide lists its exact export path. Keep the zip somewhere safe and do not commit secrets to git. On Anything migrate exports, the production database dump is `database/production.sql` inside the zip (test data is `database/development.sql`). Restore only the production file.

## Step 2: Put the code on GitHub

1. Create a new **private** repository on GitHub.
2. Unzip the export locally (not inside the repository).
3. Add a `.gitignore` that excludes `.env` files, `node_modules`, and any secrets file from the export.
4. Remove secret files from the folder you will commit. Keep database dumps and large assets outside git when they do not belong in the repo. For Anything, keep `database/production.sql` and `database/development.sql` outside the repo.
5. Make the first commit and push only the sanitized project files (not the zip). You add secrets to Cloudflare and Capgo later.

## Step 3: Host the front end and the API on Cloudflare

1. In the Cloudflare dashboard, create a Worker and connect it to your GitHub repository with [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/). Every push to the main branch then deploys.
2. Serve the built front end as [static assets](https://developers.cloudflare.com/workers/static-assets/). For Next.js, follow Cloudflare's [Next.js guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/).
3. Move the API routes or backend functions into a Worker. Add secrets in the dashboard or with [Wrangler secrets](https://developers.cloudflare.com/workers/configuration/secrets/). Worker secrets are only available to the running Worker, not during the build. If the build reads public values such as `NEXT_PUBLIC_*`, also add them under **Settings > Build > Build variables and secrets** ([Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)).
4. Upload exported files and assets to storage you control (for example [R2](https://developers.cloudflare.com/r2/)) and update their URLs in the app before the old host closes. When you take the final export, upload and reconcile those assets before you restore the database, so imported rows reference files that already exist. Files uploaded after your first export are only in the final export, so reconcile both copies.
5. Restore production data from the **final** export zip only after step 4 is done for that same export. Use the builder's production dump, not a development or test dump. For Anything migrate exports, load `database/production.sql` from the unzip folder with `psql "$DATABASE_URL" -f database/production.sql` (not `database/development.sql`). If the database lived on the builder's servers, restore to a Postgres host you control first, because the builder's database goes away with the shutdown. Then connect through [Hyperdrive](https://developers.cloudflare.com/hyperdrive/), or import the data into [D1](https://developers.cloudflare.com/d1/) if you want everything on Cloudflare. Right before you point the domain at the new app, stop writes on the old app (or put it in read-only or maintenance mode) and take a final export, so no data written after the first export is lost. If your app is on Anything and has no read-only mode, you cannot add one after the editor turns off on December 11, so take the final export after hosting goes off on January 4 (exports still work then), and keep the new app read-only until assets and `database/production.sql` from that export are restored, since your domain already points at it and a restore would overwrite newer writes. After the restore finishes, allow writes on the new app.
6. Point your domain at Cloudflare and check the site before the old host goes offline.

The mobile app calls this API by its full URL (for example `https://api.yourapp.com`), not a relative path. Browsers and Capacitor send the app's own origin on API requests, not the API hostname. In your API CORS settings, allow your Capacitor WebView origins, such as `capacitor://localhost` on iOS and `https://localhost` on Android, plus your public web origin if you still serve a browser version. Respond to OPTIONS preflight for those origins so the app can read API responses. If your web app signs users in with cookies, calling the API at its full URL makes those requests cross-origin, and `fetch` does not send cookies on cross-origin requests by default. Where cookies still work in the browser, send them with `credentials: 'include'`, set the session cookie to `SameSite=None; Secure`, and return `Access-Control-Allow-Credentials: true` with the exact app origin, since credentialed CORS cannot use `*`. For the Capacitor app, especially on iOS, WKWebView often blocks cross-site session cookies even with those settings; sign in with a token the app stores and sends in the `Authorization` header instead, as in our [Better Auth in Capacitor](/blog/how-to-use-better-auth-in-capacitor-apps/) guide. If you keep cookie auth for the API after moving to `SameSite=None`, add CSRF protection on state-changing routes (including cookie-authenticated form POSTs). CORS origin checks alone do not stop a hostile site from submitting those requests with the user's cookie.

## Step 4: Open the project in the Capgo cloud terminal

The [Capgo cloud terminal](/docs/ai/cloud-terminal/) is a short-lived Linux workspace with Node.js 24, npm and git that an AI assistant drives from a chat.

1. [Create a Capgo account](https://capgo.app/register/). The free trial includes 60 cloud terminal minutes.
2. In the Capgo console, create an app for your bundle ID (for example `com.yourcompany.yourapp`).
3. Under that app's **Builds > Credentials**, save your GitHub repository and a fine-grained personal access token with **Contents: Read and write** on the repository. Never paste the token into the chat.
4. Connect the hosted MCP server `https://api.capgo.app/mcp` in Claude, ChatGPT or Cursor. See [Connect your client](/docs/ai/mcp/#connect-your-client).
5. Ask the assistant, for example: "Start a Capgo cloud terminal for my app, pull my GitHub repository, keep the Cloudflare build as it is, add a separate static build for the Capacitor mobile app only if the app has server routes and point webDir at its output. In the mobile build, call the API at https://api.yourapp.com for every request, including relative paths such as /api/. Add Capacitor and the Capgo updater, call CapacitorUpdater.notifyAppReady() on every successful launch early in app startup, and push the changes back." Replace `https://api.yourapp.com` with your deployed API URL before you send it.

If the assistant adds a separate mobile static build, use it wherever this guide says `npm run build` for the mobile app. The Cloudflare deployment keeps its own build.

The assistant uses `capgo_start_terminal`, `capgo_terminal_git_pull` and `capgo_terminal_git_push`. Files in the terminal are deleted when the session ends, so it pushes to GitHub before stopping. Cloudflare deploys each push from GitHub through Workers Builds (Step 3), so the assistant only needs to push. The [web app to mobile app guide](/docs/ai/webapp-to-mobile/) lists every step the assistant follows.

## Step 5: Build and ship iOS and Android with Capgo Build

[Capgo Build](/docs/builder/) compiles the native app on hosted Mac mini M4 machines, so you do not need a Mac. Signed apps upload to App Store Connect and Google Play.

1. Enroll in the Apple Developer Program and create a Google Play developer account.
2. On your computer, clone the converted repository once with `git clone <your GitHub repository URL>`, `cd` into the project folder and run `npm install`. Inside that project directory, run `npx @capgo/cli@latest login`, then `npx @capgo/cli@latest build init` once per platform. `login` asks for your Capgo API key: create or copy one in the Capgo console under **Settings > Organization > API Keys** ([API keys docs](/docs/webapp/api-keys/)). `build init` creates and saves your signing credentials ([CLI reference](/docs/cli/reference/build/#build-init)). When it offers to start a build at the end, decline, so you build once below with the latest web files. For cloud builds, store the credentials on Capgo with `npx @capgo/cli@latest build credentials push com.yourcompany.yourapp --platform <ios|android> --mode merge` ([web app to mobile guide](/docs/ai/webapp-to-mobile/)). Replace `com.yourcompany.yourapp` with your own app ID in this command and in every build and channel command below. Never put signing secrets in a chat.
3. Ask the assistant to run `npm install`, the mobile build (`npm run build`, or the separate mobile static build if the app has server routes), and `npx cap sync` in a new cloud terminal session after it restores your pushed code with `capgo_terminal_git_pull`, then request iOS and Android builds. If the mobile build needs build-time values, commit only public ones (such as the API URL or a publishable key) in a config file so a fresh session has them. Server secrets stay in Cloudflare and never go into the mobile bundle. The terminal wipes its disk when the session ends, so do not reuse output from Step 4. To build from your computer instead, pull the latest GitHub changes into the converted project directory, run `npm install`, then the mobile build (`npm run build`, or the separate mobile static build if the app has server routes) and `npx cap sync` so the native projects have the latest web files, then request the builds:

```bash
npx @capgo/cli@latest build request com.yourcompany.yourapp --platform ios
npx @capgo/cli@latest build request com.yourcompany.yourapp --platform android
```

Apple rejects apps that are only a website in a frame (guideline 4.2), so add native value such as push notifications, biometrics or offline support. The [App Store guide](/blog/how-to-put-a-web-app-on-the-app-store/) covers the review rules.

## Step 6: Push updates with Capgo live updates

Run these commands from a machine that can reach GitHub and Capgo. Run the snippet blocks in order: production channel setup once, first baseline upload, then later OTA updates only after the baseline block succeeds. On your computer, each upload block is one `sh -c 'set -e; ...'` that clones into `WORKDIR=$(mktemp -d)`, removes only that directory on exit with `trap`, and never builds from your everyday working tree. The baseline block authenticates (run `login` only when `CAPGO_TOKEN` is unset), sets the production channel to the `metadata` strategy, checks out the store binary commit, runs `npm install`, then MOBILE_BUILD with public build-time env matching the store binary (for example `NEXT_PUBLIC_*`), then upload with `--min-update-version`. Each later OTA block authenticates the same way, then uses `channel currentBundle`, a fresh clone of `<deployment-branch>`, production `NEXT_PUBLIC_*` values, `npm install`, build, then upload with `--fail-on-incompatible` and `--auto-min-update-version`. Do not run `channel add` on later updates, because rerunning it can clear the channel bundle if the upload fails. In the [cloud terminal](/docs/ai/cloud-terminal/), ask the assistant to run each numbered step only when the previous step exited 0 (or the MCP pull succeeded) and to stop with the error otherwise. Each `capgo_terminal_run_command` is one `sh -c` (120 second limit) under `/workspace/project` after `capgo_terminal_git_pull` (body `app_id` only; see [git pull endpoint](/docs/ai/cloud-terminal/#public-api)). Step 1 always clears `/tmp/capgo-baseline-step*.ok` or `/tmp/capgo-ota-step*.ok` and touches its marker; run `login` inside step 1 only when `CAPGO_TOKEN` is unset in that shell. Later steps use `[ -f <previous marker> ] || exit 1` and end with `&& touch` their marker. Each cloud command starts a fresh shell, so environment variables do not carry between steps: repeat literals, branch names, commit SHAs, and `NEXT_PUBLIC_*` assignments inside every step that needs them.

After the first store release, web changes do not need a new review. Build the web app and upload the bundle to a channel:

```bash
# Once: production channel
sh -c 'set -e
{ [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } &&
npx @capgo/cli@latest channel add production com.yourcompany.yourapp --default
'

# Once: first bundle after store binaries are live (native baseline; semver users installed, often package.json version)
# Mobile build: keep npm run build in MOBILE_BUILD if the app has no server routes.
# If it has server routes, use the separate mobile static build command that writes webDir.
# Store build commit: the git SHA or release tag you used when you built the iOS/Android binary (CI log, git tag, or local cap sync commit).
# Cloud terminal baseline: one step per capgo_terminal_run_command unless noted. Working tree: /workspace/project (from capgo_terminal_git_pull). In step 6 assign MOBILE_BUILD with semicolons inside the same sh -c; never MOBILE_BUILD="..." sh -c "$MOBILE_BUILD". Replace <webDir> with capacitor.config webDir.
# 1. sh -c 'set -e; rm -f /tmp/capgo-baseline-step*.ok; { [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } && touch /tmp/capgo-baseline-step1.ok'
# 2. sh -c 'set -e; [ -f /tmp/capgo-baseline-step1.ok ] || { echo "baseline cloud step 1 failed"; exit 1; }; { [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } && npx @capgo/cli@latest channel set production com.yourcompany.yourapp --disable-auto-update metadata && touch /tmp/capgo-baseline-step2.ok'
# 3. capgo_terminal_git_pull with app_id only (no branch argument). Stop if it does not succeed.
# 4. sh -c 'set -e; [ -f /tmp/capgo-baseline-step2.ok ] || { echo "baseline cloud step 2 failed"; exit 1; }; cd /workspace/project && git checkout <store-build-commit> && touch /tmp/capgo-baseline-step3.ok'
# 5. sh -c 'set -e; [ -f /tmp/capgo-baseline-step3.ok ] || { echo "baseline cloud step 3 failed"; exit 1; }; cd /workspace/project && npm install && touch /tmp/capgo-baseline-step4.ok'
# 6. sh -c 'set -e; [ -f /tmp/capgo-baseline-step4.ok ] || { echo "baseline cloud step 4 failed"; exit 1; }; cd /workspace/project; MOBILE_BUILD="npm run build"; [ -n "$MOBILE_BUILD" ] || { echo "MOBILE_BUILD not set"; exit 1; }; NEXT_PUBLIC_API_URL=<store-binary-api-url> NEXT_PUBLIC_<name>=<store-binary-value> sh -c "$MOBILE_BUILD"; [ -n "$(ls -A <webDir>)" ] || { echo "build output empty"; exit 1; }; touch /tmp/capgo-baseline-step5.ok'
# 7. sh -c 'set -e; [ -f /tmp/capgo-baseline-step5.ok ] || { echo "baseline cloud step 5 failed"; exit 1; }; cd /workspace/project && { [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } && npx @capgo/cli@latest bundle upload --channel production --auto-bump --min-update-version <native-version> && touch /tmp/capgo-baseline-step6.ok'
sh -c 'set -e
WORKDIR=$(mktemp -d)
trap "rm -rf \"$WORKDIR\"" EXIT
{ [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } &&
npx @capgo/cli@latest channel set production com.yourcompany.yourapp --disable-auto-update metadata
git clone <repo-url> "$WORKDIR"
cd "$WORKDIR"
git checkout <store-build-commit>
MOBILE_BUILD="npm run build"
[ -n "$MOBILE_BUILD" ] || { echo "MOBILE_BUILD not set"; exit 1; }
npm install
NEXT_PUBLIC_API_URL=https://api.yourapp.com NEXT_PUBLIC_<name>=<store-binary-value> sh -c "$MOBILE_BUILD"
[ -n "$(ls -A <webDir>)" ] || { echo "build output empty"; exit 1; }
npx @capgo/cli@latest bundle upload --channel production --auto-bump --min-update-version <native-version>
'

# Each later OTA update. Skip until the baseline block above succeeded.
# Cloud terminal OTA: same gating pattern. Markers: /tmp/capgo-ota-step*.ok. Push <deployment-branch> to GitHub before step 3 so pull has the commit you want. Cloud OTA step 2 runs login (or CAPGO_TOKEN) before channel currentBundle in one sh -c.
# 1. sh -c 'set -e; rm -f /tmp/capgo-ota-step*.ok; { [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } && touch /tmp/capgo-ota-step1.ok'
# 2. sh -c 'set -e; [ -f /tmp/capgo-ota-step1.ok ] || { echo "ota cloud step 1 failed"; exit 1; }; { [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } && npx @capgo/cli@latest channel currentBundle production com.yourcompany.yourapp --quiet && touch /tmp/capgo-ota-step2.ok'
# 3. capgo_terminal_git_pull with app_id only. Stop if it does not succeed.
# 4. sh -c 'set -e; [ -f /tmp/capgo-ota-step2.ok ] || { echo "ota cloud step 2 failed"; exit 1; }; cd /workspace/project && git checkout <deployment-branch> && touch /tmp/capgo-ota-step3.ok'
# 5. sh -c 'set -e; [ -f /tmp/capgo-ota-step3.ok ] || { echo "ota cloud step 3 failed"; exit 1; }; cd /workspace/project && npm install && touch /tmp/capgo-ota-step4.ok'
# 6. sh -c 'set -e; [ -f /tmp/capgo-ota-step4.ok ] || { echo "ota cloud step 4 failed"; exit 1; }; cd /workspace/project; MOBILE_BUILD="npm run build"; [ -n "$MOBILE_BUILD" ] || { echo "MOBILE_BUILD not set"; exit 1; }; NEXT_PUBLIC_API_URL=<production-api-url> NEXT_PUBLIC_<name>=<production-value> sh -c "$MOBILE_BUILD"; [ -n "$(ls -A <webDir>)" ] || { echo "build output empty"; exit 1; }; touch /tmp/capgo-ota-step5.ok'
# 7. sh -c 'set -e; [ -f /tmp/capgo-ota-step5.ok ] || { echo "ota cloud step 5 failed"; exit 1; }; cd /workspace/project && { [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } && npx @capgo/cli@latest bundle upload --channel production --auto-bump --fail-on-incompatible --auto-min-update-version && touch /tmp/capgo-ota-step6.ok'
sh -c 'set -e
WORKDIR=$(mktemp -d)
trap "rm -rf \"$WORKDIR\"" EXIT
# Capgo CLI: login (or CAPGO_TOKEN) must run before channel currentBundle.
{ [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } &&
npx @capgo/cli@latest channel currentBundle production com.yourcompany.yourapp --quiet &&
git clone --branch <deployment-branch> <repo-url> "$WORKDIR"
cd "$WORKDIR"
MOBILE_BUILD="npm run build"
[ -n "$MOBILE_BUILD" ] || { echo "MOBILE_BUILD not set"; exit 1; }
npm install
NEXT_PUBLIC_API_URL=https://api.yourapp.com NEXT_PUBLIC_<name>=<production-value> sh -c "$MOBILE_BUILD"
[ -n "$(ls -A <webDir>)" ] || { echo "build output empty"; exit 1; }
npx @capgo/cli@latest bundle upload --channel production --auto-bump --fail-on-incompatible --auto-min-update-version
'
```

The Capgo SDK in the app downloads the new bundle in the background and, by default, applies it the next time the app moves to the background. Use channels for staging and production. The baseline block sets `metadata` on the production channel before upload, builds from a fresh clone at the store binary commit with matching public build-time env, and sets `--min-update-version` to that binary's semver. Later OTA uploads use the same fresh-clone pattern on `<deployment-branch>` with production `NEXT_PUBLIC_*` values, then `--fail-on-incompatible` and `--auto-min-update-version`. Native changes, such as adding a plugin, still need a new store build and a new baseline upload without `--fail-on-incompatible`. See [live updates](/docs/live-updates/) and the [native + OTA channel workflow](/docs/live-updates/native-ota-channel-workflow/).

## Checklist before your builder goes dark

- [ ] Full export downloaded (code, database, assets, secrets)
- [ ] Code in a private GitHub repository, no secrets committed
- [ ] Front end and API live on Cloudflare
- [ ] Domain pointed at Cloudflare and tested
- [ ] Payments moved to the new app before you release them from the old builder
- [ ] Capacitor app built with Capgo Build and submitted to TestFlight and Google Play testing
- [ ] Live updates connected for future fixes

## Guides per builder

- [Anything is shutting down: move your app to GitHub, Cloudflare and Capgo](/blog/anything-shutting-down-migrate-to-capgo/)
- [Rocket.new is shutting down: move your app to GitHub, Cloudflare and Capgo](/blog/rocket-new-shutting-down-migrate-to-capgo/)

**Capgo builds your web app into iOS and Android apps and updates them live. [Create your account](https://capgo.app/register/).**