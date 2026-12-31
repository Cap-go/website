import { messageContextOverrides } from '../../shared/copy/messageContextOverrides'
import messages from '../../shared/copy/messages'
import { isGonePath } from '../../shared/gonePaths.ts'
import { translationReadinessManifestKey } from '../../shared/translationReadiness'
import worker, { __translationWorkerTest, TranslationCoordinator } from '../src/index'
import { translationStyleGuide } from '../src/style-guides'

function assert(condition: unknown, message: string): void {
  if (!condition) throw new Error(message)
}

// Existing fixtures use pages that are not in a sitemap; the sitemap gate has its own tests below.
__translationWorkerTest.seedSitemapPathsForTest('all')

const html = `<!doctype html>
<html lang="en">
  <head>
    <title>Capgo - Live Updates for Capacitor Apps</title>
    <script>
      !function(){for(var n=0;n<o.length;n++)g(o[n]);}();
    </script>
  </head>
  <body>
    <a href="#main-content">Skip to main content</a>
    <h1>Ship mobile updates instantly to every user</h1>
    <svg><svg><text>Do not collect nested SVG text</text></svg><text>Do not collect outer SVG text</text></svg>
    <p>Translate the paragraph after a nested skipped SVG.</p>
    <script>if (current < total) console.log(current)</script>
    <p>Deploy fixes and features without waiting for app store review delays.</p>
  </body>
</html>`

const { parts, segments } = __translationWorkerTest.collectSegments(html)
const bodySegments = segments.filter((segment) => segment.inBody).map((segment) => segment.text)

assert(
  bodySegments.some((text) => text.includes('Skip to main content')),
  'Parser did not collect body text after a script with a less-than operator',
)
assert(
  bodySegments.some((text) => text.includes('Ship mobile updates instantly')),
  'Parser did not collect the body heading',
)
assert(
  bodySegments.every((text) => !text.includes('Do not collect')),
  'Parser collected text from a nested skipped SVG',
)
assert(
  bodySegments.some((text) => text.includes('paragraph after a nested skipped SVG')),
  'Parser did not resume body text after a nested skipped SVG',
)
assert(
  bodySegments.some((text) => text.includes('Deploy fixes and features')),
  'Parser did not collect the body paragraph after a skipped body script',
)

const translations = segments.map((segment) => (segment.inBody ? `FR: ${segment.text}` : segment.text))
const stats = __translationWorkerTest.bodyTranslationStats(segments, translations)
assert(stats.candidateCount > 0, 'Body translation validator found no body candidates')
assert(stats.changedCount > 0, 'Body translation validator did not detect changed body text')

const rendered = __translationWorkerTest.renderTranslatedHtml(parts, segments, translations)
assert(rendered.includes('FR: Ship mobile updates instantly to every user'), 'Renderer did not write translated body text')
assert(rendered.includes('current < total'), 'Renderer changed skipped script content')

const staleTocTranslated = `<!doctype html>
<html lang="de">
  <head>
    <title>App-Initialisierung</title>
    <script type="application/ld+json" id="seo-schema-graph">{"headline":"App-Initialisierung","inLanguage":"de"}</script>
    <script src="https://static.cloudflareinsights.com/beacon.min.js/v-stale" type="module"></script>
    <script src="/_astro/page.old1234.js"></script>
  </head>
  <body>
    <h1>App-Initialisierung Schritt für Schritt</h1>
    <script id="capgo-edge-language-selector-hash">(() => { /* keep worker script */ })();</script>
    <script type="module">
      document.addEventListener("DOMContentLoaded",()=>{const l=()=>{const e=document.querySelectorAll("h1,h2,h3");for(const c of e){const i=c.getAttribute("id");i&&document.querySelector(\`#\${i}-link\`)?.classList.remove("text-white")}history.replaceState(null,"",window.location.hash)}});
    </script>
    <p>Übersetzter Anleitungstext bleibt erhalten.</p>
  </body>
</html>`
const currentEnglish = `<!doctype html>
<html lang="en">
  <head>
    <title>App initialization</title>
    <script type="application/ld+json" id="seo-schema-graph">{"headline":"App initialization","inLanguage":"en"}</script>
    <script src="/_astro/extra.aaa111.js"></script>
    <script src="/_astro/page.new5678.js"></script>
  </head>
  <body>
    <h1>Capacitor app initialization step by step</h1>
    <script type="module">
      document.addEventListener("DOMContentLoaded",()=>{const r=t=>document.getElementById(\`\${t}-link\`);let l=window.location.hash,i;const d=t=>{t!==l&&(i&&clearTimeout(i),i=setTimeout(()=>{history.replaceState(null,"",t)},150))}});
    </script>
    <p>Keep the English source article body out of the localized page.</p>
  </body>
</html>`
const syncedFromEnglish = __translationWorkerTest.syncExecutableScriptsFromEnglish(staleTocTranslated, currentEnglish)
assert(syncedFromEnglish.includes('App-Initialisierung Schritt für Schritt'), 'Script sync wiped translated visible copy')
assert(syncedFromEnglish.includes('Übersetzter Anleitungstext bleibt erhalten.'), 'Script sync wiped translated body copy')
assert(syncedFromEnglish.includes('"headline":"App-Initialisierung"'), 'Script sync replaced locale-specific JSON-LD')
assert(syncedFromEnglish.includes('id="capgo-edge-language-selector-hash"'), 'Script sync dropped the worker-owned language selector script')
assert(syncedFromEnglish.includes('getElementById(`${t}-link`)'), 'Script sync did not copy the current English TOC helper')
assert(syncedFromEnglish.includes('setTimeout(') && syncedFromEnglish.includes('150'), 'Script sync did not copy the current English replaceState debounce')
assert(!syncedFromEnglish.includes('querySelector(`#${i}-link`)'), 'Script sync left the stale digit-leading TOC querySelector')
assert(syncedFromEnglish.includes('src="/_astro/page.new5678.js"'), 'Script sync did not replace the stale hashed English script src')
assert(!syncedFromEnglish.includes('src="/_astro/page.old1234.js"'), 'Script sync left the stale hashed English script src')
assert(syncedFromEnglish.includes('https://static.cloudflareinsights.com/beacon.min.js/v-stale'), 'Script sync removed an unmatched third-party script from the translated page')
assert(syncedFromEnglish.includes('src="/_astro/extra.aaa111.js"'), 'Script sync dropped a newly added English script')
const syncedHead = syncedFromEnglish.slice(0, syncedFromEnglish.indexOf('</head>'))
const syncedHeadSrcs = [...syncedHead.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((match) => match[1])
const extraHeadIndex = syncedHeadSrcs.indexOf('/_astro/extra.aaa111.js')
const pageHeadIndex = syncedHeadSrcs.indexOf('/_astro/page.new5678.js')
assert(extraHeadIndex >= 0 && pageHeadIndex === extraHeadIndex + 1, 'Script sync did not insert the new English head script immediately before page.new5678.js')
assert(
  syncedFromEnglish.includes('https://static.cloudflareinsights.com/beacon.min.js/v-stale') && syncedFromEnglish.includes('src="/_astro/extra.aaa111.js"'),
  'Script sync replaced an unmatched third-party script with a newly added English script',
)
assert(!syncedFromEnglish.includes('Keep the English source article body'), 'Script sync leaked current English visible copy')

const extraTranslatedInline = __translationWorkerTest.syncExecutableScriptsFromEnglish(
  `<!doctype html><html lang="de"><body><h1>Bleibt Deutsch</h1><script>window.staleExtra=1</script></body></html>`,
  `<!doctype html><html lang="en"><body><h1>English only</h1></body></html>`,
)
assert(extraTranslatedInline.includes('Bleibt Deutsch'), 'Extra-inline fixture wiped translated copy')
assert(extraTranslatedInline.includes('window.staleExtra=1'), 'Script sync removed an unmatched translated inline script')

const extraEnglishInline = __translationWorkerTest.syncExecutableScriptsFromEnglish(
  `<!doctype html><html lang="de"><body><h1>Bleibt Deutsch</h1></body></html>`,
  `<!doctype html><html lang="en"><body><h1>English only</h1><script>window.capgoNewInline=1</script></body></html>`,
)
assert(extraEnglishInline.includes('Bleibt Deutsch'), 'Extra English inline fixture wiped translated copy')
assert(
  extraEnglishInline.includes('window.capgoNewInline=1') && extraEnglishInline.indexOf('window.capgoNewInline=1') < extraEnglishInline.indexOf('</body>'),
  'Script sync did not insert an unmatched English inline script before </body>',
)

const extraBeforeEnglishInline = __translationWorkerTest.syncExecutableScriptsFromEnglish(
  `<!doctype html><html lang="de"><body><h1>Bleibt Deutsch</h1><script>window.staleExtra=1</script><script type="module">document.querySelector(\`#\${i}-link\`)</script></body></html>`,
  `<!doctype html><html lang="en"><body><h1>English only</h1><script type="module">document.getElementById(\`\${t}-link\`)</script></body></html>`,
)
assert(extraBeforeEnglishInline.includes('Bleibt Deutsch'), 'Preceding inline fixture wiped translated copy')
assert(extraBeforeEnglishInline.includes('window.staleExtra=1'), 'Script sync replaced an unmatched translated inline that precedes the English TOC script')
assert(extraBeforeEnglishInline.includes('getElementById(`${t}-link`)'), 'Script sync did not pair the English TOC script past a preceding unmatched inline')
assert(!extraBeforeEnglishInline.includes('querySelector(`#${i}-link`)'), 'Script sync left the stale TOC script after a preceding unmatched inline')

const sameTypeExtraBeforeEnglishInline = __translationWorkerTest.syncExecutableScriptsFromEnglish(
  `<!doctype html><html lang="de"><body><h1>Bleibt Deutsch</h1><script>window.staleExtra=1</script><script>document.querySelector(\`#\${i}-link\`)</script></body></html>`,
  `<!doctype html><html lang="en"><body><h1>English only</h1><script>document.getElementById(\`\${t}-link\`)</script></body></html>`,
)
assert(sameTypeExtraBeforeEnglishInline.includes('window.staleExtra=1'), 'Same-type leftover pairing dropped the unmatched translated inline')
assert(sameTypeExtraBeforeEnglishInline.includes('getElementById(`${t}-link`)'), 'Same-type leftover pairing did not update the matching TOC script')
assert(!sameTypeExtraBeforeEnglishInline.includes('querySelector(`#${i}-link`)'), 'Same-type leftover pairing left the stale TOC script')

const titleSegmentIndex = segments.findIndex((segment) => segment.text.includes('Capgo - Live Updates for Capacitor Apps'))
assert(titleSegmentIndex >= 0, 'Parser did not collect the title segment')
const emptyTitleTranslations = segments.map((segment, index) => (index === titleSegmentIndex ? '' : segment.text))
const renderedEmptyTitleFallback = __translationWorkerTest.renderTranslatedHtml(parts, segments, emptyTitleTranslations)
assert(
  renderedEmptyTitleFallback.includes('<title>Capgo - Live Updates for Capacitor Apps</title>'),
  'Renderer did not preserve the source title when a translated title was empty',
)

const [plainPayroll, encodedPayroll, pickup] = __translationWorkerTest.resolveTranslationContexts(['Payroll & time', 'Payroll &amp; time', 'Pickup'])
assert(plainPayroll?.includes('working hours') && encodedPayroll === plainPayroll, 'Encoded payroll subtitle lost its translator context')
assert(pickup?.includes('food order'), 'Pickup subtitle lost its restaurant context')

const aboutContext = __translationWorkerTest.resolveTranslationContexts(['About'])[0]
assert(typeof aboutContext === 'string' && aboutContext.includes('navigation'), 'Missing translation context for About')
const pricingContext = __translationWorkerTest.resolveTranslationContexts(['Pricing'])[0]
assert(typeof pricingContext === 'string' && pricingContext.toLowerCase().includes('pricing'), 'Missing translation context for Pricing')
const updatesContext = __translationWorkerTest.resolveTranslationContexts(['Updates'])[0]
assert(typeof updatesContext === 'string' && updatesContext.includes('updates_by_month'), 'HTML-split Updates segment did not keep parent pricing calculator context')
const supportContext = __translationWorkerTest.resolveTranslationContexts(['Support'])[0]
assert(
  typeof supportContext === 'string' &&
    supportContext.includes('support') &&
    supportContext.includes('compare_row_support') &&
    supportContext.includes('support_title') &&
    supportContext.includes('solutions_ionic_enterprise_plugins_support_label'),
  'Duplicate Support text dropped one of its contexts',
)
const emptySuffixContext = __translationWorkerTest.resolveTranslationContexts(['1 build hour'])[0]
assert(typeof emptySuffixContext === 'string' && emptySuffixContext.includes('native_build_builder_build_hour'), 'Empty placeholder suffix did not resolve build-hour context')
assert(
  __translationWorkerTest.TRANSLATION_MEMORY_VERSION === '2026-10-25-style-guides-v4',
  'Pricing refund refresh must not bump translation memory site-wide',
)
assert(__translationWorkerTest.TRANSLATION_RENDER_VERSION?.includes('pricing-refund-copy-v1'), 'Render version was not bumped for pricing refund copy refresh')
const refundStyleGuide = translationStyleGuide('Indonesian')
assert(refundStyleGuide.includes('case-by-case'), 'Generic style guide must match /return/ refund discretion')
assert(refundStyleGuide.includes('at least 14 full days'), 'Generic style guide must match /return/ trial wording')
assert(refundStyleGuide.includes('Garansi uang kembali'), 'Generic style guide must ban Indonesian money-back marketing phrase')
assert(
  !__translationWorkerTest.isUsableTranslatedSegment(
    '14-day free trial ($0 today)',
    'Uji coba gratis 14 hari dengan Garansi uang kembali',
    'id',
  ),
  'Cached refund-guarantee marketing segments must not be reused',
)
assert(
  __translationWorkerTest.isUsableTranslatedSegment(
    'Paid subscription fees are non-refundable except where required by law.',
    'No se garantiza la devolución del dinero.',
    'es',
  ),
  'Policy segments must not be rejected for refund wording when the English source is not trial marketing',
)
assert(
  __translationWorkerTest.isUsableTranslatedSegment('Guaranteed Response', 'Antwort garantiert', 'de'),
  'Non-refund guarantee copy must stay usable',
)
assert(
  !__translationWorkerTest.isUsableTranslatedSegment(
    'Deploy Capgo in minutes',
    'Prueba gratis de 14 días con garantía de devolución',
    'es',
  ),
  'Forbidden guarantee copy must not be reused from memory when English source is outside the trial heuristic',
)

const keyedSchema = __translationWorkerTest.translationBatchJsonSchema(2) as { properties: { translations: { required: string[] } } }
assert(keyedSchema.properties.translations.required.join(',') === 't0,t1', 'Batch schema did not require one translation per item id')
assert(__translationWorkerTest.parseKeyedTranslations('{"translations":{"t1":"Deux","t0":"Un"}}', 2)?.join('|') === 'Un|Deux', 'Keyed translations were not mapped back by item id')
assert(__translationWorkerTest.parseKeyedTranslations({ translations: ['Un', 'Deux'] }, 2)?.join('|') === 'Un|Deux', 'Legacy array translations stopped parsing')
assert(__translationWorkerTest.parseKeyedTranslations('{"translations":{"t0":"Un"}}', 2) === null, 'A keyed response missing an item id was accepted')
const strayPlaceholder = __translationWorkerTest.protectTranslationTokens('zipping 16 files').restoreOrSource('npx @__CAPGO_KEEP_0__/cli bundle upload')
assert(strayPlaceholder.text === 'zipping 16 files' && strayPlaceholder.missingTokens.length === 1, 'A stray placeholder reached the page')
// A segment with its own placeholder that also receives another segment's index.
const ownedPlaceholder = __translationWorkerTest.protectTranslationTokens('Deploy with Capgo')
assert(ownedPlaceholder.text.includes('__CAPGO_KEEP_0__'), 'Capgo was not protected in the fixture')
const crossSegment = ownedPlaceholder.restoreOrSource('Déployer avec __CAPGO_KEEP_0__ __CAPGO_KEEP_1__')
assert(crossSegment.text === 'Deploy with Capgo' && crossSegment.missingTokens.join() === 'stray placeholder', 'A placeholder from another segment reached the page')
assert(!__translationWorkerTest.shouldBypassTranslation('/fr/capgo-cli/'), 'The Capgo CLI product page skipped translation')
assert(__translationWorkerTest.shouldBypassTranslation('/fr/capgo-feature-image.webp'), 'A Capgo image was sent through translation')
assert(__translationWorkerTest.shouldBypassTranslation('/fr/speculation-rules.json'), 'The speculation rules file would be translated if the early route disappeared')
assert(__translationWorkerTest.isSpeedBrainRulesPath('/fr/speculation-rules.json'), 'French speculation rules path was not recognized')
assert(__translationWorkerTest.isSpeedBrainRulesPath('/de/speculation-rules.json'), 'German speculation rules path was not recognized')
assert(!__translationWorkerTest.isSpeedBrainRulesPath('/speculation-rules.json'), 'An unlocalized speculation rules path was treated as a worker route')
assert(!__translationWorkerTest.isSpeedBrainRulesPath('/fr/pricing/'), 'A translated page was treated as the speculation rules file')
assert(isGonePath('/de/blog/minimum-viable-product-example/'), 'Localized retired blog URL was not marked gone')
assert(!isGonePath('/de/blog/capacitor-comprehensive-guide/'), 'Active localized blog URL was marked gone')

const goneShellHtml = '<html lang="en"><head><title>Gone</title><link rel="canonical" href="https://capgo.app/410/" /></head><body><p>Removed</p></body></html>'
const goneShellLocalized = __translationWorkerTest.rewriteMetadataAndLinks(goneShellHtml, new URL('https://capgo.app/fr/blog/minimum-viable-product-example/'), 'fr', {
  preserveDocumentLanguage: true,
})
assert(/<html\b[^>]*\blang="en"/.test(goneShellLocalized), 'Branded gone shell document language was rewritten without translating content')
assert(
  /<link\b[^>]*\brel="canonical"[^>]*\bhref="https:\/\/capgo\.app\/fr\/blog\/minimum-viable-product-example\/"/.test(goneShellLocalized),
  'Branded gone shell canonical was not localized',
)
const goneShellDefaultLang = __translationWorkerTest.rewriteMetadataAndLinks(goneShellHtml, new URL('https://capgo.app/fr/blog/minimum-viable-product-example/'), 'fr')
assert(/<html\b[^>]*\blang="fr"/.test(goneShellDefaultLang), 'Translated pages should still rewrite document language by default')

const speedBrainRules = await worker.fetch(new Request('https://capgo.app/fr/speculation-rules.json'), {} as any)
assert(speedBrainRules.status === 200, 'Speculation rules route did not return 200')
assert(speedBrainRules.headers.get('Content-Type') === 'application/speculationrules+json; charset=utf-8', 'Speculation rules route used a content type Chrome will reject')
assert((await speedBrainRules.text()) === '{}', 'Speculation rules route did not return an empty ruleset')
const speedBrainRulesHead = await worker.fetch(new Request('https://capgo.app/ja/speculation-rules.json', { method: 'HEAD' }), {} as any)
assert(speedBrainRulesHead.status === 200, 'Speculation rules HEAD did not return 200')
assert((await speedBrainRulesHead.text()) === '', 'Speculation rules HEAD included a body')
const speedBrainRulesPost = await worker.fetch(new Request('https://capgo.app/fr/speculation-rules.json', { method: 'POST' }), {} as any)
assert(speedBrainRulesPost.status === 405, 'Speculation rules POST was not rejected')

const speedBrainHtml = __translationWorkerTest.withResponseHeaders(
  new Response('<html></html>', {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Speculation-Rules': '"/cdn-cgi/speculation"',
    },
  }),
  'HIT',
  'fr',
  false,
)
assert(speedBrainHtml.headers.get('Speculation-Rules') === '"/fr/speculation-rules.json"', 'Translated HTML kept Cloudflare Speed Brain speculation rules')
const speedBrainJson = __translationWorkerTest.withResponseHeaders(
  new Response('{"ok":true}', {
    headers: {
      'Content-Type': 'application/json',
      'Speculation-Rules': '"/cdn-cgi/speculation"',
    },
  }),
  'HIT',
  'fr',
  false,
)
assert(speedBrainJson.headers.get('Speculation-Rules') === null, 'A non-HTML response kept speculation rules')
const packageName = __translationWorkerTest.protectTranslationTokens('Install @capgo/capacitor-updater first')
assert(packageName.text === 'Install __CAPGO_KEEP_0__ first', 'An npm package name was split into several placeholders')
assert(
  packageName.restoreOrSource('Installez ____CAPGO_KEEP_0__ ici').text === 'Installez @capgo/capacitor-updater ici',
  'Extra underscores around a placeholder leaked into the page',
)
assert(__translationWorkerTest.protectTranslationTokens('capgo bundle upload').text === '__CAPGO_KEEP_0__', 'A Capgo CLI command was sent for translation')
for (const command of [
  'capgo build init --platform ios',
  'capgo build request --platform ios|android --output-upload',
  'npx @capgo/cli@latest bundle upload --channel production --fail-on-incompatible',
  'bunx @capgo/cli@latest build init --platform ios|android',
  'npx @capgo/cli@latest notifications setup',
  'npx @capgo/cli@latest mcp',
]) {
  assert(__translationWorkerTest.protectTranslationTokens(command).text === '__CAPGO_KEEP_0__', `CLI command not kept whole: ${command}`)
}
assert(
  __translationWorkerTest.protectTranslationTokens('Run capgo build init to create your certificates.').text === 'Run __CAPGO_KEEP_0__ to create your certificates.',
  'A CLI command in prose was not kept whole, or swallowed the prose after it',
)
assert(
  __translationWorkerTest.protectTranslationTokens('Ship with Capgo app today').text === 'Ship with __CAPGO_KEEP_0__ app today',
  'Capitalised prose was treated as a CLI command',
)
assert(__translationWorkerTest.translationStyleGuide('French').includes('channel -> canal'), 'French prompt lost its glossary')
assert(!__translationWorkerTest.translationStyleGuide('German').includes('channel -> canal'), 'French glossary leaked into another language')
assert(
  __translationWorkerTest.aiRequestOptions('@cf/deepseek-ai/deepseek-v4.1-flash-1017').reasoning_effort === 'none',
  'Thinking was not disabled for DeepSeek translation requests',
)
assert(
  __translationWorkerTest.aiRequestOptions('@cf/qwen/qwen3.8-27b').chat_template_kwargs?.enable_thinking === false,
  'Thinking was not disabled for Qwen 3.8 translation drafts',
)
assert(!('chat_template_kwargs' in __translationWorkerTest.aiRequestOptions('@cf/meta/llama-3.1-8b-instruct-fast')), 'Thinking options were sent to a non-reasoning model')

assert(__translationWorkerTest.translationWordCount('Ship mobile updates instantly') === 4, 'Word count did not count a short English headline')
assert(__translationWorkerTest.translationWordCount('Évitez l\u2019attente de l\u2019App Store.') === 5, 'Word count did not count elided French words')
assert(
  __translationWorkerTest.translationWordCount(
    'Deploy fixes and features without waiting for app store review delays while keeping your release pipeline fast and reliable for every user across all platforms.',
  ) > 24,
  'Word count fixture did not exceed the short-copy enforcement ceiling',
)

assert(
  __translationWorkerTest.translationWordCountViolation('Ship mobile updates instantly', 'Déployez des mises à jour mobiles instantanément aux utilisateurs partout', 'French'),
  'Word count guard did not reject an overlong French headline translation',
)
assert(
  !__translationWorkerTest.translationWordCountViolation('Ship mobile updates instantly', 'Déployez des mises à jour mobiles', 'French'),
  'Word count guard flagged a French headline within the ±3 word window',
)
assert(
  !__translationWorkerTest.translationWordCountViolation(
    'Deploy fixes and features without waiting for app store review delays while keeping your release pipeline fast and reliable for every user across all platforms.',
    'Déployez des correctifs et des fonctionnalités sans attendre les délais de révision de l\u2019App Store tout en gardant votre pipeline de publication rapide et fiable pour chaque utilisateur dans toutes les plateformes.',
    'French',
  ),
  'Word count guard should not apply to long body copy',
)
assert(
  !__translationWorkerTest.translationWordCountViolation('Ship mobile updates instantly', '全デバイスへ安全に配信', 'Japanese'),
  'Word count guard should not apply to compact CJK targets',
)
assert(
  __translationWorkerTest.guardTranslationLength('Ship mobile updates instantly', 'Déployez des mises à jour mobiles', 'French') === 'Déployez des mises à jour mobiles',
  'Length guard keeps valid short headline translations instead of falling back to English',
)
assert(
  __translationWorkerTest.guardTranslationLength('Ship mobile updates instantly', 'Déployez des mises à jour mobiles instantanément aux utilisateurs partout', 'French') ===
    'Déployez des mises à jour mobiles instantanément aux utilisateurs partout',
  'Length guard defers overlong short UI copy to word-count enforcement',
)
assert(
  __translationWorkerTest.translationWordCountViolation('Ship mobile updates instantly', 'Déployez des mises à jour mobiles instantanément aux utilisateurs partout', 'French'),
  'Word count guard still rejects overlong short UI copy',
)
assert(
  !__translationWorkerTest.translationLengthViolation('Ship updates instantly', 'Envía actualizaciones al instante', 'Spanish'),
  'Character length guard rejected valid short Spanish headline translation used by deploy probe',
)
assert(
  __translationWorkerTest.pickShortestWordCountCandidate('Ship mobile updates instantly', [
    'Déployez des mises à jour mobiles instantanément aux utilisateurs partout',
    'Déployez des mises à jour mobiles',
    'Déployez des mises à jour mobiles instantanément',
  ]) === 'Déployez des mises à jour mobiles',
  'Shortest word-count candidate was not selected after retries',
)
assert(
  __translationWorkerTest.applyFrenchArticleElision('Évitez la attente. Livrez la correction.') === 'Évitez l\u2019attente. Livrez la correction.',
  'French elision did not fix "la attente"',
)
assert(
  __translationWorkerTest.applyFrenchArticleElision('Évitez la attente de l\u2019App Store.') === 'Évitez l\u2019attente de l\u2019App Store.',
  'French elision did not fix subtitle "la attente"',
)
assert(
  __translationWorkerTest.applyFrenchArticleElision('la haute disponibilité et le héros') === 'la haute disponibilité et le héros',
  'French elision must not touch aspirate-h words',
)
assert(__translationWorkerTest.polishTranslatedText('French', 'Évitez la attente.') === 'Évitez l\u2019attente.', 'French polish path did not apply article elision')
assert(__translationWorkerTest.polishTranslatedText('Spanish', 'Évitez la attente.') === 'Évitez la attente.', 'Non-French polish path should leave text unchanged')
const heroHeadlineContext = __translationWorkerTest.resolveTranslationContexts(['Capacitor Live Updates (OTA)'])[0]
assert(typeof heroHeadlineContext === 'string' && heroHeadlineContext.toLowerCase().includes('capacitor'), 'Missing marketing context override for live update hero headline')

const noTranslateHtml = `<!doctype html>
<html lang="en">
  <body>
    <h1>Live Update delivery data</h1>
    <p>Translate this chrome copy.</p>
    <tbody translate="no"><tr><td>United States</td><td title="A long failure explanation that must stay intact">Download failure (46%)</td></tr></tbody>
    <div class="notranslate"><p>Keep metrics English</p></div>
    <p>Translate the trailing chrome too.</p>
  </body>
</html>`
const noTranslateParsed = __translationWorkerTest.collectSegments(noTranslateHtml)
const noTranslateBody = noTranslateParsed.segments.filter((segment) => segment.inBody).map((segment) => segment.text)
assert(
  noTranslateBody.some((text) => text.includes('Translate this chrome copy')),
  'Parser skipped normal body copy near translate=no',
)
assert(
  noTranslateBody.some((text) => text.includes('Translate the trailing chrome too')),
  'Parser did not resume after translate=no',
)
assert(
  noTranslateBody.every((text) => !text.includes('United States') && !text.includes('Download failure') && !text.includes('Keep metrics English')),
  'Parser collected text from translate=no / notranslate regions',
)
assert(
  noTranslateParsed.parts.some((part) => typeof part === 'string' && part.includes('United States') && part.includes('Download failure (46%)')),
  'Parser did not preserve translate=no markup as raw HTML',
)
const noTranslateRaw = noTranslateParsed.parts.filter((part): part is string => typeof part === 'string').join('')
assert(
  noTranslateRaw.includes('class="notranslate"') && noTranslateRaw.includes('<p>Keep metrics English</p>') && noTranslateRaw.includes('</div>'),
  'Parser did not preserve notranslate fragment as raw HTML',
)

const pricingIntroduction = messages.pricing_prepaid_summary()
const pricingReassurance = messages.pricing_prepaid_no_subscription_required()
const pricingHtml = `<html><body><p><span>${pricingIntroduction}</span> <strong data-price-amount="5" data-price-format="currency" translate="no">$5</strong>. <span>${pricingReassurance}</span></p></body></html>`
const pricingParsed = __translationWorkerTest.collectSegments(pricingHtml)
const pricingSegments = pricingParsed.segments.filter((segment) => segment.inBody).map((segment) => segment.text)
assert(pricingSegments.includes(pricingIntroduction), 'Parser split the complete annual-budget introduction')
assert(pricingSegments.includes(pricingReassurance), 'Parser split the complete no-subscription reassurance')
assert(!pricingSegments.some((text) => text.includes('$5')), 'Parser should leave the currency amount for the currency renderer')
const pricingContexts = __translationWorkerTest.resolveTranslationContexts([pricingIntroduction, pricingReassurance])
assert(
  pricingContexts.every((context) => typeof context === 'string' && context.length > 0),
  'Pricing sentences must each match their translator context',
)
for (const [messageKey, expectedContext] of Object.entries(messageContextOverrides)) {
  const [actualContext] = __translationWorkerTest.resolveTranslationContexts([messages[messageKey]()])
  assert(actualContext?.includes(expectedContext), `Runtime translation lookup is missing the manual context for ${messageKey}`)
}
const pricingTranslated = __translationWorkerTest.renderTranslatedHtml(
  pricingParsed.parts,
  pricingParsed.segments,
  pricingParsed.segments.map((segment) => `FR: ${segment.text}`),
)
assert(pricingTranslated.includes(`FR: ${pricingIntroduction}`), 'Renderer dropped the complete translated annual-budget introduction')
assert(pricingTranslated.includes('translate="no">$5</strong>'), 'Renderer changed the independently formatted credit amount')

const skipAttrHtml = `<!doctype html><html><body><section translate="no" title="Metric region label"><p>99%</p></section></body></html>`
const skipAttrParsed = __translationWorkerTest.collectSegments(skipAttrHtml)
assert(
  !skipAttrParsed.segments.some((segment) => segment.mode === 'attribute' && segment.text.includes('Metric region label')),
  'Parser collected translatable attributes from translate=no element',
)

const unquotedSkipHtml = `<!doctype html><html><body><section translate=no class=notranslate><p>Keep KPI English</p></section><p>Translate this chrome.</p></body></html>`
const unquotedSkipParsed = __translationWorkerTest.collectSegments(unquotedSkipHtml)
const unquotedSkipBody = unquotedSkipParsed.segments.filter((segment) => segment.inBody).map((segment) => segment.text)
assert(
  unquotedSkipBody.some((text) => text.includes('Translate this chrome')),
  'Parser did not resume after unquoted translate=no',
)
assert(
  unquotedSkipBody.every((text) => !text.includes('Keep KPI English')),
  'Parser collected text from unquoted translate=no / notranslate regions',
)

assert(
  __translationWorkerTest.translationLengthViolation(
    'Deploy updates safely to every device',
    'Deploy updates safely to every device with detailed guidance for all supported environments and release channels',
  ),
  'Length guard did not flag an overlong translation',
)
assert(
  !__translationWorkerTest.translationLengthViolation('Deploy updates safely to every device', '全デバイスへ安全に配信', 'ja'),
  'Length guard flagged a valid shorter Japanese translation',
)
assert(
  !__translationWorkerTest.translationLengthViolation('Deploy updates safely to every device', '全デバイスへ安全に配信', 'Japanese'),
  'Length guard flagged a valid shorter Japanese translation for production language name',
)
assert(
  !__translationWorkerTest.translationLengthViolation('Deploy updates safely to every device', '모든 기기에 안전하게 배포', 'ko'),
  'Length guard flagged a valid shorter Korean translation',
)
assert(
  !__translationWorkerTest.translationLengthViolation('Deploy updates safely to every device', '모든 기기에 안전하게 배포', 'Korean'),
  'Length guard flagged a valid shorter Korean translation for production language name',
)

const quotedAttrFalsePositiveHtml = `<!doctype html><html><body><div data-note="translate=no"><p>Translate this paragraph.</p></div></body></html>`
const quotedAttrFalsePositiveParsed = __translationWorkerTest.collectSegments(quotedAttrFalsePositiveHtml)
assert(
  quotedAttrFalsePositiveParsed.segments.some((segment) => segment.inBody && segment.text.includes('Translate this paragraph')),
  'Parser skipped translatable text after translate=no substring inside quoted attribute value',
)

const unquotedHrefHtml = `<!doctype html><html><body><a href=/pricing/ tier>Plans</a></body></html>`
const unquotedHrefParsed = __translationWorkerTest.collectSegments(unquotedHrefHtml)
assert(
  unquotedHrefParsed.parts.some((part) => typeof part === 'string' && part.includes('href=/pricing/')),
  'Unquoted attribute scanner truncated / inside attribute values',
)

const unquotedTitleHtml = `<!doctype html><html><body><section title=Overview><p>99%</p></section></body></html>`
const unquotedTitleParsed = __translationWorkerTest.collectSegments(unquotedTitleHtml)
const unquotedTitleSegmentIndex = unquotedTitleParsed.segments.findIndex((segment) => segment.mode === 'attribute' && segment.text === 'Overview')
assert(unquotedTitleSegmentIndex >= 0, 'Parser did not collect unquoted translatable title attribute')
const unquotedTitleRendered = __translationWorkerTest.renderTranslatedHtml(
  unquotedTitleParsed.parts,
  unquotedTitleParsed.segments,
  unquotedTitleParsed.segments.map((segment, index) => (index === unquotedTitleSegmentIndex ? 'Vue d\u2019ensemble' : segment.text)),
)
assert(unquotedTitleRendered.includes('title="Vue d\u2019ensemble"'), 'Rendered translation of unquoted attribute must quote values containing spaces')
assert(
  __translationWorkerTest.guardTranslatedBatchLengths(
    ['Deploy updates safely to every device'],
    ['Deploy updates safely to every device with detailed guidance for all supported environments and release channels'],
  )[0] === 'Deploy updates safely to every device',
  'Batch length guard did not fall back to source for overlong translation',
)
assert(
  !__translationWorkerTest.translationLengthViolation('Deploy updates safely to every device', 'Déployez les mises à jour en toute sécurité'),
  'Length guard flagged a reasonably sized translation',
)

const localizedMeta = __translationWorkerTest.expandShortMetaDescriptions(
  '<head><meta name="description" content="短い説明"><meta property="og:description" content="短い説明"></head>',
  'ja',
)
const localizedDescription = /name="description" content="([^"]+)"/.exec(localizedMeta)?.[1] ?? ''
const localizedOgDescription = /property="og:description" content="([^"]+)"/.exec(localizedMeta)?.[1] ?? ''
assert(localizedDescription === '短い説明', 'Concise CJK descriptions must not receive unrelated English padding')
assert(localizedDescription.length <= 159, 'Localized meta description exceeded the SEO limit')
assert(localizedOgDescription === localizedDescription, 'Localized Open Graph description was not expanded consistently')
const localizedLinksHtml = __translationWorkerTest.rewriteMetadataAndLinks(
  `<!doctype html>
<html lang="en">
  <head>
    <link rel="canonical" href="https://capgo.app/pricing" />
    <meta property="og:url" content="https://capgo.app/pricing" />
  </head>
  <body>
    <a href="/pricing">Pricing</a>
    <a href="/es/pricing/">Spanish pricing</a>
    <a href="https://capgo.app/docs/">Docs</a>
    <a href="https://capgo.app/de/docs/">German docs</a>
    <a href="//capgo.app/plugins">Plugins</a>
    <a href="support-policy">Support policy</a>
    <a href="/docs/cli/">CLI docs</a>
    <a href="/docs/cli/cloud-build/ios/">Legacy iOS build docs</a>
    <a href="/docs/builder/ios/">iOS build docs</a>
    <a href="/#faq">FAQ</a>
    <a href="#local">Local anchor</a>
    <a href="https://github.com/Cap-go/capgo">GitHub</a>
    <a href="mailto:hello@capgo.app">Email</a>
    <a href="/images/logo.png">Logo</a>
    <form action="/register"></form>
  </body>
</html>`,
  new URL('https://capgo.app/fr/pricing?ref=nav'),
  'fr',
)
assert(localizedLinksHtml.includes('hreflang="en" href="https://capgo.app/pricing"'), 'Link rewrite changed the English hreflang alternate')
assert(localizedLinksHtml.includes('hreflang="fr" href="https://capgo.app/fr/pricing"'), 'Link rewrite changed the French hreflang alternate')
assert(localizedLinksHtml.includes('href="/fr/pricing/"'), 'Link rewrite did not localize root-relative internal links')
assert(localizedLinksHtml.includes('href="/es/pricing/"'), 'Link rewrite changed an already localized root-relative link')
assert(localizedLinksHtml.includes('href="https://capgo.app/de/docs/"'), 'Link rewrite changed an already localized absolute same-site link')
assert(localizedLinksHtml.includes('href="https://capgo.app/fr/docs/"'), 'Link rewrite did not localize absolute same-site links')
assert(localizedLinksHtml.includes('href="//capgo.app/fr/plugins/"'), 'Link rewrite did not localize protocol-relative same-site links')
assert(localizedLinksHtml.includes('href="/fr/support-policy/"'), 'Link rewrite did not localize relative internal links')
assert(localizedLinksHtml.includes('href="/fr/docs/cli/"'), 'Link rewrite did not keep CLI docs root links')
assert(localizedLinksHtml.includes('href="/fr/docs/builder/ios/"'), 'Link rewrite did not canonicalize legacy build docs links')
assert(!localizedLinksHtml.includes('href="/fr/docs/cli/cloud-build/'), 'Link rewrite left legacy cloud-build docs links')
assert(localizedLinksHtml.includes('href="/fr/#faq"'), 'Link rewrite did not localize root anchor links')

const pendingEnglishCanonicalHtml = __translationWorkerTest.rewriteMetadataForEnglishCanonical(
  `<!doctype html>
<html lang="en">
  <head>
    <link rel="canonical" href="https://capgo.app/fr/docs/" />
    <link rel="alternate" hreflang="fr" href="https://capgo.app/fr/docs/" />
    <link rel="alternate" hreflang="en" href="https://capgo.app/docs/" />
    <meta property="og:url" content="https://capgo.app/fr/docs/" />
  </head>
  <body><h1>Read our guides</h1></body>
</html>`,
  new URL('https://capgo.app/fr/docs/'),
)
assert(pendingEnglishCanonicalHtml.includes('rel="canonical" href="https://capgo.app/docs/"'), 'Pending English canonical rewrite did not point at the English URL')
assert(!pendingEnglishCanonicalHtml.includes('hreflang='), 'Pending English canonical rewrite must remove hreflang alternates')
assert(pendingEnglishCanonicalHtml.includes('property="og:url" content="https://capgo.app/docs/"'), 'Pending English canonical rewrite did not update og:url')
assert(localizedLinksHtml.includes('href="#local"'), 'Link rewrite changed same-page anchors')
assert(localizedLinksHtml.includes('href="https://github.com/Cap-go/capgo"'), 'Link rewrite changed an external URL')
assert(localizedLinksHtml.includes('href="mailto:hello@capgo.app"'), 'Link rewrite changed a mail link')
assert(localizedLinksHtml.includes('href="/images/logo.png"'), 'Link rewrite changed an asset URL')
assert(localizedLinksHtml.includes('action="/fr/register/"'), 'Link rewrite did not localize internal form actions')

function coordinatorRequest(body: unknown, path = '/enqueue'): Request {
  return new Request(`https://translation-coordinator${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

const stored = new Map<string, unknown>()
const queued: unknown[] = []
const priorityQueued: unknown[] = []
const coordinator = new TranslationCoordinator(
  {
    storage: {
      get: async (key: string) => stored.get(key),
      put: async (key: string, value: unknown) => {
        stored.set(key, value)
      },
      delete: async (key: string) => stored.delete(key),
    },
  },
  {
    TRANSLATION_QUEUE: {
      send: async (message: unknown) => {
        queued.push(message)
      },
    },
    TRANSLATION_PRIORITY_QUEUE: {
      send: async (message: unknown) => {
        priorityQueued.push(message)
      },
    },
  } as any,
)
const queueJob = {
  url: 'https://capgo.app/fr/',
  locale: 'fr',
  cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
  reason: 'miss',
}

let response = await coordinator.fetch(coordinatorRequest(queueJob))
assert(response.ok, 'Coordinator rejected initial queue job')
assert((await response.json()).queued === true, 'Coordinator did not enqueue the initial job')
response = await coordinator.fetch(coordinatorRequest(queueJob))
assert(response.ok, 'Coordinator rejected duplicate queue job')
{
  const body = (await response.json()) as { queued?: boolean; alreadyPending?: boolean }
  assert(body.queued === false && body.alreadyPending === true, 'Coordinator did not mark hashless duplicate miss as already pending')
}
assert(queued.length === 1, 'Coordinator sent duplicate normal queue messages')

response = await coordinator.fetch(coordinatorRequest({ ...queueJob, priority: true }))
assert(response.ok, 'Coordinator rejected priority promotion')
assert((await response.json()).queued === true, 'Coordinator did not promote a pending non-priority job')
assert(priorityQueued.length === 1, 'Coordinator did not send the promoted job to the priority queue')

const sourceHash = 'a'.repeat(64)
response = await coordinator.fetch(coordinatorRequest({ ...queueJob, priority: true, sourceHash }))
assert(response.ok, 'Coordinator rejected source-specific refresh')
assert((await response.json()).queued === true, 'Coordinator dropped a source-specific refresh behind an older pending job')
assert(priorityQueued.length === 2, 'Coordinator did not queue the source-specific refresh')

response = await coordinator.fetch(coordinatorRequest({ ...queueJob, priority: true, sourceHash }))
assert(response.ok, 'Coordinator rejected duplicate source-specific refresh while pending')
{
  const body = (await response.json()) as { queued?: boolean; alreadyPending?: boolean }
  assert(body.queued === false && body.alreadyPending === true, 'Coordinator did not mark same-hash refresh as already pending')
}
assert(priorityQueued.length === 2, 'Already-pending source hash must not enqueue another queue message')

response = await coordinator.fetch(coordinatorRequest(queueJob, '/complete'))
assert(response.ok, 'Coordinator rejected completion for older pending job')
assert((await response.json()).cleared === false, 'An obsolete job cleared a newer job')

response = await coordinator.fetch(coordinatorRequest({ ...queueJob, priority: true, sourceHash }))
assert(response.ok, 'Coordinator rejected duplicate source-specific refresh')
assert((await response.json()).queued === false, 'Coordinator enqueued a duplicate source-specific refresh after older job completion')
assert(priorityQueued.length === 2, 'Coordinator sent duplicate source-specific refresh messages')

// Queue ownership survives delayed consumption and prevents obsolete writers.
const currentJob = priorityQueued[1] as Record<string, unknown>
const oldJob = queued[0] as Record<string, unknown>
assert(typeof currentJob.jobId === 'string', 'New queue messages need an ownership id')
response = await coordinator.fetch(coordinatorRequest({ ...oldJob, attemptId: 'old' }, '/claim'))
assert((await response.json()).claimed === false, 'Superseded job claimed the page')
const realNow = Date.now
try {
  Date.now = () => realNow() + 24 * 60 * 60 * 1000
  response = await coordinator.fetch(coordinatorRequest({ ...queueJob, sourceHash, priority: true }))
  assert((await response.json()).queued === false, 'Delayed queue job lost its deduplication after one day')
} finally {
  Date.now = realNow
}
const ownedJob = { ...currentJob, attemptId: 'first' }
response = await coordinator.fetch(coordinatorRequest(ownedJob, '/claim'))
assert((await response.json()).claimed === true, 'Current job could not claim the page')
response = await coordinator.fetch(coordinatorRequest({ ...currentJob, attemptId: 'duplicate' }, '/claim'))
assert((await response.json()).busy === true, 'Duplicate delivery acquired an active writer lease')
response = await coordinator.fetch(coordinatorRequest({ ...queueJob, sourceHash: 'new-source', priority: true }))
assert((await response.json()).queued === false, 'Source update superseded an active writer')
response = await coordinator.fetch(coordinatorRequest({ ...currentJob, attemptId: 'wrong-owner' }, '/complete'))
assert((await response.json()).cleared === false, 'A different attempt cleared the active writer')
response = await coordinator.fetch(coordinatorRequest(ownedJob, '/release'))
assert((await response.json()).cleared === true, 'Failed attempt could not release its writer lease')
const retryJob = { ...currentJob, attemptId: 'retry' }
response = await coordinator.fetch(coordinatorRequest(retryJob, '/claim'))
assert((await response.json()).claimed === true, 'Retry could not reclaim a released job')
response = await coordinator.fetch(coordinatorRequest({ ...retryJob, reason: 'continue', sourceHash: 'new-source' }, '/continue'))
assert((await response.json()).queued === true, 'Continuation was not queued')
const continuedJob = { ...(priorityQueued[2] as Record<string, unknown>), attemptId: 'continuation' }
assert(continuedJob.jobId !== currentJob.jobId, 'Continuation reused an obsolete ownership id')
response = await coordinator.fetch(coordinatorRequest(retryJob, '/complete'))
assert((await response.json()).cleared === false, 'Older completion cleared the continuation')
response = await coordinator.fetch(coordinatorRequest(continuedJob, '/claim'))
assert((await response.json()).claimed === true, 'Continuation could not claim its job')
response = await coordinator.fetch(coordinatorRequest(continuedJob, '/complete'))
assert((await response.json()).cleared === true, 'Continuation could not complete')
response = await coordinator.fetch(coordinatorRequest(queueJob, '/claim'))
assert((await response.json()).claimed === false, 'Legacy duplicate revived completed work')
assert(priorityQueued.length === 3, 'Legacy duplicate created more work after completion')

// Simultaneous requests must stay serialized even while queue.send awaits I/O.
const racingStore = new Map<string, unknown>()
let racingSends = 0
let failSend = true
const racingCoordinator = new TranslationCoordinator(
  {
    storage: {
      get: async (key: string) => racingStore.get(key),
      put: async (key: string, value: unknown) => {
        racingStore.set(key, value)
      },
      delete: async (key: string) => racingStore.delete(key),
    },
  },
  {
    TRANSLATION_QUEUE: {
      send: async () => {
        await Promise.resolve()
        if (failSend) throw new Error('Expected queue send failure')
        racingSends++
      },
    },
  } as any,
)
await racingCoordinator.fetch(coordinatorRequest(queueJob)).then(
  () => {
    throw new Error('Expected send failure')
  },
  () => {},
)
assert(!racingStore.has('pending'), 'Failed enqueue left a four-day deduplication lock')
failSend = false
await Promise.all(Array.from({ length: 10 }, () => racingCoordinator.fetch(coordinatorRequest(queueJob))))
assert(racingSends === 1, 'Concurrent requests sent duplicate queue jobs')

const repairedMetadata = __translationWorkerTest.repairCachedSeoMetadata(
  '<html><head><meta property="og:locale" content="en_US"><meta name="description" content="日本語の説明 - Manage updates in realtime for your capacitor app without store hassle"></head><body>本文</body></html>',
  'ja',
)
assert(repairedMetadata.includes('content="ja_JP"'), 'Cached OG locale was not repaired')
assert(!repairedMetadata.includes('Manage updates'), 'Cached English description padding survived')
assert(repairedMetadata.includes('<body>本文</body>'), 'SEO repair changed visible page content')
const spacedPadding = __translationWorkerTest.repairCachedSeoMetadata(
  '<html><head><meta name="description" content="日本語の説明。 Capgo helps Capacitor teams ship live updates, automate rollbacks, manage channels..."><meta property="og:description" content="한국어 설명. Capgo helps Capacitor teams ship live updates, au..."><meta name="twitter:description" content="日本語の説明。 — Manage updates in realtime for your capacitor app without store hassle"></head><body>本文</body></html>',
  'ja',
)
assert(!spacedPadding.includes('Capgo helps') && !spacedPadding.includes('Manage updates'), 'Old space-separated or dash-separated filler survived')
assert(spacedPadding.includes('content="日本語の説明。"') && spacedPadding.includes('content="한국어 설명."'), 'Removing filler damaged the translated description')
assert(spacedPadding.includes('<body>本文</body>'), 'Space-separated filler repair changed visible content')

let limitedCalls = 0
try {
  await __translationWorkerTest.translateBatchWithMemory(
    {
      AI: {
        run: async () => {
          limitedCalls++
          throw new Error('429 Too many requests')
        },
      },
      TRANSLATION_STORE: { get: async () => null, put: async () => {} },
    } as any,
    'fr',
    ['Unique rate limit regression text'],
    '/queue-test/',
  )
  throw new Error('Rate limiting should defer the job')
} catch (error) {
  assert(__translationWorkerTest.isRateLimitError(error), 'Rate limit was swallowed by a fallback')
}
assert(limitedCalls === 1, 'Rate limit caused immediate batch or single-text retries')
assert(__translationWorkerTest.translationRetryDelay(new Error('429'), 1) >= 120, 'Rate limit needs a longer initial delay')
assert(__translationWorkerTest.translationRetryDelay(new Error('429'), 4) >= 960, 'Rate limit backoff did not grow with attempts')

let reviewCalls = 0
try {
  await __translationWorkerTest.translateBatchWithMemory(
    {
      TRANSLATION_REVIEW_MODEL: '@cf/deepseek-ai/deepseek-v4.1-flash-1017',
      AI: {
        run: async () => {
          reviewCalls++
          if (reviewCalls === 2) throw new Error('429 review rate limit')
          return { response: JSON.stringify({ translations: { t0: 'Traduction de test unique' } }) }
        },
      },
      TRANSLATION_STORE: { get: async () => null, put: async () => {} },
    } as any,
    'fr',
    ['Unique reviewer regression text'],
    '/review-queue-test/',
  )
  throw new Error('Reviewer rate limiting should defer the job')
} catch (error) {
  assert(__translationWorkerTest.isRateLimitError(error), 'Reviewer rate limit was swallowed')
}
assert(reviewCalls === 2, 'Reviewer throttling continued making AI calls')

const originalCaches = Object.getOwnPropertyDescriptor(globalThis, 'caches')
const cacheEntries = new Map<string, Response>()
const cacheKey = (key: RequestInfo | URL): string => {
  if (typeof key === 'string') return key
  if (key instanceof URL) return key.toString()
  return key.url
}

Object.defineProperty(globalThis, 'caches', {
  configurable: true,
  value: {
    default: {
      match: async (key: RequestInfo | URL) => cacheEntries.get(cacheKey(key))?.clone(),
      put: async (key: RequestInfo | URL, response: Response) => {
        cacheEntries.set(cacheKey(key), response.clone())
      },
      delete: async (key: RequestInfo | URL) => cacheEntries.delete(cacheKey(key)),
    },
  },
})

try {
  const storedTranslations = new Map<string, string>()
  const translationJobs: Array<Record<string, unknown>> = []
  let sourceHtml = '<!doctype html><html lang="en"><head><title>Docs title</title></head><body><main><h1>Read our guides</h1><p>About</p></main></body></html>'
  let capturedAiPayload: {
    pagePath?: string
    texts?: string[]
    text?: string
    items?: Array<{ text: string; context?: string }>
  } | null = null
  const env = {
    AI: {
      run: async (_model: string, input: { messages: Array<{ content: string }> }) => {
        const lastMessage = input.messages[input.messages.length - 1]
        const payload = JSON.parse(lastMessage?.content ?? '{}') as {
          pagePath?: string
          texts?: string[]
          text?: string
          items?: Array<{ id?: string; text: string; context?: string }>
        }
        capturedAiPayload = payload
        assert(!payload.texts, 'Translation AI request still used legacy texts[] payload')

        const translateText = (text: string) => {
          if (text.includes('Read our guides')) return 'Leggi le guide'
          if (text.includes('Docs title')) return 'Titolo doc'
          if (text === 'About') return 'Chi siamo'
          if (text.includes('App initialization step by step guide')) return 'App-Initialisierung Schritt-für-Schritt-Anleitung'
          if (text.includes('Learn how to initialize an app step by step')) {
            return 'Neue deutsche Meta-Beschreibung fuer den Initialisierungsworkflow.'
          }
          return 'IT ' + text
        }

        if (typeof payload.text === 'string') {
          return { response: translateText(payload.text) }
        }

        assert(Array.isArray(payload.items), 'Translation AI request did not send items[] with context support')
        assert(typeof payload.pagePath === 'string' && payload.pagePath.length > 0, 'Translation AI request missed pagePath')

        const aboutItem = payload.items.find((item) => item.text === 'About')
        if (aboutItem) {
          assert(typeof aboutItem.context === 'string' && aboutItem.context.includes('navigation'), 'About item missed translator context')
        }

        assert(
          payload.items.every((item) => typeof item.id === 'string'),
          'Translation AI request did not send item ids',
        )
        return {
          response: JSON.stringify({
            translations: Object.fromEntries(payload.items.map((item) => [item.id, translateText(item.text)])),
          }),
        }
      },
    },
    WEB: {
      fetch: async () => {
        throw new Error('The docs request unexpectedly used the web origin')
      },
    },
    DOCS: {
      fetch: async () => new Response(sourceHtml, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
    },
    TRANSLATION_QUEUE: {
      send: async (job: Record<string, unknown>) => {
        translationJobs.push(job)
      },
    },
    TRANSLATION_STORE: {
      get: (key: string) => {
        const value = storedTranslations.get(key)
        return Promise.resolve(value === undefined ? null : { etag: 'version-a', text: () => Promise.resolve(value) })
      },
      put: async (key: string, value: string) => {
        storedTranslations.set(key, value)
      },
      delete: async (key: string) => {
        storedTranslations.delete(key)
      },
    },
  }
  const crawlerRequest = new Request('https://capgo.app/fr/docs/', {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    },
  })
  const crawlerPendingResponse = await worker.fetch(crawlerRequest, env as any)
  const crawlerPendingHtml = await crawlerPendingResponse.text()

  assert(crawlerPendingResponse.status === 200, 'A crawler translation cache miss must not return a temporary 503')
  assert(crawlerPendingResponse.headers.get('Retry-After') === null, 'A crawler translation cache miss must not advertise Retry-After')
  assert(
    crawlerPendingResponse.headers.get('X-Capgo-Translation-Fallback') === 'temporary-english-canonical',
    'A crawler translation cache miss did not report the English canonical fallback',
  )
  assert(crawlerPendingHtml.includes('Read our guides'), 'A crawler translation cache miss did not keep English source content available')
  assert(crawlerPendingHtml.includes('rel="canonical" href="https://capgo.app/docs/"'), 'A crawler translation cache miss did not point canonical at the English URL')
  assert(!crawlerPendingHtml.includes('hreflang="fr"'), 'A crawler translation cache miss must not self-claim the localized hreflang')
  assert(translationJobs.length === 1, 'A crawler translation cache miss did not enqueue the localized document')

  const request = new Request('https://capgo.app/it/docs/')
  const pendingResponse = await worker.fetch(request, env as any)
  const pendingHtml = await pendingResponse.text()

  assert(pendingResponse.status === 200, 'A translation cache miss must not return a temporary 503')
  assert(pendingResponse.headers.get('Location') === null, 'A translation cache miss redirected visitors away from the localized URL')
  assert(pendingResponse.headers.get('Retry-After') === null, 'A translation cache miss must not advertise Retry-After')
  assert(pendingResponse.headers.get('X-Capgo-Translation-Cache') === 'MISS', 'A translation cache miss did not report its cache state')
  assert(pendingResponse.headers.get('Speculation-Rules') === '"/it/speculation-rules.json"', 'A translated HTML response did not opt out of Cloudflare Speed Brain')
  assert(pendingResponse.headers.get('X-Capgo-Translation-Fallback') === 'temporary-english-canonical', 'A translation cache miss did not report the English canonical fallback')
  assert(pendingHtml.includes('Read our guides'), 'A translation cache miss did not keep the source document available while it is translated')
  assert(pendingHtml.includes('rel="canonical" href="https://capgo.app/docs/"'), 'A translation cache miss did not point canonical at the English URL')
  assert(translationJobs.length === 2, 'A translation cache miss did not enqueue the localized document')
  assert(translationJobs[1]?.url === 'https://capgo.app/it/docs/', 'The cache-miss job lost the localized URL')
  assert(translationJobs[1]?.locale === 'it', 'The cache-miss job lost the requested locale')
  assert(translationJobs[1]?.reason === 'miss', 'The cache-miss job did not identify the cache-miss reason')

  const pendingHeadResponse = await worker.fetch(new Request(request.url, { method: 'HEAD' }), env as any)
  assert(pendingHeadResponse.status === 200, 'A HEAD translation cache miss did not match the GET temporary response')
  assert(pendingHeadResponse.headers.get('Location') === null, 'A HEAD translation cache miss redirected visitors away from the localized URL')
  assert(pendingHeadResponse.headers.get('Retry-After') === null, 'A HEAD translation cache miss must not advertise Retry-After')
  assert((await pendingHeadResponse.text()) === '', 'A HEAD translation cache miss returned a response body')
  assert(translationJobs.length === 2, 'A HEAD translation cache miss enqueued a duplicate localized document')

  await worker.queue({ messages: [{ body: translationJobs[1] as any }] }, env as any)
  assert(capturedAiPayload !== null, 'Translation AI mock never received a request payload')
  assert(Array.isArray(capturedAiPayload.items), 'Queued translation did not send items[]')
  assert(capturedAiPayload.pagePath === '/it/docs/', 'Queued translation used the wrong pagePath')
  const aboutItem = capturedAiPayload.items?.find((item) => item.text === 'About')
  assert(aboutItem?.context?.includes('navigation'), 'Queued translation missed About context')

  const translatedResponse = await worker.fetch(request, env as any)
  const translatedHtml = await translatedResponse.text()

  assert(translatedResponse.status === 200, 'A completed cache-miss translation was not served successfully')
  assert(translatedResponse.headers.get('X-Capgo-Translation-Cache') === 'HIT', 'A completed cache-miss translation was not cached')
  assert(translatedHtml.includes('Leggi le guide'), 'A completed cache-miss translation did not contain the translated document')
  assert(translatedHtml.includes('Chi siamo'), 'A completed cache-miss translation did not keep context-backed About copy')

  // A deploy that only changes markup rebuilds the page from its own stored translations:
  // no Workers AI call and no per-segment memory read.
  const storedItPage = [...storedTranslations].find(([key, value]) => key.startsWith('pages/') && value.includes('"locale":"it"'))
  const storedItMemory = storedItPage ? (JSON.parse(storedItPage[1]) as { memory?: Record<string, string> }).memory : undefined
  assert(storedItMemory && Object.values(storedItMemory).includes('Leggi le guide'), 'The stored page did not keep its translations')
  for (const key of storedTranslations.keys()) if (key.startsWith('memory/')) storedTranslations.delete(key)
  __translationWorkerTest.clearIsolateTranslationMemory()
  sourceHtml = sourceHtml.replace('<title>', '<link rel="stylesheet" href="/_astro/new-build.css"><title>')
  capturedAiPayload = null
  cacheEntries.clear()
  await worker.queue({ messages: [{ body: { ...translationJobs[1], reason: 'stale', sourceHash: 'markup-changed' } as any }] }, env as any)
  const rebuiltHtml = await (await worker.fetch(request, env as any)).text()
  assert(capturedAiPayload === null, 'A markup-only rebuild called Workers AI')
  assert(
    rebuiltHtml.includes('new-build.css') && rebuiltHtml.includes('Leggi le guide') && rebuiltHtml.includes('Chi siamo'),
    'A markup-only rebuild lost its translations or the new markup',
  )

  const staleBlogUrl = new URL('https://capgo.app/de/blog/capacitor-app-initialization-step-by-step-guide/')
  const staleBlogCacheKey = __translationWorkerTest.cacheKeyFor(staleBlogUrl, 'de')
  const staleBlogHtml = `<!doctype html>
<html lang="de">
  <head>
    <title>App-Initialisierung</title>
    <meta name="description" content="Alte deutsche Beschreibung für App-Initialisierung.">
    <script type="application/ld+json" id="seo-schema-graph">{"headline":"App-Initialisierung"}</script>
  </head>
  <body>
    <h1>App-Initialisierung Schritt für Schritt</h1>
    <script type="module">document.querySelector(\`#\${i}-link\`);history.replaceState(null,"",window.location.hash);</script>
    <p>Übersetzter Anleitungstext bleibt erhalten.</p>
  </body>
</html>`
  const currentBlogHtml = `<!doctype html>
<html lang="en">
  <head>
    <title>App initialization step by step guide</title>
    <meta name="description" content="Learn how to initialize an app step by step with the latest workflow.">
    <script type="application/ld+json" id="seo-schema-graph">{"headline":"App initialization"}</script>
  </head>
  <body>
    <h1>Capacitor app initialization step by step</h1>
    <script type="module">const r=t=>document.getElementById(\`\${t}-link\`);setTimeout(()=>history.replaceState(null,"",t),150);</script>
    <p>English source copy must stay off the localized response.</p>
  </body>
</html>`
  cacheEntries.set(
    staleBlogCacheKey.url,
    new Response(staleBlogHtml, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Capgo-Translated-At': String(Date.now() - 8 * 24 * 60 * 60 * 1000),
        'X-Capgo-Translation-Source-Hash': 'b'.repeat(64),
      },
    }),
  )
  let blogOriginFetches = 0
  let blogAiCalls = 0
  const blogEnv = {
    ...env,
    AI: {
      run: async (...args: Parameters<typeof env.AI.run>) => {
        blogAiCalls += 1
        return await env.AI.run(...args)
      },
    },
    WEB: {
      fetch: async () => {
        blogOriginFetches += 1
        return new Response(currentBlogHtml, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
      },
    },
    DOCS: {
      fetch: async () => {
        throw new Error('The blog request unexpectedly used the docs origin')
      },
    },
  }
  const staleBlogResponse = await worker.fetch(new Request(staleBlogUrl), blogEnv as any)
  const staleBlogBody = await staleBlogResponse.text()
  assert(staleBlogResponse.status === 200, 'A stale localized blog was not served successfully')
  assert(staleBlogResponse.headers.get('X-Capgo-Translation-Cache') === 'STALE', 'A stale localized blog did not report STALE')
  assert(staleBlogResponse.headers.get('X-Capgo-Translation-Scripts') === 'synced', 'A stale localized blog did not sync current English scripts')
  assert(blogAiCalls === 0, 'A stale localized blog called Workers AI on the response path')
  assert(staleBlogBody.includes('<title>App-Initialisierung</title>'), 'A stale localized blog changed its cached title on the response path')
  assert(staleBlogBody.includes('App-Initialisierung Schritt für Schritt'), 'Script sync on STALE wipe translated heading')
  assert(staleBlogBody.includes('Übersetzter Anleitungstext bleibt erhalten.'), 'Script sync on STALE wipe translated paragraph')
  assert(staleBlogBody.includes('"headline":"App-Initialisierung"'), 'Script sync on STALE replaced translated JSON-LD')
  assert(staleBlogBody.includes('getElementById(`${t}-link`)'), 'STALE localized blog did not receive the current English TOC helper')
  assert(staleBlogBody.includes('150'), 'STALE localized blog did not receive the current English replaceState debounce')
  assert(!staleBlogBody.includes('querySelector(`#${i}-link`)'), 'STALE localized blog kept the stale TOC querySelector')
  assert(!staleBlogBody.includes('English source copy must stay off the localized response.'), 'STALE script sync leaked current English copy')
  const staleBlogHead = await worker.fetch(new Request(staleBlogUrl, { method: 'HEAD' }), blogEnv as any)
  assert((await staleBlogHead.text()) === '', 'A HEAD stale localized blog returned a body')
  assert(staleBlogHead.headers.get('X-Capgo-Translation-Cache') === 'STALE', 'A HEAD stale localized blog lost its cache state')

  const freshBlogUrl = new URL('https://capgo.app/de/blog/fresh-hit-script-skip/')
  cacheEntries.set(
    __translationWorkerTest.cacheKeyFor(freshBlogUrl, 'de').url,
    new Response(staleBlogHtml, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Capgo-Translated-At': String(Date.now() - 10 * 60 * 1000),
        'X-Capgo-Translation-Source-Hash': 'c'.repeat(64),
      },
    }),
  )
  cacheEntries.set(__translationWorkerTest.sourceCheckKeyFor(freshBlogUrl, 'de').url, new Response('already-checked'))
  let freshOriginFetches = 0
  const freshBlogEnv = {
    ...env,
    WEB: {
      fetch: async () => {
        freshOriginFetches += 1
        throw new Error('A fresh HIT unexpectedly fetched the English origin')
      },
    },
    DOCS: {
      fetch: async () => {
        throw new Error('A fresh HIT unexpectedly used the docs origin')
      },
    },
  }
  const freshBlogResponse = await worker.fetch(new Request(freshBlogUrl), freshBlogEnv as any)
  const freshBlogBody = await freshBlogResponse.text()
  assert(freshBlogResponse.headers.get('X-Capgo-Translation-Cache') === 'HIT', 'A fresh localized blog did not report HIT')
  assert(freshBlogResponse.headers.get('X-Capgo-Translation-Scripts') !== 'synced', 'A fresh HIT synced scripts on the response path')
  assert(freshBlogBody.includes('querySelector(`#${i}-link`)'), 'A fresh HIT should keep cached scripts inside the 2-hour source-check window')
  assert(freshOriginFetches === 0, 'A fresh HIT fetched the English origin on the response path')

  const agedHitUrl = new URL('https://capgo.app/de/blog/aged-hit-script-sync/')
  cacheEntries.set(
    __translationWorkerTest.cacheKeyFor(agedHitUrl, 'de').url,
    new Response(staleBlogHtml, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Capgo-Translated-At': String(Date.now() - 125 * 60 * 1000),
        'X-Capgo-Translation-Source-Hash': 'd'.repeat(64),
      },
    }),
  )
  const fetchesBeforeAgedHit = blogOriginFetches
  const agedHitTasks: Promise<unknown>[] = []
  const originalDigest = crypto.subtle.digest
  let sourceDigests = 0
  crypto.subtle.digest = function (algorithm, data) {
    if (new TextDecoder().decode(data).endsWith(currentBlogHtml)) sourceDigests++
    return originalDigest.call(crypto.subtle, algorithm, data)
  }
  let agedHitResponse: Response
  try {
    agedHitResponse = await worker.fetch(new Request(agedHitUrl), blogEnv as any, { waitUntil: (task: Promise<unknown>) => agedHitTasks.push(task) })
    await Promise.all(agedHitTasks)
  } finally {
    crypto.subtle.digest = originalDigest
  }
  assert(sourceDigests === 1, `A due HTML hit hashed the English document ${sourceDigests} times`)
  const agedHitBody = await agedHitResponse.text()
  assert(agedHitResponse.headers.get('X-Capgo-Translation-Cache') === 'HIT', 'A 125-minute HIT did not report HIT')
  assert(agedHitResponse.headers.get('X-Capgo-Translation-Scripts') === 'synced', 'A 125-minute HIT with a source-hash mismatch did not sync scripts')
  assert(agedHitBody.includes('getElementById(`${t}-link`)'), 'A 125-minute HIT did not receive the current English TOC helper')
  assert(!agedHitBody.includes('querySelector(`#${i}-link`)'), 'A 125-minute HIT kept the stale TOC querySelector')
  assert(blogOriginFetches === fetchesBeforeAgedHit + 1, 'A 125-minute HIT loaded the English source more than once')
  const fetchesAfterAgedHit = blogOriginFetches
  const agedHitReuseResponse = await worker.fetch(new Request(agedHitUrl), blogEnv as any)
  assert(agedHitReuseResponse.headers.get('X-Capgo-Translation-Scripts') === 'synced', 'A repeated 125-minute HIT lost script sync')
  assert(blogOriginFetches === fetchesAfterAgedHit, 'A repeated 125-minute HIT did not reuse the cached English source')
  assert(
    translationJobs.some((job) => job.url === agedHitUrl.toString() && job.sourceHash),
    'Changed source no longer queues a refresh with its new hash',
  )

  // The text hash stays at A while the pending translation borrows B's scripts.
  const rollbackUrl = new URL('https://capgo.app/de/blog/script-rollback/')
  const rollbackKey = __translationWorkerTest.cacheKeyFor(rollbackUrl, 'de')
  const rollbackSource = currentBlogHtml.replace('150);', '321);')
  const rollbackHash = await __translationWorkerTest.translationSourceHash('de', rollbackSource)
  const rollbackHeaders = {
    'Content-Type': 'text/html',
    'X-Capgo-Translated-At': '1',
    'X-Capgo-Translation-Source-Hash': rollbackHash,
  }
  const initialPage = new Response(staleBlogHtml, { headers: rollbackHeaders })
  const interim = await __translationWorkerTest.serveTranslatedCachedPage(blogEnv as any, rollbackUrl, 'de', initialPage, 'STALE', false)
  assert((await interim.text()).includes('150);'), 'Pending translation did not borrow deployment B scripts')
  const borrowed = cacheEntries.get(rollbackKey.url)!.clone()
  borrowed.headers.delete('X-Capgo-Translation-Checked-At')
  for (const key of cacheEntries.keys()) {
    if (key.includes('script-rollback') && key.includes('__capgo_translation_english_source')) cacheEntries.delete(key)
  }
  const revertedEnv = { ...blogEnv, WEB: { fetch: () => Promise.resolve(new Response(rollbackSource, { headers: { 'Content-Type': 'text/html' } })) } }
  const reverted = await __translationWorkerTest.serveTranslatedCachedPage(revertedEnv as any, new URL(rollbackUrl), 'de', borrowed, 'STALE', false)
  assert((await reverted.text()).includes('321);'), 'Rollback retained deployment B scripts in the response')
  const rollbackStoreKey = await __translationWorkerTest.translationStoreKey('pages', rollbackUrl, 'de')
  assert(JSON.parse(storedTranslations.get(rollbackStoreKey) ?? '{}').body?.includes('321);'), 'Rollback persisted deployment B scripts in R2')

  const unchangedUrl = new URL('https://capgo.app/de/blog/unchanged-stale/')
  cacheEntries.set(
    __translationWorkerTest.cacheKeyFor(unchangedUrl, 'de').url,
    new Response(staleBlogHtml, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Capgo-Translated-At': String(Date.now() - 8 * 24 * 60 * 60 * 1000),
        'X-Capgo-Translation-Source-Hash': await __translationWorkerTest.translationSourceHash('de', currentBlogHtml),
      },
    }),
  )
  // The stored record's page memory must survive the renewal, even though the page is
  // served from the edge cache.
  const unchangedStoreKey = await __translationWorkerTest.translationStoreKey('pages', unchangedUrl, 'de')
  const unchangedHash = await __translationWorkerTest.translationSourceHash('de', currentBlogHtml)
  storedTranslations.set(
    unchangedStoreKey,
    JSON.stringify({
      cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
      locale: 'de',
      sourceHash: unchangedHash,
      translatedAt: Date.now() - 8 * 24 * 60 * 60 * 1000,
      status: 200,
      statusText: 'OK',
      headers: [['content-type', 'text/html; charset=utf-8']],
      bodyEncoding: 'text',
      body: staleBlogHtml,
      memory: { 'v/de/kept.txt': 'Behalten' },
    }),
  )
  const unchangedJobs = translationJobs.length
  const backgroundTasks: Promise<unknown>[] = []
  const unchangedResponse = await worker.fetch(new Request(unchangedUrl), blogEnv as any, { waitUntil: (task: Promise<unknown>) => backgroundTasks.push(task) })
  await Promise.all(backgroundTasks)
  assert(unchangedResponse.headers.get('X-Capgo-Translation-Cache') === 'HIT', 'Unchanged stale source was not renewed')
  assert((await unchangedResponse.text()).includes('Übersetzter Anleitungstext'), 'Renewal discarded translated copy')
  assert(translationJobs.length === unchangedJobs, 'Unchanged source queued an unnecessary translation')
  const renewedRecord = JSON.parse(storedTranslations.get(unchangedStoreKey) ?? '{}') as { memory?: Record<string, string>; translatedAt?: number }
  assert(renewedRecord.memory?.['v/de/kept.txt'] === 'Behalten' && (renewedRecord.translatedAt ?? 0) > Date.now() - 60_000, 'Renewing a stale page dropped its page memory')
  assert(blogAiCalls === 0, 'Renewal called AI')
  const fetchesAfterRenewal = blogOriginFetches
  await worker.fetch(new Request(unchangedUrl), blogEnv as any)
  assert(blogOriginFetches === fetchesAfterRenewal, 'Renewed page fetched origin again inside the check interval')
  const renewedKey = __translationWorkerTest.cacheKeyFor(unchangedUrl, 'de')
  const staleCopy = new Response('stale edge copy', { headers: { 'Content-Type': 'text/html', 'X-Capgo-Translation-Source-Hash': unchangedHash } })
  cacheEntries.set(renewedKey.url, staleCopy.clone())
  await __translationWorkerTest.renewTranslatedPage(blogEnv as any, unchangedUrl, 'de', staleCopy, unchangedHash)
  assert((await cacheEntries.get(renewedKey.url)?.clone().text())?.includes('Übersetzter Anleitungstext'), 'Fresh matching R2 winner did not replace stale edge copy')
  await worker.fetch(new Request(unchangedUrl), blogEnv as any)
  assert(blogOriginFetches === fetchesAfterRenewal, 'Fresh R2 winner caused an extra origin check')

  // Publish B after renewal reads A but before it commits. Neither cache may regress.
  for (const missing of [false, true]) {
    const url = new URL('https://capgo.app/de/blog/renewal-race/')
    const key = __translationWorkerTest.cacheKeyFor(url, 'de')
    const pageKey = await __translationWorkerTest.translationStoreKey('pages', url, 'de')
    const original = JSON.stringify({ ...JSON.parse(storedTranslations.get(unchangedStoreKey)!), translatedAt: 1 })
    const newer = JSON.stringify({ ...JSON.parse(original), sourceHash: 'new', body: 'B', memory: { latest: 'B' } })
    const store = {
      get: () => Promise.resolve(missing ? null : { etag: 'version-a', text: () => Promise.resolve(original) }),
      put: (name: string, value: string, options?: { onlyIf?: { etagMatches?: string; etagDoesNotMatch?: string } }) => {
        assert(name === pageKey, 'Renewal touched an unrelated record')
        storedTranslations.set(pageKey, newer)
        cacheEntries.set(key.url, new Response('B'))
        if (missing ? options?.onlyIf?.etagDoesNotMatch === '*' : options?.onlyIf?.etagMatches === 'version-a') return Promise.resolve(null)
        storedTranslations.set(pageKey, value)
        return Promise.resolve({})
      },
    }
    const checked = new Response('A', { headers: { 'Content-Type': 'text/html', 'X-Capgo-Translation-Source-Hash': unchangedHash } })
    await __translationWorkerTest.renewTranslatedPage({ ...blogEnv, TRANSLATION_STORE: store } as any, url, 'de', checked, unchangedHash)
    assert(storedTranslations.get(pageKey) === newer, 'Renewal overwrote a concurrent R2 publication and its page memory')
    assert((await cacheEntries.get(key.url)?.clone().text()) === 'B', 'Lost renewal race republished stale HTML to the edge')
    storedTranslations.delete(pageKey)
    cacheEntries.delete(key.url)
  }
  let repeatedStaleReads = 0
  await worker.fetch(new Request(staleBlogUrl), {
    ...blogEnv,
    TRANSLATION_STORE: {
      ...blogEnv.TRANSLATION_STORE,
      get: async () => {
        repeatedStaleReads++
        return null
      },
    },
  } as any)
  assert(repeatedStaleReads === 0, 'Repeated stale request rechecked R2 inside the check interval')

  // A queue job in another datacenter refreshed R2: a stale edge copy must give way to it.
  const r2RefreshedUrl = new URL('https://capgo.app/de/blog/r2-refreshed-elsewhere/')
  const r2RefreshedCacheKey = __translationWorkerTest.cacheKeyFor(r2RefreshedUrl, 'de')
  cacheEntries.set(__translationWorkerTest.sourceCheckKeyFor(r2RefreshedUrl, 'de').url, new Response('already-checked'))
  cacheEntries.set(
    r2RefreshedCacheKey.url,
    new Response('<!doctype html><html lang="de"><head><title>Alt</title></head><body><p>Alte Fassung</p></body></html>', {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=604800',
        'X-Capgo-Translated-At': String(Date.now() - 8 * 24 * 60 * 60 * 1000),
        'X-Capgo-Translation-Source-Hash': 'f'.repeat(64),
      },
    }),
  )
  storedTranslations.set(
    await __translationWorkerTest.translationStoreKey('pages', r2RefreshedUrl, 'de'),
    JSON.stringify({
      cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
      locale: 'de',
      sourceHash: 'f'.repeat(64),
      translatedAt: Date.now() - 60 * 1000,
      status: 200,
      statusText: 'OK',
      headers: [['content-type', 'text/html; charset=utf-8']],
      bodyEncoding: 'text',
      body: '<!doctype html><html lang="de"><head><title>Neu</title></head><body><p>Neue Fassung</p></body></html>',
    }),
  )
  const jobsBeforeR2Refresh = translationJobs.length
  const r2RefreshedResponse = await worker.fetch(new Request(r2RefreshedUrl), blogEnv as any)
  const r2RefreshedBody = await r2RefreshedResponse.text()
  assert(r2RefreshedResponse.headers.get('X-Capgo-Translation-Cache') === 'HIT', 'A stale edge copy did not give way to a fresh R2 copy')
  assert(r2RefreshedBody.includes('Neue Fassung'), 'A stale edge copy was served although R2 had a newer translation')
  assert(translationJobs.length === jobsBeforeR2Refresh, 'A fresh R2 copy still enqueued a stale retranslation')
  const repopulatedEdgeCopy = cacheEntries.get(r2RefreshedCacheKey.url)
  assert((await repopulatedEdgeCopy?.clone().text())?.includes('Neue Fassung'), 'A fresh R2 copy did not replace the stale edge copy')
  assert(repopulatedEdgeCopy?.headers.get('Cache-Control') === 'public, max-age=21600', 'Edge copies must use the 6-hour edge cache TTL so warm POPs avoid redundant R2 reads')

  // An old queue message must leave both copies of the standalone hub intact for rollback.
  const hubUrl = new URL('https://capgo.app/de/agents/')
  const hubKey = __translationWorkerTest.cacheKeyFor(hubUrl, 'de')
  const hubStoreKey = await __translationWorkerTest.translationStoreKey('pages', hubUrl, 'de')
  const hubBody = '<html lang="de"><body>Agenten</body></html>'
  const hubRecord = JSON.stringify({
    cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
    locale: 'de',
    translatedAt: 1,
    status: 200,
    statusText: 'OK',
    headers: [['content-type', 'text/html']],
    bodyEncoding: 'text',
    body: hubBody,
  })
  storedTranslations.set(hubStoreKey, hubRecord)
  cacheEntries.set(hubKey.url, new Response(hubBody, { headers: { 'Content-Type': 'text/html', 'X-Capgo-Translated-At': '1' } }))
  __translationWorkerTest.seedSitemapPathsForTest(new Set(['/mcp/']))
  try {
    const job = { url: hubUrl.href, locale: 'de', cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION, reason: 'stale', sourceHash: 'changed' }
    await worker.queue({ messages: [{ body: job as any }] }, blogEnv as any)
    assert(storedTranslations.get(hubStoreKey) === hubRecord, 'Retired agent refresh overwrote the rollback translation in R2')
    assert((await cacheEntries.get(hubKey.url)?.clone().text()) === hubBody, 'Retired agent refresh overwrote the edge translation')
  } finally {
    __translationWorkerTest.seedSitemapPathsForTest('all')
  }

  // Even a recent edge hit may predate the MCP directory rollout.
  const mcpUrl = new URL('https://capgo.app/de/mcp/?ref=guide')
  const mcpKey = __translationWorkerTest.cacheKeyFor(mcpUrl, 'de')
  const mcpStoreKey = await __translationWorkerTest.translationStoreKey('pages', mcpUrl, 'de')
  cacheEntries.set(__translationWorkerTest.sourceCheckKeyFor(mcpUrl, 'de').url, new Response('already-checked'))
  const mergedWeb = {
    ...blogEnv,
    WEB: {
      fetch: async (request: Request) => {
        assert(new URL(request.url).pathname === '/agents/' && request.method === 'HEAD', 'Directory probe must check the old hub')
        return new Response(null, { headers: { 'X-Capgo-Agent-Directory': 'mcp' } })
      },
    },
  }
  const directory = '<section id="agents">Einrichtung</section>'
  for (const method of ['GET', 'HEAD']) {
    cacheEntries.set(
      mcpKey.url,
      new Response('<a href="/de/agents/">Agents</a>', {
        headers: { 'Content-Type': 'text/html', 'X-Capgo-Translated-At': String(Date.now() - 60000) },
      }),
    )
    storedTranslations.delete(mcpStoreKey)
    const standalone = await worker.fetch(new Request(mcpUrl, { method }), { ...blogEnv, WEB: { fetch: () => Promise.resolve(new Response(null)) } } as any)
    assert(standalone.status === 200, `${method} redirected a current localized MCP page before web deployed`)
    assert(method === 'HEAD' ? standalone.body === null : (await standalone.text()).includes('/de/agents/'), 'Standalone MCP translation was lost')
    const fallback = await worker.fetch(new Request(mcpUrl, { method }), mergedWeb as any)
    assert(fallback.status === 302 && fallback.headers.get('Location') === '/mcp/?ref=guide', 'Missing MCP directory must fall back to English')
    storedTranslations.set(
      mcpStoreKey,
      JSON.stringify({
        cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
        locale: 'de',
        translatedAt: Date.now(),
        status: 200,
        statusText: 'OK',
        headers: [['content-type', 'text/html']],
        bodyEncoding: 'text',
        body: `<html lang="de"><head></head><body>${directory}</body></html>`,
      }),
    )
    const refreshed = await worker.fetch(new Request(mcpUrl, { method }), mergedWeb as any)
    assert(refreshed.status === 200, `${method} ignored the refreshed MCP directory in R2`)
    assert(method === 'HEAD' ? refreshed.body === null : (await refreshed.text()).includes(directory), 'Unexpected MCP response body')
    assert((await cacheEntries.get(mcpKey.url)?.clone().text())?.includes(directory), 'MCP directory did not replace the old edge entry')
  }

  const jsonHitUrl = new URL('https://capgo.app/de/blog/json-hit-skip-script-sync/')
  cacheEntries.set(__translationWorkerTest.sourceCheckKeyFor(jsonHitUrl, 'de').url, new Response('already-checked'))
  cacheEntries.set(
    __translationWorkerTest.cacheKeyFor(jsonHitUrl, 'de').url,
    new Response('{"ok":true}', {
      headers: {
        'Content-Type': 'application/json',
        'X-Capgo-Translated-At': String(Date.now() - 10 * 60 * 1000),
        'X-Capgo-Translation-Source-Hash': 'e'.repeat(64),
      },
    }),
  )
  const fetchesBeforeJsonHit = blogOriginFetches
  const jsonHitResponse = await worker.fetch(new Request(jsonHitUrl), blogEnv as any)
  const jsonHitBody = await jsonHitResponse.text()
  assert(jsonHitResponse.headers.get('X-Capgo-Translation-Cache') === 'HIT', 'A cached JSON HIT did not report HIT')
  assert(jsonHitResponse.headers.get('Speculation-Rules') === null, 'A cached JSON HIT advertised speculation rules')
  assert(jsonHitResponse.headers.get('X-Capgo-Translation-Scripts') !== 'synced', 'A cached JSON HIT entered HTML script sync')
  assert(jsonHitBody === '{"ok":true}', 'A cached JSON HIT was rewritten as HTML')
  assert(fetchesBeforeJsonHit === blogOriginFetches, 'A cached JSON HIT fetched the English origin')
  await new Promise((resolve) => setTimeout(resolve, 25))

  // Gone-path regression: edge cache plus serialized R2, then R2-only stale translation.
  const goneBlogUrl = new URL('https://capgo.app/fr/blog/minimum-viable-product-example/')
  const goneBlogCacheKey = __translationWorkerTest.cacheKeyFor(goneBlogUrl, 'fr')
  const cachedGoneBlogHtml = `<!doctype html><html lang="fr"><head><title>Produit minimum viable</title></head><body><p>Contenu retire encore en cache</p></body></html>`
  const staleEnglishGoneBlogHtml = `<!doctype html><html lang="en"><head><title>Minimum viable product example</title></head><body><p>Stale English blog still live at origin</p></body></html>`
  const brandedGoneShellHtml = `<!doctype html><html lang="en"><head><title>Gone</title><link rel="canonical" href="https://capgo.app/410/" /></head><body><p>This page was removed</p></body></html>`
  cacheEntries.set(
    goneBlogCacheKey.url,
    new Response(cachedGoneBlogHtml, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Capgo-Translated-At': String(Date.now() - 10 * 60 * 1000),
        'X-Capgo-Translation-Source-Hash': 'g'.repeat(64),
      },
    }),
  )
  const goneStoreKey = await __translationWorkerTest.translationStoreKey('pages', goneBlogUrl, 'fr')
  const goneManifestKey = await translationReadinessManifestKey(goneBlogUrl)
  storedTranslations.set(goneManifestKey, JSON.stringify({ locales: ['en', 'de', 'fr'], updatedAt: Date.now() }))
  storedTranslations.set(
    goneStoreKey,
    JSON.stringify({
      cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
      locale: 'fr',
      sourceHash: 'g'.repeat(64),
      translatedAt: Date.now() - 10 * 60 * 1000,
      status: 200,
      statusText: 'OK',
      headers: [['content-type', 'text/html; charset=utf-8']],
      bodyEncoding: 'text',
      body: cachedGoneBlogHtml,
    }),
  )
  const goneEnv = {
    ...env,
    WEB: {
      fetch: (request: Request) => {
        const url = new URL(request.url)
        if (url.pathname === '/410/' || url.pathname === '/410/index.html') {
          return Promise.resolve(new Response(brandedGoneShellHtml, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))
        }
        return Promise.resolve(new Response(staleEnglishGoneBlogHtml, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))
      },
    },
  }
  const goneBackgroundTasks: Promise<unknown>[] = []
  const goneCtx = {
    waitUntil: (task: Promise<unknown>) => {
      goneBackgroundTasks.push(task)
    },
  }
  const goneResponse = await worker.fetch(new Request(goneBlogUrl), goneEnv as any, goneCtx as any)
  const goneBody = await goneResponse.text()
  assert(goneResponse.status === 410, 'A localized gone URL with stale caches did not return 410')
  assert(goneResponse.headers.get('X-Capgo-Translation-Cache') === 'BYPASS', 'A localized gone URL did not bypass translation cache')
  assert(goneBody.includes('This page was removed'), 'A localized gone URL did not serve the branded gone shell')
  assert(!goneBody.includes('Contenu retire encore en cache'), 'A localized gone URL served cached translation instead of the gone shell')
  await Promise.all(goneBackgroundTasks)
  assert(!cacheEntries.has(goneBlogCacheKey.url), 'Gone path cleanup did not purge the edge translation cache')
  assert(!storedTranslations.has(goneStoreKey), 'Gone path cleanup did not purge the R2 translation store')
  assert(
    JSON.stringify(JSON.parse(storedTranslations.get(goneManifestKey) ?? '{}').locales) === JSON.stringify(['en', 'de']),
    'Gone path cleanup did not remove the purged locale from the readiness manifest',
  )

  const goneR2OnlyUrl = new URL('https://capgo.app/de/blog/app-user-retention/')
  const goneR2OnlyStoreKey = await __translationWorkerTest.translationStoreKey('pages', goneR2OnlyUrl, 'de')
  const staleR2OnlyBody = '<!doctype html><html lang="de"><head><title>Alte Retention Uebersetzung</title></head><body><p>Veraltete R2 Uebersetzung</p></body></html>'
  storedTranslations.set(
    goneR2OnlyStoreKey,
    JSON.stringify({
      cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
      locale: 'de',
      sourceHash: 'h'.repeat(64),
      translatedAt: Date.now() - 10 * 60 * 1000,
      status: 200,
      statusText: 'OK',
      headers: [['content-type', 'text/html; charset=utf-8']],
      bodyEncoding: 'text',
      body: staleR2OnlyBody,
    }),
  )
  const goneR2OnlyBackgroundTasks: Promise<unknown>[] = []
  const goneR2OnlyCtx = {
    waitUntil: (task: Promise<unknown>) => {
      goneR2OnlyBackgroundTasks.push(task)
    },
  }
  const goneR2OnlyResponse = await worker.fetch(new Request(goneR2OnlyUrl), goneEnv as any, goneR2OnlyCtx as any)
  const goneR2OnlyBody = await goneR2OnlyResponse.text()
  assert(goneR2OnlyResponse.status === 410, 'A localized gone URL with R2-only cache did not return 410')
  assert(goneR2OnlyBody.includes('This page was removed'), 'A localized gone URL with R2-only cache did not serve the branded gone shell')
  assert(!goneR2OnlyBody.includes('Veraltete R2 Uebersetzung'), 'A localized gone URL served a valid R2 translation instead of the gone shell')
  await Promise.all(goneR2OnlyBackgroundTasks)
  assert(!storedTranslations.has(goneR2OnlyStoreKey), 'Gone path cleanup did not purge the R2-only translation store')

  const originalConsoleError = console.error
  let enqueueFailureResponse: Response | null = null
  try {
    console.error = () => undefined
    enqueueFailureResponse = await worker.fetch(new Request('https://capgo.app/fr/docs/'), {
      ...env,
      TRANSLATION_QUEUE: {
        send: async () => {
          throw new Error('Expected queue failure')
        },
      },
    } as any)
  } finally {
    console.error = originalConsoleError
  }
  if (!enqueueFailureResponse) throw new Error('A queue failure did not return a response')
  assert(enqueueFailureResponse.status === 302, 'A failed translation enqueue did not use the safe English fallback')
  assert(enqueueFailureResponse.headers.get('Location') === '/docs/', 'A failed translation enqueue redirected to the wrong English document')
  assert(enqueueFailureResponse.headers.get('X-Capgo-Translation-Fallback') === 'temporary-english-redirect', 'A failed translation enqueue kept retrying without a queued job')

  const headerNavHtml = `<!doctype html><html><body>
<!-- Enterprise -->
<a href="/enterprise/" aria-label="Enterprise">Enterprise</a>
<!-- Pricing -->
<a href="/pricing/" aria-label="Pricing">Pricing</a>
<!-- Blog -->
<a href="/blog/" aria-label="Blog">Blog</a>
<p>Ship updates to your users without waiting for app store review cycles.</p>
<p>Deploy fixes and features to every user instantly.</p>
</body></html>`
  const headerNavParsed = __translationWorkerTest.collectSegments(headerNavHtml)
  const navGuardSegments = headerNavParsed.segments.filter((segment) => __translationWorkerTest.isNavGuardSegment(segment))
  assert(navGuardSegments.length === 6, 'Header nav parser did not collect guarded pricing/blog/enterprise segments')
  assert(
    navGuardSegments.every((segment) => segment.anchorPath && segment.text),
    'Header nav guarded segments missed anchor binding',
  )

  const navGuardBatches = __translationWorkerTest.buildBatches(headerNavParsed.segments)
  const guardedTexts = new Set(navGuardSegments.map((segment) => segment.text))
  assert(
    navGuardBatches.every((batch) => (batch.length === 1 ? true : batch.every((text) => !guardedTexts.has(text)))),
    'Header nav guarded segments were not isolated into single-item batches',
  )
  assert(
    navGuardBatches.some((batch) => batch.length > 1),
    'Header nav fixture did not exercise the shared batching path',
  )

  const dedupedBatch = __translationWorkerTest.dedupeBatchForTranslation(['Enterprise', 'Pricing', 'Blog', 'Enterprise', 'Pricing', 'Blog'])
  assert(dedupedBatch.uniqueBatch.length === 3, 'Batch dedupe did not collapse repeated nav labels')
  assert(
    __translationWorkerTest.expandDedupedBatchTranslations(['Entreprise', 'Prix', 'Blogue'], dedupedBatch.expandIndexes).join('|') ===
      'Entreprise|Prix|Blogue|Entreprise|Prix|Blogue',
    'Batch dedupe did not expand unique translations back to the original order',
  )

  const correctNavTranslations = headerNavParsed.segments.map((segment) => {
    if (segment.text === 'Enterprise') return 'Entreprise'
    if (segment.text === 'Pricing') return 'Prix'
    if (segment.text === 'Blog') return 'Blogue'
    return segment.text
  })
  __translationWorkerTest.assertNavSegmentTranslationGuard(headerNavParsed.segments, correctNavTranslations)
  const correctNavRendered = __translationWorkerTest.renderTranslatedHtml(headerNavParsed.parts, headerNavParsed.segments, correctNavTranslations)
  __translationWorkerTest.assertRenderedNavLinkIntegrity(headerNavHtml, correctNavRendered)

  const swappedNavTranslations = headerNavParsed.segments.map((segment) => {
    if (segment.text === 'Enterprise') return 'Entreprise'
    if (segment.text === 'Pricing') return 'Entreprise'
    if (segment.text === 'Blog') return 'Prix'
    return segment.text
  })
  let navGuardRejected = false
  try {
    __translationWorkerTest.assertNavSegmentTranslationGuard(headerNavParsed.segments, swappedNavTranslations)
  } catch {
    navGuardRejected = true
  }
  assert(navGuardRejected, 'Nav translation guard did not reject collapsed Enterprise/Pricing labels')

  const swappedNavRendered = __translationWorkerTest.renderTranslatedHtml(headerNavParsed.parts, headerNavParsed.segments, swappedNavTranslations)
  let renderedNavIntegrityRejected = false
  try {
    __translationWorkerTest.assertRenderedNavLinkIntegrity(headerNavHtml, swappedNavRendered)
  } catch {
    renderedNavIntegrityRejected = true
  }
  assert(renderedNavIntegrityRejected, 'Rendered nav integrity check did not reject pricing/blog label overlap')

  // Regression: the same label repeated across header, mobile menu, and footer must not fail the job forever
  // when separate model calls word it differently.
  const repeatedNavHtml = `<!doctype html><html><body>
<a href="/pricing/" aria-label="Pricing">Pricing</a>
<a href="/enterprise/" aria-label="Enterprise">Enterprise</a>
<a href="/pricing/" aria-label="Pricing">Pricing</a>
<a href="/pricing/" aria-label="Pricing">Pricing</a>
<p>Ship updates to your users without waiting for app store review cycles.</p>
</body></html>`
  const repeatedNavParsed = __translationWorkerTest.collectSegments(repeatedNavHtml)
  const inconsistentRepeated = repeatedNavParsed.segments.map((segment, index) =>
    segment.text === 'Pricing' ? (index % 2 === 0 ? 'Prix' : 'Tarifs') : segment.text === 'Enterprise' ? 'Entreprise' : segment.text,
  )
  let flakyCall = 0
  const flakyTranslate = async (text: string) => {
    flakyCall += 1
    if (text === 'Enterprise') return 'Entreprise'
    return flakyCall % 2 === 0 ? 'Prix' : 'Tarifs'
  }
  const stabilized = await __translationWorkerTest.stabilizeNavGuardTranslations(repeatedNavParsed.segments, inconsistentRepeated, flakyTranslate)
  assert(stabilized.outcome === 'retranslated', 'Nav guard did not recover repeated labels by translating each label once')
  const pricingTranslations = new Set(
    repeatedNavParsed.segments.flatMap((segment, index) => (segment.text === 'Pricing' && segment.anchorPath ? [inconsistentRepeated[index]] : [])),
  )
  assert(pricingTranslations.size === 1, 'Repeated Pricing nav labels still translate inconsistently')

  const collapsingTranslate = async () => 'Entreprise'
  const collapsedTranslations = repeatedNavParsed.segments.map((segment) => (segment.anchorPath ? 'Entreprise' : segment.text))
  const englishFallback = await __translationWorkerTest.stabilizeNavGuardTranslations(repeatedNavParsed.segments, collapsedTranslations, collapsingTranslate)
  assert(englishFallback.outcome === 'english', 'Nav guard did not fall back to English labels when retranslation still collapses them')
  assert(
    repeatedNavParsed.segments.every((segment, index) => !segment.anchorPath || collapsedTranslations[index] === segment.text),
    'Nav guard English fallback did not restore the source nav labels',
  )

  const rejectingTranslate = async (): Promise<string> => {
    throw new Error('AI translation exhausted its attempts')
  }
  const rejectedTranslations = repeatedNavParsed.segments.map((segment, index) =>
    segment.text === 'Pricing' ? (index % 2 === 0 ? 'Prix' : 'Tarifs') : segment.text === 'Enterprise' ? 'Entreprise' : segment.text,
  )
  const rejectedFallback = await __translationWorkerTest.stabilizeNavGuardTranslations(repeatedNavParsed.segments, rejectedTranslations, rejectingTranslate)
  assert(rejectedFallback.outcome === 'english', 'Nav guard did not fall back to English labels when retranslation rejected')
  assert(
    repeatedNavParsed.segments.every((segment, index) => !segment.anchorPath || rejectedTranslations[index] === segment.text),
    'Nav guard rejection fallback did not restore the source nav labels',
  )

  const skippedAnchorHtml = `<!doctype html><html><body>
<a href="/pricing/" translate="no">Pricing</a>
<p>Pricing</p>
</body></html>`
  const skippedAnchorParsed = __translationWorkerTest.collectSegments(skippedAnchorHtml)
  assert(
    skippedAnchorParsed.segments.filter((segment) => __translationWorkerTest.isNavGuardSegment(segment)).length === 0,
    'Skipped anchor text must not bind later body text to the pricing nav path',
  )
} finally {
  if (originalCaches) {
    Object.defineProperty(globalThis, 'caches', originalCaches)
  } else {
    delete (globalThis as { caches?: unknown }).caches
  }
}

{
  // Translation memory: a segment already translated (on this page or any other) is never sent to Workers AI again.
  const memoryStore = new Map<string, string>()
  const aiInputs: string[] = []
  const memoryEnv = {
    AI: {
      run: async (_model: string, input: { messages: Array<{ content: string }> }) => {
        const userContent = input.messages[1].content
        aiInputs.push(userContent)
        const { items } = JSON.parse(userContent) as { items: Array<{ id: string; text: string }> }
        return { response: JSON.stringify({ translations: Object.fromEntries(items.map((item) => [item.id, `Fr ${item.text}`])) }) }
      },
    },
    TRANSLATION_STORE: {
      get: async (key: string) => (memoryStore.has(key) ? { text: async () => memoryStore.get(key) as string } : null),
      put: async (key: string, value: string) => {
        memoryStore.set(key, value)
      },
      delete: async (key: string) => {
        memoryStore.delete(key)
      },
    },
  } as unknown as Parameters<typeof __translationWorkerTest.translateBatchWithMemory>[0]

  const sharedFooter = 'Ship live updates to every Capacitor app you maintain.'
  const firstPage = await __translationWorkerTest.translateBatchWithMemory(memoryEnv, 'fr', [sharedFooter, 'The first page explains how channels route devices.'])
  assert(firstPage[0] === `Fr ${sharedFooter}`, 'Translation memory did not return the first translation')
  assert(memoryStore.size === 2, 'Translation memory did not store translated segments')

  aiInputs.length = 0
  const editedPage = await __translationWorkerTest.translateBatchWithMemory(memoryEnv, 'fr', [sharedFooter, 'A brand new paragraph was added to this page today.'])
  assert(editedPage[0] === `Fr ${sharedFooter}`, 'Translation memory did not reuse a remembered segment')
  assert(editedPage[1] === 'Fr A brand new paragraph was added to this page today.', 'Translation memory did not translate the new segment')
  assert(aiInputs.length === 1 && !aiInputs[0].includes(sharedFooter), 'Translation memory sent a remembered segment to Workers AI')

  aiInputs.length = 0
  await __translationWorkerTest.translateBatchWithMemory(memoryEnv, 'fr', [sharedFooter])
  assert(aiInputs.length === 0, 'Translation memory called Workers AI for a fully remembered batch')

  const frenchKey = await __translationWorkerTest.translationMemoryKey('fr', sharedFooter, '')
  assert(frenchKey !== (await __translationWorkerTest.translationMemoryKey('de', sharedFooter, '')), 'Translation memory keys must be per locale')
  assert(frenchKey !== (await __translationWorkerTest.translationMemoryKey('fr', sharedFooter, 'footer link')), 'Translation memory keys must include context')
  assert(frenchKey.includes(__translationWorkerTest.TRANSLATION_MEMORY_VERSION), 'Translation memory keys must include the memory version')
}

{
  // Fallbacks are served but not remembered; reviewed output, even unchanged English, is.
  type MemoryTestItem = { id: string; text: string; draft?: string }
  const createMemoryEnv = (draft: (text: string) => string, review?: (item: MemoryTestItem) => string) => {
    const store = new Map<string, string>()
    let aiCalls = 0
    const env = {
      TRANSLATION_REVIEW_MODEL: review ? 'reviewer' : undefined,
      AI: {
        run: async (model: string, input: { messages: Array<{ content: string }> }) => {
          aiCalls += 1
          const payload = JSON.parse(input.messages[1].content) as { items?: MemoryTestItem[]; text?: string }
          if (!payload.items) return { response: draft(payload.text ?? '') }
          if (model === 'reviewer') {
            if (!review) throw new Error('unexpected review')
            return { response: JSON.stringify({ translations: Object.fromEntries(payload.items.map((item) => [item.id, review(item)])) }) }
          }
          return { response: JSON.stringify({ translations: Object.fromEntries(payload.items.map((item) => [item.id, draft(item.text)])) }) }
        },
      },
      TRANSLATION_STORE: {
        get: async (key: string) => (store.has(key) ? { text: async () => store.get(key) as string } : null),
        put: async (key: string, value: string) => {
          store.set(key, value)
        },
        delete: async (key: string) => {
          store.delete(key)
        },
      },
    } as unknown as Parameters<typeof __translationWorkerTest.translateBatchWithMemory>[0]
    // Translation memory entries only; miss records (.miss.json) are counted separately.
    const memory = () => [...store.keys()].filter((key) => key.endsWith('.txt'))
    const misses = () => [...store.keys()].filter((key) => key.endsWith('.miss.json'))
    return { env, store, memory, misses, aiCalls: () => aiCalls }
  }

  const label = 'Deploy with Capgo today'
  const dropped = createMemoryEnv((text) => (text.includes('__CAPGO_KEEP_0__') ? 'Déployer avec Capgo dès aujourd’hui' : text))
  const droppedResult = await __translationWorkerTest.translateBatchWithMemory(dropped.env, 'fr', [label])
  assert(droppedResult[0] === label && dropped.memory().length === 0 && dropped.misses().length === 1, 'A short English fallback after a dropped placeholder was remembered')

  const kept = createMemoryEnv((text) => text)
  await __translationWorkerTest.translateBatchWithMemory(kept.env, 'fr', ['Capgo CLI'])
  assert(
    kept
      .memory()
      .map((key) => kept.store.get(key))
      .join() === 'Capgo CLI',
    'A name the model kept in English was not remembered',
  )

  const unchangedLabel = createMemoryEnv((text) => text)
  await __translationWorkerTest.translateBatchWithMemory(unchangedLabel.env, 'fr', ['Pricing'])
  assert(unchangedLabel.memory().length === 0, 'An untranslated short label was remembered')
  const callsAfterFirstMiss = unchangedLabel.aiCalls()
  const missResult = await __translationWorkerTest.translateBatchWithMemory(unchangedLabel.env, 'fr', ['Pricing'])
  assert(missResult[0] === 'Pricing' && unchangedLabel.aiCalls() === callsAfterFirstMiss, 'A recent translation miss was sent to Workers AI again')

  // A due retry is claimed before the AI call, and a recovered segment drops its miss record.
  let recoverDraft = (text: string) => text
  const recovering = createMemoryEnv((text) => recoverDraft(text))
  await __translationWorkerTest.translateBatchWithMemory(recovering.env, 'fr', ['Pricing'])
  const [missKey] = recovering.misses()
  recovering.store.set(missKey, JSON.stringify({ text: 'Pricing', attempts: 1, lastAt: 0 }))
  recoverDraft = () => 'Tarifs'
  const recovered = await __translationWorkerTest.translateBatchWithMemory(recovering.env, 'fr', ['Pricing'])
  // Workers AI throwing (rate limit, outage) must not consume a due retry.
  const throwing = createMemoryEnv(() => {
    throw new Error('rate limited')
  })
  const throwText = 'Ship updates without store review'
  const throwMissKey = (await __translationWorkerTest.translationMemoryKey('fr', throwText, '')).replace(/\.txt$/, '.miss.json')
  const dueMiss = JSON.stringify({ text: throwText, attempts: 1, lastAt: 0 })
  throwing.store.set(throwMissKey, dueMiss)
  const throwResult = await __translationWorkerTest.translateBatchWithMemory(throwing.env, 'fr', [throwText]).catch(() => null)
  assert(throwResult === null && throwing.store.get(throwMissKey) === dueMiss, 'A thrown AI retry was miscounted')
  assert(recovered[0] === 'Tarifs' && recovering.memory().length === 1 && recovering.misses().length === 0, 'A recovered segment kept its miss record')

  // A rebuild reads the stored page's own translations instead of one R2 object per segment.
  const pageText = 'Roll back a broken release in one click'
  const pageMemoryName = __translationWorkerTest.pageMemoryName(await __translationWorkerTest.translationMemoryKey('fr', pageText, ''))
  const rebuilt = createMemoryEnv(() => {
    throw new Error('Workers AI must not be called for a page memory hit')
  })
  let r2Reads = 0
  const countedGet = rebuilt.env.TRANSLATION_STORE.get.bind(rebuilt.env.TRANSLATION_STORE)
  rebuilt.env.TRANSLATION_STORE.get = (async (...args: Parameters<typeof countedGet>) => {
    r2Reads += 1
    return await countedGet(...args)
  }) as typeof countedGet
  const previousPage = new Map([[pageMemoryName, 'Annulez une version défectueuse en un clic']])
  const rebuiltResult = await __translationWorkerTest.translateBatchWithMemory(rebuilt.env, 'fr', [pageText], '', previousPage)
  assert(rebuiltResult[0] === 'Annulez une version défectueuse en un clic' && r2Reads === 0 && rebuilt.aiCalls() === 0, 'A page memory hit still read R2 or called Workers AI')
  assert(pageMemoryName.startsWith(`${__translationWorkerTest.TRANSLATION_MEMORY_VERSION}/fr/`), 'Page memory names must keep the memory version and locale')

  // New translations are collected for the next stored page; fallbacks are not.
  const collecting = createMemoryEnv((text) => (text === 'Overview' ? text : `Fr ${text}`))
  const collected = new Map<string, string>()
  await __translationWorkerTest.translateBatchWithMemory(collecting.env, 'fr', ['Channels route devices to bundles', 'Overview'], '', collected)
  assert(
    [...collected]
      .filter(([name]) => !name.startsWith('miss:'))
      .map(([, value]) => value)
      .join() === 'Fr Channels route devices to bundles',
    'Page memory kept a fallback as a translation or missed a new translation',
  )
  const pageMiss = [...collected].find(([name]) => name.startsWith('miss:'))
  assert(pageMiss !== undefined && JSON.parse(pageMiss[1]).text === 'Overview', 'Page memory did not keep the fallback miss record')

  // The next rebuild serves the kept fallback without its two R2 reads or an AI call.
  let fallbackReads = 0
  const fallbackGet = collecting.env.TRANSLATION_STORE.get.bind(collecting.env.TRANSLATION_STORE)
  collecting.env.TRANSLATION_STORE.get = (async (...args: Parameters<typeof fallbackGet>) => {
    fallbackReads += 1
    return await fallbackGet(...args)
  }) as typeof fallbackGet
  __translationWorkerTest.clearIsolateTranslationMemory()
  const aiCallsBefore = collecting.aiCalls()
  const nextPage = new Map<string, string>()
  const fallbackResult = await __translationWorkerTest.translateBatchWithMemory(collecting.env, 'fr', ['Channels route devices to bundles', 'Overview'], '', {
    get: (name) => nextPage.get(name) ?? collected.get(name),
    set: (name, value) => nextPage.set(name, value),
  })
  assert(
    fallbackResult.join() === 'Fr Channels route devices to bundles,Overview' && fallbackReads === 0 && collecting.aiCalls() === aiCallsBefore && nextPage.size === 2,
    'A kept fallback still read R2, called Workers AI, or was dropped from the next page memory',
  )

  // An exhausted kept fallback is checked against R2 again after one retry interval, so a
  // translation another page recovered still reaches this page.
  const exhaustedName = pageMiss[0]
  const exhaustedKey = `memory/${exhaustedName.replace(/^miss:/, '')}`
  collecting.store.set(exhaustedKey, 'Vue d’ensemble')
  const exhausted = JSON.stringify({ text: 'Overview', attempts: 3, lastAt: Date.now(), checkedAt: 0 })
  __translationWorkerTest.clearIsolateTranslationMemory()
  const revalidated = await __translationWorkerTest.translateBatchWithMemory(collecting.env, 'fr', ['Overview'], '', new Map([[exhaustedName, exhausted]]))
  assert(revalidated[0] === 'Vue d’ensemble', 'An exhausted kept fallback never picked up a recovered translation')
  collecting.store.delete(exhaustedKey)
  __translationWorkerTest.clearIsolateTranslationMemory()

  // A fallback whose retry is due goes back to R2 and Workers AI.
  const dueName = pageMiss[0]
  collected.set(dueName, JSON.stringify({ text: 'Overview', attempts: 1, lastAt: 0 }))
  const [overviewMissKey] = collecting.misses()
  collecting.store.set(overviewMissKey, JSON.stringify({ text: 'Overview', attempts: 1, lastAt: 0 }))
  fallbackReads = 0
  await __translationWorkerTest.translateBatchWithMemory(collecting.env, 'fr', ['Overview'], '', new Map([[dueName, collected.get(dueName) ?? '']]))
  assert(fallbackReads > 0 && collecting.aiCalls() > aiCallsBefore, 'A due fallback retry skipped R2 and Workers AI')

  const nativeBuild = __translationWorkerTest.protectTranslationTokens('Ship with Native Build, then a native build')
  assert(nativeBuild.text === 'Ship with __CAPGO_KEEP_0__, then a native build', 'Native Build was not protected with exact case, or generic native build was')
  assert(
    !__translationWorkerTest.keepsTranslationPlaceholders('Use __CAPGO_KEEP_0__', 'Utiliser __CAPGO_KEEP_0__ __CAPGO_KEEP_0__'),
    'A review that repeated a placeholder was accepted',
  )

  const reviewDropsToken = createMemoryEnv(
    (text) => text.replace('Deploy with', 'Déployer avec').replace(' today', ' dès aujourd’hui'),
    () => 'Déployer avec Capgo dès aujourd’hui',
  )
  const reviewDropsTokenResult = await __translationWorkerTest.translateBatchWithMemory(reviewDropsToken.env, 'fr', [label])
  assert(
    reviewDropsTokenResult[0] === 'Déployer avec Capgo dès aujourd’hui' && reviewDropsToken.memory().length === 1,
    'A review that dropped a placeholder replaced the draft with English',
  )

  const reviewFails = createMemoryEnv(
    (text) => text.replace('Deploy with', 'Déployer avec').replace(' today', ' dès aujourd’hui'),
    () => {
      throw new Error('review unavailable')
    },
  )
  const reviewFailsResult = await __translationWorkerTest.translateBatchWithMemory(reviewFails.env, 'fr', [label])
  assert(reviewFailsResult[0] === 'Déployer avec Capgo dès aujourd’hui' && reviewFails.memory().length === 0, 'An unreviewed draft was remembered')
}

{
  // Raw page text keeps its entities, and a model may return them as is or decoded: neither may be published double-escaped.
  const entityHtml = `<!doctype html><html lang="en"><head><meta name="description" content="Open Settings &gt; Privacy &amp; Security to enable Developer Mode on any iPhone or iPad running iOS 16 or later today." /></head><body><p>Fintech &amp; Banking teams</p><p>Read the &lt;head&gt; tag</p></body></html>`
  const entityParsed = __translationWorkerTest.collectSegments(entityHtml)
  for (const translations of [
    entityParsed.segments.map((segment) => segment.text),
    entityParsed.segments.map((segment) => __translationWorkerTest.decodeHtmlEntities(segment.text)),
  ]) {
    const entityRendered = __translationWorkerTest.renderTranslatedHtml(entityParsed.parts, entityParsed.segments, translations)
    assert(!/&amp;(amp|gt|lt|quot|#39);/.test(entityRendered), 'Renderer double-escaped an HTML entity')
    assert(entityRendered.includes('Fintech &amp; Banking teams'), 'Renderer lost an escaped ampersand in body text')
    assert(entityRendered.includes('Read the &lt;head&gt; tag'), 'Renderer unescaped markup characters in body text')
    assert(entityRendered.includes('Settings &gt; Privacy &amp; Security'), 'Renderer lost escaped characters in a meta description')
  }

  const shortMeta = `<meta name="description" content="Privacy &amp; Security guide." />`
  const expandedMeta = __translationWorkerTest.expandShortMetaDescriptions(shortMeta, 'fr')
  assert(expandedMeta.includes('Privacy &amp; Security guide.') && !expandedMeta.includes('&amp;amp;'), 'Meta description expansion double-escaped an ampersand')

  const longDescription =
    'Free iPhone UDID finder that reads the identifier of your iPhone or iPad in seconds through Safari, without iTunes, Finder, Xcode or a Mac, including the device profile and a walkthrough.'
  const truncated = __translationWorkerTest.truncateSeoDescription(longDescription)
  assert(truncated.length <= 159, 'Truncated description is longer than the limit')
  assert(longDescription.startsWith(truncated.replace(/\.\.\.$/, '')), 'Truncated description is not a prefix of the source')
  const truncatedBody = truncated.replace(/\.\.\.$/, '')
  assert(truncated.endsWith('...') && truncatedBody !== truncated, 'A description without a full sentence in range must end with an ellipsis')
  assert(longDescription.charAt(truncatedBody.length) === ' ' || /[,;:]$/.test(longDescription.slice(0, truncatedBody.length + 1)), 'Description was cut in the middle of a word')

  const sentenceDescription = `${'Find the UDID of an iPhone or iPad from Safari in seconds, with no iTunes, Finder, Xcode or Mac, and copy it for your profile.'} ${'Then register the device in your Apple developer account today.'}`
  const sentenceTruncated = __translationWorkerTest.truncateSeoDescription(sentenceDescription)
  assert(sentenceTruncated.endsWith('profile.') && !sentenceTruncated.endsWith('...'), 'Description was not cut at the last full sentence')

  const structuredHtml = `<html><head><link rel="canonical" href="https://capgo.app/blog/post/" /><script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'NewsArticle',
        '@id': 'https://capgo.app/blog/post/#newsarticle',
        url: 'https://capgo.app/blog/post/',
        inLanguage: 'en',
        publisher: { '@type': 'Organization', '@id': 'https://capgo.app/#organization', url: 'https://capgo.app/' },
        mainEntityOfPage: { '@type': 'WebPage', '@id': 'https://capgo.app/blog/post/' },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': 'https://capgo.app/blog/post/#breadcrumb',
        itemListElement: [
          { '@type': 'ListItem', position: 1, item: { '@type': 'WebPage', '@id': 'https://capgo.app/', url: 'https://capgo.app/', name: 'Capgo' } },
          { '@type': 'ListItem', position: 2, item: { '@type': 'WebPage', '@id': 'https://capgo.app/blog/', url: 'https://capgo.app/blog/', name: 'Blog' } },
        ],
      },
    ],
  })}</script></head><body></body></html>`
  const structuredRendered = __translationWorkerTest.rewriteMetadataAndLinks(structuredHtml, new URL('https://capgo.app/fr/blog/post/'), 'fr')
  const structuredData = JSON.parse(structuredRendered.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? '{}')
  const [structuredArticle, structuredBreadcrumb] = structuredData['@graph']
  assert(structuredArticle.url === 'https://capgo.app/fr/blog/post/' && structuredArticle.inLanguage === 'fr', 'Article JSON-LD kept the English URL or language')
  assert(
    structuredArticle['@id'] === 'https://capgo.app/fr/blog/post/#newsarticle' && structuredArticle.mainEntityOfPage['@id'] === 'https://capgo.app/fr/blog/post/',
    'Article JSON-LD ids were not localized',
  )
  assert(
    structuredArticle.publisher.url === 'https://capgo.app/' && structuredArticle.publisher['@id'] === 'https://capgo.app/#organization',
    'Organization identity must keep its English URL',
  )
  assert(
    structuredBreadcrumb.itemListElement[0].item.url === 'https://capgo.app/fr/' && structuredBreadcrumb.itemListElement[1].item.url === 'https://capgo.app/fr/blog/',
    'Breadcrumb JSON-LD URLs were not localized',
  )

  const labelSource =
    '<html><body><nav aria-label="Breadcrumb"><a href="/blog/">Blog</a><a href="/blog/category/tutorial/">Tips &amp; Tricks</a></nav><img alt="Blog" src="/a.png" /></body></html>'
  const labelSegments = __translationWorkerTest.collectSegments(labelSource).segments
  const labelTranslations = labelSegments.map(
    (segment) => ({ Breadcrumb: 'Fil', Blog: segment.mode === 'attribute' ? 'Image du blog' : 'Blogue', 'Tips &amp; Tricks': 'Trucs &amp; astuces' })[segment.text] ?? segment.text,
  )
  const structuredLabels = __translationWorkerTest.collectStructuredDataLabels(labelSegments, labelTranslations)
  assert(structuredLabels.get('Blog') === 'Blogue', 'Visible text must win over attribute text for a structured data label')
  assert(structuredLabels.get('Tips & Tricks') === 'Trucs & astuces', 'Structured data labels must be keyed and stored without HTML entities')
  const fallbackSource = '<html><body><a href="/blog/">Blog</a><p>Tips\n   &amp; Tricks</p><span>Blog</span></body></html>'
  const fallbackSegments = __translationWorkerTest.collectSegments(fallbackSource).segments
  let blogSeen = 0
  const fallbackTranslations = fallbackSegments.map((segment) => {
    if (segment.text === 'Blog') return blogSeen++ === 0 ? 'Blog' : 'Blogue'
    return segment.text.startsWith('Tips') ? 'Trucs\n &amp; astuces' : segment.text
  })
  const fallbackLabels = __translationWorkerTest.collectStructuredDataLabels(fallbackSegments, fallbackTranslations)
  assert(fallbackLabels.get('Blog') === 'Blogue', 'A later translation must replace an earlier English fallback for the same label')
  assert(fallbackLabels.get('Tips & Tricks') === 'Trucs & astuces', 'Structured data labels must collapse whitespace in keys and values')

  const labelledHtml = structuredHtml.replace('"name":"Blog"', '"name":"Tips & Tricks"')
  const labelledData = JSON.parse(
    __translationWorkerTest
      .rewriteMetadataAndLinks(labelledHtml, new URL('https://capgo.app/fr/blog/post/'), 'fr', { structuredDataLabels: structuredLabels })
      .match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? '{}',
  )
  const labelledItems = labelledData['@graph'][1].itemListElement
  assert(labelledItems[1].item.name === 'Trucs & astuces', 'Breadcrumb JSON-LD name did not reuse the visible translation')
  assert(labelledItems[0].item.name === 'Capgo', 'Breadcrumb JSON-LD name without a visible translation must stay unchanged')
  assert(structuredBreadcrumb.itemListElement[1].item.name === 'Blog', 'Breadcrumb JSON-LD names must stay unchanged when no labels are passed')

  const schemaSource = `<html><head><meta name="description" content="App delivery guide" /><script type="application/ld+json">${JSON.stringify({
    '@graph': [
      { '@type': 'Article', headline: 'App delivery guide', description: 'Schema only description', author: { '@type': 'Person', name: 'Jane Smith' } },
      { '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: 'How does it work?', acceptedAnswer: { '@type': 'Answer', text: 'Install the plugin first.' } }] },
      { '@type': 'SoftwareApplication', name: 'Capgo', description: 'Send app updates', offers: { price: '12', priceCurrency: 'USD' } },
    ],
  })}</script></head><body><h1>App delivery guide</h1></body></html>`
  const schemaSegments = __translationWorkerTest.collectSegments(schemaSource).segments
  assert(schemaSegments.filter((item) => item.text === 'App delivery guide').length === 2, 'Schema duplicated text already available in title or metadata')
  assert(
    schemaSegments.some((item) => item.text === 'Schema only description'),
    'Schema-only copy was not collected',
  )
  assert(!schemaSegments.some((item) => item.text === 'Jane Smith' || item.text === 'USD'), 'Identity or commercial data entered translation')
  const schemaTranslations = schemaSegments.map(
    (item) =>
      ({
        'App delivery guide': 'Guide des mises à jour',
        'Schema only description': 'Description du guide',
        'How does it work?': 'Comment ça marche ?',
        'Install the plugin first.': 'Installez le plugin.',
        'Send app updates': 'Envoyez des mises à jour',
      })[item.text] ?? item.text,
  )
  const schemaOutput = __translationWorkerTest.rewriteMetadataAndLinks(schemaSource, new URL('https://capgo.app/fr/'), 'fr', {
    structuredDataLabels: __translationWorkerTest.collectStructuredDataLabels(schemaSegments, schemaTranslations),
  })
  const graph = JSON.parse(schemaOutput.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? '{}')['@graph']
  assert(graph[0].headline === 'Guide des mises à jour' && graph[0].description === 'Description du guide', 'Article text was not localized')
  assert(graph[1].mainEntity[0].name === 'Comment ça marche ?' && graph[1].mainEntity[0].acceptedAnswer.text === 'Installez le plugin.', 'FAQ text was not localized')
  assert(graph[2].description === 'Envoyez des mises à jour' && graph[2].offers.priceCurrency === 'USD', 'Product description or offer changed incorrectly')
  assert(graph[0].author.name === 'Jane Smith', 'Person identity was translated')
  for (const [locale, og] of Object.entries({ de: 'de_DE', es: 'es_ES', fr: 'fr_FR', id: 'id_ID', it: 'it_IT', ja: 'ja_JP', ko: 'ko_KR', zh: 'zh_CN' })) {
    const output = __translationWorkerTest.rewriteMetadataAndLinks(
      '<html><head><meta property="og:locale" content="en" /><meta property="og:locale:alternate" content="en" /></head></html>',
      new URL(`https://capgo.app/${locale}/docs/`),
      locale as any,
    )
    assert(output.includes(`property="og:locale" content="${og}"`), `Wrong Open Graph locale for ${locale}`)
    assert((output.match(/property="og:locale:alternate"/g) ?? []).length === 8, 'Incorrect alternate locale count')
    assert(
      __translationWorkerTest.rewriteMetadataAndLinks(output, new URL(`https://capgo.app/${locale}/docs/`), locale as any).match(/property="og:locale"/g)?.length === 1,
      'Locale rewrite is not idempotent',
    )
  }

  const homeStructuredHtml = `<html><head><script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'SoftwareApplication', url: 'https://capgo.app/', publisher: { '@id': 'https://capgo.app/#organization' } },
      { '@type': 'Organization', '@id': 'https://capgo.app/#organization', url: 'https://capgo.app/' },
      { '@type': 'WebSite', '@id': 'https://capgo.app/#website', url: 'https://capgo.app/', publisher: { '@id': 'https://capgo.app/#organization' } },
    ],
  })}</script></head><body></body></html>`
  const homeStructuredRendered = __translationWorkerTest.rewriteMetadataAndLinks(homeStructuredHtml, new URL('https://capgo.app/fr/'), 'fr')
  const [homeApp, homeOrganization, homeWebSite] = JSON.parse(homeStructuredRendered.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? '{}')['@graph']
  assert(homeApp.url === 'https://capgo.app/fr/', 'Homepage entity URL was not localized')
  assert(homeApp.publisher['@id'] === 'https://capgo.app/#organization', 'Homepage reference to the organization was localized')
  assert(homeOrganization.url === 'https://capgo.app/' && homeOrganization['@id'] === 'https://capgo.app/#organization', 'Organization identity changed on a translated homepage')
  assert(homeWebSite.url === 'https://capgo.app/' && homeWebSite['@id'] === 'https://capgo.app/#website', 'WebSite identity changed on a translated homepage')
}

// Only sitemap pages are translated; noindex pages and unknown paths never reach Workers AI.
{
  const gateHtml = (robots = '') => `<!doctype html><html lang="en"><head>${robots}<title>Hi</title></head><body><p>Hello world</p></body></html>`
  const sitemapEnv = (pages: Record<string, string>) =>
    ({
      WEB: { fetch: async (request: Request) => (pages[new URL(request.url).pathname] ? new Response(pages[new URL(request.url).pathname]) : new Response('', { status: 404 })) },
      DOCS: { fetch: async (request: Request) => (pages[new URL(request.url).pathname] ? new Response(pages[new URL(request.url).pathname]) : new Response('', { status: 404 })) },
    }) as unknown as Parameters<typeof __translationWorkerTest.untranslatablePageReason>[0]
  const gateEnv = sitemapEnv({
    '/sitemap-index.xml':
      '<sitemapindex><sitemap><loc>https://capgo.app/sitemap-0.xml</loc></sitemap><sitemap><loc>https://capgo.app/sitemap-docs-0.xml</loc></sitemap></sitemapindex>',
    '/sitemap-0.xml': '<urlset><url><loc>https://capgo.app/pricing/</loc></url><url><loc>https://capgo.app/fr/pricing/</loc></url></urlset>',
    '/sitemap-docs-0.xml': '<urlset><url><loc>https://capgo.app/docs/cli/</loc></url></urlset>',
  })
  const gateRequest = new Request('https://capgo.app/fr/pricing/')
  __translationWorkerTest.seedSitemapPathsForTest(null)
  assert(
    (await __translationWorkerTest.untranslatablePageReason(gateEnv, gateRequest, new URL('https://capgo.app/fr/pricing/'), gateHtml())) === null,
    'A sitemap page was skipped',
  )
  assert(
    (await __translationWorkerTest.untranslatablePageReason(gateEnv, gateRequest, new URL('https://capgo.app/ja/docs/cli'), gateHtml())) === null,
    'A docs sitemap page without a trailing slash was skipped',
  )
  assert(
    (await __translationWorkerTest.untranslatablePageReason(gateEnv, gateRequest, new URL('https://capgo.app/fr/redirtest.acx/ai/'), gateHtml())) === 'not-in-sitemap',
    'A bot probe path was translated',
  )
  assert(
    (await __translationWorkerTest.untranslatablePageReason(
      gateEnv,
      gateRequest,
      new URL('https://capgo.app/fr/pricing/'),
      gateHtml('<meta name="robots" content="noindex, follow">'),
    )) === 'noindex',
    'A noindex page was translated',
  )
  assert(
    (await __translationWorkerTest.untranslatablePageReason(gateEnv, gateRequest, new URL('https://capgo.app/fr/pricing/'), gateHtml('<meta name=robots content=noindex>'))) ===
      'noindex',
    'A noindex page with unquoted attributes was translated',
  )
  assert(
    (await __translationWorkerTest.untranslatablePageReason(
      gateEnv,
      gateRequest,
      new URL('https://capgo.app/fr/pricing/'),
      gateHtml('<meta name="robots" content="index, follow, max-image-preview:none">'),
    )) === null,
    'A max-image-preview:none directive was read as noindex',
  )
  __translationWorkerTest.seedSitemapPathsForTest(null)
  let sitemapFailed = false
  await __translationWorkerTest.untranslatablePageReason(sitemapEnv({}), gateRequest, new URL('https://capgo.app/fr/pricing/'), gateHtml()).catch(() => {
    sitemapFailed = true
  })
  assert(sitemapFailed, 'A missing sitemap did not fail so the queue retries later')
  for (const [label, pages] of [
    ['empty', { '/sitemap-index.xml': '<sitemapindex><sitemap><loc>https://capgo.app/sitemap-0.xml</loc></sitemap></sitemapindex>', '/sitemap-0.xml': '<urlset></urlset>' }],
    [
      'soft-404',
      {
        '/sitemap-index.xml': '<sitemapindex><sitemap><loc>https://capgo.app/sitemap-0.xml</loc></sitemap></sitemapindex>',
        '/sitemap-0.xml': '<!doctype html><html><body>Not found</body></html>',
      },
    ],
  ] as const) {
    __translationWorkerTest.seedSitemapPathsForTest(null)
    let failed = false
    await __translationWorkerTest.untranslatablePageReason(sitemapEnv(pages), gateRequest, new URL('https://capgo.app/fr/pricing/'), gateHtml()).catch(() => {
      failed = true
    })
    assert(failed, `An ${label} sitemap did not fail so the queue retries later`)
  }
  // Same English HTML, but the page leaves and rejoins the sitemap: the source hash must
  // change both ways so stored pages are refreshed instead of renewed.
  const sameHtml = gateHtml()
  const pricingUrl = new URL('https://capgo.app/fr/pricing/')
  __translationWorkerTest.seedSitemapPathsForTest(new Set(['/pricing/']))
  const listed = await __translationWorkerTest.eligibilityAwareSourceHash(gateEnv, gateRequest, pricingUrl, 'fr', sameHtml)
  __translationWorkerTest.seedSitemapPathsForTest(new Set(['/other/']))
  const unlisted = await __translationWorkerTest.eligibilityAwareSourceHash(gateEnv, gateRequest, pricingUrl, 'fr', sameHtml)
  assert(listed.skipReason === null && unlisted.skipReason === 'not-in-sitemap', 'Eligibility was not reported')
  assert(listed.hash !== unlisted.hash, 'A page leaving the sitemap kept its source hash, so its translation would be renewed')
  __translationWorkerTest.seedSitemapPathsForTest(null)
  const unreadable = await __translationWorkerTest.eligibilityAwareSourceHash(sitemapEnv({}), gateRequest, pricingUrl, 'fr', sameHtml)
  assert(unreadable.hash === listed.hash, 'An unreadable sitemap on the request path changed the source hash')
  __translationWorkerTest.seedSitemapPathsForTest('all')
}
console.log('Sitemap gate checks passed')

// Model freshness + cost optimization tests.
{
  assert(
    __translationWorkerTest.DEFAULT_MODEL === '@cf/deepseek-ai/deepseek-v4.1-flash-1017',
    'Default translation model should use fresh DeepSeek V4.1 Flash (created 2026-10-17)',
  )
  assert(__translationWorkerTest.aiRequestOptions(__translationWorkerTest.DEFAULT_MODEL).reasoning_effort === 'none', 'Default translation model must disable reasoning')

  // Unchanged proper nouns (2-24 words) must NOT trigger wasted single-text AI retries.
  let properNounAiCalls = 0
  const properNounStore = new Map<string, string>()
  const properNounEnv = {
    AI: {
      run: async (_model: string, input: { messages: Array<{ content: string }> }) => {
        properNounAiCalls += 1
        const payload = JSON.parse(input.messages[1].content) as { items?: Array<{ id: string; text: string }>; text?: string }
        if (payload.text !== undefined) {
          throw new Error('Unchanged proper noun triggered a redundant single-text AI call')
        }
        return {
          response: JSON.stringify({
            translations: Object.fromEntries((payload.items ?? []).map((item) => [item.id, item.text])),
          }),
        }
      },
    },
    TRANSLATION_STORE: {
      get: async (key: string) => (properNounStore.has(key) ? { text: async () => properNounStore.get(key) as string } : null),
      put: async (key: string, value: string) => {
        properNounStore.set(key, value)
      },
      delete: async (key: string) => {
        properNounStore.delete(key)
      },
    },
  } as unknown as Parameters<typeof __translationWorkerTest.translateBatchWithMemory>[0]
  __translationWorkerTest.clearIsolateTranslationMemory()
  const properNounResult = await __translationWorkerTest.translateBatchWithMemory(properNounEnv, 'fr', ['Apple App Store', 'Google Play Store', 'Apple App Store'])
  assert(properNounResult.join('|') === 'Apple App Store|Google Play Store|Apple App Store', 'Proper noun batch did not preserve output order')
  assert(properNounAiCalls === 1, `Expected 1 batch AI call for unchanged proper nouns, got ${properNounAiCalls}`)
}

// Durable Object daily AI budget circuit breaker + UTC day reset + coordinator /defer.
{
  const budgetStorage = new Map<string, unknown>()
  const deferredQueues: unknown[] = []
  const deferredQueueSends: Array<{ message: unknown; delaySeconds?: number }> = []
  const budgetCoordinator = new TranslationCoordinator(
    {
      storage: {
        get: async (key: string) => budgetStorage.get(key),
        put: async (key: string, value: unknown) => {
          budgetStorage.set(key, value)
        },
        delete: async (key: string) => budgetStorage.delete(key),
      },
    },
    {
      TRANSLATION_QUEUE: {
        send: async (message: unknown, options?: { delaySeconds?: number }) => {
          deferredQueueSends.push({ message, delaySeconds: options?.delaySeconds })
          deferredQueues.push(message)
        },
      },
    } as any,
  )

  const consume = async (tokens: number, callLimit: number, tokenLimit: number) =>
    (await (
      await budgetCoordinator.fetch(
        new Request('https://translation-coordinator/budget/consume', {
          method: 'POST',
          body: JSON.stringify({ tokens, callLimit, tokenLimit }),
        }),
      )
    ).json()) as { allowed: boolean; calls: number; tokens: number; resetAt: number }

  const first = await consume(1000, 2, 2500)
  assert(first.allowed && first.calls === 1 && first.tokens === 1000, 'First budget consume should succeed')
  const second = await consume(1000, 2, 2500)
  assert(second.allowed && second.calls === 2 && second.tokens === 2000, 'Second budget consume should succeed')
  const thirdCallBlocked = await consume(100, 2, 2500)
  assert(!thirdCallBlocked.allowed && thirdCallBlocked.calls === 2, 'Call limit did not trip circuit breaker')
  const tokenBlocked = await consume(600, 10, 2500)
  assert(!tokenBlocked.allowed && tokenBlocked.tokens === 2000, 'Token limit did not trip circuit breaker')

  // Advancing past UTC midnight resets the daily counter automatically.
  const realNow = Date.now
  try {
    Date.now = () => first.resetAt + 1000
    const nextDay = await consume(1000, 2, 2500)
    assert(nextDay.allowed && nextDay.calls === 1 && nextDay.tokens === 1000, 'Daily AI budget did not reset on the next UTC day')
  } finally {
    Date.now = realNow
  }

  // Coordinator /defer blocks re-enqueueing until deferUntil, then allows re-enqueueing after UTC reset.
  const deferJob = {
    url: 'https://capgo.app/fr/budget-test/',
    locale: 'fr',
    cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
    reason: 'stale',
    sourceHash: '1'.repeat(64),
  }
  const enqRes = await budgetCoordinator.fetch(new Request('https://translation-coordinator/enqueue', { method: 'POST', body: JSON.stringify(deferJob) }))
  assert((await enqRes.json()).queued === true, 'Initial enqueue before defer failed')
  const queuedJob = deferredQueues[0] as Record<string, unknown>
  const claimedJob = { ...queuedJob, attemptId: 'budget-attempt' }
  const claimRes = await budgetCoordinator.fetch(new Request('https://translation-coordinator/claim', { method: 'POST', body: JSON.stringify(claimedJob) }))
  assert((await claimRes.json()).claimed === true, 'Could not claim job before defer')
  const deferUntil = Date.now() + 6 * 60 * 60 * 1000
  const deferRes = await budgetCoordinator.fetch(
    new Request('https://translation-coordinator/defer', {
      method: 'POST',
      body: JSON.stringify({ ...claimedJob, deferUntil }),
    }),
  )
  assert((await deferRes.json()).cleared === true, 'Coordinator /defer did not clear active lease')
  const deferredClaimRes = await budgetCoordinator.fetch(
    new Request('https://translation-coordinator/claim', { method: 'POST', body: JSON.stringify(claimedJob) }),
  )
  const deferredClaim = (await deferredClaimRes.json()) as { claimed?: boolean; deferredUntil?: number }
  assert(deferredClaim.claimed === false && deferredClaim.deferredUntil === deferUntil, 'Deferred claim did not surface deferredUntil')
  const sixHoursFromNow = Date.now() + 6 * 60 * 60 * 1000
  assert(
    __translationWorkerTest.translationDeferRetryDelaySeconds(sixHoursFromNow) > 3600,
    'Budget defer retry must not be capped at one hour when reset is later',
  )
  assert(
    __translationWorkerTest.translationDeferRetryDelaySeconds(sixHoursFromNow) <= __translationWorkerTest.TRANSLATION_QUEUE_MAX_RETRY_DELAY_SECONDS,
    'Budget defer retry exceeded queue max delay',
  )
  assert(__translationWorkerTest.translationQueueCanMessageRetry({ attempts: 1, retry: () => {} }), 'First delivery should allow queue retry')
  assert(
    !__translationWorkerTest.translationQueueCanMessageRetry({ attempts: __translationWorkerTest.TRANSLATION_QUEUE_MAX_DELIVERIES, retry: () => {} }),
    'Exhausted queue deliveries must redispatch instead of message.retry',
  )
  const beforeReschedule = deferredQueues.length
  const rescheduleRes = await budgetCoordinator.fetch(
    new Request('https://translation-coordinator/reschedule', { method: 'POST', body: JSON.stringify(claimedJob) }),
  )
  assert((await rescheduleRes.json()).queued === true, 'Coordinator /reschedule failed to enqueue continuation')
  assert(deferredQueues.length === beforeReschedule + 1, 'Reschedule did not send a fresh queue message')
  {
    const lastSend = deferredQueueSends[deferredQueueSends.length - 1]
    assert(lastSend?.delaySeconds !== undefined && lastSend.delaySeconds > 60, 'Reschedule must delay queue delivery until deferUntil')
  }
  const blockedPriority = await budgetCoordinator.fetch(
    new Request('https://translation-coordinator/enqueue', {
      method: 'POST',
      body: JSON.stringify({ ...deferJob, priority: true, sourceHash: '2'.repeat(64) }),
    }),
  )
  {
    const body = (await blockedPriority.json()) as { queued?: boolean; coordinatorDeferred?: boolean }
    assert(body.queued === false && body.coordinatorDeferred === true, 'Deferred job was re-enqueued before deferUntil')
  }
  try {
    Date.now = () => deferUntil + 1000
    const afterReset = await budgetCoordinator.fetch(new Request('https://translation-coordinator/enqueue', { method: 'POST', body: JSON.stringify(deferJob) }))
    assert((await afterReset.json()).queued === true, 'Deferred job could not re-enqueue after deferUntil passed')
  } finally {
    Date.now = realNow
  }
}

// End-to-end R2 op reduction, page-wide missing-segment batching, Cache API fronting, and budget fail-open.
{
  const savedCaches = Object.getOwnPropertyDescriptor(globalThis, 'caches')
  const edgeStore = new Map<string, Response>()
  const edgeKeyOf = (key: RequestInfo | URL): string => (typeof key === 'string' ? key : key instanceof URL ? key.toString() : key.url)
  Object.defineProperty(globalThis, 'caches', {
    configurable: true,
    value: {
      default: {
        match: async (key: RequestInfo | URL) => edgeStore.get(edgeKeyOf(key))?.clone(),
        put: async (key: RequestInfo | URL, response: Response) => {
          edgeStore.set(edgeKeyOf(key), response.clone())
        },
        delete: async (key: RequestInfo | URL) => edgeStore.delete(edgeKeyOf(key)),
      },
    },
  })
  try {
    const r2 = new Map<string, string>()
    const r2Stats = { gets: 0, puts: 0, deletes: 0, stateGets: 0, statePuts: 0, stateDeletes: 0, memoryGets: 0, readinessPuts: 0 }
    let aiCallCount = 0
    const aiBatchSizes: number[] = []
    const makeHtml = (topText: string, bottomText: string, assetHash: string) =>
      `<!doctype html><html lang="en"><head><title>Capgo Cost Test</title><link rel="stylesheet" href="/_astro/app.${assetHash}.css"></head><body><nav><a href="/pricing/">Pricing</a><a href="/blog/">Blog</a><a href="/enterprise/">Enterprise</a></nav><main><h1>${topText}</h1>${Array.from({ length: 45 }, (_, i) => `<p>Shared paragraph number ${i} explains reliable mobile live updates for teams.</p>`).join('')}<p>${bottomText}</p></main></body></html>`

    let currentHtml = makeHtml('Top heading original', 'Bottom copy original', 'aaa111')
    const testEnv = {
      AI: {
        run: async (_model: string, input: { messages: Array<{ content: string }> }) => {
          aiCallCount += 1
          const payload = JSON.parse(input.messages[1].content) as { items?: Array<{ id: string; text: string }>; text?: string }
          if (payload.text !== undefined) return { response: `FR ${payload.text}` }
          const items = payload.items ?? []
          aiBatchSizes.push(items.length)
          return {
            response: JSON.stringify({
              translations: Object.fromEntries(items.map((item) => [item.id, `FR ${item.text}`])),
            }),
          }
        },
      },
      WEB: {
        fetch: async () => new Response(currentHtml, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
      },
      DOCS: {
        fetch: async () => new Response('', { status: 404 }),
      },
      TRANSLATION_QUEUE: {
        send: async () => {},
      },
      TRANSLATION_STORE: {
        get: async (key: string) => {
          r2Stats.gets += 1
          if (key.startsWith('state/')) r2Stats.stateGets += 1
          if (key.startsWith('memory/')) r2Stats.memoryGets += 1
          const val = r2.get(key)
          return val === undefined ? null : { text: async () => val }
        },
        put: async (key: string, value: string) => {
          r2Stats.puts += 1
          if (key.startsWith('state/')) r2Stats.statePuts += 1
          if (key.startsWith('readiness/')) r2Stats.readinessPuts += 1
          r2.set(key, value)
        },
        delete: async (key: string) => {
          r2Stats.deletes += 1
          if (key.startsWith('state/')) r2Stats.stateDeletes += 1
          r2.delete(key)
        },
      },
    }

    const job = {
      url: 'https://capgo.app/fr/cost-opt/',
      locale: 'fr',
      cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
      reason: 'miss',
    }
    __translationWorkerTest.clearIsolateTranslationMemory()
    await worker.queue({ messages: [{ body: job as any }] }, testEnv as any)
    assert(r2Stats.stateGets === 0 && r2Stats.statePuts === 0 && r2Stats.stateDeletes === 0, 'Initial single-job page translation performed unnecessary state/ R2 operations')
    const costOptManifestKey = await translationReadinessManifestKey(new URL(job.url))
    assert(r2Stats.readinessPuts === 1, `Expected 1 readiness manifest PUT on initial page translation, got ${r2Stats.readinessPuts}`)
    assert(
      JSON.stringify(JSON.parse(r2.get(costOptManifestKey) ?? '{}').locales) === JSON.stringify(['en', 'fr']),
      'Initial page translation did not populate the readiness manifest with fr',
    )

    // Deploy changes asset hash AND edits 2 strings at opposite ends of a 50-segment page:
    // page-wide missing-segment batching must translate BOTH in ONE single Workers AI call,
    // with ZERO state/ R2 ops and ZERO memory/ R2 GETs (all unchanged segments come from pageMemory).
    currentHtml = makeHtml('Top heading edited today', 'Bottom copy edited today', 'bbb222')
    r2Stats.gets = r2Stats.puts = r2Stats.deletes = r2Stats.stateGets = r2Stats.statePuts = r2Stats.stateDeletes = r2Stats.memoryGets = r2Stats.readinessPuts = 0
    aiCallCount = 0
    aiBatchSizes.length = 0
    edgeStore.clear()
    __translationWorkerTest.clearIsolateTranslationMemory()
    await worker.queue({ messages: [{ body: { ...job, reason: 'stale', sourceHash: 'deploy-2' } as any }] }, testEnv as any)
    assert(aiCallCount === 1, `Expected 1 combined AI call for 2 scattered edited segments, got ${aiCallCount}`)
    assert(aiBatchSizes[0] === 2, `Expected the single AI call to contain only the 2 edited segments, got ${aiBatchSizes[0]}`)
    assert(r2Stats.stateGets === 0 && r2Stats.statePuts === 0 && r2Stats.stateDeletes === 0, 'Deploy rebuild performed unnecessary state/ R2 operations')
    assert(r2Stats.readinessPuts === 0, `Deploy rebuild of an already-ready locale should not rewrite the readiness manifest, got ${r2Stats.readinessPuts}`)
    // 2 memory GETs + 2 miss GETs for the 2 brand-new segments; 0 memory GETs for the 48 unchanged segments.
    assert(r2Stats.memoryGets <= 4, `Expected <=4 memory R2 GETs for 2 new segments, got ${r2Stats.memoryGets}`)

    // Cache API fronts R2 memory reads across cold isolates: a brand-new URL reusing those segments
    // hits caches.default instead of R2.
    __translationWorkerTest.clearIsolateTranslationMemory()
    const footerText = 'Shared paragraph number 0 explains reliable mobile live updates for teams.'
    const footerKey = await __translationWorkerTest.translationMemoryKey('fr', footerText, '')
    // Seed edge cache via one read, then clear isolate memory and verify 0 R2 reads on the next call.
    await __translationWorkerTest.translateBatchWithMemory(testEnv as any, 'fr', [footerText])
    __translationWorkerTest.clearIsolateTranslationMemory()
    const memoryGetsBeforeEdgeHit = r2Stats.memoryGets
    const edgeReused = await __translationWorkerTest.translateBatchWithMemory(testEnv as any, 'fr', [footerText])
    assert(edgeReused[0] === `FR ${footerText}`, 'Edge-cached memory entry returned wrong translation')
    assert(r2Stats.memoryGets === memoryGetsBeforeEdgeHit, 'Memory entry cached in caches.default still hit R2')
    assert(edgeStore.has(__translationWorkerTest.memoryCacheKey(footerKey).url), 'Memory entry was not stored in caches.default')

    // Negative R2 miss cache: repeated hits to an untranslated URL only check R2 once within 5 minutes.
    const missingUrl = 'https://capgo.app/fr/bot-hammer-missing/'
    const getsBeforeMissBurst = r2Stats.gets
    await worker.fetch(new Request(missingUrl), testEnv as any)
    await worker.fetch(new Request(missingUrl), testEnv as any)
    await worker.fetch(new Request(missingUrl), testEnv as any)
    assert(r2Stats.gets - getsBeforeMissBurst === 1, `Expected 1 R2 GET for repeated missing-page burst, got ${r2Stats.gets - getsBeforeMissBurst}`)
    const missCacheEntry = [...edgeStore.entries()].find(([key]) => key.includes('__capgo_translation_r2_miss') && key.includes('/fr/bot-hammer-missing/'))?.[1]
    assert(missCacheEntry?.headers.get('Cache-Control') === 'public, max-age=300', 'Negative R2 miss cache must use 5-minute TTL (max-age=300)')

    // Source freshness check marker uses 2-hour TTL (max-age=7200) to avoid redundant origin fetches.
    const sourceCheckTasks: Promise<unknown>[] = []
    await worker.fetch(new Request(job.url), testEnv as any, {
      waitUntil: (task: Promise<unknown>) => sourceCheckTasks.push(task),
    })
    await Promise.all(sourceCheckTasks)
    const sourceCheckEntry = edgeStore.get(__translationWorkerTest.sourceCheckKeyFor(new URL(job.url), 'fr').url)
    assert(sourceCheckEntry?.headers.get('Cache-Control') === 'public, max-age=7200', 'Source freshness check marker must use 2-hour TTL (max-age=7200)')

    // Daily AI budget circuit breaker in queue: when tripped, defer coordinator and retry the message after reset.
    let retriedOnBudget = false
    const budgetEnv = {
      ...testEnv,
      TRANSLATION_DAILY_AI_CALL_LIMIT: '1',
      AI: {
        run: async () => {
          throw new Error('AI should not run once daily budget is exhausted')
        },
      },
    }
    // Exhaust the 1-call isolate budget for budgetEnv using a single dummy call first.
    let exhaustedCalls = 0
    const limitedEnv = {
      ...testEnv,
      TRANSLATION_DAILY_AI_CALL_LIMIT: '1',
      AI: {
        run: async (_model: string, input: { messages: Array<{ content: string }> }) => {
          exhaustedCalls += 1
          const payload = JSON.parse(input.messages[1].content) as { items: Array<{ id: string; text: string }> }
          return { response: JSON.stringify({ translations: Object.fromEntries(payload.items.map((i) => [i.id, `FR ${i.text}`])) }) }
        },
      },
    }
    __translationWorkerTest.clearIsolateTranslationMemory()
    await __translationWorkerTest.translateBatchWithMemory(limitedEnv as any, 'fr', ['Unique budget seed one'])
    assert(exhaustedCalls === 1, 'First call within budget did not execute')
    const budgetResetAt = Date.now() + 3_600_000
    await __translationWorkerTest.rememberDailyAiBudgetExhausted(limitedEnv as any, {
      allowed: false,
      day: new Date().toISOString().slice(0, 10),
      calls: 1,
      callLimit: 1,
      tokens: 0,
      tokenLimit: 4_000_000,
      resetAt: budgetResetAt,
    })
    currentHtml = makeHtml('Brand new budget blocked heading', 'Brand new budget blocked footer', 'ccc333')
    await worker.queue(
      {
        messages: [
          {
            body: { ...job, reason: 'stale', sourceHash: 'deploy-3' } as any,
            retry: () => {
              retriedOnBudget = true
            },
          },
        ],
      },
      limitedEnv as any,
    )
    assert(exhaustedCalls === 1, 'Queue job called Workers AI after daily budget was exhausted')
    assert(retriedOnBudget, 'Budget-exceeded queue job must retry after deferral instead of being dropped')
    // Existing translated page from deploy-2 is still served cleanly (fail open).
    const failOpenTasks: Promise<unknown>[] = []
    const failOpenResponse = await worker.fetch(new Request('https://capgo.app/fr/cost-opt/'), budgetEnv as any, {
      waitUntil: (task: Promise<unknown>) => failOpenTasks.push(task),
    })
    await Promise.all(failOpenTasks)
    const failOpenBody = await failOpenResponse.text()
    assert(failOpenResponse.status === 200 && failOpenBody.includes('FR Top heading edited today'), 'Existing translated page was not preserved when budget tripped')

    // Failed readiness manifest update after a successful page write must retry the queue job
    // and reconcile the manifest on retry even when the stored page is already fresh.
    const reconcileUrl = 'https://capgo.app/reconcile-manifest/'
    const reconcileHtml = makeHtml('Reconcile heading', 'Reconcile body', 'ddd444')
    const reconcileManifestKey = await translationReadinessManifestKey(new URL(reconcileUrl))
    r2.set(reconcileManifestKey, JSON.stringify({ locales: ['en', 'de'], updatedAt: 1 }))
    let failNextManifestPut = true
    let reconcileAiCalls = 0
    let reconcilePagePuts = 0
    const reconcileEnv = {
      ...testEnv,
      WEB: {
        fetch: () => Promise.resolve(new Response(reconcileHtml, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } })),
      },
      TRANSLATION_STORE: {
        ...testEnv.TRANSLATION_STORE,
        put: (key: string, value: string) => {
          if (key.startsWith('pages/')) reconcilePagePuts += 1
          if (key === reconcileManifestKey && failNextManifestPut) {
            failNextManifestPut = false
            return Promise.reject(new Error('Transient R2 manifest write failure'))
          }
          r2.set(key, value)
          return Promise.resolve()
        },
      },
      AI: {
        run: (_model: string, input: { messages: Array<{ content: string }> }) => {
          reconcileAiCalls += 1
          const payload = JSON.parse(input.messages[1].content) as { items: Array<{ id: string; text: string }> }
          return Promise.resolve({ response: JSON.stringify({ translations: Object.fromEntries(payload.items.map((i) => [i.id, `FR ${i.text}`])) }) })
        },
      },
    }
    const reconcileJob = {
      url: reconcileUrl,
      locale: 'fr' as const,
      cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
      reason: 'miss' as const,
      jobId: 'reconcile-job-1',
    }
    let attempt1Retried = false
    await worker.queue(
      {
        messages: [
          {
            body: reconcileJob as any,
            attempts: 1,
            retry: () => {
              attempt1Retried = true
            },
          },
        ],
      },
      reconcileEnv as any,
    )
    assert(attempt1Retried, 'Queue job did not retry when readiness manifest update failed after page write')
    assert(reconcilePagePuts === 1 && reconcileAiCalls === 1, 'Expected initial page write and AI call before manifest failure')
    assert(!JSON.parse(r2.get(reconcileManifestKey)!).locales.includes('fr'), 'Manifest should not include fr before retry succeeds')

    // Attempt 2 hits the fresh-page guard (0 extra AI calls, 0 extra page PUTs) and reconciles the manifest.
    let attempt2Retried = false
    await worker.queue(
      {
        messages: [
          {
            body: reconcileJob as any,
            attempts: 2,
            retry: () => {
              attempt2Retried = true
            },
          },
        ],
      },
      reconcileEnv as any,
    )
    assert(!attempt2Retried, 'Manifest reconciliation retry unexpectedly failed')
    assert(reconcilePagePuts === 1 && reconcileAiCalls === 1, 'Retry should reuse fresh page without re-translating or rewriting the page')
    assert(JSON.parse(r2.get(reconcileManifestKey)!).locales.includes('fr'), 'Fresh-page retry did not reconcile missing fr locale into manifest')

    // Failed readiness manifest update after a 404 purge deletes the stored page must also retry
    // and remove the deleted locale from the manifest even though storedPage is now null.
    let failNextPurgeManifestPut = true
    const purgeReconcileEnv = {
      ...testEnv,
      WEB: {
        fetch: () => Promise.resolve(new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } })),
      },
      TRANSLATION_STORE: {
        ...testEnv.TRANSLATION_STORE,
        put: (key: string, value: string) => {
          if (key === reconcileManifestKey && failNextPurgeManifestPut) {
            failNextPurgeManifestPut = false
            return Promise.reject(new Error('Transient R2 manifest write failure on purge'))
          }
          r2.set(key, value)
          return Promise.resolve()
        },
      },
    }
    const purgeReconcileJob = {
      url: reconcileUrl,
      locale: 'fr' as const,
      cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
      reason: 'stale' as const,
      sourceHash: 'removed-404',
      jobId: 'reconcile-purge-job-1',
    }
    const reconcilePageKey = await __translationWorkerTest.translationStoreKey('pages', new URL('https://capgo.app/fr/reconcile-manifest/'), 'fr')
    assert(r2.has(reconcilePageKey), 'Expected stored translated page before purge retry test')
    let purgeAttempt1Retried = false
    await worker.queue(
      {
        messages: [
          {
            body: purgeReconcileJob as any,
            attempts: 1,
            retry: () => {
              purgeAttempt1Retried = true
            },
          },
        ],
      },
      purgeReconcileEnv as any,
    )
    assert(purgeAttempt1Retried, 'Purge job did not retry when manifest sync failed after page deletion')
    assert(!r2.has(reconcilePageKey), 'Page should already be deleted after purge attempt 1')
    assert(JSON.parse(r2.get(reconcileManifestKey)!).locales.includes('fr'), 'Manifest should still have stale fr before purge retry')

    let purgeAttempt2Retried = false
    await worker.queue(
      {
        messages: [
          {
            body: purgeReconcileJob as any,
            attempts: 2,
            retry: () => {
              purgeAttempt2Retried = true
            },
          },
        ],
      },
      purgeReconcileEnv as any,
    )
    assert(!purgeAttempt2Retried, 'Purge retry failed to reconcile manifest when page was already absent')
    assert(!JSON.parse(r2.get(reconcileManifestKey)!).locales.includes('fr'), 'Purge retry left deleted fr locale in readiness manifest')
    assert(JSON.parse(r2.get(reconcileManifestKey)!).locales.includes('de'), 'Purge retry should preserve unrelated de locale in readiness manifest')
  } finally {
    if (savedCaches) Object.defineProperty(globalThis, 'caches', savedCaches)
    else delete (globalThis as { caches?: unknown }).caches
  }
}
console.log('Cost optimization and circuit breaker checks passed')

{
  // Corrupted/mangled placeholder normalization and rejection (including live-observed "__CAPGO__" and "CAPGO_KEEP_0")
  const flutterflowSource = 'No. Capgo live updates work for Capacitor, Cordova, and Electron apps. Flutter teams can look at Shorebird for code push.'
  const flutterflowProtected = __translationWorkerTest.protectTranslationTokens(flutterflowSource)
  const inventedDunder = flutterflowProtected.restoreOrSource(
    'No. Le __CAPGO_KEEP_0__ live updates di __CAPGO__ funzionano per app __CAPGO_KEEP_1__, Cordova ed Electron. I team Flutter possono provare Shorebird per __CAPGO_KEEP_2__ push.',
  )
  assert(inventedDunder.text === flutterflowSource && inventedDunder.missingTokens.includes('stray placeholder'), 'Invented __CAPGO__ placeholder leaked past restoreOrSource')

  const homeNoToken = __translationWorkerTest.protectTranslationTokens('Home')
  for (const corrupted of ['rumah CAPGO_KEEP_0', 'rumah _CAPGO_KEEP_0_', 'rumah __CAPGO__', 'rumah _CAPGO_', 'rumah __KEEP_0__', 'rumah KEEP_0', 'rumah CAPGO_0']) {
    const res = homeNoToken.restoreOrSource(corrupted)
    assert(res.text === 'Home' && res.missingTokens.includes('stray placeholder'), `Corrupted placeholder was not rejected: ${corrupted}`)
  }

  // Stripped, padded (including next to a suffix), or fullwidth underscores on a valid placeholder index are safely normalized and restored.
  const capgoHome = __translationWorkerTest.protectTranslationTokens('Capgo Home')
  assert(capgoHome.restoreOrSource('Beranda CAPGO_KEEP_0').text === 'Beranda Capgo', 'Stripped-underscore valid placeholder was not restored')
  assert(capgoHome.restoreOrSource('Beranda _CAPGO_KEEP_0_').text === 'Beranda Capgo', 'Single-underscore valid placeholder was not restored')
  assert(capgoHome.restoreOrSource('＿＿CAPGO_KEEP_0＿＿ ホーム').text === 'Capgo ホーム', 'Fullwidth-underscore valid placeholder was not restored')
  assert(capgoHome.restoreOrSource('Beranda CAPGO_KEEP_9').text === 'Capgo Home', 'Out-of-range stripped placeholder was accepted instead of rejected')
  const capgoPossessive = __translationWorkerTest.protectTranslationTokens("Capgo's features")
  assert(
    capgoPossessive.restoreOrSource('____CAPGO_KEEP_0__s Funktionen').text === 'Capgos Funktionen',
    'Padded canonical placeholder followed by a suffix was not normalized cleanly',
  )

  // Normal English prose and JS identifiers must not trip the stray placeholder guard.
  assert(
    !__translationWorkerTest.hasStrayPlaceholder('How does Capgo keep live updates secure?', 'Comment Capgo garde les mises à jour sécurisées ?'),
    'Normal English phrase "Capgo keep" tripped stray placeholder check',
  )
  assert(!__translationWorkerTest.hasStrayPlaceholder('app-capgo-keepawake', 'app-capgo-keepawake'), 'Slug "capgo-keepawake" tripped stray placeholder check')
  assert(
    !__translationWorkerTest.hasStrayPlaceholder('Use __capgoGetAttributionPostHogProps()', 'Utiliser __capgoGetAttributionPostHogProps()'),
    'JS identifier prefix tripped stray placeholder check',
  )
  assert(
    !__translationWorkerTest.keepsTranslationPlaceholders('No. __CAPGO_KEEP_0__ live updates', 'No. Le __CAPGO_KEEP_0__ live updates di __CAPGO__'),
    'keepsTranslationPlaceholders accepted an invented __CAPGO__ token',
  )

  // Cross-script leakage guard (DeepSeek Chinese/Korean/Japanese leakage)
  assert(__translationWorkerTest.hasUnexpectedScript('Designed around Expo and React Native', 'dirancang围绕 Expo dan React Native', 'id'), 'Chinese leak in Indonesian was missed')
  assert(
    __translationWorkerTest.hasUnexpectedScript('Pricing options to fit different needs', 'opciones de precios para满足不同 necesidades', 'es'),
    'Chinese leak in Spanish was missed',
  )
  assert(
    __translationWorkerTest.hasUnexpectedScript('Solo is priced by country using PPP', 'Solo는 구매력平价(PPP)에 따라 국가별로 가격이 책정됩니다', 'ko'),
    'Chinese leak in Korean was missed',
  )
  assert(__translationWorkerTest.hasUnexpectedScript('Part of Studio App Center suite', 'Studio App Center スイートの 일부로', 'ko'), 'Japanese kana leak in Korean was missed')
  assert(__translationWorkerTest.hasUnexpectedScript('Capacitor smartphone app', 'Capacitor 製のス마트フォンアプリ', 'ja'), 'Korean Hangul leak in Japanese was missed')
  assert(
    !__translationWorkerTest.hasUnexpectedScript('ICP filing (备案) like 京ICP备XXXXXXXX号', 'ICP-Registrierung (备案) wie 京ICP备XXXXXXXX号', 'de'),
    'Chinese characters present in English source were falsely flagged in German',
  )
  assert(
    !__translationWorkerTest.hasUnexpectedScript('ICP filing (&#22791;&#26696;)', 'ICP-Anmeldung (备案)', 'de'),
    'Decimal numeric character references in source were not decoded before script check',
  )
  assert(
    !__translationWorkerTest.hasUnexpectedScript('ICP filing (&#x5907;&#x6848;)', 'ICP-Anmeldung (备案)', 'de'),
    'Hex numeric character references in source were not decoded before script check',
  )
  assert(
    !__translationWorkerTest.hasUnexpectedScript('Download Снежная Королева on Play Store', 'Télécharger Снежная Королева sur le Play Store', 'fr'),
    'Cyrillic app name present in English source was falsely flagged in French',
  )

  // Self-healing memory read: poisoned R2 memory entries (corrupted placeholder or unexpected script) are ignored and retranslated.
  __translationWorkerTest.clearIsolateTranslationMemory()
  const store = new Map<string, string>()
  let calls = 0
  let nextScriptOutput = 'Solo는 구매력 평가(PPP)에 따라 국가별로 가격이 책정됩니다'
  let singleTextResponses: string[] | null = null
  const singleTextSystemPrompts: string[] = []
  const selfHealEnv = {
    AI: {
      run: (_model: string, input: { messages: Array<{ content: string }> }) => {
        calls += 1
        const payload = JSON.parse(input.messages[1].content) as { items?: Array<{ id: string; text: string }>; text?: string }
        if (payload.items) {
          const translations: Record<string, string> = {}
          for (const item of payload.items) {
            translations[item.id] =
              item.text.includes('PPP') || item.text.includes('updates in minutes') || item.text.includes('empty retry')
                ? nextScriptOutput
                : item.text.replace('Deploy with', 'Distribuisci con')
          }
          return Promise.resolve({ response: JSON.stringify({ translations }) })
        }
        singleTextSystemPrompts.push(input.messages[0].content)
        const response = singleTextResponses && singleTextResponses.length > 0 ? (singleTextResponses.shift() ?? '') : nextScriptOutput
        return Promise.resolve({ response })
      },
    },
    TRANSLATION_STORE: {
      get: (key: string) => {
        const value = store.get(key)
        return Promise.resolve(value === undefined ? null : { text: () => Promise.resolve(value) })
      },
      put: (key: string, value: string) => {
        store.set(key, value)
        return Promise.resolve()
      },
      delete: (key: string) => {
        store.delete(key)
        return Promise.resolve()
      },
    },
  } as unknown as Parameters<typeof __translationWorkerTest.translateBatchWithMemory>[0]

  const poisonedPlaceholderSource = 'Deploy with Capgo today'
  const poisonedPlaceholderKey = await __translationWorkerTest.translationMemoryKey('it', poisonedPlaceholderSource, '')
  store.set(poisonedPlaceholderKey, 'Distribuisci con __CAPGO__ oggi')
  const healedPlaceholder = await __translationWorkerTest.translateBatchWithMemory(selfHealEnv, 'it', [poisonedPlaceholderSource])
  assert(
    healedPlaceholder[0] === 'Distribuisci con Capgo today' && store.get(poisonedPlaceholderKey) === 'Distribuisci con Capgo today',
    'Poisoned __CAPGO__ memory entry was not self-healed',
  )

  const poisonedScriptSource = 'Solo is priced by country using PPP'
  const poisonedScriptKey = await __translationWorkerTest.translationMemoryKey('ko', poisonedScriptSource, '')
  store.set(poisonedScriptKey, 'Solo는 구매력平价(PPP)에 따라 국가별로 가격이 책정됩니다')
  const pageMem = new Map([[__translationWorkerTest.pageMemoryName(poisonedScriptKey), 'Solo는 구매력平价(PPP)에 따라 국가별로 가격이 책정됩니다']])
  const healedScript = await __translationWorkerTest.translateBatchWithMemory(selfHealEnv, 'ko', [poisonedScriptSource], '', pageMem)
  assert(
    healedScript[0] === 'Solo는 구매력 평가(PPP)에 따라 국가별로 가격이 책정됩니다' && store.get(poisonedScriptKey) === 'Solo는 구매력 평가(PPP)에 따라 국가별로 가격이 책정됩니다',
    'Poisoned Chinese-in-Korean page/R2 memory entry was not self-healed',
  )
  assert(calls === 2, `Expected exactly 2 healing AI calls, got ${calls}`)

  // Persistent unexpected script leak triggers single-text retry with corrective prompt on the first retry,
  // then falls back to English source and is never saved to R2 memory.
  const alwaysLeaksSource = 'Secure your app updates in minutes'
  const alwaysLeaksKey = await __translationWorkerTest.translationMemoryKey('ko', alwaysLeaksSource, '')
  nextScriptOutput = '몇 분 만에 앱 업데이트를 保护하세요'
  singleTextSystemPrompts.length = 0
  const leakedFallback = await __translationWorkerTest.translateBatchWithMemory(selfHealEnv, 'ko', [alwaysLeaksSource])
  assert(
    singleTextSystemPrompts.length >= 1 && singleTextSystemPrompts[0].includes('mixed in characters from another script/language'),
    'First single-text retry after batch unexpected-script leak did not include corrective script instruction',
  )
  assert(leakedFallback[0] === alwaysLeaksSource && !store.has(alwaysLeaksKey), 'Unexpected script leak was served or stored in translation memory')

  // If the first single-text retry leaks an unexpected script and the next retry returns empty text,
  // preserve the script rejection and fall back to English source instead of throwing.
  const leakThenEmptySource = 'Handle empty retry after script leak'
  const leakThenEmptyKey = await __translationWorkerTest.translationMemoryKey('ko', leakThenEmptySource, '')
  nextScriptOutput = '스크립트 유출 保护 후 재시도'
  singleTextResponses = ['스크립트 유출 保护 후 재시도', '']
  singleTextSystemPrompts.length = 0
  const leakThenEmptyFallback = await __translationWorkerTest.translateBatchWithMemory(selfHealEnv, 'ko', [leakThenEmptySource])
  assert(singleTextSystemPrompts.length === 2, `Expected 2 single-text retry attempts, got ${singleTextSystemPrompts.length}`)
  assert(
    leakThenEmptyFallback[0] === leakThenEmptySource && !store.has(leakThenEmptyKey),
    'Empty retry after unexpected-script rejection did not fall back cleanly to English source',
  )
  singleTextResponses = null

  // Localized URL attributes with HTML-escaped query strings must not double-escape &amp; into &amp;amp;.
  const registerHtml = '<html lang="en"><head><title>Register</title></head><body><a href="/pricing/?billing=monthly&amp;offer=direct">Pricing</a></body></html>'
  const localizedRegister = __translationWorkerTest.rewriteMetadataAndLinks(registerHtml, new URL('https://capgo.app/de/register/'), 'de')
  assert(
    localizedRegister.includes('href="/de/pricing/?billing=monthly&amp;offer=direct"') && !localizedRegister.includes('&amp;amp;'),
    `Localized URL double-escaped query ampersand: ${localizedRegister}`,
  )
  console.log('Placeholder, cross-script, self-healing memory, and URL entity checks passed')
}

{
  // Cost-halving regressions:
  // 1) Budget-exhausted jobs abort R2 segment probes early & never write due-miss claim/rollback PUTs.
  // 2) Memory-only rebuilds STILL succeed even when the daily AI budget is exhausted.
  // 3) Budget-exhausted misses skip DO/Queue enqueue and keep serving temporary English canonical HTML.
  // 4) Negative R2 memory/miss caching suppresses repeat 404 GETs and invalidates on write.
  // 5) Fresh R2 pages replace changed edge copies on source-hash mismatch even inside 6h edge TTL.
  // 6) TranslationCoordinator.enqueue uses a single DO storage write and rolls back on send failure.
  // 7) Static per-locale system prompt (no batch count or user protectedTokens) for prefix caching.
  const prevCaches = globalThis.caches
  const localEdge = new Map<string, Response>()
  globalThis.caches = {
    default: {
      match: async (req: Request | string) => {
        const key = typeof req === 'string' ? req : req.url
        return localEdge.get(key)?.clone()
      },
      put: async (req: Request | string, res: Response) => {
        const key = typeof req === 'string' ? req : req.url
        localEdge.set(key, res.clone())
      },
      delete: async (req: Request | string) => localEdge.delete(typeof req === 'string' ? req : req.url),
    },
  } as unknown as CacheStorage

  try {
    // (6) Coordinator enqueue: exactly 1 storage.put on success, rollback on queue send error.
    let coordPuts = 0
    let coordDeletes = 0
    const coordMap = new Map<string, unknown>()
    let failSend = false
    const sentMessages: unknown[] = []
    const coordinator = new TranslationCoordinator(
      {
        storage: {
          get: async (k: string) => coordMap.get(k),
          put: async (k: string, v: unknown) => {
            coordPuts += 1
            coordMap.set(k, v)
          },
          delete: async (k: string) => {
            coordDeletes += 1
            coordMap.delete(k)
          },
        },
      } as any,
      {
        TRANSLATION_QUEUE: {
          send: async (msg: unknown) => {
            if (failSend) throw new Error('queue unavailable')
            sentMessages.push(msg)
          },
        },
      } as any,
    )
    const coordJob = {
      url: 'https://capgo.app/fr/single-write-test/',
      locale: 'fr',
      cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
      reason: 'miss',
    }
    const enqOk = await coordinator.fetch(new Request('https://translation-coordinator/enqueue', { method: 'POST', body: JSON.stringify(coordJob) }))
    assert((await enqOk.json()).queued === true, 'Coordinator single-write enqueue did not succeed')
    assert(coordPuts === 1, `Expected exactly 1 DO storage.put on enqueue, got ${coordPuts}`)
    assert(sentMessages.length === 1, 'Coordinator single-write enqueue did not dispatch queue message')

    coordMap.clear()
    coordPuts = 0
    coordDeletes = 0
    failSend = true
    let sendErrorThrew = false
    try {
      await coordinator.fetch(new Request('https://translation-coordinator/enqueue', { method: 'POST', body: JSON.stringify(coordJob) }))
    } catch {
      sendErrorThrew = true
    }
    assert(
      sendErrorThrew && coordPuts === 0 && coordDeletes === 0 && !coordMap.has('pending'),
      `Coordinator enqueue must not write pending record before queue dispatch succeeds (puts=${coordPuts}, deletes=${coordDeletes})`,
    )

    // (1), (2), (3), (4), (7) End-to-end R2/AI/budget/prompt checks.
    const r2Store = new Map<string, string>()
    const stats = { gets: 0, puts: 0, memoryGets: 0, memoryPuts: 0, queueSends: 0, aiCalls: 0, budgetDoCalls: 0 }
    const capturedPrompts: Array<{ system: string; user: string }> = []
    const makeManyHtml = (prefix: string, count: number, hashTag: string) =>
      `<!doctype html><html lang="en"><head><title>${prefix} Title</title><link rel="canonical" href="https://capgo.app/budget-fast-fail/" /><script src="/_astro/app.${hashTag}.js"></script></head><body><h1>${prefix} Heading</h1>${Array.from({ length: count }, (_, i) => `<p>${prefix} unique segment number ${i} for mobile updates.</p>`).join('')}</body></html>`

    let activeHtml = makeManyHtml('Initial', 25, 'h1')
    const budgetDoStorage = new Map<string, unknown>()
    const budgetDo = new TranslationCoordinator(
      {
        storage: {
          get: async (k: string) => budgetDoStorage.get(k),
          put: async (k: string, v: unknown) => {
            budgetDoStorage.set(k, v)
          },
          delete: async (k: string) => {
            budgetDoStorage.delete(k)
          },
        },
      } as any,
      {
        TRANSLATION_DAILY_AI_CALL_LIMIT: '1',
        TRANSLATION_QUEUE: {
          send: async () => {
            stats.queueSends += 1
          },
        },
      } as any,
    )

    const fastFailEnv = {
      TRANSLATION_MODEL: '@cf/deepseek-ai/deepseek-v4.1-flash-1017',
      TRANSLATION_DAILY_AI_CALL_LIMIT: '1',
      TRANSLATION_DAILY_AI_TOKEN_LIMIT: '4000000',
      WEB: {
        fetch: async () => new Response(activeHtml, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
      },
      DOCS: {
        fetch: async () => new Response('not found', { status: 404 }),
      },
      TRANSLATION_QUEUE: {
        send: async () => {
          stats.queueSends += 1
        },
      },
      TRANSLATION_COORDINATOR: {
        idFromName: (name: string) => name,
        get: (_id: string) => ({
          fetch: async (url: string, init?: RequestInit) => {
            if (url.includes('/budget/')) {
              stats.budgetDoCalls += 1
              return budgetDo.fetch(new Request(url, init))
            }
            stats.queueSends += 1
            return new Response(JSON.stringify({ queued: true, claimed: true, cleared: true }))
          },
        }),
      },
      AI: {
        run: async (_model: string, input: { messages: Array<{ role: string; content: string }> }) => {
          stats.aiCalls += 1
          capturedPrompts.push({ system: input.messages[0].content, user: input.messages[1].content })
          const payload = JSON.parse(input.messages[1].content) as { items: Array<{ id: string; text: string }> }
          return {
            response: JSON.stringify({
              translations: Object.fromEntries(payload.items.map((item) => [item.id, `FR ${item.text}`])),
            }),
          }
        },
      },
      TRANSLATION_STORE: {
        get: async (key: string) => {
          stats.gets += 1
          if (key.startsWith('memory/')) stats.memoryGets += 1
          const val = r2Store.get(key)
          return val === undefined ? null : { text: async () => val }
        },
        put: async (key: string, value: string) => {
          stats.puts += 1
          if (key.startsWith('memory/')) stats.memoryPuts += 1
          r2Store.set(key, value)
        },
        delete: async (key: string) => {
          r2Store.delete(key)
        },
      },
    }

    // Seed a due-miss record for a segment and exhaust the 1-call daily budget via one real batch call.
    __translationWorkerTest.clearIsolateTranslationMemory()
    await __translationWorkerTest.translateBatchWithMemory(fastFailEnv as any, 'fr', ['Seed budget exhaustion string'])
    assert(stats.aiCalls === 1, 'Expected 1 seed AI call')
    // (7) Verify prompt prefix stability: no protectedTokens in user JSON, no batch size in system prompt.
    assert(!capturedPrompts[0].user.includes('protectedTokens'), 'User prompt must not duplicate static protectedTokens array')
    assert(!capturedPrompts[0].system.includes('t0 to t'), 'System prompt must not interpolate batch size into static prefix')
    assert(capturedPrompts[0].system.includes('(t0, t1, ...)'), 'System prompt must document the t0, t1, ... item id format')
    assert(capturedPrompts[0].system.includes('Native Build'), 'System prompt must retain protected token list')

    // Exhaustion should already be cached after hitting call 1/1 -> 0 extra DO calls needed.
    const cachedExhausted = await __translationWorkerTest.knownDailyAiBudgetExhaustion(fastFailEnv as any)
    assert(cachedExhausted !== null && !cachedExhausted.allowed, 'Final allowed call did not proactively cache daily budget exhaustion')

    // Seed a due-miss record on the first unique segment of activeHtml, then run a doomed queue job:
    const dueText = 'Initial unique segment number 0 for mobile updates.'
    const dueKey = await __translationWorkerTest.translationMemoryKey('fr', dueText, '')
    r2Store.set(dueKey.replace(/\.txt$/, '.miss.json'), JSON.stringify({ text: dueText, attempts: 1, lastAt: Date.now() - 8 * 24 * 60 * 60 * 1000 }))

    const beforeDoomed = { ...stats }
    await worker.queue(
      {
        messages: [
          {
            body: {
              url: 'https://capgo.app/fr/budget-fast-fail/',
              locale: 'fr',
              cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
              reason: 'miss',
            } as any,
          },
        ],
      },
      fastFailEnv as any,
    )
    const doomedMemoryGets = stats.memoryGets - beforeDoomed.memoryGets
    const doomedMemoryPuts = stats.memoryPuts - beforeDoomed.memoryPuts
    assert(stats.aiCalls === 1, 'Doomed queue job invoked Workers AI after daily budget exhaustion')
    assert(doomedMemoryPuts === 0, `Doomed queue job wrote ${doomedMemoryPuts} due-miss R2 PUTs instead of 0`)
    assert(doomedMemoryGets <= 2, `Budget-exhausted job probed ${doomedMemoryGets} memory R2 keys instead of aborting on first segment (<=2)`)
    assert(stats.budgetDoCalls === beforeDoomed.budgetDoCalls, 'Cached budget exhaustion still called budget DO')

    // (1b) Test the due-miss preflight independently of the resolver's cached early exit:
    // cold isolate + clean edge cache (no cached exhaustion), due miss in R2, exhausted /budget/status ->
    // reaches /budget/status and performs 0 due-miss claim or rollback PUTs.
    localEdge.clear()
    __translationWorkerTest.clearIsolateTranslationMemory()
    let preflightStatusCalls = 0
    const preflightEnv = {
      ...fastFailEnv,
      TRANSLATION_COORDINATOR: {
        idFromName: (name: string) => name,
        get: (_id: string) => ({
          fetch: async (url: string, init?: RequestInit) => {
            if (url.includes('/budget/status')) preflightStatusCalls += 1
            if (url.includes('/budget/')) return budgetDo.fetch(new Request(url, init))
            return new Response(JSON.stringify({ queued: true, claimed: true, cleared: true }))
          },
        }),
      },
    }
    const preflightHtml = `<!doctype html><html lang="en"><head><title>${dueText}</title><link rel="canonical" href="https://capgo.app/due-miss-preflight/" /></head><body><p>${dueText}</p></body></html>`
    activeHtml = preflightHtml
    const memoryPutsBeforePreflight = stats.memoryPuts
    await worker.queue(
      {
        messages: [
          {
            body: {
              url: 'https://capgo.app/fr/due-miss-preflight/',
              locale: 'fr',
              cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
              reason: 'miss',
            } as any,
          },
        ],
      },
      preflightEnv as any,
    )
    assert(preflightStatusCalls === 1, `Expected 1 /budget/status preflight check before due-miss claims, got ${preflightStatusCalls}`)
    assert(stats.memoryPuts === memoryPutsBeforePreflight, 'Due-miss preflight still wrote claim/rollback R2 PUTs when /budget/status was exhausted')

    // (1c) Request-specific token denial (calls < callLimit && tokens < tokenLimit) must NOT cache global exhaustion:
    // a smaller request that fits must still reach the coordinator and succeed.
    localEdge.clear()
    __translationWorkerTest.clearIsolateTranslationMemory()
    const tokenDoStorage = new Map<string, unknown>()
    const tokenDo = new TranslationCoordinator(
      {
        storage: {
          get: async (k: string) => tokenDoStorage.get(k),
          put: async (k: string, v: unknown) => {
            tokenDoStorage.set(k, v)
          },
          delete: async (k: string) => {
            tokenDoStorage.delete(k)
          },
        },
      } as any,
      {
        TRANSLATION_DAILY_AI_CALL_LIMIT: '10',
        TRANSLATION_DAILY_AI_TOKEN_LIMIT: '2000',
      } as any,
    )
    let tokenAiCalls = 0
    const tokenEnv = {
      ...fastFailEnv,
      TRANSLATION_DAILY_AI_CALL_LIMIT: '10',
      TRANSLATION_DAILY_AI_TOKEN_LIMIT: '2000',
      TRANSLATION_COORDINATOR: {
        idFromName: (name: string) => name,
        get: (_id: string) => ({
          fetch: async (url: string, init?: RequestInit) => tokenDo.fetch(new Request(url, init)),
        }),
      },
      AI: {
        run: async (_model: string, input: { messages: Array<{ role: string; content: string }> }) => {
          tokenAiCalls += 1
          const payload = JSON.parse(input.messages[1].content) as { items: Array<{ id: string; text: string }> }
          return { response: JSON.stringify({ translations: Object.fromEntries(payload.items.map((item) => [item.id, `FR ${item.text}`])) }) }
        },
      },
    }
    const oversizedBatchText = 'Long oversized segment text '.repeat(120)
    let oversizedRejected = false
    try {
      await __translationWorkerTest.translateBatchWithMemory(tokenEnv as any, 'fr', [oversizedBatchText])
    } catch (error) {
      oversizedRejected = __translationWorkerTest.isBudgetExceededError(error)
    }
    assert(oversizedRejected && tokenAiCalls === 0, 'Oversized request did not trip token budget')
    assert((await __translationWorkerTest.knownDailyAiBudgetExhaustion(tokenEnv as any)) === null, 'Request-specific token denial must not be cached as global daily exhaustion')
    const smallFits = await __translationWorkerTest.translateBatchWithMemory(tokenEnv as any, 'fr', ['Small text fits'])
    assert(smallFits[0] === 'FR Small text fits' && tokenAiCalls === 1, 'Smaller request after oversized token denial was wrongly blocked by exhaustion cache')

    // (1d) Exhaustion marker preserves its original expiry when loaded from POP cache into a cold isolate.
    localEdge.clear()
    const realDateNow = Date.now
    try {
      const t0 = Date.UTC(2026, 11, 9, 12, 0, 0)
      const markerExpiry = t0 + 30 * 60 * 1000
      const resetAt = Date.UTC(2026, 11, 10, 0, 0, 0)
      const markerKey = __translationWorkerTest.budgetExhaustedCacheKey('2026-12-09', 1, 4_000_000)
      localEdge.set(
        markerKey.url,
        new Response(
          JSON.stringify({
            allowed: false,
            day: '2026-12-09',
            calls: 1,
            tokens: 1000,
            callLimit: 1,
            tokenLimit: 4_000_000,
            resetAt,
            expiresAt: markerExpiry,
          }),
          { headers: { 'Content-Type': 'application/json; charset=utf-8' } },
        ),
      )
      const expiryEnv = { ...fastFailEnv }
      // Read 1 minute before original expiry -> populates isolate with markerExpiry (not +30m).
      Date.now = () => markerExpiry - 60_000
      assert((await __translationWorkerTest.knownDailyAiBudgetExhaustion(expiryEnv as any)) !== null, 'Marker should be active 1 minute before original expiry')
      // 1 second after original expiry -> isolate cache must expire (not extended by +29m).
      Date.now = () => markerExpiry + 1000
      assert((await __translationWorkerTest.knownDailyAiBudgetExhaustion(expiryEnv as any)) === null, 'Isolate cache extended POP exhaustion marker past its original expiry')
    } finally {
      Date.now = realDateNow
    }

    // (1e) Transient coordinator error falling back to isolate counter must NOT publish shared POP exhaustion
    // or suppress retrying the coordinator once it recovers.
    localEdge.clear()
    let coordFails = true
    let recoveredCoordCalls = 0
    const fallbackEnv = {
      ...fastFailEnv,
      TRANSLATION_DAILY_AI_CALL_LIMIT: '1',
      TRANSLATION_COORDINATOR: {
        idFromName: (name: string) => name,
        get: (_id: string) => ({
          fetch: async (_url: string) => {
            if (coordFails) throw new Error('transient DO outage')
            recoveredCoordCalls += 1
            return new Response(
              JSON.stringify({
                allowed: true,
                day: new Date().toISOString().slice(0, 10),
                calls: 1,
                tokens: 500,
                callLimit: 10,
                tokenLimit: 4_000_000,
                resetAt: Date.now() + 6 * 60 * 60 * 1000,
              }),
            )
          },
        }),
      },
    }
    await __translationWorkerTest.translateBatchWithMemory(fallbackEnv as any, 'fr', ['Fallback first call'])
    const sharedMarkerKey = __translationWorkerTest.budgetExhaustedCacheKey(new Date().toISOString().slice(0, 10), 1, 4_000_000)
    assert(!localEdge.has(sharedMarkerKey.url), 'Isolate fallback exhaustion leaked into shared POP cache')
    assert((await __translationWorkerTest.knownDailyAiBudgetExhaustion(fallbackEnv as any)) === null, 'Isolate fallback cached exhaustion and would suppress coordinator recovery')
    coordFails = false
    await __translationWorkerTest.translateBatchWithMemory(fallbackEnv as any, 'fr', ['Fallback recovery call'])
    assert(recoveredCoordCalls === 1, 'Next call after transient coordinator outage did not retry the recovered coordinator')

    // (2) Memory-only rebuild still succeeds even when budget is exhausted!
    const memOnlyText = 'Already cached segment for memory-only rebuild.'
    const memOnlyTitle = 'Cached Title'
    const memOnlyKey1 = await __translationWorkerTest.translationMemoryKey('fr', memOnlyTitle, '')
    const memOnlyKey2 = await __translationWorkerTest.translationMemoryKey('fr', memOnlyText, '')
    r2Store.set(memOnlyKey1, 'FR Cached Title')
    r2Store.set(memOnlyKey2, 'FR Already cached segment for memory-only rebuild.')
    activeHtml = `<!doctype html><html lang="en"><head><title>${memOnlyTitle}</title><link rel="canonical" href="https://capgo.app/memory-only-page/" /></head><body><p>${memOnlyText}</p></body></html>`
    __translationWorkerTest.clearIsolateTranslationMemory()
    localEdge.clear()
    // Re-seed cached exhaustion in localEdge/isolate via known check (isolate still holds it for fastFailEnv).
    await worker.queue(
      {
        messages: [
          {
            body: {
              url: 'https://capgo.app/fr/memory-only-page/',
              locale: 'fr',
              cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
              reason: 'miss',
            } as any,
          },
        ],
      },
      fastFailEnv as any,
    )
    const memOnlyPageKey = await __translationWorkerTest.translationStoreKey('pages', new URL('https://capgo.app/fr/memory-only-page/'), 'fr')
    assert(r2Store.has(memOnlyPageKey), 'Memory-only page failed to rebuild while daily AI budget was exhausted')
    assert(stats.aiCalls === 3, 'Memory-only page unexpectedly invoked Workers AI')

    // (3) Untranslated miss during budget exhaustion skips DO/Queue enqueue (even from a cold POP
    // that discovers exhaustion via /budget/status), returns English canonical 200, and caps
    // the negative page-miss TTL strictly at remaining time until UTC reset.
    const queuesBeforeMiss = stats.queueSends
    const coldPopEnv = { ...fastFailEnv }
    localEdge.clear()
    const missResp = await worker.fetch(new Request('https://capgo.app/fr/untranslated-while-exhausted/'), coldPopEnv as any)
    assert(
      missResp.status === 200 && missResp.headers.get('X-Capgo-Translation-Fallback') === 'temporary-english-canonical',
      'Budget-exhausted miss did not return temporary English canonical HTML',
    )
    assert(stats.queueSends === queuesBeforeMiss, 'Budget-exhausted miss still enqueued a doomed job to DO/Queue')

    const nearResetRealNow = Date.now
    try {
      const nearResetNow = Date.UTC(2026, 11, 9, 23, 59, 0) // 60s before UTC reset
      Date.now = () => nearResetNow
      localEdge.clear()
      const nearResetUrl = 'https://capgo.app/fr/near-reset-miss/'
      const nearResetEnv = {
        ...fastFailEnv,
        TRANSLATION_COORDINATOR: {
          idFromName: (name: string) => name,
          get: (_id: string) => ({
            fetch: async () =>
              new Response(
                JSON.stringify({
                  allowed: false,
                  day: '2026-12-09',
                  calls: 1,
                  tokens: 1000,
                  callLimit: 1,
                  tokenLimit: 4_000_000,
                  resetAt: Date.UTC(2026, 11, 10, 0, 0, 0),
                }),
              ),
          }),
        },
      }
      await worker.fetch(new Request(nearResetUrl), nearResetEnv as any)
      const nearResetMissEntry = localEdge.get(__translationWorkerTest.pageR2MissKeyFor(new URL(nearResetUrl), 'fr').url)
      assert(
        nearResetMissEntry?.headers.get('Cache-Control') === 'public, max-age=60',
        `Exhausted page-miss TTL was not capped at UTC reset: ${nearResetMissEntry?.headers.get('Cache-Control')}`,
      )
    } finally {
      Date.now = nearResetRealNow
    }

    // (4) Exhausted-mode resolver probes fresh R2 (no stale negative memory marker), so a final
    // in-flight translation written by another POP is immediately reused to complete the rebuild.
    __translationWorkerTest.clearIsolateTranslationMemory()
    const lateWriteText = 'Segment written by another POP right as daily budget exhausted.'
    const lateWriteKey = await __translationWorkerTest.translationMemoryKey('fr', lateWriteText, '')
    activeHtml = `<!doctype html><html lang="en"><head><title>${lateWriteText}</title><link rel="canonical" href="https://capgo.app/late-write-test/" /></head><body><p>${lateWriteText}</p></body></html>`
    const getsBeforeLate1 = stats.memoryGets
    await worker.queue(
      {
        messages: [
          {
            body: {
              url: 'https://capgo.app/fr/late-write-test/',
              locale: 'fr',
              cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
              reason: 'miss',
            } as any,
          },
        ],
      },
      coldPopEnv as any,
    )
    assert(stats.memoryGets - getsBeforeLate1 === 2, `Expected 2 R2 memory GETs (entry + miss) on exhausted miss, got ${stats.memoryGets - getsBeforeLate1}`)
    // Another POP finishes its final AI call and writes lateWriteKey to R2; the next queued page
    // on this POP must pick it up immediately without being blocked by a stale negative marker.
    r2Store.set(lateWriteKey, 'FR Segment written by another POP right as daily budget exhausted.')
    await worker.queue(
      {
        messages: [
          {
            body: {
              url: 'https://capgo.app/fr/late-write-test/',
              locale: 'fr',
              cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
              reason: 'miss',
            } as any,
          },
        ],
      },
      coldPopEnv as any,
    )
    const lateWritePageKey = await __translationWorkerTest.translationStoreKey('pages', new URL('https://capgo.app/fr/late-write-test/'), 'fr')
    assert(r2Store.has(lateWritePageKey), 'Budget-exhausted rebuild missed a late cross-POP R2 memory write')
    const negEnv = { ...fastFailEnv, TRANSLATION_DAILY_AI_CALL_LIMIT: '100', TRANSLATION_COORDINATOR: undefined }

    // (5) Fresh R2 pickup on source-hash mismatch inside 6h edge cache TTL.
    const freshEdgeUrl = new URL('https://capgo.app/fr/cross-pop-fresh/')
    const freshSourceHtml = `<!doctype html><html lang="en"><head><title>New</title><link rel="canonical" href="https://capgo.app/cross-pop-fresh/" /></head><body><p>New body</p></body></html>`
    const freshSourceHash = await __translationWorkerTest.translationSourceHash('fr', freshSourceHtml)
    localEdge.set(
      __translationWorkerTest.cacheKeyFor(freshEdgeUrl, 'fr').url,
      new Response('<!doctype html><html lang="fr"><head><title>Old</title></head><body><p>Old body</p></body></html>', {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'X-Capgo-Translated-At': String(Date.now() - 130 * 60 * 1000), // >2h check window, <6h edge TTL, <7d FRESH_MS
          'X-Capgo-Translation-Source-Hash': '0'.repeat(64),
        },
      }),
    )
    r2Store.set(
      await __translationWorkerTest.translationStoreKey('pages', freshEdgeUrl, 'fr'),
      JSON.stringify({
        cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
        locale: 'fr',
        sourceHash: freshSourceHash,
        translatedAt: Date.now() - 60_000,
        status: 200,
        statusText: 'OK',
        headers: [['content-type', 'text/html; charset=utf-8']],
        bodyEncoding: 'text',
        body: '<!doctype html><html lang="fr"><head><title>Nouveau</title></head><body><p>Nouveau corps</p></body></html>',
      }),
    )
    activeHtml = freshSourceHtml
    const crossPopResp = await worker.fetch(new Request(freshEdgeUrl), negEnv as any)
    const crossPopBody = await crossPopResp.text()
    assert(
      crossPopResp.headers.get('X-Capgo-Translation-Cache') === 'HIT' && crossPopBody.includes('Nouveau corps'),
      'Changed sourceHash did not immediately pick up fresher R2 page inside 6h edge TTL',
    )

    // HEAD HIT skips background source freshness check: use a fresh unchecked cache hit
    // with no source-check marker or cached English HTML, verify HEAD leaves marker absent,
    // and verify GET against the same initial state creates the marker and fetches origin.
    const headCheckUrl = new URL('https://capgo.app/fr/head-unchecked-hit/')
    const headCheckSourceHtml = `<!doctype html><html lang="en"><head><title>Head Check</title><link rel="canonical" href="https://capgo.app/head-unchecked-hit/" /></head><body><p>Head check body</p></body></html>`
    const headCheckHash = await __translationWorkerTest.translationSourceHash('fr', headCheckSourceHtml)
    localEdge.set(
      __translationWorkerTest.cacheKeyFor(headCheckUrl, 'fr').url,
      new Response('<!doctype html><html lang="fr"><head><title>Head Check FR</title></head><body><p>Corps</p></body></html>', {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'X-Capgo-Translated-At': String(Date.now() - 60_000),
          'X-Capgo-Translation-Source-Hash': headCheckHash,
        },
      }),
    )
    let headOriginCalls = 0
    const headEnv = {
      ...negEnv,
      WEB: {
        fetch: async () => {
          headOriginCalls += 1
          return new Response(headCheckSourceHtml, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } })
        },
      },
    }
    const headTasks: Promise<unknown>[] = []
    await worker.fetch(new Request(headCheckUrl, { method: 'HEAD' }), headEnv as any, { waitUntil: (t: Promise<unknown>) => headTasks.push(t) })
    await Promise.all(headTasks)
    const headMarkerUrl = __translationWorkerTest.sourceCheckKeyFor(headCheckUrl, 'fr').url
    assert(headOriginCalls === 0 && !localEdge.has(headMarkerUrl), 'HEAD HIT unexpectedly ran background source freshness check')

    const getTasks: Promise<unknown>[] = []
    await worker.fetch(new Request(headCheckUrl, { method: 'GET' }), headEnv as any, { waitUntil: (t: Promise<unknown>) => getTasks.push(t) })
    await Promise.all(getTasks)
    assert(headOriginCalls === 1 && localEdge.has(headMarkerUrl), 'GET HIT against the same unchecked cache entry did not run background source freshness check')

    const offerUrl = new URL('https://capgo.app/fr/offer-strip-check/')
    const offerDualBody =
      '<!doctype html><html lang="fr"><head><title>Offer Check</title></head><body><p><span data-trial-copy>Essai 14 jours. Sans carte</span><span data-direct-copy data-nosnippet>Essai 14 jours. Carte requise</span></p></body></html>'
    const offerEdgeKey = __translationWorkerTest.cacheKeyFor(offerUrl, 'fr').url
    const offerStoreKey = await __translationWorkerTest.translationStoreKey('pages', offerUrl, 'fr')
    const offerRecord = JSON.stringify({
      cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
      locale: 'fr',
      translatedAt: Date.now() - 60_000,
      status: 200,
      statusText: 'OK',
      headers: [['content-type', 'text/html; charset=utf-8']],
      bodyEncoding: 'text',
      body: offerDualBody,
    })
    localEdge.set(
      offerEdgeKey,
      new Response(offerDualBody, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'X-Capgo-Translated-At': String(Date.now() - 60_000),
        },
      }),
    )
    r2Store.set(offerStoreKey, offerRecord)
    localEdge.set(__translationWorkerTest.sourceCheckKeyFor(offerUrl, 'fr').url, new Response('already-checked'))

    const trialHtml = await (await worker.fetch(new Request(offerUrl), negEnv as any)).text()
    assert(
      trialHtml.includes('data-offer-mode="trial"') && trialHtml.includes('Sans carte') && !trialHtml.includes('data-direct-copy') && !trialHtml.includes('Carte requise'),
      'Localized normal GET did not strip [data-direct-copy] at the edge',
    )
    const directUrl = new URL(offerUrl)
    directUrl.searchParams.set('offer', 'trial_card')
    const directHtml = await (await worker.fetch(new Request(directUrl), negEnv as any)).text()
    assert(
      directHtml.includes('data-offer="direct"') &&
        directHtml.includes('data-offer-mode="direct"') &&
        directHtml.includes('Carte requise') &&
        !directHtml.includes('data-trial-copy') &&
        !directHtml.includes('Sans carte'),
      'Localized paid-ad GET did not strip [data-trial-copy] at the edge',
    )
    const cachedOfferEdgeBody = await localEdge.get(offerEdgeKey)?.clone().text()
    assert(cachedOfferEdgeBody?.includes('data-trial-copy') && cachedOfferEdgeBody?.includes('data-direct-copy'), 'Edge offer stripping mutated the cached localized edge entry')
    assert(r2Store.get(offerStoreKey) === offerRecord, 'Edge offer stripping mutated the cached R2 translation record')

    const enqueuedCanonical: any[] = []
    const legacyQueueEnv = {
      TRANSLATION_QUEUE: {
        send: async (msg: unknown) => {
          enqueuedCanonical.push(msg)
        },
      },
      TRANSLATION_COORDINATOR: {
        idFromName: (name: string) => name,
        get: () => ({
          fetch: async (url: string, init?: RequestInit) => {
            if (url.endsWith('/claim')) return Response.json({ claimed: false })
            if (url.endsWith('/enqueue')) {
              enqueuedCanonical.push(JSON.parse(String(init?.body ?? '{}')))
              return Response.json({ queued: true })
            }
            return Response.json({})
          },
        }),
      },
    }
    await worker.queue(
      {
        messages: [
          {
            body: {
              url: 'https://capgo.app/fr/pricing/?offer=trial_card&utm_source=ads',
              locale: 'fr',
              cacheVersion: __translationWorkerTest.TRANSLATION_CACHE_VERSION,
              reason: 'continue',
              sourceHash: 'a'.repeat(64),
              priority: true,
            } as any,
          },
        ],
      },
      legacyQueueEnv as any,
    )
    assert(
      enqueuedCanonical.length === 1 &&
        enqueuedCanonical[0].url === 'https://capgo.app/fr/pricing/' &&
        enqueuedCanonical[0].reason === 'miss' &&
        enqueuedCanonical[0].priority === true,
      `Pre-deploy ?offer= queue job was not re-enqueued under canonical URL: ${JSON.stringify(enqueuedCanonical)}`,
    )

    console.log('Cost-halving optimization regressions passed')
  } finally {
    globalThis.caches = prevCaches
  }
}
