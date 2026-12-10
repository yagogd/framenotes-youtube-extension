(() => {
  "use strict";

  const STORAGE_KEY = "ytxSavedNotes";

  function readAll() {
    return new Promise((resolve) => {
      chrome.storage.local.get({ [STORAGE_KEY]: [] }, (stored) => {
        resolve(Array.isArray(stored[STORAGE_KEY]) ? stored[STORAGE_KEY] : []);
      });
    });
  }

  async function writeAll(items) {
    await chrome.storage.local.set({ [STORAGE_KEY]: items });
  }

  function read(defaults) {
    return new Promise((resolve) => chrome.storage.local.get(defaults, resolve));
  }

  globalThis.YTXNoteStorage = { readAll, writeAll, read };
})();
