// Cloud terminal allowance per plan. Mirrors public.plans.terminal_time_unit,
// terminal_concurrency and terminal_max_session_minutes in the Capgo database
// (capgo.app migration 20261202233600_terminal_sessions.sql), and the
// terminal_time credit step. Plan rows fetched into capgo-plans.json win when
// they carry the columns.

export interface CloudTerminalAllowance {
  minutes: number
  sessions: number
  maxSessionMinutes: number
}

export const CLOUD_TERMINAL_OVERAGE_PER_MINUTE = 0.01

export const CLOUD_TERMINAL_TRIAL: CloudTerminalAllowance = { minutes: 60, sessions: 1, maxSessionMinutes: 30 }

export const CLOUD_TERMINAL_PLANS: Record<string, CloudTerminalAllowance> = {
  Solo: { minutes: 300, sessions: 1, maxSessionMinutes: 60 },
  Maker: { minutes: 1000, sessions: 2, maxSessionMinutes: 60 },
  Team: { minutes: 5000, sessions: 5, maxSessionMinutes: 120 },
  Enterprise: { minutes: 20000, sessions: 10, maxSessionMinutes: 120 },
}

export const CLOUD_TERMINAL_PLAN_ORDER = ['Solo', 'Maker', 'Team', 'Enterprise'] as const

interface PlanTerminalColumns {
  name?: string | null
  terminal_time_unit?: number | null
  terminal_concurrency?: number | null
  terminal_max_session_minutes?: number | null
}

/** Allowance of a plan row, from its terminal columns when present, else the table above. */
export function cloudTerminalAllowance(plan: PlanTerminalColumns): CloudTerminalAllowance | null {
  const fallback = plan.name ? CLOUD_TERMINAL_PLANS[plan.name] : undefined
  if (typeof plan.terminal_time_unit === 'number' && plan.terminal_time_unit > 0) {
    return {
      minutes: Math.round(plan.terminal_time_unit / 60),
      sessions: plan.terminal_concurrency ?? fallback?.sessions ?? 1,
      maxSessionMinutes: plan.terminal_max_session_minutes ?? fallback?.maxSessionMinutes ?? 60,
    }
  }
  return fallback ?? null
}

export interface CloudTerminalPlanRow extends CloudTerminalAllowance {
  name: string
}

/**
 * Paid plan rows in display order, resolved through cloudTerminalAllowance from the fetched
 * plan rows, so /cloud-terminal/ shows the same values as /pricing.
 */
export function cloudTerminalPlanRows(plans: PlanTerminalColumns[]): CloudTerminalPlanRow[] {
  return CLOUD_TERMINAL_PLAN_ORDER.flatMap((name) => {
    const allowance = cloudTerminalAllowance(plans.find((plan) => plan.name === name) ?? { name })
    return allowance ? [{ name, ...allowance }] : []
  })
}

export interface CloudTerminalSummary {
  /** Paid plans in display order. */
  paid: CloudTerminalPlanRow[]
  /** "300 on Solo, 1,000 on Maker, …" */
  minutesByPlan: string
  /** "30 to 120 minutes", across the trial and every paid plan. */
  sessionLengthRange: string
  /** "1 to 10", across the trial and every paid plan. */
  sessionCountRange: string
}

function range(values: number[]): string {
  const min = Math.min(...values)
  const max = Math.max(...values)
  return min === max ? `${min}` : `${min} to ${max}`
}

/** Text shared by every page that describes the plan allowances, from the same rows as /pricing. */
export function cloudTerminalSummary(plans: PlanTerminalColumns[]): CloudTerminalSummary {
  const paid = cloudTerminalPlanRows(plans)
  const all = [CLOUD_TERMINAL_TRIAL, ...paid]
  return {
    paid,
    minutesByPlan: paid.map((plan) => `${plan.minutes.toLocaleString('en-US')} on ${plan.name}`).join(', '),
    sessionLengthRange: `${range(all.map((plan) => plan.maxSessionMinutes))} minutes`,
    sessionCountRange: range(all.map((plan) => plan.sessions)),
  }
}
