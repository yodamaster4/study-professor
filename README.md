# Master Study

Shane's offline study app for CompTIA A+ Core 1 (220-1201), A+ Core 2 (220-1202), Security+ (SY0-701 or SY0-801), and the TryHackMe Cyber Security 101 path, including the Obsidian "From your notes" items. It is not affiliated with CompTIA, TryHackMe, or Professor Messer.

The app is a phone-first mastery path. Each unit stays locked until the one before it is mastered, and mastery means a later-day delayed check, not a same-day lucky guess. Sessions are short. The study cards, flashcards, and questions are the full exam-grade set: 53 units, 181 study cards, 1,587 flashcards, and 1,054 questions, including high-yield A+ 220-1201/220-1202 and Security+ SY0-701/SY0-801 items.

## How a unit is mastered

1. **Teach.** Read every study card, then answer 2–3 recall prompts.
2. **Drill.** Answer every question in its own format (choice, command-line typed, order, or match) and actively recall the flashcards. Free-text typing is used only for command prompt and terminal commands. Definitions, ports, acronyms, and other facts are multiple choice. A miss comes back. Miss an item twice and that attempt fails. Two failed attempts return you to the missed study cards.
3. **Mixed retrieval.** Same day. About two thirds of the questions come from this unit and one third from earlier mastered units in the track. 90% or better on first attempts. Under 90% sends the misses back to the drill.
4. **Delayed check.** Opens the next calendar day. Reversed cards, reworded questions, typed command-line recall, and ordered steps. 90% or better, and every typed command or ordered-step item correct. A miss waits until the next day. Command grading accepts equivalent flags, aliases, and spacing.

Only a passed delayed check marks the unit mastered and opens the next unit. When every unit in an exam domain is mastered, a domain boss (15–20 questions, 90%) opens before the next domain. After every boss in a track, a 30-minute Quick Mock in exam proportions opens, and CompTIA tracks also open Exam Mode: up to 90 questions in 90 minutes, domain-weighted, with flag, palette, review, and an estimated scaled score (pass 675 / 700 / 750). Falling short sends the weakest units back into review. Choose SY0-701 or SY0-801 on the Security+ track; Exam Mode uses that version's weights. The Security+ V8 unit stays optional for mastery and does not block the Quick Mock.

FSRS schedules reviews of mastered items. When those reviews are due, Today puts them first and holds new material. Missing a mastered item drops it into relearning and marks the unit "Needs review" until it is answered correctly again. Self-rated flashcards never unlock a gate. XP and streaks are feedback only.

## Progress on two devices

Progress is stored in this browser under `master-study-shane-v3`. An older `master-study-shane-v2` save is imported as questions you have seen, not as mastered units. Use **Progress → Export progress** and **Import progress** to move the JSON file between the iPhone and the laptop.

## Install on iPhone

1. Open the site in Safari while online and let it finish loading.
2. Tap **Share → Add to Home Screen**.
3. Open it once from the Home Screen icon while online. After that it works offline.

When the app changes, the service worker uses a new `master-study-v3-…` cache and replaces the old one the next time you open it online. If a home-screen copy still shows an old question format, open the site in Safari while online, close the home-screen app completely, then open it again.

A correct answer plays a warm rising chime that rings out briefly. A miss plays a different lower tone. On iPhone, tap anything once to unlock audio, then answer a question. Use **Mute sounds** at the top of the screen, or **Progress → Sounds**, to turn them off. The choice is remembered in this browser.

## Develop

```bash
npm ci
npm test
npm run dev
```

`npm run build` typechecks, builds the static site into `dist/`, and writes the service worker. GitHub Pages is set to deploy from `main` `/` (repository root), so the production files also have to be committed at the root. After a source change, run `npm run publish:pages` and commit `index.html`, `sw.js`, `assets/`, `icons/`, `sounds/`, `manifest.webmanifest`, and `.nojekyll`. The Vite source entry is `index.src.html`. `.github/workflows/pages.yml` tests the app and fails if the committed root files do not match `dist`.

`master-study.html` is the previous single-file edition, without mastery gates.
