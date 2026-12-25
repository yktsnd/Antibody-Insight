<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/assets/antibody-insight-lockup-dark.png">
    <img width="390" src="../../docs/assets/antibody-insight-lockup-light.png" alt="Antibody Insight">
  </picture>
</h1>
<p align="center"><a href="../../README.md">English</a> · <a href="../../docs/ja/README.md">日本語</a> · <a href="../../docs/zh-CN/README.md">简体中文</a> · <a href="../../docs/zh-TW/README.md">繁體中文</a> · <a href="../../docs/pt-BR/README.md">Português (BR)</a> · <b>Español</b></p>

<p align="center"><strong>Del gráfico a un residuo en la estructura.</strong></p>
<p align="center"><a href="https://yktsnd.github.io/Antibody-Insight/"><strong>▶ Probar en la web</strong></a> · <a href="https://yktsnd.github.io/Antibody-Insight/?example=compare&amp;plot=tap2">Comparar con TAP-2</a> · <a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.24/AntibodyInsight-Windows-x64.zip"><strong>Windows ↓</strong></a></p>
<p align="center">
  <a href="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml"><img alt="Web UI CI" src="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml/badge.svg?branch=main"></a>
  <a href="#web"><img alt="Web • Node 24" src="https://img.shields.io/badge/Web-Node_24-007968"></a>
  <a href="#windows"><img alt="Windows • Python 3.12" src="https://img.shields.io/badge/Windows-Python_3.12-3261A8"></a>
  <a href="../../web/public/structures/atlas/SOURCES.md"><img alt="10 PDB examples" src="https://img.shields.io/badge/PDB-10_examples-7552AE"></a>
  <a href="../../examples/references/README.md"><img alt="TAP-2 • 664 Fvs" src="https://img.shields.io/badge/TAP--2-664_Fvs-AB492F"></a>
  <a href="../../LICENSE"><img alt="Apache 2.0" src="https://img.shields.io/badge/Code-Apache_2.0-253550"></a>
</p>

[![El enlace del conjugado en 9YZZ, la numeración IMGT y Kabat y las distribuciones TAP-2](../../docs/assets/tour.gif)](https://raw.githubusercontent.com/yktsnd/Antibody-Insight/main/docs/assets/antibody-insight.mp4)

<p align="center"><a href="https://raw.githubusercontent.com/yktsnd/Antibody-Insight/main/docs/assets/antibody-insight.mp4"><strong>▶ Ver el vídeo · 20 s</strong></a>　·　<a href="https://yktsnd.github.io/Antibody-Insight/?pdb=9YZZ&amp;chain=H&amp;feature=A1CZS">Abrir el sitio de conjugación de 9YZZ</a>　·　<a href="../../docs/assets/cover.png">Imagen fija</a>　·　<a href="#web">Web</a>　·　<a href="#windows">Windows</a></p>

**[Primera versión](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.24) · En desarrollo activo**

¿Qué te facilitaría el trabajo? [Abre una incidencia](https://github.com/yktsnd/Antibody-Insight/issues/new) o [escríbeme por correo](mailto:yukiti.snd@gmail.com) para proponer mejoras o contarme qué te ha resultado difícil. También agradezco los [pull requests](https://github.com/yktsnd/Antibody-Insight/pulls), incluso para pequeñas correcciones y traducciones. No incluyas datos de investigación confidenciales.

## Misma longitud de las CDR. ¿Qué cambia?

C098 y C099 coinciden en **46 aminoácidos** de longitud total de las CDR en la distribución TAP-2. Selecciona un rombo y busca la posición **27** de la cadena pesada. C098 tiene **F** y C099 tiene **I**. Activa **Overlay** para ver la posición en ambas estructuras.

![Distribución TAP-2, alineamiento y superposición de C098 y C099](../../docs/assets/comparison.png)

**Comparte la vista.** En el espacio de trabajo editable, usa **Menu → Export JSON** y **Bookmarks & sharing… → Save Web view**. Tu colega puede abrir ambos archivos a la vez con **Open project…**. El JSON contiene los datos y las notas. Revísalo antes de compartirlo.

**Explora otra pregunta.** [Prueba una IgG completa, un Fab o un complejo](../../docs/structure-examples.md). Abre 1N8Z para ver trastuzumab junto a HER2 o [compara dos anticuerpos anti-CD20](../../docs/cd20-tap2-walkthrough.md) en Windows.

Ambas ediciones son gratuitas, funcionan en local y no requieren cuenta. La interfaz está en inglés. Los datos ausentes se distinguen de los ceros. Tú eliges los candidatos.

## Web

**Continúa desde una estructura.** Usa Sequences → % ID para comparar posiciones con numeración compartida y Structures → Atoms para ver los elementos de la cadena lateral. Guarda una imagen con Save → Observation card. Exporta el JSON y ábrelo en la versión web local con Open project, o usa Edit copy directamente en esa versión. En Plots puedes alternar entre Measurements y Reference distributions. Revisa las secuencias y coordenadas del JSON antes de compartirlo.

[Probar en la web](https://yktsnd.github.io/Antibody-Insight/) · [Comparar con TAP-2](https://yktsnd.github.io/Antibody-Insight/?example=compare&plot=tap2)

[Productos de EE. UU., la UE y Japón](https://yktsnd.github.io/Antibody-Insight/?market=1) · [15 distribuciones de referencia de EE. UU.](https://yktsnd.github.io/Antibody-Insight/?market=properties) · [PDB 1MLC](https://yktsnd.github.io/Antibody-Insight/?pdb=1MLC)

Fuera de los diez ejemplos, el navegador envía el identificador PDB a RCSB o PDBe. Usa la versión local para editar o abrir datos privados.

**Ejecutar desde el código fuente**

Instala Node.js 24 y ejecuta estos comandos desde la raíz del repositorio.

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1 --strictPort
```

Abre el [ejemplo TAP-2](http://127.0.0.1:3000/?example=compare&plot=tap2) o [My workspace](http://127.0.0.1:3000/?workspace=1) para editar. Exporta el JSON antes de borrar los datos del navegador.

## Windows

[Windows (x64 ZIP)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.24/AntibodyInsight-Windows-x64.zip) · [Releases / SHA-256](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.24)

El ZIP público no incluye perfiles de codones de humano y ratón. Usa el entorno local original para calcular índices de codones o reproducir ediciones basadas en CAI.

Extrae todo el ZIP y abre `AntibodyInsight.exe` en la carpeta. Esta versión preliminar sin firma necesita Microsoft Edge WebView2. El ZIP no requiere Python.

**Ejecutar desde el código fuente**

Con Python 3.12 y Microsoft Edge WebView2 instalados, ejecuta estos comandos en PowerShell desde la raíz del repositorio.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\start.ps1
```

Windows usa `.ais` para el proyecto y `.aisnap` para la vista. La versión web usa JSON y `.aiview`. Cada vista requiere los datos correspondientes en la misma edición.

## Fuentes y guías

El vídeo comienza con el enlazador y el fármaco de [9YZZ](https://www.rcsb.org/structure/9YZZ). El ejemplo de C098 y C099 usa [7N3G](https://www.rcsb.org/structure/7N3G) y [7N3H](https://www.rcsb.org/structure/7N3H). El percentil TAP-2 indica la posición entre 664 Fv en desarrollo clínico. No demuestra eficacia ni explica el efecto de una sustitución.

[Guía en inglés](../../docs/workbench.md) · [Windows](../../docs/desktop-guide.md) · [Referencias](../../examples/references/README.md) · [Verificación](../../DEVELOPMENT.md) · [Avisos](../../THIRD_PARTY.md) · [Licencia](../../LICENSE)
