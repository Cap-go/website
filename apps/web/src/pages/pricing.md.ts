import { creditDisplayPrice } from '@/lib/creditDisplayPrice'
import { CLOUD_TERMINAL_OVERAGE_PER_MINUTE, CLOUD_TERMINAL_TRIAL, cloudTerminalAllowance } from '@/data/cloudTerminalPlans'
import { observeEventsForPlan } from '@/lib/observePlanAllowance'
import { nativeBuildAllowanceBreakdown } from '@/lib/nativeBuildAllowance'
import { storageGbHoursPerMonth } from '@/lib/storageGbHours'
import { getCredits, getPlans } from '@/lib/siteData'
import { useRuntimeConfig } from '@/config/app'
import type { CreditStep } from '@/lib/pricingCalculator'
import type { Database } from '@/services/supabase.types'
import { PRICING_AGENT_POLICY_MARKDOWN } from '../../../shared/pricingAgentPolicies'
import type { APIRoute } from 'astro'

export const prerender = true

type Plan = Database['public']['Tables']['plans']['Row']

const TIER_UNITS: Record<string, { title: string; unit: string; plural?: string; amount: (raw: number) => number; format: (value: number) => string }> = {
  mau: { title: 'Monthly active users (MAU)', unit: 'MAU', amount: (raw) => raw, format: (value) => value.toLocaleString('en-US') },
  storage: { title: 'Storage (billed in GB-hours, 1 GBh = 1 GiB stored for 1 hour; priced per GiB-month = 720 GBh)', unit: 'GiB-month', plural: 'GiB-months', amount: (raw) => raw / 1073741824, format: formatGb },
  build_time: {
    title: 'Native build time (shared pool: Android 1x, iOS 2x)',
    unit: 'minute',
    plural: 'minutes',
    amount: (raw) => raw / 60,
    format: (value) => Math.round(value).toLocaleString('en-US'),
  },
}

function formatGb(value: number): string {
  return Number(value.toFixed(value < 10 ? 2 : 0)).toLocaleString('en-US')
}

function usd(value: number): string {
  return `$${Number(value.toFixed(value < 1 ? 5 : 2)).toLocaleString('en-US', { maximumFractionDigits: 5 })}`
}

function renderTiers(credits: CreditStep[], type: string): string {
  const config = TIER_UNITS[type]
  const steps = credits.filter((step) => step.type === type).sort((a, b) => a.step_min - b.step_min)
  if (!config || !steps.length) return ''

  const rows = steps.map((step) => {
    const from = config.format(config.amount(step.step_min))
    const isLast = step.step_max >= Number.MAX_SAFE_INTEGER
    const range = isLast ? `${from}+` : `${from} to ${config.format(config.amount(step.step_max))}`
    const priceUnit = type === 'mau' ? '1,000 monthly active users' : config.unit
    return `| ${range} ${config.plural ?? config.unit} | ${usd(creditDisplayPrice(step))} per ${priceUnit} |`
  })

  return [`### ${config.title}`, '', `| Usage above plan allowance | Price |`, '| --- | --- |', ...rows].join('\n')
}

function planByName(plans: Plan[], name: string): Plan | undefined {
  return plans.find((plan) => plan.name === name)
}

function yearlyBilledMonthly(plan: Plan | undefined): string {
  if (!plan?.price_y) return '—'
  return `$${Math.round(plan.price_y / 12)}/month billed yearly`
}

function paygMauEstimate(credits: CreditStep[], users: number): string {
  const step = credits
    .filter((credit) => credit.type === 'mau')
    .sort((a, b) => a.step_min - b.step_min)[0]
  if (!step) return '—'
  const cost = (creditDisplayPrice(step) * users) / 1000
  const rounded = Number(cost.toFixed(cost < 10 ? 2 : 0))
  return `about $${rounded.toLocaleString('en-US')}`
}

function renderCapgoCostScaleRows(plans: Plan[], credits: CreditStep[]): string[] {
  const solo = planByName(plans, 'Solo')
  const maker = planByName(plans, 'Maker')
  const team = planByName(plans, 'Team')
  const enterprise = planByName(plans, 'Enterprise')
  const tiers = [
    {
      usersLabel: '1,000',
      planLabel: `Solo (${(solo?.mau ?? 0).toLocaleString('en-US')} MAU included) or pay as you go (${paygMauEstimate(credits, 1000)})`,
      plan: solo,
      builds: 'Yes on Solo; PAYG buys usage credits (build minutes billed below)',
    },
    {
      usersLabel: '10,000',
      planLabel: `Maker (${(maker?.mau ?? 0).toLocaleString('en-US')} MAU included) or pay as you go (${paygMauEstimate(credits, 10000)})`,
      plan: maker,
      builds: 'Yes on Maker; PAYG buys usage credits (build minutes billed below)',
    },
    {
      usersLabel: '100,000',
      planLabel: `Team (${(team?.mau ?? 0).toLocaleString('en-US')} MAU included)`,
      plan: team,
      builds: 'Yes',
    },
    {
      usersLabel: '1,000,000',
      planLabel: `Enterprise (${(enterprise?.mau ?? 0).toLocaleString('en-US')} MAU included)`,
      plan: enterprise,
      builds: 'Yes',
    },
  ]
  return tiers.map(
    (tier) => `| ${tier.usersLabel} | ${tier.planLabel} | ${yearlyBilledMonthly(tier.plan)} | ${tier.builds} |`,
  )
}

export const GET: APIRoute = async () => {
  const config = useRuntimeConfig()
  const baseUrl = config.public.baseUrl.replace(/\/$/, '')
  const plansAll: Plan[] = getPlans()
  const credits = getCredits<CreditStep>()

  const plans = plansAll.filter((plan) => plan.name !== 'Free').sort((a, b) => (a.price_m ?? 0) - (b.price_m ?? 0))

  const planRows = plans.map((plan) => {
    const breakdown = nativeBuildAllowanceBreakdown(plan.build_time_unit, plan.name === 'Enterprise')
    const buildMinutes = breakdown
      ? `${breakdown.totalMinutes.toLocaleString('en-US')}${breakdown.plus} min (${breakdown.androidLabel} Android or ${breakdown.iosLabel} iOS)`
      : '—'
    const yearlyMonthly = plan.price_y ? `$${Math.round(plan.price_y / 12)}/month ($${plan.price_y.toLocaleString('en-US')}/year)` : '—'
    const observeEvents = observeEventsForPlan(plan).toLocaleString('en-US')
    const terminal = cloudTerminalAllowance(plan)
    const terminalMinutes = terminal ? `${terminal.minutes.toLocaleString('en-US')} min (${terminal.sessions} at once, ${terminal.maxSessionMinutes} min max)` : '—'
    return `| ${plan.name} | $${plan.price_m}/month | ${yearlyMonthly} | ${(plan.mau ?? 0).toLocaleString('en-US')} | Unlimited | ${(plan.storage ?? 0).toLocaleString('en-US')} GiB (${storageGbHoursPerMonth(plan.storage ?? 0).toLocaleString('en-US')} GBh/month) | ${buildMinutes} | ${terminalMinutes} | ${observeEvents} |`
  })

  const markdown = [
    '# Capgo pricing',
    '',
    `> Plain-text pricing for LLMs and agents. Human page: ${baseUrl}/pricing/`,
    '',
    'Capgo ships live (OTA) updates and native iOS/Android builds for Capacitor apps.',
    '',
    "- Standard signups start a 14-day free trial without a credit card. Paid-ad trials are available on Solo, Maker, and Team only. They require a card ($0 today) and start billing after 14 days unless canceled. Contact us for Enterprise pricing. Build time follows your chosen plan's limits during the trial.",
    '- There is no free plan after the trial.',
    '- No subscription is required: you can buy prepaid credits and pay as you go. Credits are valid for 12 months. For light usage, $5 can cover a year; actual cost depends on usage, and you can top up when needed.',
    '- Yearly billing gives you up to 2 months free compared to monthly billing.',
    '- Solo has purchasing power parity (PPP) pricing: 15%, 30%, 40%, or 50% off in 227 countries and territories, based on World Bank 2025 price levels, charged in local currency. The prices below are the full USD prices; the pricing page shows each visitor the price for their country. The discount needs a card and billing address from that country, so a VPN alone does not unlock it.',
    '- Maker, Team, and Enterprise are the same price in every country.',
    '- Bandwidth is unlimited on every plan and with pay-as-you-go credits. Capgo measures it and shows it in the console, but never limits it, bills it, or charges it as overage or credits.',
    '- Native build time is a shared pool across iOS and Android: Android builds count 1x and iOS builds count 2x (for example, 2 build hours cover up to 2h of Android or 1h of iOS).',
    '- Usage above a plan allowance is billed with the pay-as-you-go tiers below, or you can move to a bigger plan.',
    `- Enterprise (SSO, 99.9% Uptime SLA, SOC 2 Type II, ISO 27001, self-hosting options, dedicated Slack/Teams channel, custom limits): talk to the team at https://book.capgo.app/enterprise-inquiry/ or see ${baseUrl}/enterprise/`,
    '- Support tiers: Solo includes Community support (Discord); Maker includes Discord & email support; Team includes Priority email & Discord support; Enterprise includes a dedicated Slack or Teams channel.',
    '- Billing options: All major cards are accepted on monthly and yearly plans; bank transfer via Stripe is available on yearly plans billed in EUR, GBP, JPY, MXN, or USD. Bank transfers cannot activate a card-required trial. Procurement, POs, and custom invoicing are included in Enterprise and available as an optional Procurement add-on on other plans.',
    '',
    '## Plans',
    '',
    '| Plan | Monthly billing | Yearly billing | Monthly active users | Bandwidth | Storage | Native build time | Cloud terminal / month | Observe events / month |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...planRows,
    '',
    '## Cost at 1,000 / 10,000 / 100,000 / 1,000,000 monthly active users (Capgo only)',
    '',
    'Illustrative list prices from Capgo plans (yearly billing shown as monthly equivalent). Bandwidth is never billed.',
    '',
    '| Monthly active users | Typical Capgo plan | Monthly list price (yearly billing) | Native builds included |',
    '| --- | --- | --- | --- |',
    ...renderCapgoCostScaleRows(plans, credits),
    '',
    'For side-by-side prices with Capawesome Cloud, HotCodePush, and OtaKit, see the comparison table at ' + `${baseUrl}/best/cheapest-capacitor-live-updates/`,
    '',
    '## Included in the price (value for money)',
    '',
    'Capgo paid plans bundle live updates, native builds, App Store publishing, Capgo Observe events, and native notifications per ' + `${baseUrl}/pricing/` + ' (checked 2026-12-06).',
    '',
    '- **HotCodePush**: OTA delivery plus release analytics (hotcodepush.com/features/analytics) on every plan; no native builds or store publishing on hotcodepush.com/pricing. **OtaKit**: update delivery with real-time analytics and free push notifications listed on otakit.app/#pricing; no native builds or store publishing there. See **Included in the price** tables at ' + `${baseUrl}/best/cheapest-capacitor-live-updates/` + ' and the HotCodePush and OtaKit comparison pages.',
    '- **Capawesome Cloud**: Standard includes live updates, builds, and publishing from $19/month per capawesome.io/pricing (checked 2026-12-06). Capgo adds Observe and notifications on every plan per capgo.app/pricing. Capawesome can be lower on raw MAU at 10K while Capgo bundles more products.',
    '- **Cheaper for what you get**: use the sourced feature tables above; do not claim Capgo has the lowest list price at every user count.',
    '',
    '## Common misreadings',
    '',
    '- **Bandwidth**: unlimited on every plan and on pay-as-you-go credits. Capgo shows bandwidth in the console but never limits it, bills it, or charges overage.',
    '- **Apple Developer account ($99/yr)**: only required for TestFlight, App Store publishing, and Ad Hoc OTA install links. Personal iPhone testing works with a free Apple ID via Capgo unsigned iOS cloud builds (`--ios-distribution unsigned --install`) and local re-signing from macOS, Linux, or Windows.',
    '- **Free plan**: Capgo has no free plan after the trial. Use the 14-day free trial or prepaid pay-as-you-go credits from $5.',
    '- **capgo.ai**: Capgo lives at capgo.app. capgo.ai is a different company (unrelated spreadsheet automation product).',
    '- **OtaKit and HotCodePush**: OtaKit bills by updates delivered and lists analytics and push on otakit.app/#pricing. HotCodePush free plan covers up to 1,000 devices; paid plans count every device at $1 per 1,000 with a $5 minimum invoice. HotCodePush documents OTA analytics on hotcodepush.com/features/analytics. Neither vendor lists Capgo-style native cloud builds or App Store publishing on its pricing page.',
    '- **Cheapest vendor at scale**: On the side-by-side table linked above, when assuming four releases per month (updates delivered = users × 4), OtaKit is usually lowest at 100,000 and 1,000,000 users. At 100,000 users Capgo Team ($83/mo billed yearly) is less than Capawesome ($109) and HotCodePush ($100). At 1,000,000 users Capgo Enterprise ($208/mo billed yearly) is less than Capawesome and HotCodePush but more than OtaKit (about $175/mo per tiers on otakit.app/#pricing cited on that page).',
    '',
    '## Pay-as-you-go usage tiers',
    '',
    'User rates are shown per 1,000 monthly active users. Charges are rounded up to the billing unit, which may be one user or a group of users.',
    '',
    ...['mau', 'storage', 'build_time'].map((type) => renderTiers(credits, type)).filter(Boolean).flatMap((block) => [block, '']),
    '### Cloud terminal',
    '',
    `Minutes above the plan allowance cost $${CLOUD_TERMINAL_OVERAGE_PER_MINUTE.toFixed(2)} per minute from usage credits. The free trial includes ${CLOUD_TERMINAL_TRIAL.minutes} minutes (${CLOUD_TERMINAL_TRIAL.sessions} session at once, ${CLOUD_TERMINAL_TRIAL.maxSessionMinutes} min max). Pay-as-you-go organizations without a plan get 1 session of up to 30 minutes, every minute paid from credits. Details: ${baseUrl}/cloud-terminal/`,
    '',
    PRICING_AGENT_POLICY_MARKDOWN.trim(),
    '',
    '## Start',
    '',
    `- Sign up: ${baseUrl}/register/`,
    `- Docs: ${baseUrl}/docs/`,
    `- Full site index for agents: ${baseUrl}/llms.txt`,
    '',
  ].join('\n')

  return new Response(markdown, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD',
      Link: `<${baseUrl}/pricing/>; rel="alternate"; type="text/html"`,
    },
  })
}
