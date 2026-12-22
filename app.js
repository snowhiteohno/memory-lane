import { PipecatClient, RTVIEvent } from "@pipecat-ai/client-js";
import { createVoqalizeTransport } from "@voqalize/client-transport";
import { createAvatar, preloadAvatar, listCharacters } from "@voqalize/avatar";
import { AGENT_ID, PUBLISHABLE_KEY } from "./config.js";
import { loadBook, addLog, photoHTML, escapeHTML, LANG_CODES } from "./store.js";

const CHARACTER = "meera";
const VOICE = "aurivox-1/meera";
const HINTS = ["Who is Ravi?", "What day is it?", "Where is Suresh?", "Can we play a game?"];

const $ = (id) => document.getElementById(id);
const book = loadBook();
const byId = Object.fromEntries(book.memories.map((m) => [m.id, m]));
const visited = new Set();

let client = null;
let avatar = null;

// ---- the room follows the day ----

function daypart(h = new Date().getHours()) {
  return h < 5 ? "night" : h < 12 ? "morning" : h < 17 ? "afternoon" : h < 20 ? "evening" : "night";
}
function tick() {
  const now = new Date();
  const part = daypart();
  document.body.dataset.daypart = part;
  const time = now.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  $("clock").dateTime = now.toISOString();
  $("clock").innerHTML = `<span>${now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</span><b>${part[0].toUpperCase() + part.slice(1)}, ${time}</b>`;
}
tick();
setInterval(tick, 30_000);

function renderHearts() {
  $("hearts").textContent = `${book.patient_name}'s tablet`;
}
renderHearts();

function setState(state, presence) {
  document.body.dataset.state = state;
  if (presence) $("presence").textContent = presence;
}

// ---- a soft two-note chime when a card arrives (no audio files) ----

let soundOn = true;
let audio = null;
function chime() {
  if (!soundOn) return;
  try {
    audio ??= new AudioContext();
    const t = audio.currentTime;
    for (const [i, f] of [659.25, 987.77].entries()) {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t + i * 0.09);
      g.gain.linearRampToValueAtTime(0.05, t + i * 0.09 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.9);
      o.connect(g).connect(audio.destination);
      o.start(t + i * 0.09);
      o.stop(t + i * 0.09 + 1);
    }
  } catch {}
}
$("sound").addEventListener("click", () => {
  soundOn = !soundOn;
  $("sound").setAttribute("aria-pressed", soundOn);
  $("sound").textContent = soundOn ? "Chimes on" : "Chimes off";
});

// ---- the dialogue box types like a game ----

let typing = 0;
function typeOut(el, text) {
  const run = ++typing;
  el.textContent = "";
  el.setAttribute("aria-busy", "true");
  document.body.classList.add("typing");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) {
    el.textContent = text;
    el.setAttribute("aria-busy", "false");
    return document.body.classList.remove("typing");
  }
  let i = 0;
  const step = () => {
    if (run !== typing) return;
    el.textContent = text.slice(0, ++i);
    if (i < text.length) setTimeout(step, 28);
    else {
      document.body.classList.remove("typing");
      el.setAttribute("aria-busy", "false");
    }
  };
  step();
}

// ---- photographs and calendar on the stage ----

function show(html, { ding = true } = {}) {
  $("stage").innerHTML = html;
  if (ding) chime();
}

function card(m, { hidden = false } = {}) {
  return `
    <figure class="memory-print ${hidden ? "mystery" : ""} ${m.id === "wedding" ? "sepia" : ""}">
      <div class="memory-photo">${photoHTML(hidden ? { ...m, name: "A photograph from your memory book" } : m, "memory-img")}</div>
      <figcaption class="memory-caption">
        <h2 class="memory-name">${hidden ? "Who is this?" : escapeHTML(m.name)}</h2>
        ${hidden ? "" : `<p class="memory-relation">${escapeHTML(m.relation)}</p>`}
      </figcaption>
    </figure>`;
}

function showMemory({ memory_id, reveal }) {
  const m = byId[memory_id];
  if (!m) return;
  if (reveal) {
    visited.add(memory_id);
    renderHearts();
  }
  $("stage").dataset.view = "memory";
  show(`<div class="memory-display">${card(m, { hidden: !reveal })}</div>`);
}

function showFamily() {
  book.memories.forEach((m) => visited.add(m.id));
  renderHearts();
  $("stage").dataset.view = "family";
  show(`<section class="family-album" aria-labelledby="family-heading"><h2 id="family-heading" class="album-heading">Your memory book</h2>${book.memories.length ? `<div class="family-prints">${book.memories.map((m) => card(m)).join("")}</div>` : `<p>There are no photographs in your memory book yet. Your family can add some for you.</p>`}</section>`);
}

function showToday({ ding = true } = {}) {
  const now = new Date();
  $("stage").dataset.view = "today";
  show(
    `<article class="calendar" aria-label="Today's calendar and family note">
      <p class="calendar-shop">A day at home</p>
      <p class="calendar-month">${now.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</p>
      <p class="calendar-day">${now.getDate()}</p>
      <h2 class="calendar-week">${now.toLocaleDateString("en-IN", { weekday: "long" })}</h2>
      <p class="calendar-note"><span class="calendar-note-label">A note from your family</span>${escapeHTML(book.today)}</p>
    </article>`,
    { ding },
  );
}

const COMMANDS = {
  show_memory: showMemory,
  show_family: showFamily,
  show_today: showToday,
  caregiver_note: (p) => addLog({ kind: p.kind, text: p.text }),
  repeat_note: (p) => addLog({ kind: "repeat", text: `Asked about ${byId[p.memory_id]?.name ?? p.memory_id} (${p.count} times this visit)` }),
};

// For testing without a mic: __ml.client.sendText("Who is Ravi?") or __ml.commands.show_family().
window.__ml = { get client() { return client; }, commands: COMMANDS, say: (t) => typeOut($("caption"), t) };

// ---- quick lines: tapping one says it for you ----

$("hints").innerHTML = HINTS.map((h) => `<button type="button" class="chip" data-say="${escapeHTML(h)}">${escapeHTML(h)}</button>`).join("");
$("hints").addEventListener("click", (e) => {
  const text = e.target.closest(".chip")?.dataset.say;
  if (!text || !client) return;
  $("you-said").textContent = text;
  client.sendText(text);
});

// ---- the call ----

preloadAvatar(CHARACTER);
showToday({ ding: false });
showStill();
greetIdle();

function greetIdle() {
  typeOut($("caption"), `Hello, ${book.patient_name}! Press “Talk to Meera” whenever you'd like a chat.`);
}

async function showStill() {
  try {
    const c = (await listCharacters()).find((c) => c.name === CHARACTER);
    if (c && !avatar) $("face").innerHTML = `<img src="${c.still}" alt="Meera">`;
  } catch {}
}

function setStatus(text) {
  $("status").textContent = text;
}

async function start() {
  if (!AGENT_ID || !PUBLISHABLE_KEY) return setStatus("Add the agent id and publishable key in config.js first.");
  $("talk").disabled = true;
  setState("connecting", "Meera is coming…");
  typeOut($("caption"), "Just a moment…");
  setStatus("If your browser asks, allow the microphone.");

  const code = LANG_CODES[book.language] ?? "en";
  const res = await fetch("https://signal.voqalize.com/api/v1/sessions.connect", {
    method: "POST",
    headers: { Authorization: `Bearer ${PUBLISHABLE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      agent_id: AGENT_ID,
      config: { tts: { voice: VOICE, language: code }, stt: { language: code }, record: false },
      init: {
        patient_name: book.patient_name,
        language: book.language,
        today: book.today,
        // photos stay on the device; the brain only needs the words
        memories: book.memories.map(({ photo, ...m }) => m),
      },
    }),
  });
  const params = await res.json();
  if (!res.ok) {
    stopped();
    return setStatus(params.info || params.error?.message || "Meera could not be reached. Please try again.");
  }

  client = new PipecatClient({ transport: createVoqalizeTransport(), enableMic: true });
  client.on(RTVIEvent.UICommand, ({ command, payload }) => COMMANDS[command]?.(payload ?? {}));
  client.on(RTVIEvent.BotTranscript, ({ text }) => typeOut($("caption"), text));
  client.on(RTVIEvent.UserTranscript, ({ text, final }) => final && ($("you-said").textContent = text));
  client.on(RTVIEvent.BotStartedSpeaking, () => setState("speaking", "Meera"));
  client.on(RTVIEvent.BotStoppedSpeaking, () => setState("listening", "Meera is listening"));
  client.on(RTVIEvent.Disconnected, () => stopped());
  $("face").innerHTML = "";
  avatar = createAvatar({ mount: $("face"), client, character: CHARACTER, motionGain: 0.7 });

  try {
    await client.connect({
      ...params,
      webrtc_request_params: { ...params.webrtc_request_params, headers: new Headers(params.webrtc_request_params.headers) },
    });
    addLog({ kind: "visit", text: "Talked with Meera" });
    setStatus("");
    setState("listening", "Meera is listening");
    $("talk").querySelector(".talk-label").textContent = "Say goodbye";
    $("talk").disabled = false;
  } catch (e) {
    console.error(e);
    stopped();
    setStatus("The microphone or connection did not start. Please try again.");
  }
}

async function stop() {
  client?.disconnectBot();
  await client?.disconnect();
  stopped();
}

function stopped() {
  avatar?.destroy();
  avatar = null;
  client = null;
  showStill();
  setStatus("");
  setState("idle", "Meera");
  $("talk").querySelector(".talk-label").textContent = "Talk to Meera";
  $("talk").disabled = false;
  $("you-said").textContent = "";
  greetIdle();
}

$("talk").addEventListener("click", () =>
  client
    ? stop()
    : start().catch((e) => {
        console.error(e);
        stopped();
        setStatus("Meera could not be reached. Please try again.");
      }),
);

// ---- title screen on the first visit ----

$("about-open").addEventListener("click", () => $("about").showModal());

try {
  if (!localStorage.getItem("memory-lane-seen-about")) {
    $("about").showModal();
    localStorage.setItem("memory-lane-seen-about", "1");
  }
} catch {}
