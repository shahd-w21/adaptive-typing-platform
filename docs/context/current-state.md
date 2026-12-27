# Current state

Updated: 28 December 2026. Keep this short: current phase, verified evidence, open work and next step. Replace stale status rather than appending chat history.

| Area | Status |
| --- | --- |
| Phase | **v2 Production Baseline — Live on Vercel + Neon** (Client: `https://typeflowx.vercel.app`, API: `https://typeflow-api-three.vercel.app`) |
| Requirements | SRS v1.5 + [Decision 0014](../decisions.md#0014); Forum (`SYS-39–40`), Timed Tests (`SYS-36`), and Certificates retired |
| Auth & Integrations | Local email/password + SMTP verification (Mailpit local / Gmail SMTP or Brevo/Resend prod); Google OAuth 2.0 + OIDC PKCE (admin callback routing fixed in `471680c`); LLM restricted strictly to standalone `practice` and `review` (`SYS-63`) with grounded real-word fallback |
| Database & Content | 22 active PostgreSQL tables on Neon `neondb`; **6 published courses** synced (26/26 lessons with curated text, 0 dev user accounts created) |
| Frontend & UI | React 19 + Tailwind CSS v4 (`client/src/index.css` single entry point). Floating pill navbar with scroll shrink/hide & mega-menus, `ScrollToTop`, scroll reveals, interactive hero drill & `FooterKeyDeck`, softened dark-mode tokens, one-click Light/Dark & EN/AR toggles, matching 600px About/Privacy heroes, segmented `AuthModal` with eye toggle, 2-line single-screen Typing Studio with 1 progress bar, floating reward toasts & recovery notice |
| Localization | **1,270 / 1,270** EN/AR leaf-key parity (`0` missing in `ar.json`, `0` extra); RTL shell with LTR English exercise text & QWERTY guide |
| SEO & Discovery | Full static + dynamic bilingual SEO (`robots.txt`, `sitemap.xml`, `site.webmanifest`, `og-image.png`, JSON-LD, `client/src/app/seo.js`, Vercel `X-Robots-Tag`/security headers). Google Search Console verified (`googled1990b8ea57be90a.html`) with `/sitemap.xml` accepted (**4 pages discovered**) |
| Automated checks | **299 / 299 unit tests** passing (including `seo.test.js` & `design-parity.test.js`), `npm run lint` passing, client production build passing, E2E specs updated for one-click toggles and auth modal selectors (`08a781a`, `5482e87`) |
| Docs | Consolidated in [deployment.md](../deployment.md) (Neon, Vercel, OAuth, SMTP, LLM, SEO, Troubleshooting); obsolete `sdd-v2.md` dump and completed `v2-refactor-plan.md` removed |

## Open work & release gates

1. **Deferred feature (Task 10):** Typing Games module (Chicken-Invaders-style arcade + Contest mode) and Landing Games preview remain unimplemented; `GameScore` table is already provisioned in the schema.
2. **External search indexing:** Wait for Google to crawl and index the 4 submitted pages (`site:typeflowx.vercel.app`); optionally import GSC into Bing Webmaster Tools and add GitHub/LinkedIn/portfolio backlinks.
3. **Academic / QA release gates:** Human volunteer usability pilot, cross-browser checks (Edge/Firefox), and human screen-reader verification remain open; native review of Arabic wording is recommended.
4. **Local Docker maintenance:** If local dev hits PostgreSQL timeout errors, restart Docker Desktop and run `npm run db:up`.

See [deployment.md](../deployment.md) for production operations/troubleshooting, [decisions.md](../decisions.md#open-decisions) for open decisions, [README.md](../../README.md) for onboarding, and [AGENTS.md](../../AGENTS.md) for agent instructions.
