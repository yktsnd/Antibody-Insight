"use strict";

(() => {
  let draft = null;
  let result = null;
  let libraryParts = [];
  let rendering = false;
  let previewTicket = 0;

  function candidates() {
    const select = by("designCandidate"), previous = select.value;
    select.replaceChildren(opt("Choose a Project candidate", ""));
    for (const candidate of project?.candidates || []) select.append(opt(candidate.label, candidate.id));
    if ([...select.options].some(option => option.value === previous)) select.value = previous;
  }

  function sources() {
    const select = by("designBase"), previous = select.value;
    select.replaceChildren(opt("Choose a Project or Library sequence", ""));
    for (const component of project?.components || []) {
      const candidate = project.candidates.find(row => row.id === component.candidate);
      select.append(opt("Project / " + (candidate?.label || "") + " / " + component.label + " · " + component.kind, component.id));
    }
    for (const part of libraryParts) select.append(opt("Library / " + part.category + " / " + part.label + " · " + part.kind, "library:" + part.id));
    if ([...select.options].some(option => option.value === previous)) select.value = previous;
    const kind = draft?.base?.kind;
    const parts = by("designLibraryPart"), selected = parts.value;
    parts.replaceChildren(opt("Choose a same-type part", ""));
    for (const part of libraryParts.filter(row => !kind || row.kind === kind))
      parts.append(opt(part.category + " / " + part.label + " · " + part.kind, part.id));
    if ([...parts.options].some(option => option.value === selected)) parts.value = selected;
    candidates();
  }

  function persistDraft() {
    if (!view) return;
    if (draft) {
      draft.intent = by("designIntent").value;
      draft.name = by("designName").value;
      draft.candidate = by("designCandidate").value;
    }
    view.designDraft = draft ? {
      base: draft.base, operations: draft.operations, redoOperations: draft.redoOperations || [],
      intent: by("designIntent").value,
      name: by("designName").value, candidate: by("designCandidate").value,
      committedComponent: draft.committedComponent || null,
    } : null;
    save().catch(report);
  }

  function sequenceText(sequence) {
    const rows = [];
    for (let start = 0; start < sequence.length; start += 60) {
      const grouped = sequence.slice(start, start + 60).match(/.{1,10}/g)?.join(" ") || "";
      rows.push(String(start + 1).padStart(7, " ") + "  " + grouped);
    }
    return rows.join("\n");
  }

  function renderLedger() {
    const box = by("designLedger"); box.replaceChildren();
    if (!draft?.operations?.length) {
      box.append(node("small", "No sequence changes yet."));
      return;
    }
    const table = node("table"), head = node("tr");
    for (const title of ["#", "Operation", "Position", "Change", "Reason / source"]) head.append(node("th", title));
    const thead = node("thead"); thead.append(head); table.append(thead);
    const body = node("tbody");
    for (const [index, operation] of draft.operations.entries()) {
      const row = node("tr"), source = operation.source
        ? operation.source.label + " · SHA-256 " + operation.source.source_hash : operation.reason || "—";
      for (const value of [String(index + 1), operation.type, operation.start === operation.end
        ? String(operation.start) : operation.start + "–" + operation.end]) row.append(node("td", value));
      const change = node("td"), before = node("span", operation.before || "∅"), after = node("span", operation.after || "∅");
      before.className = "design-diff-before"; after.className = "design-diff-after";
      change.append(before, document.createTextNode(" → "), after); row.append(change, node("td", source));
      if (operation.source && operation.reason) row.cells[4].textContent += " · " + operation.reason;
      body.append(row);
    }
    table.append(body); box.append(table);
  }

  function renderResult() {
    by("designBaseSequence").textContent = draft ? sequenceText(draft.base.seq) : "";
    by("designFinalSequence").textContent = result ? sequenceText(result.sequence) : "";
    const qc = by("designQC"); qc.replaceChildren();
    if (draft && result) {
      const before = draft.base.seq.length, after = result.length;
      const delta = after - before;
      const facts = [[draft.base.kind, "Molecule"], [before + " → " + after, "Length · " + (draft.base.kind === "DNA" ? "nt" : "aa")],
        [delta === 0 ? "0" : (delta > 0 ? "+" : "") + delta, "Length change"],
        [draft.operations.length, "Edits"]];
      if (draft.base.kind === "DNA") facts.push([
        result.gc_percent == null ? "—" : result.gc_percent.toFixed(1) + "%", "Whole sequence GC"]);
      for (const [value, label] of facts) {
        const card = node("div"); card.append(node("strong", String(value)), node("small", label)); qc.append(card);
      }
      const cds = result.cds || [];
      by("designTranslations").hidden = draft.base.kind !== "DNA" || cds.length === 0;
      const rows = [];
      for (const item of cds) {
        const row = node("p", item.label + " · " + (item.issue || item.translation || "Translation unavailable"));
        if (item.issue) row.classList.add("design-warning");
        rows.push(row);
        for (const mature of item.mature || []) rows.push(node("p", mature.label + " · residues " +
          mature.start + "–" + mature.end + " · " + mature.translation));
      }
      by("designTranslationRows").replaceChildren(...rows);
      renderValidation();
      by("designReferenceNotice").hidden = !(draft.base.structures?.length);
    } else {
      by("designTranslations").hidden = true;
      by("designWarnings").hidden = true;
      by("designReferenceNotice").hidden = true;
    }
    renderLedger();
  }

  function renderValidation() {
    const box = by("designWarnings"); box.replaceChildren();
    const notes = [];
    if (draft.base.kind === "DNA") {
      if (!result.cds?.length) notes.push(["warning", "No annotated CDS is available. Translation and reading-frame checks cannot be assessed."]);
      for (const cds of result.cds || []) if (cds.issue)
        notes.push(["warning", cds.label + " · " + cds.issue]);
      for (const warning of result.frameshift_warnings || [])
        notes.push(["warning", warning.label + " · operation " + warning.operation + " · " + warning.message]);
      for (const warning of result.annotation_warnings || [])
        notes.push(["warning", warning.label + " · operation " + warning.operation + " · " + warning.message]);
      if (draft.candidate) {
        if (result.aa_matches?.length) {
          for (const match of result.aa_matches) notes.push(["match", "Exact translation match in " +
            result.aa_candidate + " / " + match.component + " · " + match.product + " · " + match.length + " aa"]);
        } else if (result.aa_component_count) {
          notes.push(["info", "No exact translated sequence match among " + result.aa_component_count +
            " registered AA component(s) in " + result.aa_candidate + ". No pairing is inferred."]);
        } else {
          notes.push(["info", "No registered AA component is available in the selected candidate for an exact translation check."]);
        }
      } else if (draft.operations.length) {
        notes.push(["info", "Choose the target candidate to compare annotated translations with its registered AA sequences."]);
      }
    }
    if (result.duplicate_count) {
      const labels = (result.duplicates || []).map(row => row.candidate + " / " + row.label);
      const extra = result.duplicate_count > labels.length ? " · additional matches not shown" : "";
      notes.push(["warning", "Exact Project sequence duplicate" + (result.duplicate_count === 1 ? "" : "s") +
        ": " + labels.join("; ") + extra + "."]);
    }
    box.hidden = notes.length === 0;
    box.replaceChildren(...notes.map(([kind, message]) => {
      const row = node("p", message); row.className = "design-validation-" + kind; return row;
    }));
  }

  function render() {
    rendering = true;
    by("designEmpty").hidden = Boolean(draft);
    by("designForm").hidden = !draft;
    by("designBase").disabled = Boolean(draft);
    by("loadDesignBase").disabled = Boolean(draft) || !by("designBase").value;
    if (draft) {
      by("designBaseTitle").textContent = draft.base.candidate_label
        ? draft.base.candidate_label + " / " + draft.base.label : draft.base.label;
      by("designBaseSource").textContent = draft.base.dataset + " · " + draft.base.kind + " · " + draft.base.filename +
        " · SHA-256 " + draft.base.hash;
      by("designBaseStructure").hidden = draft.base.dataset !== "Project" || !draft.base.structures?.length;
      if (document.activeElement !== by("designIntent")) by("designIntent").value = draft.intent || "";
      if (document.activeElement !== by("designName")) by("designName").value = draft.name || draft.base.label + " design";
      if (document.activeElement !== by("designCandidate")) by("designCandidate").value = draft.candidate || "";
      by("designCandidate").disabled = draft.committedComponent != null;
      by("designName").disabled = draft.committedComponent != null;
      by("designIntent").disabled = draft.committedComponent != null;
      by("designOperation").disabled = draft.committedComponent != null;
      by("designStart").disabled = draft.committedComponent != null;
      by("designEnd").disabled = draft.committedComponent != null || by("designOperation").value === "insert";
      by("designValue").disabled = draft.committedComponent != null || by("designOperation").value === "delete";
      by("designReason").disabled = draft.committedComponent != null;
      by("applyDesignEdit").disabled = draft.committedComponent != null;
      by("undoDesignEdit").disabled = draft.committedComponent != null || !draft.operations.length;
      by("redoDesignEdit").disabled = draft.committedComponent != null || !draft.redoOperations?.length;
      by("resetDesignEdits").disabled = draft.committedComponent != null || !draft.operations.length;
      by("designLibraryPart").disabled = draft.committedComponent != null || !libraryParts.some(part => part.kind === draft.base.kind);
      by("designLibraryPosition").disabled = draft.committedComponent != null;
      by("insertLibraryPart").disabled = draft.committedComponent != null || !by("designLibraryPart").value;
      by("replaceLibraryPart").disabled = draft.committedComponent != null || !by("designLibraryPart").value;
      renderResult();
      by("designExport").disabled = !draft.operations.length;
      by("designAdd").disabled = !draft.operations.length || !by("designCandidate").value ||
        !by("designName").value.trim() || !by("designIntent").value.trim() || Boolean(draft.committedComponent);
      by("compareDesignBase").disabled = !draft.committedComponent;
    } else {
      by("designBaseTitle").textContent = "";
      by("designBaseSource").textContent = "";
      by("designCandidate").disabled = !project?.candidates.length;
      by("designCandidate").value = "";
      by("redoDesignEdit").disabled = true;
      by("designExport").disabled = true;
      by("designAdd").disabled = true;
      by("compareDesignBase").disabled = true;
      renderResult();
    }
    rendering = false;
  }

  async function preview() {
    if (!draft) return;
    const ticket = ++previewTicket;
    const candidate = by("designCandidate").value || null;
    const calculated = await api().design_preview(project.session, draft.base, draft.operations, candidate);
    if (ticket !== previewTicket) return;
    result = calculated;
    render();
  }

  async function setOperations(operations, redoOperations=[]) {
    const ticket = ++previewTicket;
    const calculated = await api().design_preview(project.session, draft.base, operations,
      by("designCandidate").value || null);
    if (ticket !== previewTicket) return;
    draft.operations = calculated.operations;
    draft.redoOperations = redoOperations;
    result = calculated;
    draft.committedComponent = null;
    draft.intent = by("designIntent").value;
    draft.name = by("designName").value;
    draft.candidate = by("designCandidate").value;
    view.designDraft = {base: draft.base, operations: draft.operations, redoOperations: draft.redoOperations,
      intent: by("designIntent").value,
      name: by("designName").value, candidate: by("designCandidate").value};
    await save();
    render();
  }

  async function startFromSelection() {
    if (!project) return;
    try {
      const sourceId = by("designBase").value;
      if (!sourceId) return;
      const base = await api().design_source(project.session, sourceId);
      draft = {base, operations: [], redoOperations: [], intent: "", name: base.label + " design", candidate: ""};
      sources();
      result = await api().design_preview(project.session, base, []);
      view.designDraft = {base, operations: [], redoOperations: [], intent: "", name: draft.name, candidate: ""};
      await save();
      render();
    } catch (error) { report(error); }
  }

  function operationChanged() {
    const type = by("designOperation").value;
    by("designEnd").disabled = type === "insert" || Boolean(draft?.committedComponent);
    by("designValueLabel").hidden = type === "delete";
    by("designValueLabel").firstChild.textContent = type === "insert" ? "Inserted sequence" : "Replacement sequence";
  }

  async function applyEdit() {
    if (!draft || draft.committedComponent) return;
    const type = by("designOperation").value, start = Number(by("designStart").value);
    const end = type === "insert" ? start - 1 : Number(by("designEnd").value);
    const operation = {type, start, end, value: type === "delete" ? "" : by("designValue").value,
      reason: by("designReason").value};
    try {
      await setOperations([...draft.operations, operation]);
      by("designReason").value = "";
      if (type !== "delete") by("designValue").value = "";
      msg("Design change applied and saved in the Project view state.");
    } catch (error) { report(error); }
  }

  async function insertLibraryPart() {
    if (!draft || draft.committedComponent) return;
    const id = by("designLibraryPart").value;
    const part = libraryParts.find(row => row.id === id);
    if (!part) return;
    try {
      const detail = await api().library_part(id);
      const start = Number(by("designLibraryPosition").value);
      by("designOperation").value = "insert"; by("designStart").value = String(start); operationChanged();
      await setOperations([...draft.operations, {type: "insert", start, end: start - 1,
        value: detail.seq, reason: "Inserted from local Library", source: {
          id: detail.id, label: detail.label, category: detail.category, source_hash: detail.source_hash,
        }}]);
      msg("Library part inserted with its source hash recorded.");
    } catch (error) { report(error); }
  }

  async function replaceWithLibraryPart() {
    if (!draft || draft.committedComponent) return;
    const id = by("designLibraryPart").value;
    const part = libraryParts.find(row => row.id === id);
    if (!part) return;
    try {
      const detail = await api().library_part(id);
      const start = Number(by("designStart").value), end = Number(by("designEnd").value);
      by("designOperation").value = "replace"; operationChanged();
      await setOperations([...draft.operations, {type: "replace", start, end, value: detail.seq,
        reason: "Replaced with a Library part", source: {
          id: detail.id, label: detail.label, category: detail.category, source_hash: detail.source_hash,
        }}]);
      msg("Selected range replaced with a same-type Library part; its source hash is recorded.");
    } catch (error) { report(error); }
  }

  async function removeLast() {
    if (!draft?.operations.length || draft.committedComponent) return;
    try {
      await setOperations(draft.operations.slice(0, -1),
        [...(draft.redoOperations || []), draft.operations[draft.operations.length - 1]]);
    }
    catch (error) { report(error); }
  }

  async function redoLast() {
    if (!draft?.redoOperations?.length || draft.committedComponent) return;
    try {
      const operation = draft.redoOperations[draft.redoOperations.length - 1];
      await setOperations([...draft.operations, operation], draft.redoOperations.slice(0, -1));
    }
    catch (error) { report(error); }
  }

  async function resetEdits() {
    if (!draft || draft.committedComponent || !confirm("Reset all changes in this design draft?")) return;
    try { await setOperations([]); msg("Design draft reset to its original sequence."); }
    catch (error) { report(error); }
  }

  async function newDesign() {
    if (draft?.operations.length && !draft.committedComponent && !confirm("Discard the current unsaved sequence changes?")) return;
    draft = null; result = null;
    sources();
    view.designDraft = null;
    await save();
    render();
  }

  async function exportFasta() {
    if (!draft || !result) return;
    try {
      const saved = await api().export_design_fasta(project.session, draft.base, draft.operations,
        by("designIntent").value, by("designName").value);
      if (saved) msg("Designed sequence exported as FASTA with its base source and change count.");
    } catch (error) { report(error); }
  }

  async function addToProject() {
    if (!draft || !result || !by("designCandidate").value) return;
    try {
      const response = await api().design_commit(project.session, draft.base, draft.operations,
        by("designIntent").value, by("designCandidate").value, by("designName").value);
      draft.committedComponent = response.component_id;
      view.designDraft = {base: draft.base, operations: draft.operations, redoOperations: draft.redoOperations || [],
        intent: by("designIntent").value, name: by("designName").value,
        candidate: by("designCandidate").value, committedComponent: response.component_id};
      await save();
      const updatedProject = {...response.project, state: {...response.project.state, designDraft: view.designDraft}};
      await window.projectUI.setProject(updatedProject);
      await select(response.component_id, false);
      const referenceId = "design:" + response.component_id;
      if (draft.base.id !== response.component_id) {
        view.reference = referenceId;
        view.alignRecords = true;
        view.alignmentWindow = null;
        by("reference").value = referenceId;
        await readReference();
        await save();
      }
      window.libraryUI.setWorkspaceMode("project");
      msg("Design added to the chosen candidate with its source, intent and edit ledger retained.");
    } catch (error) { report(error); }
  }

  async function openBaseStructure() {
    if (!draft?.base || draft.base.dataset !== "Project" || !draft.base.structures?.length) return;
    window.libraryUI.setWorkspaceMode("project");
    await select(draft.base.id, false);
    msg("Viewing the selected base structure only; this is not a mutant structure.");
  }

  function setProjectData(data) {
    candidates(); sources();
    const saved = data?.state?.designDraft;
    if (saved?.base && typeof saved.base.seq === "string") {
      draft = {...saved, operations: Array.isArray(saved.operations) ? saved.operations : [],
        redoOperations: Array.isArray(saved.redoOperations) ? saved.redoOperations : []};
      sources();
      preview().catch(report);
    } else if (!draft?.committedComponent) {
      draft = null; result = null; sources(); render();
    }
  }

  function setLibraryParts(parts) {
    libraryParts = Array.isArray(parts) ? parts : [];
    sources();
    render();
  }

  function activate() {
    sources(); candidates();
    if (draft) preview().catch(report);
    else render();
  }

  by("designBase").addEventListener("change", () => { by("loadDesignBase").disabled = !by("designBase").value; });
  by("loadDesignBase").addEventListener("click", startFromSelection);
  by("newDesign").addEventListener("click", newDesign);
  by("applyDesignEdit").addEventListener("click", applyEdit);
  by("designOperation").addEventListener("change", operationChanged);
  by("undoDesignEdit").addEventListener("click", removeLast);
  by("redoDesignEdit").addEventListener("click", redoLast);
  by("resetDesignEdits").addEventListener("click", resetEdits);
  by("insertLibraryPart").addEventListener("click", insertLibraryPart);
  by("replaceLibraryPart").addEventListener("click", replaceWithLibraryPart);
  by("designLibraryPart").addEventListener("change", () => render());
  by("designCandidate").addEventListener("change", () => {
    if (draft && !rendering) { draft.candidate = by("designCandidate").value; persistDraft(); preview().catch(report); }
    else render();
  });
  by("designName").addEventListener("input", () => { if (draft) draft.name = by("designName").value; render(); });
  by("designName").addEventListener("change", persistDraft);
  by("designIntent").addEventListener("input", () => { if (draft) draft.intent = by("designIntent").value; render(); });
  by("designIntent").addEventListener("change", persistDraft);
  by("designExport").addEventListener("click", exportFasta);
  by("designAdd").addEventListener("click", addToProject);
  by("designBaseStructure").addEventListener("click", openBaseStructure);
  by("compareDesignBase").addEventListener("click", () => window.libraryUI.setWorkspaceMode("project"));

  window.designUI = {setProject: setProjectData, setLibraryParts, activate};
  if (project) setProjectData(project);
  else render();
})();
