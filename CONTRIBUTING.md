# Contributing

How to make a change to starlight without breaking something quiet. These
rules apply to everyone — human or AI. For how the app works, read
[ARCHITECTURE.md](ARCHITECTURE.md); for how it should look and feel,
[DESIGN.md](DESIGN.md) and [PRODUCT.md](PRODUCT.md).

## The rules, in short

1. **Every change bumps the version** in `package.json` and adds an entry to
   [CHANGELOG.md](CHANGELOG.md) saying what changed and *why*.
2. **Don't touch the saved-mixes storage key** unless a kept parameter changes
   meaning — see [Saved mixes and storage](#saved-mixes-and-storage).
3. **Give every sound a shared SVG icon** in [SOUND_GLYPHS](#icons).
4. **A new sound or headline feature must reach the discoverability
   surfaces** — see [Discoverability](#discoverability-seo-social-cards-and-ai-readers).
5. **UI changes must pass the accessibility gate** (`tests/e2e/a11y.spec.ts`
   fails on any serious or critical axe-core violation).
6. **Prove a fix by reproducing the failure first**, and leave a test behind
   that fails without it. Most bugs in this app are silent — a sound that
   plays when it shouldn't, a save that didn't happen — so "it looks fine" is
   not evidence.
7. **Never commit a recording**, or a before-and-after clip made from one.
   They stay out of the repository and its history, on every branch.

## Before you push

```bash
npm run typecheck && npm run lint && npm test && npm run test:e2e
```

`test:e2e` builds the app and serves the production output, so the service
worker and offline paths are exercised. In environments with a pre-installed
Chromium under `/opt/pw-browsers` (and blocked browser downloads), the
Playwright config and the scripts fall back to it automatically.

Sound changes also deserve `node scripts/sweep-sounds.mjs` against a running
dev server — the only check that drives every sound end to end through
worklet loading and the media-element routing. Adding a sound has its own
checklist: [docs/ADDING-A-SOUND.md](docs/ADDING-A-SOUND.md).

## Versioning and the changelog

`package.json` is the single source of the version; it renders in the app's
footer and is compared against the service worker's to detect an update. The
working convention: a patch bump for each push to a working branch, a minor
bump for each push to `main`, a major bump for milestones.

Changelog entries go at the top of the **starlight** section of
CHANGELOG.md. Say what changed, why it mattered to someone using the app, and
how you know it works (what you measured, which test now guards it). Below
the starlight section is the legacy *drift away* history: its version numbers
overlap the current ones, so name the era when you refer to an old release.

## Saved mixes and storage

Saved mixes store only *parameter state* — never audio, since loops re-render
fresh every session — and `src/storage/migrations.ts` drops unknown sound ids
and unknown-shaped data safely. So retuning a sound, renaming a parameter or
adding one never needs a storage change.

Bump the saved-mixes key in `src/storage/keys.ts` (`STORAGE_KEYS.savedMixes`,
e.g. `-v2` → `-v3`) **only** if a kept parameter key changes *meaning*
incompatibly (same key, different effect). Bumping discards every user's saved
mixes, so prefer a migration.

Every storage write is best-effort (private browsing, an exhausted quota), and
a write the user is told about must report failure rather than swallow it —
see `saveSavedMixes`.

## Icons

Use named imports from `lucide-react` for controls. Register each sound in
`SOUND_GLYPHS` in `src/components/SoundCard.tsx` with a Lucide icon or a
custom drawing made with `createLucideIcon`. The library, mixer, saved mixes
and editor all use this map. The SVGs ship in the offline bundle.

Give icon-only controls an accessible name and hide decorative SVGs from
screen readers. Run `npx vitest run tests/config.test.ts` to check that each
sound's icon renders, then inspect the new mark at card and mixer sizes.

## Discoverability: SEO, social cards, and AI readers

The first HTML response includes a short introduction and links to the
static guides. React replaces it with the player. Keep these public pages
and their metadata in sync with changes to the library and features.

- **`index.html`** — the meta description, the Open Graph / Twitter card tags
  (absolute URLs; WhatsApp requires them), and one JSON-LD
  `schema.org/WebApplication` block (keep it to exactly one entity).
- **`public/og-starlight-13.jpg`** — regenerate the 1200×630 social preview
  from the Northern Lights artwork and local fonts with
  `node scripts/og-card/render-og-card.mjs`.
- **`public/manifest.json` and `public/screenshots/`** — keep the install
  description and previews current. Run `node scripts/capture-screens.mjs`
  against a running production preview after a visual change.
- **`guide/`** covers sounds, scenes, controls and listening tips. Scene links
  include `start=paused`. Add each guide to `guide/paths.json` for Vite and offline
  caching, then link it in the guide, sitemap, player introduction and plain-text index. Check the guide against the sound library with
  `npx vitest run tests/discovery.test.ts`.
- **`support-us/index.html`** gives each affiliate its own section with a name,
  a type, a short summary and one link. To add an affiliate, copy the ZedX Apps
  section and add the new name to “On this page”. Keep `rel="sponsored"` on the
  link. Don’t load an affiliate’s images, scripts or widgets.
- **`public/robots.txt` and `public/sitemap.xml`** allow public crawling
  and list the canonical player, guides, download, support and legal pages.
- **`public/llms.txt`** — a plain-text summary for AI agents (per the llms.txt
  convention): what the app is, the feature list, key facts, doc links.
- **`README.md`** — the feature list and the sound count.

## Privacy

The web app loads bundled files and can check for updates from GitHub Pages.
All synthesis and mix storage stay local. Keep remote scripts, analytics,
tracking pixels, third-party fonts and external audio services out of the
app. For changes to storage, hosting or device permissions, review
`public/privacy.html`, `public/terms.html` and `PRIVACY.md` together.
