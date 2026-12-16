import { test } from "node:test";
import assert from "node:assert/strict";
import { wordKey, sameWord, cleanWord, CATEGORIES, wordsIn, pickWords, ord } from "../js/words.mjs";

test("guess matching is forgiving: case, spaces, punctuation, accents, a/an/the, simple plurals", () => {
  for (const [a, b] of [
    ["Elephant", "elephant"], ["ice cream", "Ice-Cream"], ["Ice cream", "icecream"], ["hot dog!", "Hot Dog"],
    ["Polar bear", "a polar bear"], ["Eiffel Tower", "the eiffel tower"], ["Octopus", "an octopus"],
    ["Cherry", "cherries"], ["Box", "boxes"], ["Glass", "glasses"], ["Cat", "cats"], ["Grapes", "grape"],
    ["French fries", "french fry"], ["Crème brûlée", "creme brulee"], ["Taco", "  taco  "], ["Mount Everest", "mt. everest".replace("mt.", "mount")],
  ]) assert.ok(sameWord(a, b), `${a} = ${b}`);
});

test("guess matching is not fuzzy: near misses are for the players to judge", () => {
  for (const [a, b] of [
    ["Snowman", "snowmen"], ["Dog", "puppy"], ["Bus", "bu"], ["Glass", "glas"], ["Cat", "cast"], ["Theater", "eater"],
    ["Ant", "a"], ["Pizza", ""], ["Bear", "polar bear"], ["Hamburger", "burger"],
  ]) assert.ok(!sameWord(a, b), `${a} != ${b}`);
  assert.equal(wordKey("bus"), "bus", "a short word keeps its s");
  assert.equal(wordKey("glass"), "glass", "a double s is not a plural");
  assert.equal(wordKey("The"), "the", "a lone 'the' is still a word");
  assert.equal(cleanWord("  a   very    long word that goes on and on and on  "), "a very long word that goes on");
});

test("word lists: 7 categories, 60+ words each, no repeats inside a category", () => {
  assert.equal(CATEGORIES.length, 7);
  for (const c of CATEGORIES) {
    assert.ok(c.words.length >= 60, `${c.name}: ${c.words.length}`);
    const keys = c.words.map(wordKey);
    assert.equal(new Set(keys).size, keys.length, `${c.name} has a repeat`);
    assert.ok(c.words.every((w) => w.length <= 30 && w === cleanWord(w)), `${c.name}: tidy words`);
  }
  assert.equal(wordsIn("mix").length, CATEGORIES.reduce((t, c) => t + c.words.length, 0));
});

test("picking words: different words, from the category, none matching what's avoided", () => {
  let x = 7; const rng = () => ((x = (x * 16807) % 2147483647) / 2147483647);
  for (let r = 0; r < 200; r++) {
    const ws = pickWords("animals", 6, rng, ["Dog", "cats"]);
    assert.equal(ws.length, 6);
    assert.equal(new Set(ws.map(wordKey)).size, 6);
    assert.ok(ws.every((w) => wordsIn("animals").includes(w)));
    assert.ok(!ws.some((w) => sameWord(w, "dog") || sameWord(w, "cat")));
  }
  assert.equal(pickWords("food", 3, () => 0).join(","), "Pizza,Hamburger,Hot dog");
});

test("places read 1st 2nd 3rd 4th 11th 12th 21st", () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ord), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd"]);
});
