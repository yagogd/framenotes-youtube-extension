importScripts("obsidian/core.js", "obsidian/adapter.js");

const SETTINGS_KEY = "ytxObsidianSettings";
const RECORDS_KEY = "ytxVideoRecords";
const RETRY_ALARM = "ytxObsidianRetry";
const EXPORT_SETTING_KEYS = ["defaultFolder", "fileNameTemplate", "noteTemplate", "generalNoteTemplate", "timestampNoteTemplate", "includeSource", "includeVideoId", "includeChannel", "includeUrl", "includeNoteCreatedDate", "includeVideoPublishedDate", "includeGeneralNote", "includeTimestampNotes", "includeTags", "contentOrder"];

function storageGet(defaults) { return new Promise((resolve) => chrome.storage.local.get(defaults, resolve)); }
function configured(settings) { return Boolean(settings.enabled && settings.apiUrl && settings.apiToken); }
function resolvedSettings(raw = {}) {
  const settings = { ...YTXObsidianCore.DEFAULT_SETTINGS, ...raw };
  if (raw.contentSettingsVersion !== 2) {
    settings.includeGeneralNote = true;
    settings.includeTimestampNotes = true;
  }
  if (raw.contentOrderVersion !== 3) settings.contentOrder = YTXObsidianCore.DEFAULT_SETTINGS.contentOrder.slice();
  return settings;
}
function snapshotSettings(settings) {
  return Object.fromEntries(EXPORT_SETTING_KEYS.map((key) => [key, Array.isArray(settings[key]) ? settings[key].slice() : settings[key]]));
}
function recordSettings(record, current) { return { ...current, ...(record.obsidian?.exportSettings || {}) }; }

async function saveConflict(videoId, record, conflict) {
  const stored = await storageGet({ [RECORDS_KEY]: {} });
  const records = stored[RECORDS_KEY] || {};
  const latest = records[videoId] || record;
  const error = conflict.reason === "deleted"
    ? "La nota de Obsidian se elimin\u00f3 fuera de FrameNotes."
    : "La nota de Obsidian cambi\u00f3 fuera de FrameNotes.";
  records[videoId] = { ...latest, obsidian:{ ...(latest.obsidian || {}), status:"conflict", error, conflict } };
  await chrome.storage.local.set({ [RECORDS_KEY]:records });
  return { ok:false, conflict:true, ...conflict, error };
}

async function readRemoteNote(adapter, path) {
  const note = await adapter.readNote(path);
  return note === null ? null : { ...note, fingerprint:YTXObsidianCore.contentHash(note.content) };
}

async function conflictCopyPath(adapter, path) {
  const slash = path.lastIndexOf("/");
  const folder = slash >= 0 ? path.slice(0, slash + 1) : "";
  const filename = slash >= 0 ? path.slice(slash + 1) : path;
  const dot = filename.lastIndexOf(".");
  const stem = dot > 0 ? filename.slice(0, dot) : filename;
  const extension = dot > 0 ? filename.slice(dot) : ".md";
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  for (let index = 0; index < 100; index += 1) {
    const suffix = index ? ` ${index + 1}` : "";
    const candidate = `${folder}${stem} (FrameNotes conflicto ${timestamp}${suffix})${extension}`;
    if (await readRemoteNote(adapter, candidate) === null) return candidate;
  }
  throw new Error("No se encontr\u00f3 una ruta libre para la copia de conflicto");
}

async function writeConflictCopy(adapter, originalPath, content) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const path = await conflictCopyPath(adapter, originalPath);
    try {
      await adapter.updateNote(path, content, { createOnly:true });
      return path;
    } catch (error) {
      if (error.status !== 412) throw error;
    }
  }
  throw new Error("No se pudo crear una copia de conflicto en una ruta libre");
}

async function syncOne(videoId, approval = null, manual = false) {
  const stored = await storageGet({ [SETTINGS_KEY]: {}, [RECORDS_KEY]: {} });
  const currentSettings = resolvedSettings(stored[SETTINGS_KEY]);
  if (!configured(currentSettings)) throw new Error("La integraci\u00f3n con Obsidian no est\u00e1 configurada");
  const record = stored[RECORDS_KEY]?.[videoId];
  if (!record) throw new Error("No se encontraron datos locales del v\u00eddeo");
  if (record.obsidian?.status === "detached" && !manual && !approval) {
    return { ok:true, skipped:true, path:record.obsidian.detachedPath || "", status:"detached" };
  }
  const settings = recordSettings(record, currentSettings);
  const adapter = new ObsidianAdapter(currentSettings);
  const hasContent = YTXObsidianCore.hasNoteContent(record);
  const desiredPath = hasContent ? YTXObsidianCore.notePath(record, settings) : "";
  const previousPath = record.obsidian?.relocateFrom || "";
  const path = hasContent ? (record.obsidian?.path || (manual ? record.obsidian?.detachedPath : "") || desiredPath) : (record.obsidian?.path || "");
  const markdown = hasContent ? YTXObsidianCore.renderMarkdown(record, settings) : "";
  const fingerprint = hasContent ? YTXObsidianCore.contentHash(markdown) : "";
  const baseline = record.obsidian?.remoteFingerprint || record.obsidian?.fingerprint || "";
  const isApproved = (remotePath, remote) => remotePath === approval?.path && (remote?.fingerprint ?? null) === (approval?.remoteFingerprint ?? null);

  if (!hasContent) {
    const deletePath = record.obsidian?.path || record.obsidian?.relocateFrom || "";
    if (deletePath) {
      const remote = await readRemoteNote(adapter, deletePath);
      if (record.obsidian.status === "conflict-kept" && remote && !approval) {
        return saveConflict(videoId, record, { path:deletePath, remoteFingerprint:remote.fingerprint, localFingerprint:"", reason:"kept-in-obsidian", detectedAt:new Date().toISOString(), operation:"delete" });
      }
      const changed = remote && (!baseline || remote.fingerprint !== baseline);
      if (changed && !isApproved(deletePath, remote)) {
        return saveConflict(videoId, record, { path:deletePath, remoteFingerprint:remote.fingerprint, localFingerprint:"", reason:"externally-modified", detectedAt:new Date().toISOString(), operation:"delete" });
      }
      if (remote) {
        try { await adapter.removeNote(deletePath, { etag:remote.etag }); }
        catch (error) {
          if (error.status !== 412) throw error;
          const latestRemote = await readRemoteNote(adapter, deletePath);
          return saveConflict(videoId, record, { path:deletePath, remoteFingerprint:latestRemote?.fingerprint ?? null, localFingerprint:"", reason:latestRemote ? "externally-modified" : "deleted", detectedAt:new Date().toISOString(), operation:"delete" });
        }
      }
    }
    const records = stored[RECORDS_KEY] || {};
    records[videoId] = { ...record, obsidian:{ ...(record.obsidian || {}), status:"never", path:"", fingerprint:"", remoteFingerprint:"", error:"", conflict:null, relocateFrom:"" } };
    await chrome.storage.local.set({ [RECORDS_KEY]:records });
    return { ok:true, skipped:true, path:"", status:"never" };
  }

  let previousRemote = null;
  if (previousPath && previousPath !== path) {
    previousRemote = await readRemoteNote(adapter, previousPath);
    if (previousRemote && (!baseline || previousRemote.fingerprint !== baseline) && !isApproved(previousPath, previousRemote)) {
      return saveConflict(videoId, record, { path:previousPath, remoteFingerprint:previousRemote.fingerprint, localFingerprint:fingerprint, reason:"externally-modified", detectedAt:new Date().toISOString(), operation:"relocate" });
    }
  }

  const remote = await readRemoteNote(adapter, path);
  const staleRemote = remote && remote.fingerprint !== fingerprint && (!baseline || remote.fingerprint !== baseline);
  const deletedRemote = !remote && Boolean(baseline) && !(previousPath && previousPath !== path);
  const keptDiverges = record.obsidian?.status === "conflict-kept" && remote?.fingerprint !== fingerprint;
  if ((staleRemote || deletedRemote || keptDiverges) && !isApproved(path, remote)) {
    return saveConflict(videoId, record, { path, remoteFingerprint:remote?.fingerprint ?? null, localFingerprint:fingerprint, reason:remote ? "externally-modified" : "deleted", detectedAt:new Date().toISOString(), operation:"write" });
  }

  if (remote?.fingerprint !== fingerprint) {
    try { await adapter.updateNote(path, markdown, remote ? { etag:remote.etag } : { createOnly:true }); }
    catch (error) {
      if (error.status !== 412) throw error;
      const latestRemote = await readRemoteNote(adapter, path);
      return saveConflict(videoId, record, { path, remoteFingerprint:latestRemote?.fingerprint ?? null, localFingerprint:fingerprint, reason:latestRemote ? "externally-modified" : "deleted", detectedAt:new Date().toISOString(), operation:"write" });
    }
  }
  if (previousPath && previousPath !== path) {
    try { if (previousRemote) await adapter.removeNote(previousPath, { etag:previousRemote.etag }); }
    catch (error) {
      if (error.status !== 412) throw error;
      const latestRemote = await readRemoteNote(adapter, previousPath);
      return saveConflict(videoId, record, { path:previousPath, remoteFingerprint:latestRemote?.fingerprint ?? null, localFingerprint:fingerprint, reason:latestRemote ? "externally-modified" : "deleted", detectedAt:new Date().toISOString(), operation:"relocate" });
    }
  }

  const latestStored = await storageGet({ [RECORDS_KEY]: {} });
  const records = latestStored[RECORDS_KEY] || {};
  const latest = records[videoId] || record;
  const stillCurrent = YTXObsidianCore.contentFingerprint(latest, settings) === fingerprint;
  records[videoId] = { ...latest, obsidian:{ ...(latest.obsidian || {}), status:stillCurrent ? "synced" : "pending", path, fingerprint, remoteFingerprint:fingerprint, syncedAt:new Date().toISOString(), error:"", conflict:null, relocateFrom:"", detachedPath:"", exportSettings:latest.obsidian?.exportSettings || snapshotSettings(settings) } };
  await chrome.storage.local.set({ [RECORDS_KEY]: records });
  return { ok:true, path, status:records[videoId].obsidian.status };
}

async function resolveConflict(videoId, resolution, expectedPath, expectedRemoteFingerprint) {
  if (!["keep", "overwrite", "copy"].includes(resolution)) throw new Error("Resoluci\u00f3n de conflicto no v\u00e1lida");
  const stored = await storageGet({ [SETTINGS_KEY]: {}, [RECORDS_KEY]: {} });
  const currentSettings = resolvedSettings(stored[SETTINGS_KEY]);
  if (!configured(currentSettings)) throw new Error("La integraci\u00f3n con Obsidian no est\u00e1 configurada");
  const record = stored[RECORDS_KEY]?.[videoId];
  if (!record?.obsidian?.conflict) throw new Error("El conflicto ya no est\u00e1 disponible; vuelve a sincronizar");
  const adapter = new ObsidianAdapter(currentSettings);
  const remote = await readRemoteNote(adapter, expectedPath);
  const remoteFingerprint = remote?.fingerprint ?? null;
  if (record.obsidian.conflict.path !== expectedPath || remoteFingerprint !== (expectedRemoteFingerprint ?? null)) {
    return saveConflict(videoId, record, { path:expectedPath, remoteFingerprint, localFingerprint:record.obsidian.conflict.localFingerprint || "", reason:remote ? "externally-modified" : "deleted", detectedAt:new Date().toISOString(), operation:record.obsidian.conflict.operation || "write" });
  }

  if (resolution === "keep") {
    const records = stored[RECORDS_KEY] || {};
    const obsidian = { ...(record.obsidian || {}), status:"detached", path:"", fingerprint:"", remoteFingerprint:"", detachedPath:expectedPath, error:"Se conserv\u00f3 Obsidian y se desvincul\u00f3 la nota", conflict:null, relocateFrom:"" };
    records[videoId] = { ...record, obsidian };
    await chrome.storage.local.set({ [RECORDS_KEY]:records });
    return { ok:true, status:"detached", path:expectedPath };
  }

  const hasContent = YTXObsidianCore.hasNoteContent(record);
  const settings = recordSettings(record, currentSettings);
  if (resolution === "copy") {
    const content = hasContent ? YTXObsidianCore.renderMarkdown(record, settings) : (remote?.content || "");
    const copyPath = await writeConflictCopy(adapter, expectedPath, content);
    if (!hasContent && remote) {
      const latestRemote = await readRemoteNote(adapter, expectedPath);
      if ((latestRemote?.fingerprint ?? null) !== remoteFingerprint) {
        return saveConflict(videoId, record, { path:expectedPath, remoteFingerprint:latestRemote?.fingerprint ?? null, localFingerprint:"", reason:latestRemote ? "externally-modified" : "deleted", detectedAt:new Date().toISOString(), operation:"delete" });
      }
      try { await adapter.removeNote(expectedPath, { etag:remote.etag }); }
      catch (error) {
        if (error.status !== 412) throw error;
        const latestRemote = await readRemoteNote(adapter, expectedPath);
        return saveConflict(videoId, record, { path:expectedPath, remoteFingerprint:latestRemote?.fingerprint ?? null, localFingerprint:"", reason:latestRemote ? "externally-modified" : "deleted", detectedAt:new Date().toISOString(), operation:"delete" });
      }
    }
    const copyFingerprint = YTXObsidianCore.contentHash(content);
    const records = stored[RECORDS_KEY] || {};
    records[videoId] = { ...record, obsidian:{ ...(record.obsidian || {}), status:hasContent ? "synced" : "never", path:hasContent ? copyPath : "", fingerprint:hasContent ? copyFingerprint : "", remoteFingerprint:hasContent ? copyFingerprint : "", syncedAt:hasContent ? new Date().toISOString() : record.obsidian?.syncedAt || "", error:"", conflict:null, relocateFrom:"", detachedPath:"" } };
    await chrome.storage.local.set({ [RECORDS_KEY]:records });
    return { ok:true, status:records[videoId].obsidian.status, path:hasContent ? copyPath : "", copiedPath:copyPath };
  }

  return syncOne(videoId, { path:expectedPath, remoteFingerprint }, Boolean(record.obsidian?.detachedPath));
}

async function markPending(videoId, error) {
  const stored = await storageGet({ [RECORDS_KEY]: {} });
  const records = stored[RECORDS_KEY] || {};
  if (!records[videoId]) return;
  records[videoId] = { ...records[videoId], obsidian:{ ...(records[videoId].obsidian || {}), status:"pending", error:error.message || "Obsidian no está disponible", lastAttemptAt:new Date().toISOString() } };
  await chrome.storage.local.set({ [RECORDS_KEY]: records });
}

async function syncPending(force = false) {
  const stored = await storageGet({ [SETTINGS_KEY]: {}, [RECORDS_KEY]: {} });
  const settings = resolvedSettings(stored[SETTINGS_KEY]);
  if (!configured(settings)) return { synced:0, pending:0, conflicts:0 };
  let conflicts = Object.values(stored[RECORDS_KEY] || {}).filter((record) => ["conflict", "conflict-kept"].includes(record.obsidian?.status)).length;
  const existingConflicts = conflicts;
  const ids = Object.entries(stored[RECORDS_KEY] || {})
    .filter(([, record]) => {
      if (["conflict", "conflict-kept", "detached"].includes(record.obsidian?.status)) return false;
      const hasContent = YTXObsidianCore.hasNoteContent(record);
      if (!hasContent) return Boolean(record.obsidian?.path);
      const outputSettings = recordSettings(record, settings);
      return force || ["never", "pending", "error"].includes(record.obsidian?.status || "never") ||
        record.obsidian?.fingerprint !== YTXObsidianCore.contentFingerprint(record, outputSettings);
    })
    .map(([id]) => id);
  let synced = 0;
  for (const id of ids) {
    try {
      const result = await syncOne(id);
      if (result.ok) synced += 1;
      else if (result.conflict) conflicts += 1;
    }
    catch (error) { await markPending(id, error); break; }
  }
  return { synced, pending:ids.length - synced - (conflicts - existingConflicts), conflicts };
}

async function refreshAlarm() {
  const stored = await storageGet({ [SETTINGS_KEY]: {} });
  const settings = resolvedSettings(stored[SETTINGS_KEY]);
  if (configured(settings)) chrome.alarms.create(RETRY_ALARM, { delayInMinutes:1, periodInMinutes:1 });
  else chrome.alarms.clear(RETRY_ALARM);
}

async function preserveExistingFormats(change) {
  const oldSettings = resolvedSettings(change.oldValue);
  const stored = await storageGet({ [RECORDS_KEY]: {} });
  const records = stored[RECORDS_KEY] || {};
  Object.keys(records).forEach((id) => {
    const obsidian = records[id].obsidian || {};
    if (YTXObsidianCore.hasNoteContent(records[id]) && !obsidian.exportSettings) records[id] = { ...records[id], obsidian:{ ...obsidian, exportSettings:snapshotSettings(oldSettings) } };
  });
  await chrome.storage.local.set({ [RECORDS_KEY]: records });
}

chrome.runtime.onInstalled.addListener(() => { refreshAlarm(); syncPending(); });
chrome.runtime.onStartup.addListener(() => { refreshAlarm(); syncPending(); });
chrome.alarms.onAlarm.addListener((alarm) => { if (alarm.name === RETRY_ALARM) syncPending(); });
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes[SETTINGS_KEY]) return;
  preserveExistingFormats(changes[SETTINGS_KEY]).then(() => { refreshAlarm(); syncPending(); });
});
refreshAlarm();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !["YTX_OBSIDIAN_SYNC", "YTX_OBSIDIAN_SYNC_PENDING", "YTX_OBSIDIAN_RESOLVE", "YTX_OBSIDIAN_TEST", "YTX_OBSIDIAN_TAGS", "YTX_OBSIDIAN_CATALOG"].includes(message.type)) return false;
  (async () => {
    if (message.type === "YTX_OBSIDIAN_SYNC_PENDING") return syncPending(true);
    if (message.type === "YTX_OBSIDIAN_RESOLVE") return resolveConflict(message.videoId, message.resolution, message.path, message.remoteFingerprint);
    if (message.type === "YTX_OBSIDIAN_TAGS") {
      const stored = await storageGet({ [SETTINGS_KEY]: {} });
      const settings = resolvedSettings(stored[SETTINGS_KEY]);
      if (!configured(settings)) return { ok:false, tags:[], error:"Obsidian no está configurado" };
      const payload = await new ObsidianAdapter(settings).getTags();
      return { ok:true, tags:YTXObsidianCore.normalizeTagCatalog(payload) };
    }
    if (message.type === "YTX_OBSIDIAN_CATALOG") {
      const stored = await storageGet({ [SETTINGS_KEY]: {} });
      const settings = resolvedSettings(stored[SETTINGS_KEY]);
      if (!configured(settings)) return { ok:false, tags:[], folders:[], error:"Obsidian no está configurado" };
      const adapter = new ObsidianAdapter(settings);
      const [tagResult, folderResult] = await Promise.allSettled([adapter.getTags(), adapter.getFolders()]);
      if (tagResult.status === "rejected" && folderResult.status === "rejected") throw tagResult.reason;
      return {
        ok:true,
        tags:tagResult.status === "fulfilled" ? YTXObsidianCore.normalizeTagCatalog(tagResult.value) : [],
        folders:folderResult.status === "fulfilled" ? folderResult.value : [],
      };
    }
    if (message.type === "YTX_OBSIDIAN_TEST") {
      const stored = await storageGet({ [SETTINGS_KEY]: {} });
      const settings = resolvedSettings(stored[SETTINGS_KEY]);
      if (!settings.apiToken) throw new Error("Falta el token de Obsidian");
      await new ObsidianAdapter(settings).testConnection();
      return { ok:true };
    }
    try { return await syncOne(message.videoId, null, Boolean(message.manual)); }
    catch (error) { await markPending(message.videoId, error); return { ok:false, pending:true, error:error.message }; }
  })().then(sendResponse).catch((error) => sendResponse({ ok:false, error:error.message || "Error de sincronización" }));
  return true;
});
