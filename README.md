# GreenLinks

The daily football connections game: link two footballers through team-mates who played for the
same club (or country) in the same season. Three rounds a day, three lives a round.

Live at **https://www.greenlinks.club**.

## How it works

GreenLinks is a static web app (Vite + React + TypeScript) hosted on **Firebase Hosting**.
There is no server to run or pay for: the whole player graph ships as one compressed JSON file and
chains are checked in the browser.

```
scripts/scrape-wikipedia.ts   Wikipedia API -> data/players.raw.json.gz (careers + page views)
scripts/build-data.ts         raw data -> public/data/players.<hash>.json, puzzles.json, manifest.json
src/core/                     graph, season logic, search, puzzle generator (shared by app + scripts)
src/components/               the game UI
firestore.rules               optional online leaderboard
```

* **Player data** comes from the infoboxes of every player in the Premier League, La Liga,
  Bundesliga, Serie A, Ligue 1 and Champions League-winner categories on English Wikipedia.
  Club links are resolved through Wikipedia redirects, so "Inter Milan" and
  "F.C. Internazionale Milano" count as the same club.
* **Popularity** (who appears in the daily puzzles) comes from Wikipedia page views over the last 60 days.
* **Daily puzzles** are generated a year ahead with a seeded random generator. Round 1 uses
  current players and one link player, round 2 needs two or three, round 3 is clubs only.
  Past days are kept stable when the data is refreshed, and they can be replayed from Free play.
* **Refreshing data**: the `Refresh player data` GitHub Action re-scrapes Wikipedia on the 1st of
  every month, commits the new data and redeploys. You can also run it by hand from the Actions tab.

## Development

```bash
npm install
npm run dev            # http://localhost:5173
npm test               # unit tests
npm run data:scrape    # fetch fresh data from Wikipedia (~15 min)
npm run data:build     # rebuild players file + puzzles
```

Node 22.18+ is required (scripts are TypeScript run directly by Node).

## Deploying to Firebase (free Spark plan)

1. Create a project at https://console.firebase.google.com (the free Spark plan is enough).
2. Put its project id in `.firebaserc`.
3. `npm install -g firebase-tools`, `firebase login`, then `npm run deploy`.
4. In the console, Hosting > Add custom domain > `greenlinks.club` and `www.greenlinks.club`,
   then add the DNS records it shows at your domain registrar.

### Optional: online leaderboard

1. In the Firebase console enable **Authentication > Anonymous** and create a **Firestore** database.
2. Add a web app (Project settings > Your apps) and copy its config into `.env.local`
   (see `.env.example`). Run `firebase deploy --only firestore` once for the rules and index.

### Optional: automatic deploys from GitHub

* Repository variables (Settings > Secrets and variables > Actions > Variables):
  `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`,
  and optionally `WIKI_USER_AGENT` (a contact string for Wikimedia's API, e.g. `GreenLinksBot/2.0 (https://www.greenlinks.club; you@example.com)`).
* Repository secret `FIREBASE_SERVICE_ACCOUNT`: a service account JSON key with the
  *Firebase Hosting Admin* and *Firebase Rules Admin* roles.

Every push to `main` then builds, tests and deploys.

## Partner

The footer and results screen show the YouOnIt partnership. Links and logo live in `src/lib/partner.ts`
(logo file goes in `public/partners/`).
