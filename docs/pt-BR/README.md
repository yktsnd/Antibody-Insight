<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/assets/antibody-insight-lockup-dark.png">
    <img width="390" src="../../docs/assets/antibody-insight-lockup-light.png" alt="Antibody Insight">
  </picture>
</h1>
<p align="center"><a href="../../README.md">English</a> · <a href="../../docs/ja/README.md">日本語</a> · <a href="../../docs/zh-CN/README.md">简体中文</a> · <a href="../../docs/zh-TW/README.md">繁體中文</a> · <b>Português (BR)</b> · <a href="../../docs/es/README.md">Español</a></p>

<p align="center"><strong>Do gráfico a um único resíduo na estrutura 3D.</strong></p>
<p align="center"><a href="https://yktsnd.github.io/Antibody-Insight/"><strong>▶ Testar na web</strong></a> · <a href="https://yktsnd.github.io/Antibody-Insight/?example=compare&amp;plot=tap2">Comparar no TAP-2</a> · <a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.24/AntibodyInsight-Windows-x64.zip"><strong>Baixar para Windows ↓</strong></a></p>
<p align="center">
  <a href="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml"><img alt="Web UI CI" src="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml/badge.svg?branch=main"></a>
  <a href="#web"><img alt="Web • Node 24" src="https://img.shields.io/badge/Web-Node_24-007968"></a>
  <a href="#windows"><img alt="Windows • Python 3.12" src="https://img.shields.io/badge/Windows-Python_3.12-3261A8"></a>
  <a href="../../web/public/structures/atlas/SOURCES.md"><img alt="10 PDB examples" src="https://img.shields.io/badge/PDB-10_examples-7552AE"></a>
  <a href="../../examples/references/README.md"><img alt="TAP-2 • 664 Fvs" src="https://img.shields.io/badge/TAP--2-664_Fvs-AB492F"></a>
  <a href="../../LICENSE"><img alt="Apache 2.0" src="https://img.shields.io/badge/Code-Apache_2.0-253550"></a>
</p>

[![Conjugação em 9YZZ, numeração IMGT e Kabat e distribuições TAP-2](../../docs/assets/tour.gif)](https://raw.githubusercontent.com/yktsnd/Antibody-Insight/main/docs/assets/antibody-insight.mp4)

<p align="center"><a href="https://raw.githubusercontent.com/yktsnd/Antibody-Insight/main/docs/assets/antibody-insight.mp4"><strong>▶ Assistir ao vídeo · 20 s</strong></a>　·　<a href="https://yktsnd.github.io/Antibody-Insight/?pdb=9YZZ&amp;chain=H&amp;feature=A1CZS">Abrir o local de conjugação de 9YZZ</a>　·　<a href="../../docs/assets/cover.png">Imagem</a>　·　<a href="#web">Web</a>　·　<a href="#windows">Windows</a></p>

**[Primeira versão](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.24) · Em desenvolvimento ativo**

O que facilitaria seu trabalho? [Abra uma issue](https://github.com/yktsnd/Antibody-Insight/issues/new) ou [envie um e-mail](mailto:yukiti.snd@gmail.com) com sugestões, dificuldades ou relatos de erros. [Pull requests](https://github.com/yktsnd/Antibody-Insight/pulls) são muito bem-vindos, inclusive para pequenas correções e traduções. Não inclua dados de pesquisa confidenciais.

## Mesmo comprimento total das CDRs. O que muda na sequência?

No gráfico do TAP-2, C098 e C099 coincidem em **46 aminoácidos** de comprimento total das CDRs. Clique em um dos losangos e procure a **posição 27** na sequência da cadeia pesada. Em C098, há uma **F**. Em C099, há uma **I**. Ative **Overlay** para comparar essa posição nas duas estruturas sobrepostas.

![Distribuição do TAP-2, alinhamento de F27 e I27 e sobreposição das estruturas](../../docs/assets/comparison.png)

**Compartilhe a análise.** Na área de trabalho editável, selecione **Menu → Export JSON** e salve a visualização em **Bookmarks & sharing… → Save Web view**. Outra pessoa pode abrir os dois arquivos juntos em **Open project…** e continuar em uma cópia independente. O JSON inclui dados e anotações. Confira o conteúdo e as permissões antes de compartilhar.

**Explore outra pergunta.** Escolha uma IgG inteira, um fragmento Fab ou um complexo antígeno-anticorpo entre os [10 exemplos](../../docs/structure-examples.md). Abra 1N8Z para ver a posição do trastuzumabe em relação ao HER2. No Windows, experimente a [comparação de dois anticorpos anti-CD20](../../docs/cd20-tap2-walkthrough.md).

As duas versões são gratuitas e funcionam localmente, sem cadastro. A interface está em inglês. Os dados ausentes aparecem separados dos valores iguais a zero. A escolha dos candidatos fica com você.

## Web

**Continue a partir de uma estrutura.** Use Sequences → % ID para comparar posições com numeração em comum e Structures → Atoms para ver os elementos da cadeia lateral. Salve uma imagem com Save → Observation card. Exporte o JSON e abra-o na versão Web local com Open project, ou use Edit copy diretamente nessa versão. Em Plots, alterne entre Measurements e Reference distributions. Confira as sequências e coordenadas do JSON antes de compartilhá-lo.

[Testar na web](https://yktsnd.github.io/Antibody-Insight/) · [Comparar no TAP-2](https://yktsnd.github.io/Antibody-Insight/?example=compare&plot=tap2)

[Produtos dos EUA, da UE e do Japão](https://yktsnd.github.io/Antibody-Insight/?market=1) · [15 distribuições de referência dos EUA](https://yktsnd.github.io/Antibody-Insight/?market=properties) · [PDB 1MLC](https://yktsnd.github.io/Antibody-Insight/?pdb=1MLC)

Além dos dez exemplos, o navegador envia o código PDB ao RCSB ou PDBe. Use a versão local para editar e abrir arquivos privados.

**Executar a partir do código-fonte**

Instale o Node.js 24 e execute os comandos na pasta raiz do repositório.

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1 --strictPort
```

Abra o [exemplo do TAP-2](http://127.0.0.1:3000/?example=compare&plot=tap2) ou acesse [My workspace](http://127.0.0.1:3000/?workspace=1) para editar. Exporte o JSON antes de limpar os dados do navegador.

## Windows

[Baixar para Windows (x64 ZIP)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.24/AntibodyInsight-Windows-x64.zip) · [Releases / SHA-256](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.24)

O ZIP público não inclui perfis de códons humanos e de camundongos. Para calcular índices de códons ou reproduzir edições baseadas em CAI, use o ambiente local original.

Extraia todo o ZIP e abra `AntibodyInsight.exe` dentro da pasta. Esta prévia não tem assinatura digital e requer o Microsoft Edge WebView2. O ZIP dispensa a instalação do Python.

**Executar a partir do código-fonte**

Com o Python 3.12 e o Microsoft Edge WebView2 instalados, abra o PowerShell na pasta raiz do repositório e execute os comandos abaixo.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\start.ps1
```

No Windows, o projeto usa `.ais` e a visualização usa `.aisnap`. Na web, os formatos são JSON e `.aiview`. Para restaurar a visualização, use a mesma edição e os dados correspondentes.

## Fontes e guias

O vídeo começa com o ligante e o fármaco em [9YZZ](https://www.rcsb.org/structure/9YZZ). O exemplo de C098 e C099 usa [7N3G](https://www.rcsb.org/structure/7N3G) e [7N3H](https://www.rcsb.org/structure/7N3H). O percentil do TAP-2 indica a posição relativa entre 664 Fvs em desenvolvimento clínico. Ele não determina a eficácia nem explica o efeito de uma substituição.

[Guia de uso em inglês](../../docs/workbench.md) · [Guia do Windows](../../docs/desktop-guide.md) · [Referências](../../examples/references/README.md) · [Verificação](../../DEVELOPMENT.md) · [Avisos de terceiros](../../THIRD_PARTY.md) · [Licença](../../LICENSE)
