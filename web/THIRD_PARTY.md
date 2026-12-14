# Third-party notices for the Web distribution

## Immunum 2.1.0

`src/vendor/immunum/immunum.js`, `immunum.d.ts`, and `immunum_bg.wasm` contain the browser WebAssembly build of Immunum 2.1.0 by ENPICOM. The upstream MIT license is included beside the files. The bundled scoring matrices are derived from IMGT/GENE-DB release 202641-7; IMGT data and metadata are under CC BY 4.0. Attribution and source description: <https://github.com/ENPICOM/immunum/tree/main/resources/consensus>.

The WebAssembly file SHA-256 is `C9FE78FAB0CDDBB953062AB21C65D6D5306D687B116C05362F12E59F054C29CA`. It is byte-identical to `immunum@2.1.0` on npm. The application loads it from its own built files; numbering does not send sequences to a service.

## Sequence property calculations

Protein molecular weight, pI, charge, GRAVY, extinction and primer Tm use the same published parameter sets and equations as the root Python application (Biopython ProtParam and `DNA_NN4`). No Biopython code is copied into this Web build.

The root Python distribution's Human/Mouse CAI reference data has no explicit redistribution license, and its redistribution/commercial-use review remains pending (see the root `THIRD_PARTY.md`). This browser build therefore does not include those counts or substitute another CAI scale. CAI is displayed as unavailable here; use a Python-calculated result with its retained reference provenance.
