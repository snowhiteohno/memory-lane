// The memory book lives on this device (the patient's tablet), in localStorage.
// ponytail: single-device storage; move to a small backend if family members edit from their own phones.

const KEY = "memory-lane-book-v2";
const LOG_KEY = "memory-lane-log";

const SEED = {
  patient_name: "Kamala",
  patient_photo: "photos/kamala.jpg",
  language: "English",
  today: "You are at home in Mylapore, Chennai. Your granddaughter Anjali is visiting at five in the evening. Lunch is sambar rice at one.",
  memories: [
    {
      id: "ravi",
      name: "Ravi",
      relation: "Your son",
      story: "Ravi is your elder son. He is an engineer in Bengaluru and calls you every Sunday. As a boy he loved your filter coffee and cricket on the terrace.",
      guidance: "",
      photo: "photos/ravi.jpg",
    },
    {
      id: "anjali",
      name: "Anjali",
      relation: "Your granddaughter, Ravi's daughter",
      story: "Anjali is nineteen and studies medicine. You taught her to make kolams every Pongal. She is visiting today.",
      guidance: "She loves it when Kamala asks about college.",
      photo: "photos/anjali.jpg",
    },
    {
      id: "suresh",
      name: "Suresh",
      relation: "Your husband",
      story: "You married Suresh in 1971 in Madurai. He was a schoolteacher who sang old Tamil film songs while cooking on Sundays.",
      guidance: "Suresh passed away in 2019. Do not tell her he died; it is new grief every time. Talk about him warmly in the past tense of happy memories, then gently move to Anjali's visit.",
      photo: "photos/suresh.jpg",
    },
    {
      id: "wedding",
      name: "Your wedding",
      relation: "Madurai, 1971",
      story: "Your wedding at the Meenakshi temple hall. You wore your mother's red and gold Kanjivaram silk, and it rained just as the nadaswaram started.",
      guidance: "",
      photo: "photos/wedding.jpg",
    },
    {
      id: "lata",
      name: "Lata",
      relation: "Your best friend from next door",
      story: "Lata lived next door for thirty years. You two went to the Mylapore temple every Friday and shared murukku.",
      guidance: "Lata moved to Pune to live with her daughter. If Kamala wants to visit her, say she is with her daughter and offer to look at the temple photo instead.",
      photo: "photos/lata.jpg",
    },
    {
      id: "temple",
      name: "Friday temple visits",
      relation: "Kapaleeshwarar temple, Mylapore",
      story: "Every Friday you and Lata walked to the Kapaleeshwarar temple, bought jasmine at the gate, and sat by the tank talking until the lamps were lit.",
      guidance: "",
      photo: "photos/temple.jpg",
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

// Yesterday's notes for the sample family, so the family page shows what a day looks like.
function sampleLog() {
  const at = (h, m) => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };
  return [
    { at: at(18, 40), kind: "joy", text: "Sang along when Meera talked about Suresh's Sunday songs." },
    { at: at(18, 31), kind: "asked_for", text: "Asked when Suresh is coming home for dinner. Talked about the songs he sang instead." },
    { at: at(18, 30), kind: "visit", text: "Talked with Meera" },
    { at: at(11, 22), kind: "repeat", text: "Asked about Ravi (3 times this visit)" },
    { at: at(11, 15), kind: "confusion", text: "Thought she had to get ready for school duty. Calmed down looking at the temple photo." },
    { at: at(11, 10), kind: "visit", text: "Talked with Meera" },
  ];
}

export function loadLog() {
  try {
    const raw = localStorage.getItem(LOG_KEY);
    if (raw === null) {
      const seed = sampleLog();
      localStorage.setItem(LOG_KEY, JSON.stringify(seed));
      return seed;
    }
    return JSON.parse(raw);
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
  // A missing key creates the sample journal. An empty array means cleared.
  localStorage.setItem(LOG_KEY, "[]");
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
