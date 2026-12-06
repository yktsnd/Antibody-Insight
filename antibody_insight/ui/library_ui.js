"use strict";

(() => {
  let workspaceMode = "project";
  let dataset = null;
  let visibleParts = [];
  let alignmentParts = [];
  let selectedPart = null;
  let pendingRegistration = null;
  let listTicket = 0;
  let projectRefreshTicket = 0;

  function setHeaderTitle() {
    const title = workspaceMode === "library"
      ? (dataset?.open ? dataset.title + " · Library" : "No Library open")
      : workspaceMode === "design" ? (project?.title || "No project open") + " · Design extension"
        : (project?.title || "No project open");
    by("projectTitle").textContent = title;
  }

  function setWorkspaceMode(mode) {
    if (nativeWindowId !== "main") return;
    workspaceMode = ["library", "design"].includes(mode) ? mode : "project";
    by("workspace").hidden = workspaceMode !== "project";
    by("libraryWorkspace").hidden = workspaceMode !== "library";
    by("designWorkspace").hidden = workspaceMode !== "design";
    by("projectActions").hidden = workspaceMode !== "project";
    by("libraryActions").hidden = workspaceMode !== "library";
    by("designActions").hidden = workspaceMode !== "design";
    by("projectTab").setAttribute("aria-pressed", String(workspaceMode === "project"));
    by("libraryTab").setAttribute("aria-pressed", String(workspaceMode === "library"));
    by("designTab").setAttribute("aria-pressed", String(workspaceMode === "design"));
    setHeaderTitle();
    if (workspaceMode === "library") {
      refreshForProject().catch(report);
      by("libraryFilter").focus();
    }
    if (workspaceMode === "design") {
      refreshForProject().then(() => window.designUI?.activate()).catch(report);
    }
  }

  function setProject(data) {
    updateProjectChoices();
    updateActions();
  }

  function partsForAlignment(kind) {
    return alignmentParts.filter(part => part.kind === kind);
  }

  function updateProjectChoices() {
    const compare = by("libraryCompareComponent");
    const target = by("libraryTargetCandidate");
    const previousCompare = compare.value;
    const previousTarget = target.value;
    compare.replaceChildren(opt("Choose a Project sequence", ""));
    for (const component of project?.components || []) {
      const candidate = project.candidates.find(row => row.id === component.candidate);
      compare.append(opt((candidate?.label || "") + " / " + component.label + " · " + component.kind, component.id));
    }
    if ([...compare.options].some(option => option.value === previousCompare)) compare.value = previousCompare;
    target.replaceChildren(opt("Choose a Project candidate", ""));
    for (const candidate of project?.candidates || []) target.append(opt(candidate.label, candidate.id));
    if ([...target.options].some(option => option.value === previousTarget)) target.value = previousTarget;
  }

  function updateActions() {
    const active = Boolean(dataset?.open);
    const hasPart = active && Boolean(selectedPart);
    const selectedCompare = project?.components.find(component => component.id === by("libraryCompareComponent").value);
    by("libraryImport").disabled = !active;
    by("librarySaveComponent").disabled = !active || !project || !selectedComponent();
    by("libraryExport").disabled = !hasPart;
    by("libraryCompareComponent").disabled = !project || !project.components.length;
    by("libraryCompare").disabled = !hasPart || !selectedCompare || selectedCompare.kind !== selectedPart?.kind;
    by("libraryTargetCandidate").disabled = !project || !project.candidates.length;
    by("libraryComponentLabel").disabled = !project || !hasPart;
    by("libraryUse").disabled = !project || !hasPart || !by("libraryTargetCandidate").value || !by("libraryComponentLabel").value.trim();
    by("libraryDelete").disabled = !hasPart;
    by("saveLibraryMetadata").disabled = !hasPart;
  }

  function updateRegisterPreview() {
    if (!pendingRegistration) return;
    const index = Number(by("libraryRecord").value || 0);
    const record = pendingRegistration.records[index];
    if (!record) return;
    const featureValue = by("libraryFeature").value;
    const feature = featureValue === "" ? null : (record.annotations || []).find((item, ordinal) =>
      (Number.isInteger(item.index) ? item.index : ordinal) === Number(featureValue));
    const part = feature?.parts?.[0];
    const size = feature && part ? part[1] - part[0] + 1 : record.size;
    by("libraryNewName").value = feature
      ? (record.component || record.candidate || "") + " / " + feature.label : record.component || "";
    const kind = record.kind;
    by("libraryRegisterPreview").textContent = kind + " · " + size + (kind === "DNA" ? " nt" : " aa") +
      " · " + (record.features || 0) + " source annotations" +
      (record.topology ? " · " + record.topology : "") +
      (feature ? " · " + feature.label + " (" + feature.type + ") · " + part[0] + "–" + part[1] +
        (part[2] === -1 ? " (−)" : " (+)") : " · Whole record") +
      (record.preview && !feature ? " · " + record.preview : "");
  }

  function updateFeatureOptions(reset = false) {
    if (!pendingRegistration) return;
    const record = pendingRegistration.records[Number(by("libraryRecord").value || 0)];
    const select = by("libraryFeature"), previous = reset ? "" : select.value;
    select.replaceChildren(opt("Whole record", ""));
    for (const [ordinal, feature] of (record?.annotations || []).entries()) {
      const parts = feature.parts, part = Array.isArray(parts) && parts.length === 1 ? parts[0] : null;
      const supported = record.kind === "DNA" && Array.isArray(part) && part.length === 3 &&
        Number.isInteger(part[0]) && Number.isInteger(part[1]) && Number.isInteger(part[2]) &&
        part[0] >= 1 && part[0] <= part[1] && part[1] <= record.size && [1, -1].includes(part[2]);
      const location = part ? part[0] + "–" + part[1] + (part[2] === -1 ? " (−)" : " (+)")
        : feature.location || "coordinates unavailable";
      const label = supported
        ? feature.label + " · " + feature.type + " · " + (part[1] - part[0] + 1) + " nt · " + location
        : "Unavailable · " + (feature.label || feature.type || "Feature") + " · " + location;
      const featureIndex = Number.isInteger(feature.index) ? feature.index : ordinal;
      const option = opt(label, String(featureIndex));
      option.disabled = !supported;
      select.append(option);
    }
    if ([...select.options].some(option => option.value === previous && !option.disabled)) select.value = previous;
    else select.value = "";
    select.disabled = select.options.length === 1;
    updateRegisterPreview();
  }

  function renderList() {
    const container = by("libraryParts");
    container.replaceChildren();
    for (const part of visibleParts) {
      const row = node("button");
      row.type = "button";
      row.className = "library-row";
      row.setAttribute("role", "listitem");
      row.setAttribute("aria-current", String(part.id === selectedPart?.id));
      const label = node("strong", part.label);
      const size = node("span", part.size + (part.kind === "DNA" ? " nt" : " aa"));
      size.className = "library-row-size";
      const metadata = node("small", part.category + " · " + part.kind + (part.origin ? " · " + part.origin : ""));
      row.append(label, size, metadata);
      row.onclick = () => openPart(part.id).catch(report);
      container.append(row);
    }
    by("libraryCount").textContent = dataset?.open ? visibleParts.length + " parts" : "";
  }

  function setCategories(categories) {
    const filter = by("libraryCategoryFilter");
    const selected = filter.value;
    filter.replaceChildren(opt("All categories", ""));
    for (const category of categories || []) filter.append(opt(category, category));
    if ([...filter.options].some(option => option.value === selected)) filter.value = selected;
  }

  async function refresh(query = by("libraryFilter").value, category = by("libraryCategoryFilter").value) {
    const ticket = ++listTicket;
    const result = await api().library_summary(query, category || null);
    if (ticket !== listTicket) return;
    dataset = result;
    visibleParts = result?.parts || [];
    setCategories(result?.categories || []);
    by("libraryWorkspace").classList.toggle("has-library", Boolean(result?.open));
    by("libraryEmpty").textContent = !result?.open
      ? (result?.issue || "Create or open a local Library dataset to register reusable sequences and construct parts.")
      : result.count === 0 ? "No matching parts. Register a sequence file or save a selected Project part."
        : "Select a part to inspect its sequence, annotations and source.";
    by("libraryEmpty").hidden = Boolean(result?.open && result.count > 0 && selectedPart);
    renderList();
    setHeaderTitle();
    // Search filters the list, not the active detail. Keep the selected part
    // available for comparison and reuse even while its row is temporarily
    // hidden by a query. Opening another dataset and deleting a part clear the
    // selection explicitly.
    updateActions();
    return result;
  }

  async function refreshForProject() {
    const main = nativeWindowId === "main";
    if (!main && detachedPaneId !== "sequences") return;
    const ticket = ++projectRefreshTicket;
    if (main) updateProjectChoices();
    try {
      const all = await api().library_summary("", null);
      if (ticket !== projectRefreshTicket) return;
      alignmentParts = all?.open ? all.parts || [] : [];
      if (!main) return;
      window.designUI?.setLibraryParts(alignmentParts);
      await refresh();
    } catch (error) {
      if (ticket !== projectRefreshTicket) return;
      alignmentParts = [];
      if (!main) return;
      dataset = null;
      visibleParts = [];
      window.designUI?.setLibraryParts([]);
      by("libraryWorkspace").classList.remove("has-library");
      renderList();
      clearDetail();
      updateActions();
      if (workspaceMode === "library") msg(error.message);
    }
  }

  function fact(label, value) {
    const wrapper = node("div"), term = node("dt", label), description = node("dd", value || "—");
    wrapper.append(term, description);
    return wrapper;
  }

  function renderAnnotations(features) {
    const rows = by("libraryAnnotationRows");
    const annotations = Array.isArray(features) ? features : [];
    rows.replaceChildren();
    by("libraryAnnotationCount").textContent = String(annotations.length);
    by("libraryAnnotations").hidden = annotations.length === 0;
    for (const feature of annotations) {
      const article = node("article"), heading = node("div");
      article.className = "library-annotation";
      heading.className = "library-annotation-heading";
      heading.append(node("strong", feature.label || feature.type || "Feature"),
        node("small", feature.type || "annotation"));
      article.append(heading);
      const location = Array.isArray(feature.parts) && feature.parts.length
        ? feature.parts.map(([start, end, strand]) => String(start) + "–" + String(end) +
          (strand === -1 ? " (−)" : strand === 1 ? " (+)" : "")).join(", ")
        : feature.location || "Coordinates unavailable";
      article.append(node("p", location));
      const qualifiers = {...(feature.qualifiers && typeof feature.qualifiers === "object" ? feature.qualifiers : {})};
      if (feature.translation && !Object.prototype.hasOwnProperty.call(qualifiers, "translation"))
        qualifiers.translation = [feature.translation];
      const entries = Object.entries(qualifiers);
      if (entries.length) {
        const disclosure = node("details"), summary = node("summary", "Qualifiers");
        const values = node("dl"); values.className = "library-qualifiers";
        for (const [key, value] of entries) {
          const term = node("dt", key), description = node("dd");
          const text = Array.isArray(value) ? value.map(item => typeof item === "string" ? item : JSON.stringify(item)).join("; ")
            : typeof value === "object" && value !== null ? JSON.stringify(value) : String(value ?? "");
          description.textContent = text;
          values.append(term, description);
        }
        disclosure.append(summary, values); article.append(disclosure);
      }
      rows.append(article);
    }
  }

  function formatSequence(sequence) {
    const lines = [];
    for (let start = 0; start < sequence.length; start += 60) {
      const letters = sequence.slice(start, start + 60).match(/.{1,10}/g)?.join(" ") || "";
      lines.push(String(start + 1).padStart(7, " ") + "  " + letters);
    }
    return lines.join("\n");
  }

  function clearDetail() {
    selectedPart = null;
    by("libraryPartTitle").textContent = "No part selected";
    by("libraryPartKind").textContent = "";
    by("libraryFacts").replaceChildren();
    by("libraryAnnotations").hidden = true;
    by("libraryAnnotationCount").textContent = "0";
    by("libraryAnnotationRows").replaceChildren();
    by("librarySequence").textContent = "";
    by("librarySource").textContent = "";
    by("libraryEditName").value = "";
    by("libraryEditCategory").value = "";
    by("libraryOrigin").value = "";
    by("libraryNotes").value = "";
    updateActions();
  }

  async function openPart(id) {
    if (!dataset?.open) return;
    const part = await api().library_part(id);
    part.size ??= part.seq.length;
    selectedPart = part;
    by("libraryPartTitle").textContent = part.label;
    by("libraryPartKind").textContent = part.category;
    by("libraryFacts").replaceChildren(
      fact("Molecule", part.kind), fact("Length", part.size + (part.kind === "DNA" ? " nt" : " aa")),
      fact("Topology", part.topology), fact("Origin / host", part.origin));
    renderAnnotations(part.features);
    by("librarySequence").textContent = formatSequence(part.seq);
    by("libraryEditName").value = part.label;
    by("libraryEditCategory").value = part.category;
    by("libraryOrigin").value = part.origin || "";
    by("libraryNotes").value = part.notes || "";
    by("libraryComponentLabel").value = part.label;
    by("libraryEmpty").hidden = true;
    renderList();
    updateProjectChoices();
    updateActions();
    const sourceFeature = part.metadata?.source_feature;
    const sourceLocation = sourceFeature?.parts?.map(([start, end, strand]) =>
      start + "–" + end + (strand === -1 ? " (−)" : strand === 1 ? " (+)" : "")).join(", ");
    by("librarySource").textContent = part.source_filename + " · SHA-256 " + part.source_hash + " · imported " + part.imported +
      (sourceFeature ? " · Extracted " + sourceFeature.label + " (" + sourceFeature.type + ") from " + sourceLocation : "");
    return part;
  }

  function openRegistration(source, records, token) {
    pendingRegistration = { source, records, token };
    by("libraryRecord").replaceChildren(...records.map((record, index) =>
      opt(record.candidate + " / " + record.component + " · " + record.kind, String(index))));
    by("libraryRecord").disabled = source === "project";
    by("libraryRegisterSource").textContent = source === "file"
      ? "Source file · " + token.filename + " · " + token.sha
      : "Project part · " + records[0].candidate + " / " + records[0].component + " · SHA-256 " + records[0].hash;
    by("libraryNewCategory").value = "";
    by("libraryNewOrigin").value = "";
    by("libraryNewNotes").value = "";
    by("libraryRecord").value = "0";
    by("libraryFeature").value = "";
    updateFeatureOptions(true);
    by("libraryRegisterDialog").showModal();
  }

  async function chooseImportFile() {
    try {
      const preview = await api().library_preview(by("libraryFastaKind").value);
      if (!preview) return;
      openRegistration("file", preview.records, preview);
      by("libraryImportDialog").close();
    } catch (error) { report(error); }
  }

  async function registerProjectPart() {
    const part = selectedComponent();
    if (!part) return;
    const detail = await api().inspect(project.session, part.id);
    openRegistration("project", [{candidate: owner(part.candidate), component: part.label, kind: part.kind,
      size: part.size, features: detail.features?.length || 0, topology: detail.topology, hash: detail.hash,
      annotations: (detail.features || []).map((feature, index) => ({...feature, index}))}], detail);
  }

  async function saveRegistration() {
    if (!pendingRegistration) return;
    const metadata = {label: by("libraryNewName").value, category: by("libraryNewCategory").value,
      origin: by("libraryNewOrigin").value, notes: by("libraryNewNotes").value};
    const save = by("confirmLibraryPart");
    save.disabled = true;
    try {
      let id;
      const featureValue = by("libraryFeature").value;
      const featureIndex = featureValue === "" ? null : Number(featureValue);
      if (pendingRegistration.source === "file") {
        id = await api().library_add_preview(pendingRegistration.token.token,
          Number(by("libraryRecord").value), metadata, featureIndex);
      } else {
        id = await api().library_register_component(project.session, pendingRegistration.token.id, metadata,
          featureIndex);
      }
      pendingRegistration = null;
      by("libraryRegisterDialog").close();
      by("libraryFilter").value = "";
      by("libraryCategoryFilter").value = "";
      await refreshForProject();
      await openPart(id);
      msg("Part registered in the local Library with source hash preserved.");
    } catch (error) { report(error); }
    finally { save.disabled = false; }
  }

  async function saveMetadata() {
    if (!selectedPart) return;
    try {
      const detail = await api().library_update(selectedPart.id, {label: by("libraryEditName").value,
        category: by("libraryEditCategory").value, origin: by("libraryOrigin").value,
        notes: by("libraryNotes").value});
      selectedPart = detail;
      await refreshForProject();
      await openPart(detail.id);
      msg("Library details saved.");
    } catch (error) { report(error); }
  }

  async function removePart() {
    if (!selectedPart || !confirm("Delete “" + selectedPart.label + "” from this Library? The retained source file bytes will remain for audit.")) return;
    try {
      const removed = selectedPart.id;
      await api().library_remove(removed);
      selectedPart = null;
      clearDetail();
      if (project && view.reference === "library:" + removed) {
        view.reference = "";
        view.alignRecords = false;
        view.alignmentWindow = null;
        await readReference();
        await save();
      }
      await refreshForProject();
      msg("Part removed from the Library.");
    } catch (error) { report(error); }
  }

  async function compareInProject() {
    if (!selectedPart) return;
    const component = project?.components.find(row => row.id === by("libraryCompareComponent").value);
    if (!component || component.kind !== selectedPart.kind) return;
    try {
      setWorkspaceMode("project");
      const key = "library:" + selectedPart.id;
      await select(component.id, true);
      view.reference = key;
      view.alignRecords = true;
      view.alignmentWindow = null;
      by("reference").value = key;
      await readReference();
      await save();
      if (!alignment?.unique) msg("Alignment is shown, but residue transfer is disabled because the optimum is ambiguous.");
      else msg("Library part compared in the Sequences pane. No Library record was copied to the Project.");
    } catch (error) { report(error); }
  }

  async function useInProject() {
    if (!selectedPart || !project) return;
    const candidate = project.candidates.find(row => row.id === by("libraryTargetCandidate").value);
    const label = by("libraryComponentLabel").value.trim();
    if (!candidate || !label) return;
    try {
      const result = await api().library_use(project.session, selectedPart.id, candidate.id, label);
      setWorkspaceMode("project");
      // Reload the committed Project summary after Library adoption. This
      // keeps the selected sequence and the four-pane views on the same
      // post-commit snapshot before opening the newly added component.
      await window.projectUI.setProject(result.project);
      await select(result.component_id, false);
      msg("Library part added to the chosen candidate; source and Library provenance were retained.");
    } catch (error) { report(error); }
  }

  async function exportPart() {
    if (!selectedPart) return;
    try {
      if (await api().library_export_fasta(selectedPart.id)) msg("Library part exported as FASTA.");
    } catch (error) { report(error); }
  }

  async function openLibrary(mode) {
    try {
      const result = await api().open_library(mode);
      if (!result) return;
      dataset = result;
      alignmentParts = result.parts || [];
      selectedPart = null;
      setWorkspaceMode("library");
      await refreshForProject();
      if(project && view.reference?.startsWith("library:") && selectedComponent()) {
        await select(view.component,true);
      }
      if (visibleParts.length) await openPart(visibleParts[0].id);
      msg(result.count ? result.count + " parts in local Library." : "Empty Library ready for reusable sequences.");
    } catch (error) { report(error); }
  }

  by("projectTab").addEventListener("click", () => setWorkspaceMode("project"));
  by("libraryTab").addEventListener("click", () => setWorkspaceMode("library"));
  by("designTab").addEventListener("click", () => setWorkspaceMode("design"));
  by("newLibrary").addEventListener("click", () => openLibrary("new"));
  by("openLibrary").addEventListener("click", () => openLibrary("open"));
  by("libraryImport").addEventListener("click", () => {
    if (dataset?.open) by("libraryImportDialog").showModal();
  });
  by("chooseLibraryFile").addEventListener("click", chooseImportFile);
  by("librarySaveComponent").addEventListener("click", () => registerProjectPart().catch(report));
  by("libraryRecord").addEventListener("change", updateFeatureOptions);
  by("libraryFeature").addEventListener("change", updateRegisterPreview);
  by("confirmLibraryPart").addEventListener("click", saveRegistration);
  by("libraryFilter").addEventListener("input", () => refresh().catch(report));
  by("libraryCategoryFilter").addEventListener("change", () => refresh().catch(report));
  by("clearLibraryFilter").addEventListener("click", () => {
    by("libraryFilter").value = ""; by("libraryCategoryFilter").value = ""; refresh("", "").catch(report);
  });
  by("saveLibraryMetadata").addEventListener("click", saveMetadata);
  for (const id of ["libraryEditName", "libraryEditCategory", "libraryOrigin", "libraryNotes"])
    by(id).addEventListener("input", updateActions);
  by("libraryCompareComponent").addEventListener("change", updateActions);
  by("libraryTargetCandidate").addEventListener("change", updateActions);
  by("libraryComponentLabel").addEventListener("input", updateActions);
  by("libraryCompare").addEventListener("click", compareInProject);
  by("libraryUse").addEventListener("click", useInProject);
  by("libraryDelete").addEventListener("click", removePart);
  by("libraryExport").addEventListener("click", exportPart);

  window.libraryUI = {
    setProject, setHeaderTitle, setWorkspaceMode, refreshForProject, partsForAlignment,
    openPart: async (id, position) => {
      setWorkspaceMode("library");
      await refresh();
      await openPart(id);
      if (Number.isInteger(position)) by("librarySequence").scrollTop = Math.max(0, (position - 1) * 3.2);
    },
  };
  setHeaderTitle();
  // pywebviewready can fire after workbench.js registers its handler but before
  // this deferred script finishes loading. In that order, the initial
  // setProject() cannot reach this module, so attach to the already-open
  // Project once the Library UI becomes available.
  if (project) {
    setProject(project);
    refreshForProject().catch(report);
  }
})();
