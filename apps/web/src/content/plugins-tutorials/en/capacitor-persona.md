---
locale: en
---
# Using @capgo/capacitor-persona

Launch Persona identity verification inquiries with native iOS and Android SDKs.

## Install

Install the plugin major that matches your Capacitor major. Unversioned `bun add` resolves to plugin v9 (`latest`), which targets Capacitor 9 only.

```bash
# Capacitor 9 (npm dist-tag: latest)
bun add @capgo/capacitor-persona

# Capacitor 8 (plugin v8.x line)
bun add @capgo/capacitor-persona@^8.0.0

bunx cap sync
```

`bunx cap sync` copies the plugin's native code into your native projects. Run it again after every plugin upgrade. See [Getting Started](/docs/plugins/persona/getting-started/) for npm install lines and requirements.

## Import

```typescript
import { Persona } from '@capgo/capacitor-persona';
```

## API at a glance

| Method | Description |
| --- | --- |
| `startInquiry` | Launch a Persona Inquiry flow from a template ID, template version, or existing inquiry ID. |
| `addListener` | Listen for `inquiryComplete`, `inquiryCanceled`, or `inquiryError` events. |
| `removeAllListeners` | Remove all registered listeners for this plugin instance. |
| `getPluginVersion` | Return the native Capacitor plugin version (since 9.1.0). |

## Examples

### Start from a template

```typescript
import { Persona } from '@capgo/capacitor-persona';

const complete = await Persona.addListener('inquiryComplete', (result) => {
  console.log(result.inquiryId, result.status);
});

await Persona.startInquiry({
  templateId: 'itmpl_EXAMPLE',
  environment: 'sandbox',
  referenceId: 'user_123',
  fields: {
    name_first: 'Alex',
  },
});

// Call complete.remove() when the screen unmounts.
```

Provide exactly one of `inquiryId`, `templateId`, or `templateVersion` when you call `startInquiry`.

### Resume an inquiry

```typescript
await Persona.startInquiry({
  inquiryId: 'inq_EXAMPLE',
  sessionToken: 'SESSION_TOKEN_FROM_YOUR_BACKEND',
});
```

When you resume with `inquiryId`, do not pass `environment` on iOS or Android. Use `environment` only for template-based launches (`templateId` or `templateVersion`).

Use Persona webhooks on your backend for authoritative verification status. SDK callbacks are best for UX, not compliance decisions.

## Listen to events

`addListener` returns a handle. Call `handle.remove()` when the screen unmounts, or `Persona.removeAllListeners()` to clear every listener.

## Full reference

- [GitHub repository](https://github.com/Cap-go/capacitor-persona/)
- [Documentation](/docs/plugins/persona/)
- [API reference](/docs/plugins/persona/getting-started/)

## Keep going from Using @capgo/capacitor-persona

If you are using **Using @capgo/capacitor-persona** to plan authentication and account flows, connect it with [@capgo/capacitor-persona](/docs/plugins/persona/) for the implementation detail in @capgo/capacitor-persona, [Getting Started](/docs/plugins/persona/getting-started/) for the implementation detail in Getting Started, [@capgo/capacitor-social-login](/docs/plugins/social-login/) for the implementation detail in @capgo/capacitor-social-login, [@capgo/capacitor-passkey](/docs/plugins/passkey/) for the implementation detail in @capgo/capacitor-passkey, and [@capgo/capacitor-native-biometric](/docs/plugins/native-biometric/) for the implementation detail in @capgo/capacitor-native-biometric.