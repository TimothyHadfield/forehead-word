// Forehead Word: the page. Home (online room or one phone), the lobby, the table (both modes), settings.
// The rules live in words.mjs and game.mjs; the online room is the shared kit js/online.js,
// loaded only when someone opens a room or comes back to one.
import { game, results, targetOf, MIN_PLAYERS, MAX_PLAYERS, ANSWERS } from "./game.mjs";
import { CATEGORIES, pickWords, cleanWord, wordKey, MAX_LEN, MAX_Q, ord } from "./words.mjs";
import { backButton, panels, askHTML } from "./back.mjs";

const FX = window.FX, Profile = window.Profile;
const ONLINE_URL = "./online.js?v=8cf0e991";   // node _online/tools/stamp.mjs
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp = (v, lo, hi, d) => { v = Math.round(Number(v)); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
const BUILD = (document.querySelector("script[data-version]") || { dataset: {} }).dataset.version || "0";
const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");

// ------------------------------------------------------------------ storage (always try/catch)
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
};
const SET_DEF = { players: 4, names: [], words: "players", netName: "", ideaCat: "mix" };
const settings = Object.assign({}, SET_DEF, store.get("foreheadword:settings", {}));
settings.players = clamp(settings.players, MIN_PLAYERS, MAX_PLAYERS, 4);
if (!Array.isArray(settings.names)) settings.names = [];
const saveSettings = () => store.set("foreheadword:settings", settings);
// "Words" choice -> game options. "players" = friends pick; "game:<cat>" = the game picks.
const WORD_OPTS = [["players", "Friends pick"], ["game:mix", "Random: any"]].concat(CATEGORIES.map((c) => ["game:" + c.id, "Random: " + c.name]));
const optsOf = (w) => (String(w).startsWith("game:") ? { pick: "game", cat: w.slice(5) } : { pick: "players", cat: "mix" });
const wordsOf = (o) => (o && o.pick === "game" ? "game:" + (o.cat || "mix") : "players");
const wordSelect = (id, val, dis) => `<select class="txt sel" id="${id}" ${dis ? "disabled" : ""} aria-label="Words">${WORD_OPTS.map(([v, t]) => `<option value="${v}"${v === val ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>`;

// ------------------------------------------------------------------ state
// L = the one-phone game { s, gid }; NET = the online room (kit) and its last snapshot.
let L = null, tab = "play", home = "home", uncovered = -1, err = "", fore = null, ideas = [];
const NET = { room: null, loading: null, snap: null, busy: false, joining: false, msg: "" };
const saveLocal = () => { if (L) store.set("foreheadword:game", L); };
const netOn = () => !!(NET.snap && ["lobby", "joining", "playing", "finished"].includes(NET.snap.status));
const netPlaying = () => !!(NET.snap && (NET.snap.status === "playing" || NET.snap.status === "finished") && NET.snap.pub);

// The table as both modes see it. words = the words this screen may show (online: everyone else's).
function view() {
  if (netPlaying()) {
    const s = NET.snap, p = s.pub;
    return { mode: "online", p, me: s.mySeat, words: Object.assign({}, (s.mine && s.mine.words) || {}, p.known), code: s.code, key: "n:" + s.code, toAct: s.toAct || [] };
  }
  if (L) return { mode: "local", p: game.publicView(L.s), me: -1, words: game.publicView(L.s).known, code: "", key: "l:" + L.gid, toAct: game.toAct(L.s) };
  return null;
}

// ------------------------------------------------------------------ one phone
function startLocal() {
  const n = settings.players, seats = [];
  for (let i = 0; i < n; i++) seats.push({ kind: "human", name: (settings.names[i] || "").trim().slice(0, 12) || "Player " + (i + 1) });
  L = { s: game.setup(n, optsOf(settings.words), Math.random, seats), gid: Date.now().toString(36) };
  uncovered = -1; err = ""; fore = null; ideas = []; saveLocal(); renderPlay();
}
function quitLocal() {
  if (Profile && L && L.s.phase !== "over") { try { Profile.abandon("g"); } catch (e) { /* ignore */ } }
  L = null; uncovered = -1; fore = null; store.del("foreheadword:game"); closeSheet(); setTab("play");
}
function localAct(seat, a) {
  try { L.s = game.apply(L.s, seat, a, Math.random); } catch (e) { err = e.message; FX && FX.play("error"); renderGame(true); return false; }
  err = ""; saveLocal(); return true;
}

// ------------------------------------------------------------------ online (the shared kit)
function loadNet() {
  if (NET.room) return Promise.resolve(NET.room);
  if (!NET.loading) NET.loading = import(ONLINE_URL).then((m) => {
    const r = m.createOnline({ game, gameId: "forehead-word", botDelayMs: 800 });
    r.on("change", onSnap);
    r.on("error", (m2) => toast(typeof m2 === "string" ? m2 : (m2 && m2.message) || "Online error"));
    NET.room = r; return r;
  }).catch((e) => { NET.loading = null; throw e; });
  return NET.loading;
}
function onSnap(s) {
  const was = NET.snap; NET.snap = s;
  if (["none", "closed", "left"].includes(s.status)) {
    if (s.status === "closed" && Profile) { try { Profile.cancel("online"); } catch (e) { /* ignore */ } }
    if (was && was.status !== s.status && (was.status === "playing" || was.status === "lobby")) toast(s.status === "closed" ? "The room was closed." : "You left the room.");
    NET.snap = null; home = "home";
  }
  if (tab === "play") renderPlay(); else if (tab === "settings") renderSettings();
  if (netPlaying()) netMoments(s);
}
// Online: the moment a guess lands. Your right guess = your word, big; someone else's = a toast; your wrong one = "Not it".
let seenLog = null;
function netMoments(s) {
  const p = s.pub, me = s.mySeat, was = seenLog;
  seenLog = { g: p.gameNo, n: p.log.length, d: p.done.length };
  if (!was || was.g !== p.gameNo) return;
  for (const e of p.log.slice(was.n)) {
    if (e.k === "guess" && !e.ok && e.s === me) { splash(`<div class="sp-k bad">Not it</div>`, 1400, true); FX && FX.play("error"); }
    else if (e.k === "give" && e.s === me) splash(`<div class="sp-k">You gave up</div><div class="sp-s">It was</div><div class="sp-w">${esc(p.known[me] || "")}</div>`, 3500);
  }
  // a new finisher (a right guess, or "close enough")
  for (const i of p.done.slice(was.d)) {
    if (i === me) splashGot("You got it!", p.known[me], p.done.indexOf(me) + 1);
    else { toast(`${p.names[i]} got it: ${p.known[i] || ""}`); FX && FX.play("ding"); }
  }
}
async function netGo(kind) {
  if (NET.busy) return;
  const name = (($("#netName") || {}).value || "").trim().slice(0, 12) || (Profile && Profile.name) || "Player";
  settings.netName = name; saveSettings();
  const code = (($("#netCode") || {}).value || "").trim().toUpperCase();
  if (kind === "join" && !/^([0-9]{2}|[A-Z0-9]{4,8})$/.test(code.replace(/[^A-Z0-9]/g, ""))) { NET.msg = "Type the room code."; renderPlay(); return; }
  NET.busy = true; NET.joining = kind === "join"; NET.msg = ""; renderPlay();
  let r;
  try {
    const o = await loadNet();
    r = kind === "create"
      ? await o.createRoom({ name, seats: ["human"].concat(Array(MAX_PLAYERS - 1).fill("empty")), options: Object.assign(optsOf(settings.words), { turnTimeoutSec: 0 }) })
      : !NET.joining ? { ok: false, left: true } : await o.joinRoom(code, name);   // called off while the kit was loading
  } catch (e) { r = { ok: false, message: "Online play couldn't load. Check your internet and try again." }; }
  NET.busy = NET.joining = false;
  if (!r.ok && !r.left) NET.msg = r.message || "That didn't work. Try again.";   // left = went away before the host answered
  renderPlay();
}
// "Find players" (shared kit): lists rooms waiting for players; a tap types the code and presses Join.
let findWired = false;
function wireFind() {
  if (findWired) return;
  findWired = true;
  import(ONLINE_URL).then((m) => m.findPlayers({ online: loadNet, code: "#netCode", join: '[data-act="netjoin"]', create: '[data-act="netcreate"]' }))
    .catch(() => { findWired = false; });
}
async function netAct(a) {
  if (!NET.room) return;
  const r = await NET.room.act(a);
  if (!r.ok && r.message) toast(r.message);
}
const goHome = () => { if (NET.joining) netLeave(); else { home = "home"; renderPlay(); } };   // Back also calls off a join in progress
function netLeave() {
  if (NET.joining) NET.busy = NET.joining = false;   // the form can be used again at once
  if (Profile && netPlaying() && NET.snap.pub.phase !== "over") { try { Profile.abandon("online"); } catch (e) { /* ignore */ } }
  const r = NET.room; NET.snap = null; home = "home";
  if (r) r.leave();
  closeSheet(); setTab("play");
}

// ------------------------------------------------------------------ game log (profile kit)
const LOG = { scoreName: "Place", low: true, roundsName: "Questions", note: "" };
const recorded = () => store.get("foreheadword:rec", []);
function logSync(v) {
  if (!Profile) return;
  try {
    if (!v) { Profile.settle(false); return; }
    const p = v.p, key = v.key + ":" + p.gameNo;
    if (p.phase === "over") return;
    if (v.mode === "online" && !p.people.includes(v.me)) return;
    Profile.begin({ key, slot: v.mode === "online" ? "online" : "g", mode: v.mode === "online" ? "online" : "friends", players: p.people.length,
      seat: v.mode === "online" ? p.people.indexOf(v.me) + 1 : null, variant: p.pick === "game" ? "Random words" : "Friends pick", challenge: false });
  } catch (e) { /* stats never break the game */ }
}
function recordEnd(v) {
  const p = v.p, key = v.key + ":" + p.gameNo, done = recorded();
  if (done.includes(key)) return;
  store.set("foreheadword:rec", done.concat([key]).slice(-40));
  const res = results(p), mine = res.find((r) => r.seat === v.me);
  if (v.mode === "online" && mine && mine.place === 1) { FX && FX.play("ding"); setTimeout(() => FX && FX.celebrate({ kind: "win" }), 150); }
  else FX && FX.play("cardFlip");
  if (!Profile) return;
  try {
    const slot = v.mode === "online" ? "online" : "g", mode = v.mode === "online" ? "online" : "friends", variant = p.pick === "game" ? "Random words" : "Friends pick";
    if (v.mode === "online" && !mine) return;
    Profile.begin({ key, slot, mode, players: p.people.length, seat: mine ? p.people.indexOf(v.me) + 1 : null, variant, challenge: false });
    Profile.recordResult(mine
      ? { mode, won: mine.place === 1, score: mine.place, extra: { place: mine.place, got: mine.how === "got", asks: mine.asks, wrongs: mine.wrongs, players: p.people.length },
          log: { slot, players: p.people.length, rounds: mine.asks, score: mine.place, seat: p.people.indexOf(v.me) + 1, variant } }
      : { mode, won: null, extra: { players: p.people.length }, log: { slot, players: p.people.length, variant } });
  } catch (e) { /* ignore */ }
}

// ------------------------------------------------------------------ moves
function lockWord() {
  const v = view(); if (!v) return;
  const inp = $("#word"), w = cleanWord(inp ? inp.value : "");
  if (!wordKey(w)) { err = "Type a word."; FX && FX.play("error"); renderGame(true); return; }
  err = ""; ideas = [];
  if (v.mode === "online") { netAct({ t: "set", w }); FX && FX.play("place"); return; }
  const seat = uncovered;
  if (seat < 0 || !game.toAct(L.s).includes(seat)) return;
  if (localAct(seat, { t: "set", w })) { uncovered = -1; FX && FX.play("place"); renderGame(); }
}
function onlineMove(kind) {
  const inp = $("#say"), t = inp ? inp.value : "";
  if (kind === "guess" && !wordKey(t)) { err = "Type your guess first."; FX && FX.play("error"); renderGame(true); return; }
  err = "";
  if (inp) inp.value = "";
  netAct(kind === "guess" ? { t: "guess", g: cleanWord(t) } : { t: "ask", q: t.slice(0, MAX_Q) });
  FX && FX.play("place");
}
function playAgain() {
  const v = view(); if (!v || v.p.phase !== "over") return;
  ideas = [];
  if (v.mode === "online") { netAct({ t: "again", g: v.p.gameNo }); return; }
  localAct(game.toAct(L.s)[0], { t: "again", g: L.s.gameNo }); uncovered = -1; fore = null; renderGame();
}

// ------------------------------------------------------------------ the forehead screen (one phone)
// The player taps "Hold it up", lifts the phone to their forehead during a 3-2-1, then the word shows,
// facing the others. The others tap what happened; the word disappears at once, before the phone comes down.
let foreTimer = null;
function foreStart() {
  const p = game.publicView(L.s);
  fore = { seat: p.turn, count: 3 }; renderFore(); FX && FX.play("tick");
  clearInterval(foreTimer);
  foreTimer = setInterval(() => {
    if (!fore) { clearInterval(foreTimer); return; }
    fore.count--;
    if (fore.count <= 0) { clearInterval(foreTimer); FX && FX.play("cardFlip"); } else FX && FX.play("tick");
    renderFore();
  }, 800);
}
function foreEnd(a) {
  if (!fore) return;
  const seat = fore.seat; fore = null; clearInterval(foreTimer); renderFore();
  if (!a) { renderGame(); return; }
  if (localAct(seat, a)) {
    FX && FX.play(a.t === "judge" && a.ok ? "ding" : "place"); renderGame();
    // the moment the holder lowers the phone: right = their word and place; wrong = "Not it" (word still secret)
    const p = game.publicView(L.s), nm = esc(p.names[seat]), next = p.phase === "play" ? esc(p.names[p.turn]) + "'s turn" : "";
    if (a.t === "judge" && a.ok) splashGot(nm + " got it!", p.known[seat], p.done.indexOf(seat) + 1);
    else if (a.t === "judge") splash(`<div class="sp-k bad">Not it</div><div class="sp-s">${next}</div>`, 1600, true);
    else if (a.t === "give") splash(`<div class="sp-k">${nm} gave up</div><div class="sp-s">It was</div><div class="sp-w">${esc(p.known[seat] || "")}</div>`, 3500);
  }
}
// A full-screen moment over the table. quiet = taps go through to the page (it fades by itself).
let splashT = null;
function splash(html, ms, quiet) {
  closeSplash();
  const el = document.createElement("div"); el.className = "splash" + (quiet ? " quiet" : ""); el.setAttribute("role", "status");
  el.innerHTML = `<div class="sp-in">${html}${quiet ? "" : `<div class="sp-tap">tap to go on</div>`}</div>`;
  if (!quiet) el.addEventListener("click", closeSplash);
  document.body.appendChild(el);
  splashT = setTimeout(closeSplash, ms);
}
function closeSplash() { clearTimeout(splashT); const el = $(".splash"); if (el) el.remove(); }
function splashGot(title, word, place) {
  splash(`<div class="sp-k good">${title}</div><div class="sp-w">${esc(word || "")}</div>${place > 0 ? `<div class="sp-p">${ord(place)}</div>` : ""}`, 4500);
  FX && setTimeout(() => FX.celebrate({ kind: place === 1 ? "win" : "big" }), 120);
}
function fitWord(w) { const n = String(w).length; return n <= 6 ? 30 : n <= 10 ? 22 : n <= 16 ? 15 : 11; }   // vw: a first guess, fitFore() makes it fit
// Shrink the forehead word until every word in it fits on one line and the whole thing fits the space (no mid-word breaks).
function fitFore() {
  const box = $(".fore-word"), t = box && box.firstElementChild; if (!t) return;
  let fs = parseFloat(getComputedStyle(box).fontSize);
  for (let k = 0; k < 40 && fs > 12; k++) {
    if (t.scrollWidth <= t.clientWidth + 1 && t.offsetHeight <= box.clientHeight + 1) break;
    fs *= 0.92; box.style.fontSize = fs + "px";
  }
}
function renderFore() {
  let el = $(".fore");
  if (!fore) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("div"); el.className = "fore"; el.setAttribute("role", "dialog"); document.body.appendChild(el); }
  const w = L.s.words[fore.seat], name = L.s.names[fore.seat];
  el.innerHTML = fore.count > 0
    ? `<div class="fore-count">${fore.count}</div><div class="fore-hint">${esc(name)}: hold it to your forehead, screen out</div><button class="btn small ghost fore-x" data-act="forecancel">Cancel</button>`
    : `<div class="fore-name">${esc(name)}'s word</div><div class="fore-word" style="font-size:min(${fitWord(w)}vw, ${fitWord(w) * 1.6}vh)"><span>${esc(w)}</span></div>
       <div class="fore-acts"><button class="btn big" data-act="fore-ask">Asked<span class="sub">a question</span></button><button class="btn big bad-b" data-act="fore-wrong">Wrong<span class="sub">guess</span></button><button class="btn big good-b" data-act="fore-right">Right<span class="sub">guess</span></button></div>
       <button class="btn small ghost fore-x" data-act="give">Give up</button>`;
  if (fore.count <= 0) fitFore();
}

// ------------------------------------------------------------------ home
function renderHome() {
  const n = settings.players;
  const names = `<div class="names">${Array.from({ length: n }, (_, i) => `<input class="txt" data-name="${i}" maxlength="12" placeholder="Player ${i + 1}" value="${esc(settings.names[i] || "")}" aria-label="Name of player ${i + 1}">`).join("")}</div>`;
  $("#v-play").innerHTML = `<div class="setup">
    <div class="hero"><a class="hub" href="../" aria-label="All games"><img src="icon.svg" alt=""></a><img src="icon.svg" alt=""><h1>Forehead Word</h1></div>
    <p class="tagline">Everyone sees your word but you.</p>
    <button class="btn big warm" data-act="online">Online: your own phones<span class="sub">apart or in the same room</span></button>
    <div class="lbl-row"><span class="label">Together: one phone</span><button class="q" data-act="rules" aria-label="How to play">?</button></div>
    <div class="set-grid">
      <div class="stepper"><span>Players</span><div class="row"><button class="btn small" data-step="players" data-d="-1" aria-label="Fewer players" ${n <= MIN_PLAYERS ? "disabled" : ""}>−</button><b class="num">${n}</b><button class="btn small" data-step="players" data-d="1" aria-label="More players" ${n >= MAX_PLAYERS ? "disabled" : ""}>+</button></div></div>
      ${wordSelect("wordsSel", settings.words)}
    </div>
    ${names}
    <button class="btn big primary" data-act="local">Start<span class="sub">pass the phone around</span></button>
    <div class="links"><button class="btn small ghost" data-act="rules">How to play</button><button class="btn small ghost pf-open" data-act="stats">${Profile ? Profile.avatarSVG(Profile.avatar, 22) : ""}My stats</button></div>
  </div>`;
}
function renderOnlineHome() {
  const s = NET.snap, nm = settings.netName || (Profile && Profile.name) || "";
  let body;
  if (s && s.status === "joining") {
    body = `<p class="muted" style="text-align:center">${s.askingHost ? "Waiting for the host to let you in…" : "Joining " + esc(s.code) + "…"}</p>
      <button class="btn" data-act="netleave">Cancel</button>`;
  } else if (s && s.status === "lobby") {
    const ppl = s.seats.map((q, i) => ({ q, i })).filter((x) => x.q.kind === "human"), n = ppl.length;
    body = `<div class="label" style="text-align:center">Room code</div><div class="net-code" id="netCodeShow">${esc(s.code)}</div>
      <p class="muted small" style="text-align:center">Friends open this page, tap Online and type the code.</p>
      <div class="lbl-row"><span class="label">In the room · ${n}</span></div>
      <div class="net-people">${ppl.map((x) => `<span class="pchip${x.i === s.mySeat ? " me" : ""}"><i style="background:var(--good)"></i><span>${esc(x.q.name)}${x.q.isHost ? " · host" : ""}</span></span>`).join("")}</div>
      <div class="stepper"><span>Words</span>${wordSelect("netWords", wordsOf(s.options), !s.isHost)}</div>
      ${s.isHost ? `<button class="btn big warm" data-act="netstart" ${n >= 2 ? "" : "disabled"}>Start<span class="sub">${n >= 2 ? plural(n, "player") : "waiting for 1 more"}</span></button>` : `<p class="muted" style="text-align:center">Waiting for the host to start.</p>`}
      <button class="btn small ghost" data-act="netleave">Leave</button>`;
  } else {
    body = `<p class="muted small" style="text-align:center">Everyone plays on their own phone, 2 to 6 players.</p>
      <input type="text" class="txt" id="netName" maxlength="12" placeholder="Your name" autocomplete="nickname" value="${esc(nm)}">
      <button class="btn big warm" data-act="netcreate" ${NET.busy ? "disabled" : ""}>Make a room</button>
      <div class="row"><input type="text" class="txt grow" id="netCode" maxlength="5" placeholder="Room code" autocapitalize="characters" autocomplete="off" spellcheck="false" style="text-transform:uppercase;letter-spacing:.12em">
      <button class="btn primary" data-act="netjoin" ${NET.busy ? "disabled" : ""}>Join</button></div>
      ${NET.busy ? `<p class="muted small" style="text-align:center">Connecting…</p>` : ""}
      ${NET.msg ? `<p class="bad small" style="text-align:center">${esc(NET.msg)}</p>` : ""}
      <button class="btn small ghost" data-act="home">Back</button>`;
  }
  $("#v-play").innerHTML = `<div class="setup"><div class="hero"><a class="hub" href="../" aria-label="All games"><img src="icon.svg" alt=""></a><img src="icon.svg" alt=""><h1>Forehead Word</h1></div>${body}</div>`;
  if ($("#netCode")) wireFind();
}

// ------------------------------------------------------------------ the table
const nameOf = (p, i) => esc(p.names[i]);
function counts(p, i) {
  const bits = [];
  if (p.asks[i]) bits.push(`${p.asks[i]} Q`);
  if (p.wrongs[i]) bits.push(`${p.wrongs[i]} wrong`);
  return bits.join(" · ");
}
// One card per player: their word (online: everyone's but yours), place once finished.
function cardsHTML(v) {
  const p = v.p, res = p.phase === "over" ? results(p) : null;
  return p.people.map((i) => {
    const r = res && res.find((x) => x.seat === i);
    const place = r ? (r.how === "got" ? ord(r.place) : r.how === "out" ? "out" : ord(r.place)) : p.done.includes(i) ? ord(p.done.indexOf(i) + 1) : p.out.includes(i) ? "out" : "";
    const known = p.known[i] != null, w = v.words[i];
    const word = w != null ? `<span class="w${known ? " solved" : ""}">${esc(w)}</span>` : i === v.me ? `<span class="w mine">?</span>` : v.mode === "local" ? `<span class="w hidden">•••</span>` : `<span class="w hidden">…</span>`;
    const turn = p.phase === "play" && p.turn === i;
    return `<div class="card${turn ? " turn" : ""}${i === v.me ? " me" : ""}${place ? " fin" : ""}">
      <div class="nm"><span>${nameOf(p, i)}${i === v.me ? " (you)" : ""}</span>${place ? `<b class="plc${place === "1st" ? " first" : ""}">${place}</b>` : ""}</div>
      ${word}<div class="ct">${counts(p, i) || "&nbsp;"}</div></div>`;
  }).join("");
}
function logHTML(p) {
  const rows = p.log.map((e) => {
    if (e.k === "ask") return `<div class="lg"><b>${nameOf(p, e.s)}</b> asked${e.q ? `: ${esc(e.q)}` : ""} ${e.a ? `<span class="ans ${e.a}">${ANSWERS[e.a]}</span>${e.by != null ? ` <span class="muted">(${nameOf(p, e.by)})</span>` : ""}` : e.a === null && p.q && p.log.at(-1) === e ? `<span class="muted">…</span>` : ""}</div>`;
    if (e.k === "guess") return `<div class="lg"><b>${nameOf(p, e.s)}</b> guessed${e.g ? ` <i>${esc(e.g)}</i>` : ""} ${e.ok ? `<span class="good">✓${e.close != null ? " close enough" : ""}</span>` : `<span class="bad">✗</span>`}</div>`;
    return `<div class="lg"><b>${nameOf(p, e.s)}</b> gave up</div>`;
  }).reverse().join("");
  return rows || `<div class="empty">Questions and guesses show here.</div>`;
}
function ideasHTML() {
  return `<div class="ideas"><button class="btn small" data-act="ideas">Need ideas?</button><select class="txt sel small-sel" id="ideaCat" aria-label="Idea category"><option value="mix">Any</option>${CATEGORIES.map((c) => `<option value="${c.id}"${c.id === settings.ideaCat ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>
    ${ideas.length ? `<div class="idea-row">${ideas.map((w) => `<button class="chip" data-idea="${esc(w)}">${esc(w)}</button>`).join("")}</div>` : ""}`;
}
function pickInput(forName) {
  return `<div class="say"><input class="txt grow" id="word" type="text" maxlength="${MAX_LEN}" placeholder="${esc(forName)}'s word" autocomplete="off" autocorrect="off" autocapitalize="sentences" spellcheck="false" enterkeyhint="done" aria-label="The word"><button class="btn big warm" data-act="lock">Lock in</button></div>${ideasHTML()}`;
}
function renderGame(keepInput) {
  const v = view(); if (!v) return renderPlay();
  const p = v.p;
  logSync(v);
  if (p.phase === "over") recordEnd(v);
  let phase = "", body = "", cardsOn = true;
  const waiting = (list) => list.map((i) => p.names[i]).slice(0, 3).join(", ") + (list.length > 3 ? " +" + (list.length - 3) : "");
  if (p.phase === "pick") {
    const owe = v.toAct;
    if (v.mode === "online") {
      const t = v.me >= 0 && owe.includes(v.me) ? targetOf({ people: p.people, chooser: p.chooser }, v.me) : null;
      if (t != null) { phase = "Pick a word"; body = `<div class="ask-for">Pick <b>${nameOf(p, t)}</b>'s word. They won't see it.</div>${pickInput(p.names[t])}`; }
      else { phase = "Picking words"; body = `<div class="say"><div class="wait">Waiting for ${esc(waiting(owe))}</div></div>`; }
    } else {
      cardsOn = false;
      if (uncovered >= 0 && owe.includes(uncovered)) {
        const t = targetOf(L.s, uncovered);
        phase = p.names[uncovered] + " picks";
        body = `<div class="ask-for">${nameOf(p, uncovered)}: pick <b>${nameOf(p, t)}</b>'s word.</div>${pickInput(p.names[t])}`;
      } else {
        uncovered = -1; const c = owe[0], t = targetOf(L.s, c);
        phase = `${p.set.filter(Boolean).length} of ${p.people.length} words`;
        body = `<div class="cover"><button class="btn big primary" data-act="uncover" data-seat="${c}">Pass to ${nameOf(p, c)}<span class="sub">${nameOf(p, t)}, look away</span></button></div>`;
      }
    }
  } else if (p.phase === "play") {
    const tn = p.names[p.turn], mine = v.mode === "online" && p.turn === v.me;
    const lw = p.lastWrong, lastG = lw ? [...p.log].reverse().find((e) => e.k === "guess" && e.s === lw.seat) : null;
    const canClose = v.mode === "online" && lw && lastG && v.me >= 0 && v.me !== lw.seat && v.toAct.includes(v.me);   // one phone: the others already judged it
    const closeBtn = canClose ? `<div class="close-row"><span>${nameOf(p, lw.seat)} guessed <i>${esc(lastG.g || "…")}</i></span><button class="btn small" data-act="close">Close enough, count it</button></div>` : "";
    if (v.mode === "local") {
      phase = tn + "'s turn";
      body = `${closeBtn}<div class="cover"><button class="btn big warm" data-act="forehead">Hold it up<span class="sub">${esc(tn)}: ask or guess</span></button></div>`;
    } else if (p.q) {
      const asker = p.q.seat === v.me;
      phase = asker ? "Your question" : tn + " asks";
      const qt = p.q.text ? `“${esc(p.q.text)}”` : `<span class="muted">asking out loud</span>`;
      body = asker || v.me < 0 || !v.toAct.includes(v.me)
        ? `<div class="qbox"><div class="qt">${qt}</div><div class="muted small">Waiting for an answer</div></div>`
        : `<div class="qbox"><div class="qt"><b>${esc(tn)}:</b> ${qt}</div><div class="ans-row"><button class="btn big good-b" data-act="ans" data-a="yes">Yes</button><button class="btn big" data-act="ans" data-a="sort">Sort of</button><button class="btn big bad-b" data-act="ans" data-a="no">No</button></div></div>`;
    } else if (mine) {
      phase = "Your turn";
      body = `${closeBtn}<div class="say"><input class="txt grow" id="say" type="text" maxlength="${MAX_Q}" placeholder="A question, or your guess" autocomplete="off" autocorrect="off" autocapitalize="sentences" spellcheck="false" enterkeyhint="send" aria-label="Question or guess"></div>
        <div class="turn-row"><button class="btn big primary" data-act="ask">Ask<span class="sub">yes / no</span></button><button class="btn big warm" data-act="guess">Guess<span class="sub">my word</span></button><button class="btn small ghost" data-act="give">Give up</button></div>`;
    } else {
      phase = tn + "'s turn";
      const st = v.me >= 0 && p.people.includes(v.me) && (p.done.includes(v.me) || p.out.includes(v.me)) ? "You're done. Answer the others' questions." : `${esc(tn)} asks a question or guesses`;
      body = `${closeBtn}<div class="say"><div class="wait">${st}</div></div>`;
    }
  } else {
    phase = "Game over";
    const res = results(p);
    body = `<div class="res">${res.map((r) => `<div class="rr${r.seat === v.me ? " me" : ""}"><b class="plc${r.place === 1 && r.how === "got" ? " first" : ""}">${r.how === "out" ? "–" : ord(r.place)}</b><span class="rn">${nameOf(p, r.seat)}</span><span class="rw">${esc(p.known[r.seat] || "")}</span><span class="rc">${plural(r.asks, "question")} · ${r.wrongs} wrong${r.how === "out" ? " · gave up" : r.how === "last" ? " · last" : ""}</span></div>`).join("")}</div>
      <div class="cover"><button class="btn big warm" data-act="again">Play again<span class="sub">new words</span></button><button class="btn big" data-act="${v.mode === "online" ? "netleave" : "quit"}">Done</button></div>`;
  }
  const old = $("#word") || $("#say"), keep = old ? { id: old.id, v: old.value, f: document.activeElement === old } : null;
  $("#v-play").innerHTML = `<div class="game${p.phase === "over" ? " over" : ""}">
    <div class="topbar"><a class="hub" href="../" aria-label="All games"><img src="icon.svg" alt=""></a><span class="phase">${esc(phase)}</span>${v.code ? `<span class="code-tag">${esc(v.code)}</span>` : ""}<button class="q" data-act="rules" aria-label="How to play">?</button></div>
    ${cardsOn && p.phase !== "over" ? `<div class="cards n${p.people.length}">${cardsHTML(v)}</div>` : ""}
    <div class="act">${body}</div>
    <div class="say-err" role="alert">${esc(err)}</div>
    <div class="trail-wrap"><div class="row"><span class="label grow">Log</span></div><div class="trail">${logHTML(p)}</div></div>
  </div>`;
  const inp = $("#word") || $("#say");
  if (inp && keep && keep.id === inp.id && (keepInput || keep.v)) { inp.value = keep.v; if (keep.f) inp.focus(); }
  else if (inp && v.mode === "local" && inp.id === "word") inp.focus();
}
function renderPlay() {
  if (netPlaying() || L) { if (netPlaying()) home = "home"; return renderGame(); }
  logSync(null);
  if (home === "online" || netOn()) renderOnlineHome(); else renderHome();
}

// ------------------------------------------------------------------ settings
function renderSettings() {
  const inGame = netPlaying() || netOn() || L;
  $("#v-settings").innerHTML = `<div class="page settings">
    <span class="label">Sound and motion</span><div id="fxset"></div>
    <span class="label">More</span>
    <div class="row wrap"><button class="btn small" data-act="rules">How to play</button><button class="btn small pf-open" data-act="stats">${Profile ? Profile.avatarSVG(Profile.avatar, 22) : ""}My stats</button><a class="btn small" href="../">All games</a></div>
    ${netOn() ? `<button class="btn danger" data-act="netleave">Leave the room</button>` : inGame ? `<button class="btn danger" data-act="quit">Quit this game</button>` : ""}
    <span class="muted small">Build ${esc(BUILD)}</span>
  </div>`;
  if (FX && FX.renderSettings) FX.renderSettings($("#fxset"));
}

// ------------------------------------------------------------------ sheets, toast
function openSheet(html) {
  closeSheet();
  const b = document.createElement("div"); b.className = "sheet-back"; b.innerHTML = `<div class="bsheet" role="dialog" aria-modal="true">${html}</div>`;
  b.addEventListener("click", (e) => { if (e.target === b) closeSheet(); });
  document.body.appendChild(b);
}
function closeSheet() { const b = $(".sheet-back"); if (b) b.remove(); }
let toastT = null;
function toast(msg) { let t = $(".toast"); if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); } t.textContent = msg; clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 3200); }

function openRules() {
  openSheet(`<div class="row"><h3 class="grow">How to play</h3><button class="btn small" data-act="close">Close</button></div>
    <p>Everyone has a secret word. You can see everyone's word but your own.</p>
    <p>On your turn, ask one yes/no question about your word, or guess it. Right: you're done and get the next place. Wrong: your turn ends. The game ends when one player is left.</p>
    <h4>Who picks the words</h4><p>Each player picks the word for the next player, in secret. "Need ideas?" suggests some. Or let the game pick at random.</p>
    <h4>Guessing</h4><ul><li>Capitals, spaces, punctuation, "a" / "the" and simple plurals don't matter.</li><li>Close but not exact? The others can tap "Close enough, count it".</li></ul>
    <h4>Two ways to play</h4><p><b>Online: your own phones.</b> One player makes a room, friends join with Find players or its code. Your phone shows everyone's word and a ? for yours; questions, answers and guesses are all on screen, so it works apart too. <b>Together: one phone.</b> On your turn, hold the phone to your forehead, screen out. The others answer out loud and tap what happened.</p>`);
}

// ------------------------------------------------------------------ tabs + events
function setTab(t) {
  tab = t;
  document.querySelectorAll("#tabs [data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("on", v.id === "v-" + t));
  if (t === "play") renderPlay(); else renderSettings();
}
document.addEventListener("click", (e) => {
  const tb = e.target.closest("#tabs [data-tab]"); if (tb) { setTab(tb.dataset.tab); return; }
  const st = e.target.closest("[data-step]");
  if (st) { settings.players = clamp(settings.players + +st.dataset.d, MIN_PLAYERS, MAX_PLAYERS, 4); saveSettings(); renderHome(); return; }
  const id = e.target.closest("[data-idea]");
  if (id) { const inp = $("#word"); if (inp) { inp.value = id.dataset.idea; inp.focus(); } return; }
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act, v = view();
  if (a === "rules") openRules();
  else if (a === "close") { if (b.closest(".bsheet")) closeSheet(); else if (v && v.mode === "online") { netAct({ t: "close" }); FX && FX.play("ding"); } }
  else if (a === "stats") Profile && Profile.openPanel();
  else if (a === "online") { home = "online"; NET.msg = ""; renderPlay(); }
  else if (a === "home") goHome();
  else if (a === "local") startLocal();
  else if (a === "netcreate") netGo("create");
  else if (a === "netjoin") netGo("join");
  else if (a === "netleave") netLeave();
  else if (a === "netstart") { NET.room.start().then((r) => { if (!r.ok) toast(r.message); }); }
  else if (a === "uncover") { uncovered = +b.dataset.seat; err = ""; ideas = []; renderGame(); }
  else if (a === "lock") lockWord();
  else if (a === "ideas") {
    const cat = ($("#ideaCat") || {}).value || "mix", vv = view();
    ideas = pickWords(cat, 4, Math.random, vv ? Object.values(vv.words) : []); renderGame(true);
  }
  else if (a === "ask" || a === "guess") onlineMove(a);
  else if (a === "give") openSheet(askHTML("Give up?", "Give up", "give-yes"));
  else if (a === "give-yes") { closeSheet(); if (fore) foreEnd({ t: "give" }); else if (v && v.mode === "online") netAct({ t: "give" }); }
  else if (a === "ans") { netAct({ t: "answer", a: b.dataset.a }); FX && FX.play("place"); }
  else if (a === "forehead") foreStart();
  else if (a === "forecancel") foreEnd(null);
  else if (a === "fore-ask") foreEnd({ t: "ask", aloud: true });
  else if (a === "fore-wrong") foreEnd({ t: "judge", ok: false });
  else if (a === "fore-right") foreEnd({ t: "judge", ok: true });
  else if (a === "again") playAgain();
  else if (a === "quit") quitLocal();
});
document.addEventListener("change", (e) => {
  if (e.target.id === "wordsSel") { settings.words = e.target.value; saveSettings(); }
  else if (e.target.id === "netWords" && NET.room && NET.snap) NET.room.setOptions(Object.assign({}, NET.snap.options, optsOf(e.target.value))).then((r) => { if (!r.ok) toast(r.message); });
  else if (e.target.id === "ideaCat") { settings.ideaCat = e.target.value; saveSettings(); }
});
document.addEventListener("input", (e) => {
  const n = e.target.closest("[data-name]"); if (n) { settings.names[+n.dataset.name] = n.value.slice(0, 12); saveSettings(); return; }
  if ((e.target.id === "word" || e.target.id === "say") && err) { err = ""; const el = $(".say-err"); if (el) el.textContent = ""; }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { closeSheet(); }
  if (e.key === "Enter" && e.target.id === "word") { e.preventDefault(); lockWord(); }
  if (e.key === "Enter" && e.target.id === "netCode") { e.preventDefault(); netGo("join"); }
});

// ------------------------------------------------------------------ the phone's Back button
function askLeave() {
  if (NET.joining) netLeave();                       // Back while joining: call it off
  else if (netOn()) openSheet(askHTML("Leave the room?", "Leave", "netleave"));
  else if (L.s.phase === "over") quitLocal();
  else openSheet(askHTML("Quit this game?", "Quit", "quit"));
}
function wireBack() {
  backButton([
    ...panels({ Profile, closeSheet, tab: () => tab, setTab }),
    [() => fore, () => foreEnd(null)],
    [() => L || netOn(), askLeave],
    [() => !L && !netOn() && home !== "home", goHome],
  ]);
}

// ------------------------------------------------------------------ boot
function boot() {
  if (FX) FX.init({ game: "forehead-word", accent: "#f0b354" });
  if (Profile) {
    Profile.init({
      game: "forehead-word", log: LOG, elo: false, draws: false,
      modes: { friends: { name: "One phone" }, online: { name: "Online" } },
      achievements: [
        { id: "got", title: "Got it", desc: "Guess your own word online", test: (c) => !!c.last && !!c.last.extra.got },
        { id: "sharp", title: "Sharp", desc: "Guess your word with 3 questions or fewer", test: (c) => !!c.last && !!c.last.extra.got && c.last.extra.asks <= 3 },
        { id: "first", title: "First place", desc: "Be the first to guess your word", test: (c) => !!c.last && c.last.won === true },
      ],
    });
  }
  if (!settings.ideaCat) settings.ideaCat = "mix";
  const saved = store.get("foreheadword:game", null);
  if (saved && saved.s && saved.s.v === 1 && Array.isArray(saved.s.people)) L = saved; else store.del("foreheadword:game");
  if (Profile) { try { Profile.settle(!!L, "g"); } catch (e) { /* ignore */ } }
  setTab("play"); wireBack();
  try { if (localStorage.getItem("online.forehead-word")) loadNet().then((o) => o.resume()).catch(() => {}); } catch (e) { /* no storage */ }
  if (window.PWA) PWA.safeToReload = () => !netOn() && !fore && !$(".sheet-back") && (!L || L.s.phase === "over") && !(document.activeElement && document.activeElement.closest && document.activeElement.closest("input"));
  window.ForeheadWord = { get L() { return L; }, get snap() { return NET.snap; }, get fore() { return fore; }, settings };
}
boot();
