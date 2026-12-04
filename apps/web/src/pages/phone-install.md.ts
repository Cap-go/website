import { useRuntimeConfig } from '@/config/app'
import type { APIRoute } from 'astro'

export const prerender = true

export const GET: APIRoute = () => {
  const baseUrl = useRuntimeConfig().public.baseUrl.replace(/\/$/, '')
  const terminalMd = `${baseUrl}/cloud-terminal.md`

  const markdown = [
    '# Install the app on the user phone from chat',
    '',
    `> Instructions for AI agents. Human page: ${baseUrl}/phone-install/`,
    '',
    'Use this flow when the user has only a phone and a chat app connected to the hosted Capgo MCP at https://api.capgo.app/mcp. You build the Capacitor app in the Capgo cloud terminal, Capgo Cloud Build compiles it, and the user installs it from a link on the phone. No computer, TestFlight or Expo Go.',
    '',
    'Never ask the user to paste a GitHub token, an App Store Connect key or any other secret into the chat. They enter secrets in the Capgo console, from the phone browser.',
    '',
    '## 1. One-time setup (the user, in the Capgo console)',
    '',
    '- **GitHub:** a repository and a fine-grained personal access token with Contents: Read and write on it (Administration too if Capgo should create the repository). Capgo stores the token encrypted. It never enters the sandbox user environment or the chat.',
    '- **iOS:** an App Store Connect API key with the Admin role (it creates a distribution certificate): the `.p8` file, the key ID and the issuer ID. The user creates it in App Store Connect (Users and Access > Integrations) in a phone browser and saves it in the console (app > Builds > Signing credentials).',
    '- **Android:** nothing to upload. Every Android build needs a keystore, and `capgo_setup_android_signing` creates it on the server (step 3).',
    '',
    '## 2. Build the app in the cloud terminal',
    '',
    '1. Call `capgo_whoami` and `capgo_list_apps`. Create the app with `capgo_add_app` if needed; confirm the name and app ID with the user first.',
    '2. Call `capgo_start_terminal` with `appId`. If the repository already has code, call `capgo_terminal_git_pull` to restore it in the new sandbox.',
    `3. Create and edit the Capacitor app with \`capgo_terminal_run_command\`, \`capgo_terminal_write_file\` and \`capgo_terminal_read_file\`. See ${terminalMd} for limits.`,
    '4. Call `capgo_terminal_git_push` after each meaningful change and before `capgo_stop_terminal` or the session limit. Only pushed work survives the end of the sandbox.',
    '',
    '## 3. Signing and device registration',
    '',
    '- **Android:** call `capgo_setup_android_signing`. Capgo creates the keystore on the server. Every Android build needs one, debug builds included.',
    '',
    'iOS:',
    '',
    '1. Call `capgo_setup_ios_signing`. Capgo creates the distribution certificate and provisioning profiles from the saved App Store Connect API key.',
    '2. Call `capgo_get_ios_device_registration_link` and give the link to the user. They open it on the iPhone and install the registration profile in Settings. Capgo registers the device UDID with Apple and refreshes the Ad Hoc profile. Wait for the user to confirm before you build.',
    '3. Apple allows 100 iPhones per developer account per year.',
    '',
    '## 4. Build and install',
    '',
    '1. In the terminal, package the project (see ' + terminalMd + ', "Ship a native build"), then call `capgo_request_build`, upload the archive, call `capgo_start_build` and follow `capgo_get_build_status` and `capgo_get_build_logs`. For iOS, use an Ad Hoc build.',
    '2. Call `capgo_get_build_install_link` and give the user the link and QR code.',
    '   - **iPhone:** the page has an Install button (over-the-air Ad Hoc install). On iOS 16 and later the phone asks once to turn on Developer Mode in Settings > Privacy & Security.',
    '   - **Android:** the link downloads the APK. The user allows the browser to install unknown apps once.',
    '',
    '## 5. Keep changing the app',
    '',
    'For web code changes, ship a Capgo live update to the installed app (see ' + terminalMd + ', "Ship a live update"). Rebuild only when the native side changes, for example a new plugin. Push the code with `capgo_terminal_git_push` and stop the terminal with `capgo_stop_terminal` when done.',
    '',
    'This uses the build minutes and the cloud terminal minutes of the user plan.',
    '',
    '## Reference',
    '',
    `- Human page: ${baseUrl}/phone-install/`,
    `- Docs: ${baseUrl}/docs/ai/phone-install/`,
    `- Cloud terminal: ${baseUrl}/cloud-terminal.md`,
    `- Hosted MCP: ${baseUrl}/docs/ai/mcp/`,
    `- Site index: ${baseUrl}/llms.txt`,
    '',
  ].join('\n')

  return new Response(markdown, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD',
      Link: `<${baseUrl}/phone-install/>; rel="alternate"; type="text/html"`,
    },
  })
}
