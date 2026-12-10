(() => {
  "use strict";
  const ytx = globalThis.__YTX;
  const state = ytx.state;
  const noteStorage = globalThis.YTXNoteStorage;
  const noteManagement = globalThis.YTXNoteManagement.create({
    storage: noteStorage,
    getVideoId: videoId,
    getVideoMetadata: videoMetadata,
    normalizeTags: (tags) => YTXObsidianCore.normalizeTags(tags),
  });
  const STORAGE_KEY = "ytxSavedNotes";
  const RECORDS_KEY = "ytxVideoRecords";
  const SETTINGS_KEY = "ytxObsidianSettings";
  const EXPORT_SETTING_KEYS = ["defaultFolder", "fileNameTemplate", "noteTemplate", "generalNoteTemplate", "timestampNoteTemplate", "includeSource", "includeVideoId", "includeChannel", "includeUrl", "includeNoteCreatedDate", "includeVideoPublishedDate", "includeGeneralNote", "includeTimestampNotes", "includeTags", "contentOrder"];
  let autoSyncTimer = 0;
  let videoFieldsSaveChain = Promise.resolve();

  function videoId() {
    return new URL(location.href).searchParams.get("v") || "";
  }

  function videoMetadata() {
    const id = videoId();
    const heading = document.querySelector("h1.ytd-watch-metadata yt-formatted-string, h1.title yt-formatted-string");
    const directDate = document.querySelector('meta[itemprop="datePublished"], meta[itemprop="uploadDate"], meta[property="datePublished"], link[itemprop="uploadDate"]')?.getAttribute("content") || "";
    let embeddedDate = "";
    if (!directDate) {
      for (const script of document.scripts) {
        const match = script.textContent?.match(/"(?:publishDate|uploadDate|datePublished)"\s*:\s*"(\d{4}-\d{2}-\d{2})/);
        if (match) { embeddedDate = match[1]; break; }
      }
    }
    return {
      videoId: id,
      videoTitle: heading?.textContent?.trim() || document.title.replace(/\s*-\s*YouTube\s*$/, ""),
      videoUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`,
      channel: document.querySelector("#owner #channel-name a, ytd-video-owner-renderer #channel-name a")?.textContent?.trim() || "",
      videoPublishedAt: directDate || embeddedDate,
    };
  }

  const readStorage = (defaults) => noteStorage.read(defaults);

  async function ensureVideoRecord(patch = {}) {
    const metadata = videoMetadata();
    if (!metadata.videoId) return null;
    const stored = await readStorage({ [RECORDS_KEY]: {}, [SETTINGS_KEY]: {} });
    const records = stored[RECORDS_KEY] || {};
    const previous = records[metadata.videoId] || {};
    const settings = { ...YTXObsidianCore.DEFAULT_SETTINGS, ...(stored[SETTINGS_KEY] || {}) };
    const record = {
      generalNote: "", tags: [], folder: "", createdAt: new Date().toISOString(), obsidian: { status: "never", path: "", fingerprint: "", remoteFingerprint:"", error: "" },
      ...previous, ...metadata, ...patch,
      videoPublishedAt: metadata.videoPublishedAt || previous.videoPublishedAt || "",
      timestampNotes: state.savedNotes.slice(),
    };
    if (YTXObsidianCore.hasNoteContent(record) && !record.obsidian?.exportSettings) {
      record.obsidian = { ...record.obsidian, exportSettings:Object.fromEntries(EXPORT_SETTING_KEYS.map((key) => [key, Array.isArray(settings[key]) ? settings[key].slice() : settings[key]])) };
    }
    if (Object.prototype.hasOwnProperty.call(patch, "folder") && previous.folder !== record.folder && previous.obsidian?.path) {
      const keepConflict = ["conflict", "conflict-kept"].includes(record.obsidian?.status);
      record.obsidian = { ...record.obsidian, status:keepConflict ? record.obsidian.status : "pending", path:"", relocateFrom:previous.obsidian.path };
    }
    const renderSettings = { ...settings, ...(record.obsidian?.exportSettings || {}) };
    const fingerprint = YTXObsidianCore.contentFingerprint(record, renderSettings);
    if (record.obsidian?.fingerprint && record.obsidian.fingerprint !== fingerprint && !["conflict", "conflict-kept", "detached"].includes(record.obsidian?.status)) record.obsidian = { ...record.obsidian, status: "pending" };
    records[metadata.videoId] = record;
    await chrome.storage.local.set({ [RECORDS_KEY]: records });
    return { record, settings };
  }

  function scheduleAutoSync(result) {
    if (result?.settings?.enabled && result.settings.apiUrl && result.settings.apiToken && result.record.obsidian?.status !== "detached") {
      clearTimeout(autoSyncTimer);
      const scheduledVideoId = result.record.videoId;
      autoSyncTimer = setTimeout(() => chrome.runtime.sendMessage({ type: "YTX_OBSIDIAN_SYNC", videoId: scheduledVideoId }), 800);
    }
  }

  async function loadVideoRecord() {
    if (!state.ui || !videoId()) return;
    const stored = await readStorage({ [RECORDS_KEY]: {}, [SETTINGS_KEY]: {} });
    const record = stored[RECORDS_KEY]?.[videoId()] || (await ensureVideoRecord())?.record;
    const settings = { ...YTXObsidianCore.DEFAULT_SETTINGS, ...(stored[SETTINGS_KEY] || {}) };
    if (record) noteInterface.applyVideoRecord(record, settings);
    return record || null;
  }

  function saveVideoFields() {
    const ui = state.ui;
    const snapshot = {
      generalNote: ui.generalNote.value,
      ...noteInterface.getOrganizationFields(),
      updatedAt: new Date().toISOString(),
    };
    videoFieldsSaveChain = videoFieldsSaveChain.catch(() => {}).then(async () => {
      const result = await ensureVideoRecord(snapshot);
      scheduleAutoSync(result);
      if (state.ui && result?.record) {
        state.ui.syncStatus.textContent = noteInterface.statusText(result.record.obsidian?.status, result.settings?.enabled && result.settings?.apiUrl && result.settings?.apiToken, result.record.obsidian?.error);
      }
      return result;
    });
    return videoFieldsSaveChain;
  }

  async function loadCurrent() {
    state.savedNotes = await noteManagement.load();
    noteInterface.renderDrawer();
    noteInterface.refreshMarkers();
    ytx.playerControls?.refreshNoteMarkers();
    ytx.playerControls?.updateNotesButton();
    await ensureVideoRecord();
    return state.savedNotes;
  }

  async function save(draft) {
    const item = await noteManagement.save(draft);
    await loadCurrent();
    scheduleAutoSync(await ensureVideoRecord());
    return item;
  }

  async function update(id, draft) {
    const item = await noteManagement.update(id, draft);
    if (!item) return null;
    await loadCurrent();
    scheduleAutoSync(await ensureVideoRecord());
    return item;
  }

  async function remove(id) {
    await noteManagement.remove(id);
    await loadCurrent();
    scheduleAutoSync(await ensureVideoRecord());
  }

  const noteInterface = globalThis.YTXNoteInterface.create({
    ytx, state, core: YTXObsidianCore, storageKey: STORAGE_KEY, recordsKey: RECORDS_KEY, settingsKey: SETTINGS_KEY,
    videoId, loadCurrent, loadVideoRecord, saveVideoFields, saveNote: save, updateNote: update, removeNote: remove,
    cancelAutoSync: () => clearTimeout(autoSyncTimer),
  });
  ytx.notes = { attach: noteInterface.attach, loadCurrent, save, update, remove, createBlockActions: noteInterface.createBlockActions, refreshMarkers: noteInterface.refreshMarkers, getAvailableTags: noteInterface.getAvailableTags };
})();
