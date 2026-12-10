(() => {
  "use strict";

  function create(api) {
    const { state, ytx } = api;
    let editorDraft = null;
    let editorReturnFocus = null;

    function resizeGeneralNote() {
      const textarea = state.ui?.generalNote;
      if (!textarea) return;
      textarea.style.height = "auto";
      textarea.style.height = `${Math.max(70, textarea.scrollHeight)}px`;
    }

    function statusText(status, configured, error) {
      if (!configured) return "Obsidian: no configurado";
      return ({ never: "Obsidian: listo", pending: "Obsidian: cambios sin guardar", synced: "Obsidian: sincronizado", detached: "Obsidian: desvinculado; pulsa Sincronizar para volver a vincular", conflict: "Obsidian: detecté cambios externos", "conflict-kept": "Obsidian: se conservó la versión externa", error: `Obsidian: ${error || "error"}` })[status] || "Obsidian: listo";
    }

    function jumpTo(startMs) {
      const video = document.querySelector("video");
      if (video) video.currentTime = startMs / 1000;
    }

    function selectedTextInside(row, fallback) {
      const selection = window.getSelection();
      return selection && !selection.isCollapsed && row.contains(selection.anchorNode)
        ? selection.toString().replace(/\s+/g, " ").trim()
        : fallback;
    }

    function openEditor(draft) {
      const ui = state.ui;
      if (!ui) return;
      editorDraft = draft;
      editorReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      ui.noteEditorTime.textContent = ytx.formatTime(draft.startMs);
      ui.noteEditorText.textContent = draft.text || "Marcador sin texto";
      ui.noteEditorInput.value = draft.note || "";
      ui.noteEditorTags.value = (draft.tags || []).join(", ");
      ui.notesWorkspace.classList.add("ytx-panel--note-editor-open");
      ui.noteEditorInput.focus();
    }

    function cancelEditor() {
      editorDraft = null;
      state.ui?.notesWorkspace.classList.remove("ytx-panel--note-editor-open");
      editorReturnFocus?.focus();
      editorReturnFocus = null;
    }

    function renderDrawer() {
      const ui = state.ui;
      if (!ui?.notesList) return;
      ui.notesList.replaceChildren();
      if (!state.savedNotes.length) {
        const empty = document.createElement("p");
        empty.className = "ytx-notes__empty";
        empty.textContent = "Todavía no hay marcadores en este vídeo.";
        ui.notesList.appendChild(empty);
        return;
      }

      state.savedNotes
        .slice()
        .sort((a, b) => a.startMs - b.startMs)
        .forEach((item) => {
          const row = document.createElement("div");
          row.className = `ytx-note-item ytx-note-item--${item.type === "favorite" ? "favorite" : "note"}`;
          row.dataset.noteId = item.id;
          const jump = document.createElement("button");
          jump.className = "ytx-note-item__jump";
          jump.textContent = ytx.formatTime(item.startMs);
          jump.addEventListener("click", () => jumpTo(item.startMs));
          const body = document.createElement("div");
          body.className = "ytx-note-item__body";
          const text = document.createElement("div");
          text.className = "ytx-note-item__text";
          text.textContent = item.text || globalThis.YTXI18n?.t("Momento guardado") || "Momento guardado";
          body.appendChild(text);
          if (item.note) {
            const note = document.createElement("div");
            note.className = "ytx-note-item__note";
            note.textContent = item.note;
            body.appendChild(note);
          }
          if (item.tags?.length) {
            const tags = document.createElement("div");
            tags.className = "ytx-note-item__tags";
            item.tags.forEach((tag) => {
              const chip = document.createElement("span");
              chip.textContent = `#${tag}`;
              tags.appendChild(chip);
            });
            body.appendChild(tags);
          }
          const deleteButton = document.createElement("button");
          deleteButton.className = "ytx-note-item__delete";
          ytx.panel.setButtonIcon(deleteButton, "trash");
          ytx.panel.labelButton(deleteButton, "Eliminar nota");
          deleteButton.addEventListener("click", async () => {
            const confirmed = await ytx.panel.confirmAction("¿Quieres eliminar esta nota? Esta acción no se puede deshacer.");
            if (confirmed) api.removeNote(item.id);
          });
          const editButton = document.createElement("button");
          editButton.className = "ytx-note-item__edit";
          ytx.panel.setButtonIcon(editButton, "edit");
          ytx.panel.labelButton(editButton, "Editar nota");
          editButton.addEventListener("click", () => openEditor({ ...item, editingId: item.id }));
          const actions = document.createElement("div");
          actions.className = "ytx-note-item__actions";
          actions.append(editButton, deleteButton);
          row.append(jump, body, actions);
          ui.notesList.appendChild(row);
        });
    }

    function refreshMarkers() {
      const content = state.ui?.content;
      if (!content) return;
      content.querySelectorAll("[data-block-index]").forEach((row) => {
        const block = state.displayBlocks[Number(row.dataset.blockIndex)];
        const saved = block && state.savedNotes.some((item) => Math.abs(item.startMs - block.startMs) < 500);
        row.classList.toggle("ytx-transcript-row--saved", Boolean(saved));
        const favorite = row.querySelector(".ytx-row-action--favorite");
        if (favorite) {
          favorite.setAttribute("aria-pressed", String(Boolean(saved)));
          ytx.panel.labelButton(favorite, saved ? "Quitar de favoritos" : "Guardar en favoritos");
        }
      });
    }

    function createBlockActions(block, row) {
      const actions = document.createElement("div");
      actions.className = "ytx-row-actions";
      const copy = document.createElement("button");
      copy.className = "ytx-row-action";
      ytx.panel.setButtonIcon(copy, "copy");
      ytx.panel.labelButton(copy, "Copiar fragmento");
      copy.addEventListener("click", () => navigator.clipboard.writeText(selectedTextInside(row, block.text)));

      const favorite = document.createElement("button");
      favorite.className = "ytx-row-action ytx-row-action--favorite";
      ytx.panel.setButtonIcon(favorite, "star");
      ytx.panel.labelButton(favorite, "Guardar en favoritos");
      favorite.setAttribute("aria-pressed", "false");
      favorite.addEventListener("click", () => {
        const existing = state.savedNotes.find((item) => Math.abs(item.startMs - block.startMs) < 500);
        if (existing) api.removeNote(existing.id);
        else api.saveNote({ ...block, type: "favorite", note: "" });
      });

      const note = document.createElement("button");
      note.className = "ytx-row-action";
      ytx.panel.setButtonIcon(note, "edit");
      ytx.panel.labelButton(note, "Añadir nota");
      note.addEventListener("click", () => openEditor({
        ...block,
        type: "note",
        text: selectedTextInside(row, block.text),
        note: "",
      }));
      actions.append(copy, favorite, note);
      return actions;
    }

    return { resizeGeneralNote, statusText, openEditor, cancelEditor, getDraft:() => editorDraft, renderDrawer, refreshMarkers, createBlockActions };
  }

  globalThis.YTXNoteView = { create };
})();
