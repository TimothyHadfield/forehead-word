// One phone, headless: a 4-player game to the end, at iPhone size (WebKit) and laptop (Chromium).
// node tests/local-ui.mjs <url> [outDir]
// Checks no screen shows a player a word they shouldn't see: while words are picked (pass-around covers),
// on the turn screen, and during the 3-2-1 before the phone is on the forehead.
import { createRequire } from "node:module"; import path from "node:path"; import os from "node:os"; import fs from "node:fs";
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), ".claude/tools/node_modules/playwright"));
const url = process.argv[2] || "http://127.0.0.1:8131/", out = process.argv[3] || null;
if (out) fs.mkdirSync(out, { recursive: true });
const bad = [], ok = (c, t) => { console.log((c ? "ok   " : "FAIL ") + t); if (!c) bad.push(t); };
const WORDS = ["Elephant", "Pizza", "Eiffel Tower", "Ice cream"];   // Ana's, Ben's, Cy's, Di's

async function run(tag, engine, ctxOpt) {
  const b = await pw[engine].launch(), ctx = await b.newContext({ ...ctxOpt, serviceWorkers: "block" }), page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  const shot = (n) => (out ? page.screenshot({ path: path.join(out, `${tag}-${n}.png`) }) : null);
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1);
  const onScreen = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.width > 0; }, sel);
  const bodyText = () => page.evaluate(() => document.body.innerText);
  const noWords = async (list, what) => { const t = (await bodyText()).toLowerCase(); const seen = list.filter((w) => t.includes(w.toLowerCase())); ok(!seen.length, `${tag}: ${what}${seen.length ? " (shows " + seen.join(", ") + ")" : ""}`); };
  try {
    await page.goto(url); await page.waitForFunction(() => window.ForeheadWord);
    await page.evaluate(() => { localStorage.clear(); }); await page.reload(); await page.waitForFunction(() => window.ForeheadWord);
    await shot("0-home"); ok(await fits(), `${tag}: home fits, no scroll`);
    for (const [i, n] of ["Ana", "Ben", "Cy", "Di"].entries()) await page.fill(`[data-name="${i}"]`, n);
    await page.click("[data-act=local]");
    // pick, in seat order: Ana picks Di's word, Ben Ana's, Cy Ben's, Di Cy's
    const order = [["Ana", "Di", 3], ["Ben", "Ana", 0], ["Cy", "Ben", 1], ["Di", "Cy", 2]];
    for (const [k, [chooser, owner, w]] of order.entries()) {
      ok(new RegExp(`Pass to ${chooser}`).test(await page.textContent(".cover")) && new RegExp(`${owner}, look away`).test(await page.textContent(".cover")), `${tag}: pass to ${chooser}, ${owner} looks away`);
      await noWords(WORDS, `cover before ${chooser} shows no word`);
      if (k === 0) await shot("1-cover");
      await page.click("[data-act=uncover]");
      ok(await onScreen("#word"), `${tag}: ${chooser}'s word box is on screen`);
      if (k === 0) { await page.click("[data-act=ideas]"); ok((await page.locator(".idea-row .chip").count()) === 4, `${tag}: Need ideas? gives 4 words`); await shot("2-pick"); ok(await fits(), `${tag}: pick screen fits`); }
      await page.fill("#word", WORDS[w]); await page.click("[data-act=lock]");
    }
    await page.waitForSelector("[data-act=forehead]");
    ok(/Ana's turn/.test(await page.textContent(".phase")), `${tag}: Ana starts`);
    await noWords(WORDS, "the turn screen shows no unsolved word");
    await shot("3-turn"); ok(await fits(), `${tag}: turn screen fits`);
    // Ana: hold it up. No word during the 3-2-1, then her word, big
    await page.click("[data-act=forehead]");
    await noWords(WORDS, "no word during the 3-2-1");
    await shot("4-count");
    await page.waitForSelector(".fore-word", { timeout: 5000 });
    ok((await page.textContent(".fore-word")).trim() === "Elephant", `${tag}: Ana's word shows to the others`);
    const wholeWords = async (who) => { const r = await page.evaluate(() => { const s = document.querySelector(".fore-word span"); if (!s) return null; const g = document.createRange(); g.selectNodeContents(s); const tops = new Set([...g.getClientRects()].map((x) => Math.round(x.top))); return { lines: tops.size, words: s.textContent.trim().split(/\s+/).length, over: s.scrollWidth > s.clientWidth + 1 }; });
      ok(r && r.lines <= r.words && !r.over, `${tag}: ${who}'s word fits with no mid-word break ${JSON.stringify(r)}`); };
    await wholeWords("Ana");
    ok(await onScreen("[data-act=fore-right]"), `${tag}: Right / Wrong / Asked on screen`);
    await shot("5-forehead");
    await page.click("[data-act=fore-ask]");
    ok(!(await page.$(".fore")), `${tag}: the word is gone as soon as they tap`);
    await noWords(WORDS, "after Asked, no word on screen");
    ok(/Ben's turn/.test(await page.textContent(".phase")), `${tag}: then Ben's turn`);
    // right and give up show a splash the holder taps away; wrong shows "Not it" that taps go through
    const hold = async (act, check) => { await page.click("[data-act=forehead]"); await page.waitForSelector(".fore-word", { timeout: 5000 }); if (check) await check(); await page.click(`[data-act=${act}]`); if (act === "give") await page.click("[data-act=give-yes]"); if (act === "fore-right" || act === "give") { await page.waitForSelector(".splash"); return; } };
    const tapOn = () => page.click(".splash");
    await hold("fore-wrong");                    // Ben wrong
    ok(/Not it/.test(await page.textContent(".splash")) && /Cy's turn/.test(await page.textContent(".splash")), `${tag}: a wrong guess says "Not it", next turn`);
    await noWords(WORDS, "after Wrong, Ben's word stays secret");
    await page.waitForTimeout(500); await shot("5b-notit");
    await hold("fore-right", () => wholeWords("Cy"));   // Cy right: 1st
    ok(/Cy got it!/.test(await page.textContent(".splash")) && /Eiffel Tower/.test(await page.textContent(".splash")) && /1st/.test(await page.textContent(".splash")), `${tag}: a right guess shows Cy's word and place`);
    await page.waitForTimeout(600); await shot("5c-gotit"); await tapOn();
    ok(/Eiffel Tower/.test(await page.textContent(".cards")) && /1st/.test(await page.textContent(".cards")), `${tag}: Cy's word shows once solved, 1st`);
    await hold("give");                   // Di gives up
    ok(/Di gave up/.test(await page.textContent(".splash")) && /Ice cream/.test(await page.textContent(".splash")), `${tag}: giving up shows the word`);
    await tapOn();
    await hold("fore-right"); await tapOn();     // Ana right: 2nd -> Ben is last, game over
    await page.waitForSelector(".res");
    const res = await page.locator(".rr").allTextContents();
    ok(/^1st\s*Cy\s*Eiffel Tower/.test(res[0]) && /^2nd\s*Ana\s*Elephant\s*1 question/.test(res[1]) && /^3rd\s*Ben\s*Pizza.*1 wrong.*last/.test(res[2]) && /^–\s*Di\s*Ice cream.*gave up/.test(res[3]), `${tag}: order and counts ${JSON.stringify(res)}`);
    await shot("6-over"); ok(await fits(), `${tag}: results fit, no scroll`);
    const rec = await page.evaluate(() => Profile.log().at(-1));
    ok(rec && rec.m === "friends", `${tag}: game log has the game ${JSON.stringify(rec)}`);
    await page.reload(); await page.waitForFunction(() => window.ForeheadWord);
    ok((await page.locator(".rr").count()) === 4, `${tag}: a reload keeps the results`);
    ok((await page.evaluate(() => Profile.log().length)) === 1, `${tag}: and doesn't log the game twice`);
    await page.click("[data-act=again]");
    ok(/Pass to Ana/.test(await page.textContent(".cover")) && /Cy, look away/.test(await page.textContent(".cover")), `${tag}: play again: Ana picks for someone new (Cy, not Di)`);
    await page.click("#tabs [data-tab=settings]"); await page.click("#v-settings [data-act=quit]");
    // 6 players, game picks, long names
    for (let k = 0; k < 2; k++) await page.click("[data-step=players][data-d='1']");
    await page.selectOption("#wordsSel", "game:places");
    for (let i = 0; i < 6; i++) await page.fill(`[data-name="${i}"]`, "Longname" + i + "xy");
    await shot("7-home6"); ok(await fits(), `${tag}: 6-player home fits`);
    await page.click("[data-act=local]");
    ok(await page.$("[data-act=forehead]") != null, `${tag}: game picks: straight to play`);
    await hold("fore-wrong"); await hold("fore-ask");
    await shot("8-six"); ok(await fits(), `${tag}: 6 players fit, no scroll`);
    ok(await onScreen("[data-act=forehead]"), `${tag}: Hold it up still on screen with 6`);
  } catch (e) { ok(false, `${tag}: ${String(e.message).split("\n")[0]}`); await shot("x-fail"); }
  ok(!errs.length, `${tag}: no page errors ${errs.slice(0, 2).join(" | ")}`);
  await b.close();
}
await run("393", "webkit", { ...pw.devices["iPhone 15"], viewport: { width: 393, height: 659 } });
await run("1280", "chromium", { viewport: { width: 1280, height: 800 } });
console.log(bad.length ? `\n${bad.length} FAILED` : "\nall ok"); process.exitCode = bad.length ? 1 : 0;
