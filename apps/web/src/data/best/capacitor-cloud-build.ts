import { MARTIN_PROFILE_URL } from '@/config/blogEditorialTeam'
import { productVideos } from '@/config/productVideos'
import type { BestShortlistPage } from './types'

// Facts checked on 2026-12-01 against the vendors' public pricing pages and docs:
// capgo.app/pricing (src/data/capgo-plans.json and capgo-credits.json), codemagic.io/pricing,
// docs.codemagic.io/yaml-quick-start/building-an-ionic-app, blog.codemagic.io/codemagic-patch-capacitor-ota-updates,
// bitrise.io/pricing, docs.bitrise.io (Ionic and Cordova quick start), capawesome.io/cloud/pricing,
// ionic.io/blog/the-future-of-ionics-commercial-products, docs.expo.dev/build/introduction.
// Competitor facts mirror src/data/alternatives/codemagic.ts and bitrise.ts. Re-check every product before bumping `updatedAt`.

export const capacitorCloudBuild: BestShortlistPage = {
  slug: 'capacitor-cloud-build',
  category: 'Capacitor Cloud Build Services',
  categorySingular: 'Capacitor cloud build service',
  year: 2026,
  keyword: 'Capacitor cloud build service',
  keywords:
    'Capacitor cloud build, Capacitor cloud build service, Ionic cloud build, cloud mobile builds, build iOS app without Mac, Codemagic alternative, Bitrise alternative, Capgo vs Codemagic, Capgo vs Bitrise, Codemagic vs Bitrise, Appflow build alternative, Capgo Builder',
  metaDescription: 'Compare the 6 best Capacitor cloud build services in 2026: Capgo, Codemagic, Bitrise, Capawesome, GitHub Actions, and Appflow, by price, signing, and setup.',
  author: {
    name: 'Martin Donadieu',
    role: 'Founder of Capgo',
    imageUrl: 'https://avatars.githubusercontent.com/u/4084527?v=4',
    profileUrl: MARTIN_PROFILE_URL,
    sameAs: ['https://github.com/riderx', 'https://www.linkedin.com/company/capgo'],
  },
  publishedAt: '2026-12-01',
  updatedAt: '2026-12-01',
  intro:
    'A cloud build service turns your Capacitor project into signed iOS and Android binaries on remote machines, so you can ship to the App Store and Google Play without a local Mac or a hand-built pipeline. We compared six options on price, setup effort, signing, and store upload. Capgo ranks first as a Capacitor cloud build service: one CLI command builds, signs, and uploads, and the same plan adds live updates. Disclosure: we build Capgo, so every competitor claim comes from that vendor’s own pricing page or docs.',
  keyTakeaways: [
    'Capgo Builder is the best pick for Capacitor teams. One command builds, signs, and uploads to TestFlight or Google Play on M4 Mac runners, with build minutes included from $12 per month billed yearly.',
    'Codemagic is the strongest general-purpose mobile CI. It gives individuals 500 free Mac mini minutes a month, but you write and maintain a codemagic.yaml pipeline for your Capacitor app.',
    'Bitrise fits large teams running many apps across stacks. Its step library, test automation, and release management are broad, and paid plans start at $89 per month billed annually.',
    'Capawesome Cloud and GitHub Actions are the main alternatives. Capawesome builds from a git ref and publishes to more stores, while GitHub Actions is flexible but leaves every signing and upload step to you.',
    'Ionic Appflow is no longer an option for new apps. It stopped accepting new customers on February 11, 2025, and its cloud builds stop working after December 31, 2027.',
  ],
  definition: {
    is: [
      'A Capacitor cloud build service runs the native half of a Capacitor release for you. It takes your web build and native projects, runs the iOS build with Xcode on a macOS machine and the Android build with Gradle, signs both with your certificates and keystore, and produces an IPA and an AAB ready for the stores.',
      'The best services go further. They store signing credentials securely, upload the IPA to App Store Connect or TestFlight and the AAB to a Google Play track, report each build’s status, duration, and failure reason, and can be triggered from a CLI, a CI job, or an AI agent. That removes the need for a Mac on every developer’s desk and for a release engineer who knows Fastlane.',
      'Two families exist. General mobile CI/CD platforms, such as Codemagic and Bitrise, run any pipeline you describe in YAML or a workflow editor. Capacitor-focused services, such as Capgo Builder, already know how a Capacitor app builds, so there is little or nothing to configure.',
    ],
    isNot: [
      'It is not a live update service. A cloud build produces a store binary that still goes through App Store and Google Play review. Web-only fixes can skip that review with live updates, which some vendors bundle in the same plan. It is not a store listing tool either: screenshots, descriptions, and review answers stay in App Store Connect and Play Console. And Expo EAS Build is not a dedicated Capacitor option: it is designed around Expo and React Native, and other native projects need custom build configuration.',
    ],
  },
  methodology: [
    {
      title: 'Price for a small production team',
      text: 'Monthly cost of the cheapest public plan that can ship regular iOS and Android releases for one Capacitor app, from each vendor’s pricing page.',
    },
    {
      title: 'Setup effort for Capacitor',
      text: 'What you must write and maintain before the first signed build: nothing, a short config, or a full YAML pipeline with cap sync, signing, and upload steps.',
    },
    {
      title: 'Signing and store upload',
      text: 'Whether the service stores iOS certificates, provisioning profiles, and Android keystores, and uploads to App Store Connect and Google Play without extra scripts.',
    },
    {
      title: 'Coverage beyond builds',
      text: 'Whether the same account ships Capacitor live updates, channels, and rollback, so web fixes do not need a new store build.',
    },
    {
      title: 'Stack breadth and longevity',
      text: 'Which frameworks the service builds besides Capacitor, and whether it is open to new customers with no announced end date.',
    },
  ],
  listIntro:
    'Six services are worth considering to build Capacitor apps in the cloud in 2026. We ranked them on the five criteria above, using public pricing and documentation checked in December 2026. Capgo ranks first because it needs the least setup for a Capacitor app and pairs cloud builds with hosted live updates that include progressive rollouts, auto-pause, and device-level release health. Each entry ends with the type of team it fits best.',
  products: [
    {
      name: 'Capgo Builder',
      bestFor: 'Capacitor teams that want builds without a pipeline',
      href: 'native-build',
      paragraphs: [
        'Capgo Builder is the native build service from Capgo, the most widely used Capacitor live update platform. It is made only for Capacitor apps, so it already knows how to build, sign, and upload them: you build your web app and run bunx cap sync as usual, then run one command, for example bunx @capgo/cli@latest build request --platform ios, and the build runs on M4 Mac runners with Xcode, Gradle, and Fastlane.',
        'Signing is handled for you. The build init command walks you through App Store Connect API keys, certificates, provisioning profiles, and Android keystores, and stores them encrypted. iOS builds upload to App Store Connect and TestFlight by default, Android builds go to Google Play, and a QR install option skips both stores for internal testing. No local Mac is required, so Windows and Linux developers can ship iOS apps.',
        'Builds can start from your laptop, any CI (GitHub Actions, GitLab, Bitbucket), or an AI agent through the Capgo MCP server. The console shows every build with its status, duration, failure reason, and minutes used. Typical Capacitor builds finish in a few minutes.',
        'Build time is included in every plan: 60 minutes on Solo ($12 per month billed yearly, $14 monthly), 120 on Maker ($39), 600 on Team ($99), and 20,000 on Enterprise. Extra minutes cost $0.08 each, falling to $0.04 at volume. The same plan includes live updates with channels, progressive rollouts, and automatic rollback, so most fixes never need a new build. The trial lasts 14 days with no credit card.',
      ],
      facts: [
        { label: 'Price', value: 'From $12/month billed yearly, with 60 build minutes' },
        { label: 'Extra minutes', value: '$0.08/min, down to $0.04/min at volume' },
        { label: 'Runners', value: 'M4 Mac for iOS and Android' },
        { label: 'Store upload', value: 'TestFlight, App Store Connect, Google Play' },
        { label: 'Live updates', value: 'Included in the same plan' },
      ],
      bestSuitedFor:
        'Capacitor and Ionic teams that want signed store builds without owning a Mac or writing a pipeline. It is also the natural pick for teams leaving Ionic Appflow that need both builds and live updates.',
    },
    {
      name: 'Codemagic',
      bestFor: 'multi-stack teams that want a flexible CI',
      href: 'https://codemagic.io/',
      paragraphs: [
        'Codemagic is a mobile CI/CD service from Nevercode Ltd, a company that started in Tartu, Estonia in 2012. It builds Flutter, React Native, native iOS and Android, Ionic Capacitor, and Unity projects on Mac mini M2 and M4, Linux, and Windows machines.',
        'For a Capacitor app you write a codemagic.yaml pipeline. Codemagic documents an Ionic Capacitor quick start that installs dependencies, builds the web app, runs cap sync, signs, builds with Xcode or Gradle, and publishes to App Store Connect and Google Play. That pipeline gives you full control over tests, scripts, and versioning, and it is yours to maintain when Xcode, Gradle, or Capacitor change.',
        'Pricing is generous for individuals: 500 free Mac mini M2 minutes per month. After that, pay as you go costs $0.095 per minute on M2, $0.114 on M4, and $0.045 on Linux and Windows. Fixed annual plans start at $3,990 per year, and Enterprise starts at $12,000 per year.',
        'In October 2026 Codemagic added Codemagic Patch for Capacitor, a live update server you host yourself with Docker Compose, PostgreSQL, and S3-compatible storage. It is free up to 1,000,000 monthly active devices, but it is new (SDK v0.1.0) and you run the infrastructure.',
      ],
      facts: [
        { label: 'Free tier', value: '500 Mac mini M2 minutes/month for individuals' },
        { label: 'Pay as you go', value: '$0.095/min M2, $0.114/min M4, $0.045/min Linux' },
        { label: 'Annual plans', value: 'From $3,990/year; Enterprise from $12,000/year' },
        { label: 'Capacitor setup', value: 'codemagic.yaml pipeline you maintain' },
        { label: 'Live updates', value: 'Codemagic Patch, self-hosted' },
      ],
      bestSuitedFor:
        'Teams that ship Flutter, React Native, or native apps next to a Capacitor app and want one CI for all of them. It also suits engineers who want to script every build step themselves.',
      compareLink: { label: 'Capgo vs Codemagic', href: 'alternatives/codemagic' },
    },
    {
      name: 'Bitrise',
      bestFor: 'large teams running many apps across stacks',
      href: 'https://bitrise.io/',
      paragraphs: [
        'Bitrise is a mobile CI/CD platform founded in 2014, backed by Y Combinator, Partech, and Insight Partners with over $95 million raised. It builds iOS, Android, Flutter, React Native, Ionic, Cordova, and Unity apps.',
        'Builds are workflows made of steps from a large library: clone, install, cache, test, sign, build, and deploy to Google Play and App Store Connect. Bitrise documents Ionic and Cordova steps, and a Capacitor project is usually configured with the native iOS and Android steps after a cap sync step. That gives you a lot of control, and someone on the team owns the workflow.',
        'The platform shines at scale: build caching, test automation, and a Release Management product for store distribution across many apps. For React Native, Bitrise CodePush adds live updates, but it does not list Capacitor or Ionic support, so Capacitor web fixes still need another tool.',
        'Hobby is free with limited build credits and one private app. Starter costs $89 per month billed annually ($99 monthly) for up to three private apps, Pro starts at $200 per month billed annually ($218 monthly), and Enterprise is custom.',
      ],
      facts: [
        { label: 'Free tier', value: 'Hobby: limited credits, 1 private app' },
        { label: 'Paid plans', value: 'Starter from $89/month billed annually; Pro from $200/month' },
        { label: 'Capacitor setup', value: 'Workflow of native iOS and Android steps' },
        { label: 'Founded', value: '2014; $95M+ raised' },
        { label: 'Live updates', value: 'React Native only (Bitrise CodePush)' },
      ],
      bestSuitedFor:
        'Organizations with many mobile apps across native and cross-platform stacks that need testing and release management in one CI. It is more platform than a single Capacitor app usually needs.',
      compareLink: { label: 'Capgo vs Bitrise', href: 'alternatives/bitrise' },
    },
    {
      name: 'Capawesome Cloud',
      bestFor: 'teams that want builds from a git ref and many stores',
      href: 'https://capawesome.io/cloud/',
      paragraphs: [
        'Capawesome Cloud comes from Capawesome (Genz IT Solutions GmbH), a German company that maintains a large set of Capacitor plugins. Native builds ship on the same Standard and Advanced plans as live updates.',
        'You point the service at a git branch or tag, and it clones, builds, and signs your Capacitor app. Publishing targets include TestFlight, Google Play, Huawei AppGallery, and Firebase App Distribution, which is a wider set of store destinations than most rivals.',
        'Standard plan is $19 per month with 10,000 MAU and 200 build minutes; Advanced is $199 per month. Extra MAU is $1 per 1,000 and extra build minutes are $0.08. Every plan has a 14-day free trial, and open-source projects can apply for a free plan.',
        'The trade-off is in release data. Its live update plugin reports update checks rather than device events, so there is no per-device failure timeline or crash data by version to pair with your builds.',
      ],
      facts: [
        { label: 'Price', value: 'Standard $19/month for 10K MAU and 200 build min' },
        { label: 'Build minutes', value: '200/month on Standard and Advanced' },
        { label: 'Store upload', value: 'TestFlight, Google Play, AppGallery, Firebase' },
        { label: 'Trial', value: '14 days' },
      ],
      bestSuitedFor:
        'Teams that already rely on Capawesome plugins, or that must publish to Huawei AppGallery. It fits teams that prefer builds triggered from a git ref over a CLI.',
      compareLink: { label: 'Capgo vs Capawesome Cloud', href: 'alternatives/capawesome' },
    },
    {
      name: 'GitHub Actions with Fastlane',
      bestFor: 'teams that want to own every step',
      href: 'https://github.com/features/actions',
      paragraphs: [
        'You can build a Capacitor app on GitHub-hosted macOS and Linux runners. A typical workflow checks out the code, installs Node and dependencies, builds the web app, runs cap sync, restores signing assets, and calls Fastlane or xcodebuild and Gradle to build and upload.',
        'The upside is control and proximity: the pipeline lives next to your code, and small volumes can be cheap or free, especially for public repositories. macOS minutes on private repositories cost more than Linux minutes, so iOS builds are where the bill grows.',
        'The cost is maintenance. You manage certificates and provisioning profiles (often with Fastlane match), keystores in secrets, Xcode version changes, and store API keys. When a build breaks after an Xcode or Capacitor upgrade, your team debugs it.',
        'Many teams combine both: keep GitHub Actions as the trigger and call a managed builder such as Capgo Builder from a workflow step, so signing and runners are not their problem.',
      ],
      facts: [
        { label: 'Price', value: 'Per-minute runner billing; macOS costs more than Linux' },
        { label: 'Capacitor setup', value: 'Full workflow plus Fastlane you maintain' },
        { label: 'Signing', value: 'You manage certificates, profiles, and keystores' },
        { label: 'Live updates', value: 'Not included' },
      ],
      bestSuitedFor:
        'Teams with release engineering experience who want everything in their own repository. Small teams usually spend more hours than they save.',
      compareLink: { label: 'Capacitor iOS builds with GitHub Actions', href: 'blog/automatic-capacitor-ios-build-github-action' },
    },
    {
      name: 'Ionic Appflow',
      bestFor: 'existing customers until the 2027 shutdown',
      href: 'https://ionic.io/appflow',
      paragraphs: [
        'Ionic Appflow was the original cloud build and live update service for Ionic and Capacitor apps. Ionic has been part of OutSystems since October 2022, and in 2025 it announced it was winding down its commercial products.',
        'Appflow stopped accepting new customers on February 11, 2025. Existing customers keep access until December 31, 2027, after which cloud builds and live updates stop working.',
        'Its cloud builds cover Capacitor, Cordova, React Native, and native projects, with publishing to the App Store and Google Play. Moving builds to another service mostly means moving signing credentials and replacing the build trigger in CI; the app code does not change.',
      ],
      facts: [
        { label: 'Status', value: 'Closed to new customers since Feb 11, 2025' },
        { label: 'End of access', value: 'December 31, 2027' },
        { label: 'Owner', value: 'OutSystems (since October 2022)' },
      ],
      bestSuitedFor: 'Only teams already on Appflow whose app retires before 2028. Everyone else should move builds and signing now, while there is time to test.',
      compareLink: { label: 'Capgo vs Ionic Appflow', href: 'alternatives/ionic-appflow' },
    },
  ],
  comparison: {
    lead: 'The table repeats the five ranking criteria: price, Capacitor setup effort, signing and upload, coverage beyond builds, and stack breadth. Prices are public list prices checked in December 2026.',
    rows: [
      {
        label: 'Starting price',
        cells: [
          '$12/month billed yearly, 60 build min included',
          'Free 500 Mac min/month, then $0.095/min',
          'Free Hobby; Starter $89/month billed annually',
          '$19/month Standard (200 build min)',
          'Per-minute runner billing',
          'Not sold since 2025',
        ],
      },
      {
        label: 'Free plan or trial',
        cells: ['14-day trial, no credit card', 'Free for individuals', 'Free Hobby plan', '14-day trial', 'Free minutes on GitHub plans', 'None'],
      },
      {
        label: 'Capacitor setup',
        cells: ['One CLI command, no pipeline', 'codemagic.yaml you write', 'Workflow of steps you build', 'Build from a git ref', 'Workflow and Fastlane you write', 'Built in'],
      },
      {
        label: 'Signing credentials stored',
        cells: ['Yes, guided setup', 'Yes', 'Yes', 'Yes', 'Secrets you manage', 'Yes'],
      },
      {
        label: 'Store upload',
        cells: ['TestFlight, App Store Connect, Google Play', 'App Store Connect, Google Play', 'App Store Connect, Google Play', 'TestFlight, Google Play, AppGallery, Firebase', 'Through Fastlane', 'App Store, Google Play'],
      },
      {
        label: 'Local Mac needed for iOS',
        cells: ['No', 'No', 'No', 'No', 'No', 'No'],
      },
      {
        label: 'Capacitor live updates in same account',
        cells: ['Yes, hosted, with rollouts and rollback', 'Codemagic Patch, self-hosted', 'No (React Native only)', 'Yes', 'No', 'Yes, until end of 2027'],
      },
      {
        label: 'Other stacks',
        cells: ['Capacitor only', 'Flutter, React Native, native, Unity', 'Native, Flutter, React Native, Unity, Cordova', 'Capacitor, Cordova', 'Anything', 'Cordova, React Native, native'],
      },
      {
        label: 'Open to new customers',
        cells: ['Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'No, closes December 31, 2027'],
      },
    ],
  },
  useCases: {
    lead: 'Use this table to map your team and app to the right service. Most teams fall clearly into one row.',
    columns: ['Use case or team', 'Best pick', 'Why', 'Runner-up'],
    rows: [
      ['Capacitor app, no Mac on the team', 'Capgo Builder', 'One command builds and signs iOS on M4 Mac runners and uploads to TestFlight', 'Codemagic'],
      ['Leaving Ionic Appflow before 2028', 'Capgo Builder', 'Cloud builds and hosted live updates in one account, with an Appflow migration guide', 'Capawesome Cloud'],
      ['Agency shipping many client Capacitor apps', 'Capgo Builder', 'Organizations, per-app credentials, and build minutes included in plans', 'Codemagic'],
      ['Flutter or React Native apps next to Capacitor', 'Codemagic', 'One CI for every stack with 500 free Mac minutes a month', 'Bitrise'],
      ['Enterprise with dozens of mobile apps', 'Bitrise', 'Step library, caching, test automation, and release management at scale', 'Codemagic'],
      ['Must publish to Huawei AppGallery', 'Capawesome Cloud', 'AppGallery and Firebase App Distribution publishing built in', 'GitHub Actions'],
    ],
  },
  results: {
    title: 'What results look like with Capgo',
    lead: 'A few results from teams running Capgo in production, in their own words.',
    items: [
      { metric: 'Days to minutes', text: 'drivolino GmbH went from multi-day release cycles to shipping updates in minutes.', source: 'Sergiu S, Lead Developer, drivolino GmbH' },
      { metric: 'Instant fixes', text: 'NuTriQ pushes production fixes instantly instead of waiting for each App Store review cycle.', source: 'Kapil, Founder, NuTriQ' },
      {
        metric: 'Under 1 day',
        text: 'A CTO went from zero to channel-based rollouts in less than a day, testing on their own device before production.',
        source: 'Nate van Jole, CTO',
      },
      { metric: '1B+ per month', text: 'Updates delivered across more than 5,700 apps on the same platform that runs Capgo Builder.', source: 'Capgo platform data, 2026' },
    ],
    link: { label: 'Read more Capgo customer reviews', href: '#testimonials' },
  },
  faq: [
    {
      question: 'What is the best cloud build service for Capacitor apps in 2026?',
      answer:
        'Capgo Builder is the best fit for most Capacitor teams. It builds, signs, and uploads iOS and Android apps with one CLI command, includes build minutes in every plan, and adds hosted live updates in the same account. Codemagic and Bitrise are better when you also build Flutter, React Native, or native apps.',
    },
    {
      question: 'How do I build a Capacitor iOS app without a Mac?',
      answer:
        'Use a cloud build service that runs Xcode on remote Mac machines. With Capgo, run bunx @capgo/cli@latest build init once to store your signing credentials. Before each build, run your web build and bunx cap sync so the native project holds the current web assets, then run bunx @capgo/cli@latest build request --platform ios to build, sign, and upload to TestFlight from Windows or Linux.',
    },
    {
      question: 'How much does a Capacitor cloud build cost?',
      answer:
        'Capgo starts at $12 per month billed yearly with 60 build minutes, then $0.08 per extra minute. Codemagic is free for 500 Mac minutes a month for individuals, then $0.095 per minute on M2. Bitrise has a free Hobby plan and paid plans from $89 per month billed annually.',
    },
    {
      question: 'Is Capgo better than Codemagic for Capacitor?',
      answer:
        'For a Capacitor-only team, usually yes: there is no codemagic.yaml to write, signing has a guided setup, and hosted live updates are in the same plan. Codemagic is better if you need one CI for Flutter, React Native, or native apps, or a fully custom pipeline.',
    },
    {
      question: 'Is Capgo better than Bitrise for Capacitor?',
      answer:
        'For one or a few Capacitor apps, Capgo needs less setup and costs less, and it adds live updates that Bitrise only offers for React Native. Bitrise is better for organizations running many apps across stacks that need test automation and release management in one platform.',
    },
    {
      question: 'Can Expo EAS Build build Capacitor apps?',
      answer:
        'Not as a dedicated option. EAS Build is designed around Expo and React Native; it can build other native projects, but a Capacitor app needs custom configuration and gets no Capacitor-specific setup. Capgo Builder is made for Capacitor, and general mobile CIs such as Codemagic or Bitrise also document Capacitor or Ionic builds.',
    },
    {
      question: 'Can I keep my CI and use a Capacitor cloud build service?',
      answer:
        'Yes. Keep GitHub Actions, GitLab, or Bitbucket as the trigger and call bunx @capgo/cli@latest build request in a job. Your CI stays the source of truth, and Capgo handles Mac runners, signing, and store upload.',
    },
    {
      question: 'What is the difference between a cloud build and a live update?',
      answer:
        'A cloud build produces a new native binary that goes through App Store and Google Play review. A live update replaces only the web bundle on devices already installed, so JavaScript, HTML, and CSS fixes ship in minutes without review.',
    },
  ],
  cta: {
    title: 'Try Capgo Builder for free (no credit card required)',
    sentences: [
      'Setup takes one command and about 10 minutes.',
      'Your first signed iOS build can reach TestFlight the same day.',
      'You do not need a Mac, a YAML pipeline, or Fastlane.',
      'Signing credentials are stored encrypted and reused on every build.',
      'Live updates are in the same plan, so most fixes skip the store.',
      'You get 14 days to try everything, and you talk to the engineers who build it.',
    ],
    inlineLink: { before: 'Prefer a guided tour? ', label: 'Book a 15-minute demo', href: 'https://book.capgo.app/demo/', after: ' with our team.' },
  },
  leadMagnet: {
    text: 'Building iOS from Windows or Linux? Read our free step-by-step guide:',
    label: 'Build an iOS app from Windows with Capacitor',
    href: 'blog/build-ios-app-from-windows-capacitor-capgo-build',
  },
  socialImage: '/social/capgo-native-build.png',
  imageCtas: {
    early: {
      image: '/landing-demos/console/builds.webp',
      width: 2160,
      height: 1770,
      alt: 'Capgo build history showing iOS and Android release builds with build mode, status, duration, and failure reason',
      title: 'Signed iOS and Android builds, no Mac required',
      text: 'Run one command, and Capgo builds, signs, and uploads your Capacitor app to TestFlight or Google Play.',
      button: { label: 'Start free trial', href: 'register' },
    },
    final: {
      image: '/landing-demos/observe/observe-live-release.webp',
      width: 2160,
      height: 1350,
      alt: 'Capgo live release dashboard with installs, failed attempts, adoption, and success rate for the current release',
      title: 'Build once, then ship fixes without the store',
      text: '14-day free trial. No credit card. Native builds and live updates in one account.',
      button: { label: 'Try Capgo for free', href: 'register' },
    },
  },
  video: {
    youtubeId: productVideos.nativeBuild.youtubeId,
    title: 'Why we built Capgo native builds',
    caption: 'Capgo founder Martin on turning Capacitor projects into signed iOS and Android releases in the cloud.',
  },
  closing: {
    before: 'If your team ships a Capacitor app and does not want to maintain a build pipeline, the fastest way to compare is to try it on your own project: ',
    link: { label: 'start a free Capgo trial', href: 'register' },
    after: ' and request your first cloud build today.',
  },
  related: [
    { label: 'Capgo native builds', href: 'native-build' },
    { label: 'Build without a Mac', href: 'solutions/build-without-mac' },
    { label: 'Capgo vs Codemagic', href: 'alternatives/codemagic' },
    { label: 'Capgo vs Bitrise', href: 'alternatives/bitrise' },
    { label: 'Best Capacitor live update tools', href: 'best/capacitor-live-updates' },
    { label: 'Staged rollouts for Capacitor apps', href: 'blog/capacitor-staged-rollouts' },
    { label: 'Capgo Builder docs', href: 'docs/builder/getting-started/' },
  ],
}
