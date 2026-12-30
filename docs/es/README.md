<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/antibody-insight-lockup-dark.png">
    <img width="390" src="../assets/antibody-insight-lockup-light.png" alt="Antibody Insight">
  </picture>
</h1>
<p align="center"><a href="../../README.md">English</a> · <a href="../ja/README.md">日本語</a> · <a href="../zh-CN/README.md">简体中文</a> · <a href="../zh-TW/README.md">繁體中文</a> · <a href="../pt-BR/README.md">Português (BR)</a> · <b>Español</b></p>

<p align="center"><strong>Explora anticuerpos. De la secuencia a la estructura.</strong></p>
<p align="center"><a href="https://yktsnd.github.io/Antibody-Insight/"><strong>▶ Probar en la web</strong></a> · <a href="https://yktsnd.github.io/Antibody-Insight/?example=compare&amp;plot=tap2">Comparar con TAP-2</a> · <a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.27.4/AntibodyInsight-Windows-x64.zip"><strong>Windows ↓</strong></a></p>
<p align="center"><a href="../tap2-local.md">Cálculo local de TAP-2</a> · <a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.27.4/AntibodyInsight-TAP2-Local-Web.zip">TAP-2 Local Web ZIP ↓</a></p>
<p align="center">
  <a href="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml"><img alt="Web UI CI" src="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml/badge.svg?branch=main"></a>
  <a href="#web"><img alt="Web • Node 24" src="https://img.shields.io/badge/Web-Node_24-007968"></a>
  <a href="#windows"><img alt="Windows • Python 3.12" src="https://img.shields.io/badge/Windows-Python_3.12-3261A8"></a>
  <a href="../../web/public/structures/atlas/SOURCES.md"><img alt="10 PDB examples" src="https://img.shields.io/badge/PDB-10_examples-7552AE"></a>
  <a href="../../examples/references/README.md"><img alt="TAP-2 • 664 Fvs" src="https://img.shields.io/badge/TAP--2-664_Fvs-AB492F"></a>
  <a href="../../LICENSE"><img alt="Apache 2.0" src="https://img.shields.io/badge/Code-Apache_2.0-253550"></a>
</p>

[![Explora anticuerpos. De la secuencia a la estructura.](../assets/tour.gif)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.26/Antibody-Insight-Explore.mp4)

<p align="center"><a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.26/Antibody-Insight-Explore.mp4"><strong>▶ Ver el vídeo · 30 s</strong></a> · <a href="../features.md">Guía de funciones</a> · <a href="../roadmap.md">Próximos pasos</a></p>

Elige un punto del gráfico para localizar un residuo en 3D. Selecciona un átomo para volver a la secuencia.

## Primeros pasos

| Objetivo | Ruta |
| --- | --- |
| [Comparar secuencias](https://yktsnd.github.io/Antibody-Insight/?example=compare&plot=tap2) | C098 / C099 → Sequences → Align → IMGT / Kabat |
| [Ver contactos](https://yktsnd.github.io/Antibody-Insight/?pdb=1N8Z&chain=B) | 1N8Z → Structures → Antigen · HER2 |
| [Localizar una modificación](https://yktsnd.github.io/Antibody-Insight/?pdb=9YZZ&chain=H&feature=A1CZS) | 9YZZ → Modification → Linker–payload |
| [Buscar un medicamento](https://yktsnd.github.io/Antibody-Insight/?market=1) | Format → ADC / BsAb / VHH |
| [Guardar una imagen](https://yktsnd.github.io/Antibody-Insight/?pdb=1IGT&chain=B) | 1IGT → Save → Observation card |

**Tus archivos**　[Windows](#windows) · SnapGene / Excel / mmCIF　 ·　[Web](#web) · FASTA / GenBank / CSV (local)

**[Guía de funciones](../features.md)** · [Surface / SAP / Overlay](../structure-examples.md) · [Windows](../desktop-guide.md)

<details>
<summary>Misma longitud de las CDR. ¿Qué cambia?</summary>

C098 y C099 coinciden en **46 aminoácidos** de longitud total de las CDR en la distribución TAP-2. Selecciona un rombo y busca la posición **27** de la cadena pesada. C098 tiene **F** y C099 tiene **I**. Activa **Overlay** para ver la posición en ambas estructuras.

![Distribución TAP-2, alineamiento y superposición de C098 y C099](../assets/comparison.png)

TAP-2 reúne 664 Fv en desarrollo clínico. La web calcula la longitud total de las CDR para pares VH/VL compatibles. PSH, PPC, PNC y SFvCSP son referencias publicadas. El percentil no demuestra eficacia.

</details>

## Web

[Privacidad y estadísticas de uso](https://yktsnd.github.io/Antibody-Insight/privacy.html) · Desactivadas por defecto. Solo con tu permiso se envían códigos de acción y campaña a Cloudflare. No se incluyen nombres de archivos ni datos de investigación. Puedes cambiar tu elección en **Usage counts**.

[Productos de EE. UU., la UE y Japón](https://yktsnd.github.io/Antibody-Insight/?market=1) · [15 distribuciones de referencia de EE. UU.](https://yktsnd.github.io/Antibody-Insight/?market=properties) · [PDB 1MLC](https://yktsnd.github.io/Antibody-Insight/?pdb=1MLC)

Introduce un ID público del PDB o arrastra un archivo .pdb para una vista temporal. Para proyectos privados, usa la versión web local o Windows. Fuera de los diez ejemplos, el navegador envía el identificador PDB a RCSB o PDBe.

<details>
<summary>Ejecutar en local · Node.js 24</summary>

Instala Node.js 24 y ejecuta estos comandos desde la raíz del repositorio.

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1 --strictPort
```

Abre el [ejemplo TAP-2](http://127.0.0.1:3000/?example=compare&plot=tap2) o [My workspace](http://127.0.0.1:3000/?workspace=1) para editar. Exporta el JSON antes de borrar los datos del navegador.

</details>

## Windows

Windows abre la misma interfaz que la web local. Para Excel, SnapGene y proyectos existentes, elige **Desktop projects · .ais**. Usa **Menu → Explore selected structure** para abrir el residuo seleccionado.

[Windows (x64 ZIP)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.27.4/AntibodyInsight-Windows-x64.zip) · [Releases / SHA-256](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.27.4)

Extrae todo el ZIP y abre `AntibodyInsight.exe` en la carpeta. Esta versión preliminar sin firma necesita Microsoft Edge WebView2. El ZIP no requiere Python.

El ZIP público no incluye perfiles de codones de humano y ratón. Usa el entorno local original para calcular índices de codones o reproducir ediciones basadas en CAI.

<details>
<summary>Ejecutar en local · Python 3.12</summary>

Con Python 3.12 y Microsoft Edge WebView2 instalados, ejecuta estos comandos en PowerShell desde la raíz del repositorio.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\start.ps1
```

</details>

Windows usa `.ais` para el proyecto y `.aisnap` para la vista. La versión web usa JSON y `.aiview`. Cada vista requiere los datos correspondientes en la misma edición.

## Próximos pasos

¿Qué mediciones se usaron para calcular esta media? Primero haremos más visibles las condiciones del ensayo, el número de réplicas y el motivo por el que falta una barra. Después nos centraremos en conservar el punto de lectura al cambiar de ventana o volver a abrir un proyecto. [→ Próximos pasos](../roadmap.md)

**[Gratis · En desarrollo](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.27.4)**

¿Qué te facilitaría el trabajo? [Abre una incidencia](https://github.com/yktsnd/Antibody-Insight/issues/new) o [escríbeme por correo](mailto:yukiti.snd@gmail.com) para proponer mejoras o contarme qué te ha resultado difícil. También agradezco los [pull requests](https://github.com/yktsnd/Antibody-Insight/pulls), incluso para pequeñas correcciones y traducciones. No incluyas datos de investigación confidenciales.

## Fuentes y guías

Fuentes del vídeo · [1IGT](https://www.rcsb.org/structure/1IGT) · [7N3G](https://www.rcsb.org/structure/7N3G) · [7N3H](https://www.rcsb.org/structure/7N3H) · [1N8Z](https://www.rcsb.org/structure/1N8Z) · [9YZZ](https://www.rcsb.org/structure/9YZZ)

[Guía en inglés](../workbench.md) · [Windows](../desktop-guide.md) · [Referencias](../../examples/references/README.md) · [Contribuir](../../.github/CONTRIBUTING.md) · [Avisos](../../THIRD_PARTY.md) · [Licencia](../../LICENSE)
