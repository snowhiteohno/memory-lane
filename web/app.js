import { PipecatClient, RTVIEvent } from "@pipecat-ai/client-js";
import { createVoqalizeTransport } from "@voqalize/client-transport";
import { createAvatar, preloadAvatar, listCharacters } from "@voqalize/avatar";
import { AGENT_ID, PUBLISHABLE_KEY } from "./config.js";
import { loadBook, addLog, photoHTML, escapeHTML, LANG_CODES } from "./store.js";

const CHARACTER = "meera";
const VOICE = "aurivox-1/meera";

const $ = (id) => document.getElementById(id);
const book = loadBook();
const byId = Object.fromEntries(book.memories.map((m) => [m.id, m]));

let client = null;
window.__ml = { get client() { return client; } }; // lets a typed turn be sent from devtools when testing without a mic
let avatar = null;

preloadAvatar(CHARACTER);
showToday();
showStill();

// Before a call, the tile shows Meera's still portrait.
async function showStill() {
  try {
    const c = (await listCharacters()).find((c) => c.name === CHARACTER);
    if (c && !avatar) $("face").innerHTML = `<img src="${c.still}" alt="Meera">`;
  } catch {}
}

// ---- the screen the brain drives ----

function showMemory({ memory_id, reveal }) {
  const m = byId[memory_id];
  if (!m) return;
  $("stage").innerHTML = `
    <article class="memory">
      ${photoHTML(m, "memory-photo")}
      <div class="memory-text">
        <h1 class="${reveal ? "" : "hidden-name"}">${reveal ? escapeHTML(m.name) : "Who is this?"}</h1>
        ${reveal ? `<p class="relation">${escapeHTML(m.relation)}</p><p class="story">${escapeHTML(m.story)}</p>` : ""}
      </div>
    </article>`;
}

function showFamily() {
  $("stage").innerHTML = `
    <div class="family">
      ${book.memories
        .map((m) => `<figure>${photoHTML(m, "family-photo")}<figcaption><b>${escapeHTML(m.name)}</b><span>${escapeHTML(m.relation)}</span></figcaption></figure>`)
        .join("")}
    </div>`;
}

function showToday() {
  const now = new Date();
  const day = now.toLocaleDateString("en-IN", { weekday: "long" });
  const date = now.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  const hour = now.getHours();
  const part = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  $("stage").innerHTML = `
    <article class="today">
      <p class="part">Good ${part}, ${escapeHTML(book.patient_name)}</p>
      <h1>${day}</h1>
      <p class="date">${date}</p>
      <p class="plan">${escapeHTML(book.today)}</p>
    </article>`;
}

const COMMANDS = {
  show_memory: showMemory,
  show_family: showFamily,
  show_today: showToday,
  caregiver_note: (p) => addLog({ kind: p.kind, text: p.text }),
  repeat_note: (p) => addLog({ kind: "repeat", text: `Asked about ${byId[p.memory_id]?.name ?? p.memory_id} (${p.count} times this visit)` }),
};

// ---- the call ----

function setStatus(text) {
  $("status").textContent = text;
}

async function start() {
  if (!AGENT_ID || !PUBLISHABLE_KEY) {
    setStatus("Add the agent id and publishable key in config.js first.");
    return;
  }
  $("talk").disabled = true;
  setStatus("Calling Meera… If your browser asks, allow the microphone.");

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
    setStatus(params.info || params.error?.message || "Meera could not be reached. Please try again.");
    $("talk").disabled = false;
    return;
  }

  client = new PipecatClient({ transport: createVoqalizeTransport(), enableMic: true });
  client.on(RTVIEvent.UICommand, ({ command, payload }) => COMMANDS[command]?.(payload ?? {}));
  client.on(RTVIEvent.BotTranscript, ({ text }) => ($("caption").textContent = text));
  client.on(RTVIEvent.Disconnected, stopped);
  $("face").innerHTML = "";
  avatar = createAvatar({ mount: $("face"), client, character: CHARACTER, motionGain: 0.7 });

  try {
    await client.connect({
      ...params,
      webrtc_request_params: { ...params.webrtc_request_params, headers: new Headers(params.webrtc_request_params.headers) },
    });
    addLog({ kind: "visit", text: "Talked with Meera" });
    setStatus("");
    $("talk").textContent = "Goodbye, Meera";
    $("talk").disabled = false;
    $("talk").classList.add("live");
  } catch (e) {
    console.error(e);
    setStatus("The microphone or connection did not start. Please try again.");
    stopped();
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
  showStill();
  client = null;
  $("talk").textContent = "Talk to Meera";
  $("talk").disabled = false;
  $("talk").classList.remove("live");
  $("caption").textContent = "Press the button and say hello to Meera.";
}

$("talk").addEventListener("click", () => (client ? stop() : start().catch((e) => {
  console.error(e);
  setStatus("Meera could not be reached. Please try again.");
  $("talk").disabled = false;
})));
