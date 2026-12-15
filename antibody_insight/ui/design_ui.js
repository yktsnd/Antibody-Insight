"use strict";

(() => {
  let draft = null;
  let result = null;
  let libraryParts = [];
  let graftOptions = null;
  let graftTicket = 0;
  let rendering = false;
  let previewTicket = 0;
  let focusLatestEditOnRender = false;
  let variantPreview = null;
  let variantPreviewSignature = "";
  let variantTicket = 0;
  let variantStatus = "";
  let variantSaving = false;
  let chainPairDraft = null;
  let chainPairPreview = null;
  let chainPairSaving = false;
  let chainPairPreviewing = false;
  let chainPairTicket = 0;
  let chainPairSaveTimer = null;
  let chainPairStatus = "";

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
    for (const [selectId, savedValue, placeholder] of [
      ["chainPairHeavy", chainPairDraft?.heavySource, "Choose a Heavy source"],
      ["chainPairLight", chainPairDraft?.lightSource, "Choose a Light source"],
    ]) {
      const pairSelect = by(selectId), selected = pairSelect.value || savedValue || "";
      pairSelect.replaceChildren(opt(placeholder, ""));
      for (const component of project?.components || []) {
        const candidate = project.candidates.find(row => row.id === component.candidate);
        pairSelect.append(opt("Project / " + (candidate?.label || "") + " / " + component.label + " · " + component.kind,
                              component.id));
      }
      for (const part of libraryParts)
        pairSelect.append(opt("Library / " + part.category + " / " + part.label + " · " + part.kind,
                              "library:" + part.id));
      if ([...pairSelect.options].some(option => option.value === selected)) pairSelect.value = selected;
    }
    const kind = draft?.base?.kind;
    const parts = by("designLibraryPart"), selected = parts.value;
    parts.replaceChildren(opt("Choose a same-type part", ""));
    for (const part of libraryParts.filter(row => !kind || row.kind === kind))
      parts.append(opt(part.category + " / " + part.label + " · " + part.kind, part.id));
    if ([...parts.options].some(option => option.value === selected)) parts.value = selected;
    const donor = by("designCdrSource"), previousDonor = donor.value;
    donor.replaceChildren(opt("Choose a Project amino acid sequence", ""));
    for (const component of project?.components || []) {
      if (component.kind !== "AA") continue;
      const candidate = project.candidates.find(row => row.id === component.candidate);
      donor.append(opt((candidate?.label || "Project") + " / " + component.label, component.id));
    }
    if ([...donor.options].some(option => option.value === previousDonor)) donor.value = previousDonor;
    candidates();
  }

  function persistDraft() {
    if (!view) return;
    if (draft) {
      draft.intent = by("designIntent").value;
      draft.name = by("designName").value;
      draft.candidate = by("designCandidate").value;
      draft.variantDefinitions = by("designVariantDefinitions").value;
    }
    view.designDraft = draft ? {
      base: draft.base, operations: draft.operations, redoOperations: draft.redoOperations || [],
      intent: by("designIntent").value,
      name: by("designName").value, candidate: by("designCandidate").value,
      variantDefinitions: by("designVariantDefinitions").value,
      committedComponents: Array.isArray(draft.committedComponents) ? draft.committedComponents : [],
      committedComponent: draft.committedComponent || null,
    } : null;
    save().catch(report);
  }

  function clearVariantPreview() {
    variantTicket++;
    variantPreview = null;
    variantPreviewSignature = "";
    variantStatus = "";
    renderVariantPreview();
  }

  function variantSignature() {
    return JSON.stringify([project?.session, draft?.base?.id, draft?.base?.hash, draft?.base?.kind,
      draft?.operations || [], by("designVariantDefinitions").value, by("designCandidate").value,
      by("designName").value, by("designIntent").value, draft?.committedComponent || null]);
  }

  function sequenceText(sequence) {
    const rows = [];
    for (let start = 0; start < sequence.length; start += 60) {
      const grouped = sequence.slice(start, start + 60).match(/.{1,10}/g)?.join(" ") || "";
      rows.push(String(start + 1).padStart(7, " ") + "  " + grouped);
    }
    return rows.join("\n");
  }

  function renderVariantPreview() {
    const box = by("designVariantReview"), output = by("designVariantRows");
    output.replaceChildren();
    box.hidden = !variantPreview && !variantStatus;
    by("designVariantStatus").textContent = variantStatus || (variantPreview
      ? variantPreview.variants.length + " independent variant(s) · each starts from the displayed Design sequence."
      : "");
    if (!variantPreview) return;
    const table = node("table"), header = node("tr");
    for (const title of ["Variant", "Substitutions", "Sequence and checks"]) header.append(node("th", title));
    const thead = node("thead"); thead.append(header); table.append(thead);
    const body = node("tbody");
    for (const variant of variantPreview.variants) {
      const result = variant.result, row = node("tr");
      const name = node("td"); name.append(node("strong", variant.name), node("br"), node("small", variant.component_label));
      row.append(name, node("td", variant.mutations.join(", ")));
      const review = node("td"), details = node("details"), summary = node("summary");
      summary.textContent = "Sequence · " + result.length + (draft.base.kind === "DNA" ? " nt" : " aa");
      const sequence = node("pre", sequenceText(result.sequence));
      details.append(summary, sequence);
      for (const cds of result.cds || []) {
        const translation = cds.translation == null ? "translation unavailable" : cds.translation;
        details.append(node("p", cds.label + " CDS · " + translation + (cds.issue ? " · " + cds.issue : "")));
        for (const mature of cds.mature || [])
          details.append(node("small", mature.label + " · aa " + mature.start + "–" + mature.end + " · " + mature.translation));
      }
      review.append(details);
      if (result.batch_duplicate_of) {
        const notice = node("p", "Same output sequence as " + result.batch_duplicate_of + "; this history remains separate.");
        notice.className = "design-validation-info"; review.append(notice);
      }
      if (result.duplicate_count) {
        const notice = node("p", "Exact Project sequence duplicate" + (result.duplicate_count === 1 ? "" : "s") + " · still available to save.");
        notice.className = "design-validation-warning"; review.append(notice);
      }
      for (const warning of [...(result.frameshift_warnings || []), ...(result.annotation_warnings || [])]) {
        const notice = node("p", warning.label + " · " + warning.message);
        notice.className = "design-validation-warning"; review.append(notice);
      }
      row.append(review); body.append(row);
    }
    table.append(body); output.append(table);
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
      const row = node("tr"), graft = operation.cdr_graft;
      const source = graft
        ? graft.donor.candidate_label + " / " + graft.donor.component_label + " · SHA-256 " + graft.donor.source_sha256
        : operation.source ? operation.source.label + " · SHA-256 " + operation.source.source_hash
          : operation.reason || "—";
      const recode = operation.type === "codon_recode";
      const position = graft
        ? graft.scheme.toUpperCase() + " " + graft.region + " · " + graft.chain + " · " +
          graft.target.region_labels[0] + "–" + graft.target.region_labels[graft.target.region_labels.length - 1] +
          " · aa " + operation.start + "–" + operation.end
        : recode ? operation.feature_label + " · " + (operation.feature_location || "annotated CDS")
          : operation.start === operation.end ? String(operation.start) : operation.start + "–" + operation.end;
      for (const value of [String(index + 1), graft ? "CDR graft" : recode ? "CAI-guided recoding" : operation.type, position])
        row.append(node("td", value));
      const change = node("td");
      if (recode) {
        const before = operation.scores_before?.cai, after = operation.scores_after?.cai;
        change.textContent = String(operation.changed_codons || operation.codon_changes?.length || 0) +
          " synonymous codons · CAI " + (Number.isFinite(before) ? before.toFixed(4) : "—") +
          " → " + (Number.isFinite(after) ? after.toFixed(4) : "—");
      } else {
        const before = node("span", operation.before || "∅"), after = node("span", operation.after || "∅");
        before.className = "design-diff-before"; after.className = "design-diff-after";
        change.append(before, document.createTextNode(" → "), after);
      }
      row.append(change, node("td", source));
      if ((operation.source || graft) && operation.reason) row.cells[4].textContent += " · " + operation.reason;
      body.append(row);
    }
    table.append(body); box.append(table);
  }

  function renderCodonOptions() {
    const fieldset = by("designCodonTools"), select = by("designCodonFeature");
    fieldset.hidden = !draft || draft.base.kind !== "DNA";
    const previous = select.value;
    select.replaceChildren(opt("Choose a verified annotated CDS", ""));
    for (const item of result?.codon_options || []) {
      const choice = opt(item.label + " · " + item.length + " aa" + (item.available ? "" : " · unavailable"), item.index);
      choice.disabled = !item.available;
      if (item.reason) choice.title = item.reason;
      select.append(choice);
    }
    if ([...select.options].some(option => option.value === previous)) select.value = previous;
    const disabled = !draft || draft.base.kind !== "DNA" || Boolean(draft.committedComponent) || variantSaving ||
      !select.value || select.selectedOptions[0]?.disabled;
    select.disabled = !draft || draft.base.kind !== "DNA" || Boolean(draft.committedComponent) || variantSaving;
    by("designCodonHost").disabled = select.disabled;
    by("generateDesignCodons").disabled = Boolean(disabled);
  }

  function fillGraftDomainSelect(select, domains, region, previous, chain=null) {
    select.replaceChildren(opt("Choose a complete numbered domain", ""));
    for (const domain of domains || []) {
      const cdr = domain.regions?.[region];
      const sameChain = !chain || domain.chain === chain;
      const available = domain.complete && sameChain && cdr?.available;
      const option = opt(domain.chain + " · aa " + domain.start + "–" + domain.end +
        (domain.complete ? " · complete" : " · incomplete") +
        (cdr?.available ? " · " + cdr.sequence.length + " aa " + region : ""), String(domain.index));
      option.disabled = !available;
      if (!sameChain) option.title = "Choose a domain with the same H/K/L chain assignment.";
      else if (cdr?.reason) option.title = cdr.reason;
      select.append(option);
    }
    if ([...select.options].some(option => option.value === previous && !option.disabled)) select.value = previous;
    else select.value = [...select.options].find(option => option.value && !option.disabled)?.value || "";
    select.disabled = !graftOptions || Boolean(draft?.committedComponent);
  }

  function selectedGraftDomain(rows, value) {
    return (rows || []).find(row => String(row.index) === value) || null;
  }

  function renderGraftPreview() {
    const box = by("designCdrPreview"); box.replaceChildren();
    const apply = by("applyDesignCdrGraft");
    if (!graftOptions || !draft || draft.base.kind !== "AA" || draft.committedComponent) {
      apply.disabled = true;
      return;
    }
    const region = by("designCdrRegion").value;
    const target = selectedGraftDomain(graftOptions.target_domains, by("designCdrTargetDomain").value);
    const donor = selectedGraftDomain(graftOptions.donor_domains, by("designCdrDonorDomain").value);
    const targetCdr = target?.regions?.[region], donorCdr = donor?.regions?.[region];
    if (!target || !donor || !targetCdr?.available || !donorCdr?.available) {
      box.append(node("small", "Choose complete, compatible domains with an assignable " + region + "."));
      apply.disabled = true;
      return;
    }
    const table = node("table"), body = node("tbody");
    for (const [label, domain, cdr] of [["Target", target, targetCdr], ["Donor", donor, donorCdr]]) {
      const row = node("tr"), range = cdr.labels[0] === cdr.labels[cdr.labels.length - 1]
        ? cdr.labels[0] : cdr.labels[0] + "–" + cdr.labels[cdr.labels.length - 1];
      row.append(node("th", label), node("td", domain.chain + " · " + range + " · aa " + cdr.start + "–" + cdr.end));
      const sequence = node("td"), code = node("code", cdr.sequence); sequence.append(code); row.append(sequence);
      body.append(row);
    }
    table.append(body); box.append(table);
    const same = targetCdr.sequence === donorCdr.sequence;
    if (same) box.append(node("small", "The selected CDRs are identical; no edit will be created."));
    apply.disabled = same;
  }

  async function loadGraftDomains() {
    if (!draft || draft.base.kind !== "AA" || !by("designCdrSource").value || draft.committedComponent) return;
    const ticket = ++graftTicket, session = project.session;
    graftOptions = null;
    by("designCdrStatus").textContent = "Numbering domains…";
    renderGraftPreview();
    try {
      const options = await api().design_cdr_graft_options(session, draft.base, draft.operations,
        by("designCdrSource").value, by("designCdrScheme").value);
      if (ticket !== graftTicket || project?.session !== session) return;
      graftOptions = options;
      by("designCdrStatus").textContent = options.numbering_method;
      render();
      renderGraftPreview();
    } catch (error) {
      if (ticket !== graftTicket) return;
      graftOptions = null;
      by("designCdrStatus").textContent = error.message || String(error);
      renderGraftPreview();
    }
  }

  async function applyCdrGraft() {
    if (!draft || !graftOptions || draft.committedComponent) return;
    const target = by("designCdrTargetDomain").value, donor = by("designCdrDonorDomain").value;
    if (target === "" || donor === "") return;
    try {
      const operation = await api().design_cdr_graft(project.session, draft.base, draft.operations,
        by("designCdrSource").value, Number(target), Number(donor),
        by("designCdrScheme").value, by("designCdrRegion").value, by("designReason").value);
      await setOperations([...draft.operations, operation]);
      by("designReason").value = "";
      by("designCdrStatus").textContent = "CDR graft added; review the numbered span and sequence change.";
      msg("Numbered CDR graft added to the Design draft. Review the exact residue span and source.");
    } catch (error) { report(error); }
  }

  function renderGraftControls() {
    const tools = by("designCdrTools"), enabled = Boolean(draft && draft.base.kind === "AA" &&
      !draft.committedComponent && !variantSaving);
    tools.hidden = !draft || draft.base.kind !== "AA";
    tools.disabled = !enabled;
    by("loadDesignCdrDomains").disabled = !enabled || !by("designCdrSource").value;
    if (graftOptions) {
      const region = by("designCdrRegion").value;
      const targetBefore = by("designCdrTargetDomain").value;
      const targetDomains = graftOptions.target_domains || [];
      fillGraftDomainSelect(by("designCdrTargetDomain"), targetDomains, region, targetBefore);
      const target = selectedGraftDomain(targetDomains, by("designCdrTargetDomain").value);
      fillGraftDomainSelect(by("designCdrDonorDomain"), graftOptions.donor_domains || [], region,
        by("designCdrDonorDomain").value, target?.chain || null);
    } else {
      by("designCdrTargetDomain").replaceChildren(opt("Load numbered domains", ""));
      by("designCdrDonorDomain").replaceChildren(opt("Load numbered domains", ""));
      by("designCdrTargetDomain").disabled = true;
      by("designCdrDonorDomain").disabled = true;
    }
    renderGraftPreview();
  }

  function displayChangeValue(value) {
    const sequence = String(value || "");
    if (!sequence) return "∅";
    if (sequence.length <= 48) return sequence;
    const unit = draft?.base?.kind === "DNA" ? "nt" : "aa";
    return sequence.slice(0, 24) + "…" + sequence.slice(-12) + " (" + sequence.length + " " + unit + ")";
  }

  function latestEdit() {
    const operations = result?.operations || [];
    return operations.length ? operations[operations.length - 1] : null;
  }

  function renderLatestEdit() {
    const box = by("designLatestEdit");
    box.replaceChildren(); box.hidden = true;
    const operation = latestEdit();
    if (!draft || !operation) return;
    box.hidden = false;
    box.dataset.operation = operation.type;
    box.dataset.position = String(operation.start);
    const operations = result?.operations || [];
    const base = toBasePosition(operation.start, operations);
    if (base.exact && base.position) box.dataset.basePosition = String(base.position);
    else box.removeAttribute("data-base-position");

    if (operation.type === "codon_recode") {
      const heading = node("div"); heading.className = "design-latest-heading";
      heading.append(node("strong", "Latest edit"), node("span", "CAI-guided synonymous recoding · " +
        (operation.host_label || operation.host || "selected") + " reference"));
      heading.append(node("small", (operation.feature_label || "CDS") + " · " +
        (operation.feature_location || "annotated coding region")));
      box.append(heading);
      const before = operation.scores_before || {}, after = operation.scores_after || {};
      const format = value => Number.isFinite(value) ? value.toFixed(4) : "—";
      box.append(node("p", (operation.changed_codons || 0) + " synonymous codons changed · protein translation SHA-256 " +
        (operation.translation_sha256_before === operation.translation_sha256_after ? "unchanged" : "changed")));
      box.append(node("p", "CAI " + format(before.cai) + " → " + format(after.cai) +
        " · tAI " + format(before.tai) + " → " + format(after.tai) +
        " · CDS GC " + format(before.gc_percent) + "% → " + format(after.gc_percent) + "%"));
      const changes = operation.codon_changes || [];
      if (changes.length) {
        const details = node("details"), summary = node("summary", "Inspect changed codons · " + changes.length);
        const table = node("table"), header = node("tr");
        for (const title of ["Residue", "Source bases", "Before", "After"]) header.append(node("th", title));
        const thead = node("thead"); thead.append(header); table.append(thead);
        const body = node("tbody");
        for (const change of changes) {
          const row = node("tr");
          for (const value of [String(change.residue), (change.positions || []).join(", "), change.before, change.after])
            row.append(node("td", value));
          body.append(row);
        }
        table.append(body); details.append(summary, table); box.append(details);
      }
      box.append(node("small", operation.method || "Reference-relative design rule; not an expression prediction."));
      return;
    }
    const graft = operation.cdr_graft;
    const action = graft
      ? "CDR graft · " + graft.scheme.toUpperCase() + " " + graft.region + " · " + graft.chain
      : {insert: "Insert before", replace: "Replace from", delete: "Delete from"}[operation.type] || operation.type;
    const heading = node("div"); heading.className = "design-latest-heading";
    heading.append(node("strong", "Latest edit"), node("span", graft ? action : action + " working position " + operation.start));
    let baseLabel = operation.type === "insert"
      ? "Source boundary unavailable after prior edits" : "Source position unavailable after prior edits";
    if (graft) {
      const labels = graft.target.region_labels || [];
      const numbered = labels.length <= 16 ? labels.join(", ")
        : labels[0] + "–" + labels[labels.length - 1] + " (" + labels.length + " numbered residues)";
      baseLabel = graft.scheme.toUpperCase() + " labels " + numbered + " · aa " +
        operation.start + "–" + operation.end + " · " + labels.length + " residues";
    } else if (base.exact && base.position) {
      if (operation.type !== "insert") baseLabel = "Source position " + base.position;
      else if (!draft.base.seq.length) baseLabel = "Source boundary in empty sequence";
      else if (base.position <= 1) baseLabel = "Source boundary before position 1";
      else if (base.position > draft.base.seq.length)
        baseLabel = "Source boundary after position " + draft.base.seq.length;
      else baseLabel = "Source boundary before position " + base.position;
    }
    heading.append(node("small", baseLabel));
    if (graft) {
      const donor = graft.donor;
      heading.append(node("small", "Donor: " +
        [donor.candidate_label, donor.component_label].filter(Boolean).join(" / ") +
        " · SHA-256 " + donor.source_sha256));
    }
    box.append(heading);

    const values = node("div"); values.className = "design-edit-values";
    for (const [label, value, className] of [["Before", operation.before, "design-diff-before"],
                                             ["After", operation.after, "design-diff-after"]]) {
      const field = node("span"); field.className = "design-edit-value";
      field.append(node("small", label));
      const code = node("code", displayChangeValue(value)); code.classList.add(className);
      if (String(value || "").length > 48) code.title = "Full sequence change is recorded in the change ledger.";
      field.append(code); values.append(field);
    }
    box.append(values);

    const sequence = String(result?.sequence || "");
    const changedStart = Math.min(sequence.length, Math.max(0, operation.start - 1));
    const afterLength = String(operation.after || "").length;
    const visibleAfterLength = Math.min(afterLength, 64);
    const changedEnd = Math.min(sequence.length, changedStart + visibleAfterLength);
    const contextStart = Math.max(0, changedStart - 8);
    const contextEnd = Math.min(sequence.length, changedStart + visibleAfterLength + 8);
    const contextLabel = node("small", sequence.length
      ? "Design context · positions " + (contextStart + 1) + "–" + contextEnd
      : "Design context · empty sequence");
    contextLabel.className = "design-edit-context-label";
    const context = node("code"); context.className = "design-edit-context";
    context.append(document.createTextNode(sequence.slice(contextStart, changedStart)));
    if (afterLength) {
      context.append(node("mark", sequence.slice(changedStart, changedEnd)));
      if (afterLength > visibleAfterLength) context.append(document.createTextNode("…"));
    } else {
      const marker = node("span", "∅"); marker.className = "design-deletion-marker";
      context.append(marker);
    }
    context.append(document.createTextNode(sequence.slice(changedEnd, contextEnd)));
    box.append(contextLabel, context);
  }

  function toBasePosition(position, operations) {
    let mapped = position, exact = true, workingLength = draft.base.seq.length;
    for (let index = 0; index < operations.length - 1; index++)
      workingLength += String(operations[index].after || "").length - String(operations[index].before || "").length;
    if (!workingLength) return {position: null, exact: false};
    for (let index = operations.length - 2; index >= 0; index--) {
      const operation = operations[index], start = operation.start;
      if (operation.type === "codon_recode") continue;
      const beforeLength = String(operation.before || "").length;
      const afterLength = String(operation.after || "").length;
      if (mapped < start) continue;
      if (afterLength && mapped < start + afterLength) {
        mapped = start; exact = false;
      } else {
        mapped += beforeLength - afterLength;
      }
    }
    const latest = operations[operations.length - 1];
    if (latest.type !== "codon_recode" && latest.before &&
        draft.base.seq.slice(mapped - 1, mapped - 1 + latest.before.length) !== latest.before)
      exact = false;
    if (mapped < 1 || mapped > draft.base.seq.length + 1) exact = false;
    return {position: mapped, exact};
  }

  function sequenceTextOffset(sequence, position) {
    const index = Math.max(0, Math.min(sequence.length - 1, position - 1));
    const row = Math.floor(index / 60), within = index % 60, rowStart = row * 60;
    const wideRowsBefore = Math.max(0, row - 166667);
    const prefixLength = Math.max(7, String(rowStart + 1).length) + 2;
    return row * 75 + wideRowsBefore + prefixLength + within + Math.floor(within / 10);
  }

  function scrollSequenceTo(element, sequence, position) {
    if (!sequence.length || !element.getBoundingClientRect().height) return false;
    const text = element.firstChild;
    if (!text || text.nodeType !== Node.TEXT_NODE || !text.length) return false;
    const offset = Math.min(text.length - 1, sequenceTextOffset(sequence, position));
    const range = document.createRange();
    range.setStart(text, offset); range.setEnd(text, Math.min(text.length, offset + 1));
    const target = range.getBoundingClientRect(), bounds = element.getBoundingClientRect();
    if (!target.height) return false;
    const scrollTarget = target.top - bounds.top + element.scrollTop - element.clientHeight * 0.35;
    element.scrollTop = Math.max(0, scrollTarget);
    return true;
  }

  function focusLatestEdit() {
    const operations = result?.operations || [];
    const operation = operations.length ? operations[operations.length - 1] : null;
    if (!operation) return true;
    const afterLength = String(operation.after || "").length;
    const recodePosition = operation.type === "codon_recode" ? operation.codon_changes?.[0]?.positions?.[0] : null;
    const designPosition = recodePosition || (afterLength
      ? operation.start + Math.min(afterLength - 1, Math.floor(afterLength / 2))
      : Math.min(operation.start, result.sequence.length));
    let focused = scrollSequenceTo(by("designFinalSequence"), result.sequence, designPosition);
    const base = toBasePosition(designPosition, operations);
    if (base.exact && base.position && draft.base.seq.length)
      focused = scrollSequenceTo(by("designBaseSequence"), draft.base.seq, base.position) || focused;
    return focused;
  }

  function renderResult() {
    by("designBaseSequence").textContent = draft ? sequenceText(draft.base.seq) : "";
    by("designFinalSequence").textContent = result ? sequenceText(result.sequence) : "";
    const diffCount = by("designDiffCount");
    if (draft && result) {
      let differences = 0;
      const before = draft.base.seq;
      const after = result.sequence;
      for (let i = 0; i < Math.max(before.length, after.length); i++)
        if (before[i] !== after[i]) differences++;
      diffCount.textContent = differences + " Δ";
    } else diffCount.textContent = "";
    renderLatestEdit();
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
    if (focusLatestEditOnRender) {
      focusLatestEditOnRender = false;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!focusLatestEdit()) focusLatestEditOnRender = true;
      }));
    }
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

  function captureChainPairDraft() {
    return {heavySource: by("chainPairHeavy").value, lightSource: by("chainPairLight").value,
      candidateLabel: by("chainPairCandidate").value, intent: by("chainPairIntent").value,
      savedPair: chainPairDraft?.savedPair || null};
  }

  function persistChainPairDraft() {
    chainPairDraft = captureChainPairDraft();
    if (!view) return;
    view.chainPairDraft = chainPairDraft;
    save().catch(report);
  }

  function renderChainPair() {
    if (!chainPairDraft) chainPairDraft = {heavySource: "", lightSource: "", candidateLabel: "", intent: "", savedPair: null};
    if (document.activeElement !== by("chainPairCandidate"))
      by("chainPairCandidate").value = chainPairDraft.candidateLabel || "";
    if (document.activeElement !== by("chainPairIntent"))
      by("chainPairIntent").value = chainPairDraft.intent || "";
    const valid = Boolean(by("chainPairHeavy").value && by("chainPairLight").value &&
      by("chainPairCandidate").value.trim() && by("chainPairIntent").value.trim());
    by("previewChainPair").disabled = !valid || chainPairSaving || chainPairPreviewing;
    by("saveChainPair").disabled = !chainPairPreview?.signature || chainPairSaving || chainPairPreviewing;
    by("exportChainPair").disabled = !chainPairDraft.savedPair?.pair_id || chainPairSaving || chainPairPreviewing;
    for (const id of ["chainPairHeavy", "chainPairLight", "chainPairCandidate", "chainPairIntent"])
      by(id).disabled = chainPairSaving;
    by("chainPairStatus").textContent = chainPairStatus;
    const box = by("chainPairReview");
    box.replaceChildren();
    box.hidden = !chainPairPreview;
    if (chainPairPreview) {
      box.append(node("strong", chainPairPreview.candidate_label + " · " + chainPairPreview.kind + " pair"));
      for (const [role, source] of [["Heavy", chainPairPreview.heavy], ["Light", chainPairPreview.light]]) {
        const card = node("section"); card.className = "chain-pair-card";
        card.append(node("strong", role + " · " + source.kind + " · " + source.length +
          (source.kind === "DNA" ? " nt" : " aa")));
        card.append(node("small", "Source · " + [source.dataset, source.candidate_label, source.label].filter(Boolean).join(" / ")));
        const annotationDetails = node("details"), annotationSummary = node("summary",
          "Inspect annotations · " + source.feature_count);
        annotationDetails.append(annotationSummary);
        for (const feature of source.feature_summary || []) {
          const annotation = node("p"); annotation.className = "chain-pair-annotation";
          annotation.append(node("strong", [feature.type, feature.label].filter(Boolean).join(" · ")));
          if (feature.location) annotation.append(node("small", "Location · " + feature.location));
          annotationDetails.append(annotation);
        }
        card.append(annotationDetails);
        const hashes = node("details"), hashesSummary = node("summary", "Inspect provenance hashes");
        hashes.append(hashesSummary);
        for (const [label, value] of [["Source file SHA-256", source.hash],
                                      ["Sequence SHA-256", source.sequence_sha256]]) {
          const row = node("p"); row.className = "chain-pair-hash-row";
          row.append(node("small", label));
          const hash = node("code", value || "Unavailable"); hash.className = "chain-pair-hash";
          row.append(hash); hashes.append(row);
        }
        card.append(hashes);
        for (const cds of source.cds_translations || []) {
          const note = node("small", "CDS · " + cds.label + " · source translation " +
            (cds.translation || "Unavailable") + (cds.issue ? " · " + cds.issue : ""));
          if (cds.issue) note.className = "design-validation-warning";
          card.append(note);
        }
        box.append(card);
      }
      for (const warning of chainPairPreview.warnings || []) {
        const note = node("p", warning); note.className = "design-validation-warning"; box.append(note);
      }
      const sequences = node("details"), summary = node("summary", "Inspect exact chain sequences");
      sequences.append(summary);
      for (const [role, source] of [["Heavy", chainPairPreview.heavy], ["Light", chainPairPreview.light]]) {
        const title = node("strong", role + " · " + source.length + (source.kind === "DNA" ? " nt" : " aa"));
        const sequence = node("pre", source.sequence); sequence.className = "chain-pair-sequence";
        sequences.append(title, sequence);
      }
      box.append(sequences);
      box.append(node("small", "Sequences and annotations will be copied unchanged. Structures and experimental observations are not reassigned."));
    }
    if (chainPairDraft.savedPair?.pair_id) {
      const saved = chainPairDraft.savedPair;
      box.hidden = false;
      const note = node("p", "Saved candidate: " + saved.candidate_label + " · paired FASTA contains Heavy and Light records.");
      note.className = "design-pair-saved"; box.append(note);
    }
  }

  async function previewChainPair() {
    if (!project) return;
    const fields = captureChainPairDraft(), session = project.session, ticket = ++chainPairTicket;
    persistChainPairDraft();
    chainPairPreviewing = true; chainPairStatus = "Checking the selected sources…"; renderChainPair();
    try {
      const response = await api().design_chain_pair_preview(session, fields.heavySource, fields.lightSource,
        fields.candidateLabel, fields.intent);
      if (project?.session !== session || ticket !== chainPairTicket) return;
      chainPairPreview = response; chainPairDraft = {...fields};
      chainPairStatus = "Review both source hashes and exact sequences before saving.";
      renderChainPair();
    } catch (error) {
      if (ticket === chainPairTicket) {
        chainPairPreview = null; chainPairStatus = error.message || String(error); renderChainPair();
      }
    } finally {
      if (ticket === chainPairTicket) { chainPairPreviewing = false; renderChainPair(); }
    }
  }

  async function saveChainPair() {
    if (!project || !chainPairPreview?.signature || chainPairSaving) return;
    const fields = captureChainPairDraft(), signature = chainPairPreview.signature, session = project.session;
    chainPairSaving = true; chainPairStatus = "Saving both chains and source history in one Project transaction…"; renderChainPair();
    try {
      const response = await api().design_chain_pair_commit(session, fields.heavySource, fields.lightSource,
        fields.candidateLabel, fields.intent, signature);
      if (project?.session !== session) return;
      chainPairDraft = {...fields, savedPair: {pair_id: response.pair_id, candidate_label: response.candidate_label,
        component_ids: response.component_ids, kind: response.kind}};
      chainPairPreview = null;
      view.chainPairDraft = chainPairDraft;
      const updatedProject = {...response.project, state: {...response.project.state, chainPairDraft}};
      await save();
      await window.projectUI.setProject(updatedProject);
      chainPairStatus = "Both chains were saved as separate components with shared pair history.";
      renderChainPair();
      msg("Saved " + response.candidate_label + " with explicit Heavy and Light components.");
    } catch (error) {
      chainPairStatus = error.message || String(error); renderChainPair();
    } finally {
      chainPairSaving = false; renderChainPair();
    }
  }

  async function exportChainPair() {
    const pairId = chainPairDraft?.savedPair?.pair_id;
    if (!project || !pairId) return;
    try {
      if (await api().export_design_chain_pair_fasta(project.session, pairId))
        msg("The paired FASTA was exported with both chains and their source hashes.");
    } catch (error) { report(error); }
  }

  function chainPairChanged() {
    chainPairTicket++; chainPairPreviewing = false; chainPairPreview = null; chainPairStatus = "";
    persistChainPairDraft(); renderChainPair();
  }

  function chainPairTyping() {
    chainPairTicket++; chainPairPreviewing = false; chainPairPreview = null; chainPairStatus = "";
    chainPairDraft = captureChainPairDraft();
    if (view) {
      view.chainPairDraft = chainPairDraft;
      clearTimeout(chainPairSaveTimer);
      chainPairSaveTimer = setTimeout(() => save().catch(report), 300);
    }
    renderChainPair();
  }

  function render() {
    rendering = true;
    by("designEmpty").hidden = Boolean(draft);
    by("designForm").hidden = !draft;
    by("designBase").disabled = Boolean(draft);
    by("loadDesignBase").disabled = Boolean(draft) || !by("designBase").value;
    if (draft) {
      const locked = draft.committedComponent != null || variantSaving;
      by("designBaseTitle").textContent = draft.base.candidate_label
        ? draft.base.candidate_label + " / " + draft.base.label : draft.base.label;
      by("designBaseSource").textContent = draft.base.dataset + " · " + draft.base.kind + " · " + draft.base.filename +
        " · SHA-256 " + draft.base.hash;
      by("designBaseStructure").hidden = draft.base.dataset !== "Project" || !draft.base.structures?.length;
      if (document.activeElement !== by("designIntent")) by("designIntent").value = draft.intent || "";
      if (document.activeElement !== by("designName")) by("designName").value = draft.name || draft.base.label + " design";
      if (document.activeElement !== by("designVariantDefinitions"))
        by("designVariantDefinitions").value = draft.variantDefinitions || "";
      if (document.activeElement !== by("designCandidate")) by("designCandidate").value = draft.candidate || "";
      by("designCandidate").disabled = locked;
      by("designName").disabled = locked;
      by("designIntent").disabled = locked;
      by("designOperation").disabled = locked;
      by("designStart").disabled = locked;
      by("designEnd").disabled = locked || by("designOperation").value === "insert";
      by("designValue").disabled = locked || by("designOperation").value === "delete";
      by("designReason").disabled = locked;
      by("applyDesignEdit").disabled = locked;
      by("undoDesignEdit").disabled = locked || !draft.operations.length;
      by("redoDesignEdit").disabled = locked || !draft.redoOperations?.length;
      by("resetDesignEdits").disabled = locked || !draft.operations.length;
      by("designLibraryPart").disabled = locked || !libraryParts.some(part => part.kind === draft.base.kind);
      by("designLibraryPosition").disabled = locked;
      by("insertLibraryPart").disabled = locked || !by("designLibraryPart").value;
      by("replaceLibraryPart").disabled = locked || !by("designLibraryPart").value;
      by("designVariantTools").disabled = locked;
      renderResult();
      by("designExport").disabled = !draft.operations.length || variantSaving;
      const savedVariants = Array.isArray(draft.committedComponents) && draft.committedComponents.length > 1;
      const previewedVariants = Boolean(variantPreview && variantPreviewSignature === variantSignature());
      by("designExportVariants").disabled = !savedVariants && (locked || !previewedVariants);
      by("designExportGenbank").hidden = draft.base.kind !== "DNA";
      by("designExportGenbank").disabled = !draft.operations.length || variantSaving;
      by("designAdd").disabled = !draft.operations.length || !by("designCandidate").value ||
        !by("designName").value.trim() || !by("designIntent").value.trim() || locked;
      const canPreviewVariants = draft.operations.length > 0 && Boolean(by("designCandidate").value) &&
        Boolean(by("designName").value.trim()) && Boolean(by("designVariantDefinitions").value.trim()) &&
        !locked;
      by("previewDesignVariants").disabled = !canPreviewVariants;
      by("addDesignVariants").disabled = !canPreviewVariants || !variantPreview ||
        variantPreviewSignature !== variantSignature();
      by("compareDesignBase").disabled = !draft.committedComponent;
    } else {
      by("designBaseTitle").textContent = "";
      by("designBaseSource").textContent = "";
      by("designCandidate").disabled = !project?.candidates.length;
      by("designCandidate").value = "";
      by("redoDesignEdit").disabled = true;
      by("designExport").disabled = true;
      by("designExportVariants").disabled = true;
      by("designExportGenbank").hidden = true;
      by("designExportGenbank").disabled = true;
      by("designAdd").disabled = true;
      by("designVariantTools").disabled = true;
      by("previewDesignVariants").disabled = true;
      by("addDesignVariants").disabled = true;
      by("compareDesignBase").disabled = true;
      renderResult();
    }
    renderCodonOptions();
    renderGraftControls();
    renderVariantPreview();
    renderChainPair();
    rendering = false;
  }

  async function preview() {
    if (!draft) return;
    const ticket = ++previewTicket;
    const candidate = by("designCandidate").value || null;
    const calculated = await api().design_preview(project.session, draft.base, draft.operations, candidate,
      draft.committedComponent || null);
    if (ticket !== previewTicket) return;
    result = calculated;
    render();
  }

  async function setOperations(operations, redoOperations=[]) {
    const ticket = ++previewTicket;
    const calculated = await api().design_preview(project.session, draft.base, operations,
      by("designCandidate").value || null);
    if (ticket !== previewTicket) return;
    graftTicket++;
    graftOptions = null;
    draft.operations = calculated.operations;
    draft.redoOperations = redoOperations;
    result = calculated;
    focusLatestEditOnRender = calculated.operations.length > 0;
    draft.committedComponent = null;
    draft.committedComponents = [];
    draft.intent = by("designIntent").value;
    draft.name = by("designName").value;
    draft.candidate = by("designCandidate").value;
    draft.variantDefinitions = by("designVariantDefinitions").value;
    clearVariantPreview();
    view.designDraft = {base: draft.base, operations: draft.operations, redoOperations: draft.redoOperations,
      intent: by("designIntent").value,
      name: by("designName").value, candidate: by("designCandidate").value,
      variantDefinitions: by("designVariantDefinitions").value};
    await save();
    render();
  }

  async function startFromSelection() {
    if (!project) return;
    try {
      const sourceId = by("designBase").value;
      if (!sourceId) return;
      const session = project.session, ticket = ++previewTicket;
      graftTicket++; graftOptions = null;
      const base = await api().design_source(session, sourceId);
      if (project?.session !== session || ticket !== previewTicket) return;
      const calculated = await api().design_preview(session, base, []);
      if (project?.session !== session || ticket !== previewTicket) return;
      clearVariantPreview();
      draft = {base, operations: [], redoOperations: [], intent: "", name: base.label + " design",
        candidate: "", variantDefinitions: "", committedComponents: []};
      sources();
      result = calculated;
      view.designDraft = {base, operations: [], redoOperations: [], intent: "", name: draft.name,
        candidate: "", variantDefinitions: "", committedComponents: []};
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
    const length = String(result?.sequence || "").length;
    const validRange = Number.isInteger(start) && start >= 1 && (type === "insert"
      ? start <= length + 1
      : Number.isInteger(end) && end >= start && end <= length);
    if (!validRange) {
      msg("Select a valid range within the current sequence.");
      return;
    }
    const operation = {type, start, end, value: type === "delete" ? "" : by("designValue").value,
      reason: by("designReason").value};
    try {
      await setOperations([...draft.operations, operation]);
      by("designReason").value = "";
      if (type !== "delete") by("designValue").value = "";
      msg("Design change applied and saved in the Project view state.");
    } catch (error) { report(error); }
  }

  async function generateCodonCandidate() {
    if (!draft || draft.committedComponent || !by("designCodonFeature").value) return;
    try {
      const operation = await api().design_codon_candidate(project.session, draft.base, draft.operations,
        Number(by("designCodonFeature").value), by("designCodonHost").value);
      await setOperations([...draft.operations, operation]);
      msg("CAI-guided synonymous candidate added to the Design draft. Review translation and each changed codon.");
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
      by("designOperation").value = "insert";
      by("designStart").value = String(start);
      by("designEnd").value = "";
      operationChanged();
      await setOperations([...draft.operations, {type: "insert", start, end: start - 1,
        value: detail.seq, reason: "Inserted from local Library", source: {
          id: detail.id, label: detail.label, category: detail.category, source_hash: detail.source_hash,
        }, source_features: detail.features || []}]);
      by("designValue").value = "";
      by("designReason").value = "";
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
        }, source_features: detail.features || []}]);
      by("designValue").value = "";
      by("designReason").value = "";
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
    previewTicket++; graftTicket++; graftOptions = null; clearVariantPreview();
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

  async function exportVariantBatchFasta() {
    if (!draft) return;
    try {
      let saved = false;
      if (Array.isArray(draft.committedComponents) && draft.committedComponents.length > 1) {
        saved = await api().export_fasta(project.session, draft.committedComponents);
      } else if (variantPreview && variantPreviewSignature === variantSignature()) {
        saved = await api().export_design_batch_fasta(project.session, draft.base, draft.operations,
          by("designVariantDefinitions").value, by("designIntent").value,
          by("designCandidate").value, by("designName").value);
      }
      if (saved) msg("All named variants saved together as a multi-record FASTA.");
    } catch (error) { report(error); }
  }

  async function exportGenbank() {
    if (!draft || !result || draft.base.kind !== "DNA") return;
    try {
      const saved = await api().export_design_genbank(project.session, draft.base, draft.operations,
        by("designIntent").value, by("designName").value);
      if (saved) msg("Annotated DNA exported as GenBank with its source and design history.");
    } catch (error) { report(error); }
  }

  async function addToProject() {
    if (!draft || !result || !by("designCandidate").value) return;
    try {
      const response = await api().design_commit(project.session, draft.base, draft.operations,
        by("designIntent").value, by("designCandidate").value, by("designName").value);
      draft.committedComponent = response.component_id;
      draft.committedComponents = [response.component_id];
      draft.variantDefinitions = by("designVariantDefinitions").value;
      view.designDraft = {base: draft.base, operations: draft.operations, redoOperations: draft.redoOperations || [],
        intent: by("designIntent").value, name: by("designName").value,
        candidate: by("designCandidate").value, variantDefinitions: draft.variantDefinitions,
        committedComponents: [response.component_id],
        committedComponent: response.component_id};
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

  async function previewVariants() {
    if (!draft || !draft.operations.length || draft.committedComponent) return;
    const definitions = by("designVariantDefinitions").value;
    const candidate = by("designCandidate").value;
    if (!definitions.trim() || !candidate || !by("designName").value.trim()) return;
    const ticket = ++variantTicket, signature = variantSignature(), session = project.session;
    draft.variantDefinitions = definitions;
    persistDraft();
    variantPreview = null; variantPreviewSignature = "";
    variantStatus = "Checking named substitutions against the displayed sequence…";
    renderVariantPreview();
    render();
    try {
      const calculated = await api().design_batch_preview(session, draft.base, draft.operations,
        definitions, candidate, by("designName").value);
      if (ticket !== variantTicket || project?.session !== session || signature !== variantSignature()) return;
      variantPreview = calculated;
      variantPreviewSignature = signature;
      variantStatus = "";
      render();
    } catch (error) {
      if (ticket !== variantTicket || signature !== variantSignature()) return;
      variantStatus = error.message || String(error);
      renderVariantPreview();
      render();
    }
  }

  async function addVariantsToProject() {
    if (!draft || !variantPreview || variantPreviewSignature !== variantSignature() || draft.committedComponent) return;
    const session = project.session;
    const definitions = by("designVariantDefinitions").value;
    try {
      variantSaving = true;
      variantStatus = "Saving all variants and their shared history…";
      renderVariantPreview(); render();
      const response = await api().design_batch_commit(session, draft.base, draft.operations, definitions,
        by("designIntent").value, by("designCandidate").value, by("designName").value);
      variantSaving = false;
      if (project?.session !== session) { render(); return; }
      const first = response.variants[0];
      draft.committedComponent = first.component_id;
      draft.committedComponents = response.variants.map(row => row.component_id);
      draft.variantDefinitions = definitions;
      view.designDraft = {base: draft.base, operations: draft.operations, redoOperations: draft.redoOperations || [],
        intent: by("designIntent").value, name: by("designName").value,
        candidate: by("designCandidate").value, variantDefinitions: definitions,
        committedComponents: draft.committedComponents,
        committedComponent: first.component_id};
      await save();
      const updatedProject = {...response.project, state: {...response.project.state, designDraft: view.designDraft}};
      await window.projectUI.setProject(updatedProject);
      await select(first.component_id, false);
      const referenceId = "design:" + first.component_id;
      if (draft.base.id !== first.component_id) {
        view.reference = referenceId; view.alignRecords = true; view.alignmentWindow = null;
        by("reference").value = referenceId;
        await readReference(); await save();
      }
      window.libraryUI.setWorkspaceMode("project");
      msg(response.variants.length + " independent variants added to the chosen candidate with individual sequences and shared source history retained.");
    } catch (error) {
      variantSaving = false;
      variantStatus = error.message || String(error);
      renderVariantPreview(); render();
    }
  }

  async function openBaseStructure() {
    if (!draft?.base || draft.base.dataset !== "Project" || !draft.base.structures?.length) return;
    window.libraryUI.setWorkspaceMode("project");
    await select(draft.base.id, false);
    msg("Viewing the selected base structure only; this is not a mutant structure.");
  }

  function setProjectData(data) {
    clearVariantPreview();
    previewTicket++; graftTicket++; graftOptions = null;
    chainPairTicket++; chainPairPreviewing = false; chainPairSaving = false; chainPairPreview = null;
    const savedPairDraft = data?.state?.chainPairDraft;
    chainPairDraft = savedPairDraft && typeof savedPairDraft === "object"
      ? {...savedPairDraft, savedPair: savedPairDraft.savedPair || null}
      : {heavySource: "", lightSource: "", candidateLabel: "", intent: "", savedPair: null};
    chainPairStatus = chainPairDraft.savedPair ? "Saved paired candidate is ready to export." : "";
    result = null;
    focusLatestEditOnRender = false;
    const saved = data?.state?.designDraft;
    if (saved?.base && typeof saved.base.seq === "string") {
      draft = {...saved, operations: Array.isArray(saved.operations) ? saved.operations : [],
        redoOperations: Array.isArray(saved.redoOperations) ? saved.redoOperations : [],
        variantDefinitions: typeof saved.variantDefinitions === "string" ? saved.variantDefinitions : "",
        committedComponents: Array.isArray(saved.committedComponents) ? saved.committedComponents : []};
      focusLatestEditOnRender = draft.operations.length > 0;
    } else draft = null;
    sources();
    render();
    if (draft) preview().catch(report);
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
  by("chainPairHeavy").addEventListener("change", chainPairChanged);
  by("chainPairLight").addEventListener("change", chainPairChanged);
  by("chainPairCandidate").addEventListener("input", chainPairTyping);
  by("chainPairIntent").addEventListener("input", chainPairTyping);
  by("chainPairCandidate").addEventListener("change", chainPairChanged);
  by("chainPairIntent").addEventListener("change", chainPairChanged);
  by("previewChainPair").addEventListener("click", previewChainPair);
  by("saveChainPair").addEventListener("click", saveChainPair);
  by("exportChainPair").addEventListener("click", exportChainPair);
  by("loadDesignBase").addEventListener("click", startFromSelection);
  by("newDesign").addEventListener("click", newDesign);
  by("applyDesignEdit").addEventListener("click", applyEdit);
  by("generateDesignCodons").addEventListener("click", generateCodonCandidate);
  by("designCodonFeature").addEventListener("change", renderCodonOptions);
  by("designCodonHost").addEventListener("change", renderCodonOptions);
  by("designOperation").addEventListener("change", operationChanged);
  by("undoDesignEdit").addEventListener("click", removeLast);
  by("redoDesignEdit").addEventListener("click", redoLast);
  by("resetDesignEdits").addEventListener("click", resetEdits);
  by("insertLibraryPart").addEventListener("click", insertLibraryPart);
  by("replaceLibraryPart").addEventListener("click", replaceWithLibraryPart);
  by("designLibraryPart").addEventListener("change", () => render());
  by("loadDesignCdrDomains").addEventListener("click", loadGraftDomains);
  by("applyDesignCdrGraft").addEventListener("click", applyCdrGraft);
  by("designCdrSource").addEventListener("change", () => {
    graftTicket++; graftOptions = null; by("designCdrStatus").textContent = ""; render();
  });
  by("designCdrScheme").addEventListener("change", () => {
    graftTicket++; graftOptions = null; by("designCdrStatus").textContent = ""; render();
    if (draft && by("designCdrSource").value) loadGraftDomains().catch(report);
  });
  by("designCdrRegion").addEventListener("change", () => { renderGraftControls(); });
  by("designCdrTargetDomain").addEventListener("change", () => { renderGraftControls(); });
  by("designCdrDonorDomain").addEventListener("change", renderGraftPreview);
  by("designCandidate").addEventListener("change", () => {
    if (draft && !rendering) {
      draft.candidate = by("designCandidate").value; clearVariantPreview(); persistDraft(); preview().catch(report);
    }
    else render();
  });
  by("designName").addEventListener("input", () => {
    if (draft) draft.name = by("designName").value;
    clearVariantPreview(); render();
  });
  by("designName").addEventListener("change", persistDraft);
  by("designIntent").addEventListener("input", () => {
    if (draft) draft.intent = by("designIntent").value;
    clearVariantPreview(); render();
  });
  by("designIntent").addEventListener("change", persistDraft);
  by("designVariantDefinitions").addEventListener("input", () => {
    if (draft) draft.variantDefinitions = by("designVariantDefinitions").value;
    clearVariantPreview(); render();
  });
  by("designVariantDefinitions").addEventListener("change", persistDraft);
  by("previewDesignVariants").addEventListener("click", previewVariants);
  by("addDesignVariants").addEventListener("click", addVariantsToProject);
  by("designExport").addEventListener("click", exportFasta);
  by("designExportVariants").addEventListener("click", exportVariantBatchFasta);
  by("designExportGenbank").addEventListener("click", exportGenbank);
  by("designAdd").addEventListener("click", addToProject);
  by("designBaseStructure").addEventListener("click", openBaseStructure);
  by("compareDesignBase").addEventListener("click", () => window.libraryUI.setWorkspaceMode("project"));

  window.designUI = {setProject: setProjectData, setLibraryParts, activate};
  if (project) setProjectData(project);
  else render();
})();
