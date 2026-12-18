# 13 Wishes — the ritual app

A self-contained Next.js app for the solstice ritual: write thirteen wishes,
burn one each night from December 21, and reveal the thirteenth on January 2.
Deploys to **Vercel** at `wishes.olivejuice.digital` — not to the root
GitHub Pages site.

This directory is deliberately isolated from the root marketing site
(see the OD-1 build spec, deliverable D1):

- Own `package.json` (npm pinned — this repo's CI and docs use npm; do not
  add a lockfile for another package manager here) and own `tsconfig.json`
  with `"strict": true`.
- The root `tsconfig.json` excludes `wishes/`, and the root CI and Pages
  deploy workflows path-filter `wishes/` out — root pipelines never build it.
- No cross-imports with the root site in either direction. The ritual app
  shares nothing with `src/`, `src/content/site.ts`, or the root token sheet.

## Commands

| Command | What it does |
| --- | --- |
| `npm install` | Install (run inside `wishes/`) |
| `npm run dev` | Dev server on :3000 |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint (flat config, `next/core-web-vitals` + `next/typescript`) |
| `npm run test` | Vitest unit tests |
| `npm run build` | Production build |

CI lives in `.github/workflows/wishes-ci.yml` (typecheck + lint + build +
test). Deployment is a Vercel project rooted at this directory; the root
workflows do not deploy it.

## Status

D1 scaffolding: placeholder page only. The ritual UI (welcome, writing desk,
windowsill burn, reveal, keepsake), Supabase data layer, magic-link auth, and
nightly email engine are later deliverables of the OD-1 build spec.
