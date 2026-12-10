(() => {
  "use strict";

  function create({ storage, getVideoId, getVideoMetadata, normalizeTags }) {
    async function load() {
      const all = await storage.readAll();
      return all.filter((item) => item.videoId === getVideoId());
    }

    async function save(draft) {
      const all = await storage.readAll();
      const startMs = Number(draft.startMs) || 0;
      const item = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        ...getVideoMetadata(),
        type: draft.type || "note",
        startMs: Math.max(0, startMs),
        endMs: Math.max(Number(draft.endMs) || 0, startMs),
        text: String(draft.text || "").trim(),
        note: String(draft.note || "").trim(),
        tags: normalizeTags(draft.tags),
        createdAt: new Date().toISOString(),
      };
      all.push(item);
      await storage.writeAll(all);
      return item;
    }

    async function update(id, draft) {
      const all = await storage.readAll();
      const index = all.findIndex((item) => item.id === id);
      if (index === -1) return null;
      all[index] = {
        ...all[index],
        note: String(draft.note || "").trim(),
        tags: normalizeTags(draft.tags ?? all[index].tags),
        updatedAt: new Date().toISOString(),
      };
      await storage.writeAll(all);
      return all[index];
    }

    async function remove(id) {
      const all = await storage.readAll();
      await storage.writeAll(all.filter((item) => item.id !== id));
    }

    return { load, save, update, remove };
  }

  globalThis.YTXNoteManagement = { create };
})();
