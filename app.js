import { PipecatClient, RTVIEvent } from "@pipecat-ai/client-js";
import { createVoqalizeTransport } from "@voqalize/client-transport";
import { createAvatar, preloadAvatar, listCharacters } from "@voqalize/avatar";
import { AGENT_ID, PUBLISHABLE_KEY } from "./config.js";
import { loadBook, addLog, photoHTML, escapeHTML, LANG_CODES } from "./store.js";

const CHARACTER = "meera";
const VOICE = "aurivox-1/meera";
const HINTS = ["Who is Ravi?", "What day is it today?", "Where is Suresh?", "Can we play a game?"];

const $ = (id) => document.getElementById(id);
const book = loadBook();
const byId = Object.fromEntries(book.memories.map((m) => [m.id, m]));

let client = null;
let avatar = null;

// ---- the room follows the day: light and words change with the hour ----

function daypart(h = new Date().getHours()) {
  return h < 5 ? "night" : h < 12 ? "morning" : h < 17 ? "afternoon" : h < 20 ? "evening" : "night";
}

function tick() {
  const now = new Date();
  document.body.dataset.daypart = daypart();
  const time = now.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  $("clock").innerHTML = `<b>${time}</b><span>${now.toLocaleDateString("en-IN", { weekday: "long" })} ${daypart()}</span>`;
}
tick();
setInterval(tick, 30_000);

function setState(state, presence) {
  document.body.dataset.state = state;
  if (presence) $("presence").textContent = presence;
}

// ---- what the brain puts on the table ----

function show(html) {
  const stage = $("stage");
  stage.innerHTML = html;
  stage.firstElementChild?.classList.add("arrive");
}

function print(m, { hidden = false, tilt = 0 } = {}) {
  return `
    <figure class="print ${m.id === "wedding" ? "sepia" : ""}" style="--tilt:${tilt}deg">
      ${photoHTML(m, "print-photo")}
      <figcaption>${hidden ? "Who is this?" : escapeHTML(m.name)}</figcaption>
    </figure>`;
}

function showMemory({ memory_id, reveal }) {
  const m = byId[memory_id];
  if (!m) return;
  show(`
    <article class="memory ${reveal ? "" : "guessing"}">
      ${print(m, { hidden: !reveal, tilt: -2.5 })}
      <div class="memory-words">
        ${reveal
          ? `<p class="eyebrow">${escapeHTML(m.relation)}</p>
             <h1>${escapeHTML(m.name)}</h1>
             <p class="story">${escapeHTML(m.story)}</p>`
          : `<p class="eyebrow">A little game</p><h1>Do you know who this is?</h1><p class="story">Take your time. There is no hurry.</p>`}
      </div>
    </article>`);
}

function showFamily() {
  const tilts = [-3, 2, -1.5, 3, -2, 1.5, -2.5, 2.5];
  show(`
    <article class="family">
      <h1>Your people</h1>
      <div class="table">${book.memories.map((m, i) => print(m, { tilt: tilts[i % tilts.length] })).join("")}</div>
    </article>`);
}

function showToday() {
  const now = new Date();
  show(`
    <article class="today">
      <div class="calendar" aria-label="${now.toDateString()}">
        <div class="cal-month">${now.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</div>
        <div class="cal-day">${now.getDate()}</div>
        <div class="cal-weekday">${now.toLocaleDateString("en-IN", { weekday: "long" })}</div>
      </div>
      <div class="note">
        <p class="note-hand">Good ${daypart()}, ${escapeHTML(book.patient_name)}</p>
        <p>${escapeHTML(book.today)}</p>
      </div>
    </article>`);
}

const COMMANDS = {
  show_memory: showMemory,
  show_family: showFamily,
  show_today: showToday,
  caregiver_note: (p) => addLog({ kind: p.kind, text: p.text }),
  repeat_note: (p) => addLog({ kind: "repeat", text: `Asked about ${byId[p.memory_id]?.name ?? p.memory_id} (${p.count} times this visit)` }),
};

// For testing without a mic: __ml.client.sendText("Who is Ravi?") or __ml.commands.show_family().
window.__ml = { get client() { return client; }, commands: COMMANDS };

// ---- things to say: tapping one says it for you (some people find tapping easier than talking) ----

$("hints").innerHTML = HINTS.map((h) => `<button type="button" class="hint" data-say="${escapeHTML(h)}">“${escapeHTML(h)}”</button>`).join("");
$("hints").addEventListener("click", (e) => {
  const text = e.target.closest(".hint")?.dataset.say;
  if (!text || !client) return;
  $("you-said").textContent = text;
  client.sendText(text);
});

// ---- the call ----

preloadAvatar(CHARACTER);
showToday();
showStill();

// Before a call, the arch shows Meera's portrait.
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
  setState("connecting", "Calling Meera…");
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
  client.on(RTVIEvent.BotTranscript, ({ text }) => ($("caption").textContent = text));
  client.on(RTVIEvent.UserTranscript, ({ text, final }) => final && ($("you-said").textContent = text));
  client.on(RTVIEvent.BotStartedSpeaking, () => setState("speaking", "Meera is speaking"));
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
  setState("idle", "Meera is here");
  $("talk").querySelector(".talk-label").textContent = "Talk to Meera";
  $("talk").disabled = false;
  $("caption").textContent = "";
  $("you-said").textContent = "";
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

// ---- the first visit explains whose tablet this is ----

$("about-open").addEventListener("click", () => $("about").showModal());
try {
  if (!localStorage.getItem("memory-lane-seen-about")) {
    $("about").showModal();
    localStorage.setItem("memory-lane-seen-about", "1");
  }
} catch {}
