# Master Study (offline web app)

Shane's own study and drill app for CompTIA A+ Core 1 (220-1201), A+ Core 2 (220-1202), Security+ (SY0-701 with a V8 preview) and the TryHackMe Cyber Security 101 path. It is not affiliated with CompTIA, TryHackMe or Professor Messer.

Includes 764 practice questions, 1,562 flashcards, 181 study cards, quick-reference tables (ports with TCP/UDP), XP and streaks. Progress is saved in the browser on each device (localStorage), so it doesn't sync between devices.

## Put it on GitHub Pages
1. This copy is in `yodamaster4/study-professor` at the repo root (including `.nojekyll`).
2. Merge the publish pull request into `main`.
3. Repo **Settings → Pages → Build and deployment**: Source **GitHub Actions** (workflow `.github/workflows/pages.yml`). Source "Deploy from a branch", branch `main`, folder `/ (root)` also works. Pick one source.
4. After a minute it's live at `https://yodamaster4.github.io/study-professor/`. All paths are relative, so any repo name or subpath works.

A self-contained single-file copy is [`master-study.html`](master-study.html). Download it, or open `https://yodamaster4.github.io/study-professor/master-study.html`.

Note: GitHub Pages sites on a free account are public. Anyone with the link can see the content, including the "From your notes" items.

## Install on iPhone
1. Open the site in **Safari** while online and let it finish loading.
2. Tap **Share → Add to Home Screen**.
3. Open it once from the Home Screen icon while online. After that it works fully offline.

## Updating
When the files change, the service worker (`sw.js`) gets a new cache version and picks up the new files the next time you open the app online. Close and reopen it once to see the update.

## Files
- `index.html`: the app shell
- `app.js`: the app (React, all content bundled in)
- `style.css`: styles (light and dark follow the system setting)
- `manifest.webmanifest`, `icons/`: Home Screen install info and icons
- `sw.js`: service worker that precaches everything for offline use
- `master-study.html`: self-contained single-file copy (not part of the service-worker precache)
