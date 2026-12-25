<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/assets/antibody-insight-lockup-dark.png">
    <img width="390" src="../../docs/assets/antibody-insight-lockup-light.png" alt="Antibody Insight">
  </picture>
</h1>
<p align="center"><a href="../../README.md">English</a> · <a href="../../docs/ja/README.md">日本語</a> · <b>简体中文</b> · <a href="../../docs/zh-TW/README.md">繁體中文</a> · <a href="../../docs/pt-BR/README.md">Português (BR)</a> · <a href="../../docs/es/README.md">Español</a></p>

<p align="center"><strong>从图表追踪到三维结构中的单个残基。</strong></p>
<p align="center"><a href="https://yktsnd.github.io/Antibody-Insight/"><strong>▶ 在线体验</strong></a> · <a href="https://yktsnd.github.io/Antibody-Insight/?example=compare&amp;plot=tap2">TAP-2 比较</a> · <a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.24/AntibodyInsight-Windows-x64.zip"><strong>下载 Windows 版 ↓</strong></a></p>
<p align="center">
  <a href="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml"><img alt="Web UI CI" src="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml/badge.svg?branch=main"></a>
  <a href="#web"><img alt="Web • Node 24" src="https://img.shields.io/badge/Web-Node_24-007968"></a>
  <a href="#windows"><img alt="Windows • Python 3.12" src="https://img.shields.io/badge/Windows-Python_3.12-3261A8"></a>
  <a href="../../web/public/structures/atlas/SOURCES.md"><img alt="10 PDB examples" src="https://img.shields.io/badge/PDB-10_examples-7552AE"></a>
  <a href="../../examples/references/README.md"><img alt="TAP-2 • 664 Fvs" src="https://img.shields.io/badge/TAP--2-664_Fvs-AB492F"></a>
  <a href="../../LICENSE"><img alt="Apache 2.0" src="https://img.shields.io/badge/Code-Apache_2.0-253550"></a>
</p>

[![查看 9YZZ 的连接子与药物、IMGT 和 Kabat 编号以及 TAP-2 分布](../../docs/assets/tour.gif)](https://raw.githubusercontent.com/yktsnd/Antibody-Insight/main/docs/assets/antibody-insight.mp4)

<p align="center"><a href="https://raw.githubusercontent.com/yktsnd/Antibody-Insight/main/docs/assets/antibody-insight.mp4"><strong>▶ 观看视频 · 20 秒</strong></a>　·　<a href="https://yktsnd.github.io/Antibody-Insight/?pdb=9YZZ&amp;chain=H&amp;feature=A1CZS">打开 9YZZ 的偶联位点</a>　·　<a href="../../docs/assets/cover.png">静态图</a>　·　<a href="#web">Web</a>　·　<a href="#windows">Windows</a></p>

**[首个版本](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.24) · 持续开发中**

哪些地方不够顺手？还希望增加什么功能？欢迎[提交 Issue](https://github.com/yktsnd/Antibody-Insight/issues/new) 或[发邮件](mailto:yukiti.snd@gmail.com)告诉我。也非常欢迎[提交 PR](https://github.com/yktsnd/Antibody-Insight/pulls)，哪怕只是修正一处文字或改进翻译。请勿附上保密的研究数据。

## CDR 总长度相同，序列哪里不同？

在 TAP-2 分布图中，C098 和 C099 的 CDR 总长度都是 **46 个氨基酸**。点击任一菱形标记，查看重链序列的**第 27 位**。C098 在这里是 **F**，C099 是 **I**。开启 **Overlay**，在叠合的三维结构中查看对应位置。

![同一画面显示 TAP-2 分布、重链第 27 位的 F 和 I 以及两个结构的叠合结果](../../docs/assets/comparison.png)

**让同事接着看。** 在可编辑的工作区中，选择 **Menu → Export JSON** 导出项目，再用 **Bookmarks & sharing… → Save Web view** 保存视图。同事可以通过 **Open project…** 同时打开两个文件，在独立副本中继续分析。项目 JSON 包含数据和笔记，分享前请确认授权范围。

**换个问题试试。** 从 [10 个结构实例](../../docs/structure-examples.md)中选择完整抗体、Fab 片段或抗体与抗原的复合物。打开 1N8Z 查看曲妥珠单抗与 HER2 的空间关系。Windows 版还提供了[两种抗 CD20 抗体的比较示例](../../docs/cd20-tap2-walkthrough.md)。

两个版本均可免费在本地运行，无需注册。界面为英文。缺失值与零分开显示，由研究人员自行选择候选抗体。

## Web

**继续分析结构。** 在 Sequences → % ID 查看共有编号位置的一致率，在 Structures → Atoms 查看侧链元素。用 Save → Observation card 保存 PNG。导出项目 JSON 后，在本地 Web 版选择 Open project，或直接用 Edit copy 创建独立副本。在 Plots 中切换 Measurements 和 Reference distributions。分享前请检查 JSON 中的序列和坐标。

[在线体验](https://yktsnd.github.io/Antibody-Insight/) · [TAP-2 比较](https://yktsnd.github.io/Antibody-Insight/?example=compare&plot=tap2)

[美国、欧盟和日本抗体药物](https://yktsnd.github.io/Antibody-Insight/?market=1) · [美国参考分布（15 项）](https://yktsnd.github.io/Antibody-Insight/?market=properties) · [PDB 1MLC](https://yktsnd.github.io/Antibody-Insight/?pdb=1MLC)

查看内置的十个示例以外的结构时，浏览器会将公开的 PDB 编号发送到 RCSB 或 PDBe。请使用本地版导入个人数据或编辑项目。

**从源代码运行**

安装 Node.js 24 后，在仓库根目录运行以下命令。

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1 --strictPort
```

启动后打开 [TAP-2 比较示例](http://127.0.0.1:3000/?example=compare&plot=tap2)或进入 [My workspace](http://127.0.0.1:3000/?workspace=1) 编辑。清除浏览器数据前，请先导出 JSON 备份。

## Windows

[下载 Windows 版 (x64 ZIP)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.24/AntibodyInsight-Windows-x64.zip) · [Releases / SHA-256](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.24)

公开版 ZIP 不含人和小鼠的密码子参考数据。计算密码子指标或重现基于 CAI 的编辑时，请使用原来的本地环境。

完整解压 ZIP 后，运行文件夹内的 `AntibodyInsight.exe`。此预览版未签名，需要 Microsoft Edge WebView2。使用 ZIP 版无需安装 Python。

**从源代码运行**

安装 Python 3.12 和 Microsoft Edge WebView2 后，在仓库根目录用 PowerShell 运行以下命令。

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\start.ps1
```

Windows 版使用 `.ais` 保存项目、`.aisnap` 保存视图。Web 版使用 JSON 和 `.aiview`。恢复视图需要同一版本中匹配的项目数据。

## 数据来源与指南

视频开头展示 [9YZZ](https://www.rcsb.org/structure/9YZZ) 的连接子与药物。另一个 C098/C099 比较示例采用 [7N3G](https://www.rcsb.org/structure/7N3G) 和 [7N3H](https://www.rcsb.org/structure/7N3H)。TAP-2 百分位数表示一个指标在 664 个处于临床开发阶段的 Fv 中的相对位置，不能据此判断疗效或推断氨基酸替换的影响。

[操作指南（英文）](../../docs/workbench.md) · [Windows 指南](../../docs/desktop-guide.md) · [参考数据](../../examples/references/README.md) · [验证记录](../../DEVELOPMENT.md) · [第三方声明](../../THIRD_PARTY.md) · [许可证](../../LICENSE)
