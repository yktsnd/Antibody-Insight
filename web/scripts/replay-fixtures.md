# Browser replay fixtures

Run review-regression.mjs or review-followup.mjs from web/ with three paths in order — a built Web folder, a fixture directory and an empty output folder. Use public or synthetic inputs only.

- Include 1DQJ.pdb, 7N3H.pdb and 1MLC.pdb from RCSB. For ReviewerXY.pdb use the ATOM records of 1DQJ chains A and B only. Rename A to Y and B to X. Add 500 to residue numbers without changing insertion codes or coordinates.
- In the app, align 1DQJ chain B with ReviewerXY chain X, select D27 and export xy.json. Check B:27 against X:527 (210 pairs, RMSD 0.000 Å).
- collision.csv has header id,candidate,assay,metric,value,unit and one row C098,C099,Plate7,KD,123,nM.
- mixed.fasta contains Alpha protein, Beta protein and Gamma protein with ACGTACGTACGT, MPEP-TIDE and MQELVK respectively.
- partial.csv has header candidate,metric,value,unit,kind,condition,source and rows 1DQJ.pdb,Test,0,nM,EXP,A,plate1 and ReviewerXY.pdb,Test,21,nM,EXP,A,plate1. Repeat the first data row with an empty value field.

The CSV values are synthetic test inputs.
