---
locale: en
---
# Using @capgo/capacitor-oauth

Implement generic **OAuth 2.0** and **OpenID Connect (OIDC)** authentication with **PKCE (S256)** in Capacitor 9 using `ASWebAuthenticationSession` on iOS, Android Custom Tabs (`androidx.browser`) on Android, and Web Crypto popup/redirect flows on Web — ready for Okta, Auth0, Microsoft Entra ID, Keycloak, AWS Cognito, and any standard OIDC provider.

For complete setup guides including Android redirect intent filters and provider examples, see the [OAuth plugin documentation](/docs/plugins/oauth/). Migrating from Ionic Auth Connect (`@ionic-enterprise/auth`), `@capawesome-team/capacitor-oauth`, or `@capacitor-community/generic-oauth2`? See the [Migration & Comparison Guide](/migrate/capacitor-oauth/).

## Install

```bash
bun add @capgo/capacitor-oauth
bunx cap sync
```

## Import

```typescript
import { OAuth } from '@capgo/capacitor-oauth';
```

## Quick Start

```typescript
import { OAuth } from '@capgo/capacitor-oauth';

const discoveryUrl = 'https://your-domain.okta.com/oauth2/default/.well-known/openid-configuration';

// 1. Authenticate with OIDC Discovery + PKCE S256
const tokens = await OAuth.authenticate({
  discoveryUrl,
  clientId: 'YOUR_CLIENT_ID',
  redirectUrl: 'com.example.app://callback',
  scope: 'openid profile email offline_access',
  pkceEnabled: true,
});

console.log('Access token:', tokens.accessToken);
console.log('ID token:', tokens.idToken);

// 2. Refresh the access token
if (tokens.refreshToken) {
  const refreshed = await OAuth.refreshToken({
    discoveryUrl,
    clientId: 'YOUR_CLIENT_ID',
    refreshToken: tokens.refreshToken,
  });
  console.log('Refreshed token:', refreshed.accessToken);
}

// 3. End the session in the native authentication browser
await OAuth.logout({
  discoveryUrl,
  idTokenHint: tokens.idToken,
  postLogoutRedirectUri: 'com.example.app://callback',
});
```

## API at a glance

| Method | Description |
| --- | --- |
| `authenticate(options)` | Run an OAuth 2.0 / OIDC login with PKCE S256 and optional automatic code-to-token exchange. |
| `refreshToken(options)` | Exchange a refresh token for a fresh access token against the token endpoint. |
| `logout(options)` | End the identity provider session via `end_session_endpoint` in the native auth browser. |
| `discoverConfiguration(options)` | Fetch and parse an OpenID Connect `.well-known/openid-configuration` document. |
| `getPluginVersion()` | Return the native or web plugin version marker. |
