// The memory book lives on this device (the patient's tablet), in localStorage.
// ponytail: single-device storage; move to a small backend if family members edit from their own phones.

const KEY = "memory-lane-book";
const LOG_KEY = "memory-lane-log";

const SEED = {
  patient_name: "Kamala",
  language: "English",
  today: "You are at home in Mylapore, Chennai. Your granddaughter Anjali is visiting at five in the evening. Lunch is sambar rice at one.",
  memories: [
    {
      id: "ravi",
      name: "Ravi",
      relation: "Your son",
      story: "Ravi is your elder son. He is an engineer in Bengaluru and calls you every Sunday. As a boy he loved your filter coffee and cricket on the terrace.",
      guidance: "",
      photo: "",
    },
    {
      id: "anjali",
      name: "Anjali",
      relation: "Your granddaughter, Ravi's daughter",
      story: "Anjali is nineteen and studies medicine. You taught her to make kolams every Pongal. She is visiting today.",
      guidance: "She loves it when Kamala asks about college.",
      photo: "",
    },
    {
      id: "suresh",
      name: "Suresh",
      relation: "Your husband",
      story: "You married Suresh in 1971 in Madurai. He was a schoolteacher who sang old Tamil film songs while cooking on Sundays.",
      guidance: "Suresh passed away in 2019. Do not tell her he died; it is new grief every time. Talk about him warmly in the past tense of happy memories, then gently move to Anjali's visit.",
      photo: "",
    },
    {
      id: "wedding",
      name: "Your wedding",
      relation: "Madurai, 1971",
      story: "Your wedding at the Meenakshi temple hall. You wore your mother's green silk saree, and it rained just as the nadaswaram started.",
      guidance: "",
      photo: "",
    },
    {
      id: "lata",
      name: "Lata",
      relation: "Your best friend from next door",
      story: "Lata lived next door for thirty years. You two went to the Mylapore temple every Friday and shared murukku.",
      guidance: "Lata moved to Pune to live with her daughter. If Kamala wants to visit her, say she is with her daughter and offer to look at the temple photo instead.",
      photo: "",
    },
  ],
};

export function loadBook() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return structuredClone(SEED);
}

export function saveBook(book) {
  localStorage.setItem(KEY, JSON.stringify(book)); // throws on quota; callers show it
}

export function resetBook() {
  localStorage.removeItem(KEY);
}

export function loadLog() {
  try {
    return JSON.parse(localStorage.getItem(LOG_KEY) || "[]");
  } catch {
    return [];
  }
}

export function addLog(entry) {
  const log = loadLog();
  log.unshift({ at: new Date().toISOString(), ...entry });
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(log.slice(0, 300)));
  } catch {}
}

export function clearLog() {
  localStorage.removeItem(LOG_KEY);
}

export const LANGUAGES = ["English", "Hindi", "Tamil", "Telugu", "Kannada", "Malayalam", "Marathi"];
export const LANG_CODES = { English: "en", Hindi: "hi", Tamil: "ta", Telugu: "te", Kannada: "kn", Malayalam: "ml", Marathi: "mr" };

// A photo slot with no photo shows the initials on a warm tile.
export function photoHTML(m, cls = "") {
  if (m.photo) return `<img class="${cls}" src="${m.photo}" alt="${escapeHTML(m.name)}">`;
  const initials = m.name.replace(/^your\s+/i, "").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const hue = [...m.id].reduce((h, c) => h + c.charCodeAt(0), 0) % 360;
  return `<div class="${cls} initials" style="--hue:${hue}" role="img" aria-label="${escapeHTML(m.name)}">${initials}</div>`;
}

export function escapeHTML(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
