import { loadBook, saveBook, resetBook, loadLog, clearLog, photoHTML, escapeHTML, LANGUAGES } from "./store.js";

const $ = (id) => document.getElementById(id);
let book = loadBook();

function save() {
  try {
    saveBook(book);
    $("saved").textContent = "Saved";
  } catch {
    $("saved").textContent = "Not saved: this device is out of space. Try smaller photos.";
  }
}

function renderTop() {
  $("patient_name").value = book.patient_name;
  $("language").innerHTML = LANGUAGES.map((l) => `<option ${l === book.language ? "selected" : ""}>${l}</option>`).join("");
  $("today").value = book.today;
}

function renderMemories() {
  $("memories").innerHTML = "";
  for (const m of book.memories) {
    const form = $("memory-form").content.firstElementChild.cloneNode(true);
    form.querySelector(".photo-slot").innerHTML = photoHTML(m, "edit-photo");
    for (const key of ["name", "relation", "story", "guidance"]) {
      form.elements[key].value = m[key] ?? "";
      form.elements[key].addEventListener("input", (e) => {
        m[key] = e.target.value;
        save();
      });
    }
    form.querySelector("input[type=file]").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      m.photo = await shrink(file);
      form.querySelector(".photo-slot").innerHTML = photoHTML(m, "edit-photo");
      save();
    });
    form.querySelector(".remove").addEventListener("click", () => {
      if (!confirm(`Remove ${m.name || "this memory"}?`)) return;
      book.memories = book.memories.filter((x) => x !== m);
      save();
      renderMemories();
    });
    $("memories").append(form);
  }
}

function renderLog() {
  const log = loadLog();
  $("log").innerHTML = log.length
    ? log
        .map(
          (e) => `<li class="k-${escapeHTML(e.kind)}"><time>${new Date(e.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</time><span class="kind">${escapeHTML(e.kind.replace("_", " "))}</span>${escapeHTML(e.text)}</li>`,
        )
        .join("")
    : `<li class="empty">Nothing yet. Notes appear after a talk with Meera.</li>`;
}

// Photos are kept small so a whole family fits in the device's storage.
async function shrink(file, max = 640) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

for (const key of ["patient_name", "language", "today"]) {
  $(key).addEventListener("input", (e) => {
    book[key] = e.target.value;
    save();
  });
}

$("add").addEventListener("click", () => {
  book.memories.push({ id: `m${Date.now().toString(36)}`, name: "", relation: "", story: "", guidance: "", photo: "" });
  save();
  renderMemories();
  $("memories").lastElementChild.elements.name.focus();
});

$("clear-log").addEventListener("click", () => {
  clearLog();
  renderLog();
});

$("reset").addEventListener("click", () => {
  if (!confirm("Replace everything with the sample family?")) return;
  resetBook();
  book = loadBook();
  renderTop();
  renderMemories();
});

// The patient's tablet writes the log; refresh when this tab comes back.
addEventListener("storage", renderLog);
addEventListener("focus", renderLog);

renderTop();
renderMemories();
renderLog();
