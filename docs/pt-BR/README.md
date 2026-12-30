<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/antibody-insight-lockup-dark.png">
    <img width="390" src="../assets/antibody-insight-lockup-light.png" alt="Antibody Insight">
  </picture>
</h1>
<p align="center"><a href="../../README.md">English</a> · <a href="../ja/README.md">日本語</a> · <a href="../zh-CN/README.md">简体中文</a> · <a href="../zh-TW/README.md">繁體中文</a> · <b>Português (BR)</b> · <a href="../es/README.md">Español</a></p>

<p align="center"><strong>Explore anticorpos. Da sequência à estrutura.</strong></p>
<p align="center"><a href="https://yktsnd.github.io/Antibody-Insight/"><strong>▶ Testar na web</strong></a> · <a href="https://yktsnd.github.io/Antibody-Insight/?example=compare&amp;plot=tap2">Comparar no TAP-2</a> · <a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.27.4/AntibodyInsight-Windows-x64.zip"><strong>Baixar para Windows ↓</strong></a></p>
<p align="center"><a href="../tap2-local.md">Cálculo local de TAP-2</a> · <a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.27.4/AntibodyInsight-TAP2-Local-Web.zip">TAP-2 Local Web ZIP ↓</a></p>
<p align="center">
  <a href="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml"><img alt="Web UI CI" src="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml/badge.svg?branch=main"></a>
  <a href="#web"><img alt="Web • Node 24" src="https://img.shields.io/badge/Web-Node_24-007968"></a>
  <a href="#windows"><img alt="Windows • Python 3.12" src="https://img.shields.io/badge/Windows-Python_3.12-3261A8"></a>
  <a href="../../web/public/structures/atlas/SOURCES.md"><img alt="10 PDB examples" src="https://img.shields.io/badge/PDB-10_examples-7552AE"></a>
  <a href="../../examples/references/README.md"><img alt="TAP-2 • 664 Fvs" src="https://img.shields.io/badge/TAP--2-664_Fvs-AB492F"></a>
  <a href="../../LICENSE"><img alt="Apache 2.0" src="https://img.shields.io/badge/Code-Apache_2.0-253550"></a>
</p>

[![Explore anticorpos. Da sequência à estrutura.](../assets/tour.gif)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.26/Antibody-Insight-Explore.mp4)

<p align="center"><a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.26/Antibody-Insight-Explore.mp4"><strong>▶ Ver o vídeo · 30 s</strong></a> · <a href="../features.md">Guia de recursos</a> · <a href="../roadmap.md">Próximos passos</a></p>

Escolha um ponto no gráfico para localizar um resíduo em 3D. Selecione um átomo para voltar à sequência.

## Comece aqui

| Objetivo | Caminho |
| --- | --- |
| [Comparar sequências](https://yktsnd.github.io/Antibody-Insight/?example=compare&plot=tap2) | C098 / C099 → Sequences → Align → IMGT / Kabat |
| [Ver contatos](https://yktsnd.github.io/Antibody-Insight/?pdb=1N8Z&chain=B) | 1N8Z → Structures → Antigen · HER2 |
| [Localizar uma modificação](https://yktsnd.github.io/Antibody-Insight/?pdb=9YZZ&chain=H&feature=A1CZS) | 9YZZ → Modification → Linker–payload |
| [Buscar um medicamento](https://yktsnd.github.io/Antibody-Insight/?market=1) | Format → ADC / BsAb / VHH |
| [Salvar uma imagem](https://yktsnd.github.io/Antibody-Insight/?pdb=1IGT&chain=B) | 1IGT → Save → Observation card |

**Seus arquivos**　[Windows](#windows) · SnapGene / Excel / mmCIF　 ·　[Web](#web) · FASTA / GenBank / CSV (local)

**[Guia de recursos](../features.md)** · [Surface / SAP / Overlay](../structure-examples.md) · [Windows](../desktop-guide.md)

<details>
<summary>Mesmo comprimento total das CDRs. O que muda na sequência?</summary>

No gráfico do TAP-2, C098 e C099 coincidem em **46 aminoácidos** de comprimento total das CDRs. Clique em um dos losangos e procure a **posição 27** na sequência da cadeia pesada. Em C098, há uma **F**. Em C099, há uma **I**. Ative **Overlay** para comparar essa posição nas duas estruturas sobrepostas.

![Distribuição do TAP-2, alinhamento de F27 e I27 e sobreposição das estruturas](../assets/comparison.png)

O TAP-2 reúne 664 Fvs em desenvolvimento clínico. A versão web calcula o comprimento total das CDRs para pares VH/VL compatíveis. PSH, PPC, PNC e SFvCSP são referências publicadas. O percentil não comprova eficácia.

</details>

## Web

[Privacidade e contagens de uso](https://yktsnd.github.io/Antibody-Insight/privacy.html) · Desativadas por padrão. Com sua permissão, enviamos códigos de ação e campanha à Cloudflare, sem nomes de arquivos nem dados de pesquisa. Altere sua escolha em **Usage counts**.

[Produtos dos EUA, da UE e do Japão](https://yktsnd.github.io/Antibody-Insight/?market=1) · [15 distribuições de referência dos EUA](https://yktsnd.github.io/Antibody-Insight/?market=properties) · [PDB 1MLC](https://yktsnd.github.io/Antibody-Insight/?pdb=1MLC)

Digite um ID público do PDB ou arraste um arquivo .pdb para uma visualização temporária. Para projetos privados, use a versão web local ou o Windows. Além dos dez exemplos, o navegador envia o código PDB ao RCSB ou PDBe.

<details>
<summary>Executar localmente · Node.js 24</summary>

Instale o Node.js 24 e execute os comandos na pasta raiz do repositório.

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1 --strictPort
```

Abra o [exemplo do TAP-2](http://127.0.0.1:3000/?example=compare&plot=tap2) ou acesse [My workspace](http://127.0.0.1:3000/?workspace=1) para editar. Exporte o JSON antes de limpar os dados do navegador.

</details>

## Windows

O Windows abre a mesma interface da web local. Para Excel, SnapGene e projetos existentes, escolha **Desktop projects · .ais**. Use **Menu → Explore selected structure** para abrir o resíduo selecionado.

[Baixar para Windows (x64 ZIP)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.27.4/AntibodyInsight-Windows-x64.zip) · [Releases / SHA-256](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.27.4)

Extraia todo o ZIP e abra `AntibodyInsight.exe` dentro da pasta. Esta prévia não tem assinatura digital e requer o Microsoft Edge WebView2. O ZIP dispensa a instalação do Python.

O ZIP público não inclui perfis de códons humanos e de camundongos. Para calcular índices de códons ou reproduzir edições baseadas em CAI, use o ambiente local original.

<details>
<summary>Executar localmente · Python 3.12</summary>

Com o Python 3.12 e o Microsoft Edge WebView2 instalados, abra o PowerShell na pasta raiz do repositório e execute os comandos abaixo.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\start.ps1
```

</details>

No Windows, o projeto usa `.ais` e a visualização usa `.aisnap`. Na web, os formatos são JSON e `.aiview`. Para restaurar a visualização, use a mesma edição e os dados correspondentes.

## Próximos passos

Quais medições entraram no cálculo desta média? Primeiro, vamos destacar as condições do ensaio, o número de réplicas e por que uma barra não aparece. Depois, vamos facilitar a retomada da análise no mesmo ponto ao trocar de janela ou reabrir um projeto. [→ Próximos passos](../roadmap.md)

**[Gratuito · Em desenvolvimento](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.27.4)**

O que facilitaria seu trabalho? [Abra uma issue](https://github.com/yktsnd/Antibody-Insight/issues/new) ou [envie um e-mail](mailto:yukiti.snd@gmail.com) com sugestões, dificuldades ou relatos de erros. [Pull requests](https://github.com/yktsnd/Antibody-Insight/pulls) são muito bem-vindos, inclusive para pequenas correções e traduções. Não inclua dados de pesquisa confidenciais.

## Fontes e guias

Fontes do vídeo · [1IGT](https://www.rcsb.org/structure/1IGT) · [7N3G](https://www.rcsb.org/structure/7N3G) · [7N3H](https://www.rcsb.org/structure/7N3H) · [1N8Z](https://www.rcsb.org/structure/1N8Z) · [9YZZ](https://www.rcsb.org/structure/9YZZ)

[Guia de uso em inglês](../workbench.md) · [Guia do Windows](../desktop-guide.md) · [Referências](../../examples/references/README.md) · [Como contribuir](../../.github/CONTRIBUTING.md) · [Avisos de terceiros](../../THIRD_PARTY.md) · [Licença](../../LICENSE)
