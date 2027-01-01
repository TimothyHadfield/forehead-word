# Forehead Word: chat log

## 2026-12-16 — built from scratch (builder)
- Brief: `manager-data/briefs/forehead-word-brief-2026-12-16.md` (+ the 12-15 wave brief). Reference: Same Word (look, structure, kits, tests; `_online` online.js 9e5f984d with Find players + 2-digit codes).
- Built rules + word lists + kit game, one phone with the forehead screen, online rooms (build 1, 3ca3438), then the three-phone test, mutation check, offline check (build 2, 928dbe3).
- Verified: unit 13/13, mutation 28/28, local UI both widths, three phones on real Firestore, PWA 18/18.
- Left for Tim: name, forehead tap design, who picks whose word, achievements, icon (progress.md).

## 2026-12-16 — polish pass, build 3 (builder)
- Brief: `manager-data/briefs/minigames-polish-brief-2026-12-16.md` (Tim gave design freedom for this pass). Review: `docs/review-2026-12-16.md`.
- Found the forehead word broke mid-word at phone width ("Elephan / t"); fixed with a measured fit. Added the guess moment (got it / Not it / gave up) on one phone and online, "1 wrong" counts, home tagline. Live 2e4592e.
- Verified: local-ui (new checks seen failing on build 2) local + live, three phones online on live, unit 13, mutation 28/28, pwa 18/18.

## 2026-12-16 — in person + remote pass, build 4 (builder, brief `manager-data/briefs/minigames-inperson-remote-brief-2026-12-16.md`)
- Tim: "make each one supported so that you can play in person well and easily, but also a remot option". Online already has questions, answers and guesses on screen (no game change). Home wording now shared by all 8 mini games ("Online: your own phones" / "Together: one phone"). Live 1ba22b7.

## 2026-12-30 — new-user fixes, build 5 (builder, manager's brief)
- Asked: cut-off letters on the forehead screen, one-tap Give up, Back left the site. All fixed; `js/back.mjs` and `tests/back-ui.mjs` are the same files in all 8 mini games. The clipping test compares pictures with and without `overflow: hidden`, which also found the sides of "Gypsy" cut.

## 2027-01-01 — shared kits, build 13 (builder rollout-C)
- online e980ca45, profile 2.5.2, fx 1.0.4; Back calls off a join in progress, no message after leaving one.
