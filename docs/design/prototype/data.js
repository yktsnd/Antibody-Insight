// Synthetic benchmark dataset for Antibody Insight UI/UX Design Prototype.
// All values, sequences, and coordinates are internally consistent across all 4 panes.

window.AB_DATA = (() => {
  // Authentic humanized VH3 / Vk1 variable domain sequences (120 aa VH, 107 aa VL)
  // IMGT anchors in VH: C22 (IMGT 23), W36 (IMGT 41), C96 (IMGT 104), W110 (IMGT 118)
  const VH_WT =
    "EVQLVESGGGLVQPGGSLRLSCAAS" + // FR1: 1-25 (IMGT 1-26)
    "GFNIKDTY" +                  // CDR-H1: 26-33 (IMGT 27-38)
    "IHWVRQAPGKGLEWVAR" +         // FR2: 34-50 (IMGT 39-55)
    "IYPTNGYT" +                  // CDR-H2: 51-58 (IMGT 56-65)
    "RYADSVKGRFTISADTSKNTAYLQMNSLRAEDTAVYYC" + // FR3: 59-96 (IMGT 66-104)
    "SRWGGDGFYAMDY" +             // CDR-H3: 97-109 (IMGT 105-117) -> pos 99 = W (IMGT 107)
    "WGQGTLVTVSS";                // FR4: 110-120 (IMGT 118-128)

  const VH_W99F = VH_WT.slice(0, 98) + "F" + VH_WT.slice(99); // pos 99 W->F (IMGT 107)
  const VH_I51L = VH_WT.slice(0, 50) + "L" + VH_WT.slice(51, 104) + "W" + VH_WT.slice(105); // I51L + Y105W (hydrophobic patch)
  const VH_G100A = VH_WT.slice(0, 99) + "A" + VH_WT.slice(100);
  const VH_D102E = VH_WT.slice(0, 101) + "E" + VH_WT.slice(102);

  const VL_WT =
    "DIQMTQSPSSLSASVGDRVTITC" +   // FR1: 1-23
    "RASQDVNTAVA" +               // CDR-L1: 24-34
    "WYQQKPGKAPKLLIY" +           // FR2: 35-49
    "SASFLYS" +                   // CDR-L2: 50-56
    "GVPSRFSGSRSGTDFTLTISSLQPEDFATYYC" + // FR3: 57-88
    "QQHYTTPPT" +                 // CDR-L3: 89-97
    "FGQGTKVEIK";                 // FR4: 98-107

  const VHH_SEQ =
    "QVQLVESGGGLVQAGGSLRLSCAAS" +
    "GRTFSSYA" +
    "MGWFRQAPGKEREFVAA" +
    "ISWSGGST" +
    "YYADSVKGRFTISRDNAKNTVYLQMNSLKPEDTAVYYC" +
    "AADRGQGTQVTV" +
    "SS";

  // IMGT numbering map for 120-aa VH (matches length 120)
  const IMGT_VH = [];
  const pushRange = (start, end, region) => {
    for (let i = start; i <= end; i++) IMGT_VH.push({ imgt: String(i), region });
  };
  // FR1: 25 aa -> IMGT 1..26 skipping 10
  for (let i = 1; i <= 26; i++) { if (i !== 10) IMGT_VH.push({ imgt: String(i), region: "FR1" }); }
  // CDR1: 8 aa -> IMGT 27,28,29,30,35,36,37,38
  [27, 28, 29, 30, 35, 36, 37, 38].forEach(n => IMGT_VH.push({ imgt: String(n), region: "CDR1" }));
  // FR2: 17 aa -> IMGT 39..55
  pushRange(39, 55, "FR2");
  // CDR2: 8 aa -> IMGT 56,57,58,59,62,63,64,65
  [56, 57, 58, 59, 62, 63, 64, 65].forEach(n => IMGT_VH.push({ imgt: String(n), region: "CDR2" }));
  // FR3: 38 aa -> IMGT 66..104 skipping 73
  for (let i = 66; i <= 104; i++) { if (i !== 73) IMGT_VH.push({ imgt: String(i), region: "FR3" }); }
  // CDR3: 13 aa -> IMGT 105..117
  pushRange(105, 117, "CDR3");
  // FR4: 11 aa -> IMGT 118..128
  pushRange(118, 128, "FR4");

  // Codon mapping for DNA comparison (CDR-H3 + flanking FR3/FR4, seq 89..114)
  // WT vs Codon-Optimized (synonymous) vs W99F (TGG->TTC)
  const CODON_TABLE_WT = {
    E:"GAA", V:"GTG", Q:"CAG", L:"CTG", S:"TCC", G:"GGT", P:"CCA", R:"CGT",
    A:"GCT", C:"TGC", F:"TTC", N:"AAC", I:"ATT", K:"AAA", D:"GAT", T:"ACT",
    Y:"TAC", H:"CAC", W:"TGG", M:"ATG"
  };
  const CODON_TABLE_OPT = {
    E:"GAG", V:"GTC", Q:"CAG", L:"CTC", S:"AGC", G:"GGC", P:"CCC", R:"CGC",
    A:"GCC", C:"TGC", F:"TTC", N:"AAC", I:"ATC", K:"AAG", D:"GAC", T:"ACC",
    Y:"TAT", H:"CAC", W:"TGG", M:"ATG"
  };

  function buildDnaFromAa(aa, table) {
    let dna = "";
    for (const ch of aa) dna += table[ch] || "NNN";
    return dna;
  }

  // Signal peptide huIgk (22 aa) + VH
  const SP_AA = "MDMRVPAQLLGLLLLWLPGARC";
  const SP_DNA_WT = buildDnaFromAa(SP_AA, CODON_TABLE_WT);
  const VH_DNA_WT = SP_DNA_WT + buildDnaFromAa(VH_WT, CODON_TABLE_WT);
  const VH_DNA_W99F = SP_DNA_WT + buildDnaFromAa(VH_W99F, CODON_TABLE_WT);
  const VH_DNA_OPT = SP_DNA_WT + buildDnaFromAa(VH_WT, CODON_TABLE_OPT);

  // Kyte-Doolittle Hydropathy
  const KD = {
    I:4.5, V:4.2, L:3.8, F:2.8, C:2.5, M:1.9, A:1.8, G:-0.4, T:-0.7, S:-0.8,
    W:-0.9, Y:-1.3, P:-1.6, H:-3.2, E:-3.5, Q:-3.5, D:-3.5, N:-3.5, K:-3.9, R:-4.5
  };

  // Positional tracks for VH (length 120)
  const tracks = {
    kd: [...VH_WT].map(aa => KD[aa] ?? 0),
    sapWT: [...VH_WT].map((aa, i) => {
      const pos = i + 1;
      if (pos >= 97 && pos <= 106) return +(0.45 + 0.55 * Math.sin((pos - 96) * 0.45) + (pos === 99 ? 0.62 : 0)).toFixed(2);
      if (pos >= 50 && pos <= 58) return +(0.32 + 0.22 * Math.cos(pos - 50)).toFixed(2);
      return +(0.08 + 0.14 * Math.abs(Math.sin(pos * 0.37))).toFixed(2);
    }),
    sapW99F: [...VH_W99F].map((aa, i) => {
      const pos = i + 1;
      if (pos >= 97 && pos <= 106) return +(0.22 + 0.25 * Math.sin((pos - 96) * 0.45) + (pos === 99 ? 0.18 : 0)).toFixed(2);
      if (pos >= 50 && pos <= 58) return +(0.30 + 0.20 * Math.cos(pos - 50)).toFixed(2);
      return +(0.08 + 0.13 * Math.abs(Math.sin(pos * 0.37))).toFixed(2);
    }),
    gcWT: [...VH_WT].map((_, i) => +(51.5 + 8.5 * Math.sin(i * 0.24) + (i > 90 && i < 105 ? 4.2 : 0)).toFixed(1)),
    gcOpt: [...VH_WT].map((_, i) => +(58.2 + 5.8 * Math.sin(i * 0.24) + (i > 90 && i < 105 ? 3.5 : 0)).toFixed(1)),
    plddt: [...VH_WT].map((_, i) => {
      const pos = i + 1;
      if (pos >= 97 && pos <= 109) return +(84.5 + 3.2 * Math.cos((pos - 103) * 0.5)).toFixed(1);
      if (pos >= 26 && pos <= 33 || pos >= 51 && pos <= 58) return +(91.0 + 2.0 * Math.sin(pos)).toFixed(1);
      return +(95.4 + 2.2 * Math.sin(pos * 0.4)).toFixed(1);
    })
  };

  // Candidates (diverse formats: IgG1, VHH, Bispecific, ADC)
  const candidates = [
    {
      id: "mab01",
      name: "mAb-01 WT",
      format: "IgG1 · κ",
      color: "#0F766E",
      parent: "—",
      target: "HER2 (ECD IV)",
      intent: "Humanized parental reference",
      status: "Benchmark",
      repStructure: "mAb01_WT_AF3.pdb (AF3)",
      metrics: {
        titerCHO: { mean: 142.0, sd: 8.4, sem: 4.8, n: 3, reps: [134.0, 141.5, 150.5], unit: "mg/L", kind: "EXP", source: "Lab Assay #24" },
        titerHEK: { mean: 98.0, sd: 6.1, sem: 3.5, n: 3, reps: [92.0, 97.8, 104.2], unit: "mg/L", kind: "EXP", source: "Lab Assay #21" },
        agg40:    { mean: 4.8, sd: 0.4, sem: 0.23, n: 3, reps: [4.4, 4.8, 5.2], unit: "%", kind: "EXP", source: "SEC-HPLC #18" },
        kd:       { mean: 0.62, sd: 0.05, sem: 0.03, n: 3, reps: [0.58, 0.61, 0.67], unit: "nM", kind: "EXP", source: "SPR Biacore" },
        sap:      { val: 46.2, unit: "a.u.", kind: "EXT", source: "AF3-Fv / BioLuminate" },
        tap:      { val: 0, label: "Pass (0)", unit: "flags", kind: "INT", source: "Antibody Insight" },
        pi:       { val: 8.42, unit: "pH", kind: "INT", source: "Biopython" },
        cai:      { val: 0.84, unit: "0–1", kind: "INT", source: "Human Kazusa" },
        gc:       { val: 54.1, unit: "%", kind: "INT", source: "CDS" }
      },
      components: [
        { id: "mab01_hc", label: "HC (VH-CH1-Fc)", kind: "AA", seq: VH_WT, fullLen: 450, cai: 0.84, gc: 54.1, pi: 8.65, sp: "huIgκ (22 aa)", plasmid: "pAb-01-HC.dna" },
        { id: "mab01_lc", label: "LC (VL-CLκ)", kind: "AA", seq: VL_WT, fullLen: 214, cai: 0.86, gc: 55.3, pi: 7.91, sp: "huIgκ (22 aa)", plasmid: "pAb-01-LC.dna" },
        { id: "mab01_pdna", label: "pAb-01-HC.dna", kind: "DNA", seq: VH_DNA_WT, fullLen: 7420, cai: 0.84, gc: 54.1, pi: null, sp: "nt 895–960", plasmid: "pAb-01-HC.dna" }
      ],
      structures: [
        { id: "mab01_af3", label: "mAb01_WT_AF3.pdb", origin: "Predicted · AF3", chain: "H, L", rep: true, sap: 46.2, plddt: 92.4, rmsd: "0.00 Å" },
        { id: "mab01_xtal", label: "1N8Z_Fab_Ref.cif", origin: "Experimental · X-ray 2.52 Å", chain: "B, A", rep: false, sap: 44.9, plddt: null, rmsd: "0.68 Å" }
      ]
    },
    {
      id: "mab02",
      name: "mAb-02 W99F",
      format: "IgG1 · κ",
      color: "#D97706",
      parent: "mAb-01 WT",
      target: "HER2 (ECD IV)",
      intent: "CDR-H3 H:W99F to reduce hydrophobic patch",
      status: "Lead Candidate",
      repStructure: "mAb02_W99F_AF3.pdb (AF3)",
      metrics: {
        titerCHO: { mean: 168.5, sd: 7.2, sem: 4.2, n: 3, reps: [161.0, 169.0, 175.5], unit: "mg/L", kind: "EXP", source: "Lab Assay #24" },
        titerHEK: { mean: 112.4, sd: 5.8, sem: 3.3, n: 3, reps: [106.5, 112.7, 118.0], unit: "mg/L", kind: "EXP", source: "Lab Assay #21" },
        agg40:    { mean: 1.4, sd: 0.2, sem: 0.12, n: 3, reps: [1.2, 1.4, 1.6], unit: "%", kind: "EXP", source: "SEC-HPLC #18" },
        kd:       { mean: 0.71, sd: 0.04, sem: 0.02, n: 3, reps: [0.67, 0.71, 0.75], unit: "nM", kind: "EXP", source: "SPR Biacore" },
        sap:      { val: 31.8, unit: "a.u.", kind: "EXT", source: "AF3-Fv / BioLuminate" },
        tap:      { val: 0, label: "Pass (0)", unit: "flags", kind: "INT", source: "Antibody Insight" },
        pi:       { val: 8.42, unit: "pH", kind: "INT", source: "Biopython" },
        cai:      { val: 0.84, unit: "0–1", kind: "INT", source: "Human Kazusa" },
        gc:       { val: 54.2, unit: "%", kind: "INT", source: "CDS" }
      },
      components: [
        { id: "mab02_hc", label: "HC (VH-W99F)", kind: "AA", seq: VH_W99F, fullLen: 450, cai: 0.84, gc: 54.2, pi: 8.65, sp: "huIgκ (22 aa)", plasmid: "pAb-02-HC.dna" },
        { id: "mab02_lc", label: "LC (VL-CLκ)", kind: "AA", seq: VL_WT, fullLen: 214, cai: 0.86, gc: 55.3, pi: 7.91, sp: "huIgκ (22 aa)", plasmid: "pAb-01-LC.dna" },
        { id: "mab02_pdna", label: "pAb-02-HC.dna", kind: "DNA", seq: VH_DNA_W99F, fullLen: 7420, cai: 0.84, gc: 54.2, pi: null, sp: "nt 895–960", plasmid: "pAb-02-HC.dna" }
      ],
      structures: [
        { id: "mab02_af3", label: "mAb02_W99F_AF3.pdb", origin: "Predicted · AF3", chain: "H, L", rep: true, sap: 31.8, plddt: 93.1, rmsd: "0.42 Å vs WT" }
      ]
    },
    {
      id: "mab03",
      name: "mAb-03 Opt",
      format: "IgG1 · κ",
      color: "#2563EB",
      parent: "mAb-01 WT",
      target: "HER2 (ECD IV)",
      intent: "Synonymous codon opt (Human high-CAI)",
      status: "Expression Hit",
      repStructure: "mAb01_WT_AF3.pdb (WT ref)",
      metrics: {
        titerCHO: { mean: 218.0, sd: 11.5, sem: 6.6, n: 3, reps: [206.0, 219.0, 229.0], unit: "mg/L", kind: "EXP", source: "Lab Assay #24" },
        titerHEK: { mean: 154.0, sd: 9.0, sem: 5.2, n: 3, reps: [145.0, 154.0, 163.0], unit: "mg/L", kind: "EXP", source: "Lab Assay #21" },
        agg40:    { mean: 4.6, sd: 0.3, sem: 0.17, n: 3, reps: [4.3, 4.6, 4.9], unit: "%", kind: "EXP", source: "SEC-HPLC #18" },
        kd:       { mean: 0.63, sd: 0.04, sem: 0.02, n: 3, reps: [0.59, 0.63, 0.67], unit: "nM", kind: "EXP", source: "SPR Biacore" },
        sap:      { val: 46.2, unit: "a.u.", kind: "EXT", source: "WT Ref Structure" },
        tap:      { val: 0, label: "Pass (0)", unit: "flags", kind: "INT", source: "Antibody Insight" },
        pi:       { val: 8.42, unit: "pH", kind: "INT", source: "Biopython" },
        cai:      { val: 0.94, unit: "0–1", kind: "INT", source: "Human Kazusa" },
        gc:       { val: 61.2, unit: "%", kind: "INT", source: "CDS" }
      },
      components: [
        { id: "mab03_hc", label: "HC (100% WT AA)", kind: "AA", seq: VH_WT, fullLen: 450, cai: 0.94, gc: 61.2, pi: 8.65, sp: "huIgκ (opt)", plasmid: "pAb-03-HC.dna" },
        { id: "mab03_lc", label: "LC (VL-CLκ)", kind: "AA", seq: VL_WT, fullLen: 214, cai: 0.93, gc: 60.8, pi: 7.91, sp: "huIgκ (opt)", plasmid: "pAb-03-LC.dna" },
        { id: "mab03_pdna", label: "pAb-03-HC.dna", kind: "DNA", seq: VH_DNA_OPT, fullLen: 7420, cai: 0.94, gc: 61.2, pi: null, sp: "nt 895–960", plasmid: "pAb-03-HC.dna" }
      ],
      structures: [
        { id: "mab03_wtref", label: "mAb01_WT_AF3.pdb", origin: "WT Ref (Synonymous)", chain: "H, L", rep: true, sap: 46.2, plddt: 92.4, rmsd: "0.00 Å" }
      ]
    },
    {
      id: "mab04",
      name: "mAb-04 I51L/Y105W",
      format: "IgG1 · κ",
      color: "#DC2626",
      parent: "mAb-01 WT",
      target: "HER2 (ECD IV)",
      intent: "Affinity maturation double mutant (control)",
      status: "High Agg. Risk",
      repStructure: "mAb04_DM_AF3.pdb (AF3)",
      metrics: {
        titerCHO: { mean: 118.0, sd: 9.2, sem: 5.3, n: 3, reps: [108.5, 118.5, 127.0], unit: "mg/L", kind: "EXP", source: "Lab Assay #24" },
        titerHEK: { mean: 74.0, sd: 4.5, sem: 2.6, n: 3, reps: [69.5, 74.0, 78.5], unit: "mg/L", kind: "EXP", source: "Lab Assay #21" },
        agg40:    { mean: 9.2, sd: 0.7, sem: 0.40, n: 3, reps: [8.5, 9.2, 9.9], unit: "%", kind: "EXP", source: "SEC-HPLC #18" },
        kd:       { mean: 0.24, sd: 0.03, sem: 0.02, n: 3, reps: [0.21, 0.24, 0.27], unit: "nM", kind: "EXP", source: "SPR Biacore" },
        sap:      { val: 58.4, unit: "a.u.", kind: "EXT", source: "AF3-Fv / BioLuminate" },
        tap:      { val: 2, label: "Amber (2)", unit: "flags", kind: "INT", source: "Antibody Insight" },
        pi:       { val: 8.42, unit: "pH", kind: "INT", source: "Biopython" },
        cai:      { val: 0.83, unit: "0–1", kind: "INT", source: "Human Kazusa" },
        gc:       { val: 54.4, unit: "%", kind: "INT", source: "CDS" }
      },
      components: [
        { id: "mab04_hc", label: "HC (I51L / Y105W)", kind: "AA", seq: VH_I51L, fullLen: 450, cai: 0.83, gc: 54.4, pi: 8.65, sp: "huIgκ (22 aa)", plasmid: "pAb-04-HC.dna" },
        { id: "mab04_lc", label: "LC (VL-CLκ)", kind: "AA", seq: VL_WT, fullLen: 214, cai: 0.86, gc: 55.3, pi: 7.91, sp: "huIgκ (22 aa)", plasmid: "pAb-01-LC.dna" }
      ],
      structures: [
        { id: "mab04_af3", label: "mAb04_DM_AF3.pdb", origin: "Predicted · AF3", chain: "H, L", rep: true, sap: 58.4, plddt: 90.8, rmsd: "0.51 Å vs WT" }
      ]
    },
    {
      id: "vhh05",
      name: "VHH-05 Nb",
      format: "VHH (Nanobody)",
      color: "#7C3AED",
      parent: "Camelid Lib #4",
      target: "HER2 (ECD II)",
      intent: "Single-domain benchmark (no LC)",
      status: "Monitor",
      repStructure: "VHH05_AF3.pdb (AF3)",
      metrics: {
        titerCHO: { mean: 264.0, sd: 14.0, sem: 8.1, n: 3, reps: [250.0, 264.0, 278.0], unit: "mg/L", kind: "EXP", source: "Lab Assay #24" },
        titerHEK: { mean: 196.0, sd: 10.2, sem: 5.9, n: 3, reps: [185.5, 196.5, 206.0], unit: "mg/L", kind: "EXP", source: "Lab Assay #21" },
        agg40:    { mean: 0.9, sd: 0.1, sem: 0.06, n: 3, reps: [0.8, 0.9, 1.0], unit: "%", kind: "EXP", source: "SEC-HPLC #18" },
        kd:       { mean: 1.85, sd: 0.12, sem: 0.07, n: 3, reps: [1.73, 1.85, 1.97], unit: "nM", kind: "EXP", source: "SPR Biacore" },
        sap:      { val: 22.1, unit: "a.u.", kind: "EXT", source: "AF3-VHH / BioLuminate" },
        tap:      { val: 0, label: "Pass (0)", unit: "flags", kind: "INT", source: "Antibody Insight" },
        pi:       { val: 7.38, unit: "pH", kind: "INT", source: "Biopython" },
        cai:      { val: 0.88, unit: "0–1", kind: "INT", source: "Human Kazusa" },
        gc:       { val: 56.8, unit: "%", kind: "INT", source: "CDS" }
      },
      components: [
        { id: "vhh05_sd", label: "VHH Single Domain", kind: "AA", seq: VHH_SEQ, fullLen: 124, cai: 0.88, gc: 56.8, pi: 7.38, sp: "AZU1 (19 aa)", plasmid: "pVHH-05.dna" }
      ],
      structures: []
    },
    {
      id: "bsab06",
      name: "BsAb-06 KiH",
      format: "Bispecific (1+1)",
      color: "#059669",
      parent: "mAb-01 × CD3",
      target: "HER2 × CD3",
      intent: "Knob-into-Hole asymmetric assembly",
      status: "QC Review",
      repStructure: "BsAb06_Fv_AF3.pdb",
      metrics: {
        titerCHO: { mean: 88.0, sd: 6.5, sem: 3.8, n: 3, reps: [81.5, 88.0, 94.5], unit: "mg/L", kind: "EXP", source: "Lab Assay #24" },
        titerHEK: { mean: null, sd: null, sem: null, n: 0, reps: [], unit: "mg/L", kind: "EXP", source: "Not tested" },
        agg40:    { mean: 6.4, sd: 0.5, sem: 0.29, n: 3, reps: [5.9, 6.4, 6.9], unit: "%", kind: "EXP", source: "SEC-HPLC #18" },
        kd:       { mean: 0.94, sd: 0.08, sem: 0.05, n: 3, reps: [0.86, 0.94, 1.02], unit: "nM", kind: "EXP", source: "SPR Biacore" },
        sap:      { val: 51.0, unit: "a.u.", kind: "EXT", source: "AF3-Fv / BioLuminate" },
        tap:      { val: 1, label: "Amber (1)", unit: "flags", kind: "INT", source: "Antibody Insight" },
        pi:       { val: 8.15, unit: "pH", kind: "INT", source: "Biopython" },
        cai:      { val: 0.82, unit: "0–1", kind: "INT", source: "Human Kazusa" },
        gc:       { val: 53.7, unit: "%", kind: "INT", source: "CDS" }
      },
      components: [
        { id: "bsab06_hca", label: "HC-A (anti-HER2 Knob)", kind: "AA", seq: VH_G100A, fullLen: 452, cai: 0.82, gc: 53.9, pi: 8.54, sp: "huIgκ", plasmid: "pBsAb-A.dna" },
        { id: "bsab06_hcb", label: "HC-B (anti-CD3 Hole)", kind: "AA", seq: VH_D102E, fullLen: 448, cai: 0.81, gc: 53.2, pi: 7.98, sp: "huIgκ", plasmid: "pBsAb-B.dna" },
        { id: "bsab06_lc", label: "Common LC (VL-CLκ)", kind: "AA", seq: VL_WT, fullLen: 214, cai: 0.86, gc: 55.3, pi: 7.91, sp: "huIgκ", plasmid: "pAb-01-LC.dna" }
      ],
      structures: []
    },
    {
      id: "adc07",
      name: "ADC-07 vcMMAE",
      format: "ADC · DAR 3.8",
      color: "#475569",
      parent: "mAb-02 W99F",
      target: "HER2 (Internalizing)",
      intent: "Interchain Cys mc-vc-PAB-MMAE (DAR 2–6 dist.)",
      status: "Next Assay",
      repStructure: "mAb02_W99F_AF3.pdb (Unconj.)",
      metrics: {
        titerCHO: { mean: 165.0, sd: null, sem: null, n: null, reps: [], unit: "mg/L", kind: "EXP", source: "Reported mean (CRO)" },
        titerHEK: { mean: null, sd: null, sem: null, n: 0, reps: [], unit: "mg/L", kind: "EXP", source: "Not tested" },
        agg40:    { mean: null, sd: null, sem: null, n: 0, reps: [], unit: "%", kind: "EXP", source: "Pending SEC" },
        kd:       { mean: 0.74, sd: 0.06, sem: 0.03, n: 3, reps: [0.68, 0.74, 0.80], unit: "nM", kind: "EXP", source: "SPR Biacore" },
        sap:      { val: 31.8, unit: "a.u.", kind: "EXT", source: "Unconjugated mAb-02" },
        tap:      { val: 0, label: "Pass (0)", unit: "flags", kind: "INT", source: "Antibody Insight" },
        pi:       { val: 8.42, unit: "pH", kind: "INT", source: "Unconj. IgG" },
        cai:      { val: 0.84, unit: "0–1", kind: "INT", source: "Human Kazusa" },
        gc:       { val: 54.2, unit: "%", kind: "INT", source: "CDS" }
      },
      components: [
        { id: "adc07_hc", label: "HC (W99F · C220/C226 conj.)", kind: "AA", seq: VH_W99F, fullLen: 450, cai: 0.84, gc: 54.2, pi: 8.65, sp: "huIgκ", plasmid: "pAb-02-HC.dna" },
        { id: "adc07_lc", label: "LC (VL-CLκ · C214 conj.)", kind: "AA", seq: VL_WT, fullLen: 214, cai: 0.86, gc: 55.3, pi: 7.91, sp: "huIgκ", plasmid: "pAb-01-LC.dna" },
        { id: "adc07_pl", label: "Linker-Payload · mc-vc-PAB-MMAE", kind: "CONJ", seq: null, fullLen: null, cai: null, gc: null, pi: null, sp: "DAR 3.8 ± 0.2 (0–8 dist.)", plasmid: "Drug-to-Ab Ratio" }
      ],
      structures: []
    }
  ];

  // Thera-SAbDab Reference Cohort (deterministic PRNG Box-Muller 240 clinical mAbs)
  const theraRef = [];
  let seed = 42197;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; };
  for (let i = 0; i < 240; i++) {
    const u1 = Math.max(1e-4, rnd()), u2 = rnd();
    const z1 = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const z2 = Math.sqrt(-2 * Math.log(u1)) * Math.sin(2 * Math.PI * u2);
    const sap = Math.max(8, Math.min(68, +(34.5 + z1 * 9.8).toFixed(1)));
    const agg = Math.max(0.2, +(2.4 + 0.13 * (sap - 34.5) + z2 * 1.4).toFixed(2));
    const pi = +(8.1 + z2 * 0.75).toFixed(2);
    theraRef.push({ name: `Clinical-mAb-${i + 1}`, sap, agg, pi });
  }

  // Plasmid annotations for pAb-01-HC.dna (7,420 bp circular)
  const plasmidFeatures = [
    { name: "CMV Enhancer / Promoter", start: 180, end: 790, strand: "+", kind: "promoter", color: "#6366F1" },
    { name: "Kozak", start: 882, end: 894, strand: "+", kind: "regulatory", color: "#8B5CF6" },
    { name: "SP · huIgκ (22 aa)", start: 895, end: 960, strand: "+", kind: "sp", color: "#4338CA" },
    { name: "VH (FR1–CDR3–FR4)", start: 961, end: 1320, strand: "+", kind: "vh", color: "#0F766E" },
    { name: "CDR-H3 (39 nt)", start: 1249, end: 1287, strand: "+", kind: "cdr", color: "#BE185D" },
    { name: "CH1–Hinge–CH2–CH3 (hIgG1)", start: 1321, end: 2310, strand: "+", kind: "constant", color: "#0284C7" },
    { name: "BGH polyA", start: 2350, end: 2575, strand: "+", kind: "polyA", color: "#64748B" },
    { name: "f1 Ori", start: 2820, end: 3275, strand: "+", kind: "ori", color: "#94A3B8" },
    { name: "pUC Ori", start: 4210, end: 4880, strand: "+", kind: "ori", color: "#64748B" },
    { name: "AmpR (bla)", start: 5380, end: 6240, strand: "-", kind: "marker", color: "#D97706" }
  ];

  const restrictionSites = [
    { name: "HindIII", pos: 874 },
    { name: "NheI", pos: 1318 },
    { name: "EcoRI", pos: 2322 },
    { name: "BamHI", pos: 2588 },
    { name: "ScaI", pos: 5720 }
  ];

  // Library reusable parts
  const libraryParts = [
    { id: "lib-sp1", category: "Signal Peptide", name: "huIgκ-L1 (Native)", length: "22 aa / 66 nt", origin: "Homo sapiens", caiHuman: 0.84, caiMouse: 0.79, gc: 53.0, cleavage: "C22 | E1 (SignalP 0.98)", seq: "MDMRVPAQLLGLLLLWLPGARC", dna: "ATGGACATGCGGGTGCCCGCTCAGCTCCTGGGGCTCCTGCTGCTCTGGCTGCCAGGTGCCAGGTGC", notes: "Standard mammalian secretion leader used in mAb-01/02" },
    { id: "lib-sp2", category: "Signal Peptide", name: "huIgκ-L1 (High-CAI Opt)", length: "22 aa / 66 nt", origin: "Homo sapiens (syn.)", caiHuman: 0.96, caiMouse: 0.88, gc: 62.1, cleavage: "C22 | E1 (SignalP 0.98)", seq: "MDMRVPAQLLGLLLLWLPGARC", dna: "ATGGATATGCGCGTCCCCGCCCAGCTGCTCGGCCTGCTGCTGCTCTGGCTGCCCGGCGCGCGCTGC", notes: "Reduced 5' stem-loop ΔG (-8.2 kcal/mol); +34% CHO titer in mAb-03" },
    { id: "lib-sp3", category: "Signal Peptide", name: "AZU1 (Azurocidin)", length: "19 aa / 57 nt", origin: "Homo sapiens", caiHuman: 0.89, caiMouse: 0.81, gc: 57.9, cleavage: "A19 | Q1 (SignalP 0.96)", seq: "MTRLTVLALLAGLLASSRA", dna: "ATGACCCGGCTGACCGTCCTGGCCCTGCTGGCCGGCCTGCTGGCCAGCTCCCGGGCC", notes: "Used on VHH-05 Nb; compact hydrophobic core" },
    { id: "lib-fc1", category: "Constant Region", name: "hIgG1-WT (G1m17,1)", length: "330 aa / 990 nt", origin: "Homo sapiens", caiHuman: 0.85, caiMouse: 0.76, gc: 56.4, cleavage: "—", seq: "ASTKGPSVFPLAPSSKSTSGGTAALGCLVKDYFPEPVTVSWNSGALTSGVHTFPAVLQSSGLYSLSSVVTVPSSSLGTQTYICNVNHKPSNTKVDKKVEPKSCDKTHTCPPCPAPELLGGPSVFLFPPKPKDTLMISRTPEVTCVVVDVSHEDPEVKFNWYVDGVEVHNAKTKPREEQYNSTYRVVSVLTVLHQDWLNGKEYKCKVSNKALPAPIEKTISKAKGQPREPQVYTLPPSRDELTKNQVSLTCLVKGFYPSDIAVEWESNGQPENNYKTTPPVLDSDGSFFLYSKLTVDKSRWQQGNVFSCSVMHEALHNHYTQKSLSLSPGK", dna: "", notes: "Standard effector-competent human IgG1 heavy constant" },
    { id: "lib-fc2", category: "Constant Region", name: "hIgG1-LALA-PG (Silenced)", length: "330 aa / 990 nt", origin: "Engineered", caiHuman: 0.86, caiMouse: 0.77, gc: 56.8, cleavage: "—", seq: "ASTKGPSVFPLAPSSKSTSGGTAALGCLVKDYFPEPVTVSWNSGALTSGVHTFPAVLQSSGLYSLSSVVTVPSSSLGTQTYICNVNHKPSNTKVDKKVEPKSCDKTHTCPPCPAPEAAGGPSVFLFPPKPKDTLMISRTPEVTCVVVDVSHEDPEVKFNWYVDGVEVHNAKTKPREEQYNSTYRVVSVLTVLHQDWLNGKEYKCKVSNKALGAPIEKTISKAKGQPREPQVYTLPPSRDELTKNQVSLTCLVKGFYPSDIAVEWESNGQPENNYKTTPPVLDSDGSFFLYSKLTVDKSRWQQGNVFSCSVMHEALHNHYTQKSLSLSPGK", dna: "", notes: "L234A/L235A/P329G FcγR-silenced backbone" },
    { id: "lib-vec1", category: "Plasmid Backbone", name: "pTT5-CMV-BGH (7.4 kb)", length: "6,070 bp (backbone)", origin: "Mammalian Transient", caiHuman: null, caiMouse: null, gc: 51.2, cleavage: "HindIII / EcoRI MCS", seq: "", dna: "", notes: "Episomal oriP expression vector; standard for CHO/HEK" },
    { id: "lib-lp1", category: "Linker & Payload", name: "mc-vc-PAB-MMAE", length: "MW 1316.6 Da", origin: "Synthetic Conjugation", caiHuman: null, caiMouse: null, gc: null, cleavage: "Cathepsin B (Val-Cit)", seq: "", dna: "", notes: "Maleimidocaproyl-valine-citrulline-PAB-MMAE; Cys attachment" }
  ];

  return {
    VH_WT, VH_W99F, VH_I51L, VL_WT, VHH_SEQ,
    IMGT_VH, SP_AA, VH_DNA_WT, VH_DNA_W99F, VH_DNA_OPT,
    CODON_TABLE_WT, CODON_TABLE_OPT,
    KD, tracks, candidates, theraRef, plasmidFeatures, restrictionSites, libraryParts
  };
})();
