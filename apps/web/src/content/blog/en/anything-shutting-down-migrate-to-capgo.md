---
slug: anything-shutting-down-migrate-to-capgo
title: "Anything Is Shutting Down: Move Your App to GitHub, Cloudflare and Capgo"
description: "Anything turns off its editor on December 11, 2026 and hosting on January 4, 2027. Export your project, host it on Cloudflare and ship iOS and Android with Capgo."
author: Martin Donadieu
author_image_url: https://avatars.githubusercontent.com/u/4084527?v=4
author_url: https://github.com/riderx
created_at: 2026-12-07T10:00:00.000Z
updated_at: 2026-12-07T10:00:00.000Z
head_image: /capacitor-guide.webp
head_image_alt: "Moving an Anything app to GitHub, Cloudflare and Capgo"
keywords: anything shutting down, anything app builder shutdown, anything.com migrate, anything alternative, export anything app, create.xyz alternative, anything app to app store, host anything app on cloudflare
tag: Migration, Tutorial, Mobile
published: true
locale: en
origin: human
next_blog: ''
takeaways:
  - "Anything's editor turns off on December 11, 2026, hosting ends on January 4, 2027, and unexported projects are deleted on March 4, 2027."
  - "Use anything.com/migrate and choose Export to get one zip with your code, database, assets and secrets."
  - "Push the code to GitHub, host the web app and API on Cloudflare, then build iOS and Android apps with Capgo Build and update them with Capgo live updates."
  - "Anything mobile apps are Expo (React Native). Capgo builds Capacitor apps, so start from your web app."
faq:
  - question: "When does Anything shut down?"
    answer: "According to Anything's closure page, new signups are closed, the editor turns off on December 11, 2026, hosting turns off on January 4, 2027 and apps go offline, and projects, databases, assets and secrets that were not exported are deleted on March 4, 2027."
  - question: "How do I export my Anything project?"
    answer: "Log in, go to anything.com/migrate, choose Export, select your projects and click Export selected. Anything emails a link to one zip with your code, database, assets and secrets. For one project's code only, open its Code tab and click Download Project."
  - question: "Can I keep my Anything mobile app?"
    answer: "Anything generates Expo (React Native) code for mobile apps. Capgo builds Capacitor apps from a web app, so the Capgo path starts from your Anything web app. Your mobile and web apps already share the same database in Anything."
  - question: "Do I have to move to Replit?"
    answer: "No. Replit is the option Anything recommends, but you can export your files and host them anywhere. This guide uses GitHub, Cloudflare and Capgo so you own every piece."
cta:
  title: "Leaving Anything?"
  text: "Capgo builds your web app into signed iOS and Android apps in the cloud and ships updates to installed apps without a new store review."
  href: "https://capgo.app/register/"
  label: "Start with Capgo"
---

Anything is closing its AI app builder. Its [closure page](https://www.anything.com/docs/closure) says new signups are closed, the editor turns off on **December 11, 2026**, hosting turns off on **January 4, 2027**, and anything not exported is deleted on **March 4, 2027**. [TechCrunch reported](https://techcrunch.com/2026/12/06/vibe-coding-startup-anything-shuts-down-its-ai-app-builder-a-year-after-reaching-100m-valuation/) that users got the news by email on the weekend of December 6.

Anything recommends moving to Replit. If you would rather own the whole stack, this guide moves your app to GitHub, Cloudflare and Capgo. For the general version, see the [hub guide for closing AI app builders](/blog/migrate-off-shutting-down-ai-app-builder/).

## Why move now

| Date | What happens on Anything |
|---|---|
| Now (editor closed since December 11, 2026) | No app changes on Anything. Published apps stay live until January 4, 2027. Export from anything.com/migrate while hosting is still up. |
| December 11, 2026 | Editor off. No changes to existing apps, no new projects. Published apps stay live. |
| January 4, 2027 | Hosting off. Apps go offline. Your `.created.app` address can stop working. |
| March 4, 2027 | Projects, databases, assets and secrets not exported are deleted. |

Source: [Anything closure page](https://www.anything.com/docs/closure).

After December 11 you cannot fix bugs in Anything, so plan to have the new version live before January 4.

## Step 1: Export your Anything project

From the [closure page](https://www.anything.com/docs/closure):

1. Log in and go to **anything.com/migrate**.
2. Select **Export** and click **Continue to export**.
3. Pick your projects, or click **Select all**. If you have more than one organization, choose it from the dropdown.
4. Click **Export selected**. Anything emails you a link to one zip file with your **code, database, assets and secrets**. Inside that zip, Anything adds PostgreSQL dumps at `database/production.sql` (live user data) and `database/development.sql` (test data from the editor). You restore only `database/production.sql` in Step 3.

To grab a single project's code only, open its **Code** tab and click **Download Project** ([export docs](https://www.anything.com/docs/share/export)). That download has code only, not `database/production.sql`. For the database alone, open the database viewer in Anything and click **Export database**; the email zip contains `development.sql` and `production.sql` at the zip root ([database export docs](https://www.anything.com/docs/apps/databases)).

Also on the closure page:

- **Domain bought through Anything:** transfer it out (start by December 28) or ask for a free move to your own name.com account (request it by December 21).
- **Payments:** if your app takes payments, move users and payment traffic to the new app before you release or disconnect Stripe on Anything. On the migrate page, use **Release Stripe account** under Payments only after the new app is live and taking payments.

## Step 2: Put the code on GitHub

Anything's GitHub sync is listed as coming soon in its [export docs](https://www.anything.com/docs/share/export), so push the export yourself:

1. Create a **private** GitHub repository.
2. Unzip the export locally.
3. Add a `.gitignore` for `.env` files, `node_modules`, and secret files from the export before the first commit.
4. Remove secret files from the folder you will commit. Keep `database/production.sql`, `database/development.sql`, and assets outside the repository (do not commit production data).
5. Push the sanitized project files only.

Open `package.json` to see which framework your web app uses. You need it for the next steps.

## Step 3: Host the web app and the backend on Cloudflare

1. Create a Worker connected to your repository with [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/). Set the production branch in **Settings > Builds** (often `main`). Every push to that branch deploys.
2. Serve the front end as [static assets](https://developers.cloudflare.com/workers/static-assets/). If the web app is Next.js, follow Cloudflare's [Next.js guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/).
3. Move backend functions (sign-up emails, integrations, AI calls) into Worker routes. Add the secrets from your export in the dashboard or with [Wrangler secrets](https://developers.cloudflare.com/workers/configuration/secrets/). Worker secrets are only available to the running Worker, not during the build. If the build reads public values such as `NEXT_PUBLIC_*`, also add them under **Settings > Build > Build variables and secrets** ([Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)).
4. Use your first export to upload assets to storage you control and update URLs in the app while you stand up the Worker (an empty or schema-only database is fine for smoke tests). Files users add on Anything after that export appear only in a later export.
5. Put the Cloudflare deployment in **maintenance mode** **before** you change DNS so it does not serve app data, including reads and sign-in (disabling writes alone is not enough). **Point your domain at Cloudflare before January 4, 2027** while maintenance mode stays on, and share the new address with users who need it. Keep maintenance mode until step 6 finishes successfully. Do not go live on production data by restoring only your first export after the domain switch.
6. **Final export and production restore.** Data written on Anything after your first export is not in that zip. Either stop writes on Anything before **December 11, 2026** (when app updates end) and take a final migrate export then, or take the **final** migrate export after hosting ends on **January 4, 2027** (exports still work). Unzip that export, upload and reconcile assets from it (same idea as step 4) **before** you import `database/production.sql`, so imported rows reference files that already exist. Create a new **empty** Postgres database (or drop and recreate the target schema). With the deployment still in maintenance mode from step 5, run `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/production.sql` (not `database/development.sql`). `ON_ERROR_STOP=1` stops on the first SQL error instead of continuing with a half-loaded database. Only after `psql` exits 0, point the Worker database connection (Hyperdrive binding or D1 import) at the database you restored, verify a known production record through the API or Worker, then leave maintenance mode and serve the app with production data. Anything documents these paths in its [database export](https://www.anything.com/docs/apps/databases) and [project export API](https://www.anything.com/docs/api-reference/projects/start-a-project-export) (`includeDatabase` writes dumps under `database/`). Connect the Worker through [Hyperdrive](https://developers.cloudflare.com/hyperdrive/), or import into [D1](https://developers.cloudflare.com/d1/) if you want everything on Cloudflare (schema changes required).

The mobile app calls the API by its full URL, not a relative path. Capacitor sends its WebView origin on requests, not the API hostname. In your API CORS settings, allow `capacitor://localhost` on iOS and `https://localhost` on Android, plus your public web origin if needed, and handle OPTIONS preflight for those origins. If your web app signs users in with cookies, calling the API at its full URL makes those requests cross-origin, and `fetch` does not send cookies on cross-origin requests by default. Where cookies still work in the browser, send them with `credentials: 'include'`, set the session cookie to `SameSite=None; Secure`, and return `Access-Control-Allow-Credentials: true` with the exact app origin, since credentialed CORS cannot use `*`. For the Capacitor app, especially on iOS, WKWebView often blocks cross-site session cookies even with those settings; sign in with a token the app stores and sends in the `Authorization` header instead, as in our [Better Auth in Capacitor](/blog/how-to-use-better-auth-in-capacitor-apps/) guide. If you keep cookie auth for the API after moving to `SameSite=None`, add CSRF protection on state-changing routes (including cookie-authenticated form POSTs). CORS origin checks alone do not stop a hostile site from submitting those requests with the user's cookie.

## Step 4: Open the project in the Capgo cloud terminal

The [Capgo cloud terminal](/docs/ai/cloud-terminal/) is a Linux workspace with Node.js 24, npm and git that an AI assistant drives from a chat. You do not need a Mac or Xcode. The only setup on your computer is a one-time credentials step in Step 5.

1. [Create a Capgo account](https://capgo.app/register/). The free trial includes 60 cloud terminal minutes.
2. In the Capgo console, create an app for your bundle ID (for example `com.yourcompany.yourapp`).
3. Under that app's **Builds > Credentials**, save the GitHub repository and the branch Capgo should sync. Use the same branch as the Workers Builds production branch from Step 3 (this exact name is `<deployment-branch>` everywhere in this guide). If Capgo sync uses a different branch, merge its commits into the production branch so Cloudflare deploys them. Add a fine-grained personal access token with **Contents: Read and write** on the repository. Never paste the token into the chat.
4. Connect the hosted MCP server `https://api.capgo.app/mcp` in Claude, ChatGPT or Cursor ([how to connect](/docs/ai/mcp/#connect-your-client)).
5. Replace `https://api.yourapp.com` in the prompt with your deployed API URL before you send it. Then ask:

```text
Start a Capgo cloud terminal for my app and pull my GitHub repository.
This is a web app exported from Anything. Keep the Cloudflare build as it is.
If the app has server routes, add a separate static build for the Capacitor
mobile app only and point webDir at its output. Call the API at
https://api.yourapp.com, add Capacitor and the Capgo updater,
call CapacitorUpdater.notifyAppReady() on every successful launch early in app startup,
check mobile readiness. If ios/ or android/ is missing, run npx cap add ios and/or npx cap add android,
commit ios/ and android/ with the other changes. Ensure package-lock.json is committed (run npm install once
and commit the lockfile if the export did not include one), then push the changes to GitHub.
```

The terminal deletes its files when the session ends, so the assistant pushes to GitHub on `<deployment-branch>` before it stops. Cloudflare Workers Builds deploys only the production branch from Step 3. Keep Capgo sync on that branch, or merge `<deployment-branch>` into it after each assistant push, so the web app updates. Long installs can pass the 120 second limit for one command, so it splits `npm install` and `npm run build`.

Keep the Cloudflare deployment on its current build. If the app has server routes, the separate static build is for the Capacitor app only: use it wherever this guide says `npm run build` for the mobile app.

**About the Anything mobile app.** Anything's [mobile docs](https://www.anything.com/docs/apps/mobile) say it generates Expo (React Native) code. Capgo builds Capacitor apps, which run your web app in a native shell, so the Expo project in the export is not used here. Start from the web app, and ask the assistant to apply the mobile checklist (safe areas, back button, offline states) so it feels native.

## Step 5: Build and ship iOS and Android with Capgo Build

[Capgo Build](/docs/builder/) builds on hosted Mac mini M4 machines, so no Mac is needed, and uploads signed apps to App Store Connect and Google Play.

1. Keep your Apple Developer account. Create a Google Play developer account if you do not have one.
2. On your computer, clone the converted repository once with `git clone <your GitHub repository URL>`, `cd` into the project folder and run `npm install`. Inside that project directory, run `npx @capgo/cli@latest login`, then `npx @capgo/cli@latest build init` once per platform. `login` asks for your Capgo API key: create or copy one in the Capgo console under **Settings > Organization > API Keys** ([API keys docs](/docs/webapp/api-keys/)). `build init` creates and saves your signing credentials ([CLI reference](/docs/cli/reference/build/#build-init)). When it offers to start a build at the end, decline, so you build once below with the latest web files. For cloud builds, store the credentials on Capgo with `npx @capgo/cli@latest build credentials push com.yourcompany.yourapp --platform <ios|android> --mode merge` ([web app to mobile guide](/docs/ai/webapp-to-mobile/)). Replace `com.yourcompany.yourapp` with your own app ID in this command and in every build and channel command below. For Android, if the app is already on Google Play, reuse your existing upload keystore in `build init` and `build credentials push`, or reset the upload key in Play Console before you submit a build signed with a new key.
3. **Cloud terminal store build (web build and cap sync only).** In every numbered cloud step below that sets `API_URL`, replace `https://api.yourapp.com` with your deployed API URL (the same value as in the Step 4 prompt). Push `<deployment-branch>` to GitHub (same branch as **Builds > Credentials**), open a new session, then run each step below. **Remote sync** uses `capgo_terminal_git_pull` (`app_id` only) only: it runs as root git with Capgo's saved token and checks out `<deployment-branch>` into `/workspace/project`. Never run `git fetch`, `git pull`, or `git clone` over the network inside `capgo_terminal_run_command`. After a pull, only local git commands (`git checkout` of a ref already in the workspace, `git status`, `git rev-parse`) may run in the shell. In step 2, `git checkout <deployment-branch>` must use the same branch name Capgo just pulled. If checkout fails, push the branch, run `capgo_terminal_git_pull` again, then retry step 2. The repo must already contain a committed `package-lock.json` (from Step 4). Step 4 prints `STORE_BUILD_COMMIT` and echoes `NEXT_PUBLIC_API_URL`; add `echo` lines for any other `NEXT_PUBLIC_*` keys your mobile build needs, and set those same keys in cloud step 6 and in local item 4 block 2. Copy that output somewhere durable before the session ends. Pass `NEXT_PUBLIC_*` inline on the build command only (not `.env.local` or other gitignored files). `@capgo/cli build request` waits until the remote Mac build finishes ([CLI source](https://github.com/Cap-go/CLI/blob/main/src/build/request.ts)); there is no no-wait flag, so it cannot finish inside the 120 second terminal limit. After step 7, commit `ios/`, `android/`, and any lockfile updates, run `capgo_terminal_git_push`, then use item 4 on your computer for both `build request` commands. The terminal wipes its disk when the session ends.

```bash
# Step 5 cloud store build. One capgo_terminal_run_command per numbered sh -c (120s limit). Working tree: /workspace/project.
# 1. capgo_terminal_git_pull with app_id only. Stop if it does not succeed. Repeat whenever you need newer GitHub commits on <deployment-branch>.
# 2. sh -c 'set -e; rm -f /tmp/capgo-store-step*.ok; cd /workspace/project || exit 1; git checkout <deployment-branch> || exit 1; touch /tmp/capgo-store-step1.ok'
# 3. sh -c 'set -e; [ -f /tmp/capgo-store-step1.ok ] || exit 1; cd /workspace/project || exit 1; git status --porcelain | grep -q . && { echo "working tree not clean"; exit 1; }; test -f package-lock.json || { echo "commit package-lock.json before store build"; exit 1; }; touch /tmp/capgo-store-step2.ok'
# 4. sh -c 'set -e; [ -f /tmp/capgo-store-step2.ok ] || exit 1; cd /workspace/project || exit 1; echo "STORE_BUILD_COMMIT=$(git rev-parse HEAD)"; API_URL="https://api.yourapp.com"; echo "NEXT_PUBLIC_API_URL=$API_URL"; touch /tmp/capgo-store-step3.ok'
# 5. sh -c 'set -e; [ -f /tmp/capgo-store-step3.ok ] || exit 1; cd /workspace/project || exit 1; npm ci || exit 1; touch /tmp/capgo-store-step4.ok'
# 6. sh -c 'set -e; [ -f /tmp/capgo-store-step4.ok ] || exit 1; cd /workspace/project || exit 1; MOBILE_BUILD="npm run build"; API_URL="https://api.yourapp.com"; export NEXT_PUBLIC_API_URL="$API_URL"; [ -n "$MOBILE_BUILD" ] || exit 1; sh -c "$MOBILE_BUILD" || exit 1; touch /tmp/capgo-store-step5.ok'
# 7. sh -c 'set -e; [ -f /tmp/capgo-store-step5.ok ] || exit 1; cd /workspace/project || exit 1; npx cap sync || exit 1; touch /tmp/capgo-store-step6.ok'
# 8. capgo_terminal_git_push with app_id only after committing cap sync outputs. Stop if it does not succeed. Re-run local item 4 block 1 git rev-parse after any new commits on <deployment-branch> (including this push) before build request or Step 6 baseline checkout.
```

If the app has server routes, set `MOBILE_BUILD` in cloud step 6 to the separate mobile static build command that writes `webDir`, not `npm run build`. Use local item 4 block 1 `git rev-parse HEAD` (after `git pull`) as `<store-build-commit>` for Step 6 baseline checkout and for local block 2; do not use cloud step 4 `STORE_BUILD_COMMIT` for baseline (another commit may land before `build request`).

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
MOBILE_BUILD="npm run build"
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

Save block 1 `git rev-parse HEAD` as `<store-build-commit>` for Step 6. Use the same `NEXT_PUBLIC_*` names and values in block 2 and in the Step 6 baseline upload. If the app has server routes, replace `npm run build` in block 2 with your mobile static build command.

If your Anything app is already in the App Store, check whether you can publish under the same Apple account and bundle ID so existing users get the update. Apple rejects apps that are only a website in a frame (guideline 4.2), so keep native features in the app. See [how to put a web app on the App Store](/blog/how-to-put-a-web-app-on-the-app-store/).

## Step 6: Push fixes with Capgo live updates

Run these commands from a machine that can reach GitHub and Capgo. Run the snippet blocks in order: production channel setup once, first baseline upload, then later OTA updates only after the baseline block succeeds. On your computer, run **each** `sh -c` block below in order (do not merge baseline or OTA into one script). Edit the shell variables at the top of each block (`REPO_URL`, `API_URL`, `NEXT_PUBLIC_*`, and so on); omit any `export NEXT_PUBLIC_*` line your app does not define. Baseline and OTA each use separate blocks matching the numbered cloud steps and the 120 second limit per `capgo_terminal_run_command`. Each clone uses `WORKDIR=$(mktemp -d)` with `trap` cleanup and never builds from your everyday working tree. The baseline block authenticates (run `login` only when `CAPGO_TOKEN` is unset), sets the production channel to the `metadata` strategy before cloning, checks out the Step 5 store-build commit, runs `npm ci`, builds with the same `NEXT_PUBLIC_*` values you used for store binaries, then uploads with `--min-update-version`. Each later OTA block authenticates, runs `channel currentBundle`, clones `<deployment-branch>`, builds with production `NEXT_PUBLIC_*` values, then uploads with `--fail-on-incompatible` and `--auto-min-update-version`. Do not run `channel add` on later updates, because rerunning it can clear the channel bundle if the upload fails. In the [cloud terminal](/docs/ai/cloud-terminal/), ask the assistant to run each numbered step only when the previous step exited 0 (or the MCP pull succeeded) and to stop with the error otherwise. Each `capgo_terminal_run_command` is one `sh -c` (120 second limit) under `/workspace/project` after `capgo_terminal_git_pull` (body `app_id` only; see [git pull endpoint](https://capgo.app/docs/ai/cloud-terminal/#public-api)). Step 1 always clears `/tmp/capgo-baseline-step*.ok` or `/tmp/capgo-ota-step*.ok` and touches its marker; run `login` inside step 1 only when `CAPGO_TOKEN` is unset in that shell. Later steps use `[ -f <previous marker> ] || exit 1`, use `{ [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1` before Capgo CLI calls when needed, append `|| exit 1` to each command in the step, then `touch` the marker only when that step body succeeded. Each cloud command starts a fresh shell, so environment variables do not carry between steps: repeat literals, branch names, commit SHAs, and `NEXT_PUBLIC_*` assignments inside every step that needs them. In cloud baseline step 6 and cloud OTA step 6, set `API_URL` to your deployed API URL (the same value as in the Step 4 prompt) before the mobile build.

Once the app is live, web changes ship without a new review:

```bash
# Once: production channel
sh -c 'set -e
{ [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1
npx @capgo/cli@latest channel add production com.yourcompany.yourapp --default || exit 1
'

# Once: first bundle after store binaries are live (native baseline; semver users installed, often package.json version)
# Mobile build: keep npm run build in MOBILE_BUILD if the app has no server routes.
# If it has server routes, use the separate mobile static build command that writes webDir.
# Store build commit: <store-build-commit> from Step 5 local item 4 block 1 git rev-parse HEAD after git pull (same commit block 2 builds for build request). Do not use cloud step 4 STORE_BUILD_COMMIT for baseline checkout.
# Cloud terminal baseline: one capgo_terminal_run_command per numbered step (120s limit). Working tree: /workspace/project (from capgo_terminal_git_pull). In steps 6 and 7 set WEB_DIR to the mobile build output (capacitor.config webDir). Use WEB_DIR in the ls check and on bundle upload with --path "$WEB_DIR". In step 7 set BASELINE_BUNDLE_VERSION="$NATIVE_VERSION" on the first try; on retry bump only BASELINE_BUNDLE_VERSION (for example 1.0.1), keep NATIVE_VERSION and --min-update-version.
# 1. sh -c 'set -e; rm -f /tmp/capgo-baseline-step*.ok; { [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1; touch /tmp/capgo-baseline-step1.ok'
# 2. sh -c 'set -e; [ -f /tmp/capgo-baseline-step1.ok ] || exit 1; { [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1; npx @capgo/cli@latest channel set production com.yourcompany.yourapp --disable-auto-update metadata || exit 1; touch /tmp/capgo-baseline-step2.ok'
# 3. capgo_terminal_git_pull with app_id only. Syncs <deployment-branch>. Stop if it does not succeed.
# 4. sh -c 'set -e; [ -f /tmp/capgo-baseline-step2.ok ] || exit 1; cd /workspace/project || exit 1; git checkout <store-build-commit> || exit 1; touch /tmp/capgo-baseline-step3.ok'
# 5. sh -c 'set -e; [ -f /tmp/capgo-baseline-step3.ok ] || exit 1; cd /workspace/project || exit 1; test -f package-lock.json || exit 1; npm ci || exit 1; touch /tmp/capgo-baseline-step4.ok'
# 6. sh -c 'set -e; [ -f /tmp/capgo-baseline-step4.ok ] || exit 1; cd /workspace/project || exit 1; MOBILE_BUILD="npm run build"; API_URL="https://api.yourapp.com"; WEB_DIR="dist"; export NEXT_PUBLIC_API_URL="$API_URL"; sh -c "$MOBILE_BUILD" || exit 1; [ -n "$(ls -A "$WEB_DIR")" ] || exit 1; touch /tmp/capgo-baseline-step5.ok'
# 7. sh -c 'set -e; [ -f /tmp/capgo-baseline-step5.ok ] || exit 1; cd /workspace/project || exit 1; CAPGO_APP_ID="com.yourcompany.yourapp"; NATIVE_VERSION="1.0.0"; BASELINE_BUNDLE_VERSION="$NATIVE_VERSION"; WEB_DIR="dist"; { [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1; npx @capgo/cli@latest bundle upload "$CAPGO_APP_ID" --path "$WEB_DIR" --channel production --bundle "$BASELINE_BUNDLE_VERSION" --min-update-version "$NATIVE_VERSION" || exit 1; touch /tmp/capgo-baseline-step6.ok'

# Local baseline: channel metadata, clone, install, build, upload (one block)
sh -c 'set -e
CAPGO_APP_ID="com.yourcompany.yourapp"
REPO_URL="https://github.com/you/your-repo.git"
STORE_BUILD_COMMIT="paste-store-build-commit-from-step-5"
API_URL="https://api.yourapp.com"
NATIVE_VERSION="1.0.0"
BASELINE_BUNDLE_VERSION="$NATIVE_VERSION"
WEB_DIR="dist"
MOBILE_BUILD="npm run build"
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
# 6. sh -c 'set -e; [ -f /tmp/capgo-ota-step4.ok ] || exit 1; cd /workspace/project || exit 1; MOBILE_BUILD="npm run build"; API_URL="https://api.yourapp.com"; WEB_DIR="dist"; export NEXT_PUBLIC_API_URL="$API_URL"; sh -c "$MOBILE_BUILD" || exit 1; [ -n "$(ls -A "$WEB_DIR")" ] || exit 1; touch /tmp/capgo-ota-step5.ok'
# 7. sh -c 'set -e; [ -f /tmp/capgo-ota-step5.ok ] || exit 1; cd /workspace/project || exit 1; CAPGO_APP_ID="com.yourcompany.yourapp"; WEB_DIR="dist"; { [ -n "$CAPGO_TOKEN" ] || npx @capgo/cli@latest login; } || exit 1; npx @capgo/cli@latest bundle upload "$CAPGO_APP_ID" --path "$WEB_DIR" --channel production --auto-bump --fail-on-incompatible --auto-min-update-version || exit 1; touch /tmp/capgo-ota-step6.ok'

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
WEB_DIR="dist"
MOBILE_BUILD="npm run build"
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

If your mobile build writes somewhere other than `dist`, set `WEB_DIR` to that folder (match `capacitor.config` `webDir`) in every baseline and OTA block and in cloud steps 6 and 7. Use the same `WEB_DIR` in the `ls` check and on `bundle upload` with `--path "$WEB_DIR"`.

The Capgo SDK downloads the bundle in the background and, by default, applies it the next time the app moves to the background. Channels let you test on staging before production. The baseline block sets `metadata` on the production channel before upload, builds from a fresh clone at the store binary commit with matching public build-time env, uploads with `--bundle` set to that binary's semver plus `--min-update-version` ([CLI `bundle upload`](/docs/cli/reference/bundle/)). Later OTA uploads use the same fresh-clone pattern on `<deployment-branch>` with production `NEXT_PUBLIC_*` values, then `--auto-bump` (so each bundle stays above the baseline), `--fail-on-incompatible`, and `--auto-min-update-version`. Native changes still need a new store build and a new baseline upload without `--fail-on-incompatible`. See [live updates](/docs/live-updates/) and the [native + OTA channel workflow](/docs/live-updates/native-ota-channel-workflow/).

## Anything migration checklist

- [ ] Export from anything.com/migrate while hosting is up (before January 4, 2027); final export after January 4 if needed
- [ ] Domain transfer started by December 28, or name.com move requested by December 21
- [ ] Code in a private GitHub repository
- [ ] Cloudflare maintenance mode enabled before domain cutover; domain on Cloudflare before January 4; maintenance until step 3 item 6 restore succeeds
- [ ] Worker database connection targets restored production data; known record verified; maintenance left only after step 3 item 6 restore
- [ ] Payment traffic moved to the new app; Stripe released from Anything only after it takes payments
- [ ] iOS and Android built with Capgo Build
- [ ] Live updates connected

Moving from another builder? See the [hub guide](/blog/migrate-off-shutting-down-ai-app-builder/) and the [Rocket.new guide](/blog/rocket-new-shutting-down-migrate-to-capgo/).

**Capgo builds your web app into iOS and Android apps and updates them live. [Create your account](https://capgo.app/register/).**