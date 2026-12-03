# RNA構造・位置トラック実測記録

## 対象と入力

合成フィクスチャの比較案件を用い、12 ntの注釈DNA上で選択範囲8–9（2 CDS塩基）を計算した。RNA配列・pU値は実験観測ではなく、ViennaRNA 2.8.0の配列依存予測である。

## 実測結果

- RNAfold構造とMFE（kcal/mol）、RNAplfold u=1の局所非対合確率が表示され、方式・条件・ソフトウェア版・入力ハッシュが確認できた。
- pU1はDNA位置トラック上に残り、塩基8から翻訳残基2、構造author Chain A / residue 10Aへ移動し、同じDNA塩基8へ復帰した。
- 塩基確率を蛋白質残基値へ平均・転写せず、配列・翻訳・構造の既存座標対応を利用した。
- MFEをPlotの`Sequence computed`系列として選び、別候補へ移動した後、観測点からExample AのDNA/CDSへ戻った。
- 同じ候補の別DNA成分にも別のRNA計算を保存し、元成分へ戻ると元のRNA分析と位置トラックを再表示した。
- 同一条件の値と位置トラックを案件へ保存し、別プロセスで再開してDNA範囲8–9、選択位置9、RNA分析・トラックを復元した。
- ソース版・配布版ともWebView2 158.0.4370.45、初回/再開のJavaScript page error 0件。

## 検証証拠

- [ソース版 初回・再開の実測JSON](source-release-candidate/desktop.json)
- [配布版 初回・再開の実測JSON](package-release-candidate/desktop.json)
- [ソース版 塩基から構造への画面](source-release-candidate/rna-base-to-structure.png)
- [配布版 RNAトラックとPlotの画面](package-release-candidate/rna-folding-and-local-track.png)
- 回帰試験 156件、Python `compileall`、UI JavaScript `node --check`、`git diff --check`、Windows `build.ps1` は成功。
- 配布ZIP: 38,393,757 bytes、SHA-256 `2E19AA1C74D95D7F4337BE268FD5B0E8F40C88842AF06F889F732775F606A048`。配布先にRNA Python拡張・ViennaRNA DLLディレクトリ・原文`COPYING`が含まれ、実行ファイルでGUI再走した。

## 解釈の範囲と未完了

この実測は合成GUI経路と保存再開の検証であり、RNA構造予測の実験的妥当性検証ではない。GDPa1公開CSVにRNA量・半減期・翻訳速度や対応条件はなく、それらとの相関・予測性能は主張しない。AC-07全体は未合格。AC-04の同義コドン設計検証も本記録では未実施。ViennaRNAの`COPYING`は同梱したが、原文が求める著者への連絡を含む商用製品組み込み・有償再配布の確認は未了であり、配布許諾済みとは扱わない。

短い2 nt計算後の回帰でWindows access violationが再現したため、callback APIから公式の`pfl_fold_up`行列APIへ変更した。変更後は同じPythonプロセスで後続のGenBank解析を含む全156試験を完走し、ソース版・配布版GUIでも同じ範囲を計算した。

## 2026-12-03 部分CDS境界の追検証

部分CDSは全長コドン指標では対象外でも、原配列と翻訳の対応が検証されていればRNAfoldで扱うべきという問題を修正した。5′/3′部分境界、逆鎖、未翻訳終端塩基の除外を合成GenBank境界例で照合した。RNAfoldの選択肢はコドン全長解析の可否から独立し、GUIで部分CDSを選べる。

NCBIの[ON086941.1](https://www.ncbi.nlm.nih.gov/nuccore/ON086941.1/)はLC-CAB-F52抗SARS-CoV-2軽鎖可変領域のmRNA記録で、CDS `<1..>316`、翻訳105 aa、末端未翻訳塩基1 ntだった。アプリのGenBank importerへmRNAを直接入力せず、Biopythonで得た同記録の注釈・座標をRNA計算部へ照合用入力として渡し、315 ntの完全codonだけを計算した。これはmRNA importやGUI受入の証明ではない。実測RNA量等は記録されていないため、MFEはViennaRNA予測値であり、発現や半減期の測定とは解釈しない。[公開記録照合JSON](partial-cds-source/public-record-check.json)

部分CDSのWindows GUI再走は合成DNA fixtureでソース版・配布版とも初回/再開を完了し、部分5′/3′境界ラベル、RNA値、位置トラックを復元した。両方ともWebView2 158.0.4370.45、JavaScript page error 0件。画面は[ソース版](partial-cds-source/partial-cds-boundaries.png)・[配布版](partial-cds-package/partial-cds-boundaries.png)、機械出力は[ソース版](partial-cds-source/desktop.json)・[配布版](partial-cds-package/desktop.json)。局所32件、全163件が成功。Windows ZIPは38,395,936 bytes、SHA-256 `5B85A0C2062AB50114987E2719947925C1EABAAB1B1A13287032E53D63018E8B`。
