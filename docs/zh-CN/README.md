<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/antibody-insight-lockup-dark.png">
    <img width="390" src="../assets/antibody-insight-lockup-light.png" alt="Antibody Insight">
  </picture>
</h1>
<p align="center"><a href="../../README.md">English</a> · <a href="../ja/README.md">日本語</a> · <b>简体中文</b> · <a href="../zh-TW/README.md">繁體中文</a> · <a href="../pt-BR/README.md">Português (BR)</a> · <a href="../es/README.md">Español</a></p>

<p align="center"><strong>探索抗体，从序列到结构。</strong></p>
<p align="center"><a href="https://yktsnd.github.io/Antibody-Insight/"><strong>▶ 在线体验</strong></a> · <a href="https://yktsnd.github.io/Antibody-Insight/?example=compare&amp;plot=tap2">TAP-2 比较</a> · <a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.27.4/AntibodyInsight-Windows-x64.zip"><strong>下载 Windows 版 ↓</strong></a></p>
<p align="center"><a href="../tap2-local.md">TAP-2 本地计算</a> · <a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.27.4/AntibodyInsight-TAP2-Local-Web.zip">TAP-2 Local Web ZIP ↓</a></p>
<p align="center">
  <a href="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml"><img alt="Web UI CI" src="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml/badge.svg?branch=main"></a>
  <a href="#web"><img alt="Web • Node 24" src="https://img.shields.io/badge/Web-Node_24-007968"></a>
  <a href="#windows"><img alt="Windows • Python 3.12" src="https://img.shields.io/badge/Windows-Python_3.12-3261A8"></a>
  <a href="../../web/public/structures/atlas/SOURCES.md"><img alt="10 PDB examples" src="https://img.shields.io/badge/PDB-10_examples-7552AE"></a>
  <a href="../../examples/references/README.md"><img alt="TAP-2 • 664 Fvs" src="https://img.shields.io/badge/TAP--2-664_Fvs-AB492F"></a>
  <a href="../../LICENSE"><img alt="Apache 2.0" src="https://img.shields.io/badge/Code-Apache_2.0-253550"></a>
</p>

[![探索抗体，从序列到结构。](../assets/tour.gif)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.26/Antibody-Insight-Explore.mp4)

<p align="center"><a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.26/Antibody-Insight-Explore.mp4"><strong>▶ 观看视频 · 30 秒</strong></a> · <a href="../features.md">功能与操作</a> · <a href="../roadmap.md">开发计划</a></p>

从图中的一个点找到三维结构中的残基。选择原子即可返回对应的序列位置。

## 快速上手

| 目标 | 操作路径 |
| --- | --- |
| [比较序列](https://yktsnd.github.io/Antibody-Insight/?example=compare&plot=tap2) | C098 / C099 → Sequences → Align → IMGT / Kabat |
| [查看抗原接触](https://yktsnd.github.io/Antibody-Insight/?pdb=1N8Z&chain=B) | 1N8Z → Structures → Antigen · HER2 |
| [定位修饰](https://yktsnd.github.io/Antibody-Insight/?pdb=9YZZ&chain=H&feature=A1CZS) | 9YZZ → Modification → Linker–payload |
| [查找药物](https://yktsnd.github.io/Antibody-Insight/?market=1) | Format → ADC / BsAb / VHH |
| [保存观察图](https://yktsnd.github.io/Antibody-Insight/?pdb=1IGT&chain=B) | 1IGT → Save → Observation card |

**本地文件**　[Windows](#windows) · SnapGene / Excel / mmCIF　 ·　[Web](#web) · FASTA / GenBank / CSV (local)

**[功能与操作](../features.md)** · [Surface / SAP / Overlay](../structure-examples.md) · [Windows](../desktop-guide.md)

<details>
<summary>CDR 总长度相同，序列哪里不同？</summary>

在 TAP-2 分布图中，C098 和 C099 的 CDR 总长度都是 **46 个氨基酸**。点击任一菱形标记，查看重链序列的**第 27 位**。C098 在这里是 **F**，C099 是 **I**。开启 **Overlay**，在叠合的三维结构中查看对应位置。

![同一画面显示 TAP-2 分布、重链第 27 位的 F 和 I 以及两个结构的叠合结果](../assets/comparison.png)

TAP-2 参考集包括 664 个临床开发阶段的 Fv。网页版可为符合条件的 VH/VL 配对计算 CDR 总长度。PSH、PPC、PNC 和 SFvCSP 仅提供已发表的参考值。百分位数不能证明疗效。

</details>

## Web

[隐私与使用统计](https://yktsnd.github.io/Antibody-Insight/privacy.html) · 默认关闭。仅在您同意后才向 Cloudflare 发送预设的操作和来源代码，不包含文件名或研究数据。可在 **Usage counts** 中更改设置。

[美国、欧盟和日本抗体药物](https://yktsnd.github.io/Antibody-Insight/?market=1) · [美国参考分布（15 项）](https://yktsnd.github.io/Antibody-Insight/?market=properties) · [PDB 1MLC](https://yktsnd.github.io/Antibody-Insight/?pdb=1MLC)

输入公开的 PDB ID，或拖入一个 .pdb 文件临时查看。私有项目请使用本地网页版或 Windows 版。 查看内置的十个示例以外的结构时，浏览器会将公开的 PDB 编号发送到 RCSB 或 PDBe。

<details>
<summary>本地运行 · Node.js 24</summary>

安装 Node.js 24 后，在仓库根目录运行以下命令。

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1 --strictPort
```

启动后打开 [TAP-2 比较示例](http://127.0.0.1:3000/?example=compare&plot=tap2)或进入 [My workspace](http://127.0.0.1:3000/?workspace=1) 编辑。清除浏览器数据前，请先导出 JSON 备份。

</details>

## Windows

Windows 版使用与本地网页版相同的界面。通过 **Desktop projects · .ais** 打开 Excel、SnapGene 或已有项目。选择 **Menu → Explore selected structure** 查看对应残基。

[下载 Windows 版 (x64 ZIP)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.27.4/AntibodyInsight-Windows-x64.zip) · [Releases / SHA-256](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.27.4)

完整解压 ZIP 后，运行文件夹内的 `AntibodyInsight.exe`。此预览版未签名，需要 Microsoft Edge WebView2。使用 ZIP 版无需安装 Python。

公开版 ZIP 不含人和小鼠的密码子参考数据。计算密码子指标或重现基于 CAI 的编辑时，请使用原来的本地环境。

<details>
<summary>本地运行 · Python 3.12</summary>

安装 Python 3.12 和 Microsoft Edge WebView2 后，在仓库根目录用 PowerShell 运行以下命令。

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\start.ps1
```

</details>

Windows 版使用 `.ais` 保存项目、`.aisnap` 保存视图。Web 版使用 JSON 和 `.aiview`。恢复视图需要同一版本中匹配的项目数据。

## 开发计划

这个平均值来自哪些测量？我们会先让实验条件、重复测量次数以及某些柱子未显示的原因更容易看清。接下来，我们会改进窗口切换和项目重新打开时的位置恢复功能。 [→ 开发计划](../roadmap.md)

**[免费 · 开发中](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.27.4)**

哪些地方不够顺手？还希望增加什么功能？欢迎[提交 Issue](https://github.com/yktsnd/Antibody-Insight/issues/new) 或[发邮件](mailto:yukiti.snd@gmail.com)告诉我。也非常欢迎[提交 PR](https://github.com/yktsnd/Antibody-Insight/pulls)，哪怕只是修正一处文字或改进翻译。请勿附上保密的研究数据。

## 数据来源与指南

视频来源 · [1IGT](https://www.rcsb.org/structure/1IGT) · [7N3G](https://www.rcsb.org/structure/7N3G) · [7N3H](https://www.rcsb.org/structure/7N3H) · [1N8Z](https://www.rcsb.org/structure/1N8Z) · [9YZZ](https://www.rcsb.org/structure/9YZZ)

[操作指南（英文）](../workbench.md) · [Windows 指南](../desktop-guide.md) · [参考数据](../../examples/references/README.md) · [贡献指南](../../.github/CONTRIBUTING.md) · [第三方声明](../../THIRD_PARTY.md) · [许可证](../../LICENSE)
