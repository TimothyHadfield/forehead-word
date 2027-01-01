# Forehead Word: progress

## START HERE
**Live now: build 13 (2027-01-01), the current shared kits** (online e980ca45, profile 2.5.2, fx 1.0.4). Back calls off a join that is still waiting for the host (`NET.joining`), and leaving it says nothing. Checks: `manager-data/briefs/kit-rollout-2026-12-31.md`.
**Build 5 (2026-12-30), fixes from a new-user test.** Older build notes follow.
- **Letters were cut off** on the big forehead screen (g, j, p, q, y, and the sides of a wide word): the box hides overflow and its line is tight, so `.fore-word span` got padding. The small button lines had the same cut.
- **Give up asks first** ("Give up?" Keep playing / Give up), on one phone and online. The sheet now sits above the forehead screen.
- **Back button** (`js/back.mjs`, the same file in all 8 mini games): the phone's Back closes what is open one layer at a time (rules, My stats, Settings, the Online screen, the big word) and asks "Quit this game?" / "Leave the room?" instead of leaving the site. `wireBack()` in app.mjs lists the layers: a new panel needs a line there.
- Checks: new `tests/back-ui.mjs` 56 (fails on build 4), `npm test`, mutation, `tests/local-ui.mjs` (Give up is now two taps there). Not run: the real-Firestore test; Back in a live room on two real phones; the iPhone's own font.
- **Tim's calls (plainest built):** the three questions' wording.

Built 2026-12-16 by one builder from `Code Projects/manager-data/briefs/forehead-word-brief-2026-12-16.md` (+ the 12-15 wave brief). Reference: Same Word (look, structure, kits, tests). **Live, build 4** (Settings shows "Build 4"); code commit `1ba22b7` (in person + remote pass, brief `manager-data/briefs/minigames-inperson-remote-brief-2026-12-16.md`). Build 3 = polish pass (`docs/review-2026-12-16.md`).
- **Build 4 (in person + remote):** home choices use the wording shared by all 8 mini games: big button **"Online: your own phones"** (note "apart or in the same room") and the one-phone section label **"Together: one phone"** (Start keeps "pass the phone around"). How to play says the same. Checked remote: online already has everything on screen (typed question, Yes / Sort of / No taps from any other phone, typed guess auto-checked, Close enough, Give up), so no game change. An empty Ask online still means "asking out loud" (for the same room).

- Live: https://timothyhadfield.github.io/forehead-word/ (repo TimothyHadfield/forehead-word, Pages from main / root)
- Tim's words: `direction.md`. File map and rules for working here: `CLAUDE.md`.
- The game: everyone has a secret word picked by another player (or by the game). You see everyone's word but your own. On your turn ask one yes/no question or guess. Right = you finish (1st, 2nd...). Ends when one player is left.

## What is built
- **Rules** (`js/words.mjs`, `js/game.mjs`): forgiving guess matching (case, spaces, punctuation, accents, leading a/an/the, simple plurals: cherries/cherry, boxes/box, glasses/glass; nothing fuzzier). The chooser of people[j] is people[(j+off) % m], off = 1, 2 ... changes each game so you pick for someone new; never yourself. Turn order in seat order, the starter moves one seat each game. Questions and wrong guesses counted per player. "Close enough, count it": any other player, right after a wrong guess (online). Give up = you're out, your word shows. Results: those who guessed in order, then the one left ("last"), then those who gave up / left.
- **Word lists**: 7 categories x 65 words (Animals, Food, Places, Jobs, At home, Sports, Characters: generic only, no film/brand names). "Need ideas?" shows 4 from a chosen category; "Words" setting: Friends pick, or Random (any or one category).
- **Online** (main way): Make a room → 2-digit code (kit's new codes) + the kit's "Find players" button on the join screen. 2–6 players. Host picks Words in the lobby. Each phone: a card per player with their word, yours shows "?". Your turn: one box "A question, or your guess" + Ask / Guess / Give up. A question waits for any other phone to tap Yes / Sort of / No (first answer counts), then the turn passes. Log of every question, answer (and who answered), guess. gameId `forehead-word`, `turnTimeoutSec: 0`. A seat the kit hands to a computer (the person left) leaves the game: its words are filled in, it's out.
- **One phone**: names + Players stepper + Words. Pick: "Pass to Ben / Ana, look away" covers, one word box at a time with Need ideas?. Play: cards show names, counts and places only (•••, never a word until solved). "Hold it up" → full-screen 3-2-1 (no word) → the word, huge, facing the others, with Asked / Wrong / Right / Give up for the others to tap; the word vanishes on the tap, before the phone comes down. So the holder never sees it.
- **Build 3 polish:** the forehead word fits whole words (`fitFore()` shrinks until no word breaks; was "Elephan / t" at 393 px). A splash after each guess (`splash()` / `splashGot()` in app.mjs): one phone Right = "<name> got it!" + word + place + confetti, tap to go on; Wrong = "Not it" + next turn, `quiet` (taps go through, word stays secret); Give up = the word. Online (`netMoments()`, driven by new entries in `p.done` so "Close enough" counts): you = "You got it!" splash, others = a toast, your wrong guess = "Not it". Counts say "1 wrong" (was a cross). Home tagline.
- **2026-12-30: profile kit 2.4.2 + shared `online.js` a77165e1** (build 8): the phone's Back closes My stats and Rules, and My stats no longer lists the same average twice. `js/profile.js` and `css/profile.css` copied unchanged; friend-match parts stay off here.
- **2026-12-30: game-pwa kit 1.5.0** (build 6): the "New version" check no longer fires on a deploy that didn't happen. A newer server date is only a hint now; the live files must really differ (`js/pwa.js`, `sw.js`, `tools/pwa-check.mjs` copied unchanged).
- Game log (`_profile` kit, game id `forehead-word`): online = won if 1st, score = place (low good), rounds = questions; one phone = played (no winner of mine). 3 achievements. PWA kit (offline one-phone play, update pill). Sound kit. House look from Same Word.

## Checks run (2026-12-16)
- Build 4: `npm test` 13/13, `tests/local-ui.mjs` all ok locally (393 WebKit + 1280 Chromium), home screenshot looked at. LIVE build 4: `tests/two-browsers.mjs` all ok (33 checks, three phones, real Firestore; a first run under heavy laptop load timed out at Start with "Failed sending data to the peer" network errors, the rerun passed).
- Build 3: `node tests/local-ui.mjs` all ok local and live build 3 (new: whole-word fit for Elephant and Eiffel Tower, Not it with no word shown, got-it splash with word + place, give-up splash; seen failing on live build 2). `tests/two-browsers.mjs` all ok on live build 3 (new: Frendo's "You got it!", host's toast, Gabi's "Not it", close enough gives Gabi hers). `npm test` 13, mutation 28/28, pwa-check 18/18.
- `npm test`: 13 pass (matching yes/no lists, word lists, picking, a full 4-player game with exact counts and order, one-phone flow, game picks, 2 players, play again rotation, leaving, 300 random games checking secrecy for every seat at every step + JSON + never stuck).
- `node tools/mutation-check.mjs`: 28 breaks, 28 caught (incl. own word in own view, unsolved word public, turn order, counts, close enough, finishing order).
- `node tests/local-ui.mjs <url>`: all ok, WebKit 393×659 and Chromium 1280×800, local server: covers show no word, Need ideas?, no word on the turn screen or during the 3-2-1, word shows to the others, gone on tap, order and counts at the end, reload keeps results without logging twice, play again rotates who picks, 6 players with long names fit.
- `node tests/two-browsers.mjs <url>`: all ok, 3 WebKit phones on real Firestore (throwaway room, host leaves at the end): 2-digit code, each picks the next player's word, every phone's screen AND its received data lack its own word, typed question answered Yes from another phone, "bananas" right, "pengin" wrong then Close enough, same results on all phones, game logs, play again.
- `node tools/pwa-check.mjs`: 18/18 (WebKit).

## NOT verified
- A real iPhone (only Safari's engine headless); holding a real phone to a forehead (glare, auto-rotate, screen lock).
- Online with 4–6 phones; a player leaving mid-game online (unit-tested only); host hand-over.
- Online free-quota cost per game (one write per pick, question, answer, guess; small).
- Challenge games (`_profile`): not wired (no computer, multi-winner places).

## Decisions waiting for Tim (defaults are in place)
1. Name "Forehead Word" (repo `forehead-word`).
2. One-phone forehead: the others tap Asked / Wrong / Right on the outward screen (no hidden tap zone).
3. Who picks your word: the next player in the list, rotating each game.
4. Achievements: "Got it", "Sharp" (3 questions or fewer), "First place".
5. Icon: a blue head with an amber "?" card on the forehead, on navy.
6. (build 3) The "got it" moment stays up until tapped (or 4.5 s); "Not it" fades by itself after 1.6 s.
7. (build 3) No turn timer. Default: none.

## Standing instructions
- No computer player. No commercial version's name, wording or look.
- Kit files are unchanged copies (list in CLAUDE.md).
- Bump `data-version` and every `?v=` in index.html on each deploy.

## Traps
- The parent folder is not a repo: run git only inside `Forehead_Word` (or its worktree).
- `python -m http.server` started via Start-Process served an empty folder from the worktree (sandbox); a tiny node static server worked.
- The kit never marks a room "finished" (`isOver` is always false) so Play again works.
- `tests/two-browsers.mjs` uses the real shared Firestore (a throwaway room, left at the end, swept by the kit's expiry). Don't loop it.

## Rejected
- (none yet)
