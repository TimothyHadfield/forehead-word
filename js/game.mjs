// Forehead Word: the game in the shape the shared online kit wants (js/online.js = _online/online.js).
// The one-phone game drives the same functions directly.
//
// 1. Pick: each player types the secret word for one other player (the chooser of people[j] is
//    people[(j + off) % m], off changes each game so you pick for someone new), or the game picks them all.
// 2. Play, in turn order: on your turn ask one yes/no question about your own word (the others answer
//    Yes / No / Sort of; on one phone it's answered out loud), or guess it. Right = you finish and get the
//    next place. Wrong = the turn ends; the others may say "Close enough, count it". Or give up.
// 3. Over when one player (or none) is still guessing. Places, question and wrong-guess counts.
//
// Secrecy: a seat's own word is never in publicView, and never in its own privateView, until that seat
// has finished (solved, gave up, left) or the game is over. Everyone else's words are in each seat's privateView.
//
// No computer player: a seat the host started with as a computer sits out (it is not in `people`).
// A seat the kit hands to a computer mid-game (its person left) leaves: its word is revealed, it is out.
import { wordKey, sameWord, cleanWord, cleanQuestion, pickWords, CAT_IDS } from "./words.mjs";

const clean = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n);
export const MIN_PLAYERS = 2, MAX_PLAYERS = 6;
export const ANSWERS = { yes: "Yes", no: "No", sort: "Sort of" };

export const game = {
  id: "forehead-word", minSeats: 2, maxSeats: MAX_PLAYERS,

  // options: { pick: "players" | "game", cat: category id or "mix" }
  setup(n, options, rng, seats) {
    const o = options || {}, people = [];
    for (let i = 0; i < n; i++) if (!seats || !seats[i] || (seats[i].kind !== "computer" && seats[i].kind !== "empty")) people.push(i);
    if (people.length < MIN_PLAYERS) throw new Error("Forehead Word needs at least 2 players.");
    const s = {
      v: 1, n,
      names: Array.from({ length: n }, (_, i) => clean(seats && seats[i] && seats[i].name, 20) || "Player " + (i + 1)),
      people, pick: o.pick === "game" ? "game" : "players", cat: CAT_IDS.includes(o.cat) ? o.cat : "mix",
      gameNo: 0, gone: [],
    };
    newGame(s, rng);
    return s;
  },

  toAct(s) {
    const live = (i) => !s.gone.includes(i);
    if (s.phase === "pick") return s.people.filter((c) => live(c) && s.words[targetOf(s, c)] == null);
    if (s.phase === "over") return s.people.filter(live);
    if (s.q) return s.people.filter((i) => live(i) && i !== s.q.seat && !s.q.skip.includes(i));
    const out = [s.turn];
    if (s.lastWrong) s.people.forEach((i) => { if (live(i) && i !== s.turn && i !== s.lastWrong.seat) out.push(i); });
    return out;
  },

  apply(s, seat, a, rng) {
    if (!a || !game.toAct(s).includes(seat)) throw new Error("Not your turn.");
    if (a.t === "leave") { leave(s, seat, rng); return s; }
    if (s.phase === "pick") {
      if (a.t !== "set") throw new Error("Pick a word first.");
      const w = cleanWord(a.w);
      if (!wordKey(w)) throw new Error("Type a word.");
      const t = targetOf(s, seat);
      s.words[t] = w; s.by[t] = seat;
      if (s.people.every((i) => s.words[i] != null)) startPlay(s);
      return s;
    }
    if (s.phase === "over") {
      if (a.t !== "again") throw new Error("The game is over.");
      if (a.g != null && a.g !== s.gameNo) throw new Error("A new game already started.");
      newGame(s, rng);
      return s;
    }
    // ---- play
    if (a.t === "answer") {
      if (!s.q) throw new Error("No question to answer.");
      if (a.a === "skip") { s.q.skip.push(seat); if (!game.toAct(s).length) { s.q = null; nextTurn(s); } return s; }
      if (!ANSWERS[a.a]) throw new Error("Answer Yes, No or Sort of.");
      const e = s.log[s.q.i]; e.a = a.a; e.by = seat;
      s.q = null; nextTurn(s);
      return s;
    }
    if (a.t === "close") {
      const lw = s.lastWrong;
      if (!lw || seat === lw.seat) throw new Error("Nothing to count.");
      const e = s.log[lw.i]; e.ok = true; e.close = seat;
      s.wrongs[lw.seat]--; s.lastWrong = null;
      finish(s, lw.seat);
      if (s.phase === "play" && !isActive(s, s.turn)) nextTurn(s);
      return s;
    }
    if (seat !== s.turn) throw new Error("Not your turn.");
    if (a.t === "ask") {
      s.lastWrong = null; s.asks[seat]++;
      const q = cleanQuestion(a.q);
      s.log.push({ k: "ask", s: seat, q, a: null, by: null });
      if (a.aloud) nextTurn(s);                       // one phone: answered out loud
      else s.q = { seat, text: q, i: s.log.length - 1, skip: [] };
      return s;
    }
    if (a.t === "guess" || a.t === "judge") {
      let g = "", ok;
      if (a.t === "guess") { g = cleanWord(a.g); if (!wordKey(g)) throw new Error("Type your guess."); ok = sameWord(g, s.words[seat]); }
      else ok = !!a.ok;                               // one phone: the others judged a spoken guess
      s.lastWrong = null;
      s.log.push({ k: "guess", s: seat, g, ok });
      if (ok) { finish(s, seat); if (s.phase === "play") nextTurn(s); }
      else { s.wrongs[seat]++; s.lastWrong = { seat, i: s.log.length - 1 }; nextTurn(s); }
      return s;
    }
    if (a.t === "give") {
      s.lastWrong = null; s.out.push(seat); s.log.push({ k: "give", s: seat });
      checkOver(s); if (s.phase === "play") nextTurn(s);
      return s;
    }
    throw new Error("That move isn't allowed now.");
  },

  publicView(s) {
    const known = {};
    s.people.forEach((i) => { if (s.words[i] != null && (s.phase === "over" || !isActive(s, i))) known[i] = s.words[i]; });
    return {
      n: s.n, names: s.names, people: s.people, phase: s.phase, pick: s.pick, cat: s.cat, gameNo: s.gameNo,
      chooser: s.chooser, set: s.people.map((i) => s.words[i] != null), turn: s.turn,
      q: s.q ? { seat: s.q.seat, text: s.q.text } : null, lastWrong: s.lastWrong ? { seat: s.lastWrong.seat } : null,
      log: s.log, asks: s.asks, wrongs: s.wrongs, done: s.done, out: s.out, gone: s.gone, known,
    };
  },

  // Everyone's word except this seat's own (that one shows in publicView.known once it's finished).
  privateView(s, seat) {
    if (!s.people.includes(seat)) return {};
    const words = {};
    s.people.forEach((i) => { if (i !== seat && s.words[i] != null) words[i] = s.words[i]; });
    return { words };
  },

  bot() { return { t: "leave" }; },

  isOver() { return false; },   // after the end the table stays open for "Play again"
};

// ------------------------------------------------------------------ helpers
const isActive = (s, i) => s.people.includes(i) && !s.done.includes(i) && !s.out.includes(i) && !s.gone.includes(i);
export function activeSeats(s) { return s.people.filter((i) => isActive(s, i)); }
// The seat whose word `c` picks.
export function targetOf(s, c) { return s.people.find((t) => s.chooser[t] === c); }

function newGame(s, rng) {
  const m = s.people.length;
  s.gameNo++;
  const off = 1 + ((s.gameNo - 1) % (m - 1));
  s.chooser = Array(s.n).fill(null);
  s.people.forEach((p, j) => { s.chooser[p] = s.people[(j + off) % m]; });
  s.words = Array(s.n).fill(null); s.by = Array(s.n).fill(null);
  s.asks = Array(s.n).fill(0); s.wrongs = Array(s.n).fill(0);
  s.done = []; s.out = s.gone.slice(); s.log = []; s.q = null; s.lastWrong = null; s.turn = -1;
  s.phase = "pick";
  // the game fills in the words itself, and for anyone whose chooser has left
  const auto = s.people.filter((t) => s.pick === "game" || s.gone.includes(s.chooser[t]) || s.gone.includes(t));
  const ws = pickWords(s.cat, auto.length, rng, []);
  auto.forEach((t, k) => { s.words[t] = ws[k]; });
  if (s.people.every((i) => s.words[i] != null)) startPlay(s);
}
function startPlay(s) {
  s.phase = "play";
  const m = s.people.length, first = (s.gameNo - 1) % m;
  s.turn = -1;
  for (let k = 0; k < m; k++) { const i = s.people[(first + k) % m]; if (isActive(s, i)) { s.turn = i; break; } }
  checkOver(s);
}
function nextTurn(s) {
  if (s.phase !== "play") return;
  const m = s.people.length, at = Math.max(0, s.people.indexOf(s.turn));
  for (let k = 1; k <= m; k++) { const i = s.people[(at + k) % m]; if (isActive(s, i)) { s.turn = i; return; } }
}
function finish(s, seat) { if (!s.done.includes(seat)) s.done.push(seat); checkOver(s); }
function checkOver(s) {
  if (s.phase === "play" && activeSeats(s).length <= 1) { s.phase = "over"; s.q = null; s.lastWrong = null; }
}
function leave(s, seat, rng) {
  if (!s.gone.includes(seat)) s.gone.push(seat);
  if (s.phase !== "over" && !s.out.includes(seat) && !s.done.includes(seat)) s.out.push(seat);
  if (s.phase === "pick") {
    for (const t of [targetOf(s, seat), seat]) {   // the word they owed someone, and their own (no one needs to pick it now)
      if (t != null && s.words[t] == null) s.words[t] = pickWords(s.cat, 1, rng, s.words.filter(Boolean))[0] || "Mystery";
    }
    if (s.people.every((i) => s.words[i] != null)) startPlay(s);
    return;
  }
  if (s.phase !== "play") return;
  if (s.q && s.q.seat === seat) s.q = null;
  if (s.lastWrong && s.lastWrong.seat === seat) s.lastWrong = null;
  checkOver(s);
  if (s.phase === "play" && (s.turn === seat || !isActive(s, s.turn))) nextTurn(s);
  else if (s.phase === "play" && s.q && !game.toAct(s).length) { s.q = null; nextTurn(s); }
}

// The final order: those who guessed (in order), then those still guessing, then those who gave up / left.
// Returns [{ seat, place, how: "got" | "last" | "out", asks, wrongs }].
export function results(p) {
  const rows = [], add = (seat, how) => rows.push({ seat, how, asks: p.asks[seat], wrongs: p.wrongs[seat] });
  p.done.forEach((i) => add(i, "got"));
  p.people.forEach((i) => { if (!p.done.includes(i) && !p.out.includes(i)) add(i, "last"); });
  p.out.forEach((i) => { if (p.people.includes(i) && !p.done.includes(i)) add(i, "out"); });
  rows.forEach((r, k) => { r.place = k + 1; });
  return rows;
}

export { wordKey, sameWord };
