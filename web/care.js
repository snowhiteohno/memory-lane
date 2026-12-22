import { loadBook, saveBook, resetBook, loadLog, clearLog, photoHTML, escapeHTML, LANGUAGES } from "./store.js";

const $ = (id) => document.getElementById(id);
let book = loadBook();

function save() {
  try {
    saveBook(book);
    $("saved").textContent = "Saved";
    setTimeout(() => ($("saved").textContent = ""), 1500);
    return true;
  } catch {
    $("saved").textContent = "Not saved: this device is out of space. Try a smaller photo.";
    return false;
  }
}

// ---- hero ----

function renderHero() {
  $("hero-photo").src = book.patient_photo || "photos/kamala.jpg";
  $("hero-name").textContent = book.patient_name;
  $("hero-title").textContent = `${book.patient_name}'s memory book`;
  $("back").textContent = `Back to ${book.patient_name}'s tablet`;
  const visit = loadLog().find((e) => e.kind === "visit");
  $("hero-sub").textContent = visit
    ? `Last talked with Meera ${when(visit.at)}.`
    : `Meera hasn't talked with ${book.patient_name} yet.`;
}

function when(iso) {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  return today ? `today at ${time}` : `${d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" })} at ${time}`;
}

// ---- journal ----

const LABEL = { repeat: "Asked again", distress: "Upset", confusion: "Confused", asked_for: "Asked for", need: "Needs", joy: "Happy", other: "Note", visit: "Visit" };

function renderJournal() {
  const log = loadLog();
  const week = log.filter((e) => Date.now() - new Date(e.at) < 7 * 864e5);
  const count = (...kinds) => week.filter((e) => kinds.includes(e.kind)).length;
  const repeats = count("repeat");
  const comfort = count("distress", "confusion", "need", "asked_for");
  const joy = count("joy");
  $("tiles").innerHTML = `<p class="week-summary">
    <span class="week-label">Over the last seven days</span>
    <span><strong>${repeats}</strong> ${repeats === 1 ? "question" : "questions"} asked again</span>
    <span><strong>${comfort}</strong> ${comfort === 1 ? "moment" : "moments"} needing comfort</span>
    <span><strong>${joy}</strong> happy ${joy === 1 ? "moment" : "moments"}</span>
  </p>`;

  if (!log.length) {
    $("journal").innerHTML = `<p class="journal-empty">Nothing yet. After ${escapeHTML(book.patient_name)} talks with Meera, what came up appears here.</p>`;
    return;
  }
  let day = "";
  const rows = [];
  for (const e of log) {
    const d = new Date(e.at);
    const label = d.toDateString() === new Date().toDateString() ? "Today" : d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
    if (label !== day) rows.push(`<li class="day">${(day = label)}</li>`);
    rows.push(`
      <li class="entry k-${escapeHTML(e.kind)}">
        <time>${d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</time>
        <span class="what"><span class="tag">${LABEL[e.kind] ?? escapeHTML(e.kind)}</span><span class="entry-note">${escapeHTML(e.text)}</span></span>
      </li>`);
  }
  $("journal").innerHTML = `<ul class="journal">${rows.join("")}</ul>`;
}

// ---- album ----

const TILTS = [-2, 1.5, -1, 2.5, -2.5, 1, -1.5, 2];

function renderAlbum() {
  $("album").innerHTML =
    book.memories
      .map(
        (m, i) => `
      <button class="print" type="button" data-id="${escapeHTML(m.id)}" style="--tilt:${TILTS[i % TILTS.length]}deg">
        ${photoHTML(m, "print-photo")}
        <span class="print-name">${escapeHTML(m.name || "Untitled")}</span>
        <span class="sub">${escapeHTML(m.relation)}</span>
        ${m.guidance ? `<span class="guided">Guidance added</span>` : ""}
      </button>`,
      )
      .join("") + `<button class="add-card" type="button" id="add">Add a memory</button>`;
}

$("album").addEventListener("click", (e) => {
  if (e.target.closest("#add")) return openEditor(null);
  const card = e.target.closest(".print");
  if (card) openEditor(book.memories.find((m) => m.id === card.dataset.id));
});

// ---- editor ----

let editing = null;
let draftPhoto = "";

function openEditor(m) {
  editing = m;
  const form = $("editor-form");
  form.reset();
  $("editor-feedback").textContent = "";
  form.elements.name.setCustomValidity("");
  for (const key of ["name", "relation", "story", "guidance"]) form.elements[key].value = m?.[key] ?? "";
  draftPhoto = m?.photo ?? "";
  $("editor-title").textContent = m ? `Editing ${m.name}` : "A new memory";
  $("editor-remove").hidden = !m;
  paintEditorPhoto();
  $("editor").showModal();
}

function paintEditorPhoto() {
  const name = $("editor-form").elements.name.value || "?";
  $("editor-photo").innerHTML = photoHTML({ id: editing?.id ?? "new", name, photo: draftPhoto }, "print-photo");
  $("editor-caption").textContent = name;
}

$("editor-form").elements.name.addEventListener("input", () => {
  $("editor-form").elements.name.setCustomValidity("");
  paintEditorPhoto();
});
$("choose-photo").addEventListener("click", () => $("editor-file").click());
$("editor-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    draftPhoto = await shrink(file);
    $("editor-feedback").textContent = "";
    paintEditorPhoto();
  } catch {
    $("editor-feedback").textContent = "That photo could not be opened. Please choose another image.";
  }
});

$("editor-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const f = $("editor-form").elements;
  const fields = { name: f.name.value.trim(), relation: f.relation.value.trim(), story: f.story.value.trim(), guidance: f.guidance.value.trim(), photo: draftPhoto };
  if (!fields.name) {
    f.name.setCustomValidity("Enter a name for this memory.");
    return f.name.reportValidity();
  }
  const memories = editing
    ? book.memories.map((m) => m.id === editing.id ? { ...m, ...fields } : m)
    : [...book.memories, { id: `m${Date.now().toString(36)}`, ...fields }];
  try {
    saveBook({ ...book, memories });
    book = { ...book, memories };
    renderAlbum();
    $("editor").close();
    $("saved").textContent = "Saved";
  } catch {
    $("editor-feedback").textContent = "This memory was not saved. Try a smaller photo or free some space on this device.";
  }
});

$("editor-cancel").addEventListener("click", () => $("editor").close());
$("editor-remove").addEventListener("click", () => {
  if (!editing || !confirm(`Remove ${editing.name || "this memory"} from the book?`)) return;
  book.memories = book.memories.filter((m) => m !== editing);
  save();
  renderAlbum();
  $("editor").close();
});

// Photos are kept small so a whole family fits in the device's storage.
async function shrink(file, max = 720) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

// ---- settings ----

function renderSettings() {
  $("patient_name").value = book.patient_name;
  $("language").innerHTML = LANGUAGES.map((l) => `<option ${l === book.language ? "selected" : ""}>${l}</option>`).join("");
  $("today").value = book.today;
}

for (const key of ["patient_name", "language", "today"]) {
  $(key).addEventListener("input", (e) => {
    book[key] = e.target.value;
    save();
    if (key === "patient_name") renderHero();
  });
}

$("clear-log").addEventListener("click", () => {
  if (!confirm("Clear all of Meera's notes?")) return;
  clearLog();
  renderJournal();
  renderHero();
});

$("reset").addEventListener("click", () => {
  if (!confirm("Replace everything with the sample family?")) return;
  resetBook();
  book = loadBook();
  renderAll();
});

function renderAll() {
  renderHero();
  renderJournal();
  renderAlbum();
  renderSettings();
}

// The tablet writes the notes; refresh when this tab comes back into view.
addEventListener("storage", renderAll);
addEventListener("focus", () => {
  renderJournal();
  renderHero();
});

renderAll();
