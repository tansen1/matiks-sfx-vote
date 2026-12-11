const $app = document.getElementById("app");
const LS = "matiks-sfx-vote";
const state = JSON.parse(localStorage.getItem(LS) || "{}");   // {name, votes:{clip:{choice,shown_first,synced}}}
state.votes ||= {};
const save = () => localStorage.setItem(LS, JSON.stringify(state));
const key = n => n.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "anon";  // valid Firebase key

// Deterministic per-voter, per-clip order so refreshing never swaps A and B.
function firstShown(name, clip) {
  let h = 2166136261;
  for (const c of key(name) + "|" + clip) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 2 ? "A" : "B";
}

async function send(clip) {
  const v = state.votes[clip];
  const r = await fetch(`${CONFIG.DATABASE_URL}/votes/${key(state.name)}/${clip}.json`, {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ voter: state.name.trim(), choice: v.choice, shown_first: v.shown_first,
      updated_at: new Date().toISOString() }),
  });
  if (!r.ok) throw new Error(await r.text());
  v.synced = true; save();
}

async function flush() {   // retry anything that failed earlier
  for (const c of Object.keys(state.votes)) if (!state.votes[c].synced) { try { await send(c); paint(c); } catch {} }
}

function login(msg = "") {
  $app.innerHTML = `<div class="login"><h1>Matiks SFX Vote</h1>
    <p class="sub">Listen to both versions of each clip and pick the one you prefer. Use headphones if you can.</p>
    <input id="n" placeholder="Your name" autofocus maxlength="60"><div class="err">${msg}</div>
    <button id="go">Start voting</button></div>`;
  const go = () => { const n = document.getElementById("n").value.trim();
    if (n.length < 2) return login("Please enter your name."); state.name = n; save(); list(); };
  document.getElementById("go").onclick = go;
  const n = document.getElementById("n"); n.onkeydown = e => { if (e.key === "Enter") go(); }; n.focus();
}

const VOTABLE = CLIPS.filter(c => !c.listen_only);
function paint(id) {
  const v = state.votes[id], card = document.getElementById("c-" + id); if (!card || !card.querySelector(".saved")) return;
  card.classList.toggle("done", !!v);
  card.querySelectorAll("button[data-ch]").forEach(b => b.classList.toggle("sel", v && b.dataset.ch === v.choice));
  card.querySelector(".saved").textContent = v ? (v.synced ? "✓ saved" : "saving…") : "";
  const n = VOTABLE.filter(c => state.votes[c.id]).length;
  document.getElementById("cnt").textContent = `${n} / ${VOTABLE.length} voted`;
  document.getElementById("fill").style.width = (100 * n / VOTABLE.length) + "%";
}

function list() {
  let html = `<h1>Hi ${state.name.replace(/</g, "&lt;")} 👋</h1>
   <p class="sub">Two versions of each clip, labelled 1 and 2 in a random order. Pick the one whose sound fits the screen better.
   Changes save automatically and you can revisit any vote. <a href="#" id="who" style="color:var(--acc)">Not you?</a></p>`;
  let sec = "";
  for (const c of CLIPS) {
    if (c.section !== sec) { sec = c.section; html += `<h2>${sec}</h2>`; }
    if (c.listen_only) { html += `<div class="card" id="c-${c.id}"><h3><span>${c.id} · ${c.title}</span><span class="tag">listen only, no vote</span></h3>
      <div class="pair"><div class="opt"><video src="${c.files.A}" controls playsinline preload="metadata"></video></div></div></div>`; continue; }
    const first = firstShown(state.name, c.id), second = first === "A" ? "B" : "A";
    html += `<div class="card" id="c-${c.id}" data-first="${first}">
      <h3><span>${c.id} · ${c.title}</span><span class="saved"></span></h3><div class="pair">` +
      [first, second].map((ver, i) => `<div class="opt"><video src="${c.files[ver]}" controls playsinline preload="metadata"></video>
        <button data-clip="${c.id}" data-ch="${ver}">Prefer version ${i + 1}</button></div>`).join("") +
      `</div><button class="none" data-clip="${c.id}" data-ch="none">No preference / can't tell</button></div>`;
  }
  $app.innerHTML = html + `<div class="bar"><span id="cnt"></span><div class="track"><div class="fill" id="fill"></div></div></div>`;
  document.getElementById("who").onclick = e => { e.preventDefault(); delete state.name; state.votes = {}; save(); login(); };
  $app.addEventListener("play", e => document.querySelectorAll("video").forEach(v => v !== e.target && v.pause()), true);
  $app.onclick = async e => {
    const b = e.target.closest("button[data-ch]"); if (!b) return;
    const id = b.dataset.clip, first = document.getElementById("c-" + id).dataset.first;
    state.votes[id] = { choice: b.dataset.ch, shown_first: first, synced: false }; save(); paint(id);
    try { await send(id); } catch (err) { console.error(err); }
    paint(id);
  };
  VOTABLE.forEach(c => paint(c.id)); flush();
}

state.name ? list() : login();
