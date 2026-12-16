// Breaks the rules one at a time (in a temp copy) and checks the tests catch every break.
// node tools/mutation-check.mjs
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { spawnSync } from "node:child_process";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "..");
const M = [
  ["js/words.mjs", '.toLowerCase()', '', "case not ignored"],
  ["js/words.mjs", 'let k = t.replace(/ /g, "");', 'let k = t;', "spaces not ignored"],
  ["js/words.mjs", '.replace(/[^a-z0-9 ]/g, " ")', '', "punctuation not ignored"],
  ["js/words.mjs", '.normalize("NFD")', '', "accents not ignored"],
  ["js/words.mjs", 't = t.replace(/^(a|an|the) (?=\\S)/, "");', '', "a / an / the not dropped"],
  ["js/words.mjs", 'k = k.slice(0, -1);', '', "plural s not folded"],
  ["js/words.mjs", 'k = k.slice(0, -3) + "y";', '', "plural ies not folded"],
  ["js/words.mjs", '/(ss|sh|ch|x|z)es$/', '/(sh|ch|z)es$/', "boxes / glasses not folded"],
  ["js/words.mjs", '!k.endsWith("ss")', 'true', "double s treated as plural"],
  ["js/words.mjs", 'k.length > 3 && k.endsWith("s")', 'k.length > 1 && k.endsWith("s")', "short words lose their s"],
  ["js/words.mjs", 'return !!x && x === wordKey(b);', 'return wordKey(b).includes(x);', "guess matching fuzzy (contains)"],
  ["js/words.mjs", 'if (!keys.has(k)) { keys.add(k); out.push(w); }', 'out.push(w);', "picked words can repeat / match avoided"],
  ["js/game.mjs", 's.people.forEach((i) => { if (i !== seat && s.words[i] != null) words[i] = s.words[i]; });', 's.people.forEach((i) => { if (s.words[i] != null) words[i] = s.words[i]; });', "own word in own private view"],
  ["js/game.mjs", 'if (s.words[i] != null && (s.phase === "over" || !isActive(s, i))) known[i] = s.words[i];', 'if (s.words[i] != null) known[i] = s.words[i];', "unsolved words in the public view"],
  ["js/game.mjs", 's.chooser[p] = s.people[(j + off) % m];', 's.chooser[p] = s.people[(j + 1) % m];', "same chooser every game"],
  ["js/game.mjs", 'const off = 1 + ((s.gameNo - 1) % (m - 1));', 'const off = (s.gameNo - 1) % m;', "a player can pick their own word"],
  ["js/game.mjs", 'for (let k = 1; k <= m; k++) { const i = s.people[(at + k) % m]; if (isActive(s, i)) { s.turn = i; return; } }', 'for (let k = 1; k <= m; k++) { const i = s.people[(at + k) % m]; { s.turn = i; return; } }', "turn goes to finished players"],
  ["js/game.mjs", 'if (a.aloud) nextTurn(s);', 'nextTurn(s);', "online question doesn't wait for an answer"],
  ["js/game.mjs", 's.q = null; nextTurn(s);\n      return s;', 's.q = null;\n      return s;', "answer doesn't end the turn"],
  ["js/game.mjs", 'else { s.wrongs[seat]++; s.lastWrong', 'else { s.lastWrong', "wrong guesses not counted"],
  ["js/game.mjs", 's.lastWrong = null; s.asks[seat]++;', 's.lastWrong = null;', "questions not counted"],
  ["js/game.mjs", 's.wrongs[lw.seat]--; s.lastWrong = null;', 's.lastWrong = null;', "close enough still counts as wrong"],
  ["js/game.mjs", 'i !== s.turn && i !== s.lastWrong.seat) out.push(i)', 'i !== s.turn) out.push(i)', "you can count your own guess"],
  ["js/game.mjs", 'activeSeats(s).length <= 1', 'activeSeats(s).length < 1', "game goes on with one player left"],
  ["js/game.mjs", 'p.done.forEach((i) => add(i, "got"));', 'p.people.forEach((i) => { if (p.done.includes(i)) add(i, "got"); });', "finishing order = seat order"],
  ["js/game.mjs", 'if (s.phase !== "over" && !s.out.includes(seat) && !s.done.includes(seat)) s.out.push(seat);', '', "a player who left still plays"],
  ["js/game.mjs", "seats[i].kind !== \"computer\" && ", "", "computer seats play"],
  ["js/game.mjs", 'if (s.people.every((i) => s.words[i] != null)) startPlay(s);\n      return s;', 'startPlay(s);\n      return s;', "play starts before every word is picked"],
];
let caught = 0;
for (const [file, from, to, what] of M) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fw-mut-"));
  for (const d of ["js", "tests"]) fs.cpSync(path.join(root, d), path.join(tmp, d), { recursive: true });
  fs.writeFileSync(path.join(tmp, "package.json"), '{"type":"module"}');
  const f = path.join(tmp, file), src = fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");
  if (!src.includes(from)) { console.log("MISSING  " + what); fs.rmSync(tmp, { recursive: true, force: true }); continue; }
  fs.writeFileSync(f, src.replace(from, to));
  const r = spawnSync(process.execPath, ["--test", "tests/words.test.mjs", "tests/game.test.mjs"], { cwd: tmp, encoding: "utf8" });
  const ok = r.status !== 0; if (ok) caught++;
  console.log((ok ? "caught   " : "MISSED   ") + what);
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`${caught} of ${M.length} breaks caught`); process.exitCode = caught === M.length ? 0 : 1;
