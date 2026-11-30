// Antibody Insight — Interactive High-Fidelity Prototype & State Controller (Iteration 2)
(() => {
  const D = window.AB_DATA;
  const byId = id => document.getElementById(id);

  // Application State (shared single source of truth across all 4 panes)
  const S = {
    module: "project",       // project | library | design | settings
    theme: "light",          // light | dark
    aiOpen: false,
    focusMode: "default",    // default | sequences | structures | quant
    colPreset: "developability", // developability | expression | qc
    expanded: new Set(["mab01"]),
    activeCand: "mab01",
    compareCand: "mab02",
    activeComp: "mab01_hc",
    selectedPos: 99,         // 1-based VH residue position (99 = W99 / IMGT 107 in CDR-H3)
    rangeStart: 97,          // CDR-H3 start
    rangeEnd: 109,           // CDR-H3 end
    seqMode: "align",        // align | dna | plasmid
    scheme: "IMGT",
    seqColorBy: "region",    // region | property | conservation | plddt
    seqRegion: "cdr3",       // all | cdr1 | cdr2 | cdr3 | custom
    plotMode: "scatter",     // scatter | bar | ref | pca
    xMetric: "sap",
    yMetric: "agg40",
    showRefOverlay: true,
    structLayout: "overlay", // overlay | side | single
    structRep: "cartoon",    // cartoon | surface | stick
    structColor: "candidate",// candidate | cdr | hydropathy | sap | plddt
    structModel: "mab01_af3",
    syncCam: true,
    plasmidZoom: 75,         // 0..100
    selectedLibId: "lib-sp2",
    filterText: "",
    motifText: ""
  };

  function applyUrlState() {
    const p = new URLSearchParams(location.search);
    const st = p.get("state") || "01";
    const th = p.get("theme");
    if (th === "dark" || st === "01b") S.theme = "dark";

    switch (st) {
      case "01":
      case "01b":
        S.module = "project"; S.focusMode = "default"; S.seqMode = "align";
        S.seqRegion = "cdr3"; S.plotMode = "scatter"; S.structLayout = "overlay";
        S.structRep = "cartoon"; S.structColor = "candidate"; S.aiOpen = false;
        break;
      case "02":
        S.module = "project"; S.focusMode = "sequences"; S.seqMode = "align";
        S.seqRegion = "custom"; S.rangeStart = 89; S.rangeEnd = 114;
        S.selectedPos = 99; S.seqColorBy = "region";
        S.expanded = new Set(["mab01", "mab02"]);
        break;
      case "03":
        S.module = "project"; S.focusMode = "sequences"; S.seqMode = "plasmid";
        S.activeComp = "mab01_pdna"; S.selectedPos = 99;
        S.expanded = new Set(["mab01"]);
        break;
      case "04":
        S.module = "project"; S.focusMode = "structures"; S.structLayout = "side";
        S.structRep = "surface"; S.structColor = "hydropathy";
        break;
      case "05":
        S.module = "project"; S.focusMode = "quant"; S.colPreset = "developability";
        S.expanded = new Set(["mab01", "mab02", "adc07"]);
        S.plotMode = "scatter"; S.showRefOverlay = true;
        break;
      case "06":
        S.module = "library"; S.selectedLibId = "lib-sp2";
        break;
      case "07":
        S.module = "design";
        break;
      case "08":
        S.module = "project"; S.focusMode = "default"; S.aiOpen = true;
        S.activeCand = "mab01"; S.compareCand = "mab04";
        S.selectedPos = 105; // Y105W (IMGT 113) in mAb-04!
        S.expanded = new Set(["mab01"]);
        break;
    }
  }

  function themeVal(light, dark) {
    return S.theme === "dark" ? dark : light;
  }

  function fmtMetric(m, key) {
    if (!m) return `<span class="missing-val">—</span>`;
    if (key === "tap") {
      const cls = m.val > 0 ? "risk-high" : "risk-low";
      return `<span class="${cls}">${m.label}</span>`;
    }
    if (m.mean !== undefined) {
      if (m.mean === null) return `<span class="missing-val" title="${m.source || 'Missing'}">—</span>`;
      const sd = m.sd !== null ? ` <small style="color:var(--text-muted)">±${m.sd}</small>` : "";
      return `${m.mean.toFixed(key === "kd" || key === "agg40" ? 2 : 1)}${sd}`;
    }
    if (m.val === null || m.val === undefined) return `<span class="missing-val">—</span>`;
    return `${m.val}`;
  }

  // 1. ANTIBODIES GRID (fits cleanly at 39% width with zero horizontal clipping; shows full columns in quant focus)
  function renderAntibodies() {
    const el = byId("antibodiesBody");
    const compactMode = S.focusMode !== "quant";

    const presetCols = {
      developability: compactMode ? [
        { key: "agg40", label: "Agg 40°C", unit: "%", prov: "EXP", group: "Experimental" },
        { key: "kd", label: "KD", unit: "nM", prov: "EXP", group: "Experimental" },
        { key: "sap", label: "SAP", unit: "a.u.", prov: "EXT", group: "Computed" },
        { key: "tap", label: "TAP", unit: "flag", prov: "INT", group: "Computed" }
      ] : [
        { key: "agg40", label: "Agg 40°C", unit: "%", prov: "EXP", group: "Experimental" },
        { key: "kd", label: "KD", unit: "nM", prov: "EXP", group: "Experimental" },
        { key: "titerCHO", label: "Titer CHO", unit: "mg/L", prov: "EXP", group: "Experimental" },
        { key: "sap", label: "SAP", unit: "a.u.", prov: "EXT", group: "Computed" },
        { key: "tap", label: "TAP", unit: "flag", prov: "INT", group: "Computed" },
        { key: "pi", label: "pI", unit: "pH", prov: "INT", group: "Computed" }
      ],
      expression: [
        { key: "titerCHO", label: "Titer (CHO)", unit: "mg/L", prov: "EXP", group: "Experimental" },
        { key: "titerHEK", label: "Titer (HEK)", unit: "mg/L", prov: "EXP", group: "Experimental" },
        { key: "cai", label: "CAI", unit: "Hu", prov: "INT", group: "Computed" },
        { key: "gc", label: "GC%", unit: "%", prov: "INT", group: "Computed" }
      ],
      qc: [
        { key: "cai", label: "CAI", unit: "Hu", prov: "INT", group: "Computed" },
        { key: "gc", label: "GC%", unit: "%", prov: "INT", group: "Computed" },
        { key: "pi", label: "pI", unit: "pH", prov: "INT", group: "Computed" },
        { key: "sap", label: "SAP", unit: "a.u.", prov: "EXT", group: "Computed" }
      ]
    }[S.colPreset];

    const expCols = presetCols.filter(c => c.group === "Experimental");
    const compCols = presetCols.filter(c => c.group === "Computed");

    const needle = S.filterText.trim().toLowerCase();
    const rows = D.candidates.filter(c =>
      !needle || c.name.toLowerCase().includes(needle) || c.format.toLowerCase().includes(needle) || c.intent.toLowerCase().includes(needle)
    );
    byId("abCount").textContent = String(rows.length);

    const showStatusCol = !compactMode;
    const idColSpan = showStatusCol ? 3 : 2;

    let html = `<table class="ab-table"><thead>
      <tr>
        <th class="group-th group-id" colspan="${idColSpan}">Candidate &amp; Format</th>
        ${expCols.length ? `<th class="group-th group-exp" colspan="${expCols.length}">Experimental · Lab</th>` : ""}
        ${compCols.length ? `<th class="group-th group-comp" colspan="${compCols.length}">Computed · INT/EXT</th>` : ""}
      </tr>
      <tr>
        <th>Candidate</th>
        <th>Format</th>
        ${showStatusCol ? `<th>Status</th>` : ""}
        ${presetCols.map(c => `<th class="num">${c.label}<div class="col-sub"><span class="prov-tag prov-${c.prov}">${c.prov}</span><span>${c.unit}</span></div></th>`).join("")}
      </tr>
    </thead><tbody>`;

    for (const c of rows) {
      const isOpen = S.expanded.has(c.id);
      const isPri = c.id === S.activeCand;
      const isCmp = c.id === S.compareCand;
      const rowCls = ["parent-row", isPri ? "selected-primary" : "", isCmp ? "selected-compare" : ""].filter(Boolean).join(" ");
      const tagRole = isPri ? `<span class="prov-tag prov-INT">A</span>` : (isCmp ? `<span class="prov-tag prov-EXP">B</span>` : "");
      const shortFmt = c.format.replace(" (Nanobody)", "").replace(" (1+1)", "");

      html += `<tr class="${rowCls}" data-cand="${c.id}">
        <td>
          <div class="cand-cell">
            <button class="tree-toggle" data-toggle="${c.id}" aria-label="Expand components">${isOpen ? "▾" : "▸"}</button>
            <span class="cand-dot" style="background:${c.color}"></span>
            <strong>${c.name}</strong>
            ${tagRole}
          </div>
        </td>
        <td><span class="fmt-badge">${shortFmt}</span></td>
        ${showStatusCol ? `<td style="color:var(--text-sec)">${c.status}</td>` : ""}
        ${presetCols.map(col => `<td class="num ${col.key === S.xMetric || col.key === S.yMetric ? 'cell-selected' : ''}">${fmtMetric(c.metrics[col.key], col.key)}</td>`).join("")}
      </tr>`;

      if (isOpen) {
        for (const comp of c.components) {
          const compActive = comp.id === S.activeComp ? "active-comp" : "";
          const lenStr = comp.fullLen ? `${comp.fullLen} ${comp.kind === "DNA" ? "bp" : "aa"}` : "DAR 3.8";
          html += `<tr class="child-row ${compActive}" data-comp="${comp.id}" data-cand="${c.id}">
            <td><div class="child-indent"><span class="kind-chip">${comp.kind}</span><span>${comp.label}</span></div></td>
            <td class="mono" style="font-size:10px">${lenStr}</td>
            ${showStatusCol ? `<td style="font-size:10px">${comp.sp || "—"}</td>` : ""}
            ${presetCols.map(col => {
              if (col.key === "cai") return `<td class="num mono">${comp.cai ?? "—"}</td>`;
              if (col.key === "gc") return `<td class="num mono">${comp.gc != null ? comp.gc + "%" : "—"}</td>`;
              if (col.key === "pi") return `<td class="num mono">${comp.pi ?? "—"}</td>`;
              return `<td class="num missing-val">—</td>`;
            }).join("")}
          </tr>`;
        }
      }
    }
    html += `</tbody></table>`;
    el.innerHTML = html;

    el.querySelectorAll("[data-toggle]").forEach(btn => {
      btn.addEventListener("click", e => {
        e.stopPropagation();
        const id = btn.dataset.toggle;
        if (S.expanded.has(id)) S.expanded.delete(id); else S.expanded.add(id);
        renderAntibodies();
      });
    });
    el.querySelectorAll("tr.parent-row").forEach(tr => {
      tr.addEventListener("click", () => {
        const id = tr.dataset.cand;
        if (id !== S.activeCand) { S.compareCand = S.activeCand; S.activeCand = id; }
        renderAll();
      });
    });
    el.querySelectorAll("tr.child-row").forEach(tr => {
      tr.addEventListener("click", () => {
        S.activeCand = tr.dataset.cand;
        S.activeComp = tr.dataset.comp;
        if (S.activeComp.endsWith("pdna")) S.seqMode = "plasmid";
        renderAll();
      });
    });
  }

  // 2. SEQUENCES PANE (Merged Region Spans, Rich Tracks, Identity Matrix in Expanded View)
  function renderSequences() {
    const sub = byId("seqSubbar");
    const body = byId("sequencesBody");
    const imgtItem = D.IMGT_VH[S.selectedPos - 1] || { imgt: S.selectedPos, region: "FR" };

    if (S.seqMode === "plasmid") {
      sub.innerHTML = `
        <div class="region-pills">
          <span class="prov-tag prov-INT">.dna</span>
          <strong style="font-size:11px">pAb-01-HC.dna</strong>
          <span style="color:var(--text-muted);font-size:11px">7,420 bp · Circular · CMV-huIgκ-VH-hIgG1</span>
        </div>
        <div class="seq-telemetry mono">
          <span>CDS: nt 895–2,310 (+)</span>
          <span>SP Cleavage: Cys22 | Glu1 (nt 960/961)</span>
          <span class="prov-tag prov-INT">100% Frame OK</span>
        </div>`;
      renderPlasmidView(body);
      return;
    }

    if (S.seqMode === "dna") {
      sub.innerHTML = `
        <div class="region-pills">
          <button class="reg-pill ${S.seqRegion==='cdr3'?'active':''}" data-reg="cdr3">CDR-H3 (nt 355–393)</button>
          <button class="reg-pill sp" data-reg="sp">SP (nt 1–66)</button>
          <span style="color:var(--text-muted);font-size:11px;margin-left:4px">Ref: mAb-01 WT DNA</span>
        </div>
        <div class="seq-telemetry mono">
          <span>Sel: Codon ${S.selectedPos} (${D.VH_WT[S.selectedPos-1]})</span>
          <span>mAb-03 Opt vs WT: 100% AA id · 76.4% DNA id</span>
        </div>`;
      renderDnaCodonView(body);
      return;
    }

    const start = S.seqRegion === "cdr1" ? 24 : S.seqRegion === "cdr2" ? 49 : S.seqRegion === "cdr3" ? 94 : (S.seqRegion === "custom" ? S.rangeStart : 91);
    const end   = S.seqRegion === "cdr1" ? 38 : S.seqRegion === "cdr2" ? 63 : S.seqRegion === "cdr3" ? 113 : (S.seqRegion === "custom" ? S.rangeEnd : 116);
    const len = end - start + 1;
    const cmpCandObj = D.candidates.find(c => c.id === S.compareCand) || D.candidates[1];

    sub.innerHTML = `
      <div class="region-pills">
        <button class="reg-pill ${S.seqRegion==='cdr1'?'active':''}" data-reg="cdr1">CDR-H1</button>
        <button class="reg-pill ${S.seqRegion==='cdr2'?'active':''}" data-reg="cdr2">CDR-H2</button>
        <button class="reg-pill ${S.seqRegion==='cdr3'?'active':''}" data-reg="cdr3">CDR-H3</button>
        <button class="reg-pill ${S.seqRegion==='custom'?'active':''}" data-reg="custom">FR3–CDR3–FR4 (89–114)</button>
        <span style="color:var(--text-muted);font-size:11px;margin-left:6px">Ref: <strong>mAb-01 WT</strong></span>
      </div>
      <div class="seq-telemetry mono">
        <span>Pos <strong>${S.selectedPos}</strong> (${S.scheme} ${imgtItem.imgt} · ${imgtItem.region})</span>
        <span>${len} aa · ${cmpCandObj.name}: ${S.compareCand==='mab04'?'98.3%':'99.2%'} id</span>
      </div>`;

    sub.querySelectorAll("[data-reg]").forEach(b => {
      b.addEventListener("click", () => { S.seqRegion = b.dataset.reg; renderSequences(); });
    });

    const alignRows = [
      { id: "mab01", name: "mAb-01 WT · HC", color: "#0F766E", seq: D.VH_WT, idPct: "Ref" },
      { id: "mab02", name: "mAb-02 W99F · HC", color: "#D97706", seq: D.VH_W99F, idPct: "99.2%" },
      { id: "mab03", name: "mAb-03 Opt · HC", color: "#2563EB", seq: D.VH_WT, idPct: "100%" },
      { id: "mab04", name: "mAb-04 I51L/Y105W", color: "#DC2626", seq: D.VH_I51L, idPct: "98.3%" },
      { id: "bsab06", name: "BsAb-06 HC-A", color: "#059669", seq: D.VH_WT.slice(0,99)+"A"+D.VH_WT.slice(100), idPct: "99.2%" }
    ];

    const positions = [];
    for (let p = start; p <= end; p++) positions.push(p);

    // Group contiguous region spans so labels never clip!
    const spans = [];
    for (const p of positions) {
      const r = D.IMGT_VH[p - 1]?.region || "FR";
      if (spans.length && spans[spans.length - 1].reg === r) {
        spans[spans.length - 1].count++;
      } else {
        spans.push({ reg: r, count: 1 });
      }
    }

    let html = `<div class="aln-wrap">`;
    html += `<div class="aln-row"><div class="aln-label"><span style="color:var(--text-muted);font-size:10px;font-weight:600">REGION · ${S.scheme}</span></div><div class="aln-cells">`;
    for (const sp of spans) {
      const cls = sp.reg === "CDR1" ? "band-cdr1" : sp.reg === "CDR2" ? "band-cdr2" : sp.reg === "CDR3" ? "band-cdr3" : "band-fr";
      const w = sp.count * 21 - 1;
      const lbl = sp.count >= 3 ? (sp.reg === "CDR3" ? "CDR-H3 (13 aa)" : sp.reg) : sp.reg.replace("FR", "");
      html += `<div class="band-span ${cls}" style="width:${w}px">${lbl}</div>`;
    }
    html += `</div></div>`;

    // Ruler row
    html += `<div class="aln-row"><div class="aln-label"><span style="color:var(--text-muted);font-size:10px">${S.scheme} / Seq #</span></div><div class="aln-cells">`;
    for (const p of positions) {
      const im = D.IMGT_VH[p - 1]?.imgt || p;
      const show = (p === S.selectedPos || p % 5 === 0 || p === start);
      const selCol = p === S.selectedPos ? "sel-col" : "";
      html += `<div class="ruler-cell ${selCol}">${show ? im : "·"}</div>`;
    }
    html += `</div></div>`;

    // Sequence Logo / Conservation
    html += `<div class="aln-row"><div class="aln-label"><span style="color:var(--text-muted);font-size:10px">Conservation</span></div><div class="aln-cells">`;
    for (const p of positions) {
      const chars = alignRows.map(r => r.seq[p - 1]);
      const counts = {};
      chars.forEach(ch => counts[ch] = (counts[ch] || 0) + 1);
      const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
      const frac = top[1] / alignRows.length;
      const h = Math.round(8 + frac * 18);
      const cls = frac === 1 ? "high" : "var";
      html += `<div class="logo-cell"><div class="logo-bar ${cls}" style="height:${h}px">${top[0]}</div></div>`;
    }
    html += `</div></div>`;

    // Aligned AA rows
    for (const r of alignRows) {
      const isActiveRow = r.id === S.activeCand || r.id === S.compareCand;
      html += `<div class="aln-row"><div class="aln-label">
        <span class="aln-name"><span class="cand-dot" style="background:${r.color}"></span><span style="${isActiveRow?'color:var(--text-main)':'color:var(--text-sec)'}">${r.name}</span></span>
        <span class="aln-id">${r.idPct}</span>
      </div><div class="aln-cells">`;

      for (const p of positions) {
        const aa = r.seq[p - 1];
        const wtAa = D.VH_WT[p - 1];
        const reg = D.IMGT_VH[p - 1]?.region || "FR";
        let cls = "res-cell";
        if (S.seqColorBy === "region") {
          if (reg === "CDR1") cls += " cdr1";
          else if (reg === "CDR2") cls += " cdr2";
          else if (reg === "CDR3") cls += " cdr3";
        }
        if (aa !== wtAa) cls += " diff";
        if (p === S.selectedPos && isActiveRow) cls += " selected";

        html += `<div class="${cls}" data-pos="${p}" title="${r.name} · Seq ${p} (IMGT ${D.IMGT_VH[p-1]?.imgt}) : ${aa}">${aa}</div>`;
      }
      html += `</div></div>`;
    }

    // Aligned Quantitative Positional Tracks
    html += `<div class="track-row" style="margin-top:8px"><div class="aln-label"><span style="font-size:10.5px;color:var(--text-sec)">KD Hydropathy <span class="prov-tag prov-INT">INT</span></span></div><div class="track-bars">`;
    for (const p of positions) {
      const v = D.KD[D.VH_WT[p - 1]] ?? 0;
      const h = Math.max(3, Math.round((Math.abs(v) / 4.5) * 18));
      const col = v >= 0 ? "#EA580C" : "#2563EB";
      html += `<div class="tbar-col mid" title="Pos ${p} KD=${v}"><div class="tbar-fill" style="height:${h}px;background:${col};opacity:${p===S.selectedPos?1:0.72}"></div></div>`;
    }
    html += `</div></div>`;

    html += `<div class="track-row"><div class="aln-label"><span style="font-size:10.5px;color:var(--text-sec)">SAP Patch (WT vs ${S.compareCand==='mab04'?'DM':'F99'}) <span class="prov-tag prov-EXT">EXT</span></span></div><div class="track-bars">`;
    for (const p of positions) {
      const vWt = D.tracks.sapWT[p - 1] || 0.1;
      const vMut = D.tracks.sapW99F[p - 1] || 0.1;
      const h1 = Math.max(2, Math.round(vWt * 14));
      const h2 = Math.max(2, Math.round(vMut * 14));
      html += `<div class="tbar-col" style="gap:1px" title="Pos ${p} SAP WT=${vWt} / W99F=${vMut}">
        <div style="width:6px;height:${h1}px;background:#0F766E;border-radius:1px"></div>
        <div style="width:6px;height:${h2}px;background:#D97706;border-radius:1px"></div>
      </div>`;
    }
    html += `</div></div>`;

    html += `<div class="track-row"><div class="aln-label"><span style="font-size:10.5px;color:var(--text-sec)">AF3 pLDDT <span class="prov-tag prov-EXT">EXT</span></span></div><div class="track-bars">`;
    for (const p of positions) {
      const pl = D.tracks.plddt[p - 1] || 90;
      const h = Math.round(((pl - 60) / 40) * 18);
      const col = pl >= 90 ? "#0284C7" : "#38BDF8";
      html += `<div class="tbar-col" title="Pos ${p} pLDDT=${pl}"><div class="tbar-fill" style="height:${Math.max(4,h)}px;background:${col};opacity:0.8"></div></div>`;
    }
    html += `</div></div>`;

    // When Sequences pane is expanded (State 02), display Pairwise Identity Matrix & Selected Region Summary!
    if (S.focusMode === "sequences") {
      html += `<div class="id-matrix-box">
        <div>
          <div style="font-size:11px;font-weight:650;margin-bottom:4px;color:var(--text-main)">Regional Identity vs mAb-01 WT <span class="prov-tag prov-INT">INT</span></div>
          <table class="mini-matrix">
            <thead><tr><th>Candidate</th><th>Full VH</th><th>CDR-H1</th><th>CDR-H2</th><th>CDR-H3</th><th>DNA (CDS)</th></tr></thead>
            <tbody>
              <tr><td style="text-align:left;font-weight:600">mAb-02 W99F</td><td>99.2% (119/120)</td><td>100%</td><td>100%</td><td class="hi">92.3% (12/13)</td><td>99.2%</td></tr>
              <tr><td style="text-align:left;font-weight:600">mAb-03 Opt</td><td class="hi">100% (120/120)</td><td>100%</td><td>100%</td><td>100% (13/13)</td><td class="hi">76.4% (Syn.)</td></tr>
              <tr><td style="text-align:left;font-weight:600">mAb-04 I51L/Y105W</td><td>98.3% (118/120)</td><td>100%</td><td class="hi">87.5%</td><td class="hi">92.3% (12/13)</td><td>98.6%</td></tr>
              <tr><td style="text-align:left;font-weight:600">BsAb-06 HC-A</td><td>99.2% (119/120)</td><td>100%</td><td>100%</td><td class="hi">92.3% (12/13)</td><td>99.4%</td></tr>
            </tbody>
          </table>
        </div>
        <div>
          <div style="font-size:11px;font-weight:650;margin-bottom:4px;color:var(--text-main)">Selected Window &amp; Residue Telemetry</div>
          <table class="mini-matrix">
            <thead><tr><th>Attribute</th><th>mAb-01 WT</th><th>mAb-02 W99F</th></tr></thead>
            <tbody>
              <tr><td style="text-align:left">Active Pos (IMGT 107 / Seq 99)</td><td class="mono">W (TGG) · KD -0.9</td><td class="mono hi">F (TTC) · KD +2.8</td></tr>
              <tr><td style="text-align:left">CDR-H3 Net Charge (pH 7.0)</td><td class="mono">-1.0</td><td class="mono">-1.0</td></tr>
              <tr><td style="text-align:left">CDR-H3 Mean SAP (EXT)</td><td class="mono">0.78 a.u.</td><td class="mono hi">0.34 a.u.</td></tr>
              <tr><td style="text-align:left">Germline Hit (Human IGHV3-23*01)</td><td class="mono">88.8% (FR1–FR3)</td><td class="mono">88.8% (FR1–FR3)</td></tr>
            </tbody>
          </table>
        </div>
      </div>`;
    }

    html += `</div>`;
    body.innerHTML = html;

    body.querySelectorAll(".res-cell[data-pos]").forEach(cell => {
      cell.addEventListener("click", () => {
        S.selectedPos = Number(cell.dataset.pos);
        renderSequences();
        renderStructures();
        updateStatusBar();
      });
    });
  }

  function renderDnaCodonView(body) {
    const start = 94, end = 113;
    let html = `<div class="aln-wrap">`;
    const rows = [
      { name: "mAb-01 WT", color: "#0F766E", seq: D.VH_WT, table: D.CODON_TABLE_WT, cai: "0.84" },
      { name: "mAb-02 W99F", color: "#D97706", seq: D.VH_W99F, table: D.CODON_TABLE_WT, cai: "0.84" },
      { name: "mAb-03 Opt (Syn.)", color: "#2563EB", seq: D.VH_WT, table: D.CODON_TABLE_OPT, cai: "0.94" }
    ];
    for (const r of rows) {
      html += `<div class="aln-row" style="margin-bottom:4px"><div class="aln-label">
        <span class="aln-name"><span class="cand-dot" style="background:${r.color}"></span>${r.name}</span>
        <span class="aln-id">CAI ${r.cai}</span>
      </div><div class="codon-strip" style="padding:0">`;
      for (let p = start; p <= end; p++) {
        const aa = r.seq[p - 1], wtAa = D.VH_WT[p - 1];
        const codon = r.table[aa], wtCodon = D.CODON_TABLE_WT[wtAa];
        const isDiff = codon !== wtCodon, isSel = p === S.selectedPos;
        const cls = ["codon-box", isDiff ? "diff" : "", isSel ? "sel" : ""].filter(Boolean).join(" ");
        html += `<div class="${cls}" data-pos="${p}"><div class="c-num">${p}</div><div class="c-aa">${aa}</div><div class="c-dna">${codon}</div></div>`;
      }
      html += `</div></div>`;
    }
    html += `</div>`;
    body.innerHTML = html;
  }

  // 2b. PLASMID CIRCULAR + LINEAR ZOOM TO CODON VIEW
  function renderPlasmidView(body) {
    const cx = 120, cy = 120, r = 82, total = 7420;
    const polar = (bp, rad) => {
      const ang = (bp / total) * Math.PI * 2 - Math.PI / 2;
      return [cx + rad * Math.cos(ang), cy + rad * Math.sin(ang)];
    };
    const arcPath = (s, e, rad) => {
      const [x1, y1] = polar(s, rad), [x2, y2] = polar(e, rad);
      const large = (e - s) > total / 2 ? 1 : 0;
      return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${rad} ${rad} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    };

    const arcs = D.plasmidFeatures.map(f =>
      `<path d="${arcPath(f.start, f.end, r)}" fill="none" stroke="${f.color}" stroke-width="${f.kind==='vh'||f.kind==='sp'||f.kind==='cdr'?10:7}" stroke-linecap="butt"><title>${f.name} (${f.start}–${f.end} bp)</title></path>`
    ).join("");

    const ticks = D.restrictionSites.map(rs => {
      const [x1, y1] = polar(rs.pos, r + 6), [x2, y2] = polar(rs.pos, r + 15), [xt, yt] = polar(rs.pos, r + 24);
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--text-muted)" stroke-width="1"/>
              <text x="${xt.toFixed(1)}" y="${yt.toFixed(1)}" font-size="8.5" fill="var(--text-sec)" text-anchor="middle" dominant-baseline="middle">${rs.name}</text>`;
    }).join("");

    const spSlice = D.SP_AA.slice(16);
    const vhSlice = D.VH_WT.slice(0, 10);
    const precursorCodons = [];
    for (let i = 0; i < spSlice.length; i++) {
      const aa = spSlice[i];
      precursorCodons.push({ pre: 17 + i, mat: null, region: "SP", aa, dna: D.CODON_TABLE_WT[aa], nt: 943 + i * 3 });
    }
    for (let i = 0; i < vhSlice.length; i++) {
      const aa = vhSlice[i];
      precursorCodons.push({ pre: 23 + i, mat: 1 + i, region: "VH FR1", aa, dna: D.CODON_TABLE_WT[aa], nt: 961 + i * 3 });
    }

    body.innerHTML = `<div class="plasmid-layout">
      <div class="plasmid-map-box">
        <svg width="242" height="242" viewBox="0 0 240 240">
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--border-hair)" stroke-width="3"/>
          ${arcs}
          ${ticks}
          <path d="${arcPath(895, 1320, r + 12)}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-dasharray="3 2"/>
          <text x="${cx}" y="${cy - 8}" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--text-main)">pAb-01-HC</text>
          <text x="${cx}" y="${cy + 7}" text-anchor="middle" font-size="10" class="mono" fill="var(--text-muted)">7,420 bp · GC 52.8%</text>
          <text x="${cx}" y="${cy + 21}" text-anchor="middle" font-size="9" fill="var(--accent)">MW 4.59 MDa</text>
        </svg>
        <div style="display:flex;flex-wrap:wrap;gap:6px;font-size:10px;justify-content:center;margin-top:2px">
          <span><i class="swatch" style="background:#6366F1"></i>CMV</span>
          <span><i class="swatch" style="background:#4338CA"></i>SP</span>
          <span><i class="swatch" style="background:#0F766E"></i>VH</span>
          <span><i class="swatch" style="background:#BE185D"></i>CDR-H3</span>
          <span><i class="swatch" style="background:#0284C7"></i>hIgG1</span>
        </div>
      </div>

      <div class="plasmid-detail-col">
        <div class="igv-ruler-box">
          <div class="zoom-bar">
            <span><strong>Linear Expression Cassette</strong> · nt 180 – 2,575</span>
            <span style="display:flex;align-items:center;gap:6px">
              Zoom <input type="range" class="zoom-slider" min="1" max="100" value="${S.plasmidZoom}">
              <span class="mono">48 nt window</span>
            </span>
          </div>
          <div style="position:relative;height:38px;background:var(--bg-pane);border:1px solid var(--border-hair);border-radius:4px;padding:4px 6px">
            <div style="display:flex;height:14px;gap:2px;align-items:center;font-size:9.5px;font-weight:600;color:#fff">
              <div style="width:22%;background:#6366F1;border-radius:2px;padding:1px 4px">CMV Prom.</div>
              <div style="width:10%;background:#4338CA;border-radius:2px;padding:1px 4px">SP (66bp)</div>
              <div style="width:24%;background:#0F766E;border-radius:2px;padding:1px 4px;position:relative">VH (360bp)
                <span style="position:absolute;right:8%;top:0;bottom:0;width:14%;background:#BE185D"></span>
              </div>
              <div style="width:34%;background:#0284C7;border-radius:2px;padding:1px 4px">CH1–Hinge–CH2–CH3</div>
              <div style="width:10%;background:#64748B;border-radius:2px;padding:1px 4px">pA</div>
            </div>
            <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:9px;color:var(--text-muted);margin-top:4px">
              <span>180 bp</span><span>874 HindIII</span><span style="color:var(--accent);font-weight:700">▲ 960/961 SP Cleavage</span><span>1,318 NheI</span><span>2,575 bp</span>
            </div>
          </div>
        </div>

        <div class="igv-ruler-box">
          <div class="zoom-bar" style="margin-bottom:4px">
            <span><strong>Base &amp; Codon Track</strong> · SP (huIgκ) → Mature VH N-terminus</span>
            <span class="mono" style="color:var(--indigo)">Cleavage: Cys22 | Glu1 (SignalP 0.98)</span>
          </div>
          <div class="codon-strip">
            ${precursorCodons.map(c => {
              const isBoundary = c.mat === 1;
              const isSel = c.mat === 1;
              const cls = ["codon-box", c.region === "SP" ? "sp" : "", isSel ? "sel" : ""].filter(Boolean).join(" ");
              return (isBoundary ? `<div style="width:2px;background:var(--rose);margin:0 3px;position:relative"><span style="position:absolute;top:-2px;left:-14px;font-size:8px;color:var(--rose);font-weight:700">CUT</span></div>` : "") +
                `<div class="${cls}" title="nt ${c.nt}–${c.nt+2} · ${c.region}">
                  <div class="c-num">${c.mat ? 'VH:' + c.mat : 'SP:' + c.pre}</div>
                  <div class="c-aa">${c.aa}</div>
                  <div class="c-dna">${c.dna}</div>
                </div>`;
            }).join("")}
          </div>
          <div style="display:flex;gap:14px;margin-top:6px;font-size:10.5px;color:var(--text-sec);font-family:var(--font-mono)">
            <span>5'→3' Frame +1</span>
            <span>Selection: nt 961–963 (GAA → Glu1 mature)</span>
            <span>Local GC (943–990): 58.3%</span>
            <span>Tm (21-mer): 63.4 °C</span>
          </div>
        </div>

        <div class="igv-ruler-box">
          <div class="zoom-bar" style="margin-bottom:4px">
            <span><strong>Annotated Features &amp; SnapGene Metrics</strong> · pAb-01-HC.dna</span>
            <span class="mono">MW: 4,588,420 Da · A₂₆₀ 1 OD = 50 µg/mL</span>
          </div>
          <table class="mini-matrix">
            <thead><tr><th>Feature</th><th>Interval (nt)</th><th>Strand</th><th>Length</th><th>GC%</th><th>Notes</th></tr></thead>
            <tbody>
              <tr><td style="text-align:left;font-weight:600">CMV Enhancer / Promoter</td><td class="mono">180 – 790</td><td>+</td><td class="mono">611 bp</td><td class="mono">54.2%</td><td style="text-align:left">Mammalian expression</td></tr>
              <tr class="hi"><td style="text-align:left;font-weight:600">SP · huIgκ</td><td class="mono">895 – 960</td><td>+</td><td class="mono">66 bp (22 aa)</td><td class="mono">53.0%</td><td style="text-align:left">Cleavage Cys22 | Glu1</td></tr>
              <tr><td style="text-align:left;font-weight:600">VH (mAb-01 WT)</td><td class="mono">961 – 1320</td><td>+</td><td class="mono">360 bp (120 aa)</td><td class="mono">54.1%</td><td style="text-align:left">CDR-H3 at 1249–1287</td></tr>
              <tr><td style="text-align:left;font-weight:600">CH1–Hinge–CH2–CH3</td><td class="mono">1321 – 2310</td><td>+</td><td class="mono">990 bp (330 aa)</td><td class="mono">56.4%</td><td style="text-align:left">hIgG1 G1m17,1</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>`;
  }

  // 3. STRUCTURES (3Dmol.js WebGL Viewports — Synced to Compare Candidate & Selected Position!)
  function renderStructures() {
    const body = byId("structuresBody");
    const bgHex = themeVal("#F7F9FB", "#0F141B");
    const pos = S.selectedPos;
    const cmpObj = D.candidates.find(c => c.id === S.compareCand) || D.candidates[1];
    const cmpVar = S.compareCand === "mab04" ? "I51L" : "W99F";
    const cmpAa = (S.compareCand === "mab04" ? D.VH_I51L : D.VH_W99F)[pos - 1] || "F";
    const aaWt = D.VH_WT[pos - 1] || "W";
    const imgt = D.IMGT_VH[pos - 1]?.imgt || pos;
    const rmsdText = S.compareCand === "mab04" ? "0.51 Å" : "0.42 Å";

    byId("btnFocusSel").textContent = `Focus H:${pos}`;

    const needColorbar = ["hydropathy", "sap", "plddt"].includes(S.structColor);
    const legendLabels = S.structColor === "hydropathy"
      ? ["Hydrophilic (-4.5)", "KD Hydropathy", "Hydrophobic (+4.5)"]
      : S.structColor === "sap"
      ? ["Low SAP (0.0)", "Surface Aggregation", "High SAP (1.2)"]
      : ["Low (<70)", "AF3 pLDDT", "Very High (>90)"];

    if (S.structLayout === "side") {
      body.innerHTML = `
        <div class="mol-viewport">
          <div class="mol-canvas" id="molLeft"></div>
          <div class="hud-tl">
            <div class="origin-badge"><span class="cand-dot" style="background:#0F766E"></span><strong>mAb-01 WT</strong> · mAb01_WT_AF3.pdb <span class="rep-star">★ Rep</span></div>
            <div style="font-size:10px;color:var(--text-muted)">Predicted · AF3 · Chain H, L · SAP 46.2</div>
          </div>
          <div class="hud-bl">
            <span class="mono" style="font-size:10.5px">Sel: <strong>H:${aaWt}${pos}</strong> (IMGT ${imgt})</span>
          </div>
        </div>
        <div class="mol-viewport">
          <div class="mol-canvas" id="molRight"></div>
          <div class="hud-tl">
            <div class="origin-badge"><span class="cand-dot" style="background:${cmpObj.color}"></span><strong>${cmpObj.name}</strong> · ${cmpObj.structures[0]?.label || 'AF3.pdb'} <span class="rep-star">★ Rep</span></div>
            <div style="font-size:10px;color:var(--text-muted)">Predicted · AF3 · Chain H, L · SAP ${cmpObj.metrics.sap.val} (-31%)</div>
          </div>
          ${needColorbar ? `<div class="hud-bl">
            <span style="font-size:10px;color:var(--text-sec)">${legendLabels[0]}</span>
            <div class="colorbar"></div>
            <span style="font-size:10px;color:var(--text-sec)">${legendLabels[2]}</span>
          </div>` : ""}
          <div class="hud-br">Synced Camera · Cα RMSD ${rmsdText} (227/227)</div>
        </div>`;
      mount3Dmol("molLeft", "WT", null, bgHex);
      mount3Dmol("molRight", cmpVar, null, bgHex);
    } else {
      const overlayVariant = S.structLayout === "overlay" ? cmpVar : null;
      body.innerHTML = `
        <div class="mol-viewport">
          <div class="mol-canvas" id="molMain"></div>
          <div class="hud-tl">
            <div class="origin-badge"><span class="cand-dot" style="background:#0F766E"></span><strong>mAb-01 WT</strong> · mAb01_WT_AF3.pdb <span class="rep-star">★ Rep</span></div>
            ${overlayVariant ? `<div class="origin-badge"><span class="cand-dot" style="background:${cmpObj.color}"></span>Overlay: <strong>${cmpObj.name}</strong> · Cα RMSD ${rmsdText} (All Fv)</div>` : ""}
            <div style="font-size:10px;color:var(--text-muted)">Predicted AF3 · Active: <strong class="mono">H:${aaWt}${pos}→${cmpAa} (IMGT ${imgt} · CDR-H3)</strong></div>
          </div>
          ${needColorbar ? `<div class="hud-bl">
            <span style="font-size:10px">${legendLabels[0]}</span><div class="colorbar"></div><span style="font-size:10px">${legendLabels[2]}</span>
          </div>` : `<div class="hud-bl">
            <span class="origin-badge"><span class="cand-dot" style="background:#BE185D"></span>CDR-H3 Loop</span>
            <span class="origin-badge"><span class="cand-dot" style="background:#06B6D4"></span>Stick: H:${aaWt}${pos} (WT) / <span style="color:${cmpObj.color}">${cmpAa}${pos}</span></span>
          </div>`}
          <div class="hud-br">Chains H (VH) + L (VL) · 227 aa</div>
        </div>`;
      mount3Dmol("molMain", "WT", overlayVariant, bgHex);
    }
  }

  function mount3Dmol(containerId, primaryVar, overlayVar, bgHex) {
    const el = byId(containerId);
    if (!el || typeof $3Dmol === "undefined") return;
    try {
      const v = $3Dmol.createViewer(el, { backgroundColor: bgHex, antialias: true });
      const pdb1 = window.AB_PDB_GEN.generateFvPdb(primaryVar);
      v.addModel(pdb1, "pdb");

      const colorFunc = (atom) => {
        if (S.structColor === "hydropathy") {
          const aa1 = {TRP:"W",PHE:"F",TYR:"Y",LEU:"L",ILE:"I",VAL:"V",ALA:"A",GLY:"G",SER:"S",THR:"T",ASP:"D",GLU:"E",LYS:"K",ARG:"R",ASN:"N",GLN:"Q",CYS:"C",MET:"M",PRO:"P",HIS:"H"}[atom.resn] || "A";
          const kd = D.KD[aa1] ?? 0;
          if (kd > 2.0) return 0xDC2626;
          if (kd > 0.5) return 0xF97316;
          if (kd < -2.5) return 0x2563EB;
          if (kd < -1.0) return 0x60A5FA;
          return 0xCBD5E1;
        }
        if (S.structColor === "cdr" && atom.chain === "H") {
          if (atom.resi >= 97 && atom.resi <= 109) return 0xBE185D;
          if (atom.resi >= 51 && atom.resi <= 58) return 0xEA580C;
          if (atom.resi >= 26 && atom.resi <= 33) return 0xD97706;
        }
        const priHex = primaryVar === "W99F" ? 0xD97706 : (primaryVar === "I51L" ? 0xDC2626 : 0x0F766E);
        return atom.chain === "H" ? priHex : 0x64748B;
      };

      if (S.structRep === "surface") {
        v.setStyle({ model: 0 }, { cartoon: { color: themeVal(0xCBD5E1, 0x334155), opacity: 0.65 } });
        v.addSurface($3Dmol.SurfaceType.VDW, { opacity: 0.85, colorfunc: colorFunc }, { model: 0 });
      } else if (S.structRep === "stick") {
        v.setStyle({ model: 0 }, { cartoon: { color: themeVal(0xCBD5E1, 0x475569), opacity: 0.55 }, stick: { radius: 0.14, colorfunc: colorFunc } });
      } else {
        v.setStyle({ model: 0 }, { cartoon: { colorfunc: colorFunc, arrows: true, thickness: 0.35 } });
      }

      v.addStyle({ model: 0, chain: "H", resi: [97,98,99,100,101,102,103,104,105] }, { stick: { radius: 0.15, colorscheme: "Jmol" } });
      v.setStyle({ model: 0, chain: "H", resi: S.selectedPos }, {
        cartoon: { color: 0x0F766E },
        stick: { radius: 0.28, color: 0x06B6D4 }
      });

      if (overlayVar) {
        const pdb2 = window.AB_PDB_GEN.generateFvPdb(overlayVar);
        const cmpHex = overlayVar === "I51L" ? 0xDC2626 : 0xD97706;
        v.addModel(pdb2, "pdb");
        v.setStyle({ model: 1 }, { cartoon: { color: cmpHex, opacity: 0.72, arrows: true } });
        v.setStyle({ model: 1, chain: "H", resi: S.selectedPos }, {
          cartoon: { color: cmpHex },
          stick: { radius: 0.26, color: cmpHex }
        });
      }

      v.zoomTo();
      v.rotate(24, "y");
      v.rotate(-14, "x");
      v.zoom(1.18);
      v.render();
    } catch (err) {
      el.innerHTML = `<div style="padding:20px;color:var(--text-muted)">WebGL 3D preview (${primaryVar})</div>`;
    }
  }

  // 4. PLOTS (Non-overlapping labels, crisp Y-axis margin, missing ADC-07 marker on Bar chart)
  function renderPlots() {
    const sub = byId("plotSubbar");
    const body = byId("plotsBody");
    const valid = D.candidates.filter(c => c.metrics.sap.val != null && c.metrics.agg40.mean != null);

    sub.innerHTML = `
      <div class="axis-pickers">
        <span>Y:</span>
        <select class="mini-select" id="selYAxis"><option>Agg. 40°C (%) [EXP]</option><option>Titer CHO (mg/L) [EXP]</option><option>KD (nM) [EXP]</option></select>
        <span>X:</span>
        <select class="mini-select" id="selXAxis"><option>SAP Score (a.u.) [EXT]</option><option>CAI Human [INT]</option><option>pI [INT]</option></select>
      </div>
      <div class="stat-badges">
        <span class="stat-pill">r = 0.96 (n = ${valid.length})</span>
        <span class="stat-pill warn">1 missing: ADC-07</span>
      </div>`;

    if (S.focusMode === "quant") {
      body.innerHTML = `<div id="plotLeft" class="plot-canvas"></div><div id="plotRight" class="plot-canvas"></div>`;
      drawScatter("plotLeft");
      drawBar("plotRight");
    } else if (S.plotMode === "bar") {
      body.innerHTML = `<div id="plotMain" class="plot-canvas"></div>`;
      drawBar("plotMain");
    } else {
      body.innerHTML = `<div id="plotMain" class="plot-canvas"></div>`;
      drawScatter("plotMain");
    }
  }

  function drawScatter(divId) {
    const el = byId(divId);
    if (!el || typeof Plotly === "undefined") return;
    const traces = [];
    if (S.showRefOverlay) {
      traces.push({
        x: D.theraRef.map(d => d.sap),
        y: D.theraRef.map(d => d.agg),
        text: D.theraRef.map(d => d.name),
        mode: "markers",
        name: "Thera-SAbDab (n=240)",
        marker: { size: 5, color: themeVal("rgba(100,116,139,0.28)", "rgba(148,163,184,0.24)") },
        hovertemplate: "%{text}<br>SAP: %{x}<br>Agg: %{y}%<extra>Reference</extra>"
      });
    }

    const valid = D.candidates.filter(c => c.metrics.sap.val != null && c.metrics.agg40.mean != null);
    // Explicit non-overlapping label positions (especially mAb-01 WT vs mAb-03 Opt at same SAP 46.2)
    const textPosMap = {
      mab01: "top left",
      mab03: "bottom right",
      mab02: "top center",
      mab04: "bottom left",
      vhh05: "top right",
      bsab06: "top left"
    };

    traces.push({
      x: valid.map(c => c.metrics.sap.val),
      y: valid.map(c => c.metrics.agg40.mean),
      text: valid.map(c => c.name.replace(" I51L/Y105W", " DM")),
      mode: "markers+text",
      textposition: valid.map(c => textPosMap[c.id] || "top center"),
      textfont: { size: 10, color: themeVal("#1E293B", "#E2E8F0"), family: "Inter, Segoe UI, sans-serif" },
      name: "Project Candidates",
      marker: {
        size: valid.map(c => (c.id === S.activeCand || c.id === S.compareCand) ? 12 : 9),
        color: valid.map(c => c.color),
        line: {
          width: valid.map(c => (c.id === S.activeCand || c.id === S.compareCand) ? 2.5 : 1),
          color: themeVal("#0F172A", "#FFFFFF")
        }
      },
      hovertemplate: "<b>%{text}</b><br>SAP [EXT]: %{x}<br>Agg 40°C [EXP]: %{y}%<extra></extra>"
    });

    Plotly.newPlot(el, traces, {
      margin: { l: 54, r: 14, t: 10, b: 44 },
      paper_bgcolor: "transparent",
      plot_bgcolor: themeVal("#FAFCFD", "#121820"),
      font: { family: "Inter, Segoe UI, sans-serif", size: 10.5, color: themeVal("#475569", "#A3B3C6") },
      xaxis: { title: { text: "SAP Score (a.u.) [Computed · EXT]", standoff: 6 }, gridcolor: themeVal("#E2E8F0", "#26313E"), zeroline: false, range: [6, 67] },
      yaxis: { title: { text: "Agg. 40°C (%) [Measured · EXP]", standoff: 6 }, gridcolor: themeVal("#E2E8F0", "#26313E"), zeroline: false, range: [-0.3, 10.4] },
      legend: { orientation: "h", y: 1.09, x: 0, font: { size: 10 } },
      showlegend: true
    }, { displayModeBar: false, responsive: true });
  }

  function drawBar(divId) {
    const el = byId(divId);
    if (!el || typeof Plotly === "undefined") return;
    const allCands = D.candidates;
    Plotly.newPlot(el, [{
      x: allCands.map(c => c.name.replace(" I51L/Y105W", " DM").replace(" vcMMAE", "")),
      y: allCands.map(c => c.metrics.agg40.mean), // null for ADC-07 -> intentionally blank gap, never 0!
      error_y: { type: "data", array: allCands.map(c => c.metrics.agg40.sd), visible: true, thickness: 1.5, width: 4 },
      type: "bar",
      marker: { color: allCands.map(c => c.color), line: { width: 1, color: themeVal("#0F172A", "#E2E8F0") } }
    }], {
      margin: { l: 52, r: 12, t: 22, b: 54 },
      paper_bgcolor: "transparent",
      plot_bgcolor: themeVal("#FAFCFD", "#121820"),
      font: { family: "Inter, Segoe UI, sans-serif", size: 10, color: themeVal("#475569", "#A3B3C6") },
      yaxis: { title: { text: "Agg. 40°C (%) · Mean ± SD (n=3)", standoff: 6 }, gridcolor: themeVal("#E2E8F0", "#26313E"), range: [0, 10.6] },
      xaxis: { tickangle: -20 },
      annotations: [{
        x: "ADC-07", y: 0.7, text: "Missing<br>(Pending)", showarrow: false,
        font: { size: 9.5, color: themeVal("#64748B", "#94A3B8") }
      }]
    }, { displayModeBar: false, responsive: true });
  }

  // 5. SECONDARY MODULES (Library / Design / Settings)
  function renderSecondaryModule() {
    const mod = byId("secondaryModule");
    if (S.module === "library") {
      const sel = D.libraryParts.find(p => p.id === S.selectedLibId) || D.libraryParts[0];
      mod.innerHTML = `
        <div class="pane-header">
          <div class="pane-title-group">
            <span class="pane-title">Library — Reusable Biological Parts</span>
            <div class="seg-ctrl compact">
              <button class="seg active">All Parts (7)</button>
              <button class="seg">Signal Peptides</button>
              <button class="seg">Constant Regions</button>
              <button class="seg">Plasmids</button>
              <button class="seg">Linkers / Payloads</button>
            </div>
          </div>
          <div class="pane-controls">
            <button class="mini-btn">+ Register Part</button>
            <button class="mini-btn active">Compare in Project</button>
          </div>
        </div>
        <div class="mod-grid-2">
          <div class="mod-col">
            <table class="ab-table">
              <thead>
                <tr>
                  <th>Part Name</th><th>Category</th><th>Size</th><th>Host Ref</th>
                  <th class="num">CAI (Hu)</th><th class="num">CAI (Ms)</th><th class="num">GC%</th>
                </tr>
              </thead>
              <tbody>
                ${D.libraryParts.map(p => `
                  <tr class="parent-row ${p.id === sel.id ? 'selected-primary' : ''}" data-lib="${p.id}">
                    <td><strong>${p.name}</strong></td>
                    <td><span class="fmt-badge">${p.category}</span></td>
                    <td class="mono">${p.length}</td>
                    <td>${p.origin}</td>
                    <td class="num mono">${p.caiHuman ?? '—'}</td>
                    <td class="num mono">${p.caiMouse ?? '—'}</td>
                    <td class="num mono">${p.gc != null ? p.gc + '%' : '—'}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
          <div class="mod-col">
            <div class="mod-section">
              <div class="mod-title">
                <span>${sel.name} <span class="prov-tag prov-REF">LIBRARY</span></span>
                <div style="display:flex;gap:6px">
                  <button class="mini-btn">Align vs Project SPs</button>
                  <button class="mini-btn active">Send to Design →</button>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:8px">
                <div class="delta-box"><div class="delta-k">Origin</div><div class="delta-v" style="font-size:12px">${sel.origin}</div></div>
                <div class="delta-box"><div class="delta-k">Cleavage / Site</div><div class="delta-v" style="font-size:12px">${sel.cleavage}</div></div>
                <div class="delta-box"><div class="delta-k">CAI (Human / Mouse)</div><div class="delta-v" style="font-size:12px">${sel.caiHuman ?? '—'} / ${sel.caiMouse ?? '—'}</div></div>
                <div class="delta-box"><div class="delta-k">GC Content</div><div class="delta-v" style="font-size:12px">${sel.gc != null ? sel.gc + '%' : '—'}</div></div>
              </div>
              <div style="margin-top:8px;font-size:11px;color:var(--text-sec)">${sel.notes} · <span style="color:var(--text-muted)">Host reference strictly limited to Human / Mouse tables (CHO never substituted).</span></div>
            </div>
            <div class="mod-section">
              <div class="mod-title"><span>Cross-Dataset Alignment vs Native Reference</span><span class="mono" style="font-size:11px;color:var(--text-muted)">AA Identity 100% · DNA Identity 81.8%</span></div>
              <div class="aln-wrap" style="margin-top:6px">
                <div class="aln-row"><div class="aln-label"><span class="aln-name">huIgκ-L1 Native (AA)</span></div><div class="aln-cells">${[...sel.seq].map(a => `<div class="res-cell" style="background:var(--indigo-soft);color:var(--indigo)">${a}</div>`).join("")}</div></div>
                <div class="aln-row" style="margin-top:4px"><div class="aln-label"><span class="aln-name">huIgκ-L1 Native (nt 1–30)</span></div><div class="aln-cells">${[...D.libraryParts[0].dna.slice(0,30)].map(b => `<div class="res-cell">${b}</div>`).join("")}</div></div>
                <div class="aln-row"><div class="aln-label"><span class="aln-name" style="color:var(--accent)">High-CAI Opt (nt 1–30)</span></div><div class="aln-cells">${[...D.libraryParts[1].dna.slice(0,30)].map((b,i) => `<div class="res-cell ${b!==D.libraryParts[0].dna[i]?'diff':''}">${b}</div>`).join("")}</div></div>
              </div>
            </div>
            <div class="mod-section" style="border-bottom:0">
              <div class="mod-title"><span>Project Usage &amp; Signal Peptide Hydrophobicity Profile (N / H / C Regions)</span></div>
              <table class="mini-matrix" style="margin-bottom:10px">
                <thead><tr><th>Project</th><th>Candidate</th><th>Component</th><th>Observed Titer (CHO)</th><th>GC%</th></tr></thead>
                <tbody>
                  <tr class="hi"><td style="text-align:left">HER2-Panel-2026-11</td><td>mAb-03 Opt</td><td>HC / LC</td><td class="mono">218.0 ± 11.5 mg/L</td><td class="mono">61.2%</td></tr>
                  <tr><td style="text-align:left">EGFR-Panel-2026-09</td><td>BsAb-12</td><td>HC-A</td><td class="mono">174.0 ± 9.2 mg/L</td><td class="mono">62.1%</td></tr>
                  <tr><td style="text-align:left">CD20-Panel-2026-07</td><td>Ref-02</td><td>HC</td><td class="mono">192.4 ± 7.8 mg/L</td><td class="mono">62.1%</td></tr>
                </tbody>
              </table>
              <div style="font-size:10.5px;color:var(--text-sec);margin-bottom:4px">Domain Tripartite Structure (22 aa): <strong>n-region (1–4)</strong> → <strong>h-core hydrophobic helix (5–16)</strong> → <strong>c-region polar cleavage (17–22)</strong></div>
              <div style="display:flex;height:18px;border-radius:4px;overflow:hidden;border:1px solid var(--border-hair);font-size:9.5px;font-weight:700;color:#fff">
                <div style="width:18%;background:#6366F1;display:flex;align-items:center;justify-content:center">n: MDMR</div>
                <div style="width:55%;background:#D97706;display:flex;align-items:center;justify-content:center">h-core: VPAQLLGLLLLW</div>
                <div style="width:27%;background:#0F766E;display:flex;align-items:center;justify-content:center">c: LPGARC | E1</div>
              </div>
            </div>
          </div>
        </div>`;
    } else if (S.module === "design") {
      mod.innerHTML = `
        <div class="pane-header">
          <div class="pane-title-group">
            <span class="pane-title">Design Workbench</span>
            <span class="ext-dot">DESIGN EXTENSION</span>
            <span style="font-size:11.5px;color:var(--text-sec)">Base: <strong>mAb-01 WT</strong> → Draft: <strong style="color:var(--accent)">mAb-01_v3_W99F_opt</strong></span>
          </div>
          <div class="pane-controls">
            <button class="mini-btn">Swap SP from Library…</button>
            <button class="mini-btn">Codon Opt (Human)</button>
            <button class="mini-btn active">Commit to Project</button>
            <button class="mini-btn">Export FASTA</button>
          </div>
        </div>
        <div class="design-shell">
          <div class="design-left">
            <div class="delta-strip">
              <div class="delta-box"><div class="delta-k">Translation QC</div><div class="delta-v delta-good">Intact · 0 Stops</div></div>
              <div class="delta-box"><div class="delta-k">AA Delta (VH)</div><div class="delta-v">1 edit (H:W99F)</div></div>
              <div class="delta-box"><div class="delta-k">CAI (Human) / GC%</div><div class="delta-v delta-good">0.84 → 0.94 · 59.8%</div></div>
              <div class="delta-box"><div class="delta-k">Est. Hydropathy Δ (pos 99)</div><div class="delta-v delta-good">-0.9 → +2.8 (F)</div></div>
            </div>
            <div class="mod-section">
              <div class="mod-title"><span>1-Residue &amp; 1-Base Before/After Comparison (CDR-H3 · Seq 94–113)</span><span class="mono" style="font-size:11px">Edit: TGG (W99) → TTC (F99) + Synonymous wobble opt</span></div>
              <div class="aln-wrap" style="margin-top:8px">
                <div class="aln-row"><div class="aln-label"><span style="font-size:10px;color:var(--text-muted)">IMGT #</span></div><div class="aln-cells">${Array.from({length:20},(_,i)=>94+i).map(p=>`<div class="ruler-cell ${p===99?'sel-col':''}">${D.IMGT_VH[p-1].imgt}</div>`).join("")}</div></div>
                <div class="aln-row"><div class="aln-label"><span class="aln-name"><span class="cand-dot" style="background:#0F766E"></span>Base (mAb-01 WT)</span></div><div class="aln-cells">${Array.from({length:20},(_,i)=>94+i).map(p=>`<div class="res-cell ${p>=97&&p<=109?'cdr3':''}">${D.VH_WT[p-1]}</div>`).join("")}</div></div>
                <div class="aln-row"><div class="aln-label"><span class="aln-name"><span class="cand-dot" style="background:#D97706"></span>Draft (v3_W99F_opt)</span></div><div class="aln-cells">${Array.from({length:20},(_,i)=>94+i).map(p=>`<div class="res-cell ${p===99?'diff selected':(p>=97&&p<=109?'cdr3':'')}">${D.VH_W99F[p-1]}</div>`).join("")}</div></div>
              </div>
              <div style="margin-top:12px;font-size:11px;font-weight:600;color:var(--text-sec)">Codon-Level Diff (Translation verified: 19/20 synonymous, 1 intentional missense at H:99)</div>
              <div class="codon-strip" style="margin-top:4px">
                ${Array.from({length:14},(_,i)=>95+i).map(p=>{
                  const aaW = D.VH_WT[p-1], aaD = D.VH_W99F[p-1];
                  const cW = D.CODON_TABLE_WT[aaW], cD = p===99 ? "TTC" : D.CODON_TABLE_OPT[aaD];
                  const cls = ["codon-box", p===99 ? "sel" : (cW!==cD ? "diff" : "")].filter(Boolean).join(" ");
                  return `<div class="${cls}"><div class="c-num">${p}</div><div class="c-aa">${aaW}→${aaD}</div><div class="c-dna">${cW}→${cD}</div></div>`;
                }).join("")}
              </div>
            </div>
            <div class="mod-section">
              <div class="mod-title"><span>Construct Assembly &amp; Change Ledger</span><span class="mono" style="font-size:10.5px;color:var(--accent)">Precursor 472 aa · Mature 450 aa</span></div>
              <div style="display:flex;height:20px;border-radius:4px;overflow:hidden;border:1px solid var(--border-hair);font-size:9.5px;font-weight:600;color:#fff;margin-bottom:10px">
                <div style="width:10%;background:#4338CA;display:flex;align-items:center;justify-content:center">SP (22)</div>
                <div style="width:26%;background:#0F766E;display:flex;align-items:center;justify-content:center;position:relative">VH (120) · H:W99F</div>
                <div style="width:64%;background:#0284C7;display:flex;align-items:center;justify-content:center">hIgG1 CH1–Hinge–CH2–CH3 (330)</div>
              </div>
              <table class="mini-matrix">
                <thead><tr><th>#</th><th>Operation</th><th>Region / Pos</th><th>DNA Change</th><th>AA Change</th><th>Verification</th></tr></thead>
                <tbody>
                  <tr class="hi"><td>1</td><td style="text-align:left">Site-directed substitution</td><td class="mono">CDR-H3 · 99</td><td class="mono">TGG → TTC</td><td class="mono">W99 → F99</td><td class="risk-low">Intentional</td></tr>
                  <tr><td>2</td><td style="text-align:left">Codon optimization (Human)</td><td class="mono">VH (nt 1–360)</td><td class="mono">48 silent edits</td><td class="mono">0 AA changes</td><td class="risk-low">100% Mature Match</td></tr>
                  <tr><td>3</td><td style="text-align:left">Vector insertion check</td><td class="mono">HindIII / NheI</td><td class="mono">Frame +1</td><td class="mono">0 premature stops</td><td class="risk-low">Ready for FASTA</td></tr>
                </tbody>
              </table>
            </div>
            <div class="mod-section" style="border-bottom:0">
              <div class="mod-title"><span>Design Intent &amp; Delivery FASTA Preview</span></div>
              <input type="text" value="Substitute H:W99F (IMGT 107) to break CDR-H3 surface hydrophobic cluster; apply Human high-CAI synonymous codons across FR3/CDR3." style="width:100%;padding:6px 8px;border:1px solid var(--border-hair);border-radius:4px;font:inherit;background:var(--bg-subtle);color:var(--text-main);margin-bottom:8px">
              <pre class="mono" style="margin:0;padding:7px 9px;background:var(--bg-subtle);border:1px solid var(--border-hair);border-radius:4px;font-size:10.5px;color:var(--text-sec);overflow:hidden">&gt;mAb-01_v3_W99F_opt|HC|mature_450aa|base=mAb-01_WT|edit=H:W99F
EVQLVESGGGLVQPGGSLRLSCAASGFNIKDTYIHWVRQAPGKGLEWVARIYPTNGYTRYADSVKGRFTISADTSKNTAYLQMNSLRAEDTAVYYCSRFGGDGFYAMDYWGQGTLVTVSS...</pre>
            </div>
          </div>
          <div class="design-right">
            <div class="pane-header">
              <div class="pane-title-group"><span class="pane-title">WT Structure Reference</span><span class="prov-tag prov-REF">WT ONLY — NOT MUTANT</span></div>
            </div>
            <div class="mol-viewport"><div class="mol-canvas" id="designMol"></div>
              <div class="hud-tl"><div class="origin-badge"><strong>mAb01_WT_AF3.pdb</strong> · Reference Site H:W99</div><div style="font-size:10px;color:var(--text-muted)">Wild-type scaffold used to inspect target position; not mutant prediction.</div></div>
            </div>
          </div>
        </div>`;
      mount3Dmol("designMol", "WT", null, themeVal("#F7F9FB", "#0F141B"));
    }
  }

  // 6. AI SIDE PANEL (Synchronized accurately with mAb-04 & H:Y105W!)
  function renderAI() {
    const el = byId("aiDrawer");
    if (!S.aiOpen) { el.classList.add("hidden"); return; }
    el.classList.remove("hidden");
    el.innerHTML = `
      <div class="ai-header">
        <div class="pane-title-group"><span class="pane-title">AI Assistant</span><span class="ext-dot">LOCAL MCP</span></div>
        <button class="pane-icon-btn" id="closeAI" title="Close AI Panel">×</button>
      </div>
      <div class="ai-scope-bar">
        <span><span class="status-dot local" style="display:inline-block;margin-right:4px"></span>Ollama · Local Only</span>
        <span class="mono">Read + View Sync</span>
      </div>
      <div class="ai-messages">
        <div class="ai-msg user">Compare mAb-04 (9.2% agg) against mAb-01 WT and highlight the surface patch residues driving the SAP jump.</div>
        <div class="ai-msg assistant">
          <strong>mAb-04 I51L/Y105W</strong> increases computed SAP from <strong>46.2 → 58.4</strong> (+26%) and measured 40°C aggregation from <strong>4.8% → 9.2%</strong>.
          <br><br>
          Two substitutions sit on exposed paratope loops: <strong>H:I51L</strong> (CDR-H2) and <strong>H:Y105W</strong> (CDR-H3, IMGT 113), adjacent to <strong>H:W99</strong>.
          <div class="ai-action-chips">
            <button class="ai-chip">✓ Focused CDR-H3 (IMGT 105–117)</button>
            <button class="ai-chip">✓ Highlighted H:Y105W (pos 105) in 3D</button>
            <button class="ai-chip">✓ Plotted SAP vs Agg 40°C</button>
          </div>
          <div class="ai-approval">
            <strong>Proposed Write (Requires Approval):</strong><br>
            Create Design draft <code>mAb-04_W105Y_rev</code> reverting H:W105→Y?
            <div style="display:flex;gap:6px;margin-top:6px">
              <button class="mini-btn active">Review in Design</button>
              <button class="mini-btn">Dismiss</button>
            </div>
          </div>
        </div>
      </div>
      <div class="ai-input-box">
        <input type="text" placeholder="Ask about candidates, CDRs, or plots...">
        <button class="mini-btn active">Send</button>
      </div>`;
    byId("closeAI").addEventListener("click", () => { S.aiOpen = false; renderAll(); });
  }

  function updateStatusBar() {
    const c1 = D.candidates.find(c => c.id === S.activeCand) || D.candidates[0];
    const c2 = D.candidates.find(c => c.id === S.compareCand);
    const aa = D.VH_WT[S.selectedPos - 1] || "W";
    const imgt = D.IMGT_VH[S.selectedPos - 1]?.imgt || S.selectedPos;
    const reg = D.IMGT_VH[S.selectedPos - 1]?.region || "FR";
    document.querySelector(".status-left").innerHTML = `
      <span class="sb-item"><strong>Active:</strong> <span class="swatch" style="background:${c1.color}"></span> ${c1.name} · HC</span>
      ${c2 ? `<span class="sb-sep">|</span><span class="sb-item"><strong>Compare:</strong> <span class="swatch" style="background:${c2.color}"></span> ${c2.name}</span>` : ""}
      <span class="sb-sep">|</span>
      <span class="sb-item mono">Sel: H:${aa}${S.selectedPos} (IMGT ${imgt} · ${reg})</span>
      <span class="sb-sep">|</span>
      <span class="sb-item mono">Struct: ${c1.repStructure} [★ Rep]</span>`;
  }

  function renderAll() {
    document.documentElement.setAttribute("data-theme", S.theme);
    byId("btnAI").classList.toggle("active", S.aiOpen);
    document.querySelectorAll(".nav-tab").forEach(t => t.classList.toggle("active", t.dataset.module === S.module));

    const pg = byId("projectGrid");
    const sm = byId("secondaryModule");
    if (S.module === "project") {
      pg.classList.remove("hidden");
      sm.classList.add("hidden");
      pg.classList.remove("focus-sequences", "focus-structures", "focus-quant");
      if (S.focusMode !== "default") pg.classList.add(`focus-${S.focusMode}`);

      document.querySelectorAll("#colPresetGroup .seg").forEach(b => b.classList.toggle("active", b.dataset.preset === S.colPreset));
      document.querySelectorAll("#seqModeGroup .seg").forEach(b => b.classList.toggle("active", b.dataset.seqmode === S.seqMode));
      document.querySelectorAll("#schemeGroup .seg").forEach(b => b.classList.toggle("active", b.dataset.scheme === S.scheme));
      document.querySelectorAll("#plotModeGroup .seg").forEach(b => b.classList.toggle("active", b.dataset.plot === S.plotMode));
      document.querySelectorAll("#structLayoutGroup .seg").forEach(b => b.classList.toggle("active", b.dataset.slayout === S.structLayout));
      document.querySelectorAll("#structRepGroup .seg").forEach(b => b.classList.toggle("active", b.dataset.srep === S.structRep));
      byId("seqColorBy").value = S.seqColorBy;
      byId("structColorSel").value = S.structColor;
      byId("chkRefOverlay").checked = S.showRefOverlay;

      renderAntibodies();
      renderSequences();
      renderPlots();
      renderStructures();
    } else {
      pg.classList.add("hidden");
      sm.classList.remove("hidden");
      renderSecondaryModule();
    }
    renderAI();
    updateStatusBar();
  }

  function bindEvents() {
    document.querySelectorAll(".nav-tab").forEach(t => t.addEventListener("click", () => { S.module = t.dataset.module; renderAll(); }));
    byId("btnTheme").addEventListener("click", () => { S.theme = S.theme === "light" ? "dark" : "light"; renderAll(); });
    byId("btnAI").addEventListener("click", () => { S.aiOpen = !S.aiOpen; renderAll(); });
    byId("abFilter").addEventListener("input", e => { S.filterText = e.target.value; renderAntibodies(); });

    document.querySelectorAll("#colPresetGroup .seg").forEach(b => b.addEventListener("click", () => { S.colPreset = b.dataset.preset; renderAntibodies(); }));
    document.querySelectorAll("#seqModeGroup .seg").forEach(b => b.addEventListener("click", () => { S.seqMode = b.dataset.seqmode; renderSequences(); }));
    document.querySelectorAll("#schemeGroup .seg").forEach(b => b.addEventListener("click", () => { S.scheme = b.dataset.scheme; renderSequences(); }));
    byId("seqColorBy").addEventListener("change", e => { S.seqColorBy = e.target.value; renderSequences(); });

    document.querySelectorAll("#plotModeGroup .seg").forEach(b => b.addEventListener("click", () => { S.plotMode = b.dataset.plot; renderPlots(); }));
    byId("chkRefOverlay").addEventListener("change", e => { S.showRefOverlay = e.target.checked; renderPlots(); });

    document.querySelectorAll("#structLayoutGroup .seg").forEach(b => b.addEventListener("click", () => { S.structLayout = b.dataset.slayout; renderStructures(); }));
    document.querySelectorAll("#structRepGroup .seg").forEach(b => b.addEventListener("click", () => { S.structRep = b.dataset.srep; renderStructures(); }));
    byId("structColorSel").addEventListener("change", e => { S.structColor = e.target.value; renderStructures(); });
  }

  applyUrlState();
  bindEvents();
  window.addEventListener("DOMContentLoaded", renderAll);
  if (document.readyState !== "loading") renderAll();
})();
