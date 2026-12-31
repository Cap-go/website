export const ANDROID_BUILD_TIME_MULTIPLIER = 1
export const IOS_BUILD_TIME_MULTIPLIER = 2

export type NativeBuildAllowanceBreakdown = {
  plus: string
  totalHours: number
  totalMinutes: number
  androidLabel: string
  iosLabel: string
}

export function formatPlatformBuildDuration(seconds: number, plus = ''): string {
  const safeSeconds = Math.max(0, Math.floor(seconds))
  const totalMinutes = Math.floor(safeSeconds / 60)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  if (hours === 0) return `${totalMinutes} min${plus}`
  if (minutes === 0 || hours >= 100) return `${hours}h${plus}`
  return `${hours}h ${minutes}m${plus}`
}

export function nativeBuildAllowanceBreakdown(buildTimeSeconds: number | null | undefined, isEnterprise = false): NativeBuildAllowanceBreakdown | null {
  if (!buildTimeSeconds || buildTimeSeconds <= 0) return null

  const plus = isEnterprise ? '+' : ''
  return {
    plus,
    totalHours: Math.floor(buildTimeSeconds / 3600),
    totalMinutes: Math.floor(buildTimeSeconds / 60),
    androidLabel: formatPlatformBuildDuration(Math.floor(buildTimeSeconds / ANDROID_BUILD_TIME_MULTIPLIER), plus),
    iosLabel: formatPlatformBuildDuration(Math.floor(buildTimeSeconds / IOS_BUILD_TIME_MULTIPLIER), plus),
  }
}
