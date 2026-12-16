import { test } from "node:test";
import assert from "node:assert/strict";
import { game, results, targetOf, activeSeats, sameWord } from "../js/game.mjs";

const rt = (s) => JSON.parse(JSON.stringify(s));
const seats = (names) => names.map((name) => ({ kind: "human", name }));
const act = (s, seat, a) => game.apply(rt(s), seat, a, Math.random);
let x = 11; const rng = () => ((x = (x * 16807) % 2147483647) / 2147483647);

// The words Ana (0), Ben (1), Cy (2), Di (3) get. Game 1: the chooser of people[j] is people[j+1].
function fourPlayers() {
  let s = game.setup(4, {}, rng, seats(["Ana", "Ben", "Cy", "Di"]));
  assert.equal(s.phase, "pick");
  assert.deepEqual([0, 1, 2, 3].map((c) => targetOf(s, c)), [3, 0, 1, 2], "Ben picks Ana's word, Cy picks Ben's, ...");
  s = act(s, 1, { t: "set", w: "Elephant" });   // Ana's word
  s = act(s, 2, { t: "set", w: "Pizza" });      // Ben's
  s = act(s, 3, { t: "set", w: "Eiffel Tower" });   // Cy's
  assert.throws(() => act(s, 1, { t: "set", w: "Dog" }), /Not your turn/, "a picked word can't change");
  s = act(s, 0, { t: "set", w: "Ice cream" });  // Di's
  return s;
}
// every string value anywhere inside a view
const strings = (v, out = []) => { if (typeof v === "string") out.push(v); else if (v && typeof v === "object") Object.values(v).forEach((y) => strings(y, out)); return out; };
const MINE ={ 0: "Elephant", 1: "Pizza", 2: "Eiffel Tower", 3: "Ice cream" };
// Every seat's own word must be missing from its view until it is finished; everyone else's must be there.
function checkSecrecy(s) {
  const pub = game.publicView(s);
  for (const i of s.people) {
    const own = s.words[i]; if (own == null) continue;
    const solved = s.phase === "over" || s.done.includes(i) || s.out.includes(i) || s.gone.includes(i);
    if (!solved) assert.equal(pub.known[i], undefined, `seat ${i}'s unsolved word is public`);
    if (!solved) {
      const seen = strings([pub, game.privateView(s, i)]);
      assert.ok(!seen.some((t) => sameWord(t, own)), `seat ${i} can see its own word "${own}" (phase ${s.phase})`);
      for (const j of s.people) if (j !== i && s.words[j] != null) assert.equal(game.privateView(s, i).words[j], s.words[j], `seat ${i} sees seat ${j}'s word`);
    }
  }
}

test("pick: each word is typed by another player, all secret from their owner; then play starts with the first player", () => {
  let s = game.setup(3, {}, rng, seats(["Ana", "Ben", "Cy"]));
  s = act(s, 1, { t: "set", w: "Owl" });   // Ana's word
  checkSecrecy(s);
  assert.equal(game.privateView(s, 1).words[0], "Owl", "Ben sees what he picked for Ana");
  assert.equal(game.privateView(s, 0).words[0], undefined, "Ana doesn't");
  assert.deepEqual(game.toAct(s).sort(), [0, 2]);
  assert.throws(() => act(s, 0, { t: "set", w: "  " }), /Type a word/);
  s = fourPlayers();
  assert.equal(s.phase, "play"); assert.equal(s.turn, 0);
  checkSecrecy(s);
  assert.deepEqual(game.privateView(s, 0).words, { 1: "Pizza", 2: "Eiffel Tower", 3: "Ice cream" });
});

test("a 4-player game: questions, answers, wrong and right guesses, close enough, finishing order and counts", () => {
  let s = fourPlayers();
  // Ana asks; the others answer (any one of them settles it); the turn passes to Ben
  s = act(s, 0, { t: "ask", q: "Am I an animal?" });
  assert.deepEqual(game.toAct(s), [1, 2, 3], "the others answer");
  assert.throws(() => act(s, 0, { t: "guess", g: "dog" }), /Not your turn/, "no guessing while a question is open");
  s = act(s, 2, { t: "answer", a: "yes" });
  assert.deepEqual(s.log[0], { k: "ask", s: 0, q: "Am I an animal?", a: "yes", by: 2 });
  assert.equal(s.turn, 1);
  assert.throws(() => act(s, 0, { t: "ask", q: "?" }), /Not your turn/, "turn order");
  // Ben guesses wrong, Cy guesses right ("the eiffel tower!")
  s = act(s, 1, { t: "guess", g: "Hamburger" });
  assert.equal(s.wrongs[1], 1); assert.equal(s.turn, 2);
  checkSecrecy(s);
  s = act(s, 2, { t: "guess", g: "the eiffel tower!" });
  assert.deepEqual(s.done, [2]); assert.equal(s.turn, 3);
  assert.equal(game.publicView(s).known[2], "Eiffel Tower", "a solved word is shown to everyone");
  checkSecrecy(s);
  // Di guesses "ice-creams": right. Then Ana's turn
  s = act(s, 3, { t: "guess", g: "ice-creams" });
  assert.deepEqual(s.done, [2, 3]); assert.equal(s.turn, 0);
  // Ana guesses "elefant": wrong, but Ben says close enough -> Ana 3rd, Ben last, game over
  s = act(s, 0, { t: "guess", g: "elefant" });
  assert.equal(s.wrongs[0], 1); assert.equal(s.turn, 1);
  assert.deepEqual(game.toAct(s), [1, 2, 3], "Ben's turn, and Cy or Di may count Ana's guess");
  assert.throws(() => act(s, 0, { t: "close" }), /Not your turn/, "you can't count your own guess");
  s = act(s, 1, { t: "close" });
  assert.equal(s.wrongs[0], 0, "a counted guess is not a wrong guess");
  assert.equal(s.phase, "over");
  const r = results(game.publicView(s));
  assert.deepEqual(r.map((x) => [s.names[x.seat], x.place, x.how, x.asks, x.wrongs]),
    [["Cy", 1, "got", 0, 0], ["Di", 2, "got", 0, 0], ["Ana", 3, "got", 1, 0], ["Ben", 4, "last", 0, 1]]);
  assert.deepEqual(game.publicView(s).known, MINE, "every word shows at the end");
});

test("one phone: questions answered out loud and spoken guesses judged by the others", () => {
  let s = fourPlayers();
  s = act(s, 0, { t: "ask", aloud: true });
  assert.equal(s.asks[0], 1); assert.equal(s.turn, 1); assert.equal(s.q, null);
  s = act(s, 1, { t: "judge", ok: false });
  s = act(s, 2, { t: "judge", ok: true });
  s = act(s, 3, { t: "give" });
  assert.deepEqual([s.wrongs[1], s.done, s.out], [1, [2], [3]]);
  assert.equal(s.turn, 0);
  assert.equal(game.publicView(s).known[3], "Ice cream", "giving up shows you your word");
  s = act(s, 0, { t: "judge", ok: true });
  assert.equal(s.phase, "over");
  assert.deepEqual(results(game.publicView(s)).map((x) => [x.seat, x.place, x.how]), [[2, 1, "got"], [0, 2, "got"], [1, 3, "last"], [3, 4, "out"]]);
});

test("game picks the words: from the category, all different, nobody types", () => {
  const s = game.setup(6, { pick: "game", cat: "sports" }, rng, seats(["A", "B", "C", "D", "E", "F"]));
  assert.equal(s.phase, "play");
  assert.equal(new Set(s.words).size, 6);
  checkSecrecy(s);
});

test("2 players: the game ends when the first one guesses", () => {
  let s = game.setup(2, {}, rng, seats(["Ana", "Ben"]));
  s = act(s, 1, { t: "set", w: "Cow" }); s = act(s, 0, { t: "set", w: "Moon" });
  s = act(s, 0, { t: "guess", g: "cows" });
  assert.equal(s.phase, "over");
  assert.deepEqual(results(game.publicView(s)).map((x) => [x.seat, x.how]), [[0, "got"], [1, "last"]]);
});

test("play again: new words, someone new picks yours, the next player starts, counts reset", () => {
  let s = game.setup(3, { pick: "game" }, rng, seats(["Ana", "Ben", "Cy"]));
  s = act(s, 0, { t: "give" }); s = act(s, 1, { t: "give" });
  assert.equal(s.phase, "over");
  s = act(s, 2, { t: "again", g: 1 });
  assert.throws(() => act(s, 0, { t: "again", g: 1 }), /Not your turn|A new game/);
  assert.equal(s.gameNo, 2); assert.equal(s.phase, "play"); assert.equal(s.turn, 1, "game 2 starts with the 2nd player");
  assert.deepEqual([s.out, s.done, s.asks], [[], [], [0, 0, 0]]);
  s = game.setup(3, {}, rng, seats(["Ana", "Ben", "Cy"]));
  const g1 = [0, 1, 2].map((c) => targetOf(s, c));
  s.phase = "over"; s = act(s, 0, { t: "again" });
  const g2 = [0, 1, 2].map((c) => targetOf(s, c));
  assert.deepEqual([g1, g2], [[2, 0, 1], [1, 2, 0]]);
});

test("a person who leaves (the kit's computer takes the seat): their words are filled in, they are out", () => {
  let s = game.setup(3, {}, rng, seats(["Ana", "Ben", "Cy"]));
  s = act(s, 1, { t: "set", w: "Owl" });
  s = act(s, 2, game.bot());          // Cy leaves during the pick: the word Cy owed Ben, and Cy's own, get picked
  assert.ok(s.words[1] && s.words[2], "Ben's and Cy's words filled in");
  assert.equal(s.phase, "play"); assert.deepEqual(activeSeats(s), [0, 1]);
  checkSecrecy(s);
  s = act(s, 0, { t: "ask", q: "Is it big?" });
  assert.deepEqual(game.toAct(s), [1], "a seat that left doesn't answer");
  s = act(s, 1, game.bot());          // Ben leaves too: Ana is the last one
  assert.equal(s.phase, "over");
  assert.deepEqual(results(game.publicView(s)).map((r) => [r.seat, r.how]), [[0, "last"], [2, "out"], [1, "out"]]);
  const comp = game.setup(4, {}, rng, [{ kind: "human", name: "A" }, { kind: "computer" }, { kind: "human", name: "C" }, { kind: "empty" }]);
  assert.deepEqual(comp.people, [0, 2], "computer seats sit out");
});

test("300 random games: no illegal state, secrecy at every step, JSON-safe, never stuck", () => {
  for (let g = 0; g < 300; g++) {
    const n = 2 + (g % 5), names = Array.from({ length: n }, (_, i) => "P" + i);
    let s = game.setup(n, { pick: g % 3 ? "players" : "game", cat: ["mix", "food", "jobs"][g % 3] }, rng, seats(names));
    let steps = 0, games = 0;
    while (games < 2 && steps < 2000) {
      steps++;
      checkSecrecy(s);
      const who = game.toAct(s); assert.ok(who.length > 0, "someone can act");
      const seat = who[Math.floor(rng() * who.length)], r = rng();
      let a;
      if (s.phase === "pick") a = { t: "set", w: "w" + g + "x" + steps };
      else if (s.phase === "over") { a = { t: "again", g: s.gameNo }; games++; }
      else if (s.q) a = { t: "answer", a: ["yes", "no", "sort"][Math.floor(r * 3)] };
      else if (seat !== s.turn) a = { t: "close" };
      else if (r < 0.4) a = { t: "ask", q: "Q" + steps };
      else if (r < 0.7) a = { t: "guess", g: r < 0.55 ? s.words[seat] : "nope" };
      else if (r < 0.95) a = { t: "judge", ok: r < 0.8 };
      else a = { t: "give" };
      s = act(s, seat, a);
      assert.deepEqual(rt(s), s);
      if (s.phase === "play") assert.ok(activeSeats(s).includes(s.turn), "the turn is someone still guessing");
      if (s.phase === "over" && a.t !== "again") {
        const res = results(game.publicView(s));
        assert.equal(res.length, n); assert.equal(new Set(res.map((x) => x.seat)).size, n);
        assert.ok(res.filter((x) => x.how === "last").length <= 1);
      }
    }
    assert.ok(games >= 2, "two games finished");
  }
});
