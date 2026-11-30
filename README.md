# Total Monthly Pricing (noindex preview)

Tick the subscriptions you pay. A thermal-style receipt prints your monthly total and what you will pay each company by age 80.

- `data/prices.json`: every price, with its official source URL and the date it was checked. Edit this file to update a price.
- `node build.mjs`: builds `docs/` (served by GitHub Pages). No dependencies.
- `src/`: CSS, JS, fonts (Instrument Sans and Departure Mono, both SIL OFL 1.1; licenses in `src/fonts/`).

Nothing is stored. Picks live in the page and in the URL hash when you copy a link. No cookies, analytics, accounts or third-party requests.

## Price re-check
`node scripts/recheck-prices.mjs` fetches every source page in data/prices.json (headless Chrome fallback for JS-built pages if Playwright is installed) and writes one dated OK/CHANGED/UNREADABLE block per CT day to ../LOG.md. It never edits prices.json.

## The Price Hike Wire (live at the root since 11/30/2026)
- `/` is the Wire (receipt + tape), `/netflix/`, `/spotify/`, `/disney-plus/` are the service pages. `wire/build-wire.mjs` writes them from `data/ledger.json` (the build gate `scripts/check-ledger.mjs` runs first).
- The former home (the subscription calculator) lives at `/calculator/`. Old `/#p=...` links forward there. `/scan-preview/` is a noindex stub to `/calculator/`.
- `/wire-preview/` is four noindex redirect stubs (they keep `?query#hash`), plus copies of the feeds, .ics, ledger.json and stamps that were published there.
- Analytics: the Cloudflare Web Analytics beacon (token in `wire/build-wire.mjs`, same as the calculator) is the only tracker. Stubs carry none.
- Link card: `node scripts/make-wire-og.mjs` redraws `src/wire/og-wire.png` from the built home.
- Rollback: `bash scripts/rollback-wire.sh` (restores the pre-promotion tree ed37eac, commits, pushes).
