# UNRACK Coach interactive demo

**[Open the demo](https://powerliftlog.github.io/Unrack-Coach-Demo/)** · Built by [Joseph McGannon](https://github.com/PowerliftLog)

Explore the current Coach workspace with five made-up athletes. Open **Maya Chen**
on **Athletes** to review her training. Switch to **Build Workouts** to edit a
cycle, publish **Devon Price**’s draft, or start from a template in **Library**.

Edits stay in this browser. Choose **Reset demo** to start over. When you open
the demo in a new calendar week, it restores the sample data so the dates stay
current. Publishing updates the demo workspace only,
and connecting an athlete's phone is turned off.

![The UNRACK Coach workout builder](https://powerliftlog.github.io/Unrack-Coach-Demo/demo-workspace.png)

## Engineering

The interface uses React 19, TypeScript and Vite. The demo runs the same screens,
sign-in flow and API client as the real product. An in-browser stand-in answers
the API calls, so it does not prove server validation, email delivery or athlete sync.

The full product also includes a PostgreSQL/Supabase data layer, a Cloudflare
Worker, an athlete PWA and a SwiftUI companion. Their source, credentials,
operational records and athlete data are not in this repository. It is a curated
export with its own history, and each update passes build, export-safety and
browser checks.

## Run locally

With Node.js 22+ and npm:

```sh
npm ci
npm run build
npm run preview
```

To test the built site, install Chromium with `npx playwright install chromium`
and run `npm run test:smoke`. The demo uses the Coach interface with an in-browser
backend and a fictional sign-in. GitHub Actions checks the build and deploys it
to GitHub Pages. `SHOWCASE_VERSION.json` records the source revision and file hashes.

## Project status and use

This is an actively developed product showcase, not a hosted coaching service.
Use a desktop or laptop to build programs, and avoid entering personal
information. Coaches interested in the product can start a conversation in the
[GitHub discussions](https://github.com/PowerliftLog/Unrack-Coach-Demo/discussions).

UNRACK’s original code and branding are published for portfolio review, with all
rights reserved. No open-source license is granted. See `THIRD_PARTY_NOTICES.md` for third-party licenses.
