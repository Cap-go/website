import { expect, test } from 'bun:test'
import { handleToolApiRequest } from '../src/lib/tools/api.ts'
import { createUdidMobileconfig, extractPlistXmlFromDeviceBody, parseUdidDevicePayload } from '../src/lib/tools/udid.ts'

const emptyEnv = {}

function sampleDevicePlist(challenge) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>UDID</key>
  <string>00008110-001A2B3C4D5E6F7G</string>
  <key>DEVICE_NAME</key>
  <string>QA iPhone</string>
  <key>PRODUCT</key>
  <string>iPhone15,2</string>
  <key>VERSION</key>
  <string>18.2</string>
  <key>SERIAL</key>
  <string>SN123456789</string>
  <key>IMEI</key>
  <string>350000000000000</string>
  <key>MEID</key>
  <string></string>
  <key>CHALLENGE</key>
  <string>${challenge}</string>
</dict>
</plist>`
}

function multipartBody(plistXml) {
  const boundary = 'BoundaryCapgoTest'
  const prefix = `--${boundary}\r\nContent-Disposition: form-data; name="DEVICE_LIST"\r\nContent-Type: application/x-apple-aspen-config\r\n\r\n`
  const suffix = `\r\n--${boundary}--\r\n`
  return new TextEncoder().encode(`${prefix}${plistXml}${suffix}`)
}

test('createUdidMobileconfig includes Profile Service callback and challenge', () => {
  const xml = createUdidMobileconfig({
    callbackUrl: 'https://capgo.app/api/tools/ios-udid-finder/callback?challenge=abc',
    organization: 'Capgo',
    displayName: 'Capgo Device Identifier',
    description: 'Test profile',
    challenge: 'abc',
  })

  expect(xml).toContain('<string>Profile Service</string>')
  expect(xml).toContain('UDID</string>')
  expect(xml).toContain('challenge=abc')
  expect(xml).toContain('<key>Challenge</key>')
})

test('parseUdidDevicePayload reads Apple plist fields', () => {
  const payload = parseUdidDevicePayload(sampleDevicePlist('session-1'))
  expect(payload.udid).toBe('00008110-001A2B3C4D5E6F7G')
  expect(payload.deviceName).toBe('QA iPhone')
  expect(payload.challenge).toBe('session-1')
})

test('extractPlistXmlFromDeviceBody finds plist inside multipart POST bodies', () => {
  const plist = sampleDevicePlist('multipart-test')
  const xml = extractPlistXmlFromDeviceBody(multipartBody(plist))
  expect(xml).toContain('<key>UDID</key>')
  expect(parseUdidDevicePayload(xml ?? '').udid).toBe('00008110-001A2B3C4D5E6F7G')
})

test('profile endpoint returns mobileconfig content type', async () => {
  const response = await handleToolApiRequest(new Request('https://capgo.app/api/tools/ios-udid-finder/profile'), emptyEnv, '/api/tools/ios-udid-finder/profile')

  expect(response?.status).toBe(200)
  expect(response?.headers.get('Content-Type')).toBe('application/x-apple-aspen-config')
  const body = await response?.text()
  expect(body).toContain('Profile Service')
  expect(body).toMatch(/challenge=[0-9a-f-]{36}/i)
})

test('callback POST with matching challenge redirects to result with 301', async () => {
  const profileResponse = await handleToolApiRequest(new Request('https://capgo.app/api/tools/ios-udid-finder/profile'), emptyEnv, '/api/tools/ios-udid-finder/profile')
  const profileXml = await profileResponse.text()
  const challengeFromProfile = profileXml.match(/callback\?challenge=([0-9a-f-]{36})/i)?.[1]
  expect(challengeFromProfile).toBeTruthy()

  const plist = sampleDevicePlist(challengeFromProfile)
  const response = await handleToolApiRequest(
    new Request(`https://capgo.app/api/tools/ios-udid-finder/callback?challenge=${challengeFromProfile}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-apple-aspen-config' },
      body: multipartBody(plist),
    }),
    emptyEnv,
    '/api/tools/ios-udid-finder/callback',
  )

  expect(response?.status).toBe(301)
  const location = response?.headers.get('Location') ?? ''
  expect(location).toMatch(/^\/tools\/ios-udid-finder\/result\/\?p=/)
  expect(response?.headers.get('Set-Cookie')).toContain('ios_udid_payload=')
})

test('callback POST rejects challenge mismatch', async () => {
  const response = await handleToolApiRequest(
    new Request('https://capgo.app/api/tools/ios-udid-finder/callback?challenge=11111111-1111-4111-8111-111111111111', {
      method: 'POST',
      body: sampleDevicePlist('22222222-2222-4222-8222-222222222222'),
    }),
    emptyEnv,
    '/api/tools/ios-udid-finder/callback',
  )

  expect(response?.status).toBe(400)
})

test('result endpoint expires the backup cookie and is not cacheable', async () => {
  const response = await handleToolApiRequest(
    new Request('https://capgo.app/api/tools/ios-udid-finder/result', { headers: { Cookie: 'ios_udid_payload=abc' } }),
    emptyEnv,
    '/api/tools/ios-udid-finder/result',
  )

  expect(response?.status).toBe(200)
  expect(response?.headers.get('Cache-Control')).toBe('no-store')
  expect(response?.headers.get('Content-Type')).toBe('application/json')
  const setCookie = response?.headers.get('Set-Cookie') ?? ''
  expect(setCookie).toContain('ios_udid_payload=;')
  expect(setCookie).toContain('Max-Age=0')
})
