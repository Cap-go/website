---
slug: rocket-new-shutting-down-migrate-to-capgo
title: "Rocket.new Is Shutting Down: Move Your App to GitHub, Cloudflare and Capgo"
description: "Rocket.new closes on December 31, 2026. Sync your project to GitHub, host it on Cloudflare, and build and update your iOS and Android app with Capgo."
author: Martin Donadieu
author_image_url: https://avatars.githubusercontent.com/u/4084527?v=4
author_url: https://github.com/riderx
created_at: 2026-12-07T11:00:00.000Z
updated_at: 2026-12-07T11:00:00.000Z
head_image: /capacitor-guide.webp
head_image_alt: "Moving a Rocket.new app to GitHub, Cloudflare and Capgo"
keywords: rocket.new shutting down, rocket new shutdown, rocket.new alternative, export rocket.new project, rocket.new github, rocket.new app to app store, host rocket app on cloudflare
tag: Migration, Tutorial, Mobile
published: true
locale: en
origin: human
next_blog: ''
takeaways:
  - "Rocket.new closes on December 31, 2026. Building with credits stopped on December 6, but project downloads and GitHub sync stay open until the platform closes."
  - "Push your project to GitHub from the Code view, or download the zip on a paid plan."
  - "Host the Next.js web app and its API on Cloudflare, then build iOS and Android apps with Capgo Build and update them with Capgo live updates."
  - "Rocket mobile projects are Flutter. Capgo builds Capacitor apps, so start from your Next.js web app."
faq:
  - question: "When does Rocket.new shut down?"
    answer: "Rocket.new told users in a November 28, 2026 email that the platform closes on December 31, 2026. Building and other credit features stopped on December 6. Project downloads, GitHub sync and APK downloads stay available until the close, as reported by YourStory and Moneycontrol."
  - question: "How do I get my code out of Rocket.new?"
    answer: "Open the project, switch to the Code view and use the GitHub button to push it to a repository, or use the Download button in the web browser to export a zip with source files, configuration and environment variable templates. Both GitHub sync and the download need a Pro plan or above. On the free plan, contact Rocket support at support@rocket.new before December 31."
  - question: "What happens to my Rocket.new website?"
    answer: "Sites hosted on Rocket.new, including those on custom domains, go offline after the shutdown. Move the site to a new host and point your domain at it before December 31."
  - question: "Can Capgo build my Rocket Flutter app?"
    answer: "No. Rocket mobile apps are Flutter, and Capgo builds Capacitor apps from a web app. Use your Rocket Next.js web app as the starting point."
  - question: "My only Rocket project is Flutter. What should I do?"
    answer: "Capgo targets Capacitor apps from a web app, not Flutter. Rocket stopped building on December 6, 2026, so you cannot start a new web project there. If you already exported a Rocket Next.js web app, start this guide at Step 2. If you only have Flutter, rebuild the product as a web app outside Rocket (any stack Capacitor can wrap), push it to GitHub, then follow the hub guide from Step 2. Steps 3 through 6 in this Rocket guide assume Next.js: for other web stacks, use your framework's Cloudflare hosting docs, set `MOBILE_BUILD` and `webDir` to your static build command and output folder in Steps 4 and 6, or ship with Flutter store tooling instead of Capgo."
cta:
  title: "Leaving Rocket.new?"
  text: "Capgo builds your web app into signed iOS and Android apps in the cloud and ships updates to installed apps without a new store review."
  href: "https://capgo.app/register/"
  label: "Start with Capgo"
---

Rocket.new is closing. The company told users in a November 28, 2026 email that the platform closes on **December 31, 2026**, as reported by [YourStory](https://yourstory.com/2026/11/ai-app-builder-rocketnew-to-shut-down-december-31) and [Moneycontrol](https://www.moneycontrol.com/news/business/startup/ai-vibe-coding-startup-rocket-new-informs-users-it-is-shutting-down-by-end-of-year-14091142.html). Building with credits stopped on December 6. Downloads, GitHub sync and APK downloads stay open until the close, and hosted sites go offline after it.

This guide moves your Rocket app to GitHub, Cloudflare and Capgo. For the general version, see the [hub guide for closing AI app builders](/blog/migrate-off-shutting-down-ai-app-builder/).

## Why move now

| Date | What happens on Rocket.new |
|---|---|
| November 28, 2026 | Shutdown email. New sign-ups, subscriptions and renewals stopped. |
| December 5, 2026 | Last day to spend credits. |
| December 6, 2026 | Building and credit features disabled. Downloads, publishing, custom domains, GitHub sync and APK downloads remain. |
| December 31, 2026 | Platform closes. Accounts, projects and data become inaccessible. Hosted sites go offline. |

Sources: [YourStory](https://yourstory.com/2026/11/ai-app-builder-rocketnew-to-shut-down-december-31), [Moneycontrol](https://www.moneycontrol.com/news/business/startup/ai-vibe-coding-startup-rocket-new-informs-users-it-is-shutting-down-by-end-of-year-14091142.html).

You can no longer change the app in Rocket, so every fix from now on happens in your own repository.

## Step 1: Get your code out of Rocket.new

From Rocket's [Code view docs](https://docs.rocket.new/build/editor/code/):

- **GitHub (recommended):** open the project, click **Code**, then the **GitHub** button to push the project to a repository. Like the download, this needs a Pro plan or above. If you are on the free plan, contact Rocket support at support@rocket.new about getting your code out before December 31. For Next.js TypeScript projects, Rocket pushes to a `rocket-update` branch and opens a pull request to `main` ([code sync docs](https://docs.rocket.new/build/connectors/github/code-sync/)). Review and merge that pull request before you connect Cloudflare or clone the repository.
- **Download:** click the **Download** icon in the Code view toolbar. It exports a zip with source files, configuration and environment variable templates. This needs a Pro plan or above and works in the web browser only, not in the mobile app.

Rocket's export includes environment templates with placeholder values (`.env` for web apps, `env.json` for mobile apps). Copy your real keys from the services they belong to and keep them out of git. Also collect non-secret production settings from Rocket and your services: variable names, API base URLs, redirect URLs, bundle IDs, and other IDs you will need on Cloudflare. Rocket also has its own [migration walkthrough](https://docs.rocket.new/help/migrate-to-vercel/code-download/).

## Step 2: Set up the repository on GitHub

1. If you used the zip download, create a new **private** GitHub repository. Extract the zip locally, add `.env` and `env.json` to `.gitignore`, make sure no file holds real keys, then push the extracted files (not the zip).
2. If you used GitHub sync, make the repository **private**.
3. If Rocket already pushed files, clone locally and check the full Git history, not just the latest commit, for `.env`, `env.json` or other files with real values (for example `git log --all --full-history -m -p -- .`, which shows diffs across all paths and merge commits). If any real key was ever committed, rotate it and remove the files from history before you continue.
4. Add `.env` and `env.json` to `.gitignore` before any new commits. If git already tracks them, run `git rm --cached --ignore-unmatch .env env.json` so git stops tracking them while you keep the local copies, then commit.
5. Open `package.json`. Rocket web apps are Next.js, according to its [Code view docs](https://docs.rocket.new/build/editor/code/).

## Step 3: Host the web app and API on Cloudflare

1. Create a Worker connected to the repository with [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/). Set the production branch in **Settings > Builds** (often `main`). Every push to that branch deploys.
2. Deploy the Next.js app with Cloudflare's [Next.js guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/).
3. Add the real keys you collected in Step 1 as [secrets](https://developers.cloudflare.com/workers/configuration/secrets/), using the variable names from your environment template. The template values are placeholders. Worker secrets are only available to the running Worker, not during the build. If the build reads public values such as `NEXT_PUBLIC_*`, also add them under **Settings > Build > Build variables and secrets** ([Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)).
4. If the app uses an external database, it keeps running where it is: point the Worker at it with the same keys. To bring Postgres closer to Cloudflare, use [Hyperdrive](https://developers.cloudflare.com/hyperdrive/).
5. Point your custom domain at Cloudflare and test it before December 31. If the app uses Supabase Auth, change the **Site URL** and the allowed **Redirect URLs** in Supabase to the new hostname ([Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)), then test sign-in and the email confirmation redirect.
6. **Final source export (no database dump).** Rocket exports do not include a production database dump. If the app uses an external database, it stays in place (item 4); there is no database restore or Cloudflare read-only gate for restore like the hub describes for Anything. Before your last GitHub sync or zip download from Rocket.new, stop new end-user writes on the published app still served from Rocket (maintenance or read-only mode) when you can. If you cannot stop writes, finish that final sync or download anyway before Rocket.new closes on **December 31, 2026**. Exports and GitHub sync are not available after the platform shuts down.

The mobile app needs the API at a full URL (for example `https://api.yourapp.com`). Next.js API routes do not run inside a Capacitor app, so keep them in the Cloudflare deployment and call them from the app. Capacitor sends its WebView origin on API requests. Allow `capacitor://localhost` on iOS and `https://localhost` on Android in CORS, plus your public web origin if needed, and handle OPTIONS preflight for those origins. If your web app signs users in with cookies, calling the API at its full URL makes those requests cross-origin, and `fetch` does not send cookies on cross-origin requests by default. Where cookies still work in the browser, send them with `credentials: 'include'`, set the session cookie to `SameSite=None; Secure`, and return `Access-Control-Allow-Credentials: true` with the exact app origin, since credentialed CORS cannot use `*`. For the Capacitor app, especially on iOS, WKWebView often blocks cross-site session cookies even with those settings; sign in with a token the app stores and sends in the `Authorization` header instead, as in our [Better Auth in Capacitor](/blog/how-to-use-better-auth-in-capacitor-apps/) guide. If you keep cookie auth for the API after moving to `SameSite=None`, add CSRF protection on state-changing routes (including cookie-authenticated form POSTs). CORS origin checks alone do not stop a hostile site from submitting those requests with the user's cookie.

## Step 4: Open the project in the Capgo cloud terminal

The [Capgo cloud terminal](/docs/ai/cloud-terminal/) is a Linux workspace with Node.js 24, npm and git that an AI assistant drives from a chat.

1. [Create a Capgo account](https://capgo.app/register/). The free trial includes 60 cloud terminal minutes.
2. In the Capgo console, create an app for your bundle ID (for example `com.yourcompany.yourapp`).
3. Under that app's **Builds > Credentials**, save the GitHub repository and the branch Capgo should sync. Use the same branch as the Workers Builds production branch from Step 3 (this exact name is `<deployment-branch>` everywhere in this guide). If Capgo sync uses a different branch, merge its commits into the production branch so Cloudflare deploys them. Add a fine-grained personal access token with **Contents: Read and write** on the repository. Never paste the token into the chat.
4. Connect the hosted MCP server `https://api.capgo.app/mcp` in Claude, ChatGPT or Cursor ([how to connect](/docs/ai/mcp/#connect-your-client)).
5. Replace `https://api.yourapp.com` in the prompt with your deployed API URL before you send it. Then ask:

```text
Start a Capgo cloud terminal for my app and pull my GitHub repository.
This is a Next.js app exported from Rocket.new. Keep the Cloudflare deployment on
the server build with API routes. For the Capacitor mobile build only, use a
static export path or build step so you do not add output: export to the shared
config, and point webDir in capacitor.config at its output folder. Call the API at https://api.yourapp.com, add Capacitor and the Capgo
updater, call CapacitorUpdater.notifyAppReady() on every successful launch early in app startup,
check mobile readiness. If ios/ or android/ is missing, run npx cap add ios and/or npx cap add android,
commit ios/ and android/ with the other changes. Ensure package-lock.json is committed (run npm install once
and commit the lockfile if missing), then push the changes to GitHub.
```

The terminal deletes its files when the session ends, so the assistant pushes to GitHub on `<deployment-branch>` before stopping. Cloudflare Workers Builds deploys only the production branch from Step 3. Keep Capgo sync on that branch, or merge `<deployment-branch>` into it after each assistant push, so the web app updates. For the Next.js static export details, see [building a native mobile app with Next.js and Capacitor](/blog/building-a-native-mobile-app-with-nextjs-and-capacitor/).

**About Rocket Flutter apps.** Rocket's docs list Flutter for mobile apps. Capgo builds Capacitor apps from a web app, so a Flutter project is not covered here. Start from the Next.js web app.

## Step 5: Build and ship iOS and Android with Capgo Build

[Capgo Build](/docs/builder/) builds on hosted Mac mini M4 machines and uploads signed apps to App Store Connect and Google Play. No Mac is needed.

1. Use your Apple Developer and Google Play developer accounts.
2. On your computer, clone the converted repository once with `git clone <your GitHub repository URL>`, `cd` into the project folder and run `npm install`. Inside that project directory, run `npx @capgo/cli@latest login`, then `npx @capgo/cli@latest build init` once per platform. `login` asks for your Capgo API key: create or copy one in the Capgo console under **Settings > Organization > API Keys** ([API keys docs](/docs/webapp/api-keys/)). `build init` creates and saves your signing credentials ([CLI reference](/docs/cli/reference/build/#build-init)). When it offers to start a build at the end, decline, so you build once below with the latest web files. For cloud builds, store the credentials on Capgo with `npx @capgo/cli@latest build credentials push com.yourcompany.yourapp --platform <ios|android> --mode merge` ([web app to mobile guide](/docs/ai/webapp-to-mobile/)). Replace `com.yourcompany.yourapp` with your own app ID in this command and in every build and channel command below. For Android, if the app is already on Google Play, reuse your existing upload keystore in `build init` and `build credentials push`, or reset the upload key in Play Console before you submit a build signed with a new key.
3. **Cloud terminal store build (web build and cap sync only).** In every numbered cloud step below that sets `API_URL`, replace `https://api.yourapp.com` with your deployed API URL (the same value as in the Step 4 prompt). Push `<deployment-branch>` to GitHub (same branch as **Builds > Credentials**), open a new session, then run each step below. **Remote sync** uses `capgo_terminal_git_pull` (`app_id` only) only: it runs as root git with Capgo's saved token and checks out `<deployment-branch>` into `/workspace/project`. Never run `git fetch`, `git pull`, or `git clone` over the network inside `capgo_terminal_run_command`. After a pull, only local git commands (`git checkout` of a ref already in the workspace, `git status`, `git rev-parse`) may run in the shell. In step 2, `git checkout <deployment-branch>` must use the same branch name Capgo just pulled. If checkout fails, push the branch, run `capgo_terminal_git_pull` again, then retry step 2. The repo must already contain a committed `package-lock.json` (from Step 4). Step 4 prints `STORE_BUILD_COMMIT` and echoes `NEXT_PUBLIC_API_URL`; add `echo` lines for any other `NEXT_PUBLIC_*` keys your mobile build needs, and set those same keys in cloud step 6 and in local item 4 block 2. Copy that output somewhere durable before the session ends. Pass `NEXT_PUBLIC_*` inline on the build command only (not `.env.local` or other gitignored files). `@capgo/cli build request` waits until the remote Mac build finishes; there is no no-wait flag, so it cannot finish inside the 120 second terminal limit. After step 7, commit `ios/`, `android/`, and any lockfile updates, run `capgo_terminal_git_push`, then use item 4 on your computer for both `build request` commands. The terminal wipes its disk when the session ends.

```bash
# Step 5 cloud store build. One capgo_terminal_run_command per numbered sh -c (120s limit). Working tree: /workspace/project.
# 1. capgo_terminal_git_pull with app_id only. Stop if it does not succeed. Repeat whenever you need newer GitHub commits on <deployment-branch>.
# 2. sh -c 'set -e; rm -f /tmp/capgo-store-step*.ok; cd /workspace/project || exit 1; git checkout <deployment-branch> || exit 1; touch /tmp/capgo-store-step1.ok'
# 3. sh -c 'set -e; [ -f /tmp/capgo-store-step1.ok ] || exit 1; cd /workspace/project || exit 1; git status --porcelain | grep -q . && { echo "working tree not clean"; exit 1; }; test -f package-lock.json || { echo "commit package-lock.json before store build"; exit 1; }; touch /tmp/capgo-store-step2.ok'
# 4. sh -c 'set -e; [ -f /tmp/capgo-store-step2.ok ] || exit 1; cd /workspace/project || exit 1; echo "STORE_BUILD_COMMIT=$(git rev-parse HEAD)"; API_URL="https://api.yourapp.com"; echo "NEXT_PUBLIC_API_URL=$API_URL"; touch /tmp/capgo-store-step3.ok'
# 5. sh -c 'set -e; [ -f /tmp/capgo-store-step3.ok ] || exit 1; cd /workspace/project || exit 1; npm ci || exit 1; touch /tmp/capgo-store-step4.ok'
# 6. sh -c 'set -e; [ -f /tmp/capgo-store-step4.ok ] || exit 1; cd /workspace/project || exit 1; MOBILE_BUILD="npm run build:mobile"; API_URL="https://api.yourapp.com"; export NEXT_PUBLIC_API_URL="$API_URL"; [ -n "$MOBILE_BUILD" ] || exit 1; sh -c "$MOBILE_BUILD" || exit 1; touch /tmp/capgo-store-step5.ok'
# 7. sh -c 'set -e; [ -f /tmp/capgo-store-step5.ok ] || exit 1; cd /workspace/project || exit 1; npx cap sync || exit 1; touch /tmp/capgo-store-step6.ok'
# 8. capgo_terminal_git_push with app_id only after committing cap sync outputs. Stop if it does not succeed. Re-run local item 4 block 1 git rev-parse after any new commits on <deployment-branch> (including this push) before build request or Step 6 baseline checkout.
```

Set `MOBILE_BUILD` in cloud step 6 to the mobile static build command from Step 4. Use local item 4 block 1 `git rev-parse HEAD` (after `git pull`) as `<store-build-commit>` for Step 6 baseline checkout and for local block 2; do not use cloud step 4 `STORE_BUILD_COMMIT` for baseline (another commit may land before `build request`).

4. **Local store build (alternative to item 3).** Use a fresh temp clone so gitignored files (such as `.env.local`) are not in the working tree. Block 1 syncs and records the commit. Block 2 clones again at the store-build commit, unsets any `NEXT_PUBLIC_*` the parent shell exported, sets `NEXT_PUBLIC_*` from shell variables you define (same values you recorded in Step 4), runs `cap sync`, then `build request` from that same directory. Edit the quoted strings at the top of each block; omit any `export NEXT_PUBLIC_*` line your app does not use.

```bash
# Local store build block 1: sync branch and record commit
sh -c 'set -e
REPO_URL="https://github.com/you/your-repo.git"
DEPLOYMENT_BRANCH="main"
SYNC_WORKDIR=$(mktemp -d)
trap "rm -rf \"$SYNC_WORKDIR\"" EXIT
git clone "$REPO_URL" "$SYNC_WORKDIR" || exit 1
cd "$SYNC_WORKDIR" || exit 1
git checkout "$DEPLOYMENT_BRANCH" || exit 1
git pull --ff-only origin "$DEPLOYMENT_BRANCH" || exit 1
git status --porcelain | grep -q . && { echo "working tree not clean"; exit 1; }
test -f package-lock.json || { echo "commit package-lock.json before store build"; exit 1; }
git rev-parse HEAD
'

# Local store build block 2: fresh clone at store-build commit, build, sync, request
sh -c 'set -e
REPO_URL="https://github.com/you/your-repo.git"
STORE_BUILD_COMMIT="paste-git-rev-parse-from-block-1"
CAPGO_APP_ID="com.yourcompany.yourapp"
API_URL="https://api.yourapp.com"
MOBILE_BUILD="npm run build:mobile"
WORKDIR=$(mktemp -d)
trap "rm -rf \"$WORKDIR\"" EXIT
git clone "$REPO_URL" "$WORKDIR" || exit 1
cd "$WORKDIR" || exit 1
git checkout "$STORE_BUILD_COMMIT" || exit 1
git status --porcelain | grep -q . && { echo "working tree not clean"; exit 1; }
test -f package-lock.json || { echo "package-lock.json missing at store-build commit"; exit 1; }
npm ci || exit 1
for _k in $(set | sed -n "s/^\(NEXT_PUBLIC_[A-Za-z0-9_]*\)=.*/\1/p"); do unset "$_k" 2>/dev/null || true; done
export NEXT_PUBLIC_API_URL="$API_URL"
sh -c "$MOBILE_BUILD" || exit 1
npx cap sync || exit 1
{ [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1
npx @capgo/cli@latest build request "$CAPGO_APP_ID" --platform ios || exit 1
npx @capgo/cli@latest build request "$CAPGO_APP_ID" --platform android || exit 1
'
```

Save block 1 `git rev-parse HEAD` as `<store-build-commit>` for Step 6. Use the same `NEXT_PUBLIC_*` names and values in block 2 and in the Step 6 baseline upload.

Apple rejects apps that are only a website in a frame (guideline 4.2). See [how to put a web app on the App Store](/blog/how-to-put-a-web-app-on-the-app-store/).

## Step 6: Push fixes with Capgo live updates

Run these commands from a machine that can reach GitHub and Capgo. Run the snippet blocks in order: production channel setup once, first baseline upload, then later OTA updates only after the baseline block succeeds. On your computer, run **each** `sh -c` block below in order (do not merge baseline or OTA into one script). Edit the shell variables at the top of each block (`REPO_URL`, `API_URL`, `NEXT_PUBLIC_*`, and so on); omit any `export NEXT_PUBLIC_*` line your app does not define. Baseline and OTA each use separate blocks matching the numbered cloud steps and the 120 second limit per `capgo_terminal_run_command`. Each clone uses `WORKDIR=$(mktemp -d)` with `trap` cleanup and never builds from your everyday working tree. The baseline block authenticates (run `login` only when `CAPGO_TOKEN` is unset), sets the production channel to the `metadata` strategy before cloning, checks out the Step 5 store-build commit, runs `npm ci`, builds with the same `NEXT_PUBLIC_*` values you used for store binaries, then uploads with `--min-update-version`. Each later OTA block authenticates, runs `channel currentBundle`, clones `<deployment-branch>`, builds with production `NEXT_PUBLIC_*` values, then uploads with `--fail-on-incompatible` and `--auto-min-update-version`. Do not run `channel add` on later updates, because rerunning it can clear the channel bundle if the upload fails. In the [cloud terminal](/docs/ai/cloud-terminal/), ask the assistant to run each numbered step only when the previous step exited 0 (or the MCP pull succeeded) and to stop with the error otherwise. Each `capgo_terminal_run_command` is one `sh -c` (120 second limit) under `/workspace/project` after `capgo_terminal_git_pull` (body `app_id` only; see [git pull endpoint](/docs/ai/cloud-terminal/#public-api)). Step 1 always clears `/tmp/capgo-baseline-step*.ok` or `/tmp/capgo-ota-step*.ok` and touches its marker; run `login` inside step 1 only when `CAPGO_TOKEN` is unset in that shell. Later steps use `[ -f <previous marker> ] || exit 1`, use `{ [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1` before Capgo CLI calls when needed, append `|| exit 1` to each command in the step, then `touch` the marker only when that step body succeeded. Each cloud command starts a fresh shell, so environment variables do not carry between steps: repeat literals, branch names, commit SHAs, and `NEXT_PUBLIC_*` assignments inside every step that needs them. In cloud baseline step 6 and cloud OTA step 6, set `API_URL` to your deployed API URL (the same value as in the Step 4 prompt) before the mobile build.

Your Cloudflare deployment keeps the server build, so a plain `npm run build` does not produce the files the mobile app needs. First run the mobile static build you set up in Step 4. It must write the folder that `webDir` points to in `capacitor.config`, because `bundle upload` uploads that folder when you do not pass a path. Then upload it:

```bash
# Once: production channel
sh -c 'set -e
{ [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1
npx @capgo/cli@latest channel add production com.yourcompany.yourapp --default || exit 1
'

# Once: first bundle after store binaries are live (native baseline; semver users installed, often package.json version)
# Set MOBILE_BUILD to the mobile static build command from Step 4 (it writes the webDir folder).
# Store build commit: <store-build-commit> from Step 5 local item 4 block 1 git rev-parse HEAD after git pull (same commit block 2 builds for build request). Do not use cloud step 4 STORE_BUILD_COMMIT for baseline checkout.
# Cloud terminal baseline: one capgo_terminal_run_command per numbered step (120s limit). Working tree: /workspace/project (from capgo_terminal_git_pull). In steps 6 and 7 set WEB_DIR to the mobile build output (capacitor.config webDir). Use WEB_DIR in the ls check and on bundle upload with --path "$WEB_DIR". In step 7 set BASELINE_BUNDLE_VERSION="$NATIVE_VERSION" on the first try; on retry bump only BASELINE_BUNDLE_VERSION (for example 1.0.1), keep NATIVE_VERSION and --min-update-version.
# 1. sh -c 'set -e; rm -f /tmp/capgo-baseline-step*.ok; { [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1; touch /tmp/capgo-baseline-step1.ok'
# 2. sh -c 'set -e; [ -f /tmp/capgo-baseline-step1.ok ] || exit 1; { [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1; npx @capgo/cli@latest channel set production com.yourcompany.yourapp --disable-auto-update metadata || exit 1; touch /tmp/capgo-baseline-step2.ok'
# 3. capgo_terminal_git_pull with app_id only. Syncs <deployment-branch>. Stop if it does not succeed.
# 4. sh -c 'set -e; [ -f /tmp/capgo-baseline-step2.ok ] || exit 1; cd /workspace/project || exit 1; git checkout <store-build-commit> || exit 1; touch /tmp/capgo-baseline-step3.ok'
# 5. sh -c 'set -e; [ -f /tmp/capgo-baseline-step3.ok ] || exit 1; cd /workspace/project || exit 1; test -f package-lock.json || exit 1; npm ci || exit 1; touch /tmp/capgo-baseline-step4.ok'
# 6. sh -c 'set -e; [ -f /tmp/capgo-baseline-step4.ok ] || exit 1; cd /workspace/project || exit 1; MOBILE_BUILD="npm run build:mobile"; API_URL="https://api.yourapp.com"; WEB_DIR="out"; export NEXT_PUBLIC_API_URL="$API_URL"; sh -c "$MOBILE_BUILD" || exit 1; [ -n "$(ls -A "$WEB_DIR")" ] || exit 1; touch /tmp/capgo-baseline-step5.ok'
# 7. sh -c 'set -e; [ -f /tmp/capgo-baseline-step5.ok ] || exit 1; cd /workspace/project || exit 1; CAPGO_APP_ID="com.yourcompany.yourapp"; NATIVE_VERSION="1.0.0"; BASELINE_BUNDLE_VERSION="$NATIVE_VERSION"; WEB_DIR="out"; { [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1; npx @capgo/cli@latest bundle upload "$CAPGO_APP_ID" --path "$WEB_DIR" --channel production --bundle "$BASELINE_BUNDLE_VERSION" --min-update-version "$NATIVE_VERSION" || exit 1; touch /tmp/capgo-baseline-step6.ok'

# Local baseline: channel metadata, clone, install, build, upload (one block)
sh -c 'set -e
CAPGO_APP_ID="com.yourcompany.yourapp"
REPO_URL="https://github.com/you/your-repo.git"
STORE_BUILD_COMMIT="paste-store-build-commit-from-step-5"
API_URL="https://api.yourapp.com"
NATIVE_VERSION="1.0.0"
BASELINE_BUNDLE_VERSION="$NATIVE_VERSION"
WEB_DIR="out"
MOBILE_BUILD="npm run build:mobile"
{ [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1
npx @capgo/cli@latest channel set production "$CAPGO_APP_ID" --disable-auto-update metadata || exit 1
WORKDIR=$(mktemp -d)
trap "rm -rf \"$WORKDIR\"" EXIT
git clone "$REPO_URL" "$WORKDIR" || exit 1
cd "$WORKDIR" || exit 1
git checkout "$STORE_BUILD_COMMIT" || exit 1
[ -n "$MOBILE_BUILD" ] || { echo "MOBILE_BUILD not set"; exit 1; }
npm ci || exit 1
for _k in $(set | sed -n "s/^\(NEXT_PUBLIC_[A-Za-z0-9_]*\)=.*/\1/p"); do unset "$_k" 2>/dev/null || true; done
export NEXT_PUBLIC_API_URL="$API_URL"
sh -c "$MOBILE_BUILD" || exit 1
[ -n "$(ls -A "$WEB_DIR")" ] || { echo "build output empty"; exit 1; }
npx @capgo/cli@latest bundle upload "$CAPGO_APP_ID" --path "$WEB_DIR" --channel production --bundle "$BASELINE_BUNDLE_VERSION" --min-update-version "$NATIVE_VERSION" || exit 1
'

# Baseline: NATIVE_VERSION is the installed native semver on the platform you target (do not change on retry). If iOS and Android store versions differ, default to per-platform channels: channel add production-ios and production-android, then channel set production-ios $CAPGO_APP_ID --ios --no-android --disable-auto-update metadata and channel set production-android $CAPGO_APP_ID --android --no-ios --disable-auto-update metadata; set each as Default Download Channel for its platform on App Information ([default channel configuration](/docs/webapp/main-app-page/#default-channel-configuration)). Use --channel production-ios or --channel production-android (and the same name in channel currentBundle) for that platform's baseline and OTA uploads instead of production. Use one shared baseline on production only when every installed binary at or above the lower native version (the --min-update-version floor) already includes every native plugin the baseline bundle calls; otherwise use production-ios and production-android above with a separate floor per platform. When a shared baseline is safe, set --bundle at least as high as both current store native versions and set --min-update-version to the lower native version so both can receive it. Set BASELINE_BUNDLE_VERSION="$NATIVE_VERSION" for the first attempt when both platforms share the same version. --min-update-version must stay at the value you chose for targeting ([version targeting](/docs/live-updates/version-targeting/)). --bundle must be semver >= the native version of each platform that should receive the bundle. Capgo cannot reuse a bundle name: if the version exists, bump BASELINE_BUNDLE_VERSION only (for example 1.0.1) in cloud baseline step 7 or the local block and keep --min-update-version unchanged. Do not use --auto-bump on baseline. Later OTA blocks use --auto-bump above this baseline.

# Each later OTA update. Skip until the baseline blocks above succeeded.
# Cloud terminal OTA: one capgo_terminal_run_command per numbered step. Push <deployment-branch> to GitHub before step 3. Step 3 pull and step 4 checkout use the same <deployment-branch>.
# 1. sh -c 'set -e; rm -f /tmp/capgo-ota-step*.ok; { [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1; touch /tmp/capgo-ota-step1.ok'
# 2. sh -c 'set -e; [ -f /tmp/capgo-ota-step1.ok ] || exit 1; { [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1; npx @capgo/cli@latest channel currentBundle production com.yourcompany.yourapp --quiet || exit 1; touch /tmp/capgo-ota-step2.ok'
# 3. capgo_terminal_git_pull with app_id only. Syncs <deployment-branch>. Stop if it does not succeed.
# 4. sh -c 'set -e; [ -f /tmp/capgo-ota-step2.ok ] || exit 1; cd /workspace/project || exit 1; git checkout <deployment-branch> || exit 1; touch /tmp/capgo-ota-step3.ok'
# 5. sh -c 'set -e; [ -f /tmp/capgo-ota-step3.ok ] || exit 1; cd /workspace/project || exit 1; test -f package-lock.json || exit 1; npm ci || exit 1; touch /tmp/capgo-ota-step4.ok'
# 6. sh -c 'set -e; [ -f /tmp/capgo-ota-step4.ok ] || exit 1; cd /workspace/project || exit 1; MOBILE_BUILD="npm run build:mobile"; API_URL="https://api.yourapp.com"; WEB_DIR="out"; export NEXT_PUBLIC_API_URL="$API_URL"; sh -c "$MOBILE_BUILD" || exit 1; [ -n "$(ls -A "$WEB_DIR")" ] || exit 1; touch /tmp/capgo-ota-step5.ok'
# 7. sh -c 'set -e; [ -f /tmp/capgo-ota-step5.ok ] || exit 1; cd /workspace/project || exit 1; CAPGO_APP_ID="com.yourcompany.yourapp"; WEB_DIR="out"; { [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1; npx @capgo/cli@latest bundle upload "$CAPGO_APP_ID" --path "$WEB_DIR" --channel production --auto-bump --fail-on-incompatible --auto-min-update-version || exit 1; touch /tmp/capgo-ota-step6.ok'

# Local OTA block 1: Capgo CLI auth, then currentBundle (login must succeed first)
sh -c 'set -e
{ [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1
npx @capgo/cli@latest channel currentBundle production com.yourcompany.yourapp --quiet || exit 1
'

# Local OTA block 2: clone, install, build, upload
sh -c 'set -e
CAPGO_APP_ID="com.yourcompany.yourapp"
REPO_URL="https://github.com/you/your-repo.git"
DEPLOYMENT_BRANCH="main"
API_URL="https://api.yourapp.com"
WEB_DIR="out"
MOBILE_BUILD="npm run build:mobile"
WORKDIR=$(mktemp -d)
trap "rm -rf \"$WORKDIR\"" EXIT
git clone --branch "$DEPLOYMENT_BRANCH" "$REPO_URL" "$WORKDIR" || exit 1
cd "$WORKDIR" || exit 1
[ -n "$MOBILE_BUILD" ] || { echo "MOBILE_BUILD not set"; exit 1; }
npm ci || exit 1
for _k in $(set | sed -n "s/^\(NEXT_PUBLIC_[A-Za-z0-9_]*\)=.*/\1/p"); do unset "$_k" 2>/dev/null || true; done
export NEXT_PUBLIC_API_URL="$API_URL"
sh -c "$MOBILE_BUILD" || exit 1
[ -n "$(ls -A "$WEB_DIR")" ] || { echo "build output empty"; exit 1; }
{ [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1
npx @capgo/cli@latest bundle upload "$CAPGO_APP_ID" --path "$WEB_DIR" --channel production --auto-bump --fail-on-incompatible --auto-min-update-version || exit 1
'
```

If your mobile static build writes somewhere other than `out`, set `WEB_DIR` to that folder (match `capacitor.config` `webDir`) in every baseline and OTA block and in cloud steps 6 and 7. Use the same `WEB_DIR` in the `ls` check and on `bundle upload` with `--path "$WEB_DIR"`.

The Capgo SDK downloads the new bundle in the background and, by default, applies it the next time the app moves to the background. Use channels to test before production. The baseline block sets `metadata` on the production channel before upload, builds from a fresh clone at the store binary commit with matching public build-time env, uploads with `--bundle` set to that binary's semver plus `--min-update-version` ([CLI `bundle upload`](/docs/cli/reference/bundle/)). Later OTA uploads use the same fresh-clone pattern on `<deployment-branch>` with production `NEXT_PUBLIC_*` values, then `--auto-bump`, `--fail-on-incompatible`, and `--auto-min-update-version`. Native changes still need a new store build and a new baseline upload without `--fail-on-incompatible`. See [live updates](/docs/live-updates/) and the [native + OTA channel workflow](/docs/live-updates/native-ota-channel-workflow/).

## Rocket.new migration checklist

- [ ] Project pushed to GitHub or downloaded before December 31
- [ ] Real keys collected and kept out of git
- [ ] Next.js app and API live on Cloudflare
- [ ] Custom domain moved and tested
- [ ] iOS and Android built with Capgo Build
- [ ] Live updates connected

Moving from another builder? See the [hub guide](/blog/migrate-off-shutting-down-ai-app-builder/) and the [Anything guide](/blog/anything-shutting-down-migrate-to-capgo/).

**Capgo builds your web app into iOS and Android apps and updates them live. [Create your account](https://capgo.app/register/).**