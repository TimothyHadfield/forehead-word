# Forehead Word (everyone sees your word but you; ask yes/no questions, then guess it)

Live: https://timothyhadfield.github.io/forehead-word/ (repo TimothyHadfield/forehead-word, Pages from main / root).
Read progress.md first, and direction.md for Tim's words. Tim's global rules and Code Projects/CLAUDE.md apply.

- Plain static site, no build step. `npm test` = node tests for the rules (`tests/*.test.mjs`, a few seconds).
- `js/words.mjs` the pure rules (guess matching, word lists, ideas). `js/game.mjs` the game in the shape the `_online` kit wants (also used for one phone). `js/app.mjs` the page, including the online room (it imports `js/online.js` only when a room is opened or resumed).
- Online: shared kit `_online`, Firestore project `th-board-games`, gameId `forehead-word`. No rules change (the rules take any gameId). Never write to live Firestore from unit tests.
- Secrecy: a seat's own word is never in `publicView` or its own `privateView` until it is solved or the game ends. Tested per seat.
- Kit copies, unchanged (`-text` in .gitattributes): js/online.js, js/fx.js, js/profile.js, js/pwa.js, sw.js, css/profile.css, tools/make-icons.mjs, tools/pwa-check.mjs. Update by re-copying from `Board and Card Games/_<kit>/`. online.js is loaded as `online.js?v=<stamp>` (`node _online/tools/stamp.mjs`).
- `js/back.mjs` = the phone's Back button, `tests/back-ui.mjs` its check (`node tests/back-ui.mjs`): the same two files in all 8 mini games, so change them everywhere together.
- Bump `data-version` on the pwa.js tag in index.html and every `?v=` together on each deploy that changes files.
- No commercial version's name, wording or look anywhere (site, docs, commit messages).
