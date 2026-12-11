const $app = document.getElementById("app");
const LS = "matiks-sfx-vote";
const state = JSON.parse(localStorage.getItem(LS) || "{}");   // {name, idx, votes:{clip:{choice,shown_first,synced}}}
state.votes ||= {}; state.idx ||= 0;
const save = () => localStorage.setItem(LS, JSON.stringify(state));
const key = n => n.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "anon";
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const VOTABLE = CLIPS.filter(c => !c.listen_only);
const hasVote = id => !!(state.votes[id] && state.votes[id].choice);
const nVoted = () => VOTABLE.filter(c => hasVote(c.id)).length;

function firstShown(name, clip) {   // stable per voter+clip so a refresh never swaps A and B
  let h = 2166136261;
  for (const c of key(name) + "|" + clip) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 2 ? "A" : "B";
}

const queue = {};   // one save at a time per clip, always sending the latest state, so writes can't land out of order
function send(clip) {
  return queue[clip] = (queue[clip] || Promise.resolve()).catch(() => {}).then(() => doSend(clip));
}
async function doSend(clip) {
  const v = state.votes[clip];
  const r = await fetch(`${CONFIG.DATABASE_URL}/votes/${key(state.name)}/${clip}.json`, {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ voter: state.name.trim(), choice: v.choice || (CLIPS.find(c => c.id === clip).listen_only ? "listen" : "pending"),
      shown_first: v.shown_first, updated_at: new Date().toISOString(), ...(v.comment ? { comment: v.comment } : {}) }),
  });
  if (!r.ok) throw new Error(await r.text());
  v.synced = true; save();
}
async function flush() { for (const c of Object.keys(state.votes)) if (!state.votes[c].synced) { try { await send(c); } catch {} } }

/* ---------- screens ---------- */
function login(msg = "") {
  $app.innerHTML = `<div class="wrap"><div class="center"><h1>Matiks SFX Vote</h1>
    <p>Two sound versions of each clip. Watch both with sound on, then pick the one that fits the screen better. Headphones help.</p>
    <input id="n" placeholder="Your name" maxlength="60" autocomplete="name"><div class="err">${msg}</div>
    <button class="cta" id="go">Start</button></div></div>`;
  const n = document.getElementById("n");
  const go = () => { const v = n.value.trim(); if (v.length < 2) return login("Please enter your name."); state.name = v; state.idx = 0; save(); show(); };
  document.getElementById("go").onclick = go;
  n.addEventListener("keydown", e => { if (e.key === "Enter") go(); });
  n.focus();
}

function topBar() {
  const dots = CLIPS.map((c, i) => `<span class="dot ${hasVote(c.id) ? "v" : c.listen_only ? "l" : ""} ${i === state.idx ? "cur" : ""}" data-i="${i}" title="${c.id}"></span>`).join("");
  return `<div class="top"><span>Voting as <b>${esc(state.name)}</b> · <a id="who">not you?</a></span><span>${nVoted()} / ${VOTABLE.length} voted</span></div><div class="dots">${dots}</div>`;
}

function phone(src, extra = "") {
  return `<div class="phone ${extra}"><video src="${src}#t=0.05" playsinline preload="auto"></video><div class="play"><i></i></div><div class="prog"><div></div></div></div>`;
}

function commentBox(c) {
  const v = state.votes[c.id], sent = !!(v && v.comment && v.synced);
  return `<div class="cmt"><label for="cm">Comments <span>(optional)</span></label>
    <textarea id="cm" maxlength="500" rows="5" placeholder="${c.listen_only ? "Thoughts on this one…" : "What worked or didn't? Which moments felt off or too loud?"}">${esc(v && v.comment || "")}</textarea>
    <div class="cmrow"><span class="cmst ${sent ? "ok" : ""}" id="cmst">${sent ? "✓ Comment sent" : ""}</span><span class="cnt" id="cnt2"></span>
    <button class="send" id="send" disabled>Send comment</button></div></div>`;
}
let flushComment = () => {};
function wireComment(c) {
  const ta = document.getElementById("cm"), btn = document.getElementById("send"), st = document.getElementById("cmst"), cnt = document.getElementById("cnt2");
  const saved = () => (state.votes[c.id] && state.votes[c.id].comment) || "";
  const sync = () => { const dirty = ta.value.trim() !== saved(); btn.disabled = !dirty; btn.textContent = saved() ? "Update comment" : "Send comment";
    cnt.textContent = ta.value.length ? `${ta.value.length}/500` : ""; if (dirty) { st.textContent = ""; st.className = "cmst"; } };
  const commit = async () => {
    const text = ta.value.trim(); if (text === saved()) return;
    const cur = state.votes[c.id];
    state.votes[c.id] = { ...(cur || { shown_first: firstShown(state.name, c.id) }), comment: text, synced: false }; save();
    btn.disabled = true; st.className = "cmst"; st.textContent = "Sending…";
    try { await send(c.id); sync(); st.textContent = text ? "✓ Comment sent" : "✓ Comment removed"; st.className = "cmst ok"; status(c, "✓ saved", "ok"); }
    catch (e) { console.error(e); st.textContent = "Couldn't send — tap again to retry"; st.className = "cmst err"; btn.disabled = false; }
  };
  flushComment = commit;
  btn.onclick = commit; ta.addEventListener("input", sync);
  ta.addEventListener("keydown", e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) commit(); });
  sync(); if (saved()) { st.textContent = "✓ Comment sent"; st.className = "cmst ok"; }
}
function show() {
  flushComment(); flushComment = () => {};
  if (state.idx >= CLIPS.length) return done();
  const c = CLIPS[state.idx], last = state.idx === CLIPS.length - 1;
  let body;
  if (c.listen_only) {
    body = `<div class="stage"><div class="only"><div class="label">Reference</div>${phone(c.files.A)}<span class="note">Listen only — nothing to vote on here</span></div></div>`;
  } else {
    const first = firstShown(state.name, c.id), v = state.votes[c.id];
    body = `<div class="stage">` + [first, first === "A" ? "B" : "A"].map((ver, i) =>
      `<div class="col"><div class="label">VERSION ${i + 1}</div>${phone(c.files[ver], v && v.choice === ver ? "sel" : "")}
       <button class="pick ${v && v.choice === ver ? "sel" : ""}" data-ch="${ver}">${v && v.choice === ver ? "✓ Picked" : "Pick version " + (i + 1)}</button></div>`).join("") +
      `</div><button class="alt ${v && v.choice === "none" ? "sel" : ""}" data-ch="none">${v && v.choice === "none" ? "✓ " : ""}No preference / can't tell</button>`;
  }
  const v = state.votes[c.id];
  $app.innerHTML = `<div class="wrap">${topBar()}
    <div class="head"><div class="sec">${esc(c.section)} · clip ${state.idx + 1} of ${CLIPS.length}</div><h1>${esc(c.id)} · ${esc(c.title)}</h1>
    ${c.listen_only ? "" : "<p>Tap a screen to play. Pick the one that sounds better.</p>"}</div>${body}
    ${commentBox(c)}
    <div class="nav"><button id="back" ${state.idx === 0 ? "disabled" : ""}>← Back</button>
      <span class="status ${v ? (v.synced ? "ok" : "") : ""}" id="st">${v ? (v.synced ? "✓ saved" : "saving…") : ""}</span>
      <button class="next" id="next">${last ? "Finish" : "Next →"}</button></div></div>`;
  wire(c); wireComment(c);
}

function whoClick() { if (confirm("Switch user? Votes already sent stay saved.")) { delete state.name; state.votes = {}; state.idx = 0; save(); login(); } }
function wire(c) {
  document.getElementById("who").onclick = whoClick;
  document.querySelectorAll(".dot").forEach(d => d.onclick = () => { state.idx = +d.dataset.i; save(); show(); });
  document.getElementById("back").onclick = () => go(-1);
  document.getElementById("next").onclick = () => go(1);
  const phones = [...document.querySelectorAll(".phone")];
  phones.forEach(ph => {
    const vid = ph.querySelector("video"), bar = ph.querySelector(".prog div");
    ph.onclick = () => { if (vid.paused) { phones.forEach(o => { const ov = o.querySelector("video"); if (o !== ph) { ov.pause(); } }); vid.play(); } else vid.pause(); };
    vid.addEventListener("play", () => ph.classList.add("playing"));
    vid.addEventListener("pause", () => ph.classList.remove("playing"));
    vid.addEventListener("ended", () => { ph.classList.remove("playing"); bar.style.width = "0"; });
    vid.addEventListener("timeupdate", () => { bar.style.width = (100 * vid.currentTime / (vid.duration || 1)) + "%"; });
  });
  document.querySelectorAll("[data-ch]").forEach(b => b.onclick = () => vote(c, b.dataset.ch));
}

function refresh(c) {   // update in place so playback isn't interrupted
  const v = state.votes[c.id], first = firstShown(state.name, c.id);
  document.querySelectorAll(".col").forEach((col, i) => {
    const ver = i === 0 ? first : (first === "A" ? "B" : "A"), on = v && v.choice === ver;
    col.querySelector(".phone").classList.toggle("sel", !!on);
    const b = col.querySelector(".pick"); b.classList.toggle("sel", !!on); b.textContent = on ? "✓ Picked" : "Pick version " + (i + 1);
  });
  const alt = document.querySelector(".alt"), none = v && v.choice === "none";
  if (alt) { alt.classList.toggle("sel", !!none); alt.textContent = (none ? "✓ " : "") + "No preference / can't tell"; }
  document.querySelector(".top").outerHTML = topBar().split('<div class="dots">')[0];
  document.querySelector(".dots").outerHTML = '<div class="dots">' + topBar().split('<div class="dots">')[1];
  document.getElementById("who").onclick = whoClick;
  document.querySelectorAll(".dot").forEach(d => d.onclick = () => { state.idx = +d.dataset.i; save(); show(); });
}
function status(c, text, cls) { if (CLIPS[state.idx] !== c) return; const st = document.getElementById("st"); if (st) { st.textContent = text; st.className = "status " + cls; } }
async function vote(c, choice) {
  state.votes[c.id] = { ...(state.votes[c.id] || {}), choice, shown_first: firstShown(state.name, c.id), synced: false }; save(); refresh(c); status(c, "saving…", "");
  try { await send(c.id); status(c, "✓ saved", "ok"); } catch (e) { console.error(e); status(c, "couldn't save — will retry", "err"); }
}
function go(d) { flushComment(); state.idx = Math.max(0, state.idx + d); save(); show(); window.scrollTo(0, 0); }

function done() {
  const missing = VOTABLE.filter(c => !hasVote(c.id));
  $app.innerHTML = `<div class="wrap">${topBar()}<div class="center"><h1>${missing.length ? "Almost there" : "All done — thank you!"}</h1>
    <p>${missing.length ? `${missing.length} clip${missing.length > 1 ? "s" : ""} still without a vote. Tap one to go back.` : "Your votes are saved. You can still change any of them."}</p>
    <div class="list">${CLIPS.map((c, i) => `<span class="chip ${hasVote(c.id) ? "v" : ""}" data-i="${i}">${hasVote(c.id) ? "✓ " : ""}${esc(c.id)}</span>`).join("")}</div>
    <button class="cta" id="back2">← Back to clips</button></div></div>`;
  document.querySelectorAll(".chip").forEach(x => x.onclick = () => { state.idx = +x.dataset.i; save(); show(); });
  document.getElementById("back2").onclick = () => { state.idx = CLIPS.length - 1; save(); show(); };
  document.getElementById("who").onclick = whoClick;
  document.querySelectorAll(".dot").forEach(d => d.onclick = () => { state.idx = +d.dataset.i; save(); show(); });
}

document.addEventListener("keydown", e => {
  if (!state.name || ["INPUT", "TEXTAREA"].includes(e.target.tagName) || e.metaKey || e.ctrlKey) return;
  const c = CLIPS[state.idx];
  if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1);
  else if (c && !c.listen_only && (e.key === "1" || e.key === "2")) { const f = firstShown(state.name, c.id); vote(c, e.key === "1" ? f : (f === "A" ? "B" : "A")); }
});

if (state.name) { show(); flush(); } else login();
