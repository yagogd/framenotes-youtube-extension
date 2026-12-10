const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const obsidianCore = require("../src/obsidian/core.js");

const source = fs.readFileSync(require.resolve("../src/notes/video-notes.js"), "utf8");
const storageSource = fs.readFileSync(require.resolve("../src/notes/storage.js"), "utf8");
const managementSource = fs.readFileSync(require.resolve("../src/notes/management.js"), "utf8");
const viewSource = fs.readFileSync(require.resolve("../src/notes/view.js"), "utf8");
const organizationSource = fs.readFileSync(require.resolve("../src/notes/organization.js"), "utf8");
const controllerSource = fs.readFileSync(require.resolve("../src/notes/controller.js"), "utf8");
const interfaceSource = fs.readFileSync(require.resolve("../src/notes/interface.js"), "utf8");

function createNotes(videoId = "video-1", initialStorage = {}) {
  const data = structuredClone(initialStorage);
  const storageListeners = new Set();
  const chrome = {
    storage: {
      local: {
        get(defaults, callback) {
          const result = { ...defaults };
          for (const key of Object.keys(defaults)) {
            if (Object.hasOwn(data, key)) result[key] = data[key];
          }
          callback(result);
        },
        async set(values) {
          const changes = {};
          for (const [key, newValue] of Object.entries(values)) {
            changes[key] = { oldValue: data[key], newValue };
            data[key] = structuredClone(newValue);
          }
          for (const listener of storageListeners) listener(changes, "local");
        },
      },
      onChanged: {
        addListener(listener) { storageListeners.add(listener); },
        removeListener(listener) { storageListeners.delete(listener); },
      },
    },
    runtime: { sendMessage() {} },
  };
  const state = { savedNotes: [], ui: null, displayBlocks: [] };
  const document = {
    title: "Test video - YouTube",
    scripts: [],
    createElement() { return fakeElement(); },
    querySelector() { return null; },
  };
  const context = {
    chrome,
    document,
    window: { addEventListener() {}, removeEventListener() {} },
    location: { href: `https://www.youtube.com/watch?v=${videoId}` },
    URL,
    YTXObsidianCore: obsidianCore,
    setTimeout,
    clearTimeout,
    globalThis: null,
  };
  context.globalThis = context;
  context.__YTX = { state };
  vm.runInNewContext(storageSource, context, { filename: "storage.js" });
  vm.runInNewContext(managementSource, context, { filename: "management.js" });
  vm.runInNewContext(viewSource, context, { filename: "view.js" });
  vm.runInNewContext(organizationSource, context, { filename: "organization.js" });
  vm.runInNewContext(controllerSource, context, { filename: "controller.js" });
  vm.runInNewContext(interfaceSource, context, { filename: "interface.js" });
  vm.runInNewContext(source, context, { filename: "video-notes.js" });
  return { notes: context.__YTX.notes, controller: context.YTXNoteController, state, data };
}

function fakeElement() {
  const listeners = new Map();
  return {
    listeners,
    classList: { contains: () => false, add() {}, remove() {}, toggle() {} },
    style: {},
    addEventListener(type, listener) { listeners.set(type, listener); },
    removeEventListener(type, listener) { if (listeners.get(type) === listener) listeners.delete(type); },
    setAttribute() {},
    prepend() {},
    focus() {},
    blur() {},
  };
}

test("el controlador de notas registra eventos y se desmonta sin errores", () => {
  const { controller } = createNotes();
  const api = {
    ytx: { panel: { setButtonIcon() {}, labelButton() {}, remove() {} } },
    state: {},
    core: obsidianCore,
    storageKey: "ytxSavedNotes",
    recordsKey: "ytxVideoRecords",
    settingsKey: "ytxObsidianSettings",
    videoId: () => "video-1",
    loadCurrent() {},
    loadVideoRecord() {},
    saveVideoFields() {},
    saveNote() {},
    updateNote() {},
    removeNote() {},
    cancelAutoSync() {},
  };
  const view = { renderDrawer() {}, cancelEditor() {}, resizeGeneralNote() {} };
  const organization = {
    renderTagChips() {}, renderFolderSelection() {}, showFeedback() {},
    renderTagCatalog() {}, renderFolderCatalog() {}, renderNoteEditorTagCatalog() {},
    refreshOrganizationCatalog() {}, addTags() {}, setFolder() {}, getFolder: () => "", cancelFeedback() {},
  };
  const controllerApi = controller.create(api, view, organization);
  const ui = Object.fromEntries([
    "panel", "notesWorkspace", "videoNoteHeader", "organizationHeader", "notesHeader", "generalClose",
    "organizationClose", "notesClose", "notesToggle", "generalToggle", "notesWorkspaceClose", "noteEditorCancel",
    "noteEditorSave", "noteEditorTags", "noteEditorTagsCatalog", "generalNote", "tagsInput", "tagsCatalog", "folder",
    "folderCatalog", "syncButton",
  ].map((key) => [key, fakeElement()]));

  const cleanup = controllerApi.attach(ui);

  assert.equal(typeof cleanup, "function");
  assert.equal(typeof ui.noteEditorTags.listeners.get("input"), "function");
  assert.equal(typeof ui.tagsInput.listeners.get("input"), "function");
  assert.equal(typeof ui.folder.listeners.get("input"), "function");
  assert.doesNotThrow(cleanup);
});

test("guarda una nota normalizada y la carga solo para el vídeo actual", async () => {
  const { notes, state, data } = createNotes("video-1", {
    ytxSavedNotes: [{ id: "other", videoId: "video-2", startMs: 8, text: "Otro vídeo" }],
  });

  const saved = await notes.save({ startMs: 1200, endMs: 900, text: "  Fragmento  ", note: "  Revisar  ", tags: [" #IA ", "ia"] });

  assert.equal(saved.videoId, "video-1");
  assert.equal(saved.startMs, 1200);
  assert.equal(saved.endMs, 1200);
  assert.equal(saved.text, "Fragmento");
  assert.equal(saved.note, "Revisar");
  assert.deepEqual(Array.from(saved.tags), ["IA"]);
  assert.deepEqual(state.savedNotes.map((item) => item.id), [saved.id]);
  assert.deepEqual(data.ytxSavedNotes.map((item) => item.videoId), ["video-2", "video-1"]);
  assert.deepEqual(Array.from(data.ytxVideoRecords["video-1"].timestampNotes, (item) => item.id), [saved.id]);
});

test("actualiza campos editables, conserva tags si no se envían y devuelve null para id inexistente", async () => {
  const original = { id: "note-1", videoId: "video-1", startMs: 500, endMs: 700, text: "Marcador", note: "Antes", tags: ["repasar"], type: "note" };
  const { notes, state } = createNotes("video-1", { ytxSavedNotes: [original] });
  await notes.loadCurrent();

  assert.equal(await notes.update("missing", { note: "x" }), null);
  const updated = await notes.update("note-1", { note: "  Después  " });

  assert.equal(updated.note, "Después");
  assert.deepEqual(Array.from(updated.tags), ["repasar"]);
  assert.equal(updated.startMs, 500);
  assert.equal(state.savedNotes[0].note, "Después");
});

test("elimina solo la nota solicitada y mantiene las notas de otros vídeos", async () => {
  const { notes, state, data } = createNotes("video-1", {
    ytxSavedNotes: [
      { id: "keep", videoId: "video-1", startMs: 100 },
      { id: "delete", videoId: "video-1", startMs: 200 },
      { id: "other", videoId: "video-2", startMs: 300 },
    ],
  });
  await notes.remove("delete");

  assert.deepEqual(data.ytxSavedNotes.map((item) => item.id), ["keep", "other"]);
  assert.deepEqual(state.savedNotes.map((item) => item.id), ["keep"]);
  assert.deepEqual(Array.from(data.ytxVideoRecords["video-1"].timestampNotes, (item) => item.id), ["keep"]);
});
