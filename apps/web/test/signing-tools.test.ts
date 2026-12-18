import { afterEach, describe, expect, it } from 'bun:test'
import { getForge as getP12Forge, resetForgeCacheForTesting as resetP12ForgeCacheForTesting } from '../src/lib/tools/p12'
import {
  getForge as getSigningForge,
  normalizeAndroidKeystoreInput,
  normalizeIosCertificateInput,
  resetForgeCacheForTesting as resetSigningForgeCacheForTesting,
  ToolInputError,
} from '../src/lib/tools/signing'
import { getForge as getUdidForge, resetForgeCacheForTesting as resetUdidForgeCacheForTesting } from '../src/lib/tools/udid'

const baseIdentity = {
  commonName: 'Example App',
  emailAddress: 'builder@example.com',
  organization: 'Example Inc',
  organizationalUnit: 'Mobile',
  localityName: 'Paris',
  stateOrProvinceName: 'IDF',
  countryName: 'FR',
}

describe('signing tools input validation', () => {
  it('rejects country names longer than 2 letters instead of silently truncating', () => {
    expect(() => normalizeIosCertificateInput({ ...baseIdentity, countryName: 'Germany' })).toThrow(ToolInputError)
    expect(() => normalizeIosCertificateInput({ ...baseIdentity, countryName: 'USA' })).toThrow(ToolInputError)
    expect(() => normalizeAndroidKeystoreInput({ ...baseIdentity, countryName: 'France', alias: 'release', password: 'password123', validityYears: 10 })).toThrow(ToolInputError)

    const valid = normalizeIosCertificateInput({ ...baseIdentity, countryName: ' de ' })
    expect(valid.countryName).toBe('DE')
  })

  it('rejects passwords longer than 128 characters instead of silently truncating', () => {
    const tooLong = 'a'.repeat(129)
    expect(() =>
      normalizeAndroidKeystoreInput({
        ...baseIdentity,
        alias: 'release',
        password: tooLong,
        validityYears: 10,
      }),
    ).toThrow(ToolInputError)

    const maxValid = 'a'.repeat(128)
    const normalized = normalizeAndroidKeystoreInput({
      ...baseIdentity,
      alias: 'release',
      password: maxValid,
      validityYears: 10,
    })
    expect(normalized.password).toBe(maxValid)
    expect(normalized.password).toHaveLength(128)
  })
})

describe('forge lazy loader retryability', () => {
  afterEach(() => {
    resetP12ForgeCacheForTesting()
    resetSigningForgeCacheForTesting()
    resetUdidForgeCacheForTesting()
  })

  it('clears cached forgePromise on rejection in signing.ts so retries succeed', async () => {
    await expect(getSigningForge(() => Promise.reject(new Error('transient chunk error')))).rejects.toThrow('transient chunk error')

    const fakeForge = { marker: 'signing-ok' }
    const loaded = await getSigningForge(() => Promise.resolve({ default: fakeForge }))
    expect(loaded).toBe(fakeForge)

    const cached = await getSigningForge(() => Promise.resolve({ default: { marker: 'should-not-replace' } }))
    expect(cached).toBe(fakeForge)
  })

  it('clears cached forgePromise on rejection in p12.ts so retries succeed', async () => {
    await expect(getP12Forge(() => Promise.reject(new Error('transient chunk error')))).rejects.toThrow('transient chunk error')

    const fakeForge = { marker: 'p12-ok' }
    const loaded = await getP12Forge(() => Promise.resolve({ default: fakeForge }))
    expect(loaded).toBe(fakeForge)

    const cached = await getP12Forge(() => Promise.resolve({ default: { marker: 'should-not-replace' } }))
    expect(cached).toBe(fakeForge)
  })

  it('clears cached forgePromise on rejection in udid.ts so retries succeed', async () => {
    await expect(getUdidForge(() => Promise.reject(new Error('transient chunk error')))).rejects.toThrow('transient chunk error')

    const fakeForge = { marker: 'udid-ok' }
    const loaded = await getUdidForge(() => Promise.resolve({ default: fakeForge }))
    expect(loaded).toBe(fakeForge)

    const cached = await getUdidForge(() => Promise.resolve({ default: { marker: 'should-not-replace' } }))
    expect(cached).toBe(fakeForge)
  })
})
