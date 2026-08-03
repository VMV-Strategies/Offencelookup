# Offence Lookup

A mobile-friendly, Apple-style web app that searches the **Criminal Code**, **CDSA**, **YCJA** and **Privacy Act** text you supplied, and surfaces likely offences, elements ("facts in issue"), and general search / arrest / seizure authority.

**This is a training / research aid, not legal advice.** Always verify against the current Act and confirm with your supervisor or Crown counsel before acting. See the full step-by-step, beginner-friendly setup guide in the chat where this was built — this file is a quick-reference.

## Features

- Type an incident in plain English, tap Search, and get: a checklist of the elements ("facts in issue"), plain-English arrest/search/seizure authority, and a visual decision-flow diagram for arrest and search authority.
- The exact wording of the matched Criminal Code / CDSA / YCJA section is shown automatically (not hidden behind a tap).
- Beyond the curated offence list, the app also does a full-text comparison against every section of every uploaded Act and surfaces any additional sections whose real wording matches your description ("Other sections in your PDFs that may apply").
- Every offence card has an "Explain this simply" toggle with a plain-language, easy-reading-level explanation of the elements and the arrest/search/seizure authority.
- Works fully offline once installed, no AI/API key, no data leaves the device.

## What's in here

- `index.html`, `style.css`, `app.js` — the app itself (no build step, no backend server — it runs entirely in the browser).
- `data/offences.json` — curated offences (elements, arrest/search/seizure notes) written by hand, referencing real section numbers.
- `data/ccc.json`, `data/cdsa.json`, `data/ycja.json`, `data/privacy.json` — the actual text of each Act, extracted from the PDFs you uploaded, organized by section number.
- `manifest.json`, `service-worker.js`, `icons/` — makes the site installable to an iPhone home screen and usable offline.
- `tools/parse_statute.py` — the script that extracted `data/*.json` from the PDFs. Re-run this if you get an updated/amended PDF later (see "Updating the statute text" below).

## Hosting it for free on GitHub Pages

1. Create a new **public** repository on GitHub (e.g. `offence-lookup`).
2. Upload every file and folder in this project to that repository, keeping the same folder structure (`data/`, `icons/` must stay as folders, not be flattened).
3. In the repository, go to **Settings → Pages**.
4. Under "Build and deployment", set **Source** to `Deploy from a branch`, pick the `main` branch and the `/ (root)` folder, then **Save**.
5. Wait a minute or two, then refresh the Pages settings screen — it will show your live URL, something like `https://yourusername.github.io/offence-lookup/`.

## Installing it on your iPhone

1. Open the GitHub Pages URL from step 5 above in **Safari** on your iPhone (must be Safari, not Chrome, for "Add to Home Screen" to work fully).
2. Tap the **Share** button (square with an arrow) in Safari's toolbar.
3. Scroll down and tap **Add to Home Screen**.
4. Tap **Add**. An app icon now appears on your home screen and opens full-screen, without Safari's address bar.
5. Because of the offline cache built into this app, it will keep working even with no signal once you've opened it at least once per update.

## Updating the statute text later

If you get an amended PDF of any Act in the future:

1. Put the new PDF somewhere accessible and re-run `tools/parse_statute.py` (it needs Python 3 and the `pdftotext` command-line tool, part of the free `poppler-utils` package) pointing at the new file.
2. Replace the matching file in `data/` with the newly generated one.
3. Re-upload the changed file(s) to your GitHub repository — GitHub Pages updates automatically within a minute or two of a push.

## Known limitations (read this)

- The statute text was extracted automatically from a bilingual (English/French) PDF layout. It's been checked against a broad sample of commonly-used sections (assault, break and enter, arrest/search/seizure powers, CDSA offences, YCJA provisions, etc.) and is accurate for those. For any section not in that sample, there is a small chance of extraction noise (an extra running-header phrase, or a missing sub-clause) — always cross-check the exact wording against the official Act before relying on it operationally.
- The keyword search is intentionally simple (no AI/API calls, fully private, works offline) — it looks for matching words and phrases, not true language understanding. If nothing relevant comes up, try rephrasing with more concrete detail (what was taken, damaged, threatened; any weapon; any injury), or search directly by section number (e.g. `s. 348`).
- Classifications (summary/indictable/hybrid), elements, and authority notes in `data/offences.json` reflect general Canadian criminal procedure as of when this was built and are not a substitute for current case law, force policy, or Crown guidance.
