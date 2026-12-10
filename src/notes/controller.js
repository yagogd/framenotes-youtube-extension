(() => {
  "use strict";

  function create(api, view, organization) {
    const { ytx, state } = api;
    let activeConflictDialog = null;

    function showConflictDialog(conflict) {
      const ui = state.ui;
      if (!ui?.panel || !conflict?.path) return;
      const token = `${conflict.path}|${conflict.remoteFingerprint ?? "missing"}|${conflict.reason || "changed"}`;
      if (activeConflictDialog?.token === token) return;
      activeConflictDialog?.element.remove();

      const dialog = document.createElement("div");
      dialog.className = "ytx-notice ytx-confirm ytx-conflict";
      dialog.setAttribute("role", "alertdialog");
      dialog.setAttribute("aria-modal", "true");
      dialog.setAttribute("aria-label", "Conflicto de sincronización con Obsidian");
      const title = document.createElement("strong");
      title.className = "ytx-confirm__title";
      title.textContent = conflict.reason === "deleted" ? "La nota se eliminó en Obsidian" : "La nota cambió en Obsidian";
      const text = document.createElement("p");
      text.textContent = `FrameNotes detectó una versión diferente en “${conflict.path}”. Elige cómo resolverla.`;
      const actions = document.createElement("div");
      actions.className = "ytx-conflict__actions";
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        dialog.remove();
        if (activeConflictDialog?.element === dialog) activeConflictDialog = null;
      };
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "ytx-button ytx-confirm__cancel";
      cancel.textContent = "Ahora no";
      cancel.addEventListener("click", close);

      const choices = [
        ["keep", conflict.reason === "deleted" ? "Mantener la eliminación" : "Desvincular y conservar Obsidian", "ytx-button ytx-confirm__cancel"],
        ["overwrite", conflict.operation === "delete" ? "Eliminar desde FrameNotes" : "Sobrescribir con FrameNotes", "ytx-button ytx-confirm__delete"],
        ["copy", conflict.operation === "delete" ? "Guardar copia y eliminar original" : "Guardar ambas versiones por separado", "ytx-button ytx-confirm__cancel"],
      ];
      choices.forEach(([resolution, label, className]) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = className;
        button.textContent = label;
        button.addEventListener("click", () => {
          button.disabled = true;
          chrome.runtime.sendMessage({
            type:"YTX_OBSIDIAN_RESOLVE", videoId:api.videoId(), resolution,
            path:conflict.path, remoteFingerprint:conflict.remoteFingerprint ?? null,
          }, (response) => {
            if (response?.conflict) {
              close();
              showConflictDialog(response);
              return;
            }
            if (chrome.runtime.lastError || !response?.ok) {
              button.disabled = false;
              ui.syncStatus.textContent = `Obsidian: ${chrome.runtime.lastError?.message || response?.error || "no se pudo resolver el conflicto"}`;
              return;
            }
            close();
            ui.syncStatus.textContent = view.statusText(response.status, true, "");
          });
        });
        actions.appendChild(button);
      });
      actions.appendChild(cancel);
      dialog.append(title, text, actions);
      dialog.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        close();
      });
      ui.panel.appendChild(dialog);
      activeConflictDialog = { token, element:dialog };
      actions.firstElementChild?.focus();
    }

    function attach(ui) {
      let saveTimer = 0;
      const compactWorkspace = () => { ui.notesWorkspace.style.height = "auto"; };
      const removeNotesOnlyHostIfEmpty = () => {
        const anySectionOpen = ui.notesWorkspace.classList.contains("ytx-panel--notes-open") || ui.notesWorkspace.classList.contains("ytx-panel--general-open") || ui.notesWorkspace.classList.contains("ytx-panel--organization-open");
        const windowActive = ui.notesWorkspace.classList.contains("ytx-video-notes-window--active");
        if (!anySectionOpen && !windowActive && ui.panel.classList.contains("ytx-panel--notes-host-only")) ytx.panel.remove();
      };
      const makeChevron = () => {
        const chevron = document.createElement("span");
        chevron.className = "ytx-notes-section__chevron";
        chevron.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
        return chevron;
      };
      const chevrons = { general: makeChevron(), organization: makeChevron(), notes: makeChevron() };
      ui.videoNoteHeader.prepend(chevrons.general);
      ui.organizationHeader.prepend(chevrons.organization);
      ui.notesHeader.prepend(chevrons.notes);
      const updateChevrons = () => {
        const generalOpen = ui.notesWorkspace.classList.contains("ytx-panel--general-open");
        const organizationOpen = ui.notesWorkspace.classList.contains("ytx-panel--organization-open");
        const notesOpen = ui.notesWorkspace.classList.contains("ytx-panel--notes-open");
        chevrons.general.classList.toggle("ytx-notes-section__chevron--closed", !generalOpen);
        chevrons.organization.classList.toggle("ytx-notes-section__chevron--closed", !organizationOpen);
        chevrons.notes.classList.toggle("ytx-notes-section__chevron--closed", !notesOpen);
        ytx.panel.setButtonIcon(ui.generalClose, generalOpen ? "close" : "plus");
        ytx.panel.labelButton(ui.generalClose, generalOpen ? "Cerrar nota general" : "Ampliar nota general");
        ytx.panel.setButtonIcon(ui.organizationClose, organizationOpen ? "close" : "plus");
        ytx.panel.labelButton(ui.organizationClose, organizationOpen ? "Cerrar organización" : "Ampliar organización");
        ytx.panel.setButtonIcon(ui.notesClose, notesOpen ? "close" : "plus");
        ytx.panel.labelButton(ui.notesClose, notesOpen ? "Cerrar marcadores de este vídeo" : "Ampliar marcadores de este vídeo");
      };
      const toggleSection = (cls) => {
        const open = !ui.notesWorkspace.classList.contains(cls);
        ui.panel.classList.toggle(cls, open);
        ui.notesWorkspace.classList.toggle(cls, open);
        if (open) ui.notesWorkspace.classList.add("ytx-video-notes-window--active");
        if (open && (cls === "ytx-panel--general-open" || cls === "ytx-panel--organization-open")) organization.refreshOrganizationCatalog();
        if (cls === "ytx-panel--notes-open") {
          ui.notesToggle.setAttribute("aria-expanded", String(open));
          ytx.panel.labelButton(ui.notesToggle, open ? "Cerrar notas y favoritos de este vídeo" : "Mostrar notas y favoritos de este vídeo");
          view.renderDrawer();
        }
        if (cls === "ytx-panel--general-open") ui.generalToggle.setAttribute("aria-expanded", String(open));
        updateChevrons();
        compactWorkspace();
        removeNotesOnlyHostIfEmpty();
      };
      const setNotesOpen = (open) => {
        if (open) {
          ui.panel.classList.add("ytx-panel--general-open");
          ui.notesWorkspace.classList.add("ytx-panel--general-open");
          ui.notesWorkspace.classList.add("ytx-panel--organization-open");
          ui.generalToggle.setAttribute("aria-expanded", "true");
          organization.refreshOrganizationCatalog();
        } else {
          ui.panel.classList.remove("ytx-panel--general-open");
          ui.notesWorkspace.classList.remove("ytx-panel--general-open");
          ui.notesWorkspace.classList.remove("ytx-panel--organization-open");
          ui.generalToggle.setAttribute("aria-expanded", "false");
        }
        ui.panel.classList.toggle("ytx-panel--notes-open", open);
        ui.notesWorkspace.classList.toggle("ytx-panel--notes-open", open);
        if (open) ui.notesWorkspace.classList.add("ytx-video-notes-window--active");
        ui.notesToggle.setAttribute("aria-expanded", String(open));
        ytx.panel.labelButton(ui.notesToggle, open ? "Cerrar notas y favoritos de este vídeo" : "Mostrar notas y favoritos de este vídeo");
        compactWorkspace();
        view.renderDrawer();
        updateChevrons();
      };
      const setGeneralOpen = (open) => {
        if (open) {
          ui.panel.classList.remove("ytx-panel--notes-open");
          ui.notesWorkspace.classList.remove("ytx-panel--notes-open");
          ui.notesToggle.setAttribute("aria-expanded", "false");
        }
        ui.panel.classList.toggle("ytx-panel--general-open", open);
        ui.notesWorkspace.classList.toggle("ytx-panel--general-open", open);
        ui.panel.classList.toggle("ytx-panel--organization-open", open);
        ui.notesWorkspace.classList.toggle("ytx-panel--organization-open", open);
        if (open) ui.notesWorkspace.classList.add("ytx-video-notes-window--active");
        ui.generalToggle.setAttribute("aria-expanded", String(open));
        if (open) organization.refreshOrganizationCatalog();
        updateChevrons();
      };
      const onToggleNotes = () => setNotesOpen(!ui.panel.classList.contains("ytx-panel--notes-open"));
      const onCloseNotes = () => {
        const closing = ui.notesWorkspace.classList.contains("ytx-panel--notes-open");
        toggleSection("ytx-panel--notes-open");
        if (closing && !ui.panel.classList.contains("ytx-panel--notes-host-only")) ui.notesToggle.focus();
      };
      const onToggleGeneral = () => setGeneralOpen(!ui.panel.classList.contains("ytx-panel--general-open"));
      const onCloseGeneral = () => {
        const closing = ui.notesWorkspace.classList.contains("ytx-panel--general-open");
        toggleSection("ytx-panel--general-open");
        if (closing && !ui.panel.classList.contains("ytx-panel--notes-host-only")) ui.generalToggle.focus();
      };
      const onCloseOrganization = () => toggleSection("ytx-panel--organization-open");
      const onCloseWorkspace = () => {
        ui.panel.classList.remove("ytx-panel--notes-open", "ytx-panel--general-open");
        ui.notesWorkspace.classList.remove("ytx-panel--notes-open", "ytx-panel--general-open", "ytx-panel--organization-open");
        ui.notesWorkspace.classList.remove("ytx-video-notes-window--active");
        ui.notesToggle.setAttribute("aria-expanded", "false");
        ui.generalToggle.setAttribute("aria-expanded", "false");
        compactWorkspace();
        updateChevrons();
        removeNotesOnlyHostIfEmpty();
      };
      const onHeaderGeneralClick = (event) => { if (event.target.closest(".ytx-notes__close")) return; toggleSection("ytx-panel--general-open"); };
      const onHeaderOrganizationClick = (event) => { if (event.target.closest(".ytx-notes__close")) return; toggleSection("ytx-panel--organization-open"); };
      const onHeaderNotesClick = (event) => { if (event.target.closest(".ytx-notes__close")) return; toggleSection("ytx-panel--notes-open"); };
      const onCancel = () => {
        view.cancelEditor();
      };
      const onSave = async () => {
        if (!view.getDraft()) return;
        const fields = { note:ui.noteEditorInput.value, tags:api.core.normalizeTags(ui.noteEditorTags.value) };
        if (view.getDraft().editingId) await api.updateNote(view.getDraft().editingId, fields);
        else await api.saveNote({ ...view.getDraft(), ...fields });
        onCancel();
      };
      const onEditorKeyDown = (event) => {
        if (event.key !== "Escape" || !ui.notesWorkspace.classList.contains("ytx-panel--note-editor-open")) return;
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      };
      const onStorageChanged = (changes, area) => {
        if (area !== "local") return;
        if (changes[api.storageKey]) api.loadCurrent();
        if (changes[api.recordsKey] || changes[api.settingsKey]) {
          Promise.resolve(api.loadVideoRecord()).then((record) => {
            if (record?.obsidian?.status === "conflict") showConflictDialog(record.obsidian.conflict);
          });
        }
      };
      const queueFieldSave = () => { clearTimeout(saveTimer); saveTimer = setTimeout(api.saveVideoFields, 400); };
      const commitTags = () => {
        const additions = api.core.normalizeTags(ui.tagsInput.value);
        if (!additions.length) return;
        organization.addTags(additions);
        ui.tagsInput.value = "";
        organization.renderTagChips();
        organization.renderTagCatalog();
        api.saveVideoFields();
        organization.showFeedback(`${additions.length === 1 ? "Tag añadido" : "Tags añadidos"}`);
      };
      const onTagKeyDown = (event) => {
        event.stopPropagation();
        if (event.key !== "Enter" && event.key !== ",") return;
        event.preventDefault();
        commitTags();
      };
      const hideCatalog = (event) => { event.currentTarget.nextElementSibling.hidden = true; };
      const scrollCatalog = (event) => {
        const catalog = event.target instanceof Element ? event.target.closest(".ytx-video-note__catalog") : null;
        if (!catalog || !ui.notesWorkspace.contains(catalog) || catalog.hidden) return;
        if (catalog.scrollHeight <= catalog.clientHeight) return;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        const multiplier = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 18 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? catalog.clientHeight : 1;
        catalog.scrollTop += event.deltaY * multiplier;
      };
      const onTagFocus = () => { organization.renderTagCatalog(); organization.refreshOrganizationCatalog(); };
      const onFolderFocus = () => { organization.renderFolderCatalog(); organization.refreshOrganizationCatalog(); };
      const onNoteTagFocus = () => { organization.renderNoteEditorTagCatalog(); organization.refreshOrganizationCatalog(); };
      const onGeneralKeyDown = async (event) => {
        event.stopPropagation();
        if (event.key !== "Enter" || event.shiftKey) return;
        event.preventDefault();
        clearTimeout(saveTimer);
        await api.saveVideoFields();
        organization.showFeedback("Nota general guardada");
        ui.generalNote.blur();
      };
      const onGeneralInput = () => {
        view.resizeGeneralNote();
        queueFieldSave();
      };
      const onFolderKeyDown = (event) => {
        event.stopPropagation();
        if (event.key !== "Enter") return;
        event.preventDefault();
        const folder = ui.folder.value.trim();
        if (folder) organization.setFolder(folder);
        ui.folder.value = "";
        ui.folderCatalog.hidden = true;
        organization.renderFolderSelection();
        api.saveVideoFields();
        organization.showFeedback(organization.getFolder() ? `Carpeta configurada: ${organization.getFolder()}` : "Se usará la carpeta predeterminada");
      };
      const onSync = async () => {
        clearTimeout(saveTimer);
        await api.saveVideoFields();
        api.cancelAutoSync();
        ui.syncButton.disabled = true;
        ui.syncStatus.textContent = "Obsidian: guardando…";
        chrome.runtime.sendMessage({ type: "YTX_OBSIDIAN_SYNC", videoId: api.videoId(), manual:true }, (response) => {
          ui.syncButton.disabled = false;
          if (chrome.runtime.lastError) ui.syncStatus.textContent = `Obsidian: ${chrome.runtime.lastError.message}`;
          else if (response?.conflict) showConflictDialog(response);
          else ui.syncStatus.textContent = response?.ok ? "Obsidian: sincronizado" : `Obsidian: ${response?.error || "error"}`;
        });
      };
      ui.notesToggle.addEventListener("click", onToggleNotes);
      ui.generalToggle.addEventListener("click", onToggleGeneral);
      ui.generalClose.addEventListener("click", onCloseGeneral);
      ui.notesClose.addEventListener("click", onCloseNotes);
      ui.notesWorkspaceClose.addEventListener("click", onCloseWorkspace);
      ui.organizationClose.addEventListener("click", onCloseOrganization);
      ui.videoNoteHeader.addEventListener("click", onHeaderGeneralClick);
      ui.organizationHeader.addEventListener("click", onHeaderOrganizationClick);
      ui.notesHeader.addEventListener("click", onHeaderNotesClick);
      ui.noteEditorCancel.addEventListener("click", onCancel);
      ui.noteEditorSave.addEventListener("click", onSave);
      ui.noteEditorTags.addEventListener("focus", onNoteTagFocus);
      ui.noteEditorTags.addEventListener("input", organization.renderNoteEditorTagCatalog);
      ui.noteEditorTags.addEventListener("blur", hideCatalog);
      ui.notesWorkspace.addEventListener("keydown", onEditorKeyDown);
      const stopKey = (event) => event.stopPropagation();
      ui.generalNote.addEventListener("input", onGeneralInput);
      ui.generalNote.addEventListener("keydown", onGeneralKeyDown);
      ui.generalNote.addEventListener("keyup", stopKey);
      ui.generalNote.addEventListener("keypress", stopKey);
      ui.tagsInput.addEventListener("keydown", onTagKeyDown);
      ui.tagsInput.addEventListener("keyup", stopKey);
      ui.tagsInput.addEventListener("keypress", stopKey);
      ui.tagsInput.addEventListener("change", commitTags);
      ui.tagsInput.addEventListener("focus", onTagFocus);
      ui.tagsInput.addEventListener("click", onTagFocus);
      ui.tagsInput.addEventListener("input", organization.renderTagCatalog);
      ui.tagsInput.addEventListener("blur", hideCatalog);
      ui.folder.addEventListener("focus", onFolderFocus);
      ui.folder.addEventListener("click", onFolderFocus);
      ui.folder.addEventListener("input", organization.renderFolderCatalog);
      ui.folder.addEventListener("blur", hideCatalog);
      ui.folder.addEventListener("keydown", onFolderKeyDown);
      ui.folder.addEventListener("keyup", stopKey);
      ui.folder.addEventListener("keypress", stopKey);
      window.addEventListener("wheel", scrollCatalog, { capture:true, passive:false });
      [ui.folderCatalog, ui.tagsCatalog].forEach((catalog) => catalog.addEventListener("wheel", scrollCatalog, { capture:true, passive:false }));
      ui.syncButton.addEventListener("click", onSync);
      chrome.storage.onChanged.addListener(onStorageChanged);
      updateChevrons();
      api.loadCurrent();
      Promise.resolve(api.loadVideoRecord()).then((record) => {
        if (record?.obsidian?.status === "conflict") showConflictDialog(record.obsidian.conflict);
      });
      organization.refreshOrganizationCatalog();
      return () => {
        ui.notesToggle.removeEventListener("click", onToggleNotes);
        ui.generalToggle.removeEventListener("click", onToggleGeneral);
        ui.generalClose.removeEventListener("click", onCloseGeneral);
        ui.notesClose.removeEventListener("click", onCloseNotes);
        ui.notesWorkspaceClose.removeEventListener("click", onCloseWorkspace);
        ui.organizationClose.removeEventListener("click", onCloseOrganization);
        ui.videoNoteHeader.removeEventListener("click", onHeaderGeneralClick);
        ui.organizationHeader.removeEventListener("click", onHeaderOrganizationClick);
        ui.notesHeader.removeEventListener("click", onHeaderNotesClick);
        ui.noteEditorCancel.removeEventListener("click", onCancel);
        ui.noteEditorSave.removeEventListener("click", onSave);
        ui.noteEditorTags.removeEventListener("focus", onNoteTagFocus);
        ui.noteEditorTags.removeEventListener("input", organization.renderNoteEditorTagCatalog);
        ui.noteEditorTags.removeEventListener("blur", hideCatalog);
        ui.notesWorkspace.removeEventListener("keydown", onEditorKeyDown);
        ui.generalNote.removeEventListener("input", onGeneralInput);
        ui.generalNote.removeEventListener("keydown", onGeneralKeyDown);
        ui.generalNote.removeEventListener("keyup", stopKey);
        ui.generalNote.removeEventListener("keypress", stopKey);
        ui.tagsInput.removeEventListener("keydown", onTagKeyDown);
        ui.tagsInput.removeEventListener("keyup", stopKey);
        ui.tagsInput.removeEventListener("keypress", stopKey);
        ui.tagsInput.removeEventListener("change", commitTags);
        ui.tagsInput.removeEventListener("focus", onTagFocus);
        ui.tagsInput.removeEventListener("click", onTagFocus);
        ui.tagsInput.removeEventListener("input", organization.renderTagCatalog);
        ui.tagsInput.removeEventListener("blur", hideCatalog);
        ui.folder.removeEventListener("focus", onFolderFocus);
        ui.folder.removeEventListener("click", onFolderFocus);
        ui.folder.removeEventListener("input", organization.renderFolderCatalog);
        ui.folder.removeEventListener("blur", hideCatalog);
        ui.folder.removeEventListener("keydown", onFolderKeyDown);
        ui.folder.removeEventListener("keyup", stopKey);
        ui.folder.removeEventListener("keypress", stopKey);
        window.removeEventListener("wheel", scrollCatalog, true);
        [ui.folderCatalog, ui.tagsCatalog].forEach((catalog) => catalog.removeEventListener("wheel", scrollCatalog, true));
        ui.syncButton.removeEventListener("click", onSync);
        clearTimeout(saveTimer);
        api.cancelAutoSync();
        organization.cancelFeedback();
        activeConflictDialog?.element.remove();
        activeConflictDialog = null;
        chrome.storage.onChanged.removeListener(onStorageChanged);
      };
    }

    return { attach };
  }

  globalThis.YTXNoteController = { create };
})();
