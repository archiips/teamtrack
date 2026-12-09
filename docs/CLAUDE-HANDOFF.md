# TeamTrack — start here (handoff, updated 2026-10-21)

Read this first in a new session, then `docs/releases/progress.md` (dated log), `deploy/README.md` (operations, Canvas restart, demo script), `video/README.md` (demo videos), and `docs/planning/` (PRD, architecture, UI spec) only if you need original intent.

## Where things are

| Thing          | Location                                                                                                                           |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Workspace      | `/Users/architjaiswal/main/College/2026 fall/CSS 474/demo` (path has spaces; use `fileURLToPath`, never `URL.pathname`)            |
| Repo           | https://github.com/archiips/teamtrack — `main` and `feat/demo-mvp` are identical                                                   |
| Live app       | https://teamtrack-kappa.vercel.app (Vercel Hobby, project `archits-projects-37ac7754/teamtrack`)                                   |
| Database       | Neon Free, project `long-fog-29044883`                                                                                             |
| Demo LMS       | https://teamtrack-kappa.vercel.app/lms (bundled LTI 1.3 platform, always online)                                                   |
| Canvas sandbox | Local Docker (`.canvas-sandbox`, compose project `teamtrack-canvas`) via ngrok https://duct-groggy-kitten.ngrok-free.dev/courses/1 |
| Demo videos    | Current design: `video/out/teamtrack-demo-v3.mp4` (14.5s) and `-v2.mp4` (20s); older navy cuts too — git-ignored, on disk only |
| Slide images   | `video/out/slide/` — git-ignored, on disk only                                                                                     |

Stack: Next.js 16.4 / React 19.3 / TypeScript, postgres.js, jose (LTI 1.3), three.js (Track), Vitest, Playwright (captures only). AGENTS.md: this Next version differs from training data; read `node_modules/next/dist/docs/` before using Next APIs.

## Current state (all verified at the time of writing)

- Live site healthy; synthetic demo reset to seed. Unit 23/23, integration 5/5 (local + production), typecheck, lint, production build pass.
- Canvas sandbox restarted 2026-10-21 (same ngrok domain). It stops when Docker/ngrok stop; restart per `deploy/README.md`. Launches take ~20s while Canvas's dev bundles load.
- Canvas LTI verified end-to-end when running (2026-10-13): course_navigation launch, embedded iframe (GET + CSRF POST), instructor role, NRPS roster sync (1 teacher + 8 students). Canvas platform keys upgraded to 2048-bit. Student launch via masquerade verified 2026-10-21 (Alex Chen sees the student view). Team Alpha (Alex, Jordan, Taylor, Priya) created in the Canvas course. Not verified: Safari embedded.
- Deploy is manual: `npx vercel --prod --yes` (GitHub auto-deploy is not connected). `.vercelignore` excludes `video`, docs, sandbox, env.

## What exists (high level)

- Standalone use (2026-11-06): real accounts and workspaces, so a class or group uses TeamTrack without Canvas. `src/lib/accounts.ts` (sign-up, login, password; tables `teamtrack_user`, `teamtrack_member`, `teamtrack_invite`, created on first use), `src/lib/workspaces.ts` (create/join/switch/list, invite codes), `src/app/api/auth/signup|password`, `src/app/api/workspaces`, `src/components/onboarding.tsx` (sign-in/sign-up panel and create/join screen). Session carries `account` and may have namespace "" (signed in, no workspace yet). Domain: `team.join`, `team.leave`, `team.update` (rename; add/remove = instructor), student `team.create` (self as member), `task.delete`, organizer (`User.owner`) may edit brief/checkpoints, `invite.rotate` in the workspace route. Practice workspaces (`src/lib/practice.ts`, `practice-guide.tsx`, `State.practice`, action "practice" in /api/workspaces). GitHub App "TeamTrack Teams" is registered (owner archiips) and live. GitHub App integration (`src/lib/github.ts`, `/api/github/*`, `tests/e2e/`; setup in deploy/README.md, hidden until `GITHUB_*` env vars exist). Team leaders (`leaderOf`, `team.lead`) and agreement proposals with unanimous votes (`agreement.propose|vote|withdraw`; `agreement.publish` is gone). A student's workspace has exactly one team (`isGroup`). Workspace namespaces are `w_…`; demo stays `demo`, Canvas stays `canvas-…`. Forgotten passwords: `node --env-file=.env.local --import tsx scripts/reset-password.ts <email>` prints a one-time password (production DB).

- Live demo (2026-10-27): real sign-in (`/api/auth/login`, email + shared `DEMO_PASSWORD`, scrypt hashes in `teamtrack_account`; accounts listed in `deploy/README.md`). Demo class: 1 professor, 18 students, 4 teams (Wayfinders, Open Campus, Quiet Corners, Step Free), 21 tasks, plus Devon and Avery unassigned. Demo LMS under `src/app/lms` + `src/lib/lms.ts`: its own login (`lms_session`), course page (Home, People, TeamTrack iframe), OIDC auth endpoint, client_credentials token endpoint, NRPS roster and JWKS (`LMS_PRIVATE_JWK`). `lti.ts` accepts several registrations: `LTI_REGISTRATION` (Canvas) plus the built-in LMS, which maps onto the `demo` namespace with the seed user ids. Next.js upgraded to 16.4.3 (16.4.0 had critical advisories and refused to build).

- Professor/student workspace: tasks (list + board), owners, due dates, blockers, contributions with HTTPS evidence, versioned team agreement with history, checkpoints, activity log, roster sync status, team creation. No grading.
- Visual identity (2026-10-21): violet palette #5e17eb #8c52ff #cb6ce6 #edbcfa #fbf6f1 (user-chosen). Large surfaces (hero band, sidebar, focus card) use a muted deep violet (#35206f to #1f1247) because full #5e17eb was too vibrant; bright shades are for small accents. Liquid-glass cards/strips/panels/primary button (backdrop blur, frosted gradient, light edge) are the default; sticker badges, doodles, paper grid, Fredoka + Instrument Serif + Manrope stay. Light/dark mode: `<html data-theme>` set before paint by an inline script in `layout.tsx` (saved `tt-theme` or system), toggled by `src/components/theme-toggle.tsx` in the topbar and welcome screen. Colours in `globals.css` are usage-specific `--cN` tokens with light and dark values; the generator lived in the session scratchpad, so edit tokens directly. Note: the compiler drops unprefixed `backdrop-filter` if you also write `-webkit-backdrop-filter`; write only the standard one. Glass folders (`src/components/folder.tsx`, after 21st.dev glass-folder-cards): Overview team tiles, each team on the Teams page (front sheet = next open task), and the agreement (sheets = earlier versions). `StatusBar` in `insights.tsx` draws one segment per task (done → blocked → in progress → to do; proportional runs above 14 tasks). Cleanup pass: hero doodles cut to one loop + one star, no stat icon boxes, focus card uses a glass edge, fainter grid. Logo mark in `src/components/logo.tsx` + `src/app/icon.svg` (user-supplied mark, kept in its own blue-violet colours).
- Track (`src/components/companion-model.tsx`): procedural three.js mascot. Lives in the overview hero band, docked bottom-right elsewhere. Floats, blinks, follows cursor, hops after saves, nods when its checklist has items; ~30fps, pauses when hidden/off-screen. Checklist built from real state. X closes the panel; "Hide Track" link persists under localStorage `tt-pip-hidden-v2`; footer "Bring back Track" restores.
- Insights: `src/lib/insights.ts` (tested) feeds status bars, member breakdown, team health chips. Professor Course overview has a **Team progress** chart (`TeamProgressChart`, data from `courseProgress`) under the stat cards. Accessible team menu replaces the old native select.

## Gotchas learned the hard way

- Chrome-extension tabs report `document.hidden`: rAF and CSS animations do not run there. Verify motion with Playwright (headless Chrome is visible), not the extension tab.
- Full-page screenshots: scroll-driven reveal leaves off-screen panels invisible; captures inject a style disabling it.
- `.welcome` is an existing class; don't reuse it for other components (doodles collided once).
- Never type Canvas passwords into scripts; Canvas frames come from the user's logged-in Chrome. Demo accounts sign in with the shared DEMO_PASSWORD (never commit it). Local `.env.local` points at the production Neon DB: local runs write to the live demo.
- Video captures write demo data: always `npm run demo:reset` before and after `video/capture.mjs`.
- Test against a throwaway local Postgres, not production: `initdb` + `pg_ctl` from `/opt/homebrew/opt/postgresql@15/bin` (start with `-o "-p 54329 -k ''"`: the scratchpad path is too long for a Unix socket), then `DATABASE_URL=postgres://tt@localhost:54329/teamtrack npx next dev -p 3100` (the env var overrides `.env.local`; local hosts skip TLS). Keep Playwright scripts outside the project tree (or under `node_modules/`): a new file in the project root makes `next dev` reload the page in a loop. If the page reloads endlessly anyway, stop the server and delete `.next/dev`.
- Integration tests (`tests/api.test.ts`, run with `--env-file=.env.local`) add "Automated integration check" updates and their "Added evidence" events to the live demo (local and production share the DB). Afterwards run `node --env-file=.env.local --import tsx scripts/clean-test-records.ts`, which removes both.

## Open / optional next steps

- Restart Docker + ngrok before any Canvas demo.
- Safari embedded check still open.
- Phone-width sidebar labels clip (pre-existing).
- Normalized schema (Prisma) is deferred; current store is a transactional JSON aggregate per namespace.
- graphify knowledge graph in `graphify-out/` (git-ignored, post-commit hook rebuilds it).
