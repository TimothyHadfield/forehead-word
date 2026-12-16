// Three phones in one room, on the REAL shared Firestore project (like Same Word's two-browsers.mjs).
// node tests/two-browsers.mjs <url> [outDir] [--engine webkit|chromium]
// Host makes a room (2-digit code), two friends join, the host starts. Each picks a word for the next
// player; every phone shows the others' words and never its own (on screen AND in the data it got).
// A typed question answered Yes by another phone; a right guess ("bananas" for Banana); a wrong guess
// counted by "Close enough"; results in the same order on all phones; Play again; the host leaves
// (the kit's expiry sweeps the room).
import { createRequire } from "node:module"; import path from "node:path"; import os from "node:os"; import fs from "node:fs";
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), ".claude/tools/node_modules/playwright"));
const url = process.argv[2] || "http://127.0.0.1:8131/", out = process.argv[3] && !process.argv[3].startsWith("--") ? process.argv[3] : null;
const engine = process.argv.includes("--engine") ? process.argv[process.argv.indexOf("--engine") + 1] : "webkit";
if (out) fs.mkdirSync(out, { recursive: true });
const bad = [], ok = (c, t) => { console.log((c ? "ok   " : "FAIL ") + t); if (!c) bad.push(t); };
const b = await pw[engine].launch();
const dev = { ...pw.devices["iPhone 15"], viewport: { width: 393, height: 659 } };
if (engine !== "webkit") delete dev.isMobile;
const mk = async (tag) => { const ctx = await b.newContext(dev), page = await ctx.newPage(); page.setDefaultTimeout(30000); const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); }); await page.goto(url); await page.waitForFunction(() => window.ForeheadWord); return { page, errs, tag }; };
const shot = (p, n) => (out ? p.page.screenshot({ path: path.join(out, `${p.tag}-${n}.png`) }) : null);
const H = await mk("host"), F = await mk("frendo"), G = await mk("gabi");
// own word: Host's = Volcano (picked by Frendo), Frendo's = Banana (by Gabi), Gabi's = Penguin (by Host)
const OWN = new Map([[H, "Volcano"], [F, "Banana"], [G, "Penguin"]]);
async function secrecy(when) {
  for (const [p, own] of OWN) {
    const txt = (await p.page.evaluate(() => document.body.innerText)).toLowerCase();
    const data = (await p.page.evaluate(() => JSON.stringify({ pub: window.ForeheadWord.snap.pub, mine: window.ForeheadWord.snap.mine }))).toLowerCase();
    const others = [...OWN.values()].filter((w) => w !== own);
    ok(!txt.includes(own.toLowerCase()) && !data.includes(own.toLowerCase()), `${p.tag} ${when}: own word not on screen nor in its data`);
    ok(others.every((w) => txt.includes(w.toLowerCase())), `${p.tag} ${when}: sees the others' words`);
  }
}
let code = "";
try {
  await H.page.click("[data-act=online]"); await H.page.fill("#netName", "Hosty"); await H.page.click("[data-act=netcreate]");
  await H.page.waitForSelector("#netCodeShow"); code = (await H.page.textContent("#netCodeShow")).trim();
  ok(/^[1-9][0-9]$/.test(code), "room made, 2-digit code " + code);
  for (const [p, n] of [[F, "Frendo"], [G, "Gabi"]]) {
    await p.page.click("[data-act=online]"); await p.page.fill("#netName", n); await p.page.fill("#netCode", code); await p.page.click("[data-act=netjoin]");
    await H.page.waitForFunction((nm) => new RegExp(nm).test(document.querySelector(".net-people").textContent), n);
  }
  ok(true, "both friends show in the host's lobby");
  await shot(H, "1-lobby");
  await H.page.click("[data-act=netstart]");
  for (const p of [H, F, G]) await p.page.waitForSelector("#word");
  ok(/Pick Gabi's word/.test(await H.page.textContent(".act")) && /Pick Hosty's word/.test(await F.page.textContent(".act")) && /Pick Frendo's word/.test(await G.page.textContent(".act")), "each phone picks the next player's word");
  await H.page.click("[data-act=ideas]"); ok((await H.page.locator(".idea-row .chip").count()) === 4, "Need ideas? on the host");
  await shot(H, "2-pick");
  const pick = async (p, w) => { await p.page.fill("#word", w); await p.page.click("[data-act=lock]"); };
  await pick(H, "Penguin"); await pick(F, "Volcano");
  await H.page.waitForFunction(() => /Waiting for Gabi/.test(document.querySelector(".act").textContent));
  ok(true, "the host waits for Gabi");
  await pick(G, "Banana");
  for (const p of [H, F, G]) await p.page.waitForFunction(() => window.ForeheadWord.snap && window.ForeheadWord.snap.pub && window.ForeheadWord.snap.pub.phase === "play" && document.querySelectorAll(".card").length === 3 && document.querySelectorAll(".card .w:not(.hidden)").length === 3);
  await secrecy("at the start");
  ok((await H.page.textContent(".card.me .w")).trim() === "?", "the host's own card shows ?");
  await shot(H, "3-play"); await shot(F, "3-play");
  // Host asks a typed question; Frendo answers Yes
  await H.page.fill("#say", "Am I hot?"); await H.page.click("[data-act=ask]");
  await F.page.waitForSelector("[data-act=ans][data-a=yes]");
  ok(/Am I hot\?/.test(await F.page.textContent(".qbox")), "Frendo sees the question");
  await shot(F, "4-answer");
  await F.page.click("[data-act=ans][data-a=yes]");
  for (const p of [H, F, G]) await p.page.waitForFunction(() => /Am I hot\?\s*Yes/.test(document.querySelector(".trail").textContent));
  ok(true, "the answer is in the log on all phones");
  // Frendo guesses "bananas": right
  await F.page.waitForSelector("#say"); await F.page.fill("#say", "bananas"); await F.page.click("[data-act=guess]");
  for (const p of [H, F, G]) await p.page.waitForFunction(() => /1st/.test(document.querySelector(".cards").textContent));
  ok(/Banana/.test(await F.page.textContent(".cards")), "Frendo now sees their word, 1st");
  await F.page.waitForSelector(".splash");
  ok(/You got it!/.test(await F.page.textContent(".splash")) && /Banana/.test(await F.page.textContent(".splash")) && /1st/.test(await F.page.textContent(".splash")), "Frendo gets the 'You got it!' moment with the word and place");
  await H.page.waitForSelector(".toast");
  ok(/Frendo got it: Banana/.test(await H.page.textContent(".toast")), "the host is told Frendo got it");
  await shot(F, "4b-gotit"); await F.page.click(".splash");
  ok(!/volcano/i.test(await H.page.evaluate(() => document.body.innerText + JSON.stringify(window.ForeheadWord.snap.pub) + JSON.stringify(window.ForeheadWord.snap.mine))), "the host still can't see Volcano");
  // Gabi guesses "pengin": wrong; Frendo says close enough
  await G.page.waitForSelector("#say"); await G.page.fill("#say", "pengin"); await G.page.click("[data-act=guess]");
  await G.page.waitForSelector(".splash.quiet");
  ok(/Not it/.test(await G.page.textContent(".splash")) && !/penguin/i.test(await G.page.textContent(".splash")), "Gabi's wrong guess says Not it, word still hidden");
  await F.page.waitForSelector(".close-row [data-act=close]");
  ok(!(await G.page.$(".close-row [data-act=close]")), "Gabi can't count her own guess");
  await shot(F, "5-close");
  await F.page.click(".close-row [data-act=close]");
  for (const p of [H, F, G]) await p.page.waitForSelector(".res");
  const rows = await H.page.locator(".rr").allTextContents();
  ok(/^1st\s*Frendo\s*Banana\s*0 questions · 0 wrong/.test(rows[0]) && /^2nd\s*Gabi\s*Penguin\s*0 questions · 0 wrong/.test(rows[1]) && /^3rd\s*Hosty\s*Volcano\s*1 question · 0 wrong · last/.test(rows[2]), "results on the host " + JSON.stringify(rows));
  ok(/You got it!/.test(await G.page.textContent(".splash")) && /Penguin/.test(await G.page.textContent(".splash")) && /2nd/.test(await G.page.textContent(".splash")), "close enough gives Gabi her 'You got it!' too");
  await G.page.click(".splash");
  ok(JSON.stringify(await F.page.locator(".rr").allTextContents()) === JSON.stringify(rows), "the same results on Frendo's phone");
  ok(/pengin\s*✓ close enough/.test(await G.page.textContent(".trail")), "the log says close enough");
  await shot(H, "6-over"); await shot(F, "6-over");
  const rec = await F.page.evaluate(() => Profile.log().at(-1));
  ok(rec && rec.r === "w" && rec.sc === 1, "Frendo's game log: a win, 1st " + JSON.stringify(rec));
  const recH = await H.page.evaluate(() => Profile.log().at(-1));
  ok(recH && recH.r === "l" && recH.sc === 3, "the host's game log: 3rd " + JSON.stringify(recH));
  await G.page.click("[data-act=again]");
  for (const p of [H, F, G]) await p.page.waitForSelector("#word");
  ok(/Pick Frendo's word/.test(await H.page.textContent(".act")), "play again: the host now picks for someone new (Frendo)");
  for (const p of [H, F, G]) ok(await p.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), p.tag + ": no sideways scroll");
} catch (e) { ok(false, String(e.message).split("\n")[0]); if (out) { await shot(H, "x"); await shot(F, "x"); await shot(G, "x"); } }
try { await H.page.click("#tabs [data-tab=settings]"); await H.page.click("[data-act=netleave]"); await H.page.waitForTimeout(1500); } catch (e) { /* ignore */ }
for (const p of [H, F, G]) ok(!p.errs.length, p.tag + ": no page errors " + p.errs.slice(0, 2).join(" | "));
await b.close();
console.log(bad.length ? `\n${bad.length} FAILED` : "\nall ok"); process.exitCode = bad.length ? 1 : 0;
