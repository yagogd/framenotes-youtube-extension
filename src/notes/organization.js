(() => {
  "use strict";

  function create(api) {
    const { state } = api;
    let currentTags = [];
    let currentFolder = "";
    let availableTags = [];
    let availableFolders = [];
    let catalogRefreshedAt = 0;
    let feedbackTimer = 0;

    function renderTagChips() {
      const ui = state.ui;
      if (!ui?.tagsChips) return;
      ui.tagsChips.replaceChildren();
      currentTags.forEach((tag) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.textContent = `#${tag} ×`;
        chip.setAttribute("aria-label", `Eliminar tag ${tag}`);
        chip.addEventListener("click", () => {
          currentTags = currentTags.filter((item) => item !== tag);
          renderTagChips();
          api.saveVideoFields();
          showFeedback(`Tag #${tag} eliminado`);
        });
        ui.tagsChips.appendChild(chip);
      });
    }

    function renderFolderSelection() {
      const ui = state.ui;
      if (!ui?.folderSelection) return;
      ui.folderSelection.replaceChildren();
      if (!currentFolder) {
        const empty = document.createElement("span");
        empty.className = "ytx-video-note__folder-default";
        empty.textContent = "Se usará la carpeta predeterminada";
        ui.folderSelection.appendChild(empty);
        return;
      }
      const chip = document.createElement("button");
      chip.type = "button";
      chip.textContent = `${currentFolder} ×`;
      chip.setAttribute("aria-label", `Quitar carpeta ${currentFolder}`);
      chip.addEventListener("click", () => {
        currentFolder = "";
        renderFolderSelection();
        api.saveVideoFields();
        showFeedback("Se usará la carpeta predeterminada");
      });
      ui.folderSelection.appendChild(chip);
    }

    function showFeedback(message) {
      const feedback = state.ui?.organizationFeedback;
      if (!feedback) return;
      clearTimeout(feedbackTimer);
      feedback.textContent = `✓ ${message}`;
      feedback.classList.remove("ytx-video-note__feedback--visible");
      requestAnimationFrame(() => feedback.classList.add("ytx-video-note__feedback--visible"));
      feedbackTimer = setTimeout(() => feedback.classList.remove("ytx-video-note__feedback--visible"), 2200);
    }

    function catalogButton(label, onSelect) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.addEventListener("mousedown", (event) => event.preventDefault());
      button.addEventListener("click", onSelect);
      return button;
    }

    function renderCatalog(container, items, query, onSelect, createLabel) {
      const normalizedQuery = String(query || "").trim().toLocaleLowerCase();
      const matches = items.filter((item) => !normalizedQuery || item.toLocaleLowerCase().includes(normalizedQuery)).slice(0, 60);
      const children = matches.map((item) => catalogButton(item, () => onSelect(item)));
      if (normalizedQuery && !items.some((item) => item.toLocaleLowerCase() === normalizedQuery)) {
        children.unshift(catalogButton(createLabel(String(query).trim()), () => onSelect(String(query).trim())));
      }
      if (!children.length) {
        const empty = document.createElement("div");
        empty.className = "ytx-video-note__catalog-empty";
        empty.textContent = "No hay elementos disponibles.";
        children.push(empty);
      }
      container.replaceChildren(...children);
      container.hidden = false;
    }

    function renderTagCatalog() {
      const ui = state.ui;
      renderCatalog(ui.tagsCatalog, availableTags.filter((tag) => !currentTags.includes(tag)), ui.tagsInput.value, (tag) => {
        currentTags = api.core.normalizeTags([...currentTags, tag]);
        ui.tagsInput.value = "";
        ui.tagsCatalog.hidden = true;
        renderTagChips();
        api.saveVideoFields();
        showFeedback(`Tag #${tag.replace(/^#/, "")} añadido`);
      }, (tag) => `Crear tag #${tag.replace(/^#/, "")}`);
    }

    function renderFolderCatalog() {
      const ui = state.ui;
      renderCatalog(ui.folderCatalog, availableFolders, ui.folder.value, (folder) => {
        currentFolder = folder;
        ui.folder.value = "";
        ui.folderCatalog.hidden = true;
        renderFolderSelection();
        api.saveVideoFields();
        showFeedback(`Carpeta configurada: ${folder}`);
      }, (folder) => `Crear carpeta ${folder}`);
    }

    function renderNoteEditorTagCatalog() {
      const ui = state.ui;
      const parts = ui.noteEditorTags.value.split(",");
      const query = parts.pop()?.trim() || "";
      const selected = api.core.normalizeTags(parts);
      renderCatalog(ui.noteEditorTagsCatalog, availableTags.filter((tag) => !selected.includes(tag)), query, (tag) => {
        ui.noteEditorTags.value = [...selected, tag].join(", ") + ", ";
        ui.noteEditorTagsCatalog.hidden = true;
        ui.noteEditorTags.focus();
      }, (tag) => `Crear tag #${tag.replace(/^#/, "")}`);
    }

    function refreshOrganizationCatalog(force = false) {
      if (!force && Date.now() - catalogRefreshedAt < 15000) return;
      catalogRefreshedAt = Date.now();
      chrome.runtime.sendMessage({ type:"YTX_OBSIDIAN_CATALOG" }, (response) => {
        if (!response?.ok || !state.ui) return;
        availableTags = response.tags || [];
        availableFolders = response.folders || [];
        if (!state.ui.tagsCatalog.hidden) renderTagCatalog();
        if (!state.ui.folderCatalog.hidden) renderFolderCatalog();
        if (!state.ui.noteEditorTagsCatalog.hidden) renderNoteEditorTagCatalog();
      });
    }

    function applyVideoRecord(record, settings, view) {
      const ui = state.ui;
      if (!ui) return;
      if (document.activeElement !== ui.generalNote) {
        ui.generalNote.value = record.generalNote || "";
        view.resizeGeneralNote();
      }
      if (document.activeElement !== ui.folder) {
        currentFolder = record.folder || "";
        ui.folder.value = "";
        renderFolderSelection();
      }
      currentTags = api.core.normalizeTags(record.tags);
      renderTagChips();
      ui.syncStatus.textContent = view.statusText(record.obsidian?.status, settings.enabled && settings.apiUrl && settings.apiToken, record.obsidian?.error);
      ui.syncButton.disabled = !settings.enabled || !settings.apiUrl || !settings.apiToken;
    }

    function addTags(tags) { currentTags = api.core.normalizeTags([...currentTags, ...tags]); }
    function setFolder(folder) { currentFolder = folder; }
    function getFolder() { return currentFolder; }
    function getFields() { return { folder: currentFolder, tags: currentTags.slice() }; }
    function cancelFeedback() { clearTimeout(feedbackTimer); }
    return { renderTagChips, renderFolderSelection, showFeedback, renderTagCatalog, renderFolderCatalog, renderNoteEditorTagCatalog, refreshOrganizationCatalog, applyVideoRecord, addTags, setFolder, getFolder, getFields, cancelFeedback, getAvailableTags:() => availableTags.slice() };
  }

  globalThis.YTXNoteOrganization = { create };
})();
