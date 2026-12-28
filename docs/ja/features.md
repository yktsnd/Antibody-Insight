# 機能と操作

[ホーム](README.md) · [English](../features.md) · [構造例](../structure-examples.md) · [Windows操作ガイド](../desktop-guide.md) · [開発予定](../roadmap.md)

**Web** と **Local Web** の操作はWindows版の起動画面でも使えます。**Windows** の項目は **Desktop projects · .ais** から開きます。選択位置は **Menu → Explore selected structure** で新画面へ渡せます。各行は代表的な操作例です。スマホは下部タブで切り替えます。表示項目はデータによって変わります。

## 比較の根拠を確認する

- 例の **Import…** は編集用コピーを作る。**Review rows** で候補、出典、版を照合し、不明な行は保留にする。**Download review CSV** は表の出力、**Save receipt** は受領記録だけの保存、**Import accepted records** は確認済みデータの追加に使う。
- **Plots → Measurements** で既存の測定点を横軸に沿って見るには、測定表に axis_name、axis_value、axis_unit を追加する。固定条件は conditions に残し、**Measurement X axis** から軸を選ぶ。除外理由は元行の一覧で確認する。要約値から個別点の復元や曲線の当てはめは行わない。
- **Sequences** では全文と番号付き領域の一致を区別する。**Structures → Fit rows** では採用・除外された位置を確認する。ギャップの理由は元資料で確かめる。
- **Menu → Review decisions** に選択位置と判断理由を残す。**Save project + view** で保存したJSONを **Open project…** で開く。改訂した案件では **Check decisions from an earlier project** で以前の所見を読み込み、見直し箇所を確認する。元の値を確認するため、以前のJSONも保管する。

JSONには配列、受領表の保留行、所見を含む場合がある。共有前に中身を確認する。

## 公開例を調べる

| 目的 | 版 | 操作 |
|---|---|---|
| 全長抗体・Fab・複合体 | Web | [Examples](https://yktsnd.github.io/Antibody-Insight/) → 1IGT / 1HIL / 1N8Z |
| 公開構造・手元の構造を一時表示 | Web | PDB ID / drag .pdb or .cif |
| 製品・標的・分子形式 | Web | [US / EU / JP](https://yktsnd.github.io/Antibody-Insight/?market=1) → Format → ADC / BsAb / VHH → Apply |
| 構造や鎖を追加 | Web | + Compare → PDB ID / name → Add all chains |
| 基準構造の変更・表示切替 | Web | Antibodies → Solo / 👁 |

## 残基を追う

| 目的 | 版 | 操作 |
|---|---|---|
| 2本の鎖を整列 | Web | Sequences → Align → chain |
| 番号が対応する領域の一致率 | Web | Sequences → % ID |
| 番号と領域 | Web | Sequences → IMGT / Kabat → FR / CDR |
| モチーフ・位置・差異へ移動 | Web | Sequences → Find / #pos · Differences |
| 配列物性・注意箇所 | Web | Sequences → Props / Risk |
| 立体構造の該当箇所へ | Web | Sequences → residue → Structures → Focus |
| 配列に戻る | Web | Structures → atom → Sequences |
| 鎖を重ねて対応数を確認 | Web | [Overlay](https://yktsnd.github.io/Antibody-Insight/?pdb=1N8Z&chain=B&residue=30&vs=9YZZ&other=H) → RMSD / pairs |
| 側鎖と元素 | Web | Structures → Atoms |
| 表面・色分け | Web | Structures → Surface · Default → B field / SAP |
| 抗原との近接 | Web | [1N8Z](https://yktsnd.github.io/Antibody-Insight/?pdb=1N8Z&chain=B) → Antigen · HER2 |
| SS結合・糖鎖・リガンド | Web | Sequences / Structures → Modification |
| リンカー・薬物 | Web | [9YZZ](https://yktsnd.github.io/Antibody-Insight/?pdb=9YZZ&chain=H&feature=A1CZS) → Modification → Linker–payload |

## 数値を比べる

| 目的 | 版 | 操作 |
|---|---|---|
| グラフから候補を選択 | Web | [TAP-2](https://yktsnd.github.io/Antibody-Insight/?example=compare&plot=tap2) → Plots → ◆ → Sequences |
| 単位・条件・出典 | Web | C098 / C099 → Antibodies → Values → metric |
| 5指標の参照分布 | Web | 1N8Z → Plots → Structure → Summary → TAP-2 → CDR aa / PSH / PPC / PNC / SFvCSP |
| 米国の参照分布15指標 | Web | Plots → US properties · [catalog](https://yktsnd.github.io/Antibody-Insight/?market=properties) |
| 測定・反復・要約値 | Windows | Import → [CSV](../../examples/measurement-series.csv) → Plots → Records |
| 分布・2軸比較 | Windows | Plots → Assay → Summary / Profile、配列の2軸比較は Summary → Chart |
| 多変量表示 | Windows | Plots → PCA feature space |

## 自分の資料を読み込む

| 目的 | 版 | 操作 |
|---|---|---|
| 例を複製して編集 | Web | Edit copy → Import |
| 書き出した案件を開く | Web | Open project → JSON |
| 配列・測定表 | Web | My workspace → Import → FASTA / GenBank / .dna / CSV / XLSX |
| SnapGene・Excel・FASTA・GenBank | Windows | Import → Choose file → Save reviewed records |
| PDB・mmCIFファイル | Web | Import → File… → .pdb / .cif |
| 構成要素・記録済みADC情報 | Windows | Antibodies → candidate → ⓘ |
| 表示列・並べ替え | Windows | Antibodies → Columns → column heading |

## 注釈付きDNAを確認する

| 目的 | 版 | 操作 |
|---|---|---|
| 環状マップ・注釈区間 | Windows | Sequences → Map / Annotations → CDS |
| 翻訳・元のコドン | Windows | Annotated translations → verified CDS → protein |
| 組成・GC・分子量 | Windows | Sequences → Properties → DNA |
| 区間のRNA折り畳み | Windows | RNA range → Calculate RNA structure |
| ペア比較・複数配列の整列 | Windows | Sequences → Compare → Align sequences / Stack |
| 選択区間の比較 | Windows | Sequences → Compare regions |
| 配列部品と編集履歴 | Windows | Library · Design |

## 保存・再開

| 目的 | 版 | 操作 |
|---|---|---|
| 出典付きの観察画像 | Web | Save → Observation card |
| 配列・結果・案件全体 | Web | Save → FASTA / CSV / Export project JSON |
| Webの表示を復元 | Web | Menu → Bookmarks & sharing → Save Web view / Open Web view |
| 観察を保存・メモ | Windows | Menu → Bookmarks / Project note |
| デスクトップの表示を共有 | Windows | Share view → .aisnap → Restore view |
| データ・画像を書き出す | Windows | Menu → Export FASTA / Results CSV / Observation card |

## データの読み方

- **対応位置**　最大6構造を表示できます。基準鎖、対応数、曖昧さの警告を確認してください。欠測座標は補いません。接触は近接を示し、配列パターンだけでは修飾を確定できません。
- **参照値**　Webで対応するVH/VLから計算できるTAP-2指標は総CDR長です。対応する既存のABodyBuilder2モデルを開くと全5指標を端末内で計算できます。SAPとPSHは別の指標です。米国の参照分布は対応する可変領域の配列由来の値です。
- **DNA**　注釈と翻訳の一致を確認してから元コドンへ戻ります。配列だけから設計ソフト、シグナルペプチドの由来、上市品との同一性は確定できません。共通画面のCAI・%MinMaxはかずさの種別統計から導出した係数を使用。旧Python計算の参照表・tAI用データは同梱しません。
- **共有**　WebはJSONと .aiview、Windowsは .ais と .aisnap が対応します。復元には一致する案件が必要です。共有前にメモや配列を確認してください。ドロップしたPDBの一時表示は再読み込みで消えます。

[形式と制約](../structure-examples.md) · [保存と再開](../workbench.md) · [参照データ](../../examples/references/README.md)

## 値の読み方とファイルの範囲

- **Antibodies** では数値か REF などの印を押すと、元値、条件、出典を確認できます。CSV は表示中の列と絞り込んだ候補が対象です。
- **Plots** は DNA / Protein / Structure / Assay から対象を選びます。DNA → Summary はGC%・CAI・GC3・Lengthを表示し、Presetで指標セットを変更できます。Profile ではGC%と%MinMaxを直接選び、下のCDSバーで区間を確認できます。
- **Sequences** の Full は全長、CDS は翻訳を照合できた領域、Local は選択位置を中心に既定で25塩基です。線状配列の端で範囲を短縮し、環状配列では原点をまたぎます。局所GCは曖昧塩基を分数で扱い、全長とCDSはACGTだけを分母にします。
- **Import** ではExcelの単一シートの配列・測定テンプレートを読みます。数式を評価しません。SnapGeneは塩基配列、形状、対応する注釈を読みます。編集履歴を保持するには元ファイルを残してください。
- **mmCIF** の表示には先頭モデルを使います。対応範囲は単一データブロック、1文字の英数字の著者鎖IDなど、表示用のPDB形式に変換可能なデータです。ローカルファイルの構造由来は自動判定しません。
