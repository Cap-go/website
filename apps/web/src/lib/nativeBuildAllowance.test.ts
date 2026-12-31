import { describe, expect, test } from 'bun:test'
import { formatPlatformBuildDuration, nativeBuildAllowanceBreakdown } from './nativeBuildAllowance'

describe('formatPlatformBuildDuration', () => {
  test('formats minutes, whole hours, mixed hours/minutes, and large hour pools', () => {
    expect(formatPlatformBuildDuration(1800)).toBe('30 min')
    expect(formatPlatformBuildDuration(3600)).toBe('1h')
    expect(formatPlatformBuildDuration(59400)).toBe('16h 30m')
    expect(formatPlatformBuildDuration(600000, '+')).toBe('166h+')
    expect(formatPlatformBuildDuration(1200000, '+')).toBe('333h+')
  })
})

describe('nativeBuildAllowanceBreakdown', () => {
  test('computes Android (1x) and iOS (2x) equivalents for current plans', () => {
    expect(nativeBuildAllowanceBreakdown(3600)).toEqual({
      plus: '',
      totalHours: 1,
      totalMinutes: 60,
      androidLabel: '1h',
      iosLabel: '30 min',
    })
    expect(nativeBuildAllowanceBreakdown(7200)).toEqual({
      plus: '',
      totalHours: 2,
      totalMinutes: 120,
      androidLabel: '2h',
      iosLabel: '1h',
    })
    expect(nativeBuildAllowanceBreakdown(36000)).toEqual({
      plus: '',
      totalHours: 10,
      totalMinutes: 600,
      androidLabel: '10h',
      iosLabel: '5h',
    })
    expect(nativeBuildAllowanceBreakdown(120000, true)).toEqual({
      plus: '+',
      totalHours: 33,
      totalMinutes: 2000,
      androidLabel: '33h 20m+',
      iosLabel: '16h 40m+',
    })
    expect(nativeBuildAllowanceBreakdown(1200000, true)).toEqual({
      plus: '+',
      totalHours: 333,
      totalMinutes: 20000,
      androidLabel: '333h+',
      iosLabel: '166h+',
    })
  })

  test('handles odd-hour plans and sub-hour allowances', () => {
    expect(nativeBuildAllowanceBreakdown(118800, true)).toEqual({
      plus: '+',
      totalHours: 33,
      totalMinutes: 1980,
      androidLabel: '33h+',
      iosLabel: '16h 30m+',
    })
    expect(nativeBuildAllowanceBreakdown(1800)).toEqual({
      plus: '',
      totalHours: 0,
      totalMinutes: 30,
      androidLabel: '30 min',
      iosLabel: '15 min',
    })
  })

  test('returns null for zero, null, undefined, or negative durations', () => {
    expect(nativeBuildAllowanceBreakdown(0)).toBeNull()
    expect(nativeBuildAllowanceBreakdown(-60)).toBeNull()
    expect(nativeBuildAllowanceBreakdown(null)).toBeNull()
    expect(nativeBuildAllowanceBreakdown(undefined)).toBeNull()
  })
})
