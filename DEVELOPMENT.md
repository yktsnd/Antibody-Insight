# 開発記録

## 2026-12-22 製品アイコンとロゴ

設計仕様の上部ヘッダーの高さを保ち、作業領域を圧迫しないようにする。Web と Windows に同じ SVG、マニフェストと README に明暗別の表示資産を用意し、16 px と狭幅・通常幅、サブパス、Windows のヘッダーを確認する。


SVG を Web と Windows のヘッダーに追加し、タブ・ホーム画面・ICO・README の明暗ロゴを更新。通常とサブパスのビルド成功。Edge 320/390/1280 px で横幅を確認し、サブパス上で favicon、Apple アイコン、マニフェストと PNG 2サイズの読み込みを確認。Windows ソース版 studio_followup_replay の明暗・選択切替成功。16 px からの縮小表示と ICO 読込を確認。Windows 実行ファイルのビルド設定にアイコンを指定したが、配布用 exe は今回再生成していない。

## 2026-12-22 TAP-2 の入口

Q1/5/18/19、R-08/13、AC-02/06。構造例の初期画面から既存の参照分布へ一操作で移動できるようにする。比較見本の同じ2候補・総CDR長・使用条件・664件を照合し、390 pxでの遷移、通常の比較入口と保存データの分離を確認する。構造例の個別PDBの値として扱わない。


通常・公開用のビルドと型検査に成功。Edge 1440×940 と 390×844 でトップの TAP-2 から総CDR長の分布に直接遷移し、664件・中央値48・両候補46 aa・localStorage 書込みなしを確認。Windows の外部 FreeSASA 値取込は既存 AC-15 記録を参照し、今回は再実行していない。課金区分・科学計算の変更なし。

## 2026-12-21 実験研究者に渡せる構造例

ID-01/02、SQ-01/02、PR-01/02、QA-01。既存の C099 I27 の照合を保ち、公開座標の例は通常プロジェクトを保存・上書きせずに開く。1IGT、1IGY、1HZH は別抗体の結晶構造、1HIL と 1DBJ は別の Fab、1N8Z は HER2 との複合体として区別する。鎖の名称、著者番号、未観測部分、非タンパク成分、表示範囲、出典、読み込み失敗、表示の初期化を検査する。構造例から活性や機序を推論しない。候補と選択の配色は明暗と狭幅で再確認。公開は別途承認後。

### 2026-12-22 ローカル候補の検証

- Web の入口を全体・Fab・抗原との位置関係に分け、10件を同梱した。検索は ID、一般名、ブランド名、標的に対応。比較例と通常作業を別経路にし、見本では保存・取込・Design 遷移を抑止。公開用ビルドは手動の成果物作成まで。構造表示では著者番号を使い、IMGT を推定しない。
- 一覧と詳細の鎖色を統一。390 px では候補一覧を折りたたみ、鎖選択を構造の上に配置。Copy ID と Local link を分離。Opus は表示案と構造画面のレビュー、独立レビューは静止画と README。実験研究者による評価は未実施。
- Windows / Edge、1280×840、390×844。公開用のサブパスで全10件のキャンバス描画、1IGY B:52A の文字列・URL、Reset、B:244 の未観測表示、1N8Z C:1、候補一覧の開閉、比較の再初期化を確認。通信検査対象の初期表示・操作では外部リクエストなし。通常ビルドでも保存後に比較と構造例を開き localStorage 一致、PDB 404 後の再試行を確認。職場ネットワーク・実機スマホ・実際の Pages 公開は未検証。
- 1IGY B の占有率ゼロの残基を独立照合で検出し、抽出時にも除外。再抽出10件バイト一致。TypeScript・通常/公開ビルド・Web 39件・Python 384件成功。WebView2 終了時の一時ファイルロックに対し後片付けの再試行上限を延長し、workspace 再走成功。studio_followup、desktop、public_maturation_reference も成功。結果は作業フォルダー work 内の phase-ws.json、phase-studio、phase-desk/desktop.json、phase-real.json、web-domain.log、phase-suite.log。
- 途中の試験用 work/preview-edge-2oN87g (28036409 B)、work/preview-edge-UGuOzO (28157236 B)、work/preview-check (4905969 B) は削除がポリシーで拒否されたため残置。以降は Playwright が管理する一時プロファイルを使用。Windows 配布版の再ビルド・新規公開は行っていない。

## 2026-12-21 比較の開始と小画面での往復

ID-01/02、SQ-01/02、DA-01/02、PR-01/02、QA-01。前回の C099 I27 の実測を基準に、候補から同じ鎖の比較を開始し、390pxでも4ペインを移動して選択を維持する。複数対応は手動選択、非対応は現在の比較を保持する。表示丸めは元の数値・単位・出力に影響させず、0・欠測と正値を区別する。初回の手掛かり、未登録構造の案内、大小差の大きい棒の読み取り、横幅と保存後の復帰を確認する。

- Web 版は候補名の Shift＋クリックと vs で同じ鎖の比較を開始する。Edge で Single から Align に戻し、390×844 で表・配列・グラフ・構造を往復。C099 I27、比較先 C098、IMGT 28、DNA 145–147、7N3H H:27 が一致した。整数 1,551 は保持し、小数は ≈ 表記から元の値へ切替。構造のないテスト用コピーで C098 軽鎖を選び、PDB 取り込みの対象が同じ鎖になることを確認。
- 小さい棒の見落としを避けるため最大の 5% 以下を表示上の目安にした。対数軸は手動で、0・負値・下側誤差が 0 以下の系列には提案しない。Windows 公開データで 27 ng/mL の棒が低くクリックできず、正確な値の位置に点を置いて再走。C098／C099 の選択、CSV、再起動と座標復元に合格。
- Windows ソース版で workspace_replay、studio_followup_replay を実行。比較開始時の選択保持、セルの範囲選択、ヘルプ、構造取り込み、対数表示切替と 0 を含む系列の制限を確認。Python 384件、Web 38件、型検査とビルドに合格。実機スマートフォン、配布 EXE、研究者の初回利用は未評価。

## 2026-12-21 4ペインの操作と選択表示

ID-01/02、SQ-01/02、DA-01/02、PR-01/02、QA-01 に沿い、既存の候補・配列・計測系列・座標対応を表示に使う。C098/C099 と合成例で、候補・列の切替、ペイン間移動、差分と領域、色尺度、出力を確認する。対応なし、欠測、0、異なる単位、別ウィンドウの閉鎖、狭い画面で誤選択や誤表示を起こさないことを確認対象とする。表示の英語リソースと動き、アイコンを共通化する。

- Windows ソース版の回帰試験384件、Web の型検査・ビルド・ドメイン試験36件に合格。Edge のビルド版で C099 重鎖 I27、IMGT 28、DNA 145–147 (ATC)、7N3H H:27 を照合。範囲選択、列切替、C098 へのドラッグ、4ペインの分離と復帰、TSV・FASTA・SVG・PNG のダウンロード、幅390pxで見出しが収まることを確認。表面の疎水性・B因子・SAP と凡例は開発版で目視確認。ソフトウェア描画時の WebGL 警告が残る。
- Windows の desktop_replay で 0 の棒をクリックできない現象を再現。値を変えず基準線上の点にして起動・再起動とも合格。workspace_replay と public_maturation_reference_replay で保存・再開を確認。CSV とノートは実際のプロジェクトメニューから操作するよう試験を更新した。
- 選択・ペイン操作などの文言に英語の辞書を導入。全既存文言の移行、多言語提供、配布用 EXE と研究者による実使用評価は対象外。プロットのドラッグはズームと干渉しない候補ハンドルを使う。

## 2026-12-21 Web UI ビルドと README

公開要件の観察・比較を Web プレビューで試せるよう、Node 24 の型検査で再現した TS2769 を修正する。構造とグラフの分割を保ち、通常の起動と両ライブラリを含む本番ビルド、ドメイン試験を確認する。README は狭い画面でもデスクトップと Web の起動手順を選べる構成にし、過去の検証と現在の CI の範囲を明示する。

Windows、Node 24.24.0、npm 11.21.3 で npm ci 後に型エラーを再現。Vite 設定の戻り値を UserConfig とし、Rolldown の codeSplitting.groups に移行した。npm run lint、npm run build、webviewEngine.test.ts の 33 件が成功。Plotly と 3Dmol の分割出力を確認し、Edge のヘッドレス実行で本番プレビューの C098/C099 比較、配列表示、canvas 生成を確認。大きなチャンクと 3Dmol 内の eval、将来の Vite 設定ローダーの警告が残る。Windows 配布版の検証は対象外。

## 2026-12-05 R-28 構造特徴量を含むPCA（変更前スコープ）

聞き取りQ30、要求R-28、受入AC-14・AC-17、技術検証V-08・V-12・V-17を対象とする。前回までに配列由来CAI/tAIを軸にしたPCAは確認したが、構造由来の計算特徴量を軸に含む実データGUI証拠がないため、公開GDPa1の抗体配列と対応するRCSB座標を用いて静的SAPとヒトCAIを比較する。測定Titerは点の色/状態にだけ使い、PCA座標へ入れない。

入力はローカルにあるGDPa1 CSVと完全配列対応済みmmCIF、出力は一時SQLite Project、ソース版WebView2画面、PNG、再開後画面、証拠JSONである。正常例はadalimumab/4NYL、bevacizumab/7V5N、trastuzumab/1N8Zのライト鎖に対し、同一SAP手法・条件・単位・出典と同一ヒトCAI参照を確認し、3候補だけをPCAに含めること。候補選択から同じ配列・構造に移動し、軸と選択が再開後に戻り、PNGを出力できることも確認する。境界例は他の6候補にSAPを割り当てず、特徴欠測として除外されること、測定値を座標に使わないこと、未計算をゼロ補完しないこと。生物学的予測・順位付け・結合能の説明とはしない。製品コードは原則変更せず、GUIまたは科学的照合で欠陥が再現した場合のみ範囲を改めて記録して修正する。大規模負荷試験は行わない。

### GUI実測で見つけた系列同一性の欠陥（修正前スコープ）

同一候補の重鎖と軽鎖へそれぞれ保存したCAIが、`project.measurements()`でどちらも`Whole CDS`と表示され、UIの系列キーでも結合されていた。各鎖に一値ずつ存在する候補を鎖別に選べず、PCAでは同一候補の複数値として除外される。配列計算行の`region`へ保存対象コンポーネント名を含め、Heavy chain DNAとLight chain DNAのCAI/tAIを別系列として識別できるようにする。永続スキーマや計算式は変更しない。

正常例は同一候補に重鎖・軽鎖の計算結果があるとき、測定一覧とPCA選択肢に別の鎖名付き系列が現れ、3候補の軽鎖CAIを対応する軽鎖SAPと比較できること。境界例は同じ鎖・同じCDS系列を重複して保存した候補を結合・平均せず、複数値として明示的に除外する既存動作を維持すること。`test_codon_metrics.py`の保存結果、鎖別系列回帰、上記公開データの実GUI往復で確かめる。

## 要求・証拠の索引

[公開製品要件](docs/requirements/Product_Requirements_Public.md)。索引上の証拠パスやID記載だけでは受入合格とせず、各記録に残した実操作・科学的照合・制約を確認する。

## 2026-12-04 Q22/R-23 構造由来ジスルフィドの配列位置表示（変更前スコープ）

聞き取りQ22、要求R-11・R-23・R-25、受入AC-12・AC-13・AC-17、技術検証V-09・V-10を参照する。構造ファイルに明示されたPDB `SSBOND` / mmCIF `_struct_conn` のみを既存の配列注釈トラックへ重ね、チェーン・著者残基番号・挿入コードから配列位置を厳密対応させる。距離しきい値や残基名から結合を推測しない。

入力は既存登録構造の原本と保存済み配列対応、出力は配列ビューの接続線・両端選択・出典表示である。正常例は合成2残基配列でauthor residue 10/10Aの明示`SSBOND`を表示し、端点を一つずつ選ぶと同じ配列・構造残基へ移ること。境界例は挿入コード違い、他チェーン側が現配列へ対応しない結合、宣言のない近接Cysであり、曖昧端点は位置に割当てず、未宣言結合は描かない。構造のOriginがUnknown/Predictedの場合も保持し、source-defined linkと由来種別を区別する。新規計算器や化学構造モデルは導入せず、既存構造マッピングとFeature trackを使用する。

## 2026-12-04 優先③ 現行配布版の分離窓を再走

対象は聞き取りQ5・Q9・Q17・Q19・Q33・Q34、要求R-08・R-09、受入AC-17・AC-18、技術検証V-09・V-11・V-17。Q22の配列位置注釈変更を含むソースrevision `50963d03a3803a069b263550a624d66dacc9e302` と、現行配布EXE（SHA-256 `A7AD1C014A4F87490FCFB8B82978575A5D795A0C2C62F4A2D7ACFED9EDE07229`）で、公開2H2/3C1とRCSB 7DK4/7DCCを使った同じ実GUI再走を行った。

両版で、分離Sequences/Structures窓の横並び、Plot・配列・構造間の候補/残基選択、構造クリックからの選択反映、IMGT 58→配列53→7DCC Chain A 53の座標対応、未観測位置を未対応のまま保つ境界、カメラ8要素の双方向同期、候補別カメラ復元を確認した。IMGT CDR3 96–108の13位置選択は再起動後・Dock後にも維持され、非表示/再表示後に13位置すべてが配列画面内に戻った。新プロセス後の選択・カメラ・ネイティブ窓配置も復元した。ソース/配布版ともJavaScript例外0件、WebView2 `158.0.4370.45`。配布内の`numbering.js`、`workbench.js`、`workspace.css`、`workspace.js`はソースとのSHA-256一致を確認した。配布版の分離配列・構造・Dock後画面を目視した。

集約値は[現行配布版の再走](docs/evidence/windows/priority-three/post-q22-package-20261204/summary.json)。個別Project、測定値、座標、ログ、スクリーンショットは`tmp/p3-detached-latest-20261204/`にローカル保管した。この証拠はAC-17/18の当該公開データ経路に限る部分確認で、全受入・全製品の合格ではない。AC-23長時間試験、本人受入、複数モニター/DPIは依頼者指定により対象外。

### 検証生成物とCドライブ

再走後に測定した`tmp/`の日時付き検証出力は48フォルダー・865ファイル・91,794,333 bytes（約87.5 MiB）だった。繰り返し生成したProject、スクリーンショット、ログ、デバッグ用ファイルを対象に、公開入力の小さなベバシズマブ表3点を`tmp/reference-data/bevacizumab/`へSHA-256照合して複製し、その他の公開資料・参照配列/構造・ViennaRNA wheel・SnapGene例は保全する手順を用意した。実行ポリシーが`Remove-Item`による検証生成物の削除を拒否したため、**この試行ではファイルを1件も削除していない**。削除可能な範囲を実行できておらず、Cドライブの空き容量改善も未確認。直近の実測空き容量は約0.27 GiB。`.pytest_cache`、Pythonの`__pycache__`、PyInstaller中間出力はこの時点で存在せず、配布物`dist/`と仮想環境`.venv/`は保持した。

## 2026-12-04 AC-08/AC-24 出力プロットの判読性（変更前スコープ）

対象はQ3・Q8・Q30・Q38・Q42、R-17・R-18・R-27・R-32・R-34・R-45、AC-08・AC-24、V-04・V-07・V-17。現行のPNG出力は軸選択肢の`title`に含まれる完全な条件・URLを全て改行して画像上部へ並べ、5点プロットの描画面を狭めている。また、散布点と候補名の対応が画像内で判別できない。

入力は公開Courtois et al. Table 3の全長bevacizumab変異体5件のaggregation rateと、著者報告の外部MD-SAP値、WT Fabの公開1BJ1参照座標。出力対象はソース版・現行Windows配布版のPNG、比較Workbook、Results CSV、画面再起動後の同じPlotであり、Project・元資料・個別測定値・画像はローカル`tmp/`に置く。

正常例は5候補の名前、軸名と単位、測定値、X側SEMとY側SD、`n`、記述統計である相関表記、引用情報の所在を保ちつつ、図の余白を抑え、プロットから候補を読めること。全条件・原出典はResults CSV/Recordsに引き続き完全に保持する。境界例は候補が3未満のとき相関係数を表示しない既存条件を壊さないこと、外部MD-SAPをアプリの静的SAPや実験値と表現しないこと。変更はPNGエクスポートのラベル構成と既存の実GUI再走検査に限定し、画面の観察値・相関の推論・他のグラフ要件は変更しない。

## 実装・検証結果（ソース・配布GUI）

PNG出力では完全な測定条件・URLをプロット上部へ重複表示せず、短い指標名、参照データ種別、記述統計、完全なRecords/Results CSVの所在を示す。散布図は12候補以下で候補名を点へ直接表示し、それを超える場合はResults CSVへの対応表案内を表示する。測定値、誤差種別、相関計算、軸単位は変更していない。

公開Bevacizumab Table 3とRCSB 1BJ1を使い、ソース・配布GUIで5候補、X側の報告SEMとY側の報告SD、軸単位、候補名、記述相関の表示を確認した。別プロセス再開後に対象とPlotを復元し、比較Workbookの10件とResults CSVの観測10行・報告要約10行について値・不確かさ・条件・出典・外部SAPのn不明を照合した。Results CSVはソース版・配布版とも再開後の再出力がバイト一致した。画面Recordsにも測定条件と出典URLが残る。PNGの図上部余白は104 px、サイズは960×600を2倍出力、SHA-256は`6c7beb3d4675e885e1f6a2734e22f599bbcb9c05dfca81f71821ac9e72746794`。画面、Project、個別値はローカル`tmp/ac08-bevacizumab-plot-csv-verified2-20261204/`に置き、公開集約値と確認項目のみ[証拠要約](docs/evidence/windows/priority-two/ac08-bevacizumab-plot-export-20261204/summary.json)に残す。

`node --check antibody_insight/ui/workbench.js`、比較回帰11件、全回帰241件が通過し、ソースと更新配布EXEの初回起動・別プロセス再開が通過した。WebView2は双方`158.0.4370.45`。Results CSVは観測10行と報告要約10行の値・由来を照合し、どちらのGUIでも再開後にバイト一致した。5候補のPNGは両方で同じSHA-256になり、図を目視して点名・単位・誤差バーが読み取れることを確認した。EXE SHA-256は`003197a8f0df2fc68cd1e66839239a18918ef9062895705e72246c9c56fed656`、Windows ZIPは50,759,904 bytes、CRC検査通過、SHA-256は`5cd415d23d5b9ada037317156a9333bf189422f67578d3509313f801ce12603a`。内包`workbench.js`はソースとSHA-256一致。12件超の点ラベル境界は未検証。AC-08、AC-24全体または製品全体の合格とはしない。外部MD-SAPとaggregation rateの相関から因果・予測性能・統計的有意性は主張しない。

## 2026-12-04 AC-18 配列ペインの非表示・再表示（変更前スコープ）

対象は聞き取りQ9・Q17・Q34、要求R-08・R-09、受入AC-17・AC-18、技術検証V-11・V-17。分離Sequences/Structuresの選択・再開・Dockを実GUIで確認済みだが、通常4ペインで選択中のペインをViewメニューから隠して戻す実操作は証拠がない。公開2H2/3C1の3C1重鎖IMGT CDR3 96–108を選択した状態でSequencesを非表示・再表示する。正常例は保存された候補・中央残基・範囲・構造座標が維持され、再表示後に13残基すべてがビュー内に見えること。境界例はSequencesが隠れた状態で配列クリックを要求せず、範囲を単一残基や別候補へ誤って変えないこと。既存UIを操作して実測し、製品コードの変更は不具合が確認された場合に限る。生データ・画面・Projectはローカルに留める。

### 実測結果

ViewメニューでSequencesを隠して戻す操作をソース版・Windows配布版で各1回実行した。非表示中も3C1重鎖・中央位置102・範囲96–108・7DCC Chain Aの座標表示が保たれ、再表示後に選択13残基すべてが画面内に表示された。JavaScript例外0件。両版の画面を目視し、選択範囲とPlot/Structuresが同じ候補を示すことを確認した。検証ハーネス更新後の全回帰試験241件（21.92秒）、Python構文確認も通過した。これはAC-18の非表示・再表示経路の部分確認で、全条件の受入判定ではない。ソース/配布版の集約値は[番号付き領域の分離窓証拠](docs/evidence/windows/priority-three/numbered-region-20261204/summary.json)に統合した。画面・Project・個別試験ログは`tmp/p3-numbered-region-20261204/`に保管した。

## 2026-12-04 R-08 3D構造上の領域色を実測（変更前スコープ）

対象は聞き取りQ5・Q17・Q19・Q33・Q34、要求R-08・R-09、受入AC-17・AC-18、技術検証V-09・V-11・V-17。ソースには配列範囲の構造残基を青緑、アクティブ残基を橙で着色する処理があるが、公開データのGUI再走では座標数・ラベルまでしか照合していない。3C1重鎖のIMGT CDR3 96–108を選択し、7DCC Chain A上で範囲先頭/末尾の実原子スタイルが青緑、アクティブ中央102のスタイルが橙になることをソース版・配布版で検証する。対象原子のauthor residue/insertion mappingを保ち、未観測残基に色付き座標を作らないことを境界条件とする。製品コードは変更せず、実画面で科学座標と色指定の対応を確認する検証ハーネスだけを拡張する。配列・測定値・座標・画面はローカルに留める。

### 実測結果

公開2H2/3C1 GUI再走でIMGT CDR3 96–108の13残基それぞれについて、3Dmolの実モデル原子スタイルと`coordinates.mapping`のauthor residueを照合した。ソース版・Windows配布版とも範囲の12残基が青緑`#40a89c`、アクティブ中央102が橙`#d77217`であり、13/13位置が7DCC Chain Aに対応、JavaScript例外0件。これは座標ラベルだけでなく、実際に選択される残基原子の描画スタイルまで確認した証拠である。通常のFit画面ではCDR3が構造全体の一部として小さく見えるため、細部の目視には通常の拡大操作を要する。集約証拠は[番号付き領域の分離窓証拠](docs/evidence/windows/priority-three/numbered-region-20261204/summary.json)、生画面と再走JSONはローカル`tmp/p3-numbered-region-20261204/`に保管した。

この照合を含む全回帰試験241件（23.12秒）、再走Python構文、集約JSON読込、`git diff --check`が通過した。

## 2026-12-04 R-08 IMGT領域の分離窓連動（変更前スコープ）

対象は聞き取りQ5・Q17・Q19・Q33・Q34、要求R-08・R-09、受入AC-17・AC-18、技術検証V-09・V-11・V-17。公開2H2/3C1の分離窓再走ではIMGT 58の単一残基連動、残基選択、再開、Dockを確認済みだが、番号付けパネルの「Go to region」と領域バンドは先頭残基だけを選び、範囲として配列と構造へ伝えない。抗体領域を指定する既存操作が単一残基へ縮退する点を直す。

正常例は公開2H2/3C1の重鎖からIMGT CDR3を選び、番号付け済み残基の正確な連続範囲が分離Sequences・Structures・メインProjectに共有され、配列範囲色・構造上の範囲/座標数・候補/残基が一致し、別プロセス再開とDock後も範囲が保たれること。境界例は番号付けされていない領域と、連続しない位置集合を一つの範囲として誤表示せず、選択を変更しないこと。観測座標のない位置は未対応のまま範囲内欠測として数える。入力は既存公開論文の2H2/3C1と7DK4/7DCC、画面・Project・生データはローカルに置く。製品変更は既存の領域選択を既存`sequenceRange`へ接続し、他のナンバリング、範囲表現、予測機能や専用状態機構を追加しない。

### 実装・実測結果

番号付けパネルの「Go to region」と領域帯クリックを、現在のdomain/schemeが割り当てた連続配列位置だけを使う既存`sequenceRange`へ接続した。単一残基クリックはこれまでどおり範囲を解除する。未割当領域と非連続位置集合では選択を変えない。領域選択時は範囲中央をアクティブ残基とし、既存`windowSpans`を必要幅（現行幅が大きい場合は最大24残基）へ広げる。範囲全体が表示できるときは両端をスクロール表示し、範囲選択後または非表示ペインの復帰後に配列ビューを選択へ移す。

公開Zhang et al. 2H2/3C1とRCSB 7DK4/7DCCを使った`tests/public_detached_panes_replay.py`のソースGUI再走で、3C1重鎖のIMGT CDR3 96–108を両方の領域操作から選択し、配列の13残基すべてが画面内で選択状態となること、StructuresとメインProjectに同じ候補・中央位置102・範囲が共有され、7DCC Chain Aの13/13位置が座標対応することを照合した。未割当/非連続の合成境界入力で状態が変わらず、保存・別プロセス再開・Dock後も範囲と選択が保たれ、Dock後の4ペインでも13残基すべてが配列ビュー内に見えることを実画面で確認した。初回の実GUI再走では範囲末端が旧表示窓の外に残り、続くDock再走では非表示ペイン復帰時の自動スクロールがなく選択範囲が見えない欠陥を検出した。範囲幅・位置と`applyLayout()`復帰処理を修正し、再走で解消した。WebView2 158.0.4370.45、JavaScript例外0。ソース画面と両構造の原本URL/SHAは[集約証拠](docs/evidence/windows/priority-three/numbered-region-20261204/summary.json)に記録し、配列・測定値・座標・スクリーンショットはローカル`tmp/p3-numbered-region-20261204/`に保管した。

全回帰試験241件（19.89秒）、Python/JavaScript構文確認、`git diff --check`が通過した。`build.ps1`でWindows配布物を再構築し、ソース版と新しい配布EXE版の`tests/public_detached_panes_replay.py`を同じ公開Projectで再走した。両方pass、WebView2 158.0.4370.45、JavaScript例外0。両方のDock後画面を目視し、IMGT CDR3 96–108全13残基の選択表示を確認した。配布EXE SHA-256は`D9FD11DEEDC573D567E4B3D4C62FBD82A2E32B0436FC61042F6F726CC4B15873`（Python実行部に変更なし）、ZIPは50,760,314 bytes・SHA-256 `B0CBD2BDAE4A22A54704CE8BCD3D827827B7FCDC1BBDAD6FC0563A17AB8B9AD8`、CRC検査成功、内包EXEハッシュ一致。同梱された3つのUI資産は作業ツリーとハッシュ一致。PyInstallerは`pycparser.lextab`・`pycparser.yacctab`・`tzdata`のhidden import warningを出したが、ビルドは成功し、GUI再走で今回の経路に影響しないことを確認した。実測はR-08/09、AC-17/18、V-09/11/17の公開データ経路を補強する部分証拠であり、各項目全体や製品全体の合格を示さない。GUIの生ログ・画面・Projectは`tmp/p3-numbered-region-20261204/`に保持し、GitHubには集約証拠だけを含める。

## 2026-12-04 優先④ 現行配布版のLibrary/Design経路を再確認（変更前スコープ）

対象は聞き取りQ1・Q2・Q6・Q15・Q19・Q26・Q27・Q34、要求R-06・R-09・R-12・R-14・R-19・R-22・R-33・R-36、受入AC-11・AC-16・AC-17、技術検証V-07・V-09・V-11・V-12。AC-24後の最新EXEで、公開Biopython SnapGene fixtureのProject取込→`.ail`登録/再開→Sequences比較→選択候補への再利用→Design差分→FASTA出力を実GUI再走する。正常例は原本バイト・注釈・Topology・SHA-256を保ち、Designの変更台帳/Feature座標、出力配列、Project保存が一致すること。境界例は原点をまたぐ環状Featureの順序を保つこと、未注釈CDSの翻訳を推測しないこと、範囲外編集を拒否すること。入力は公開parser fixtureと既存合成例に限定し、研究者由来配列は使わない。製品コードは変更せず、再走で見つかった検証側の非同期DOM評価順だけを直す。

### 実測結果

同じ修正済み`tests/library_replay.py`で、ソース版と現行Windows配布EXE版がいずれも完走した。WebView2 158.0.4370.45、JavaScript例外0件。Biopython 1.88公開SnapGeneの線状fixtureはProject/Library間で原本バイト、注釈、Topology、SHA-256が一致し、`.ail`を開き直した後もFeature qualifierを保持した。Sequences比較、選択した候補への由来付き再利用、1塩基挿入のBefore/After・座標・意図表示、Design結果と納品FASTA/Project配列の完全一致を確認した。循環fixtureの原点をまたぐFeature順も保った。未注釈CDSに翻訳を付与せず、停止/フレーム警告、Undo/Redo、Design draftの別プロセス復元も確認した。ソース版・配布版の画面を目視した。

初回ソース再走では、Library交換直後に再描画完了前の配列を即時評価して失敗した。既存の翻訳・台帳更新を待ってから同じ配列を照合するよう検証順を直し、最終のソース版と配布版再走がともにpassした。独立した短いLibrary openおよび取込/保存ダイアログもソース版で通過した。実行ファイルSHA-256は`56D4C36A457876EEAEB03B4E1A86EFA201A4FD5651C227862030CE3083FA0FE6`、ZIPは38,421,170 bytes・SHA-256 `EC05D37EA12DA13E4E3AC675B65287A68EA9E9C285741B84459F5986EC13FF6A`。ZIP内EXEと検証対象EXEのハッシュは一致する。集約結果は[現行配布版Library/Design再走](docs/evidence/windows/priority-four/current-build-library-snapgene-20261204/summary.json)。Project、Library、FASTA、fixture、画面は`tmp/`に置いた。

本経路は公開fixture/合成例での操作確認であり、研究用抗体配列の生物学的妥当性、発現効果、AC-11/16全体または製品全体の合格を示さない。AC-07は仕様v1.1の文言に照らした別の再評価を参照し、実測mRNAの欠如を単独の不合格理由にはしない。

## 2026-12-04 優先④ P3反映後の最新配布版でLibrary/Design回帰

対象は聞き取りQ1・Q2・Q6・Q15・Q19・Q26・Q27・Q34、要求R-06・R-09・R-12・R-14・R-19・R-22・R-33・R-36、受入AC-11・AC-16・AC-17、技術検証V-07・V-09・V-11・V-12。P3の配列ビューワ変更を含む最新配布物で、以前成功したBiopython 1.88公開SnapGene fixtureのImport→Library登録/再開→Sequences比較→候補へ再利用→Design変更→納品を再走し、回帰有無を確認する。入力はローカルの公開fixtureと合成例のみ。製品コードは変更せず、配布EXEでの再走に限定する。

`tests/library_replay.py`の現行EXE再走がpass、WebView2 158.0.4370.45、JavaScript例外0件だった。sample-d.dna 1000 nt・4注釈のImport/Libraryで原本バイト、Topology、SHA-256、注釈・Qualifierを保持し、`.ail`再開、Sequences 100%比較、明示候補への由来付き再利用を確認した。201番目への1 nt挿入後にFeature座標を移し、Before/After・元座標・設計意図を表示した。1001 nt FASTAとGenBankの配列/Feature/Topology/設計意図はProject配列と一致し、環状origin跨ぎFeature順も維持された。未注釈CDSの翻訳を推測せず、frameshift/stop警告、末端欠失、Undo/Redo Draftの別プロセス再開も通過した。`snapgene-library-reuse.png`、`snapgene-design-difference.png`、`snapgene-design-added-to-project.png`を目視した。

この再走は`--executable dist/AntibodyInsight/AntibodyInsight.exe`による配布版の確認である。配布EXE SHA-256は`D9FD11DEEDC573D567E4B3D4D62FBD82A2E32B0436FC61042F6F726CC4B15873`、UI資産3点はソースとハッシュ一致。ZIPは50,760,314 bytes・SHA-256 `B0CBD2BDAE4A22A54704CE8BCD3D827827B7FCDC1BBDAD6FC0563A17AB8B9AD8`で、内包EXE一致とCRC成功は今回のbuild検証から維持される。集約証拠は[最新配布版の再走](docs/evidence/windows/priority-four/current-build-library-snapgene-20261204/summary.json)へ追記し、原本fixture、配列、Project、画面と再走データはローカル`tmp/p4-current-build-20261204/`に置く。これはAC-11/16/17のこの配布経路に対する部分証拠で、製品全体の合格ではない。

## 2026-12-04 優先③ 分離ペインを現行配布版で再確認（変更前スコープ）

対象は聞き取りQ5・Q9・Q17・Q19・Q33・Q34、要求R-08・R-09、受入AC-17・AC-18、技術検証V-09・V-11・V-17。AC-24後の現行Windows配布版で、公開2H2/3C1データを使い、Sequences/Structuresの分離・候補/残基選択・カメラ双方向同期・再起動後の配置復元・4ペイン再結合を実GUIで再走する。正常例はPlots、配列、実験構造の候補・残基が一致し、新規プロセス後も選択とカメラが保たれること。境界例は未観測の配列位置を構造残基に割り当てないこと、Structuresペインを隠したSequences窓から構造を重複ロードしないこと。入力はZhang et al. Fig. 1dとRCSB 7DK4/7DCC。製品コード、要求、外部データ区分は変更せず、数値・Project・座標・画面はローカルに保つ。

### 実測結果

`tests/public_detached_panes_replay.py`をソース版と最新配布EXEで実行し、両方がpass、JavaScript例外0件、WebView2 158.0.4370.45。3C1のIMGT 58から配列位置53、7DCC Chain A 53への対応、配列位置1の未観測扱い、Plotsから2H2への候補切替、構造クリックから配列/Plotへの選択反映を確認した。8成分カメラ状態は両方向で一致し、候補往復後に候補別視点を復元した。別プロセス再開後の候補・残基・カメラ・左右配置を照合し、両窓をDockして4ペインへ復帰した。配布EXE SHA-256は`56D4C36A457876EEAEB03B4E1A86EFA201A4FD5651C227862030CE3083FA0FE6`、ZIPは38,421,170 bytes・SHA-256 `EC05D37EA12DA13E4E3AC675B65287A68EA9E9C285741B84459F5986EC13FF6A`。ZIP内EXEのハッシュは検証対象EXEと一致する。再開後の配列・構造窓とDock後の全画面を目視した。RCSB入力ハッシュ、両版の集約結果は[2026-12-04分離ペイン再走](docs/evidence/windows/priority-three/current-build-detached-20261204/summary.json)。Project、測定値、カメラ配列、構造ファイル、画像はローカル`tmp/`に保持した。

これは単一モニター上の公開データ経路に対するAC-17/18の再確認であり、受入全体や製品全体の合格を示さない。研究者本人の受入、AC-23、複数モニター/DPIは依頼者指定により対象外。

## 2026-12-04 AC-07 原要求と公開データ経路の再判定（変更前スコープ）

対象は聞き取りQ1・Q2・Q3・Q4・Q11・Q20・Q35・Q42、要求R-18・R-23・R-27・R-29・R-32、受入AC-07、技術検証V-03・V-07・V-09・V-17。受入表のAC-07は「実験値とコドン/RNA指標、配列・構造を行き来できる」と定め、実測mRNAを必須条件とはしていない。これまでの記録で実測mRNAの欠如をAC-07の阻害条件にしていた解釈を、要求原文に照らして再評価する。

入力は端末内の公開GDPa1 v1.2 CSV、既存の9候補GUI再走、公開論文の測定法記載、対応する実験構造である。操作はCSV内の測定・タンパク質配列・DNA配列の項目を照合し、各DNAの開始位置を翻訳一致から一意に確認する。正常例は報告Titerと、その候補のソースDNAから計算したCAI/RNA指標を同じ候補としてPlot・配列・対応可能な構造残基間で往復し、保存・再開後も対象が保たれること。境界例は計算RNA指標を実測mRNAと呼ばないこと、公開CSVにない物理試料ID・行別ロット・宿主・反復・誤差を補作しないこと、RNA指標から因果や発現予測妥当性を主張しないことである。Titerの出典論文に示される測定法は条件欄へ反映し、物理Sample IDは未報告のまま空欄にする。製品コードは変更せず、過剰なAC-07ゲートと実際の未確認範囲を分けて記録する。

### 実測結果

GDPa1 v1.2公開CSV（SHA-256 `4fed9d17118d587a46b369e2dd40941f42506e40a7850d8d896de37742a29c37`）の246件すべてで、重鎖246組・軽鎖246組のDNA/タンパク質対応を翻訳照合した。各ペアは塩基オフセット9から翻訳した配列と終止コドンが一致し、配列文字列は証拠ファイルへ複製していない。入力CSVと構造座標はローカル`tmp/`に置き、配布物・Gitへ加えていない。

9候補の測定・配列・構造経路を、ソース版とWindows配布版でそれぞれ新規起動・別プロセス再開まで実GUI再走した。両版とも初回と再開後がpass、JavaScript page errorは0件。Reported Titer/SEC/HICの27記録、候補別の全CDS CAI/tAI計算、Titer×CAIの9点、配列比較、実験構造の対応鎖11本（8候補）を照合した。厳密な配列対応がない候補の構造は未連動のまま保った。再開後は選択候補、構造残基、プロット軸、測定値と出典、計算値と対象CDSを照合した。

Titerの出典・条件は論文のValita Titer kit法（清澄化上清、5分反応、蛍光偏光読取）を表示した。Titer/SEC/HICの27測定記録すべてで物理Sample IDは空欄とし、候補行IDを試料IDとして記録しないことを確認した。候補別ロット/試料、反復数、誤差、`n`は資料にないため空欄を維持した。CAI/tAIはソースDNAの全CDSとHuman GRCh38参照による計算値であり、Titerの測定値ではない。

比較ワークブックは9候補ペアと18元記録について値・単位・出典がProjectと一致し、466 aaの重鎖FASTAは元配列と一致した。Plot PNG（1920×1200）とStructure PNG（1598×734）も出力検査に合格した。Titer記録画面はソース版・配布版のスクリーンショットを目視確認し、Valita法・両出典・空のSample欄を確認した（[ソース版](docs/evidence/windows/priority-two/ac07-acceptance-reassessment-20261204/source/titer-source-record.png)、[配布版](docs/evidence/windows/priority-two/ac07-acceptance-reassessment-20261204/package/titer-source-record.png)）。集計証拠は[AC-07再判定サマリー](docs/evidence/windows/priority-two/ac07-acceptance-reassessment-20261204/summary.json)。

測定記録の回帰試験`tests/test_measurements.py`は8件成功。最終GUI再走スクリプトはexit code 0で、`git diff --check`にも空白エラーはない。

これは、仕様文言に合うGDPa1の公開データ経路を通した証拠であり、AC-07や製品全体の一括合格とは扱わない。実測mRNA、相関の推論統計、因果、発現予測の妥当性、研究者本人の受入は主張しない。検証スクリプトは、選択中の指標だけを記録画面が表示する仕様に合わせてアサーションを分け、Windows GUIの再描画後に対象が外れる独自スクロールを除いた。製品コードは変更していない。

同日、作業ツリーのローカル`dist` EXEを使い、同じ9候補のソース/配布GUI経路を再走した。初回・新規プロセス再開とも成功し、27測定記録、11構造鎖対応（8候補）、Plot、CSV/Excel、FASTA、構造PNG、配列SVGを確認。EXE SHA-256は`d9fd11deedc573d567e4b3d4d62fbd82a2e32b0436fc61042f6f726cc4b15873`。同梱ZIPは50,760,051 bytes、CRC検査成功、ZIP SHA-256 `53797ab91f12376b8cf8a1459cf16f38ba921e0c39d2098f6fb75757a402341c`で、内包EXEのSHAは一致する。画面は`tmp/ac07-clean-pass-20261204/replay/`に保持し、集約結果は[ローカル配布版再走](docs/evidence/windows/priority-two/ac07-local-dist-rerun-20261204/summary.json)。別の配布再走に記録されたEXE SHA `56D4C36A…`でAC-07を再走したとは主張しない。

## 2026-12-04 AC-08 SnAggR受入文言の再照合と現行GUI再走（変更前スコープ）

対象は聞き取りQ2-1・Q3-1・Q24・Q33・Q35・Q42、要求R-23・R-25・R-26・R-27・R-32、受入AC-08・AC-13・AC-15・AC-17・AC-24、技術検証V-04・V-09・V-17。本人のQ2-1は凝集率と表面疎水性パッチの関係を「直感する」ためSAP等を観察すると述べ、AC-08はSAP等との散布図/相関・表面疎水性・配列差が同じ候補に対応することを求める。因果・有意性・将来予測・同一実験ロットの立証を仕様から追加条件にしない。SnAggR公開データの前回記録では、これらをAC-08全体の合格前提とし過ぎていた。

入力は文献Table 2の4変異体AUC dimer fractionと、同一変異名の実験構造6MXR/6MXS/6MY4/6MY5。4つの構造ファイルは`tmp/`にのみ置く。操作は`tests/snaggr_public_replay.py`で、候補ごとに重鎖SAPを当該Fabの明示軽鎖コンテキストで算出し、実測AUCとの4点Plot、H98/L30bの変異残基と構造座標、構造値の出典、保存・別プロセス再開をソース版と現在のWindows配布版で再走する。正常例は4候補の実測値・計算SAP・配列差・構造対応が同じ候補として画面と再開後に一致すること。境界例は候補特異的な試料ロット、反復誤差、`n`が出典にないまま空欄であること、静的selected-chain SAPが溶液中や結晶dimer界面の実測値ではないこと、4点の記述散布から因果・予測妥当性を主張しないことである。製品コード、要求、外部データのライセンス区分は変更せず、画面・構造・個別計算値はGitへ複製せず集計証拠のみ記録する。

### 実測結果

`tests/snaggr_public_replay.py`を、RCSBからローカルに取得した4つのmmCIFと現在の配布EXEで再走した。実GUIのソース版・配布版とも初回/別プロセス再開がpass、JavaScript例外0、外部通信0。4候補・4件の文献AUC dimer fraction、8本のheavy/light鎖配列-構造対応、候補別に計算した4件の重鎖static SAP（明示light-chain L context）、AUC×SAPの4点Plotと再開後4点を照合した。各候補の選択、構造画面、Table 2の測定出典/既知条件、plot-to-candidate往復が一致した。H98のM/FとL30bのRを配列位置からauthor座標へ操作し、選択状態・構造表示も目視した。

SAP回帰`tests/test_sap.py`は12件成功し、再走スクリプトのcompileと`git diff --check`も成功した。

その後、AC-24対応で更新した最終配布版を同じ4候補シナリオで再走した。最終EXE SHA-256は`56D4C36A457876EEAEB03B4E1A86EFA201A4FD5651C227862030CE3083FA0FE6`、Windows ZIP SHA-256は`EC05D37EA12DA13E4E3AC675B65287A68EA9E9C285741B84459F5986EC13FF6A`。ソース版・最終配布版とも初回と別プロセス再開が成功し、WebView2 158.0.4370.45、JavaScript例外0件。再開後の4点、選択候補、構造、静的SAPの保存状態を再確認した。最新配布再走の集約結果は[AC-08最終配布版再走](docs/evidence/windows/priority-two/ac08-snaggr-acceptance-20261204/summary.json)に追記した。

補足として、[Courtois et al. Table 3](https://pmc.ncbi.nlm.nih.gov/articles/PMC4966521/)の5変異体について、実測凝集速度と著者らの外部MD-SAP値を別の指標区分として取り込み、ソース版・最終配布版GUIでPlot、記録詳細、4変異位置から野生型1BJ1参照座標への対応、Plot/比較ワークブック出力、新規プロセス再開を確認した。論文が報告する凝集速度SDと`n`を保持し、SAPのSEはSEM区分、SAP側の未報告`n`は空欄とした。これは外部MD-SAPを読み分ける追加経路であり、製品の静的SAPを数値検証した証拠ではない。試料データ、座標、生成Project、画像と個別値はローカル`tmp/`に保持し、集約結果のみ[外部MD-SAP再走](docs/evidence/windows/priority-two/ac08-bevacizumab-md-sap-20261204/summary.json)へ記録した。

AC-08が求める探索操作、つまり凝集測定と静的表面疎水性指標/配列差を同じ候補に結び、散布図と記述相関で比較する経路はこの公開4候補で通過した。同一試料調製で構造測定を行ったか、候補別のロット・反復・誤差・`n`は論文行にないため不明のままとした。4点のPearson rは記述表示であり、有意性・因果・将来の予測妥当性を主張しない。論文自体もSnAggR上の構造ベース予測器の定量相関は弱いと報告している。SAPのこの4座標値を別実装で独立照合したとは主張しない。アルゴリズム側の独立実装検査は[既存V-04証拠](docs/evidence/windows/priority-two/sap-independent-verification-20261203/summary.json)を参照する。

今回の実画面・個別SAP値・mmCIFはローカルTemp/`tmp`に留めた。集約証拠は[AC-08 SnAggR再評価](docs/evidence/windows/priority-two/ac08-snaggr-acceptance-20261204/summary.json)。これでAC-08の規定された探索GUI経路を実証したが、因果/予測性能の検証、研究者本人の受入、製品全体の合格とは扱わない。再走記録から、仕様にない「同一ロット・因果・予測精度」をAC-08の操作合格条件とする誤判定を除いた。製品コードは変更していない。

## AC-21 キャッシュ依存関係検証（変更前スコープ）

対象は聞き取りQ1・Q2・Q3・Q20・Q21・Q22・Q24・Q27〜Q30・Q33・Q35・Q38・Q42、要求R-18・R-21・R-23・R-26・R-27・R-32、受入AC-21、技術検証V-04・V-09・V-17。キャッシュ対象は計算入力と保存結果の対応であり、候補名や実験値変更だけで配列/構造計算を無効化しないことを確認する。

入力は既知CDS `cds_plus.gb` と、翻訳を維持する同義置換GCT→GCC、同じアミノ酸配列Aに一致する2つの人工座標PDB（片方は側鎖原子座標を変更）、同一候補の10/12 ng/mLの別出典測定記録。操作はProject取込、Codon/RNA/SAP計算、同じ入力の再計算、配列/構造/測定ソース変更、旧構造へ戻した再計算である。出力は配列ハッシュ・翻訳・CAI/tAI・RNA入力/分析ID、構造ハッシュ・SAP分析ID/値、測定行と各キャッシュの再利用フラグ。通常例は同義置換でDNA依存解析のみ更新し、構造変更でSAPのみ更新し、測定記録追加では全計算値を再利用すること。境界例は翻訳が同じでもDNA/RNA入力ハッシュが違うこと、座標ファイルが違えばSAP値とキャッシュが分かれること、元構造へ戻れば元SAPを再利用すること。まずProject/Desktop APIの境界を試験し、実GUIで値を選び直す全導線までは今回の証拠で主張しない。

### 実測結果

追加した`tests/test_cache_dependencies.py`で、Project/Desktop API上の3変更を一続きに検証した。同義GCT→GCCでは翻訳`MA`と蛋白質プロパティは同じまま、DNAハッシュ・CAI・tAI・RNA入力/分析IDが変わり、両配列の結果は各々のキーで再利用された。人工ALA座標の側鎖位置変更では座標ハッシュ・SAP値・分析IDが変わり、元ファイルを再選択すると元SAPを再利用した。10と12 ng/mLを別出典の測定記録として取り込んだ後、Codon/RNA/SAPの既存分析IDは維持され、同じ結果が再利用された。元レコードは上書きしていない。

単体試験1件、全回帰180件、Python compileall、`git diff --check`が成功した。結果は[AC-21サマリー](docs/evidence/windows/priority-two/analysis-cache-dependencies-20261203/summary.json)。これは合成データによるProject/Desktop API境界の確認であり、GUIでの測定記録修正・置換や全導線は未確認のためAC-21は部分確認にとどめる。製品コードは変更していない。

## 2026-12-03 優先④ 現行ソース/配布版でLibrary・Design再走（変更前スコープ）

対象は聞き取りQ1・Q2・Q6・Q15・Q19・Q26・Q27・Q34、要求R-06・R-09・R-12・R-14・R-19・R-22・R-33・R-36、受入AC-11・AC-16・AC-17、技術検証V-07・V-09・V-11・V-12。現行のLibrary/Design機能に変更を加えず、同じソース版と最新Windows配布版で、公開Biopython 1.88 SnapGene fixtureによる`.dna`受領→Project/Library登録→Sequences比較→明示候補への再利用→Design差分→FASTA出力をGUI再走する。入力は公式タグ`biopython-188`の`sample-d.dna`、`looped_feature.dna`、`looped_feature_origin.dna`。正常例は原本バイト・注釈・Topology・SHA-256が保存/再開で保たれ、201番目前への1 nt挿入後に注釈座標を移し、Project登録と納品FASTAがDesign配列に一致すること。境界例は環状レコードの原点をまたぐFeature部品順を維持すること、CDS注釈のないDNAでは翻訳整合性を推測しないこと。LibraryのSP比較/再利用、翻訳警告、Undo/Redo、別プロセス再開も合成フィクスチャで確認する。研究者由来の配列・生物学的設計効果は入力・評価しない。

### 実測結果

ソース版と最新Windows配布版のGUI再走は両方`pass=true`、JavaScript page error 0件、WebView2 158.0.4370.45。`sample-d.dna`は1000 nt・線状・4注釈で、原本SHA-256とバイト列をProject/Library間で保持した。Library再開後の既存Sequences比較は100% identity、明示した同一候補への再利用ではFeature情報と出典SHAを維持。Designで位置201にAを挿入すると1001 nt配列になり、後続Feature座標を更新して意図・Design base hashとともにProjectへ登録し、FASTA全配列との完全一致を照合した。環状10 nt入力は原点をまたぐFeature区間とTopologyを保持した。SPのLibrary比較/再利用、注釈CDSの翻訳・成熟領域編集、終止/フレーム警告、Undo/Redo/別プロセス復元もGUIで確認した。CDS注釈を持たないSnapGene fixtureについては翻訳整合性を確認したと主張しない。登録、比較、再利用、Design差分、Project登録後の画面をソース/配布版で目視した。入力SHA・出力照合・最新配布ハッシュは[実測サマリー](docs/evidence/windows/priority-four/current-build-library-snapgene-20261203/summary.json)に記録する。生のfixture/画面/案件はTempにとどめ、GitHubには含めない。

範囲外Design入力の負例はPython境界で`ValueError`として拒否され、ソース実行ログには例外記録が出たが、GUI操作は継続し再走は成功、JavaScript page errorは0件だった。

本結果は公開parser fixtureと合成配列での受入操作確認であり、実在抗体のSP切断位置、発現/生物活性、研究者保有SnapGene資料、AC-11/16全科学的妥当性、製品全体の合格を示さない。

## 2026-12-03 優先③ 現行配布版で分離ペイン再走（変更前スコープ）

対象は聞き取りQ5・Q9・Q17・Q19・Q33・Q34、要求R-08・R-09、受入AC-17・AC-18、技術検証V-09・V-11・V-17。SAP同値最適化後に再構築した現行Windows配布版で、公開2H2/3C1データを使う分離Sequences/Structuresの候補・残基・カメラ同期、配置保存、プロセス再起動、4ペインへの再結合を再走する。入力はZhang et al. Fig. 1dの公開中和測定値とRCSB 7DK4/7DCC mmCIF。正常例は候補選択後、IMGT残基→配列位置→観測構造座標が一致し、Plots・独立窓・再起動後で選択とカメラが保たれること。境界例は未観測の配列位置1を構造残基へ割り当てず、非表示Structuresペインの構造をSequences窓へ重複ロードしないこと。単一モニターの通常GUI操作で検証し、AC-23長時間安定性、複数モニター/DPI、研究者本人の受入は依頼者指定により対象外とする。製品コードは変更しない。

### 実測結果

ソース版とSAP最適化を含む現行配布版の両方で再走成功、JavaScript例外0件。WebView2 158.0.4370.45。候補3C1・heavy chain、IMGT 58 Y53、配列位置53、7DCC Chain A 53の対応を確認し、配列位置1は未観測として未対応のまま保持した。Plotsから2H2へ切り替えた後の配列・構造追随、8成分カメラ状態の双方向同期と候補往復後の個別カメラ復元、別プロセス再起動後の候補・残基・構造・カメラ・768×976 pxの左右ウィンドウ配置、Dock後の4ペイン復帰を両版で確認した。再起動後のSequences/Structures画面を目視し、候補名と選択残基、対象座標、構造表示を確認した。ビルド実行ファイルSHA-256は`D4A036C916758C18AE6F2D5CF30C9AA21E9D9C9FCC9819CAA6C1E166BFD1BE69`、ZIPは38,413,046 bytes・`AF09C5EF77FC7B0AE6938B473F9F4149A7B5CABB6BEBFDD1CB0BFC15D8BA8115`。公開入力のハッシュ、ソース/配布版の再走結果は[実測サマリー](docs/evidence/windows/priority-three/current-build-detached-20261203/summary.json)に記録する。画面画像と一時案件はローカルTempにとどめ、GitHubへ含めない。

本結果はこの公開データ経路のAC-17/18確認であり、単一モニター以外の受入や製品全体の合格を主張しない。

## 2026-12-03 V-04 静的SAPの独立数値照合（変更前スコープ）

対象は聞き取りQ2-1・Q3-1・Q24・Q33・Q35・Q42、要求R-23・R-25・R-26・R-32、受入AC-08・AC-13・AC-17、技術検証V-04・V-09。公開実験構造1N8Zの完全対応したtrastuzumab重鎖と同一モデルの軽鎖を使い、製品のBiopython Shrake–Rupleyによる静的SAPを、独立したFreeSASA Shrake–Rupley実装で単鎖/明示軽鎖コンテキストの両条件から照合する。標準側鎖の判定、5 Å近傍、Black–Mould hydrophobicity、完全露出ALA-X-ALA規格化、正の原子値合計、観測/欠測残基を比較する。分子動力学平均の公開SAPや凝集実測値との数値一致は期待せず、静的手法の再実装検査として扱う。

入力は端末内の登録PDB表現・配列座標対応・製品手法表。製品側はBiopythonの既定原子半径・probe 1.4 Å・960点。独立側は同一原子半径とprobeを指定し、FreeSASA 2.2.1の960点と高密度球面点計算を別々に実施する。正常例はchain Bのみとchain B＋明示chain Aの分子範囲が独立に保持され、残基位置トラック/構造合計の差と離散化誤差が報告されること。境界例は配列/座標非対応、欠測構造座標、側鎖不完全、別鎖混入であり、対応しない残基を構造値へ推測で含めない。外部ライブラリはTempの検証ランタイムでのみ使用し、製品・依存一覧へ追加しない。

## 2026-12-03 SAP近傍探索の同値最適化（変更前スコープ）

対象は聞き取りQ2-1・Q3-1・Q20・Q24・Q33・Q35・Q42、要求R-23・R-25・R-26・R-32・R-40、受入AC-08・AC-13・AC-17・AC-20、技術検証V-04・V-09・V-16。公開GDPa1の登録trastuzumab重鎖1N8Z Chain Bと明示light-chain Chain Aコンテキストを入力にした現行単一SAP計算は、3,287原子・218採点残基で12.548秒だった。候補別のSAP値は開発記録に保存しない。UI選択後の計算待ちを減らすため、5 Å範囲検索を空間セルで絞る。既存の距離判定・原子半径・1.4 Å probe・960点・Black–Mould係数・ALA-X-ALA規格化・対象鎖/明示コンテキストは変えない。正例は既存の総SAP・残基別値・欠測件数と同値になり、鎖単独と明示コンテキストを維持して再開後も計算キャッシュが使えること。境界例は5 Åちょうどの近傍、セル境界をまたぐ原子、未選択chain、側鎖不完全/欠測座標であり、既存条件の包含・除外を維持すること。評価は実データ1構造の前後計時、数値・既存試験、GUI計算で行い、大規模負荷試験は行わない。

### GUI再走の表示文言検査（変更前スコープ）

同じV-04/AC-08再走で、実GUIのSAP計算2候補とPlot比較は表示されたが、再走スクリプトが旧文言`Pearson r not reported`を期待して停止した。現行画面には`Pearson r (descriptive) not reported (<3 paired candidates)`と2候補・除外数が表示される。テスト側の期待文言だけを現行画面へ合わせ、2候補と相関非表示を引き続き検査する。製品文言、統計挙動、比較対象は変更しない。

### AC-17再開後の描画済みPlot検査（変更前スコープ）

対象は聞き取りQ1・Q2・Q3・Q33・Q35・Q38・Q42、要求R-18・R-23・R-26・R-32、受入AC-08・AC-17、技術検証V-04・V-17。初回GUIのSEC×SAP比較は描画されたが、再開検査は軸セレクターとPlot説明文しか照合しておらず、画像では既定Titer×Candidateに見えた。保存前後で実Plotlyのx/y数値配列・系列数・候補対応を照合し、Plotly描画完了後にキャプチャする。入力・候補集合・SAP計算は変更しない。正常例は保存前後で同じ2候補・同じSEC/SAP軸・同じtraceが表示されること。境界例は状態説明だけが新しく描画が古いケース、既定Plotへの復帰、古い候補traceの残留である。実GUIの選択→計算→比較→保存→別プロセス再開で確認し、描画が再現しなければ製品側の原因を調べる。

### 実装・独立照合結果

SAPの近傍列挙に5 Å幅の空間セルを加え、隣接セル内のソースだけを厳密な距離判定へ渡す。最終判定は従来どおりユークリッド距離の二乗`≤25 Å²`であり、原子半径・probe・960点・Black–Mould・ALA-X-ALA規格化・対象鎖・保存キーは変えていない。新しい製品依存はない。5 Åちょうどの原子を含む回帰条件を追加し、`tests/test_sap.py`は12件通過した。

公開GDPa1の1N8Z Chain Bと明示Chain Aコンテキスト（3,287原子、220観測対応位置、うち218採点）では、変更前後の総値・残基値が同一だった。候補別のSAP絶対値はこの記録・GitHub証拠に載せない。同じ構造・条件での一回計測は12.548秒から7.065秒へ43.7%短縮した。プロファイルでは残りの計算時間の大半をBiopython Shrake–Rupleyの原子表面処理が占める。科学手法を変える依存追加や点数削減はしない。

独立確認はTempに隔離したFreeSASA 2.2.1 Shrake–RupleyとBiopython既定の原子半径で実施した。960点では3,287原子のSASA最大絶対差は`1.5e-14 Å²`未満、218採点残基のSAP最大絶対差は`2e-16`未満、構造合計差は0だった。FreeSASA公開`ALA-X-ALA`参照座標20個に対し、製品の6桁丸め済み参照値との差は960点で最大`4.91e-7 Å²`。10,000点の参照面積変化は平均0.368%、最大1.316%。構造側を10,000点にした場合の合計変化は0.105 SAPで、これは製品の960点参照分母を固定した離散化感度であり、別定義の正規化値ではない。[集計証拠](docs/evidence/windows/priority-two/sap-independent-verification-20261203/summary.json)。

描画検査はPlotlyのtrace配列だけでなく`plotDraw`完了と次の2描画フレームまで待ち、保存前後で同じSEC×SAPの2候補traceを確認する方式に更新した。ソース版・配布版とも初回GUI、別プロセス再開、SAP値と鎖コンテキスト、描画済み軸・traceが一致し、WebView2 158.0.4370.45、JavaScriptエラー0、外部通信0。再開後の両画面を目視確認した。画面画像と公開入力はTempに留め、GitHubへは入れていない。全回帰179件、`build.ps1`成功。配布EXE SHA-256 `D4A036C916758C18AE6F2D5CF30C9AA21E9D9C9FCC9819CAA6C1E166BFD1BE69`、ZIP 38,413,046 bytes、SHA-256 `AF09C5EF77FC7B0AE6938B473F9F4149A7B5CABB6BEBFDD1CB0BFC15D8BA8115`。

本結果は静的SAPの実装・参照面積の検算であり、MD平均SAP・凝集の生物学的予測性能を検証したものではない。V-04のTAP側は未確認。AC-08全体も未合格で、今回の公開データ比較は2候補のSEC×SAPであるため相関係数を表示せず、因果・予測を主張しない。V-16も単一計算の実測に限る。

## 2026-12-03 AC-07公開Titer×RNA MFE往復（変更前スコープ）

対象は聞き取りQ1・Q2・Q3・Q4・Q11・Q20・Q35・Q42、要求R-18・R-23・R-27・R-29・R-32、受入AC-07・AC-17・AC-24、技術検証V-03・V-07・V-09・V-17。既存の公開GDPa1 v1.2 9候補に記録されたTiterと、同一候補の翻訳検証済み重鎖CDSから計算するRNAfold MFEを結び、Plotの各点から正確な候補・DNA・CDSへ戻る経路をソース版・Windows配布版で確認する。RNA MFEは条件付き配列予測であり、研究のRNA量・構造実測値、相関妥当性、発現予測と解釈しない。

入力は端末内のGDPa1 CSV由来の9抗体・重鎖DNA/CDS・報告Titerであり、新しい測定値や条件は加えない。正常例は9候補それぞれの全長CDS MFEとreported Titerが同候補のPlot点になり、単位・計算種別・CDS featureを識別し、選択後のDNA/CDS、再開後状態、Plot画像出力が一致すること。境界例は未検証/曖昧CDSを計算対象にせず、座標や測定条件を補わないこと、RNA予測をRNA測定と誤表示しないこと。操作はPlotから9点を選び、候補DNA/CDSのPropertiesを確認、RNA MFEとの比較、保存再開と画像出力を行う。論文CSV・配列を含む画面とデータ内包スクリプトはGitHubへ入れず、集計は値なしで記録する。

### 連続Plot選択クリックの調査（実装変更なし）

初回の待機なしPlaywrightクリック列は3点目で前候補の選択を残した。クリック座標・SVG順序・Plotのcustomdata対応を調べ、click handlerのversion guardを外す一時変更も試したが改善しなかったため破棄した。元のguardに戻した状態で50 ms間隔の連続選択を行うと、9候補すべてで正しい候補・component・CDS featureが選ばれた。実装変更を残していない。待機なし自動操作の取りこぼしは残し、実利用の欠陥と断定せず自動操作境界として記録する。

### ソース版・Windows配布版の実GUI結果

公開GDPa1の報告Titer（mg/L）と翻訳照合済み重鎖全長CDSから計算したRNAfold MFE（kcal/mol）を、9候補・9点で同一候補として表示した。候補点の選択後、正確な重鎖DNA/CDS featureと計算指標へ移ることを確認した。配布版で欠けていた1候補のRNA分析はGUIから再計算し、保存済み分析9件になった。

選択したtrastuzumabからCDS position 10の翻訳ボタンで重鎖AAへ移り、sequence 53のWを実験構造1N8Z Chain B author 36へ対応付けた。`Go to source codon`でDNAのTranslation 53へ戻り、同じDNA componentのRNA分析、選択候補、Titer×RNA MFE軸を保持した。ソース版・Windows配布版とも初回と別プロセス再起動後のGUI照合が成功し、JavaScript page errorは0件。再起動後も同じ候補・DNAコドン・RNA分析・Plot軸と9点を確認した。Plot PNG出力も両版で成功した。画面・生配列・個別測定値は端末内に留め、集計証拠は[AC-07 RNA MFE往復](docs/evidence/windows/priority-two/gdpa1-titer-rna-mfe-20261203/summary.json)に記録した。

このGDPa1データにRNA実測値はない。RNA MFEは指定条件における配列計算値であり、RNA量やRNA構造実測、発現予測、因果、統計的妥当性を示さない。表示された散布・記述統計は探索用である。AC-07の公開データ往復経路の部分証拠であり、AC-07全体と製品全体の合格とは扱わない。

## 2026-12-03 優先度3 分離Structures窓の候補識別表示（変更前記録）

対象は聞き取りQ5・Q9・Q17・Q19・Q33・Q34、要求R-08・R-09、受入AC-18、技術検証V-09・V-11・V-17。前回の公開2H2/3C1再走は選択・構造・残基・カメラの同期を通過したが、分離Structures窓の画面には候補名が見えず、再走スクリプトの候補名検査も同一ページ内の非表示Sequences要素を誤って参照していた。

変更対象はStructures見出しに選択中の候補名と鎖名を表示すること、およびGUI再走が可視の構造見出しを照合することに限る。操作は公開Plotから候補を選び、Sequencesで残基を選択し、分離Structuresで座標・カメラを観察する。入力はZhang et al. (2021) の2H2/3C1測定値と公開構造7DK4/7DCC。正常例は候補切替後に候補・鎖名と残基座標が一致して表示されること。境界例は未観測残基の座標欠測表示を保ち、候補名の追加によって対応付けを推測しないこと。科学計算・保存形式は変更しない。

### 実装・検証結果

Structures見出しに現在の「候補 / 鎖」と構造内残基座標を並べた。再走検査は分離Structures窓の可視要素`#structureIdentity`を候補切替前後とプロジェクト再起動後に照合する。以前の非表示Sequences見出しへの誤参照も除いた。

公開Plotの2H2 `0.025 µg/mL` と3C1 `0.508 µg/mL`、構造7DK4/7DCCで、ソース版・Windows配布版ともGUI再走が成功（各0 errors）。IMGT 58の2H2 R53→7DK4 Chain a 53、3C1 Y53→7DCC Chain A 53を往復し、未観測sequence 1は座標なしのまま維持した。別窓間カメラ全8値の双方向同期、候補別カメラ復元、配置・選択・残基・測定軸の保存再開、Dock後の4ペイン復帰を再確認した。単一モニターの作業領域1536×976で左右各768×976、WebView表示各752×937。配布版の実画面は候補名が表示されることと再起動後の復元を目視した。

`build.ps1`成功、Windows EXE 8,423,914 bytes、ZIP 38,411,351 bytes。EXE SHA-256 `10BB6AFB7B5A5A0B1059866BD5DE997035DD471EB5D97F224A502D921FCB836B`、ZIP SHA-256 `588950AAB6A23FEAB34957346CC7BB88ED546BDF272A00700CDD4BB0B360C6E0`。回帰試験175件成功、Python/JavaScript構文検証と`git diff --check`成功。集計証拠は[分離Structures候補識別再走](docs/evidence/windows/priority-three/public-detached-20261203/summary.json)。公開配列、構造、試験案件、全画面キャプチャは端末内の一時領域に保持し、コミットしない。

本確認はAC-17/18等の該当する公開実データ経路の証拠であり、製品全体の受入ではない。AC-23長時間安定性、複数モニター/DPI、研究者本人の受入は依頼により対象外。AC-17・AC-18および関連V項目の総合状態は部分確認のまま維持する。

## 2026-12-03 AC-08 同一研究系の凝集速度・MD-SAP往復（変更前スコープ）

対象は聞き取りQ2-1・Q3-1・Q24・Q33・Q35・Q42、要求R-08・R-23・R-25・R-26・R-27・R-32、受入AC-08・AC-13・AC-15・AC-17・AC-24、技術検証V-04・V-09・V-17。bH1の前回確認では凝集測定と静的SAPの測定準備・数・構造が一致せず、予測や相関妥当性は確認できなかった。今回、bevacizumab WTと4糖鎖導入変異体について、同一論文Table 3が実験凝集速度（平均±SD、n）とMD平均SAPを同じ変異体ごとに報告している一次資料を特定した。

入力は公開論文Table 3、RCSB PDB 1BJ1のbevacizumab WT Fab鎖H/L、論文で明記された変異L118N(H)、Q160N(L)、Q160S(L)、E195N(L)。変異配列はPDB記載のWT鎖へ論文で列挙された置換を適用して作る。測定値は全長mAbの実験値で、配列・座標はFab範囲の情報であることを案件ノートと出典に明示する。1BJ1はWTの実験構造・変異位置参照としてのみ使い、変異体の実験構造や構造変化とは主張しない。SAPは原著の80 ns MD平均・R=5 Å・正の残基SAP合計という外部計算値として、アプリ内静的SAPとは分離する。

正常例は5候補すべての出典付きExcel受領、Plot上の測定凝集速度×外部MD-SAP、選択点から候補・変異鎖の配列差・対応するWT Fab構造残基へ移り、出典レコードと保存再開後の同一対象へ戻れること。境界例はWT残基と報告変異が一致しない場合の停止、n=2とn=3の保持、未報告値を補わないこと、WT参照座標を変異体座標に見せないこと。n=5の記述的比較で因果・予測・統計的妥当性を主張せず、ユーザー由来データや論文外の補作を使わない。

### 再走で判明した追加変更前スコープ

初回GUI再走はExcel取込、WT構造登録、5点の系列を通過した。比較ダイアログの軸別ソースレコード表には測定平均・出典・条件があるが、入力済みのSDとnが表示されず、出力Excelまたは内部DBを開かないと数値の不確かさを確認できない。AC-08/09とR-27の比較結果を画面上で読めるよう、軸別ソースレコードに報告誤差の種類・値とnを追加する。実験SDがある測定ではその定義と値を示し、誤差未報告の外部計算値では「—」を保つ。SAPのTable 3 SEは現行の計算値取込テンプレートが誤差フィールドを持たないため、プロジェクトノートと証拠JSONへ候補別に保持し、測定SDとして表示しない。比較Excelでも候補ペア、個別ソース値、SD、nを独立照合する。

## 2026-12-03 AC-07 公開9候補のTiter×CAI点選択（変更前スコープ）

対象は聞き取りQ1・Q3・Q3-1・Q4・Q11・Q20・Q35・Q42、要求R-07・R-18・R-27・R-29・R-32、受入AC-07、技術検証V-07・V-09・V-17。GDPa1 v1.2には公開測定Titerと重鎖DNAを持つ9抗体があり、製品側では各重鎖CDSのHuman RefSeq参照CAIを保存している。現行実GUI再走は9点の系列を描画するが、Titer×CAI点から対応するDNA/CDSへ移る操作をTrastuzumabの1候補だけで確認していた。

変更対象は受入再走手順で、9点を個別に選び、候補名・重鎖DNA・CDS feature・保存済みCAI/tAI/GCが点と一致することを照合する。正常例は9候補全てで正しい対象へ移り、再起動後に測定/計算値、対象、軸を復元すること。境界例は一意に結び付かないCDS、測定または計算値の欠測、構造配列が完全一致しないcetuximabを任意の対象へ結ばないこと。未報告RNA測定、試料別条件、反復、誤差/nを作らず、少数候補の記述的な可視化を相関の科学的妥当性・予測として扱わない。公開CSV・配列・構造・生画面は端末内だけに保持し、リポジトリには再走手順と識別情報を伏せた集計証拠を残す。

### 再走で判明した追加変更前スコープ

最初の9点再走では、点クリック直後に選択抗体の表示名は切り替わる一方、PropertiesのCAI/tAI/GCは非同期取得が完了するまで前候補の値を保持し、同ペインに更新中表示もないことをコードとGUIで特定した。画面が一時的に異なる候補の数値を示すため、同一ターンで値を都合よく待つだけにせず、対象CDS/宿主が変わった時点で旧数値を消し、取得中と取得後をアクセシブルに示す挙動へ直す。位置だけを動かす場合は同一条件の計算値を不要に消さない。

### 実装・検証結果

選択DNA・宿主・CDS featureが変わると、Propertiesの旧CAI/tAI/GCを消して`aria-busy`付きの読み込み状態を表示し、同じ対象の計算値が到着した後に表示する。位置移動だけでは同条件の保存値を消さない。GUI再走は期待する3値とProperties全体の非busy状態を待ち、ブラウザー内の再描画境界でDOMを二度読まない手順に修正した。

公開GDPa1 v1.2の9候補で、Reported Titer×Heavy-chain Human RefSeq CAIの9点すべてを実際にクリックした。各点のcandidate ID、DNA component、CDS feature indexを照合し、選択後のCAI/tAI/GCは独立に準備した保存値と一致した。ソース版とWindows配布版の初回・再起動後再走が成功し、再開後のTrastuzumab Heavy chain、保存測定軸、全9候補のCAI/tAI保存値を確認した。回帰試験175件、Python/JavaScript構文、`git diff --check`、`build.ps1`が成功。Windows ZIP 38,408,695 bytes、SHA-256 `947B37F209EB2533716376B28499E90ABA8DE063F7FA1C6AAB81CB5A49409134`、EXE SHA-256 `10BB6AFB7B5A5A0B1059866BD5DE997035DD471EB5D97F224A502D921FCB836B`。集計証拠は[9候補Titer×CAI再走](docs/evidence/windows/priority-two/gdpa1-titer-cai-nine-candidate-20261203/summary.json)。CSV、配列、構造、生画面は端末内に留めた。

GDPa1にRNA測定、候補別Titer条件、反復数、誤差は報告されていないため、相関の有意性・因果・予測妥当性は主張しない。AC-07は実データでの9候補往復を確認したが、全受入は部分確認（未合格）のまま維持する。

## 2026-12-03 候補識別子の視認性（変更前スコープ）

根拠は聞き取りQ5/Q5-1、R-02/R-07/R-08、AC-04/AC-17、V-17/V-18と`docs/design/DESIGN_SPEC.ja.md`の候補識別色・4ペイン階層。研究者は候補リストで選んだ抗体を他ペインで注視し、全候補をPlotで見ながら選択候補を強調する。直前の公開データGUIで3件の候補名がすべて`Trastuzumab…`と切れ、表上で候補を一目で区別できなかった。

変更は既存候補名の表示だけを分かりやすくする。中黒区切りを持つ`Trastuzumab · Human recode (in silico)`等は親抗体名と候補固有名を2段で表示し、候補識別色・選択状態は維持する。保存名、検索、CSV/FASTA、データモデル、科学計算は変更しない。区切りのない`mAb-01 WT`等は原文のまま自然折り返しし、完全名はtitle/アクセシブル名にも残す。空名、区切りが先頭/末尾、複数区切りも欠落・誤分割させない境界とする。

正常例は公開データのsource/Human recode/Mouse recodeの識別、候補クリック後の同一色・選択・配列/Plot連動、保存再開後の対象維持。境界例は区切りなし・長い候補名・複数区切り。ソース版と配布版GUIで実操作し、通常表示と境界用表示関数を確認する。候補リストと測定表/Plotの値、アクセシブル名、既存候補色の対応を出力証拠に残す。

### 最終実測

[再走証拠](docs/evidence/windows/priority-two/candidate-identity-20261203-release/codon-design-replay.json)、[配布版4ペイン](docs/evidence/windows/priority-two/candidate-identity-20261203-release/package/host-specific-codon-metrics-and-plot.png)、[再開後](docs/evidence/windows/priority-two/candidate-identity-20261203-release/package-restart/codon-workflow-after-restart.png)。1360×900のソース版と配布版で、3候補それぞれの親抗体名・固有名を視認・DOM照合し、完全な候補名をtitle/aria-labelに保持した。選択Plotから候補を選ぶと同じ色の行が選択され、CAI/tAI×Human/Mouseの4系列でPlot点色と候補スウォッチが一致。再開後もMouse recodeの完全名、選択行、塩基位置27、宿主別値とPlotが復元された。区切りなし、先頭/末尾区切り、複数区切りの表示境界も確認した。証拠画像は配列文字をマスクしている。

`build.ps1`成功、全回帰175 passed。ソース版/配布版とも外部HTTP要求0、JavaScript例外0。プロジェクト内の保存ラベルや配列データ、候補色割当方式には変更を加えていない。

## 2026-12-03 公開trastuzumab配列の同義コドン比較（変更前スコープ）

対象は聞き取りQ2・Q6・Q8・Q11・Q15・Q20・Q35、要求R-06・R-17・R-19・R-22・R-23・R-27・R-29・R-32、受入AC-04・AC-17、技術検証V-07・V-09。AC-04に必要な「同じ抗体の翻訳配列を保ったDNA差、CAI/tAI/GC比較」を、既存の配列編集・比較・標準Codon Metricsで実データに接続して確かめる。Human/Mouseの同一指標が並ぶとき、候補表とPlotで参照宿主が読み取れるかも確認し、曖昧なら文脈表示だけを整える。新しい最適化アルゴリズムや実験効果の予測は追加しない。Q11に従いHuman/Mouseの既存標準参照を選択し、独自パラメータ設定を増やさない。

入力はGDPa1 v1.2のTrastuzumab Heavy-chain公表DNA/蛋白配列を端末内で使用し、同じ遺伝子からHuman/Mouse各参照プロファイルで頻度最大の同義コドンに置き換えた2本を試験用に生成する。派生配列は`in silico, unmeasured`とし、実測・最適化妥当性・活性向上を主張しない。出力は元DNAとの差分、完全一致する翻訳鎖、ホスト別CAI/tAI/GC、候補に結びつく計算結果、保存再開状態である。始止コドンと翻訳を保持し、同義置換でない入力、未検証CDS、欠測値の補作を境界として拒否または欠測のまま扱う。GDPa1の未改変CSV・配列・測定値をGitや配布物に含めず、配列成熟境界は原資料に注釈がない限り推定しない。

初回実測では同義置換、蛋白翻訳一致、Human/Mouse別のCAI・tAI・GC、Plot、保存・別プロセス再開をソース版と配布版で確認した。画面評価では宿主名は見分けられるが、列幅と算出バッジにより「Human host · index」等が切れていた。詳細な条件と単位は列のアクセシブル名・Plot選択肢に残し、表の見出しを短くして宿主名を読み取れることを再確認する。

短縮後のソースGUI計測でも、Human/Mouseと単位を含む見出し幅は52 pxに対して内容64 pxとなり、CALCバッジが表示領域を圧迫していた。宿主名と単位を省略せず読めるよう、バッジを指標名の行へ移し、4系列での幅と画面を再確認する。

バッジを指標名行へ移した1360×900のソース・配布GUIでは、表見出しの「Human · index」「Mouse · index」は全て表示できた。一方PlotのY選択欄は条件全文が切れ、軸文脈にもHostがなかったため、表だけでなくプロットでも宿主を確認できるよう短い選択名と軸ラベルを用いる。詳細条件は選択肢のtitleと測定レコードに保持する。

証拠画像の公開前点検で、GUIスクリーンショットには表示中の塩基・アミノ酸文字列も写ると分かった。生データをGitに含めない方針に合わせ、GUI上で差分/同一性を検証した後、証拠画像では残基文字だけをマスクして再取得する。マスクは画像取得時だけで、アプリや検証DOMを変更しない。

### 最終実測

[再走証拠](docs/evidence/windows/priority-two/codon-design-20261203-release-sanitized/codon-design-replay.json)、[配布版画面](docs/evidence/windows/priority-two/codon-design-20261203-release-sanitized/package/host-specific-codon-metrics-and-plot.png)、[配列差分画面](docs/evidence/windows/priority-two/codon-design-20261203-release-sanitized/package/synonymous-dna-comparison.png)、[再開画面](docs/evidence/windows/priority-two/codon-design-20261203-release-sanitized/package-restart/codon-workflow-after-restart.png)。GDPa1 v1.2のGDPa1-230を使い、出典鎖とHuman/Mouse頻度最大の試験用同義置換2本を比較した。蛋白配列は全長466残基で完全一致し、始止コドンも保持。Human置換は249コドン/309 nt、Mouse置換は246コドン/306 ntを変更した。計3候補×2宿主のCAI/tAI計12系列値と、候補ごとのGC率を画面・保存値と照合した。PlotではCAIとtAIのHuman/Mouse各系列を3候補すべてで選択・照合した。画面では指標・宿主・単位が表見出し、Plot選択欄、軸文脈に読み取れる形で表示され、選択肢のtitleには全条件を保持した。証拠画像は比較・同一性を実測した後に残基文字だけをマスクしている。

ソース版と配布版の両方で実GUI操作、値、保存後の別プロセス再開を再走した。再開時にMouse recodeのHeavy chain DNA、塩基位置27、Mouse CAI 1.0000/tAI 0.1904/GC 62.6609%とPlot系列が復元された。各実行で外部HTTP要求0、JavaScript例外0、実験測定0件。`build.ps1`は成功し、`.venv`の全回帰試験は175 passed。GDPa1 CSVと生配列はリポジトリ・配布物へ含めず、証拠にはハッシュと集計値だけを記録した。

科学的境界として、GDPa1原行には成熟切断境界がないため、成熟鎖の範囲やシグナルペプチド切断は推定せず、登録された全長鎖の翻訳同一性だけを確認した。Human/Mouse recodeは標準頻度表から作ったGUI QA入力であり、製品の最適化推奨や発現・活性予測ではない。CAI/tAIは指定参照に対する計算指標で実測発現量ではなく、派生配列には測定値を割り当てていない。AC-04の比較・往復・保存再開経路の実データ証拠は得たが、実験効果や成熟配列境界の科学的妥当性まではこのデータで検証できていない。製品全体の要求充足は別のAC/R/V証拠を含めて引き続き評価する。

## 2026-12-03 公開bH1 SnAggR構造・凝集測定の往復確認（変更前スコープ）

対象は聞き取りQ2-1・Q3-1・Q24・Q33・Q35・Q42、要求R-23・R-25・R-26・R-27・R-32、受入AC-08・AC-13・AC-15・AC-17・AC-24、技術検証V-04・V-09・V-17。Schrag et al. の公開bH1 Fab自己会合データセットから、測定対象と同じ変異名をもつ4つの実験構造 (PDB 6MXR、6MXS、6MY4、6MY5) とTable 2のAUC dimer fractionを使い、構造算出値を測定値と混同せず、研究者が候補の実測差から配列・登録構造の同一変異位置へ往復して比較へ戻れるかを確認する。

入力はローカルに用意した4構造のRCSB mmCIF、出典URL/ハッシュ、論文で報告された候補変異と1 mg/mL AUC dimer fraction。測定はReference measuredとして出典と既知条件だけを付け、未記載の試料ロット、AUCバッファ条件、反復数は不明のままとする。出力は候補ごとのheavy/light construct配列、厳密に一致する構造鎖対応、候補レベル測定点、選択残基/author番号、保存再開のGUI証拠である。正常例は4候補すべてでmmCIFの登録ポリマーと配列が完全一致し、Plotの選択・配列差・構造位置を照合してPlotへ戻れること。境界例は構造鎖または変異名と候補の不一致、未報告データ、座標に観測されない残基で、誤った対応や値を拒否/欠測のまま保つ。

本再走は当該4候補の文献データをGUIが正しく保持・表示するかの製品検証であり、SAPの計算法検証、因果、将来予測、同一試料ロットでの構造/測定照合を意味しない。論文・測定表の再配布ライセンスは確定せず、完全な論文や元データは製品/配布物へ複製しない。AC-08は他候補・同一ロット条件・計算妥当性を含む全受入として未合格のまま保つ。

### 実測結果

追加した`tests/snaggr_public_replay.py`でローカルの6MXR・6MXS・6MY4・6MY5を読み、登録heavy/light鎖配列を候補配列と完全一致照合した。Table 2の86.1・93.0・89.2・93.5%を`Reference measured`のAUC dimer fractionとして保存し、単位%、1 mg/mL条件、論文/Table 2の出典を表示した。未報告のn、誤差、反復数、ロットは補っていない。4点の棒グラフ選択、6MXR/6MXSの配列102→Chain H・author 98 (M/F)、6MY4の配列32 R→Chain L・author 30B、Focus residueによる構造ズーム、測定レコード表示をGUIで照合した。保存後にアプリを別プロセスで再起動し、6MY4軽鎖の選択、残基32、プロット系列と全4値を復元した。ソース起動版・Windows配布版の双方でGUI例外と外部通信要求は0件。Playwrightのプロット操作は透明なドラッグ層によるDOMクリック阻害を避け、画面上の実座標クリックで検証した。証拠は[実測JSON](docs/evidence/windows/priority-two/snaggr-real-data-final-20261203/snaggr-replay.json)、[配布GUI・配列/構造/プロット](docs/evidence/windows/priority-two/snaggr-real-data-final-20261203/package/6my4-L30b-sequence-structure.png)、[出典レコード](docs/evidence/windows/priority-two/snaggr-real-data-final-20261203/package/auc-source-record.png)、[再開後画面](docs/evidence/windows/priority-two/snaggr-real-data-final-20261203/package-restart/workspace-after-restart.png)。入力mmCIFはGitと配布物へ含めない。

### 残課題

この4候補の記述的な往復確認に限り、SAP計算法の外部数値検証・予測妥当性・相関・因果は検証していない。変異候補と測定値の対応は論文上の候補単位で、同一試料ロットの構造/測定であると立証していない。論文の再配布条件も未確認のため記事本文・測定表は同梱しない。AC-08および製品全体は未合格を維持する。

## 2026-12-03 SAPの明示的な相互作用鎖コンテキスト（変更前スコープ）

対象は聞き取りQ2-1・Q3-1・Q24・Q33・Q35・Q42、要求R-23・R-25・R-26・R-32、受入AC-08・AC-13・AC-15、技術検証V-04・V-09・V-17。既存のSAPは選択鎖を孤立させており、抗体の重鎖/軽鎖界面を含む構造から鎖表面の値を計算できない。変更は、既存の登録構造で選択鎖を計算対象のまま保ち、同一モデルの利用者が明示選択した追加ポリペプチド鎖だけをSASA遮蔽と5 Å近傍SAP寄与に含める。

入力は登録タンパク質成分、原座標のハッシュ、厳密な選択鎖/配列位置対応、任意の構造内コンテキスト鎖ID。出力は選択鎖だけの位置トラックと正の原子SAP合計、コンテキスト鎖、入力モデル・条件・パラメータハッシュを持つSQLite保存値。コンテキストなしは従来の孤立鎖として計算する。条件またはコンテキストが変われば別分析として保存し、同一入力は再利用する。

正常例は独立鎖値が従来計算と一致し、選択済みの相互作用鎖を加えると値/条件が区別され、色と残基選択は引き続き計算対象鎖だけへ対応し、保存再開後も同じコンテキストと値になること。境界例は存在しない鎖、計算対象と同じ鎖、非タンパク鎖、構造ファイルの変更、未選択鎖の混入であり、明示理由で拒否または無視し、未選択鎖は計算結果へ影響させない。抗原・溶媒・鎖ペアは自動推定せず、指定した鎖IDを出典条件へ表示する。結果は静的構造指標であり、抗体全体の動的SAP、全分子凝集率、実測/因果関係とは呼ばない。

### Pearson rの小標本表示（追加変更範囲）

対象は聞き取りQ3-1、要求R-27、受入AC-08、技術検証V-04・V-17。選択した二指標に対する候補ごとの有効な一意ペアを入力とし、Pearson rは3候補以上でのみ表示する。2候補では係数を報告せず、ペア数・除外数は表示する。正常例は既知の3点相関を維持し、境界例は0〜2ペアで係数を出さないこと、定数軸では未定義と表示すること。測定値・SAP計算値・候補の組み合わせは変更しない。

## 2026-12-03 AC-08 SAP単一構造計算（変更前スコープ）

対象は聞き取りQ2-1・Q3-1・Q24・Q33・Q35・Q42、要求R-23・R-25・R-26・R-32、受入AC-08・AC-13・AC-15、技術検証V-03・V-04・V-09・V-17。研究者は凝集率の差から表面疎水性パッチを見て、配列・構造へ移り、明示操作でSAPを計算して結果を再利用する。入力は選択候補に登録済みのタンパク質成分、完全一致で登録された単一モデルPDB/mmCIFと、その選択鎖・配列座標対応。結果は構造ID・原座標SHA-256・対象鎖/対応残基範囲・方法/条件/ソフトウェア版を持つ残基SAPトラックと、比較に使う構造スコアをSQLiteへ保存し、同じハッシュと条件の計算は再利用する。

科学計算はBiopython Shrake–Rupleyの原子別溶媒アクセス可能面積（1.4 Å probe、960点、Biopython標準元素半径）、Black–Mould疎水性（Gly=0）、SAPの5 Å空間範囲と、ALA-X-ALA完全露出側鎖参照を明示して実装する。既定は選択された登録鎖だけの孤立鎖計算とし、必要なときだけ同じ構造中から利用者が明示選択した標準タンパク質鎖を追加コンテキストに含める。未選択鎖、抗原、溶媒、未観測残基を自動推定・補完しない。結果は単一の静的構造に基づく指標であり、MD平均・動的露出・凝集率の実測/予測値とは呼ばない。TAPはライセンス・計算法未確定のため本計算へ混ぜない。

正常例はGDPa1公開mmCIFの完全一致鎖で、値・残基対応・由来条件を同一入力から照合し、GUIで計算/保存/再開/構造着色/プロット切替を行う。境界例は対応なし、部分被覆、欠損残基、非標準/曖昧残基、他構造への切替、同一計算の再実行、単鎖以外の相互作用があるファイル。対応なし/未対応残基は計算しない/灰色にし、別構造へ結果を流用しない。科学的参照値・式・ライセンスを一次資料と照合し、合意した仕様を越える主張を避ける。

### 実装・検証結果

選択鎖の中心原子から5 Å以内にある近傍残基の側鎖原子SASAをALA-X-ALAの完全露出側鎖SASAで正規化し、Black–Mould疎水性を掛けるChennamsettyらの原子別SAP式を実装した。SASAはBiopython 1.88 Shrake–Rupley、1.4 Å probe、960点、標準元素半径。構造値は完全側鎖を観測した対象鎖の正の原子SAP合計、配列トラックは対象鎖各残基の原子SAP平均（本アプリの可視化集約）とする。利用者が追加選択した鎖はSASA遮蔽・近傍寄与にだけ使い、別系列`SAP positive atom-score sum (explicit chain context)`として保存する。相手鎖の欠損側鎖数、対象鎖ID、残基範囲、コンテキスト、原座標ハッシュ、配列ハッシュ、方法/パラメータハッシュを保持する。選択鎖以外の残基値・色は出力しない。完全な標準側鎖を観測できない位置は欠測のまま表示し、推定しない。Black–Mould値とFreeSASA由来ALA-X-ALA参照座標の来歴は[第三者資料](THIRD_PARTY.md)に記録した。

全回帰試験175件、SAP固有試験11件、Pythonコンパイル、UI JavaScript構文、`git diff --check`が成功。Windows 11 / Python 3.12.10で`build.ps1`が成功した。GDPa1 v1.2公開測定値と、同一mmCIF内で軽鎖配列への完全一致を独立照合した重鎖/軽鎖を使用し、ソース版の総合実GUIとソース/配布版のSAP操作別GUIを実行した。測定9候補の選択、測定原出典、配列・構造への移動、SAP保存、別プロセス再開を確認。Trastuzumab (1N8Z) Chain BとBevacizumab (7V5N) Chain BはいずれもA鎖を軽鎖コンテキストとして明示選択し、SAP値は44.883647708986494と52.45333823438282。孤立鎖値はそれぞれ76.30142570282928と84.92977047112913。Trastuzumabは対象220位置中218位置を採点し、軽鎖コンテキストの不完全側鎖1件を除外。Bevacizumabは223/223位置を採点。SEC %Monomerとの候補レベル散布図を2候補で表示したが、Pearson rは3候補未満のため表示しない。両版ともコンテキスト・値・プロットを別プロセス再開後に復元し、配布版GUIの外部通信要求は0件。ZIPは38,410,369 bytes、SHA-256 `DDFD306DBC2A2B61E8B63AE550C10831666737669E0B64444B1640D5F9EAFF8D`。配布フォルダにGDPa1、`.cif`、`.ais`は含まれない。証拠は[ソース総合GUI再走](docs/evidence/windows/priority-two/sap-context-full-final-20261203/replay.json)、[ソース操作別GUIの数値・画面](docs/evidence/windows/priority-two/sap-context-focused-final-20261203.json)、[配布版操作別GUI・ネットワーク確認](docs/evidence/windows/priority-two/sap-context-package-final-20261203.json)。

### 未解決

AC-08は未合格。表示したSEC %Monomerと構造計算値は候補単位であり、同一試料ロットの測定/構造条件であることを立証していない。比較は2候補のみで、Pearson rも計算表示しない。公開データに実測SAPはなく、凝集機序の相関・予測妥当性、独立した別実装との数値突合は未検証。構造値は登録重鎖を対象とする静的なFab座標依存値であり、全長IgG合計、MD平均、動的露出、実測凝集率ではない。利用者が選んだ標準タンパク質鎖だけを追加コンテキストとし、抗原・溶媒・糖鎖は自動では含まない。全鎖複合体や別計算実装のSAP値と無条件に比較しないこと。AC-08と製品全体の完了は主張しない。

## 2026-12-03 優先度2 公開GDPa1のSEC×HICから配列・構造へ（変更前）

対象は聞き取りQ3・Q3-1・Q5・Q20・Q24・Q29・Q35、R-07・R-17・R-23〜25・R-27・R-32、AC-07・AC-08・AC-24、V-04・V-07・V-09・V-17。研究者の例に沿って、公開データの測定値を散布図で比較し、選択点から同じ候補の出典・配列・実験構造へ往復する。合成値や推定値は使わない。

入力はGDPa1 v1.2の生データCSVと、両方の値が存在する9候補（adalimumab、bevacizumab、cetuximab、omalizumab、ranibizumab、rituximab、tocilizumab、trastuzumab、ustekinumab）の全鎖HC/LCアミノ酸・DNA配列、候補に対応する公開実験mmCIFである。SEC %Monomerは%単位、HIC保持時間は一次論文の測定法に基づくmin単位とする。論文に記載されたSECとHIC条件、データセット/論文の出典を記録し、未報告の試料別条件・反復数・誤差は空欄のままにする。GDPa1の生CSV・mmCIF・再走用案件・画面画像は端末内の一時領域だけに置き、配布物やGitへ入れない。

操作はSECを一方、HICをもう一方のPlot軸に選び、9点を確認し、各点を実際にクリックして候補・測定レコードを開く。構造はmmCIF実配列を照合し、完全一致する鎖のみ残基選択へ結ぶ。一次照合では18鎖中11鎖が完全一致し、8候補は少なくとも片鎖を対応できる一方、cetuximabは候補mmCIFの両鎖とも完全一致しない。正常例は9候補のSEC/HIC各1値・元出典・単位・実GUI点選択と、完全一致した8候補のいずれかの鎖から配列・構造間を移動して保存再開すること。境界例はcetuximabの構造不一致、HICの4.5 min勾配終端に割り当てられた打切り点、欠測値、挿入番号・未観測座標であり、構造不一致を推測で対応しない。必要ならKD表面着色を使うが、SAP・溶媒露出面積・凝集機序の計算/推定として表示しない。AC-08の全受入や予測妥当性は主張せず、9候補の公開値を使った操作・対応確認の範囲として評価する。

### 実装・検証結果

Antibodies表の単一測定値表示を最大12有効数字に整えた。GDPa1 HIC値で生じたIEEE浮動小数点末尾の表示ノイズを抑え、元の保存値・散布図座標・出力値は丸めない。表示と保存値が異なる場合は正確な保存値をツールチップとアクセシブル名に含めた。

GDPa1の9候補・27公表値（Titer、SEC %Monomer、HIC保持時間）を各点の選択・出典レコード・軸値と照合した。測定値は生CSVと完全一致し、打切りの4.5 min点は散布図に含めていない。重鎖・軽鎖DNAの翻訳はそれぞれの公表蛋白配列と完全一致した。実験mmCIFの18鎖を照合し、11鎖が完全一致、8候補で少なくとも片鎖が対応、7鎖は無対応。構造配列が一致しないcetuximabは、残基対応を作らずGUI上でも構造未対応のままにした。

Windows実GUIをソース版・配布版それぞれで初回起動と別プロセス再開まで実行した。両版で全9候補のSEC×HIC値、選択候補と測定レコード、8候補の正確な配列位置・author残基、全9重鎖のhuman CAI/tAI/GC、Titer×CAI系列、プロットPNG、構造PNG、選択蛋白配列と一致するFASTAを照合した。案件再開後も27測定値、SEC/HIC軸、Trastuzumab Heavy chain、配列53、Chain B 36、構造1N8Z、プロット点選択が復元した。ソース版・配布版ともWebView2 158.0.4370.45で、初回・再開時のGUI JavaScript例外は0件。GUI画像・JSON・一時案件・CSV・mmCIFは `%TEMP%\antibody-insight-gdpa1-evidence\workflow-final\` と `%TEMP%\antibody-insight-gdpa1-public-data\` に置き、Git・配布物へ含めていない。

試験を再実行できるよう、候補詳細は実操作のSpaceキーで開閉し、コドン計算は完了を待ってから比較する。証拠画像は実行名ごとの出力ディレクトリへ分離し、過去画像の上書き確認で停止しない。`tests/gdpa1_real_data_replay.py` にこの照合を保持した。`node --check antibody_insight/ui/workspace.js`、`python -m py_compile tests/gdpa1_real_data_replay.py`、全回帰試験163件、`build.ps1`、ソース版・配布版GUI再走が成功。更新したWindows ZIPは38,395,677 bytes、SHA-256 `374185AE4E42D0CA9D2364F702AD5A162FE41FF43A4225DCFE0328F77AB4DA6B`。実測JSONでの合格は、AC-07/08全体の科学的受入を意味しない。

### 未解決

この公開データに試料別測定条件、反復数・誤差、測定RNA量、SAPはない。論文記載のHIC保持時間は疎水性クロマトグラフィーの値であり、SAPと同一視できない。今回の少数候補の散布図は記述的な比較に限定し、有意性・因果関係・予測妥当性、元論文の測定プロット再現は主張しない。したがってAC-07/08は部分確認で未合格を維持する。ユーザー指示により大規模負荷試験、AC-23長時間安定性、研究者本人の受入、複数モニター/DPI検証は実施対象外。

## 2026-12-02 IgG全鎖と実験Fab構造断片の一意対応（変更前）

根拠はQ1・Q2・Q5・Q20・Q24・Q30、R-19・R-23・R-25・R-26・R-27・R-32、AC-07・AC-08、V-09・V-17。GDPa1の測定対象は全長IgG由来の重鎖・軽鎖配列だが、対応する公開実験構造はFab断片である。登録全鎖へ構造断片の残基を対応し、測定値→候補→配列位置→構造→測定値の往復を検証する。入力はGDPa1の実測Titer・SEC %Monomer、同一レコードのHC/LCアミノ酸・DNA配列、および公開mmCIF。出力は候補・測定原値・出典、完全一致する重鎖/軽鎖内の一意な区間、mmCIFの登録残基からauthor鎖・残基への対応、配列/構造の選択、案件の保存・再開である。正常例は一意な部分配列と鎖の対応、範囲外フル鎖位置では「登録構造断片の外」、断片内の欠損位置では「座標未観測」と表示すること。境界例は重複一致、変異残基、途切れた配列を推測で対応せず拒否すること。元CSVにない反復数・誤差・培養条件・HIC単位を補わず、位置指標とSAP/TAPを混同しない。評価は小規模な2抗体の実データで行い、負荷試験は行わない。

### 実施結果

mmCIFの登録ポリマー配列が登録抗体鎖内に一度だけ完全一致する場合、その一意な区間を全長配列座標へ対応する。別の一致位置がある鎖は無対応とし、残基置換や不連続配列から座標を推定しない。構造のcoverageを保存し、coverage外を`not in deposited construct`、coverage内の未観測残基を`no observed coordinates`として区別する。保存形式をversion 3へ上げ、既存の全長対応version 2と旧形式の読込も維持した。

公開GDPa1のBevacizumab (GDPa1-023) と Trastuzumab (GDPa1-230) を用いた。Titer/SEC %MonomerはCSV公表値のまま`Reported`として保存し、元表にないn、誤差、測定条件を空欄にした。Titer単位は公式ベンチマーク説明でmg/Lと確認した。HICは説明上retention timeだがCSVに単位がないため、比較案件には取り込まなかった。GDPa1のライセンス注記に従い、CSV・mmCIF・一時案件を製品配布物へ加えていない。

6本のDNA配列（両抗体のHC/LC）を各source proteinと終止まで独立翻訳照合した。各GenBank CDS境界は5′ Kozak配列の9塩基後から配列末端とし、元CSV由来の対応配列と翻訳が完全一致する導出注釈として保持した。全8本のHC/LC mmCIF対応はポリマー配列、coverage、atom_site観測位置、`_pdbx_poly_seq_scheme` author鎖・番号・挿入コードを別々に照合した。Bevacizumab Heavy 18–248、Light 18–231、Trastuzumab Heavy 18–237、Light 18–231が全長鎖のcoverage。選択残基では配列53 Wが1N8Z author Chain B residue 36へ対応した。全長重鎖同士の通常アラインメントは複数の最適解が生じたため、対応を捏造せず、IMGT番号付け済みVHで比較した。

ソース版とWindows配布版の実GUIを各2回（初回・別プロセス再開）操作した。Titer/SECの4値、出典レコード、DNA codonから重鎖蛋白、構造断片内・外の残基状態、IMGT 58/CDR2のBevacizumab TとTrastuzumab P、両者の構造座標（それぞれ7V5N Chain B 53、1N8Z Chain B 53）、Plot PNG 1920×1200、Structure PNG 1598×794、選択蛋白と一致する466 aa FASTA、再開後の候補・指標・位置・座標を照合した。WebView2 158.0.4370.45、ソース版・配布版とも初回と再開のGUI例外0件。[実測JSON](docs/evidence/windows/priority-two/gdpa1-real-data-20261202-numbering/workflow.json)・[配布画面](docs/evidence/windows/priority-two/gdpa1-real-data-20261202-numbering/package/imgt-58-sequence-structure-difference.png)。回帰134件、JavaScript/Python構文、差分検査、`build.ps1`は成功した。

### 残課題

AC-07は部分確認であり、全合格にしない。実測Titer→元DNA codon→全長蛋白→Fab構造→Plot→再開は通ったが、AC-07のcodon/RNA指標との探索にはCAI/tAI/RNAfold等の結果が不足する。GDPa1のCSVにこれらの指標・反復数・誤差・培養条件はない。AC-08も未合格で、SEC %Monomerの2値と配列/構造の往復までであり、SAP等との実測散布図・相関を検証していない。今回の2点から相関を主張しない。出力プロットは公表CSVの個別summary値を描いたもので、論文内の元測定プロット再現ではない。研究者受入と長時間/負荷試験は今回の対象外のまま記録する。

## 2026-12-02 公開GenBankの5′ partial CDS（変更前スコープ）

対象はQ1・Q15・Q21、R-21・R-29・R-32、AC-03・AC-04、V-02・V-07・V-09・V-12。CB6/etesevimabの公開GenBank重鎖・軽鎖は、5′端が明示的にpartialで、翻訳とprotein_idを伴うが、開始コドンを含まない。入力はこの原本レコード、出力は境界根拠とprotein_idを保持したCDS翻訳および元DNA座標付きコドン。正常例は前鎖・逆鎖の5′ fuzzy boundaryと一致する原本翻訳、境界例は完全座標の開始コドン欠落、protein_id欠落、翻訳不一致、余剰末端塩基/終止の扱い。公開レコードの翻訳とPDB 7C01の鎖配列を独立照合し、合成試験の合格を公開実データGUI再走やAC-07合格と混同しない。

## 2026-12-02 優先度1 4ペインの指標識別（変更前）

根拠は聞き取りQ18・Q19、R-07・R-15〜R-17、AC-05・AC-09、V-17とする。デザイン仕様2.2は値の由来をREF等の文字バッジと色で示し、列の情報を一覧から読み分ける。AC-05の公開SP案件を4ペインで再開した画面では、異なるPertuzumab/Trastuzumab系列の列名がともに`Relative produc…`へ省略され、列ヘッダだけで対象を区別しづらい。入力は同じ基底名を持つモデル別の指標2列。Antibodiesペインで並べ替え・列クリック・選択を保ったまま、指標名、短い識別文脈、由来バッジを見てPlotsの対象系列と値の単位へ進める。正常例は2列の標的名とREFが見え、既存の%値、候補色、選択同期、配列残基18を維持すること。境界例は文脈を持たない単一指標・長い指標名・狭いペインであり、全文は既存のツールチップ/アクセシブル名に残し、測定条件や統計量を補作しない。初回描画、列クリック、ソート、狭幅、ソース/配布GUIを再走する。

### 実施結果

列幅を通常4ペインに収まる120 px以上とし、指標名の下へ`Relative production`の対象モデル文脈を表示する。文脈がない指標は登録単位を補助行に使い、元の全指標名はツールチップとアクセシブル名に保持した。REFバッジと並べ替え・プロット選択の操作はそのまま使える。

公開SP例で両系列名、REF、%値を一覧で見分け、候補の選択色、残基18、プロットからの候補切替、保存・再開をソース版とWindows配布版で再走した。Antibodies列を24%幅まで狭めた場合は表が横スクロールし、39%へ戻せる。WebView2 158.0.4370.45、画面上のJavaScriptエラー0件。全119回帰試験と`build.ps1`に成功した。[ソース再走JSON](docs/evidence/windows/priority-one/metric-context-20261202/source/public-sp-replay.json)・[配布再走JSON](docs/evidence/windows/priority-one/metric-context-20261202/package/public-sp-replay.json)・[配布版4ペイン](docs/evidence/windows/priority-one/metric-context-20261202/package/antibody-metric-context.png)・[狭幅](docs/evidence/windows/priority-one/metric-context-20261202/package/antibody-metric-context-narrow.png)。

これは2つの公開指標系列での識別・狭幅確認であり、全種類の指標名・由来・全画面幅を網羅しない。単位や系列条件の記録はデータ行と全情報ツールチップで引き続き確認できる。

## 2026-12-02 優先度2 グリッド変更後の公開実データ往復確認

対象はQ1・Q5・Q17・Q19・Q20・Q35、R-07〜R-09・R-15・R-17、AC-17・AC-24・AC-25、V-09・V-11・V-17。公開2H2/3C1中和測定値と7DK4/7DCC mmCIFを使い、グリッド列ヘッダの変更が既存の測定→配列→構造→出力→再開を損ねないことを確認する。単一の`Pseudovirus neutralization IC50`系列では測定名の下に`µg/mL`、由来を`EXP`と表示する。原文で確定しない反復数・誤差は空欄のまま。

ソース起動と新Windows配布版の両方で、2H2=0.025、3C1=0.508 µg/mL、条件・論文出典、選択候補、IMGT 58 Y53、7DCC Chain A author 53を照合した。配列位置1は座標未観測として扱い、構造座標を割り当てない。PNG（Plot 1920×1200、Structure 1598×794）とPDB登録鎖に一致する222 aa FASTAを出力し、案件の保存・再開後にも2値を再確認した。双方WebView2 158.0.4370.45、通常/再開GUIエラー0件。公開座標の出典URL・サイズ・SHA-256を記録し、ログの一時ファイルパスはファイル名だけに正規化した。[ソース実測](docs/evidence/windows/priority-two/public-measurement-metric-header-20261202/source/workflow.json)・[配布実測](docs/evidence/windows/priority-two/public-measurement-metric-header-20261202/package/workflow.json)・[配布版の4ペイン](docs/evidence/windows/priority-two/public-measurement-metric-header-20261202/package/package/workspace-before-restart.png)・[配布版の再開後](docs/evidence/windows/priority-two/public-measurement-metric-header-20261202/package/package/workspace-after-restart.png)。回帰試験119件も通過した。

これは公開中和測定の1経路の確認であり、AC-06・AC-07・AC-08の研究シナリオは検証していない。

## 2026-12-02 AC-05 SP Feature qualifierの保持（変更前）

対象はQ2・Q19・Q26、R-04・R-12・R-23・R-33、AC-05・AC-11、V-02・V-12。`imports.read_feature`は`mat_peptide`の一部qualifierだけを保持し、`sig_peptide`等の`product`・`note`・`experiment`・`inference`を取り込み後のLibrary詳細から失っていた。入力は既存GenBank/SnapGeneパーサーが返すFeatureとそのqualifier配列。正常例は注釈付きSP領域の配列・座標・任意qualifierを保ったままLibrary登録・再開し、詳細画面で原文を確認すること。境界はqualifier欠落、複数値、位置欠落で、欠落値は補作せず、抽出可能性は既存の単一区間・既知鎖の規則に従う。切断位置・実験結果は推定しない。

### 実施結果

すべてのパーサーFeatureについて、元qualifierを文字列配列のまま保持する。Libraryの既存`Qualifiers`開閉表示へ渡し、注釈・配列・SHA-256とともに原文を確認可能にする。合成SP fixtureで`product`・`translation`・2件の`note`をパーサー、Library登録、`.ail`再開、GUI表示、Design保存後に照合した。GUIは英語の`Qualifiers`開閉部に原値を表示する。`note`は「切断位置は未測定」と明記した試験fixtureで、生物学的な所見ではない。欠落qualifierは生成せず、対応不能位置の抽出制限も維持する。ソース/配布版再走と全117回帰の結果は[ソースJSON](docs/evidence/windows/priority-four/library-design-20261203/source/library-replay.json)、[配布JSON](docs/evidence/windows/priority-four/library-design-20261203/package/library-replay.json)、[Qualifier表示画面](docs/evidence/windows/priority-four/library-design-20261203/package/library-region-registered.png)に保存。`build.ps1`再実行成功。

## 2026-12-02 優先度4 注釈領域だけをLibraryへ登録（変更前）

対象は聞き取りQ1・Q2-2・Q2-3・Q19・Q26、R-06・R-12・R-14・R-19・R-22・R-33・R-36、AC-01・AC-11・AC-16・AC-17、V-02・V-07・V-09・V-12。研究者はプラスミド全体とは別にSPだけのFASTAを保持し、複数抗体のSPを比較し、SP/GOIやベクターの構成を入れ替える。現行Libraryは配列ファイルの全レコードとProjectの全コンポーネントを登録できるが、親配列中の明示注釈一つを元位置の出典付きで抽出・登録する操作はない。

変更する操作は、FASTA以外の注釈付きDNAをLibrary登録するとき全レコードまたは利用者が選んだ注釈を選択し、選択部分を通常のSequences比較、Library再利用、Designの範囲置換に渡すこと。入力は実在生物を表さない合成GenBankレコードの`sig_peptide`単一区間と、既存の合成注釈付きProject DNA。正常例は明確な1区間・既知鎖から正しい向きの配列を抽出し、元ファイルの全バイト/ SHA-256と元Feature位置を保ち、比較・置換後のCDSと成熟領域翻訳を再計算し、保存・再開後にも同じデータを確認する。境界例は位置欠落、範囲外、逆向き、曖昧な鎖、複合/分割Featureであり、未対応位置は誤抽出せず拒否または選択不可とする。注釈名からSP生物学を推論せず、実験効果は主張しない。変更後にユニット、GUI、配布版再走を行う。

### 実施結果

注釈一覧には全Featureを表示し、抽出可能にするのはDNA上の正確な連続1区間で鎖が`+1/-1`と確定している場合に限定した。抽出後のFeature座標は部品内の1–Nへ正規化し、元のFeature名・種類・座標・鎖はLibrary metadataへ保持する。逆鎖は逆相補配列にし、元ファイル全バイトとSHA-256を維持する。未マップ位置・曖昧な鎖・複合FeatureはUIで無効化し、APIでも拒否する。

合成GenBankの`sig_peptide` 1–6 (+) から`ATGGCT`を抽出して`.ail`へ登録し、元のSHA-256 `0da8d2794c9385b324bb89b17332d00623561ab4cf224ac6a201fb9f72c3e002`と原本バイトを照合した。Projectに登録した別のSP-only配列`ATGCCT`とLibrary領域`ATGGCT`をSequencesで全長比較し、6列中5一致（83.3%）、4番目のC→Gを確認した。Designでは`sig_peptide` 1–6と`mat_peptide` 7–12を明示した合成前駆体を対象にSP領域を置換し、15 ntの`ATGGCTATGGCTTAA`、CDS翻訳`MAMA`、成熟配列`MA`と両Feature座標の保持を照合した。FASTA出力・Project登録を行い、Library置換元SHAが設計履歴へ残ることを確認した。Project由来の成熟Feature登録もdesktop API試験で確認し、位置4–9の逆鎖は`GGGTTT`へ逆相補される。位置なし/複合の境界も拒否を確認した。合成値は機能の検証用で、実在SPの生物活性や分泌効果を示さない。

ソース版・再ビルドWindows配布版ともWebView2 158.0.4370.45でLibrary登録、Sequences比較、Design、FASTA、Project保存を完走し、JavaScript例外0件。`.ail`再開後も登録領域と元出典を照合した。登録ダイアログの詰まりを実画面で見つけ、2列の入力配置へ修正して両版で再確認した。全回帰は116件通過、`build.ps1`成功。証拠: [ソース版再走](docs/evidence/windows/priority-four/library-design-20261203/source/library-replay.json)、[配布版再走](docs/evidence/windows/priority-four/library-design-20261203/package/library-replay.json)、[登録画面](docs/evidence/windows/priority-four/library-design-20261203/package/library-region-registration.png)、[Project比較](docs/evidence/windows/priority-four/library-design-20261203/package/library-region-comparison.png)、[Design保存後](docs/evidence/windows/priority-four/library-design-20261203/package/design-signal-region-committed.png)。

## 2026-12-02 優先度4 成熟ペプチド領域内のDesign削除（変更前）

対象はQ6・Q15・Q26、R-06・R-14・R-36、AC-16、V-09・V-12。`design.apply`は明示したDNAの置換・挿入・欠失を扱うが、CDS内に重なる`mat_peptide`注釈も「非coding annotation」として扱い、その成熟領域内の長さ変更を一律に拒否していた。入力は`examples/processing-example.gb`の15 nt CDS（翻訳`MPMA`）と、CDSに一意に対応する6 nt成熟ペプチド注釈。正常例は成熟領域内の1コドンを削除し、CDS/成熟ペプチド座標と翻訳を再計算して差分・FASTAを照合する。境界例は1 nt削除でフレームずれを明示して翻訳を保留し、CDSとの対応がない成熟ペプチドや一般注釈との曖昧な重なりは拒否を維持する。効果や生物活性の改善は主張しない。

### 実施結果

一意にCDSへ対応する`mat_peptide`のみ、編集前の注釈から対応先を確定して、編集と同じ範囲変換を行うようにした。10–12番塩基の`GCT`削除後、15 ntから12 nt、CDS翻訳`MPMA`から`MPM`、成熟ペプチド座標7–12から7–9、成熟翻訳`MA`から`M`へ整合した。1 nt欠失はframeshift/incomplete-codon警告となり、対応先不明の成熟ペプチドと既存の一般注釈重複拒否はユニット試験で維持される。

ソース版・Windows配布版（WebView2 158.0.4370.45）のGUI再走で、色付き`GCT → ∅`差分、長さ15→12、CDS/成熟翻訳、編集意図、FASTA全配列一致、Project追加と再起動後の設計復元を照合した。両版のJavaScript例外は0件。実行証拠: [ソース版JSON](docs/evidence/windows/priority-four/library-design-20261203/source/library-replay.json)、[配布版JSON](docs/evidence/windows/priority-four/library-design-20261203/package/library-replay.json)、[ソース版画面](docs/evidence/windows/priority-four/library-design-20261203/source/design-mature-region-deletion.png)、[配布版画面](docs/evidence/windows/priority-four/library-design-20261203/package/design-mature-region-deletion.png)。回帰は`tests/test_design.py` 11件通過。これは合成注釈付き入力での設計・翻訳処理であり、変異の生物活性・開発効果や研究者受入を裏付けない。

## 2026-12-02 優先度3 公開構造・測定値での分離ペイン連動

対象はQ5・Q9・Q17・Q19・Q33・Q34、R-08・R-09、AC-17・AC-18、V-09・V-11・V-17。Zhang et al. (2021) Fig. 1dの2H2/3C1 pseudovirus neutralization IC50とRCSB 7DK4/7DCC mmCIFを用い、ソース版とWindows配布版で同じ手順を再走した。構造入力のURL・サイズ・SHA-256は再走JSONに記録し、公開研究データの条件・単位を保持する。正常例はプロットから候補を切り替え、独立したSequences/Structures窓で残基・座標・カメラを相互選択し、ウィンドウ配置と観察状態を保存・再開・再結合できること。境界例は実構造に未観測の残基を座標へ誤対応させないこと。AC-23長時間安定性、研究者本人の受入、複数モニター・DPIは依頼により対象外。

ソース版・配布版ともJavaScript例外0件で完了。3C1は0.508 µg/mL、IMGT 58 Y（配列53）を7DCC Chain A・配列/著者番号53へ対応させ、配列1は未観測のため構造座標を割り当てないことを確認。2H2は0.025 µg/mL、IMGT 58 R（配列53）を7DK4 Chain a・配列/著者番号53へ対応させた。Plotsで2候補を切り替えた際に両方の独立窓が追従し、構造窓をドラッグした後の8値カメラがメイン窓へ、メイン窓からのドラッグ後も独立窓へ一致した。候補を切り替えて戻すと候補別カメラが復元された。保存・再起動後も候補、0.508 µg/mL、Y53、構造、8値カメラ、左右に並べたウィンドウ位置が保持され、Dock後に4ペインへ戻った。

実画面を含む[全体再走JSON](docs/evidence/windows/priority-three/public-detached-20261202-run6/pane-replay.json)、[ソース版再走](docs/evidence/windows/priority-three/public-detached-20261202-run6/source/pane-replay.json)、[配布版再走](docs/evidence/windows/priority-three/public-detached-20261202-run6/package/pane-replay.json)を保存した。スクリーンショットは[ソース版の配列](docs/evidence/windows/priority-three/public-detached-20261202-run6/source/detached-sequences-3c1-y53.png)、[ソース版の構造](docs/evidence/windows/priority-three/public-detached-20261202-run6/source/detached-structures-3c1-y53.png)、[配布版の配列](docs/evidence/windows/priority-three/public-detached-20261202-run6/package/detached-sequences-3c1-y53.png)、[配布版の構造](docs/evidence/windows/priority-three/public-detached-20261202-run6/package/detached-structures-3c1-y53.png)にある。

この再走は単一の1536×976作業領域であり、複数モニター・DPI挙動を裏付けない。また、公開例の操作・座標対応・保存復元を確認した範囲であり、全選択経路、全受入条件、実研究者の科学的受入、製品全体の合格とは扱わない。

## 2026-12-02 優先度4 SnapGene配列からLibrary・Designへの操作（変更前）

対象はQ2・Q6・Q15・Q26・Q27、R-12・R-33・R-34・R-36、AC-01・AC-11・AC-16・AC-17、V-07・V-09・V-12。既存コードは`.dna`を共通シーケンス取込器で解析し、Libraryのレコードプレビュー・登録・比較・再利用とDesignの変更・FASTA出力に接続している。SnapGeneの公開入力はProject取込で照合済みだが、Libraryへの実GUI登録、部品注釈・トポロジーのLibrary再開後の保持、登録したDNA部品をDesignして出力する一連のGUI操作は未確認だった。

入力はBiopython 1.88公開テストの`sample-d.dna`（1,000 nt、線状、4注釈）と`looped_feature.dna`（10 nt、環状、原点をまたぐ1注釈）。通常例は`sample-d.dna`をProjectとLibraryへ登録して同じ配列の100%比較、明示した同一候補への再利用、Feature Aの後かつFeature Bの前（原配列200番目と201番目の間）へ1 ntを挿入してFeature B/C/Dの座標を更新、原本をDesign baseとする意図付きProject追加、出力FASTAの全配列一致を確認する。境界例は環状レコードのトポロジーと複合注釈位置 `[3–10, 1–2]` を保持すること。出力には各原本のSHA-256、Libraryの配列・注釈・トポロジー・原本バイト、Projectへの採用、設計差分、出力FASTA照合を残す。科学的最適化や生物学的効果は主張しない。

2026-12-02の依頼により、AC-23長時間安定性、研究者本人による受入、複数モニター・DPIはこの完了確認の対象外とする。対象外の項目は記録上で区別し、残りの確定要求と受入条件は引き続き照合する。

### 実施結果

Biopython 1.88の公開SnapGeneテスト入力（[配布元のテスト一覧](https://sources.debian.org/src/python-biopython/1.88%2Bdfsg-2/Tests/SnapGene)）について、SHA-256を固定してProject/Library用の新規データセットを分離し、既存Design草案の復元状態が混ざらない実画面再走にした。ソース起動とWindows配布版（WebView2 158.0.4370.45）の双方で成功し、GUI例外は0件。

`sample-d.dna`は1,000 nt・線状・4注釈としてProjectとLibraryに登録され、同じSequencesビューで100.0% identityを確認した。Project取込時に候補キーを「Biopython SnapGene fixture」と明示し、Library再利用とDesignも同じ候補に結び付けた。配列・トポロジー・注釈・元ファイルバイト・SHA-256の保持を確認し、同じ`.ail`を開き直しても2件の登録内容を保持した。Library配列を基に原配列200番目と201番目の間へAを挿入してDesignし、Feature A `[50–150]` は維持、Feature B `[500–700]`・Feature C `[701–720]`・SampleFeatureD `[721–740]` はそれぞれ1塩基下流へ移動した後、同じ候補に意図・Library base SHA付きでProject保存した。出力FASTAは全1,001塩基で設計配列と一致し、SHA-256は`bb452a5049328b609682408469b5e14c84835ae72fa433dd8690a77574984156`。この入力にはCDS注釈がなく、翻訳・読み枠検証は不可と画面に明示されるため、翻訳妥当性は主張しない。既存の合成CDSシナリオではAC-16の翻訳警告とFASTA出力を別途再走した。

境界入力`looped_feature.dna`は10 nt・環状のまま保存され、原点をまたぐ注釈位置 `[3–10, 1–2]` をLibrary再開後も保持した。入力ファイルのSHA-256、プロジェクト・再利用後の状態、出力配列のSHA-256は各[ソース再走](docs/evidence/windows/priority-four/library-design-20261203/source/library-replay.json)と[配布版再走](docs/evidence/windows/priority-four/library-design-20261203/package/library-replay.json)に記録した。ソース版の画面証拠は[注釈付きDNA登録](docs/evidence/windows/priority-four/library-design-20261203/source/snapgene-library-annotated-dna.png)、[環状境界](docs/evidence/windows/priority-four/library-design-20261203/source/snapgene-library-circular-boundary.png)、[配列比較](docs/evidence/windows/priority-four/library-design-20261203/source/snapgene-library-project-comparison.png)、[Library再利用](docs/evidence/windows/priority-four/library-design-20261203/source/snapgene-library-reuse.png)、[Design差分](docs/evidence/windows/priority-four/library-design-20261203/source/snapgene-design-difference.png)、[ProjectへのDesign追加](docs/evidence/windows/priority-four/library-design-20261203/source/snapgene-design-added-to-project.png)。配布版にも同名の画面証拠を保存した。

回帰試験は`pytest -q` 112件通過、再走スクリプトはPython構文検査と`git diff --check`を通過した。配布版の再走ではアプリの初回Project読込完了前にタブ操作が先行した失敗が2回あり、テスト側でWebView読込・初期候補表示・タブ状態を待つよう修正した後、同じ入力のソース/配布版GUI再走は通過した。差分欄を自動スクロールする画面撮影を試した一度は、続くファイル保存操作中にテストプロセスがStackOverflowで終了したため、その追加スクロール操作を再走から外した。再発はなく、同じ配布版の後続再走は通過したが、この一度の終了の原因は特定できていない。

この証拠が裏付けるのは公開パーサ入力と既存機能の対象経路であり、全構成要素・全候補でのR-12、全受入条件、製品全体の合格ではない。研究者本人の受入、複数モニター/DPI、AC-23長時間安定性は依頼者の指定どおり未確認として残す。生物活性や設計効果の実験的妥当性も、このパーサ試験では評価しない。

## 2026-12-01 優先順位3 実案件での分離ペイン連動（変更前）

対象はQ5・Q9・Q17・Q19・Q33・Q34、R-08・R-09、AC-17・AC-18、V-09・V-11・V-17。合成2候補ではネイティブSequences/Structures窓、配列残基の同期、3Dカメラ8値の双方向同期、Dock/×、再起動を確認済みだが、実案件の数値・抗体ナンバリング・登録構造を同時に使う検証は未実施。入力はZhang et al. (2021) Fig. 1dの2H2/3C1中和IC₅₀、RCSB 7DK4/7DCC登録配列とmmCIF。操作はSequencesとStructuresを独立OS窓で隣接表示し、Plotsから候補を切り替え、IMGT 58を選択、配列・構造座標を照合し、各ウィンドウから実カメラを動かした後、Dockして保存・再起動する。出力は実ウィンドウ位置/寸法、Plot値・単位、IMGT/配列/author座標、8値カメラ、ウィンドウ再開状態、スクリーンショットとJS例外である。正常例は2H2 IMGT 58 R53 / PDB 7DK4と3C1 IMGT 58 Y53 / PDB 7DCCを往復し、窓間で同じ対象へ同期すること。境界例は3C1配列1の座標未観測、狭いサブウィンドウ、候補切替による構造/カメラ混同、Dockと再起動後の再結合である。測定条件の違いや活性と構造の因果は推定しない。AC-23の長時間負荷試験は対象外。

### 残基クリック同期の変更前実測

公開実データを分離したSequences/Structuresネイティブ窓で左右に配置し、Plotsで3C1を選択、配列53（IMGT 58 Y）をクリックした後、もう一度配列1をクリックした。1回目は主画面・構造が53へ追随したが、2回目はSequencesのviewだけが1となり、主画面とStructuresは53のまま、構造座標もChain A author 53を表示し続けた。3画面のコンポーネントIDは同じ3C1重鎖であった。これは残基1が7DCCに未観測であることを表示する境界条件の失敗であり、配列番号入力の不備ではない。古い共有スナップショットとの差分統合時に、利用者が明示した残基選択が消える可能性を修正対象とする。正常例は53→1→53の各操作が全窓へ同期し、1では未観測座標を表示すること。保存・再起動後の同じ選択と独立窓位置も引き続き検証する。

### 構造再読込の変更前実測

同じ小規模な公開実データGUI再走（候補2件、登録構造7DK4/7DCC、主画面と分離Sequences/Structures）で候補を3C1→2H2→3C1と切り替え、Structuresからカメラを動かした時点でpywebview bridgeが`MemoryError`を報告した。発生箇所は構造座標APIのSQLite行取得と2.8 MBの`display_pdb`を含む応答のJSON化で、カメラ同期検証が完了せず証拠画像も未生成である。試験後のOS実測は空き物理メモリ約2.2 GB、C:空き約1.49 GBであり、資源不足と製品内の再読込増幅のどちらとも断定できない。コード上、Sequences専用の分離窓もモデル選択のたびに表示しない3D座標を取得・描画しようとする。変更後は構造表示を持つ主画面とStructures窓だけが座標を読むことを検証し、AC-23の長時間安定性試験とは区別する。

### ネイティブ窓配置の変更前実測

同じ再走でSequencesとStructuresをWindows作業領域1536×976へ左右配置した。再起動前はSequences `(x=0,y=0,w=768,h=976)`、Structures `(768,0,768,976)`。再起動後はSequences `(52,52,1050,760)`、Structures `(104,104,1050,760)`へ初期カスケード配置され、独立窓の開状態だけが復元し、ユーザーが調整した位置・寸法は失われた。R-09の通常作業条件を満たさないため、プロジェクトごとに窓位置・寸法を保存し、次回起動時に復元する。

## 2026-12-02 優先順位3 公開実データでの分離ペイン連動・復元結果

上記の変更前失敗に対し、同じ公開論文・RCSB 7DK4/7DCCと同じ2H2/3C1測定値で実装を修正し、Windows 11 / WebView2 158.0.4370.45のソース起動と再ビルド配布EXEの両方を実GUIで再走した。Sequencesで明示した残基位置が分離画面の古い表示状態に上書きされる競合を修正し、Sequences専用窓では非表示の構造座標を取得しないようにした。ネイティブ窓の位置・寸法は案件メタデータへ保存し、再起動後に復元する。

Plotの3C1 0.508 µg/mLからIMGT 58 Y（配列53）、7DCC Chain A author 53へ移り、座標未観測の配列位置1も明示されること、2H2 0.025 µg/mLへ切り替えたときIMGT 58 R（配列53）と7DK4 Chain a author 53へ追随することを確認した。分離・主画面間のカメラ8値は双方向に一致し、候補ごとのカメラ状態も候補往復後に復元した。Dock後に4ペインへ戻り、プロジェクト終了・再起動後も選択候補、残基、カメラ、左右の窓位置・寸法（各768×976）が維持された。ソース版・配布版ともGUI再走の結果は成功、JavaScript例外は0件。回帰試験は112件通過し、`build.ps1`でWindows配布物を再構築した。[再走手順](tests/public_detached_panes_replay.py)・[両版の証拠JSONと画面](docs/evidence/windows/priority-three/public-detached-20261202-package/)。

確認したのは当該公開データの通常操作、単一Windows端末の1536×976作業領域、再起動と再結合である。研究者本人の受入、別解像度/DPI・複数モニター、AC-23長時間メモリ安定性は未確認であり、この再走を全製品の合格とは扱わない。

## 2026-12-01 優先順位2 公開実データGUI再走結果

対象はQ1・Q5・Q17・Q19・Q20・Q35、R-08・R-09・R-10、AC-17・AC-24・AC-25、V-09・V-11・V-17。Windows 11のWebView2 158.0.4370.45で、ソース起動と既存配布版の両方を実際に操作し、Plotsで公開論文由来の2H2（0.025 µg/mL）・3C1（0.508 µg/mL）の疑似ウイルス中和IC₅₀、同一単位・測定条件・出典、選択色と候補名を確認した。3C1重鎖のIMGT 58（Y、配列53）と2H2（R、配列53）を比較し、3C1はPDB 7DCCのChain A author residue 53へ対応すること、配列1は座標未観測として表示することを照合した。元論文のFig. 1dを測定出典として開き、同じ値・候補・IMGT選択・残基座標を保存後に再起動して再確認した。

入力はZhang et al., *Nature Communications* 12:264 (2021), Fig. 1dとRCSB PDB 7DK4・7DCCの登録配列・座標。取得したmmCIFのSHA-256は7DK4 `764a3dc4687020a933a1d0f359986234f1211bc601b63c4dfeed85ad3a23638a`、7DCC `c6ec0d3b5d7fd99869843cc690dd58a713f80fb7341f9867d14c2ebcece2e568`。測定条件はSARS-CoV-2 spike MLV pseudovirus、HEK 293T-hACE2、luciferase at 48 h。反復数・誤差・個別ウェル値は原文からこのIC₅₀の属性として確定できないため補わず、両値を個別読取値として扱った。成果物はPlot PNG 1920×1200、構造PNG 1598×794、PDB登録配列と一致する3C1重鎖FASTA 222 aa。ソース版・配布版とも画面操作・書き出し・再起動後の再開に成功し、WebView例外0件。[再走スクリプト](tests/public_measurement_structure_replay.py)、[証拠JSON](docs/evidence/windows/priority-two/public-measurement-20261201/workflow.json)、[測定と配列差・構造残基](docs/evidence/windows/priority-two/public-measurement-20261201/source/sequence-difference-structure-residue.png)、[未観測残基](docs/evidence/windows/priority-two/public-measurement-20261201/source/unobserved-3c1-residue.png)、[再開後](docs/evidence/windows/priority-two/public-measurement-20261201/source/workspace-after-restart.png)。

この再走は公開中和データを用いた一つの研究ワークフローの証拠であり、研究者本人の受入、開発性・発現・凝集の実験条件を要するAC-06・AC-07・AC-08、または全要求に対する製品合格とは扱わない。AC-23長時間メモリ安定性は依頼者の指定どおり未確認範囲として残す。大規模負荷試験は実施していない。

## 2026-12-01 優先順位2 公開測定値から配列・構造・Plotへの実データ再走（変更前）

対象はQ1・Q5・Q17・Q19・Q20・Q35、R-08・R-09・R-10、AC-17・AC-24・AC-25、V-09・V-11・V-17。公開査読論文に同一条件で掲載されたマウス抗体2H2・3C1のSARS-CoV-2疑似ウイルス中和IC₅₀（各0.025、0.508 µg/mL）をPlotsで選び、実験構造由来のFab配列の可変領域差、同じ残基の構造座標、元のPlotsへ往復する。入力はZhang et al. (2021) Fig. 1dの出典付き測定値、RCSB PDB 7DK4（2H2）・7DCC（3C1）のmmCIF、各構造に登録された重鎖・軽鎖配列。測定条件は論文記載のMLV SARS-CoV-2 spike pseudovirus、HEK 293T-hACE2、luciferase 48 hとし、独立測定値・n・誤差を補作しない。正常例はPlot上の候補選択から同じ候補の重鎖を開き、IMGT番号付きの配列差を選択し、登録配列位置・author chain/residue・測定値を確認して保存・再開すること。境界例はPDBで座標未観測の残基が構造座標なしと表示されること、定常領域を含む全長抗体鎖の多重最適アラインメントが座標転送を無効にすること。座標・配列を切り詰めたり対応を推定せず、製品のIMGT可変領域比較を用いる。AC-06/07/08の各実験シナリオそのものを満たすとは判定しない。AC-23の長時間負荷試験は追加しない。変更前に、同一論文が両IC₅₀と同一疑似ウイルス条件を記載し、対応する実験Fab構造がPDB登録済みであることを一次資料で確認した。全長重鎖の通常ペアワイズ比較は多重最適となるため、変数領域を特定せずに使わない。

## 2026-12-01 AC-23の構造切替・ズーム長時間負荷

変更前に対象と操作を記録する。Q35、R-42、AC-23、V-11・V-16。構造ペインで大きめの座標モデルを切り替え、実際のホイール操作で拡大縮小を反復し、切替時間・JavaScriptヒープ（WebViewが公開する場合）・アプリ/WebViewプロセス群のPrivate BytesとWorking Set・取得可能なGPUメモリカウンター・WebGLコンテキスト状態を記録する。入力は実験値を含まない、明示的な合成配列と合成PDB座標2件。出力は操作ごとの時間と一定間隔の資源サンプル、画面キャプチャ、例外/コンテキスト喪失件数である。正常例は2構造を連続切替しながらズームし、モデル数・描画キャンバス数を増殖させず、操作可能な状態を維持すること。境界例は未観察の構造への初回切替、座標のない構成要素、欠損または非対応のGPU/JavaScriptメモリカウンター、WebGLコンテキスト喪失である。性能・メモリについて要求書に数値閾値はないため、測定条件と推移を報告し、短い合成再走だけで長期的な研究者利用を合格と断定しない。現行実装にはモデル/表面のクリアと切替チケットがあるが、長時間のソース版・配布版 GUI 実測は未実施。

Windows 11・Python 3.12.10・WebView2 158.0.4370.45で、合成400残基・2,000原子の構造を2件作り、それぞれ50往復（切替100回・実ホイールズーム100回）した。ソース版は切替中央値/p95 93.7/117.4 ms、ズーム37.6/49.7 ms。配布版は87.3/123.5 ms、37.1/46.8 ms。両版ともWebView例外0、WebGL喪失0、Canvas 1、モデル1、scene child 1、Renderer geometry 2・texture 0、Canvasイベントリスナー7個を11測定点で維持し、座標なし構成要素への移動と復帰も成功。WDDMのプロセスGPUカウンター（共有+専用）はソース版約96→89 MiB、配布版約99→90 MiBで増加しなかった。JSヒープは通常計測で変動し、診断用CDP強制GC後にソース版約161→17.7 MiB、配布版約75.9→17.5 MiBへ減少した。一方、アプリ/WebViewプロセス群のPrivate Bytesは起動後に約1.1 GiBまで増え、後半50サイクルの傾きもソース版+2.88 MB/サイクル、配布版+1.54 MB/サイクルだった。手動GC後にはソース版約574 MiB、配布版約822 MiBまで下がったが、これは通常操作での解放を証明しない。有限の短時間試験とGC介入だけでは長時間のメモリ上限を断定できないため、AC-23は未合格のまま継続する。現時点で明確なオブジェクト/リスナー/WebGL資源の増殖は見えず、プロセス私有メモリの推移原因と数百〜数千回・長時間の実端末評価は未解決。証拠: [ソース計測](docs/evidence/windows/priority-three/structure-stress-20261201/source/structure-stress.json)、[配布計測](docs/evidence/windows/priority-three/structure-stress-20261201/package/structure-stress.json)、[ソース画面](docs/evidence/windows/priority-three/structure-stress-20261201/source/after-fit.png)、[配布画面](docs/evidence/windows/priority-three/structure-stress-20261201/package/after-fit.png)。完全回帰試験は110件通過。試験手順は[structure_stress_replay.py](tests/structure_stress_replay.py)。確認対象の配布EXE SHA-256: `f8a980ab4d1dcae3518b23d259349784b084117533d2b9582d15bc3283f2b384`。

追加変更前記録: Q20〜Q23、R-20・R-42、AC-23、V-11。操作は同じ構造を表示し、同じ位置でホイールを1ノッチ内側・外側へ連続入力すること。入力は座標を明示した合成400残基構造、出力は各入力後の3Dmolの8成分表示カメラである。正常例は同じ大きさの反対方向入力で元の倍率・中心へ戻り、構造切替後も各モデルのカメラを保つこと。境界例はズーム上下限、Ctrl反転、未観察構造での初回表示である。変更前の実測ではz値が −11.149 → −45.393 → +16.888となり、同じ構造で一度ずつ反対向きへ操作したのに+28.037ずれた。3Dmol.js 3.0.0の旧ホイール式はwheelDeltaの正負で分母が異なり、反復ズームに一方向の偏りを生む。座標・科学計算は変更せず、依存ライブラリのズーム式のみを局所修正し、元のBSD-3-Clause表示とライセンス同梱を維持して同じ実画面操作を再走する。

3Dmol.js 3.0.0のwheelDelta式を、±120単位に対して倍率1.25とその逆数を使う対数スケーリングへ局所修正した。ソース版と再ビルド配布版で各構造の内→外ホイール対を実GUI操作し、8値カメラは測定精度内で元へ復帰。さらに各版50サイクル・100構造切替・100ズームの前後でも両構造の全8値カメラ差は0、Canvas 1、モデル1、scene child 1、Renderer geometry 2・texture 0、Canvasイベントリスナー7固定、WebGLコンテキスト喪失/ページ例外0。ソース版の切替中央値/p95 83.8/115.1 ms、ズーム35.4/48.5 ms、配布版84.0/123.5 ms、36.3/49.9 ms。ズーム後の実画面は前の倍率へ戻り、座標なし構成要素からも復帰した。WDDM共有+専用GPU使用量は各版で概ね90 MiB前後に留まった。

この追試でもプロセス群Private Bytesは約1.1 GiBに達した。後半の傾きはソース版+3.21 MB/サイクル、配布版+2.98 MB/サイクルと正で、サンプル幅はそれぞれ約121/137 MiB。終点でのCDP強制GC後はJSヒープがソース版約140→17.7 MiB、配布版約199→17.5 MiBに下がり、プロセス群Private Bytesも約829/826 MiBへ低下した。ジオメトリ数・DOMリスナー数・WDDMカウンターの増殖は検出しなかったが、50サイクルの計測とGC後の減少だけでは自然な長時間利用でプロセス資源が上限へ収束すると確認できない。よってズームの対称性は解消、AC-23の長時間メモリ受入は引き続き未合格とする。

修正版を `build.ps1` で再構築し、配布フォルダとWindows ZIPの全1,107ファイル・86,617,132 bytesを個別SHA-256で照合して不一致0件。EXE SHA-256は`f8a980ab4d1dcae3518b23d259349784b084117533d2b9582d15bc3283f2b384`、ZIP SHA-256は`88012705e50242feb963f321a01a3741b1ab5a7bbb2edc757652adcd2bae4f55`。[配布検査](docs/evidence/windows/priority-three/structure-stress-20261201/package/bundle-integrity.json)。試験スクリプトを[structure_stress_replay.py](tests/structure_stress_replay.py)、ライセンス/局所修正の記録を[THIRD_PARTY.md](THIRD_PARTY.md)に記載した。完全回帰試験110件、Pythonコンパイル、Node構文、`git diff --check`を通過。実験値のない合成構造での確認であり、数百〜数千回の反復、数時間の長時間使用、実案件・研究者による評価は未実施。

## 2026-12-01 抗体表の値範囲から定量比較へ

変更前の対象と操作を記録する。Q5-1・Q17・Q19・Q20・Q35、R-08、AC-03・AC-17・AC-18、V-09・V-11・V-17。抗体表の指標列・値セル・複数セル範囲を選び、選択した比較対象だけをPlotsに反映する。入力は並べ替え/絞り込み後に画面上で見える候補IDと、明示的に表示した出典付き測定系列。出力は表で選択した候補・指標、Plots上の同一候補の数値と、選択/絞込状態の保存値である。正常例は1列の候補範囲をプロットし、2指標×複数候補の範囲では候補単位で対を作って比較すること。境界例はゼロ値と欠測、重複・複数値、ソート済み順序、表のテキスト絞込、未登録値を含む範囲であり、欠測をゼロや推定値に置き換えず曖昧なペアを相関へ混ぜない。

実装では、抗体表の値セルをマウスドラッグ・Shift+クリック・矢印キーで選択し、1指標なら候補別値、2指標なら候補IDで対にした値をPlotsへ送る。フィルタ解除で全候補を再表示し、測定値が欠測または複数で一意に決まらない候補は表に残したまま統計から除外する。初回ドラッグ中に選択バーが表示されて行位置をずらすGUI不具合を再走で発見し、ポインター操作が終わるまで表示状態を固定して修正した。保存後のプロセス再起動、ソート順、ゼロ保持、欠測/複数値の除外、820×600でのPlots幅278 px、WebView例外0件を合成プロジェクトで照合。`pytest -q` 110件、Node構文、Pythonコンパイル、`git diff --check`を通過し、Windows配布物も再構築してGUI再走した。Windows ZIPは1,107項目・86,616,827 bytes、展開全項目が配布フォルダとSHA-256一致。ZIP SHA-256は`3a662e4d73ebc8b7eba63a088480d0c212bee82a41a1776d0170e62cbc8c673f`。[配布物検査](docs/evidence/windows/priority-three/matrix-selection-20261201/bundle-integrity.json)。証拠: [ソースGUI再走](docs/evidence/windows/priority-three/matrix-selection-20261201/source/workspace-replay.json)、[配布GUI再走](docs/evidence/windows/priority-three/matrix-selection-20261201/package/workspace-replay.json)、[1指標範囲](docs/evidence/windows/priority-three/matrix-selection-20261201/package/single-metric-selection.png)、[2指標比較](docs/evidence/windows/priority-three/matrix-selection-20261201/package/two-metric-selection.png)、[全候補と曖昧値除外](docs/evidence/windows/priority-three/matrix-selection-20261201/package/all-candidates-with-ambiguous-pair.png)。合成値のGUI/計算証拠であり、実研究者による受入とR-08の他選択経路は引き続き未検証。

## 2026-12-01 AC-17のプロジェクト再開総合確認

変更前の対象と操作を記録する。Q9・Q17・Q34、R-08〜10、AC-17・AC-18、V-09・V-11・V-17。抗体データ・配列/残基選択・定量比較対象・プロット軸・構造形式/カメラ・レイアウト・ノートを同一プロジェクトに保存し、終了/再起動後に戻す。Bookmarkは観察状態を保存して既定のノートを変えず、Undo/Redoは配列編集にのみ適用する。入力は座標・配列・測定値を明示した合成Project、出力は各保存状態と、UIで再開した結果である。正常例は候補点選択後にBookmarkを戻して以前の対象・カメラ・軸を復元し、プロジェクト再開後もレイアウトとノートを保つこと。境界例は座標のない候補への切替、Bookmarkが現在のノートを巻き戻さないこと、欠測/複数値の比較除外、分離窓の×/Dockと再起動である。変更前にAC-17要素はworkspace・pane・Bookmarkの別々の合成GUI再走で確認済みだが、一つのプロジェクトでの連続した保存/復元検査は未実施と確認した。

同一の合成Projectで統合再走した。例ペプチド位置2、Cartoon、実操作で変更した3Dカメラ、2候補×2指標比較、ダークテーマ、4ペイン幅、Plots非表示、ノートを保存し、別候補（座標なし）へ移動してからBookmarkで元の残基・構造・カメラ・プロットを戻し、ノートが維持されることを確認した。アプリ再起動後はデータ3候補、選択候補/指標範囲、軸、構造形式/8値カメラ、レイアウト、テーマ、ノート、Bookmark一覧をソース版・配布版のWebView2 158.0.4370.45で再確認。別窓の追加再走ではSequences/Structuresのネイティブ窓、相互選択、残基10/10Aの8原子対応、カメラ8値同期、820×600窓、座標なし、Dock・×、終了/再起動後の復元を両版で確認し、JavaScript例外0件。証拠: [ソース統合再開](docs/evidence/windows/priority-three/ac17-resume-20261201/source/workspace-replay.json)、[配布統合再開](docs/evidence/windows/priority-three/ac17-resume-20261201/package/workspace-replay.json)、[配布再開画面](docs/evidence/windows/priority-three/ac17-resume-20261201/package/matrix-selection-restored.png)、[ソース分離窓](docs/evidence/windows/priority-three/ac17-resume-20261201/source/panes/pane-replay.json)、[配布分離窓](docs/evidence/windows/priority-three/ac17-resume-20261201/package/panes/pane-replay.json)。合成プロジェクトでの受入証拠であり、実案件と研究者本人の評価、DPI/複数モニター、長時間3D負荷は未確認。

## 2026-12-01 Design編集のRedoと再開

Q6・Q15・Q34、R-09・R-36、AC-16・AC-17、V-09・V-12。Designで利用者が明示した配列編集をUndo/Redoし、再計算結果・変更台帳・プロジェクト内の未確定Draftを同期して保存する。入力は配列原本、注釈、変更操作列、利用者が指定した編集理由・Library出典。出力はUndo/Redo後の配列と翻訳QC、対応する操作台帳、保存可能なDraft状態である。正常例はAA置換とCDS付きDNA編集をUndoして原本へ戻し、Redoで同じ配列・翻訳・変更台帳を復元すること。境界例はUndo後の新編集でRedo分岐を破棄する、無効編集で履歴を変えない、Projectへ登録した配列をUndo/Redoから変更しない、DraftとRedo履歴を終了・再起動後に復元することである。観察Bookmarkは編集履歴へ含めない。

`design_ui.js`にRedo履歴をDraftへ保存し、Undo後に最後の操作を再適用する機能を実装した。無効範囲の利用者向けエラーも修正した。`pytest -q` 109件、Node構文検査、Pythonコンパイル、差分空白検査を通過。2026-12-01にソース版とWindows配布版の実GUI再走を完了し、AA/DNAのUndo/Redo、編集分岐破棄、無効編集後のRedo維持、確定済み配列の不変、プロセス再起動後のDraft/Redo復元を照合した。再起動後の`A→F`を実画面で適用し、JavaScriptエラー0件。証拠: [ソース版](docs/evidence/windows/priority-three/undo-redo-20261201/source/library-replay.json)、[配布版](docs/evidence/windows/priority-three/undo-redo-20261201/package/library-replay.json)、[配布版再開後](docs/evidence/windows/priority-three/undo-redo-20261201/package/redo-after-restart.png)。合成配列での設計操作の証拠であり、Bookmark、R-09全体、実研究者受入は未検証。

## 2026-12-01 DNA範囲からコドン・構造への正確な移動

Q1・Q2・Q5・Q15・Q17・Q19・Q20・Q33・Q35、R-08、AC-03・AC-17、V-09・V-11・V-17。DNA上の選択塩基をCDS注釈・フレーム・鎖方向でコドンと翻訳残基に写し、同一候補内に完全一致するAA構成要素がある場合だけその範囲へ移動する。正常例は逆鎖の分割CDSでコドン2の一部を選び、対応タンパク質と構造へ移ること。境界例はイントロンをまたぐ連続DNA範囲、開始フレームより前、終止コドンのみ、未検証CDS、完全一致AAがない場合、成熟ペプチドの位置オフセットである。入力は出典検証済みCDSと既存の完全一致検索、出力は選択DNA区間、区間内の翻訳コドン/残基、元配列へ戻れる観察状態である。出典のない切断、配列、構造対応は推定しない。

実装前に既存の`codon_positions`・`residue_at`が個々の塩基とコドンを対応付ける一方、マウスで選んだDNA範囲の翻訳残基を集合で返す処理はなく、DNA選択をAA構造へ移す直接操作もないことを確認した。注釈済み座標と完全一致するAAだけを接続先とし、範囲に含まれるイントロン・非CDS塩基は翻訳位置に含めず、数を明示する。

`coding_range_context`を追加し、元DNA上の包含範囲をCDSの注釈順・鎖方向・フレームに沿ってコドンへ写す。12 bpの合成環状配列では範囲1–12に開始・第2コドン・終止コドンが含まれ、翻訳残基1–2、分割CDS外3塩基を表示した。範囲8–9は逆鎖の第2コドン[9,8,4]の一部[9,8]として表示し、1塩基の不足を破線で区別する。対応する同一候補内の完全一致Peptide 1–2へ移ると、構造座標は著者残基10と10Aの8原子を選び、構造範囲を1–2と表示した。「Go to source DNA selection」で元の塩基範囲と選択位置へ戻る。

ソース版とWindows配布版のWebView2 158.0.4370.45で実GUI操作・保存・アプリ再起動後のDNA範囲8–9/位置9の復元を確認し、JavaScript例外は0件。[ソース再走](docs/evidence/windows/priority-three/source/dna-range-restart-replay-20261201/desktop.json)・[配布版再走](docs/evidence/windows/priority-three/package/dna-range-restart-replay-20261201/desktop.json)・[DNA範囲の画面](docs/evidence/windows/priority-three/package/dna-range-restart-replay-20261201/dna-range-codons.png)・[構造対応の画面](docs/evidence/windows/priority-three/package/dna-range-restart-replay-20261201/dna-range-mapped-structure.png)。Windows ZIPは1,107項目、35,966,760 bytes、全項目の展開検査に成功し、SHA-256は`fe552ebfd8f29943cba62c457c15d0207fec9de6550285b9ff0f3862d08ba518`。[配布物検査](docs/evidence/windows/priority-three/package/dna-range-restart-replay-20261201/bundle-integrity.json)。全回帰は109件通過、`node --check`、`py_compile`、`git diff --check`も成功。

この証拠は合成入力でのDNA→翻訳配列→構造の一つの連動経路を閉じたもの。R-08の他経路（全候補・プロット・番号付け・分離ペインを含む）、全受入条件、実研究者による実データ評価は未完了であり、製品全体の完了とは扱わない。

## 2026-12-01 一時領域整理後の再開と配列範囲選択

依頼者がExplorerでTemp内のEBWebViewプロファイル519件を完全削除し、検索0件、C:空き3.81 GBと報告した。再開時実測は4,047,273,984 bytes空き、古い`tmp########/EBWebView`は0件。配布ビルドと実GUI試験後は2,957,103,104 bytes、今回の回帰確認後は2,925,559,712 bytes空きで、古い形式の残留は引き続き0件。以前の異常終了試験が残した専用プロファイルは1件・1,370,280 bytesのままなので削除していない。最新の配布版正常終了試験は終了コード0で、新しい一時プロファイルが削除された。[配布版の終了試験](docs/evidence/windows/priority-two/package/current/webview-profile-cleanup-20261201.json)

Q5・Q17・Q19・Q20・Q33・Q35、R-08〜09、AC-17〜18、V-11・V-17。配列上の範囲を実マウスで選び、同じ構成要素の配列・構造・位置依存Propertiesと分離ウィンドウへ連動し、案件を閉じて再開した後も選択を復元する。入力は`tests/panes_replay.py`の合成2候補・対応座標、出力は包含端を明示する配列範囲、選択位置、構造上の対応残基、保存状態である。正常例は位置1→2のドラッグ、境界例は逆向き2→1、単一残基クリックでの解除、座標のない構成要素で偽の対応を表示しないことである。変更前にR-08のマウス範囲選択が未実装と確認した。`docs/design/DESIGN_SPEC.ja.md`と`docs/SCIENTIFIC_UX.md`に従いActive positionと範囲を別状態として、保存・配列/構造/Property trackの描画へ実装した。ソース版・配布版とも実GUI再走に成功。範囲1–2は座標著者残基10、10Aの計8原子に対応し、双方向ドラッグ、Properties hydropathy track、分離窓同期、座標なし、案件再開を照合した。[ソース再走](docs/evidence/windows/priority-three/source/current/pane-replay.json)・[配布版再走](docs/evidence/windows/priority-three/package/range-replay-20261201/pane-replay.json)・[配布Structures画面](docs/evidence/windows/priority-three/package/range-replay-20261201/detached-structures-native-820x600.png)。合成座標であり、研究者本人の科学的評価は別途必要。

優先順位2は、現行配布版で4ペインの暗色・明色・狭幅・最大化/復帰、300候補・3,900測定行の選択応答、664件の参照分布の条件扱い・Excel/PNG出力と再開、正常終了、ZIP内1,107ファイルのハッシュ一致を確認した。比較応答の単回測定は約102 msで、性能保証値ではない。[4ペイン再走](docs/evidence/windows/priority-two/package/current/workspace-package-20261201/workspace-replay.json)・[参照GUI再走](docs/evidence/windows/priority-two/package/current/reference-package-20261201/reference-replay.json)・[300候補比較](docs/evidence/windows/priority-two/package/current/comparison-load-20261201.json)・[ZIP照合](docs/evidence/windows/priority-two/package/current/bundle-integrity-20261201.json)。全体回帰は107件通過。実研究者の評価と製品全体の科学的受入条件は未完了。

## 2026-12-01 優先順位2の選択応答再走

Q35、R-08・R-41・R-42・R-44、AC-19・AC-20、V-16・V-17。300候補・3,900測定行の実GUI比較中に表示候補を連続選択し、最終候補・一覧ハイライト・300点図・相関結果の一致を確認する。入力は合成値、出力はWebView2の操作時刻と選択状態。正常例は比較中に2候補を選び最後の候補だけが残ること。境界例は比較前に候補を絞り込むこと、候補変更より古い応答が遅れて戻ること。再開時に選択表示が消える不具合を再現し、保存した状態通知を送信元自身にも配信すると、その送信中に行った新しい選択が古い状態で上書きされることを確認した。save_viewによる連動通知は他のウィンドウに送り、送信元の画面状態はローカル操作に保つ。GUI再走の同条件を合否判定とし、連続変更後の一覧・配列・図・再開値を照合する。

Q12・Q35、R-43、AC-22、V-11。WebView2のプロファイルは試験ごとの一時領域に隔離し、正常終了と強制終了の後に削除できることを確認する。入力は合成案件、出力はWebView2プロセスと一時フォルダー。正常例はGUI再走後にEBWebViewデータが残らないこと。境界例はテスト中の子プロセス終了、起動失敗、複数ネイティブウィンドウである。再開時にTemp直下の516個・約3.86 GBのEBWebView付きtmpディレクトリを確認した。pywebviewの非公開モードが生成する一時プロファイルはGUIテストが起動プロセスを強制終了すると親ディレクトリの削除処理を通らず蓄積する。テスト親が専用保存先を渡し、全WebView終了後にそのフォルダーを片づける。通常アプリは終了時に非公開プロファイルを片づける。

Q8・Q35、R-34、AC-24、V-17。参照分布から候補を選び、PNG・Excelを保存する操作では、成果物の作成と成功表示の両方を確認する。入力は参照664件と合成候補、出力は選択中の候補・出力ファイル・画面状態。正常例は選択後に図とExcelを保存し、成功状態が表示されること。境界例は保存開始前の遅延選択処理が保存完了後に表示を消すことである。Excelが保存済みでも完了表示が空になる競合を再現したため、非同期選択処理による状態消去は、開始後に表示された新しい操作結果を上書きしない。

ソース版で同じ変更後のGUIを再走した。300候補・3,900測定行の比較は Bench 001→Bench 002 の連続選択で一覧・配列識別・300点図・相関・保存状態がBench 002に一致し、送信元への共有通知は0件だった。単回のローカル測定は選択31.2/45.2 ms、比較応答154.3 ms。[比較再走](docs/evidence/windows/priority-two/source/comparison-load.json)。参照比較は664構成員、条件不一致の既定除外と明示上書き、図からExample C選択、Excel・PNG出力、再起動後の再開を確認した。操作成功表示も保持された。[参照GUI再走](docs/evidence/windows/priority-two/source/reference-clean/reference-replay.json)と[出力フォルダー](docs/evidence/windows/priority-two/source/reference-clean/)。候補値は合成例であり、単回の計時を性能保証とは扱わない。

4ペインはソース版で暗色・明色・狭幅を再撮影し、参照図も目視した。[4ペイン画面](docs/evidence/windows/priority-two/source/workspace-dark-plasmid.png)・[明色](docs/evidence/windows/priority-two/source/workspace-light.png)・[狭幅](docs/evidence/windows/priority-two/source/workspace-narrow.png)。回帰試験は107件通過し、`git diff --check`も通過した。

この記録時点のC:空きは191,582,208 bytes（約183 MiB）で、検証用ビルドは保留した。後日、依頼者がTemp内EBWebViewの519件を手動削除し、空き3.81 GBを報告したため、配布ビルド・実GUI再走・ZIP照合を再開して成功した（本日の冒頭記録）。

一時プロファイル試験の初回は終了コード1と残留を再現し、WebView2終了直後のファイルロックを仮説として最大3秒のPermissionError再試行を加えた。診断試験時の一時プロファイルは一部Tempに残り、当時の調査では古い`tmp########/EBWebView`が516件・約3.86 GBだった。対象確認後の削除は自動審査で`blocked by policy`となり、こちらからは削除していない。その後、依頼者がExplorerで519件を削除して検索0件と報告し、再開後の実測でも古い形式の残留は0件。現行配布版の正常終了は終了コード0で、新しい専用プロファイルが削除された。[現在の実測](docs/evidence/windows/priority-two/package/current/webview-profile-cleanup-20261201.json)。Tempに残る1件・1,370,280 bytesの専用プロファイルは以前の異常終了試験由来であり、削除していない。優先順位2の画面・出力・保存・再開の定義済みGUI確認は合格。実研究者評価と全製品の科学的受入条件は未完了。

## 4ペインの判読性と参照分布

Q5・Q17・Q27〜30・Q38・Q43、R-07〜08・R-13・R-17・R-25・R-27・R-32・R-34・R-41、AC-06・AC-08〜10・AC-24、V-09〜11・V-17。先に4ペインで対象と単位が読める状態を確認し、次に一つの指標を参照分布と比較する。入力は元座標のある登録構造・配列、案件内の候補指標、出典・版・対象集団・条件と構成員を記述したローカル参照ファイル。出力は選択した指標名と単位、参照の件数と候補印、元行・出所・保存したハッシュである。正常例は同じ条件の既知値、ゼロ、構造の挿入番号と820×600での表示。境界例は単位・条件・対象領域が異なる参照、未記録の値、候補の複数観測、同じ版名の更新、旧案件と再開。参照各点を案件候補や測定値として加算しない。利用者の順序指定に従い、この操作の受入を確かめてから独立ウィンドウと拡張画面に着手する。

## 優先順位3：ネイティブ分離ペインと連動

対象はQ5・Q9・Q17・Q19・Q33・Q34、R-08〜09、AC-17〜18、V-09・V-11・V-17。操作はSequences、Structures等のペインをOSネイティブの独立ウィンドウにも開き、ウィンドウ間で同じ案件の候補・残基・表示構造・カメラを連動させ、個別に閉じて再開する。元の4ペインを残した複製表示とする。入力は合成受入案件の登録配列・構造・候補と保存済み観察状態。出力は対象ペインだけを表示する独立ウィンドウ、同期した選択・カメラ、再開可能なウィンドウ配置である。正常例はSequence側で候補と残基を選び、Structures側で構造・カメラを動かして双方の表示を照合する。境界例は狭幅、構造なし、複数ペイン同時表示、ウィンドウの×とDock、プロジェクト切替、アプリ再起動後の復元、ウィンドウ間の連続入力である。ローカル画面間の状態同期を単一のブリッジ経由で扱い、表示状態の通知ループと古い構造結果の混入を防ぐ。

## 優先順位4：Libraryからの比較・再利用とDesign

対象はQ2・Q6・Q15・Q26・Q27、R-12〜14・R-36、AC-05・AC-11・AC-16〜17、V-07・V-09・V-12・V-13・V-15。操作はProjectとは独立した`.ail` Libraryを作成・開閉し、配列を含む構成要素を自由な種類名で登録・検索・編集し、現行SequenceビューでProjectの選択要素と比較すること。選択要素をDesignへ採用するときは、採用先候補を明示し、Library元データと出典を再現可能に保存する。通常例は合成入力由来SPのAA比較、DNAプラスミドの配列・注釈保持、Libraryの項目をProject候補へ明示的に追加して再開する操作。境界例は空Library、不正配列、同名・同配列、AA/DNA異種比較、最適アラインメントが複数、採用先未選択、同一コンポーネント名、原本ファイルなしである。結果は端末内の独立SQLite Library、由来ファイルのバイト列とSHA-256、既存ビューの配列比較、採用履歴である。配列変更は元との差・意図・取消・出力を確認できるようにし、根拠未確定の最適化値や切断位置を作らない。Designは別ライセンス候補だが認証方式は未決定のため、機能境界を保ち、ライセンス実装の事実は作らない。

## 2026-11-30 Design操作の実装判断

Q6・Q15・Q26、R-12・R-14・R-36、AC-11・AC-16・AC-17、V-07・V-09・V-12・V-13・V-15を対象にする。入力は利用者が明示選択したAA/DNA配列・注釈・Library要素。出力は塩基/残基単位の差、更新済みCDS翻訳、変更理由・意図・原本の識別、Project登録またはFASTA。正常例は一残基置換をプレビュー・再計算・保存して元配列と比較する。境界例は範囲外・同一内容の置換・注釈境界にかかる長さ変更・不完全コドン・終止・内部停止・フレーム変化・重複配列・変更された原本・全編集の取消。操作は適用・Undo・Reset・Export・明示候補への登録とし、Library挿入のID・配列・SHA-256を保存時に照合する。根拠が未確定の配列最適化値・切断位置・ライセンス価格は決定しない。

## 2026-12-01 Designの再現・QC修正

`design_preview`が再計算可能な置換文字列を履歴応答から落としていたため、表示後の再計算、FASTA出力、Project登録が同じ操作列を再生できなかった。操作値を履歴に保持し、置換・挿入・欠失の前後配列と位置を出力する。CDS内の長さ変更は座標が一意に変換できるときに限り注釈を移し、非3の倍数、部分コドン、終止欠落、内部停止を表示する。CDS境界への挿入は既存注釈の外に残ることを明示し、不完全な再翻訳では古い翻訳値を残さない。注釈付きDNAは選択した出力候補のAA配列と完全一致する場合だけ一致を表示し、対応関係を推定しない。Design結果とProject完全一致重複を保存前に示し、検証記録を設計履歴に保持する。Library要素は同型の範囲置換・挿入に使え、原本ID・配列・SHAを再照合する。

2026-12-01の合成GUI再走はWebView2 158.0.4370.45、820×600でソース版・配布版とも成功した。FASTAのAA部品2件とGenBankの注釈付きDNAを`.ail`へ登録し、注釈2件の位置・種類・qualifier、原本ハッシュ、再開を確認した。SPの配列比較は既存Sequencesビューを使い、Projectへ複写しないことを照合した。選択候補への明示採用と原本バイト・由来を確認し、DNAの1塩基置換でCDS `MHMA`・成熟領域`MA`を再翻訳、フレーム・内部停止警告、FASTA `ATGCATATGGCTTAA`を照合した。DesignではLibrary部品の範囲置換・Undo・挿入、FASTA `MGA`、候補への登録、元配列との比較、プロセス再起動後の復元まで実行し、JavaScript例外は0件。出力した11画面のうち、Library注釈、Sequences比較、DNA Design、差分、再起動後の画面を目視した。[ソース再走](docs/evidence/windows/priority-four/library-replay.json)・[配布版再走](docs/evidence/windows/priority-four/package/library-replay.json)・[注釈表示](docs/evidence/windows/priority-four/library-annotated-dna.png)・[配布版注釈](docs/evidence/windows/priority-four/package/library-annotated-dna.png)・[Design差分](docs/evidence/windows/priority-four/design-before-after.png)・[再起動後](docs/evidence/windows/priority-four/package/design-after-restart.png)

回帰試験は106件全件通過。追加のLibrary、Design、desktop連携22件も通過し、Python AST 59ファイル、関連JavaScript構文、`git diff --check`を確認した。Windows配布フォルダは1,107ファイル・86,592,567 bytes、ZIPは35,959,912 bytes。ZIP内資産照合と配布EXEでの同じGUI再走も通過した。PyInstallerは`pycparser.lextab`と`pycparser.yacctab`の非必須hidden import警告を出したが、ビルドと操作再走は成功した。ここでのGUIと配列はすべて合成例である。SnapGene `.dna`からLibraryへの注釈・環状トポロジーを含むGUI再走、別端末での配布、研究者本人による実案件評価は未実施のため、優先順位4と製品全体を完了扱いにしない。Temp作業物の削除は自動審査で `blocked by policy` と拒否され、別手段で削除していない。

## 製品画面のデザイン反映

目標は、一覧で差を見つけ、同じ候補の配列位置と構造、値の出典を手元で照合し、その観察位置に戻れる画面である。デザイン案の非対称4ペイン、短いヘッダ、候補識別色、CDR帯、値の種別、構造内の表示情報を実案件のデータに接続する。候補名だけの一覧では値の差を見つけにくいため、数値列の表示選択、並べ替え、列からプロットへの連動を設ける。特定の比較で面積が足りない場合には、ペインの境界・拡大・表示設定で作業中の観察を保つ。入力は保存済み案件の候補・登録構成要素・明示された測定条件と観測値。出力は同じ対象を示す一覧、図、配列帯、構造表示および復元できるレイアウト。

Q5・Q9・Q17〜20・Q24・Q28・Q33・Q34・Q43、R-07〜09・R-15〜17・R-19〜21・R-24〜27・R-41、AC-02・AC-03・AC-06・AC-08・AC-09・AC-17・AC-18、V-07・V-09〜11・V-17。正常例は測定値で候補を比較して配列・構造を開き、ペインを拡大して戻り、再開する操作。境界例は幅の狭い画面、ダーク表示、欠測とゼロ、条件・単位違い、代表構造と表示構造の相違、番号付けのない配列および旧案件。デザイン案の合成測定値や合成参照点は納品画面の観測値に使わない。

Q20・Q21・Q23・Q36、R-19〜21・R-24、AC-03・AC-05、V-02・V-09。プラスミドの全体像から、登録位置と原本注釈へ移動する。環状の原点と選択位置を表示し、転写方向が明記された注釈は方向の情報を保持する。完全一致モチーフは現在の登録配列で検索し、環状なら原点をまたぐ一致も求める。正常例は原本注釈の選択と分割コドン、境界例は切り離された注釈区間、不明な鎖方向、重複一致、未注釈の直線配列と0件。

### 観察画面で成立した操作

デザイン案に合わせて左に候補一覧と図、右に配列と構造を配置した。作業に応じて境界を動かし、任意のペインを拡大・非表示にできる。テーマ、表示列、並べ替え、配置は案件ごとに復元する。測定列の候補値は、同じ単位・条件・種別・出典の系列で、比較に使用できる数値が一意にあるときに表示する。合成案件で 0%・12.5%・欠測を区別し、列からプロットを切り替えられることを確認した。測定と参照は文字ラベルを併記し、候補の色と選択枠は図と一覧で対応させた。

配列では候補の実際の番号から連続するCDR・FRを帯にまとめ、帯から元位置へ移動する。合成環状DNAで地図のクリックが元塩基4を指すこと、原点をまたぐモチーフが11・12・1・2・3の5塩基を強調することを確認した。合成蛋白ではモチーフの選択が配列2・著者番号A 10Aに対応した。820×600の検査ではプロットのX・Y選択を同じ行に配置し、ペイン幅に合わせて描画を更新した。

最終Windows ZIPを展開し、ソースのUI資産と英語ガイドの一致、18本の実GUI再走を確認した。新規仮想環境では68件の回帰試験、ビルド、案件・カメラ・代表構造の復元を確認した。300候補・3,900観測行で比較応答262.8 msまでに2回の候補切替が入り、最後に選んだ候補が図に残った。同一端末で別の試験を並行した1回の実測である。[GUIの実測](docs/evidence/windows/workspace.json)・[公開抗体の画面](docs/evidence/windows/workspace-numbered.png)・[小さい画面](docs/evidence/windows/workspace-narrow.png)・[候補切替の実測](docs/evidence/windows/comparison-load.json)・[ZIP照合](docs/evidence/windows/bundle.json)・[クリーンビルド](docs/evidence/windows/clean-workspace-build.json)

当時は820×600の表示で軸名・単位と構造著者番号52Aを読み取れ、参照分布と独立ウィンドウを検証した。Library・Designは2026-12-01に合成GUIでソース版・配布版を再走した（後段の記録と優先順位4の証拠を参照）。Advanced Analytics、AI Integration、実案件での研究者評価は引き続き未確認である。

## 2026-11-30 優先順位3：ネイティブ分離ペインと連動

Q5・Q9・Q17・Q19・Q33・Q34、R-08〜09、AC-17〜18、V-09・V-11・V-17を対象とした。OSネイティブの別ウィンドウにSequencesとStructuresを同時表示し、候補と残基位置、Plotsからの候補選択、3Dカメラの双方向同期を合成受入案件で照合した。カメラは視点・距離・回転など8値すべてを比較した。座標のない構成要素で架空の構造を表示しないこと、Dock、プロジェクト切替、アプリ再起動後のウィンドウ・選択位置・カメラの復元を再生し、JavaScriptエラーはなかった。

Windows 11・WebView2 158.0.4370.45の配布EXEとWindows ZIP展開版で再生した。ZIP版のSequences・Structures・workspaceの画面を目視し、タイトルとペイン内容、820×600のWebViewビューポートで切れや重なりがないことを確認した。これはOSウィンドウ自体を820×600にリサイズした計測ではない。さらに配布EXEを手動起動し、ネイティブタイトルバーの×でSequencesを閉じ、メイン画面への復帰とSQLiteに保存された`poppedPanes=[]`を照合した。プロジェクト切替時の分離画面状態破棄も単体試験に加えた。[ディレクトリ版再生](docs/evidence/windows/priority-three/pane-replay.json)・[ZIP版再生](docs/evidence/windows/priority-three/bundle/pane-replay.json)・[×閉じの実測](docs/evidence/windows/priority-three/native-x-close.json)・[Structures画面](docs/evidence/windows/priority-three/bundle/detached-structures-820x600.png)・[Sequences画面](docs/evidence/windows/priority-three/bundle/detached-sequences.png)。回帰試験84件、Windows EXE/ZIPビルドが合格した。

この2026-11-30再走時点ではOSウィンドウ自体のリサイズ、マウス範囲選択、複数モニター・DPI差、長時間の3D負荷を未計測としていた。翌日の再走で配列AA範囲の順方向・逆方向選択、位置依存Properties、厳密な残基対応、分離窓同期、再開、および配布版のOSウィンドウ820×600リサイズを確認した（冒頭の2026-12-01記録）。R-08では抗体表セル/範囲からの定量絞込とその他の選択経路、R-09では全状態を含む再開検証、複数モニター・DPI差と長時間の3D負荷が残る。Bookmarkは構造・選択範囲・カメラ・プロジェクトノート保持の実GUI再起動を確認済み（`docs/evidence/overlay.json`）。AC-17/18は合成案件での部分検証であり、製品全体の受入は未完了。

## 2026-11-30 公開参照分布の実装・実測

Q1・Q3・Q5・Q7・Q27・Q28・Q33・Q35、R-13・R-17・R-27・R-32・R-34、AC-10・AC-17・AC-19・AC-22・AC-24、V-03・V-04・V-12・V-16・V-17を対象とした。公開補足表を確認し、Thera-SAbDab 2023-01-25スナップショットからの臨床段階Fv 664件、κ 576件・λ 88件、全5指標に欠測なしを再読した。対象は完全可変領域を持ちPhase II以上へ進んだプール集団であり、上市・承認済みだけに限定しない。元Excelはリポジトリに入れず、元データと変換後パッケージのSHA-256を[根拠票](docs/evidence/tap2-reference-source.json)に記録した。`tools/build_tap_reference.py`を同じ元ファイルに実行して生成パッケージのSHA-256が一致することを確認した。

参照データは案件SQLiteの外、端末内ハッシュ別ライブラリに保存する。案件にはハッシュ＋分布IDだけを表示状態として保存し、上書き更新後も旧版を再解決できる。単位・値種別・領域が同一の系列だけを候補にし、条件違いは既定除外する。操作で例外を明示した場合はプロットとExcelに残す。ゼロを保持し、候補の値が欠測または複数なら除外理由を記録する。出典詳細には公開構成員、元行・入力ファイルのSHA-256を含める。壊れた端末内参照は警告欄に隔離し、案件起動は継続する。

 Windows 11・WebView2 158.0.4370.45の配布EXEで、ネイティブ選択画面から参照登録、664件分布、条件例外の切替、点からExample Cへの選択、664構成員の詳細、Excel・PNG保存、アプリ終了後の選択再開まで実操作した。付属の合成候補値は受入テスト用で、実研究値ではない。PNGの目視で出典文の折返しと候補名を確認した。今回の再走で参照分布初期表示242.5 ms、条件不一致の除外更新61.9 ms、明示追加後の図更新81.4 msを記録した。各値は単回のローカル実測であり、性能保証値ではない。[参照比較実測と出力](docs/evidence/windows/reference-distribution/reference-replay.json)・[元データ照合](docs/evidence/tap2-reference-source.json)

同じ配布EXEで820×600にし、1IGT実験構造のChain B・著者52A・配列53を配列と構造ペイン間で照合した。[4ペイン狭幅実測](docs/evidence/windows/priority-one/workspace.json)・[公開構造の狭幅実測](docs/evidence/windows/priority-one/public-structure.json)。全78回帰試験、Windowsビルド、参照GUI再走が合格した。

残るのは実案件の候補値と測定条件による研究者評価、TAP/SAPの計算アルゴリズム自体の独立再現、承認済みだけの別コホート、Libraryとの比較・再利用である。公開参照表を読み込めたことをTAPの科学計算を再現したこととは扱わない。

以下の旧要件IDは当時の記録との対応を示す。検証結果は記載した対象・実行環境・操作に限る。

## 2026-11-26 の検証

研究上の問いは、測定点を選んだとき、その値が属する候補と元試料を保ったまま、配列の違いと構造残基を確認できるかである。Q1・Q5・Q8・Q9 を基に、定型ファイル→明示割当→四つのペインで観察→構成配列のFASTAまたは案件保存→再開を検査した。確認済みの範囲は合成試験と下表に記載した実操作。実受領データのプラスミド・成熟鎖・実験試料をまたいだ科学的照合が最大の残課題である。

入力は候補キー、構成配列、測定値・条件・試料キー、座標ファイル。出力は元ファイルを内包したSQLite案件と選択配列のFASTA。配列一致だけで試料や成熟配列を推定しない。正常例は2候補の選択・再起動。境界例は同配列の別候補、修正不能な重複の一括ロールバック、未測定とゼロ、逆鎖、同じ残基番号と挿入コードを持つ水分子。前担当者のWebView2操作報告を[独立確認報告](docs/evidence/independent.ja.md)に転記した。報告では、修正前にHETATM水も選択され、hetflag修正後は水が選択・着色されず、1→2→3→水の順でも残基3の選択が保たれた。AGT不一致は対応できず、FASTAは正確、プロットはB→B、残基・相手・メモは再起動後に復元し、カメラ回転は修正前に復元されなかったとされる。今回の担当はGUI追試をしていない。修正後カメラの確認は別担当camera_replayの作業として扱い、この報告の観察結果には含めない。

構成は Python 3.12、pywebview + WebView2、SQLite、Biopython、openpyxl、ローカルの Plotly・3Dmol。実際の起動・ビルド手順は[英語ガイド](README.md)。[科学UIの判断](docs/SCIENTIFIC_UX.md)、[デスクトップ実行](docs/evidence/desktop.json)、[実画面](docs/evidence/workspace.png)、[Windows配布物の実行](docs/evidence/windows/desktop.json)、[DB計測](docs/evidence/catalog-performance.json)、[前担当者の独立確認報告](docs/evidence/independent.ja.md)を参照。端末上のDB時間と製品全体の起動時間は別に測る。


基本の試験は README.md に記した。Windowsで実行したGUI再走は `.\.venv\Scripts\python.exe tests/desktop_replay.py docs/evidence`。配布物は同じコマンドに `--executable dist/AntibodyInsight/AntibodyInsight.exe` を追加する。カメラは[独立した実操作](docs/evidence/camera-review.ja.md)も参照。

## 要求・受入・技術検証の対応



各IDの原文は同じIDの仕様節・表にある。「実装中」には検証できた部分と残る条件を併記した。コードは antibody_insight/、試験は tests/、実測証拠は docs/evidence/ にある。

| ID | 仕様・根拠 | 状態 | 対象コード・試験・証拠 | 検証結果・残課題 |
|---|---|---|---|---|
| R-01 | 製品の目的（Q1–Q3, Q5, Q13, Q43） | 実装中 | workbench.js・desktop.json | 合成案件の四方向の観察を実行。実案件の受領から納品までを再走する。 |
| R-02 | Visual Inspection（Q2, Q5, Q13, Q15, Q20–Q24） | 実装中 | workspace.png | 同じ座標を選択して配列と構造を確認。研究者本人による評価が必要。 |
| R-03 | 想定利用者・データ規模（Q1–Q4, Q28, Q35） | 実装中 | catalog-performance.json | 5・20・300件で一覧取得を測定。実データと描画負荷を追加する。 |
| R-04 | 受領データの把握（Q1, Q2） | 実装中 | imports.py・test_project.py | 合成.dna、定型Excel、逆鎖CDSを検査。実ファイルの注釈対応とSP切断の照合が必要。 |
| R-05 | 研究課題に応じた探索（Q2, Q4, Q30） | 実装中 | workbench.js | 候補別に個別測定点を選択。SAP等を使う課題は未検証。 |
| R-06 | 配列設計結果の確認と納品（Q2, Q6, Q8, Q15） | 実装中 | design.py・desktop.py・tests/test_design.py・tests/library_replay.py・priority-four/library-design-20261203/source・package/library-replay.json・priority-four/library-design-20261203/source・package/library-replay.json | AA/DNAの置換・挿入・欠失、明示候補、意図、色付き差分履歴、注釈CDS再計算、停止/読み枠警告、重複検出、FASTA、元配列比較を実装。成熟領域欠失とLibrary注釈領域置換の翻訳・FASTA・Project登録をソース/配布GUIで確認。配列設計オプションの科学的条件は未確定。 |
| R-07 | 画面構成（Q5, Q17–Q20, Q39, Q43） | 実装中 | workspace.json・priority-one/workspace-narrow.png・priority-one/public-structure-narrow.png | 配布EXEの820×600で非対称4ペイン、軸・単位、実1IGT構造の著者52Aを確認。Library・Design・AIとの横断が残る。 |
| R-08 | 選択連動（Q5, Q17, Q19, Q20, Q33, Q35） | 実装中 | priority-three/matrix-selection-20261201/source・package/workspace-replay.json・package/range-replay-20261201/pane-replay.json・dna-range-restart-replay-20261201/desktop.json・public-detached-20261202-run6/source・package/pane-replay.json・numbered-region-20261204/summary.json | AA/DNA配列範囲→構造/Properties/Dock、抗体表セル範囲→候補比較に加え、公開2H2/3C1の候補・IMGT 58・7DK4/7DCC座標を独立窓間で同期。新たにIMGT CDR3 96–108の正確な配列範囲を両領域操作から選択し、構造13/13位置、再開・Dock後の一致をソースGUIで確認。全選択経路・配布版での今回の変更・研究者受入は未完了。 |
| R-09 | ウィンドウ管理と観察状態（Q9, Q17, Q34） | 実装中 | priority-three/ac17-resume-20261201/source・package/workspace-replay.json・source・package/panes/pane-replay.json・undo-redo-20261201/package/library-replay.json・public-detached-20261202-run6/source・package/pane-replay.json・numbered-region-20261204/summary.json | 観察状態・カメラ・別窓配置を保存/再開し、公開データで領域96–108の保存、別プロセス復元、Dock後の維持も確認。別ウィンドウの通常操作経路の残りと配布版での今回変更は未確認。複数モニター/DPI、長時間負荷は依頼者指定により対象外。 |
| R-10 | プロジェクト（Q2, Q9, Q10, Q25, Q34） | 実装中 | project.py・desktop.json | 同案件のノートと選択を再起動後に確認。全対象を含む案件での完全復元が残る。 |
| R-11 | 分子構成の汎用性（Q2, Q18, Q19, Q22, Q37） | 実装中 | project.py | 候補ごとの任意数の構成配列を保持。コンストラクト、試料、ADC修飾、複合体の明示モデルが必要。 |
| R-12 | 構成要素の再利用（Q2, Q26, Q27） | 実装中 | library.py・tests/test_library.py・priority-four/library-design-20261203/source・package/library-replay.json・priority-four/library-design-20261203/source・package/library-replay.json | 独立`.ail`、検索、原本バイト/ハッシュ、Project比較・明示再利用、SnapGene `.dna`の登録と、明示した単一Feature領域・元Qualifierの抽出、比較、保存/再開、Design再利用をソース/配布GUIで確認。実研究案件の形式・全構成要素は未確認。 |
| R-13 | 公開参照データと横断比較（Q1, Q7, Q27, Q33, Q35） | 実装中 | references.py・tap2-reference-source.json・reference-replay.json | 公開TAP2の664件×5指標を出典・版・条件・CC BY 4.0付きで登録し、端末内のハッシュ固定ライブラリから案件値へ重ねる。旧版保持・案件非複製・実GUI再開を照合。Libraryとの再利用比較、他の公開データ群、研究者案件での確認が残る。 |
| R-14 | 設計履歴（Q2, Q6, Q15, Q25） | 実装中 | design.py・project.py・tests/test_design.py・priority-four/library-design-20261203/source・package/library-replay.json・priority-four/library-design-20261203/source・package/library-replay.json・priority-four/library-design-20261203/source・package/library-replay.json | 元配列・SHA・意図・順序付き変更・Library出典・検証結果を保存し、成熟領域欠失と注釈SP領域の置換・FASTA・Project登録でLibrary元Feature/ハッシュ/翻訳を照合。設計状態の再開をソース版/配布版GUIで確認。実案件は未確認。系譜グラフは追加しない。 |
| R-15 | 一覧表（Q5, Q18, Q28, Q31, Q36–Q38） | 実装中 | workspace.json・priority-one/text-search-hierarchy-20261209/source/summary.json | 指標列、数値順、欠測、列から図の切替に加え、候補名・注記・設計意図の検索と配列motif検索の分離をsource GUIで確認。独自列や全検索範囲は未確認。 |
| R-16 | 抗体と構成要素の階層表示（Q18, Q37） | 実装中 | workspace.json・measurements.json・priority-one/text-search-hierarchy-20261209/source/summary.json | 候補値は親行、鎖別配列と同一method/conditions/sourceのCAI/tAIは共通列のcomponent子行に表示。合成IgG/VHH/多重特異性/ADCでsource再開後も照合。複数CDS・実案件の網羅は未確認。 |
| R-17 | 指標の分類と由来（Q3, Q28, Q33, Q38, Q42） | 実装中 | workspace.json・imports.py・project.py | 種別を実験・参照・外部構造計算・取込計算として見分ける。単位・条件・ソースを列詳細に保持。粒度の拡張が残る。 |
| R-18 | 実験値（Q3, Q7, Q28） | 実装中 | test_measurements.py・measurements.json | 個別値と提供平均、条件別集計、SD・SEM・n、欠測、直接入力・表貼付・ファイル取込を検査。実受領案件を照合する。 |
| R-19 | 配列ビューワ（Q1, Q2, Q5, Q19, Q20, Q22–Q24, Q29） | 実装中 | desktop.json・workspace.json・priority-four/library-design-20261203/source・package/library-replay.json | 登録配列の位置指定・比較、完全一致検索、注釈への移動に加え、Libraryから抽出した短いDNA領域を既存Sequencesアラインメントで比較。 |
| R-20 | 連続的な縮尺（Q20–Q23, Q35） | 実装中 | whole-record.png・zoomed-codon.png・workspace.json | 全長から1 ntまでの連続拡大、分割コドンの元位置、抗体番号の領域帯、環状マップへの位置反映を確認。 |
| R-21 | プラスミド（Q1, Q2, Q21） | 実装中 | workspace.json・test_properties.py・properties.json | 環状マップ、逆鎖分割注釈、組成、GC、一本鎖質量を照合。発現カセットとその他のプラスミド指標が残る。 |
| R-22 | アラインメントと一致度（Q1, Q2, Q5, Q19, Q29） | 実装中 | test_pairwise.py・aligned-reference.json・priority-four/library-design-20261203/source・package/library-replay.json | 全長整列、IMGT・Kabat比較、任意範囲の共通参照比較に加え、抽出FeatureをProject DNAと同じSequencesビューで比較。Germline参照と参照に依存しない多重整列が残る。 |
| R-23 | 配列上の注釈・位置依存指標（Q20, Q22, Q24, Q32） | 実装中 | regions.json・properties.json・tests/test_mature_coordinates.py・priority-four/library-design-20261203/package/library-region-registered.png・priority-two/static-sap-20261203/sap-gdpa1-replay.json・priority-two/ac15-freesasa-20261204/summary.json | 原本注釈、位置、Feature qualifierの複数値と出典、領域別集計、局所GC、残基疎水性、構造別SAPに加え、6MXRの外部FreeSASA残基別ASAを配列トラックへ結合。候補間の比較や他指標の外部入力は残る。 |
| R-24 | 配列着色・検索（Q5, Q24, Q36） | 実装中 | workspace.json・numbering.json・properties.png・priority-one/text-search-hierarchy-20261209/source/source-reopen-selected-range-search.png | DNA/AA完全一致検索、選択範囲内検索、次/前ヒット時の範囲保持、motif強調に加え、CDR帯・差異・局所GC・残基疎水性を確認。円状origin横断、実資料、他の着色方式は未確認。 |
| R-25 | 構造表示・比較（Q2, Q5, Q22, Q24, Q33） | 実装中 | overlay.json・properties.json・priority-two/static-sap-20261203/sap-gdpa1-replay.json | 公開1IGTの番号、Cα整列、範囲フィット、視点同期、疎水性表面に加え、公開mmCIF鎖のSAP色・位置選択同期を確認。表面電荷、複合体文脈、修飾の表示が残る。 |
| R-26 | 複数構造と代表構造（Q33） | 実装中 | desktop.py・priority-two/static-sap-20261203/sap-gdpa1-replay.json・priority-two/ac15-freesasa-20261204/summary.json | 構造別SAPと明示した代表構造値を同一構造ID・配列・パラメータに結び、表示構造の切替だけでは代表値を変えず、6MXRの外部残基値も他の登録構造へ継承しないことを確認。複数構造を持つ同一抗体での研究比較評価は残る。 |
| R-27 | 基本グラフ（Q3, Q5, Q20, Q27–Q30, Q38） | 実装中 | workspace.json・measurements.json・reference-replay.json・priority-two/feature-space-20261205-final7/replay.json | 個別点、平均とSD/SEM、2軸散布図とPearson r、候補ごとに値が一意な場合の縦棒を確認。参照ヒストグラムに単位付き指標・件数軸と候補値を重ね、点から候補へ戻り、出典付きExcel・候補名付きPNGを出力。追加の図種、実測研究案件での確認が残る。 |
| R-28 | 多変量解析・候補選定支援（Q30, Q31） | 部分実装 | feature_space.py・test_feature_space.py・priority-two/feature-space-20261205-final7/replay.json | 計算済みCAI/tAIを明示選択するPCA、z-score、listwise欠測、負荷量、測定状態表示、選択連動、保存再開、PNGを実測。候補ごとに異なる構造sampleを扱うAPI境界テストを追加したが、実構造特徴をGUIで通す再走、真の未測定候補、目的別特徴の妥当性、クラスタリングは未確認。 |
| R-29 | 内部計算（Q1–Q4, Q11, Q20, Q21, Q29, Q35, Q42） | 実装中 | test_project.py・test_properties.py・properties.json | 完全CDSの翻訳と配列基本量を照合。コドン・RNA、開発適性、参照系の検証が残る。 |
| R-30 | 外部計算の連携（Q4, Q7, Q32, Q33） | 実装中 | imports.py・tests/generate_freesasa_structure_metrics.py・priority-two/ac15-freesasa-20261204/summary.json | 定型表に加え、公開FreeSASA RSAの残基結果を構造・著者座標に結び付けて登録、表示、保存再開。外部ジョブ実行は行わず、外部結果形式と実研究データの追加確認が残る。 |
| R-31 | 基本的な検証（Q2, Q14, Q15, Q35） | 実装中 | native-files.json・public-cds.json | 重複、注釈成熟領域、推定禁止の境界、翻訳・構造への対応を確認。実納品ファイルの検証が残る。 |
| R-32 | 再現性と結果の再利用（Q11, Q35, Q38, Q42） | 実装中 | project.py・priority-two/static-sap-20261203/sap-gdpa1-replay.json | SAP結果に座標ファイル・配列・方法版・条件ハッシュを結び、同条件再要求で一度だけ保存・再利用し、プロジェクト再開後の値を照合。全計算の参照実装との再現比較は残る。 |
| R-33 | インポート（Q1, Q7, Q14, Q28, Q32） | 実装中 | public-snapgene.json・native-files.json・priority-four/library-design-20261203/source・package/library-replay.json・priority-four/library-design-20261203/source・package/library-replay.json | 公開`.dna`とExcelをProjectへ取り込み、SnapGene全レコードと合成GenBank選択領域のLibrary出典・配列・SHAを照合。Excel定量表と委託先の実受領案件が残る。 |
| R-34 | エクスポート・スナップショット（Q2, Q8, Q32） | 実装中 | native-files.json・test_mature_coordinates.py・reference-replay.json・priority-four/library-design-20261203/source・package/library-replay.json | 登録・成熟FASTA、表示中のグラフPNG、比較Excelを読み戻した。参照分布PNGは折返し出典・候補名・単位付き軸、Excelは全構成員と候補の包含理由を保持。構造PNG、案件内Bookmark、今回のSnapGene由来DNA Designの全1,001塩基FASTA一致も確認。配列図と複数ペインをまとめる出力が残る。 |
| R-35 | 基本版と拡張版（Q6, Q11, Q13, Q14, Q39–Q41） | 未確認 | GOAL.md | 基本版の検証・出力を保ち、拡張境界は仕様と照合する。 |
| R-36 | Design（Q6, Q15, Q26） | 実装中 | design.py・desktop.py・ui/design_ui.js・tests/test_design.py・priority-four/numbered-cdr-graft-20261209・cai-guided-design-20261208・signal-peptide-length-change-20261209・annotated-library-feature-transfer-20261209 | 汎用編集、SP長変更、CDR graft、Human/Mouse参照CAI候補、注釈付きLibrary部品のFeature移送、FASTA/GenBank、Project保存・再開を実画面で確認。試験は公開/合成入力に限定し、実験効果を主張しない。複数変異体の一括生成、明示的なHC/LC組合せ操作、実案件を用いたプラスミド設計・検証、全ライセンス境界は未完了。 |
| R-37 | Advanced Analytics（Q11, Q20, Q29） | 未確認 | — | 対象範囲・参照条件を明示した再計算を検証する。 |
| R-38 | AI Integration（Q13, Q14, Q39–Q41） | 未確認 | — | ローカルLLM・MCP・確認付き取込と既存操作を検証する。 |
| R-39 | 利用形態（Q12, Q16, Q17, Q35） | 実装中 | desktop.py・windows/desktop.json | Windows版を構築し同一端末で起動。クリーン端末での配布検証が残る。 |
| R-40 | オーバーエンジニアリングの防止（Q16, Q18, Q25–Q28, Q31, Q32, Q35, Q39, Q41） | 実装中 | SCIENTIFIC_UX.md | SQLite、既存ファイルパーサー、3D/数値描画ライブラリを利用。追加依存は操作要件ごとに判断。 |
| R-41 | 需要駆動型の計算と描画（Q35） | 実装中 | catalog-performance.json | 一覧と選択配列・座標の取得を分離。大規模参照と計算中の操作が残る。 |
| R-42 | 性能リスクの実装レビュー（Q35） | 実装中 | workbench.js・profile_project.py | 選択応答の世代照合・一覧取得量を確認。並行操作、長時間利用が残る。 |
| R-43 | 安全なローカル実行（Q12, Q35, Q40） | 実装中 | index.html・test_project.py | ネイティブファイル選択とローカル保存、原子的な取込を検査。破損DB・外部通信の包括試験が残る。 |
| R-44 | 性能評価（Q35） | 実装中 | catalog-performance.json | 候補3規模で各10回。全体起動、転送、フレーム・GPU等を別途測る。 |
| R-45 | デザイン（Q5, Q17, Q23, Q39, Q43） | 実装中 | workspace.png・SCIENTIFIC_UX.md | 英語4ペインの実画面を確認。実研究者の操作評価が残る。 |
| AC-01 | `.dna` とExcelを受領し取り込む | 公開・合成入力経路を検証 | `docs/evidence/windows/public-snapgene.json`・`docs/evidence/windows/public-cds.json`・`docs/evidence/windows/priority-four/library-design-20261203/source/library-replay.json`・`docs/evidence/windows/priority-four/library-design-20261203/package/library-replay.json`・`docs/evidence/windows/priority-two/excel-import-template-20261204/summary.json` | 公開注釈付き`.dna`をProject/Libraryへ登録し、合成GenBank Feature領域と元バイト/ハッシュを照合。公開Excel雛形から5候補の配列/測定値をGUI取込し保存再開。利用者固有のExcel形式での確認は未実施。 |
| AC-02 | 3種類の抗体のGOI/CDR/FRを比較 | 実装中 | numbering.json・numbering.png | 公開鎖のIMGT・Kabat比較と、3候補のCDS・手動範囲の整列を実測。実受領案件でGOIとCDR/FRを一連で確認する。 |
| AC-03 | プラスミド全体から個々のコドンまで拡大 | 実装中 | public-cds.json・circular.json・workspace.json | 公開直線DNA、合成3,000 nt環状記録、環状地図の点選択を照合。実受領プラスミドでの評価が残る。 |
| AC-04 | 同義コドン最適化配列を比較 | 実装中 | desktop.json | 同義DNAの差を実画面表示。成熟AAとの明示対応とCAI/tAIを検証する。 |
| AC-05 | SP変更体を比較 | 一部検証 | tests/library_replay.py・tests/public_sp_replay.py・priority-four/library-design-20261203/source・package/library-replay.json・ac05-public-sp-20261202/source・package/public-sp-replay.json | 既存の合成Library領域とQualifier再利用に加え、公開Vκ1/IgE SP、P18R/S、Pertuzumab/Trastuzumabのモデル別相対産生値をソース/配布GUIで確認。配列比較・Plot選択・由来の保持を実測。公開本文にないSP切断位置、完全なGOI配列、実受領データでの受入は未確認。 |
| AC-06 | CDR変異を確認して野生型構造を観察 | 実装中 | aligned-reference.json・public-structure.json | 挿入欠失後の置換を参照鎖の著者番号へ往復。同点時は帰属を停止。実際のCDRと番号体系を含む照合が残る。 |
| AC-07 | 発現量の異なる候補を探索 | 検証済（公開9候補の定義経路） | priority-two/ac07-acceptance-reassessment-20261204/summary.json・priority-two/ac07-local-dist-rerun-20261204/summary.json・priority-two/gdpa1-titer-rna-mfe-20261203/summary.json | GDPa1の報告Titerとsource CDS由来CAI/tAI、計算RNA MFE、正確な候補配列/対応構造を結び、Plot・出力・保存再開をソースとローカル配布EXEで確認。測定mRNA、試料ID、ロット、反復・誤差/nは未報告のまま維持し、因果・予測精度は主張しない。 |
| AC-08 | 凝集率差の原因候補を探索 | 検証済（公開4変異体の探索経路） | priority-two/ac08-snaggr-acceptance-20261204/summary.json・priority-two/ac08-bevacizumab-md-sap-20261204/summary.json・priority-two/sap-independent-verification-20261203/summary.json | 公開AUC dimer fractionと同じ候補の静的SAP、配列変異、構造位置を4点Plot・画面往復・保存再開で確認。補助経路で著者MD-SAPも別種として取り込んだ。相関は記述的で、因果・有意性・予測妥当性は主張しない。 |
| AC-09 | 複数の測定値を登録 | 公開Excel取込経路を検証 | `tests/test_measurements.py`・`docs/evidence/measurements.json`・`docs/evidence/windows/priority-two/excel-import-template-20261204/summary.json` | 合成案件の2候補で平均・標本SD・SEM・n、欠測を確認。公開GDPa1の5件を候補別に取込み、値・単位・出典・保存再開を照合。公開元にない条件・誤差・nは空欄を維持。利用者固有ファイルの受入は未確認。 |
| AC-10 | 上市抗体等と比較 | 検証合格（公開参照＋合成候補） | reference-replay.json・tap2-reference-plot.png・tap2-condition-override.png | CC BY 4.0の臨床段階Fv公開集団を実画面に表示。単位・指標を照合し、別条件候補は初期除外、明示操作後のみ追加。全664構成員・出典詳細・Excel・PNGと候補選択を確認。これは上市限定集団ではなく、合成候補での操作検証。実研究値での科学的評価と研究者判断は保留。 |
| AC-11 | Library内のSPを比較・再利用 | 実装中 | tests/library_replay.py・priority-four/library-design-20261203/source/library-replay.json・priority-four/library-design-20261203/package/library-replay.json | 注釈付き合成DNAから`sig_peptide`と元QualifierをLibraryへ抽出し、SP-only Project配列との83.3%比較、`.ail`保存/再開、明示SP領域のDesign置換、FASTA、Project登録をソース/配布GUIで確認。実受領SPと分泌効果は未確認。 |
| AC-12 | IgG、VHH、多重特異性抗体、ADCを登録 | 実装中 | workspace.png | 親子行を確認。4形式の登録とADC分布を照合する。 |
| AC-13 | 同一抗体の複数構造を比較 | 実装中 | representative.json・overlay.json | 同一候補で表示切替・再起動後も代表値を保持。明示変更でのみ値が変わる。実研究案件の受入が残る。 |
| AC-14 | PCA等で未測定候補を観察 | 部分確認 | priority-two/feature-space-20261205-final7/replay.json | Projectに測定行を取り込んでいない候補を表示したが、公開元にはTiterがある。真の未測定候補を用いた受入は未確認。 |
| AC-15 | 外部計算結果を取り込む | 一部検証（公開FreeSASA出力をソース/ローカル`dist` GUIで登録・観察・再開） | tests/test_structure_position_metrics.py・tests/structure_position_metrics_replay.py・tests/generate_freesasa_structure_metrics.py・docs/evidence/windows/priority-two/ac15-freesasa-20261204/summary.json | 6MXRの実外部残基別ASA 219行を構造ID・著者鎖/番号/挿入コード・残基記号で配列位置へ写像し、配列ビュー、同構造の着色、保存再開、別構造での非表示をソースGUIとSHAを記録したローカル`dist` EXEで確認。別の記録済み配布ハッシュでの再走、他形式、AC-15全体は未確認。 |
| AC-16 | 改変配列の納品 | 実装中 | design.py・desktop.py・tests/test_design.py・priority-three/undo-redo-20261201/package/library-replay.json・priority-four/library-design-20261203/source/library-replay.json・priority-four/library-design-20261203/package/library-replay.json | 注釈DNAのCDS/成熟翻訳・フレーム/停止警告、Library領域を使った置換後FASTA全配列、Project登録と元Featureハッシュ履歴をソース/配布GUIで確認。合成fixtureであり、生物活性と研究者の検収は未確認。 |
| AC-17 | プロジェクトを閉じて再開 | 実装中 | priority-three/ac17-resume-20261201/source・package/workspace-replay.json・package/panes/pane-replay.json・priority-three/undo-redo-20261201/package/library-replay.json・public-detached-20261202-run6/source・package/pane-replay.json・public-detached-20261203/summary.json・numbered-region-20261204/summary.json・priority-four/library-design-20261203/source/library-replay.json・priority-four/library-design-20261203/package/library-replay.json | 合成/公開案件でデータ・位置・比較・構造/カメラ・レイアウト等を再開後に照合。公開3C1重鎖の番号付きCDR3範囲96–108も配列/構造窓で復元し、今回の範囲選択はソースGUIのみ。実研究者評価は未確認。 |
| AC-18 | ペインを非表示・最大化・別ウィンドウ化 | 実装中 | priority-three/ac17-resume-20261201/source/panes・package/panes/pane-replay.json・priority-two/package/current/workspace-package-20261201/workspace-replay.json・public-detached-20261202-run6/source・package/pane-replay.json・public-detached-20261203/summary.json・numbered-region-20261204/summary.json | ソース/配布GUIでウィンドウと基本連動、配置再開、Dockを確認。今回、番号付きCDR3範囲のソースGUI保存・再開・再結合を追加確認。配布版での今回変更・全操作・研究者受入は未確認。複数モニター/DPIは対象外。 |
| AC-19 | 数百候補・大規模参照データを使用 | 実装中 | catalog-performance.json | 300件一覧で配列や構造の転送を除外。参照DB・GUI応答が残る。 |
| AC-20 | 重い計算中に連続して抗体を選び直す | 実装中 | comparison-load.json | 300候補・3,900行の比較応答前に2回選択し、最後の候補と点が一致。他の重い計算で再走する。 |
| AC-21 | 同義置換・構造変更・実験値変更 | 部分確認 | tests/test_cache_dependencies.py・docs/evidence/windows/priority-two/analysis-cache-dependencies-20261203/summary.json | 同義置換/座標変更/別出典の測定追加に対するProject/Desktop APIの再計算とキャッシュ再利用。GUIでの測定記録の訂正・置換操作は未確認。 |
| AC-22 | オフライン・強制終了・破損入力 | 実装中 | priority-two/ac22-network-20261203/summary.json・source/recovery.json・package/recovery.json | ソース版/配布版の実GUIでWebView要求hostがloopbackのみであること、外部HTTP(S)/WebSocket遮断下の再読・選択・描画・ノート保存、SQLite中断rollback/再試行を確認。OS/プロセス全体の通信監査と破損入力GUI境界は未検証。 |
| AC-23 | 長時間の構造切り替え・拡大縮小 | 未確認 | — | 長時間の切替でメモリ・GPU使用量を測る。 |
| AC-24 | 研究資料の出力 | 主要形式を実測確認（残項目監査中） | comparison.json・comparison-figure.png・reference-replay.json・priority-two/sequence-svg-20261203/source/sequence-replay.json・package/sequence-replay.json・priority-two/ac07-local-dist-rerun-20261204/summary.json | 候補値/計算値付きPNG、出典付きCSV/Excel、FASTA、構造PNG、注釈付き配列SVGを公開候補のGUIで出力し、値・単位・対象・出典と再開後状態を照合。全画面スナップショットは仕様候補であり必須と解釈しない。プラスミド/実案件資料等の残る形式を監査する。 |
| AC-25 | 基本版だけを利用 | 未確認 | — | 実案件の外部設計検証から納品まで基本版で実施する。 |
| AC-26 | AI拡張で研究相談・画面操作 | 未確認 | — | ローカルLLM・MCPで許可された既存操作と境界を検証する。 |
| V-01 | SnapGene Viewer現行版の観察機能・指標との厳密な対応 | 未確認 | — | 無料Viewerと有償機能の一次資料・実操作を突き合わせる。 |
| V-02 | `.dna` の読み込み・アノテーション互換性、書き込み可否 | 実装中 | public-snapgene.json・test_snapgene_direction.py・priority-four/library-design-20261203/source/library-replay.json・priority-four/library-design-20261203/package/library-replay.json | 公開SnapGeneバイナリのProject/Library GUI経路で配列・Feature・線状/環状トポロジー・環状原点またぎ位置・原本ハッシュを照合。広範な版互換性と`.dna`書込要否の判断が残る。 |
| V-03 | ANARCI、RNAfold、TAP、SAP、参照DB等の商用利用・再配布・組み込み条件 | 実装中 | numbering-pilot.json・THIRD_PARTY.md | SAPは既存Biopython依存で計算し、FreeSASA由来の参照座標・コードを配布物へ追加していない。全依存・参照データの商用配布条件の確認は継続。 |
| V-04 | SAP/TAP等の実装と参照値の定義、構造・対象領域の条件 | 一部検証 | tap2-reference-source.json・build_tap_reference.py・THIRD_PARTY.md・priority-two/static-sap-20261203/sap-gdpa1-replay.json・priority-two/sap-independent-20261204.json | SAP式、5 Å、Black–Mould値、ALA-X-ALA参照面積、Biopython計算条件を一次資料と照合。公開1N8Z/7V5Nの計3鎖で、空間セルを使わない独立全組合せ距離計算と値・残基値の一致を確認。独立SASAエンジンとの比較、実験値妥当性、動的平均・複合体文脈は未検証。 |
| V-05 | SP切断、由来推定、G4、RNAi等の予測手法と内部/外部の境界 | 未確認 | — | SP切断等の根拠、対象範囲と外部境界を確認する。 |
| V-06 | ヒト・マウス標準参照とCHO等の扱い、参照切り替えのライセンス境界 | 未確認 | — | 生物種と宿主の参照条件を別々に検証する。 |
| V-07 | 配列一致度、CDR境界、Germline、tAI/CAI、局所RNA指標等の計算定義 | 実装中 | alignment.py・test_pairwise.py | 全長整列の採点・一致分母を明示し手計算で照合。公式IMGTとKabat境界・挿入順を1IGT・1MCP・2FB4で照合。Germline、宿主依存指標が残る。 |
| V-08 | PCA・クラスタリングの特徴量選定、集約・正規化、欠測処理 | 部分検証 | feature_space.py・test_feature_space.py・priority-two/feature-space-20261205-final7/replay.json | 選択特徴、標本SD z-score、listwise欠測、定数特徴除外、PCA寄与率・負荷量を検証。候補別構造sampleのAPI境界は合成DBで検証。生物学的特徴選定、実構造値のGUI往復、クラスタリングは未検証。 |
| V-09 | 塩基、翻訳残基、成熟配列、番号付け、構造座標の対応 | 実装中 | public-cds.json・public-structure.json・native-files.json・priority-three/public-detached-20261202-run6/source・package/pane-replay.json・public-detached-20261203/summary.json・numbered-region-20261204/summary.json・priority-four/library-design-20261203/source/library-replay.json・priority-four/library-design-20261203/package/library-replay.json・priority-two/static-sap-20261203/sap-gdpa1-replay.json・priority-two/ac15-freesasa-20261204/summary.json | 塩基→翻訳→成熟鎖、公開IMGT 58→配列53→構造53、CDR3 96–108→7DCC Chain Aの13/13対応、設計Feature座標、外部ASA位置色を照合。別schemeや他の不規則対応は残る。 |
| V-10 | ADC、糖鎖、複合体、修飾、複数構造の必要なデータ表現範囲 | 未確認（限定確認あり） | structures.py・priority-two/ac15-freesasa-20261204/summary.json | 6MXRの1モデルで計算対象として報告されたタンパク質鎖H/L/A/Bを使い、H鎖値を構造別表示した。ADC、糖鎖・修飾の残基同定や複合体データ範囲は未検証。 |
| V-11 | pywebview＋Mol*等の性能・配布・別ウィンドウ動作、既存コードとの適合 | 実装中 | priority-three/ac17-resume-20261201/source・package/panes/pane-replay.json・bundle-integrity.json・public-detached-20261202-run6/source・package/pane-replay.json・public-detached-20261203/summary.json・numbered-region-20261204/summary.json | 既存配布版の別窓・カメラ・再開・Dockを確認。今回のIMGT領域範囲はソースGUIで確認し、当該変更の配布EXE再走は容量制約で未確認。 |
| V-12 | SQLite・ファイル保存、参照データの更新・固定、バックアップ | 実装中 | project.py・references.py・test_project.py・test_references.py・priority-four/library-design-20261203/source/library-replay.json・priority-four/library-design-20261203/package/library-replay.json | SQLite取込と再起動、Library`.ail`のFeature配列・元qualifier・原本バイト/ハッシュ、SP領域の出典、設計削除とFeature置換のProject保存を確認。参照は案件外の端末内ライブラリでハッシュ固定。破損参照とバックアップ復元が残る。 |
| V-13 | 基本版とDesign/Advancedの指標・編集境界、価格と認証 | 未確認 | GOAL.md | 仕様境界に従う。価格・認証方式は依頼者未決定。 |
| V-14 | ローカルLLM接続、MCP、操作権限、承認と外部通信 | 未確認 | — | ローカル接続、対象・操作権限、確認要件を検証する。 |
| V-15 | OS、インストール、配布・更新方式、企業ポリシー | 実装中 | build.ps1・windows/desktop.json | 同一Windows端末の配布物で再走。クリーン環境・企業ポリシーは未確認。 |
| V-16 | 実データでの性能測定と受入基準 | 実装中 | catalog-performance.json | 合成3規模のSQLite実測。実データ・GUI・受入値を照合する。 |
| V-17 | 着色同期、表示・プロット集合の操作、参照と選択状態のUI | 実装中 | priority-three/matrix-selection-20261201/source・package/workspace-replay.json・ac17-resume-20261201/source・package/panes/pane-replay.json・reference-replay.json・public-detached-20261202-run6/source・package/pane-replay.json・public-detached-20261203/summary.json・numbered-region-20261204/summary.json・priority-two/static-sap-20261203/sap-gdpa1-replay.json・priority-two/ac15-freesasa-20261204/summary.json | 既存表範囲/指標Plot/構造選択と外部位置色に加え、IMGT CDR3の範囲色・候補/残基/座標対応・保存後復元をソースGUIで確認。全色分け、配布版変更、研究者評価は未完了。 |
| V-18 | 参考製品の正式な特定、英語UI・テーマ等のデザイン詳細 | 実装中 | SCIENTIFIC_UX.md | Jalview・IGVの一次資料を参照。外観の参照製品の正式名称とテーマは未確定。 |

## 2026-11-27 座標連動の検証

Q1・Q5・Q15、R-08・R-19・R-21・R-25、AC-01・AC-03・AC-06・AC-16、V-09を対象とする。研究者がDNA塩基を選択し、そのコドン・翻訳残基、明示的に選んだ同じ候補内の登録タンパク質、観測された構造残基を往復する。入力は原本のCDS区間・向き・読み枠・翻訳表、登録AAと座標ファイル。出力は元DNAの1-based座標3個、翻訳位置、著者鎖・番号・挿入コード。成熟タンパク質や結合相手を自動推定しない。正常例は逆鎖・分割CDSの第2残基から挿入番号A 10Aへの往復。境界はイントロン、終止、翻訳矛盾、同配列の別候補。

次に、実験構造の未観測ループで後続残基の番号がずれないかを調べる。mmCIFのポリマー全配列と登録AAが一致した明示鎖を対象に、実原子のlabel_seq_idからauthor番号を引く。正常例は未観測残基の次に挿入コードがある鎖。反例は座標レコードだけを連結すると一致してしまう短い登録配列、同一のauthor番号に競合する対応、鎖の取り違え。座標を補間せず、欠測には対応不能を示す。

Q2・Q15、R-04・R-06・R-08・R-31、AC-05・AC-16、V-09。次の操作は、原本が mat_peptide として明示した領域の未加工翻訳番号と成熟鎖番号を往復すること。入力は同じ記録にあるCDS・成熟ペプチドの位置と向き、同じ候補に登録したAA。出力は成熟鎖上の位置と元コドン・構造残基。正常例は前駆体の第3残基から成熟鎖の第1残基への移動。負例は切断位置の推測しかないSP、対応が一意に決まらない重複CDS、コドン途中の境界、逆向き、別候補の同配列である。原本の注釈は研究者が確認した実験結果と区別する。

Q2・Q5・Q15・Q29、R-06・R-22・R-25、AC-02・AC-06、V-07・V-09。挿入欠失がある2鎖の同じ生の位置を残基対応として使うと、変異位置を参照構造上で取り違える。操作は研究者が2構成要素を選んで全長アラインメントを計算し、対応する参照鎖の実座標を明示して開くこと。入力は同じアルファベットの登録配列2本。出力は双方の1-based位置、ギャップ、定義を伴う一致度、参照構造上の位置。正常例は1挿入後の置換位置。ギャップ、複数の最適経路、異なるアルファベット、座標欠測、対象の切替を負例とする。計算した配列対応に基づく参照であり、変異体構造の予測や物性の引継ぎは行わない。

Q28・Q28-1、R-16〜18・R-27、AC-09、V-17。測定条件を切り替えて同一候補の個別値、計算した平均と標本SD・SEM、受領した集計値を確認する。入力は候補・指標・単位・条件・出典・試料を指定した測定行。反復の集合は明示したキーだけで結ぶ。提供平均は個別値へ展開しない。正常例は0、2、4から平均2、標本SD 2、SEM 2/√3。境界は反復数1、欠測、同一名で異なる単位・条件、誤差やnが不明な提供平均、旧プロジェクトである。

Q1・Q7・Q21、R-21・R-33、AC-01、V-02。公開のSnapGeneサンプルDの原本には4注釈のうち3件に方向属性がないが、Biopythonの既定値は正鎖になる。ファイルの方向と座標を独立に照合し、方向未指定の注釈を正鎖と表示する問題を修正する。正常例は明示的な正鎖、境界例は方向未指定・両向き、環状配列の原点をまたぐ範囲、旧保存記録。公開ファイルを原本通りに読み、Excelは同じ候補の配列長との技術的な照合にのみ使用する。

## 実測結果と修正

- M27660.1 の135残基とM27661.1 の127残基を別に取得した登録タンパク質FASTAと照合した。両方とも終止を含まない登録領域だった。前者は成熟鎖の開始が前駆体19に当たり、後端は原本で開いている。後者はSPしか明示していない。どちらも完全成熟鎖として出力しない。独立実験の再現性はこの検査の対象外である。[公開配列照合](docs/evidence/public-cds.json)
- 合成記録の逆鎖・分割コドン（元座標9、8、4）と、成熟鎖2→前駆体4→構造A 10Aの往復を実行した。通常のWindowsファイル選択でGenBankをプレビューし、成熟FASTAを保存して MA と由来座標を読み戻した。同じ入力の再登録後も構成要素は1件だった。[ネイティブ操作](docs/evidence/native-files.json)
- 参照鎖への挿入を挟んで、候補S3から参照T4、構造R 12Aを経て候補3へ戻った。反復配列の同点経路では対応先を開けない。計算終了の再描画で入力途中の位置番号が消える不具合を修正した。実験構造1IGTのA/B/C/D全1,316位置を、原子表から独立した登録番号表と比較した。[配列比較](docs/evidence/aligned-reference.json)・[実験構造照合](docs/evidence/public-structure.json)
- 合成の反復値0、2、4と欠測1件の平均2、標本SD 2、SEM 1.1547005383792517、n=3を手計算と照合した。別候補の提供平均5・SEM 0.5にはnも個別値も追加していない。画面でSD・SEM・個別点を切り替え、元試料と欠測行を確認した。直接入力と表貼付のプレビューを共通化した際のファイル名参照エラーを実画面で見つけ、修正後に両経路を再走した。[実測](docs/evidence/measurements.json)・[表示](docs/evidence/measurement-means.png)
- Biopython 1.88 の公開ファイル sample-d.dna で、4注釈の元座標と方向属性を突き合わせた。3件は原本で方向未指定、1件は正鎖。さらに公開の短い環状記録2件の原点をまたぐ区間を確認した。Excelの値は公開配列長を記した検査用の計算値であり、実験測定値の照合には使っていない。[実測](docs/evidence/public-snapgene.json)・[公開バイナリ](https://github.com/biopython/biopython/tree/biopython-188/Tests/SnapGene)

公開データをローカルに保存して再走するには、NCBI Nucleotideから M27660.1.gb と M27661.1.gb、NCBI Proteinから AAA58746.1.faa と AAA58747.1.faa、RCSB PDBから1IGT.cifとポリマーFASTA 1IGT.faa・1MCP.faa・2FB4.faa、Biopythonの上記ディレクトリから sample-d.dna、looped_feature.dna、looped_feature_origin.dna を同じ場所に置く。入手した版は各結果のハッシュで照合できる。[NCBI重鎖記録](https://www.ncbi.nlm.nih.gov/nuccore/M27660.1)・[NCBI軽鎖記録](https://www.ncbi.nlm.nih.gov/nuccore/M27661.1)・[RCSB PDB 1IGT](https://www.rcsb.org/structure/1IGT)

配布ZIPの再走は `tests/verify_windows.py dist/AntibodyInsight-Windows-x64.zip <公開入力の場所> docs/evidence/windows` を仮想環境のPythonで実行する。新しい一時フォルダに展開して全UI資産とソースを照合し、その実行ファイルを通常の案件パスから起動する。独立したクリーンOSでの試験は別途必要である。

Q12・Q35、R-32・R-43、AC-22、V-12。保存中断と外部通信のない通常利用を検査する。一時案件への2行の取込で、1行の挿入後・コミット前に別プロセスを終了し、原本・候補・配列とSQLite整合性を再確認して同じ入力を再試行する。ソース版・配布版の実GUIでHTTP(S)/WebSocket要求先を記録し、loopback以外のhostがないことを確認する。再読・選択・Plot/Structure描画・メモ保存は、非loopback HTTP(S)/WebSocketを遮断しloopbackを許可したWebView上でも再走する。これはOS切断試験ではない。監視範囲はWebViewのページ要求であり、PythonプロセスやOS全体の通信監査とは区別する。

Q21・Q23、R-19〜21・R-41、AC-03、V-09。全長・注釈・塩基へ縮尺を変えても研究者が選んだ原本位置を保持する。入力は配列長、注釈の区間と向き、選択位置。広い範囲は注釈を元座標軸に示し、狭い範囲は実際の文字と対応CDSのコドンを表示する。公開抗体M27660.1の分割コドンを固定して拡大・縮小し、末端位置の丸め、未注釈・全長より短い入力、再開後の範囲を検査する。環状原点をまたぐ注釈も原本の分割区間を使う。

中断試験では、最初の候補・構成要素を挿入した段階で実際のSQLite書込プロセスを終了し、既存案件が元の状態と一致することを確認した。部分的な元ファイルも残らず、再取込で2候補を追加できた。WebViewをオフラインにして再読込した後も構造A 10Aの選択、Plotの描画、ノート保存が機能した。対象ページが観察区間に要求したHTTP(S)・WebSocketは0件。[中断・オフラインの実測](docs/evidence/recovery.json)

公開の702 nt記録で第341塩基を選び、全長→中間→単一塩基と縮尺を変えた。全長では分割CDSの2区間、1 ntでは選択塩基と元座標258・341・342からなるコドンを照合した。最初の描画では高倍率でも注釈が表示領域を占めたため、塩基とコドンを先頭に移した。全長の地図は元配列を直線で展開する。[全長画面](docs/evidence/whole-record.png)・[拡大画面](docs/evidence/zoomed-codon.png)

3,000 ntの合成環状記録では、原点の両側のCDSを同じ地図の2区間として表示した。第1塩基を選び、塩基単位まで拡大してAla 2の元座標3000・1・2を照合した。画面のコドンから元座標3000を選ぶと末端のGを表示した。公開直線DNAではアプリを終了・再開した後も第341塩基・1 nt幅・コドン対応が復元した。[環状記録](docs/evidence/circular.json)・[公開記録の再開](docs/evidence/public-cds.json)

配布用ZIPを一時ディレクトリに展開し、同梱UI全ファイルをソースとバイト照合した。展開した実行ファイルで10本のGUI再走が成功した。内訳は案件の保存・再開、測定値、整列、ネイティブファイル選択、公開CDS、1IGT、公開.dna＋Excel、カメラ、中断・オフライン、環状原点である。回帰試験は48件。試験のカバー範囲と研究者本人による受入を区別する。[ZIPサイズ・SHA-256・再走一覧](docs/evidence/windows/bundle.json)

Gitの索引から空ディレクトリにソースを展開した。同じWindows上の新規Python 3.12仮想環境で指定依存を導入し、pip check、48件の試験、ビルド、配布版GUIの起動・再開に成功した。[独立環境の実測](docs/evidence/windows/clean-build.json)

Q3・Q8・Q28〜30・Q32、R-17・R-27・R-34、AC-08・AC-09・AC-24、V-17。2指標を候補単位で比較し、プロット点から同じ候補を開き、図の根拠を持つ表を保存する。両軸は指標・単位・由来・条件・出典を指定する。代表値が一意な候補だけを1点とし、個々の反復値を総当たりで結合しない。正常例は3候補の既知の正相関、負例は欠測、0、同一候補の複数系列、一定値。出力には除外理由・点の元行・試料・原本識別子を残す。

Q35、R-41・R-42・R-44、AC-19・AC-20、V-16。300候補の同一案件で反復値を含む2指標を計算中に別候補への選択を届け、処理終了後のハイライト・相関・選択対象を照合する。入力件数、全体の選択完了時間、比較応答より前に選択したかを採取する。測定は当該端末のWebView2上で行い、目標値・研究者受入を推定しない。

## 二指標の比較と研究資料出力

2軸は候補IDで結び、各軸の指標・単位・由来種別・条件・出典が同じ登録系列を使う。明示反復があればその平均を採用し、別に集計していない個別値が1件ならその値を採用する。複数の代表値が競合した候補と欠測候補には除外理由を残す。5候補の合成例で、(0,1)、(1,3)、(2,2) の3点からPearson r=0.500となり、横軸欠測1件と不定1件が除外された。点をクリックして候補Bを開き、同じ画面から出力したExcelの数値・除外理由・11個の元記録・試料・原本SHA-256を読み戻した。等号で始まる試料名も文字列として保持した。PNGは1,920×1,200で、実画像の両軸・単位・条件・選択を確認した。[検査結果](docs/evidence/comparison.json)・[出力図](docs/evidence/comparison-figure.png)

300候補・3,900行の合成案件で12反復の平均と独立した1指標を比較した。比較要求への実応答より前に、表示中のボタンから2候補を続けて選び、300点の表示後に最後の選択だけがハイライトされることを確認した。1端末・1走行の計測であり、大規模参照DBや長時間のメモリ使用量は未評価。[操作時刻](docs/evidence/comparison-load.json)

二指標比較を含む配布用ZIPでは、全UI資産を照合してから展開先の実行ファイルを起動した。12本のGUI再走に成功し、ExcelとPNGも実ファイルから読み直した。科学計算・保存等の回帰試験は54件。対応表には受入未確認の条件を明記している。[検証したZIP](docs/evidence/windows/bundle.json)・[比較表の出力例](docs/evidence/windows/comparison.xlsx)・[配布版の負荷試験](docs/evidence/windows/comparison-load.json)

最新のソースを空フォルダに展開し、新しい仮想環境に指定依存を導入した。pip check、54件の回帰試験、ビルド、その実行ファイルでの案件再開と比較図・比較表の出力に成功した。同じWindowsのWebView2を使用した。[クリーンビルド結果](docs/evidence/windows/clean-build.json)

## 構造同士の照合と観察状態

Q2・Q5・Q22・Q24・Q33、R-25・R-26、AC-06・AC-13、V-09・V-10。現在の表示構造と比較構造を明示し、登録配列上で対応した観測Cαだけで剛体最小二乗重ね合わせを行う。同一構成要素は元配列位置を直接対応させ、別構成要素は同点のない配列整列を使う。両構造の鎖・著者残基番号・挿入コード、使用点数、残差を示す。正常例は非共線点の既知剛体移動と、公開抗体の別鎖。境界は欠測・占有率0・代替位置・同点整列・共線点・ギャップ。比較操作で代表構造や測定値を変更しない。

Q33、R-17・R-26・R-30、AC-13・AC-15、V-10。外部で計算済みの構造単位のスカラーを、選んだ構造ID・著者鎖・領域・条件・出典とともに取り込む。候補ごとに代表構造を明示し、候補一覧とPlotsではその構造の値を使う。閲覧と比較の切替は代表構造を更新しない。正常例は同一候補に異なる値を持つ2構造。境界は条件違い、重複行、別候補のID、代表未指定、保存再開である。

Q8・Q9・Q34、R-09・R-34、AC-17・AC-24、V-11。研究者が名前を付け、残基位置、縮尺、比較相手、プロット、構造カメラを保存して案件内で復元する。案件メモおよび代表構造は現在の案件データとして保持する。正常例は表示を切り替えて再起動後に名前で復元。境界は同名、比較なし、過去の保存位置、別案件である。構造PNGは同じ表示の画像で、構造出典・著者番号・比較相手・フィット条件を添える。

1IGTのB/D鎖で、著者残基番号52Aが双方で登録配列53に当たる。表示用座標での全444 CαのRMSD 17.892 Åと、選択範囲1–110のRMSD 0.569 Åを、原本の _atom_site を直接読んで算出した中心化エネルギーと特異値から独立照合した。比較の前提は選択した配列対応とフィット範囲。座標の表示形式はPDB精度である。正しい剛体移動、占有率ゼロ、共線の合成試験も行った。実画面では右側の構造をズームして両側のカメラを照合した。[実測](docs/evidence/overlay.json)・[並列表示](docs/evidence/overlay-parallel.png)・[RCSB 1IGT](https://www.rcsb.org/structure/1IGT)・[Biopython Superimposer](https://biopython.org/docs/1.88/api/Bio.PDB.Superimposer.html)

同じ候補の別ファイルに合成値2.4と7.1をネイティブ選択画面から登録した。表示中の値が7.1のときも候補行・プロット・再起動後の代表値は2.4であり、代表指定を変更して初めて7.1になった。領域・条件・出典は系列の識別に含め、Excel出力に構造ID、構成要素、著者鎖、座標ファイルのハッシュを含める。[実測](docs/evidence/representative.json)・[操作画面](docs/evidence/representative.png)

1IGTの残基・フィット範囲・カメラを名前付きBookmarkに保存した。同名保存の拒否と、別の残基に移って再起動した後の復元を確認した。カメラは8成分を絶対誤差1×10⁻⁶で照合し、保存後に編集したノートも保持した。構造PNGをネイティブ保存し、分子描画の画素と文脈の表示を確認した。[構造画像](docs/evidence/overlay-export.png)

並列ペインの追加後、配布版の再走で、未観察の構造Bに直前の構造Aの回転を持ち越し、入力前にBのカメラを保存する不具合を検出した。保存済みカメラがない場合は単位クォータニオンからフィットし、描画のコールバックでは8成分が実際に変化したときだけ保存するよう修正した。再走では構造AとBと座標なしの構成要素を往復し、各カメラの再起動復元を検査する。

修正版ZIPを一時フォルダに展開し、UI資産のバイト照合と14本の実GUIシナリオを通過した。空フォルダと新しい仮想環境でも58件の回帰試験、依存照合、ビルド、案件の再開、個別カメラと代表構造の再起動復元を確認した。クリーンビルドの再走は `tests/clean_windows.py docs/evidence/windows/clean-structure-build.json` に記録した。同一OS上の確認であり、企業端末や別Windows環境の受入は残る。[配布ZIPの検査証拠](docs/evidence/windows/bundle.json)・[クリーンビルドの結果](docs/evidence/windows/clean-structure-build.json)

Q5・Q19・Q29、AC-02、V-03・V-07。抗体番号付け候補の Immunum 2.1.0 をWindows用wheelのSHA-256をPyPIと照合して一時フォルダに導入した。1IGTの長さ444・214のポリマーと、登録タンパク質AAA58746.1・AAA58747.1の4入力で、領域を結合すると元配列へ戻ることを確認した。2残基の負例は戻り値が存在しても鎖・スコアが未設定で番号は0件だった。コードのMIT表記、コンセンサスの由来とライセンス、IMGT自体のデータとツールの条件を一次資料で照合した。独立した番号・CDR境界・挿入順の突合せ、短い断片・連結ドメイン、バンドルの帰属表示は未検証。検査用wheelは配布物に加えていない。[実測](docs/evidence/numbering-pilot.json)・[配布元のwheel](https://pypi.org/project/immunum/2.1.0/)・[コンセンサスの由来](https://github.com/ENPICOM/immunum/blob/main/resources/consensus/README.md)・[IMGTの利用条件](https://www.imgt.org/about/termsofuse.php)

## IMGT番号と複数鎖の領域比較

Q5・Q19・Q22・Q29、R-19・R-22・R-24、AC-02・AC-06、V-03・V-07・V-09。選んだ登録タンパク質の可変ドメインをローカルで番号付けし、同じ鎖型のドメインをIMGTの番号で比較する。入力は変更していないアミノ酸配列と明示選択したドメイン。出力は元配列位置、IMGT番号、CDR/FR、配列一致数、行間の欠番・挿入位置。番号から元配列と観測済みの構造残基へ移動する。正常例は1IGTの可変重鎖と公式のCDR長 [8,8,11]。境界は負例、既知アンカー、欠番、112側挿入順、複数ドメインと鎖型の混在、案件再開である。

公開3候補として1IGT、1MCP、抗ジゴキシン重鎖を登録し、CDR/FRを選んで比較した。1IGT D鎖についてはIMGT公開図のCDR長 [8,8,11] と十個の番号・残基を手で読み合わせた。IMGT 58のAsnを選ぶと配列53と著者D 52Aが選択され、再開後も候補・領域・残基が復元した。空欄は欠番、頻度の分母は位置を占有するドメイン数とし、全選択数に対する占有数も表示した。2残基の負例には番号が付かない。比較対象を端点・主要アンカーがそろう同鎖型ドメインに限定した。CDR3の挿入順は公式表と合成の番号列で照合し、長い実在CDR3の評価は保留した。[GUI実測](docs/evidence/numbering.json)・[1IGT D鎖の公開図](https://www.imgt.org/IMGTrepertoire/2D-3Dstruct/2D-representations/mouse/IG/1igt/collier1igt.html)・[IMGT挿入順](https://www.imgt.org/IMGTScientificChart/Numbering/CDR3-IMGTposition.html)

Windows用wheelのMITライセンスを収録し、計算に含まれるIMGT/GENE-DB 202641-7由来のスコア行列について、CC BY 4.0の帰属と加工内容をTHIRD_PARTY.mdに記録した。[Immunum 2.1.0](https://pypi.org/project/immunum/2.1.0/)・[IMGTの利用条件](https://www.imgt.org/about/termsofuse.php)

GitHubの成果物は公開用の workspace ブランチに置く。ローカル原本3件へのリンクは公開用記録で文書名に置き換え、原本を含むローカル履歴を公開ブランチの親にしない。公開対象は製品ソース、起動・試験手順、検証済みの公開・合成データによる証拠と要求ID別の進捗である。

番号付けを含むWindows ZIPで、UI資産照合と15本の実GUI再走を通過した。新しい仮想環境に指定依存を導入し、61件の回帰試験、ビルド、案件再開、カメラと代表構造の再起動照合を確認した。ZIP内の番号付けライブラリにMITライセンスが含まれることを確認した。[配布の照合](docs/evidence/windows/bundle.json)・[配布版のCDR比較](docs/evidence/windows/numbering.json)・[クリーンビルド](docs/evidence/windows/clean-numbering-build.json)

## GOI・任意範囲を共通参照で比較

Q1・Q5・Q19・Q29、R-19・R-22・R-23、AC-02・AC-04・AC-05、V-07・V-09。研究者が候補ごとに原本アノテーションまたは元配列の範囲を選ぶ。登録配列からその範囲を採り、先頭の比較対象を共通参照にしてDNA同士またはAA同士を比較する。ギャップ、元座標、分母、観測文字を表示し、列を選ぶと選んだ行の元塩基・残基を開く。テストは3候補の挿入・置換、逆鎖分割注釈、同点対応、異なるアルファベット、差異と欠測、再開を扱う。先頭参照にない異種挿入を同じ相同列に帰属させない。

Q8・Q19・Q32、R-22・R-34、AC-02・AC-24、V-09。観察した領域比較をExcelに書き出し、差異・ギャップだけでなく入力原本、選択範囲、元位置、一致率の分子と分母を保持する。逆鎖の文字と座標、別ファイルのハッシュ、挿入列の帰属を保存後に独立して読み戻す。

Q22・Q29、R-22、AC-02・AC-06、V-07・V-09。番号付けのAPIを再確認すると、1IGT軽鎖の正規終端127と長いCDR3の英字挿入番号が、既存実装の比較条件から外れていた。軽鎖と長いCDR3の表示を修正し、Kabatを選択可能にする。入力は同じ登録蛋白。方式を変えても元位置と著者座標を保持し、重鎖と軽鎖のCDR境界に対応する。IMGTとKabatを同じ表で混ぜない。正常例は公開1IGTの重鎖N53、軽鎖終端、McPC603のKabat挿入。公式番号の照合と、公開のライブラリ例での挿入順を別々に確認する。

3候補のDNAを比較し、異なる長さの1候補だけにある挿入3列を確認した。逆鎖注釈は記録上の12・11・10・9・8・4・3・2・1の順に並び、元塩基8から翻訳残基2・構造A 10Aを選択できた。範囲のGCは既知9塩基中3、比較の一致率は参照に対応する既知9塩基中9。同点経路がある行は比較の一致率を未確定とし、参照にない挿入は比較分母に入れない。Excelには欠番、元位置、鎖の向き、入力ハッシュが出力され、読み戻しで足し合わせずに照合した。[実GUIと復元](docs/evidence/regions.json)・[出力例](docs/evidence/regions.xlsx)

IMGTとKabatを切り替えても1IGTの元配列53、著者番号D 52Aの対応を保持した。1MCPでは公開対応表のKabat 52A・52B・52Cを照合した。公開2FB4のKol重鎖でCDR3が19残基となり、六つの挿入番号が111.1・111.2・111.3・112.3・112.2・112.1の順に並ぶことを確認した。1IGTのκ鎖と2FB4のλ鎖はIMGT終端127として比較対象になった。ライブラリが返す英字挿入はIMGT表示で小数表記に正規化し、Kabatの英字は保持した。[GUI再走](docs/evidence/numbering.json)・[IMGTのKolとMcPC603](https://www.imgt.org/IMGTScientificChart/Numbering/CDRlengths.html)・[CDR3挿入順](https://www.imgt.org/IMGTScientificChart/Numbering/CDR3-IMGTposition.html)・[McPC603のKabat CDR2](https://www.imgt.org/IMGTScientificChart/Numbering/CDR2-IMGTposition.html)

150残基ずつの合成蛋白で3・12・32行を5回ずつ比較した。計算と座標・一致率の集計を合わせた中央値は23.4・97.2・368.4 ms。GUI描画時間・実案件・最長範囲は別途検証する。[負荷記録](docs/evidence/region-performance.json)

最終Windows ZIPを展開し、UI資産の一致と16本の実GUI再走を確認した。領域比較・Excel再読・CDR3挿入・方式切替を再走一覧に含めた。別の新規仮想環境では65件の回帰試験、ビルド、案件とカメラ復元、代表構造の照合を確認した。同一Windows端末での測定である。[ZIP照合](docs/evidence/windows/bundle.json)・[クリーン環境の結果](docs/evidence/windows/clean-regions-build.json)・[領域比較の配布実測](docs/evidence/windows/regions.json)・[番号付けの配布実測](docs/evidence/windows/numbering.json)

## 配列の基本量と構造での疎水性観察

Q3・Q20・Q21・Q22・Q24・Q29・Q35、R-21・R-23〜25・R-29、AC-07・AC-08・AC-21、V-04・V-07・V-09。登録してある配列の全長または指定範囲から、既知塩基中のGCと組成、未修飾の単一蛋白鎖の平均分子量・pI・pH 7の推定電荷・還元状態の吸光係数を見られるようにする。局所GCと残基疎水性を元座標に沿って表示し、そこから対応する構造を選択する。観測済みの鎖に限りKyte–Doolittle値で構造を着色し、選択残基と出所を保持する。正常例は手計算可能なDNA、短い蛋白鎖、公開1IGT。負例は曖昧文字・欠測・曖昧な鎖対応・発現体の共有。表面着色は露出量やSAPの計算と区別する。

Properties の集計範囲は登録全長またはズームで選んだ区間。局所GCは指定位置を中心に最大21塩基を取り、直鎖末端で短縮し、環状配列の原点をまたぐときに同じ塩基を重複計上しない。GCの分母は A・C・G・T の数。質量は線状DNAに5′リン酸を仮定した一本鎖平均質量。蛋白鎖は自由末端・未修飾、ε₂₈₀は還元状態のモデル値。曖昧文字があれば組成に残し、質量など全成分の特定を要する値は欠測とした。[Biopythonの蛋白指標](https://biopython.org/docs/latest/api/Bio.SeqUtils.ProtParam.html)

合成 M-A の平均質量 220.2892 Da を遊離アミノ酸質量の和から水1分子を引いて照合した。末端のpKa 7.00 と 3.55 から得る pI 5.275 と pH 7 の電荷も照合した。合成DNAでは全長の既知24塩基中10がGC、線状末端の局所窓では既知10塩基中10がGCとなった。曖昧文字、全て不明、環状原点、1残基を回帰試験に含めた。

公開1IGTの配列53、Asn、著者D 52Aを元ファイルの対応で照合した。配列トラックの Kyte–Doolittle 値は −3.5。選択した著者鎖を3Dmolのローカルワーカーで van der Waals 表面にし、対応した原子には残基の尺度値、対応外の原子には灰色を使用する。溶媒露出度、表面電荷、凝集の物理量はそれぞれ別の検証を要する。[公開座標](https://www.rcsb.org/structure/1IGT)・[疎水性尺度の原著](https://pubmed.ncbi.nlm.nih.gov/7108955/)

合成5,000塩基・100,000塩基・480残基で、全長集計とトラック生成を各25回測定した。中央値はそれぞれ3.38・60.55・0.96 ms、同じ集計範囲で選択位置だけを動かすと1.55・1.17・0.09 msだった。Python区間のみの測定で、GUI応答と大規模構造描画は別途検証する。[計測結果](docs/evidence/properties-performance.json)

Windows ZIPを新規フォルダに展開し、17本の実GUI再走とUI資産の照合を完了した。1IGT D鎖の表面メッシュで175,602頂点を確認し、D・B鎖の重ね合わせと横並び、配列選択、モデル切替での表面削除、案件再開を確認した。この実操作区間でWebViewのHTTP(S)要求は0件だった。空のディレクトリにステージ済みソースを展開した検証では、新規仮想環境の依存関係、68件の回帰試験、配布ビルド、案件・カメラ・代表構造の再開を確認した。同一Windows端末での確認であり、研究者による実案件評価、SAPと凝集率を結ぶ受入、別端末での配布検証は残る。[操作の実測](docs/evidence/windows/properties.json)・[配布版の画面](docs/evidence/windows/properties.png)・[ZIP照合](docs/evidence/windows/bundle.json)・[クリーンビルド](docs/evidence/windows/clean-properties-build.json)
# 公開SP変異値を配列とプロットで照合

変更前の根拠はQ2、R-10・R-18・R-19・R-22、AC-05、V-09・V-17。研究者はSP変更体の配列・指標を比べ、利用可能なら切断と由来も見たい。AC-05の正常操作は同じ標的モデルのSPを選び、残基差、報告産生値、由来を往復して確認すること。保存境界は同じ候補・配列位置・モデル別値が再起動後に戻ること。境界は統計量・反復数・誤差・切断位置がソースにないときに補わないこと、異なる正規化基準の標的を一つの比較系列に混ぜないこと。

公開一次資料 Ling et al. 2020, *Frontiers in Immunology*, Fig. 4 / Table 1, DOI 10.3389/fimmu.2020.604318 はVκ1配列とP18R/P18S置換、Pertuzumab Vκ1|VH3の相対産生値 112/56/55%、Trastuzumab Vκ1|VH3の240/70/170%を記す。各モデル内のIgE-SP基準は100%。本文の該当説明はこれらを平均値とは呼ばず、n・SD/SEM・SP切断位置も示していない。

変更前の実装は測定レコードをIndividualかMeanに限定する。Meanは画面で「Reported mean」として表示されるため、論文の統計量不詳値をMeanに変換するのは不正確である。変更では統計量不詳の公表値をそのまま表す「Reported value」を追加する。入力は8件のVκ1/IgE SPアミノ酸配列と8件のモデル内正規化値、出力は同一モデル内の比較プロットとSP配列差。SP由来は本文記載だけを表示し、利用可能な切断位置は未報告として残す。実装・GUI実測・残課題は以下に追記する。

### 実装・検証結果

統計量が示されない公表測定値を測定要約として保存できる`Reported`記録を追加した。数値がない値とMeasured以外の出典は受け付けず、n・SD・SEMは空欄のまま保持する。画面は`Reported value`と表示し、`Mean`や個別反復として扱わない。プロット説明と記録一覧を`Summary`/`Value`に一般化し、従来の入力平均・個別値から計算する平均・SD・SEMの動作は維持する。

英語の公開例[配列](examples/public-sp-variants.csv)・[測定値](examples/public-sp-production.tsv)・[出典と制限](examples/public-sp-variants.md)を追加した。8件はPertuzumab/TrastuzumabのVκ1|VH3モデルごとにIgE-SP=100%を基準とする報告値であり、モデル間の正規化を同一系列に混ぜない。Vκ1はTable 1掲載配列、P18R/Sは記載された位置18の単一置換から再構成した配列である。SP由来は記事本文の記述をコンポーネント名に残し、切断位置・統計量・n・誤差は補作していない。

実画面でPertuzumabの100/112/56/55%、Trastuzumabの100/240/70/170%が別々の指標系列に表示され、候補選択で配列が開くことを確認した。P18RとVκ1配列の差は残基18に一致し、プロット点をマウス選択するとP18S候補へ移る。記録詳細では8値が`Reported`、n/SD/SEMは空欄である。案件を閉じて開き直した後もP18S・位置18・Trastuzumab指標が復元され、70/100/170/240%の4点を再表示した。製品名と変異名が一覧・横軸で読めるよう候補名を短くし、由来は配列コンポーネントへ分けた。ソース/配布版ともWebView2 158.0.4370.45、GUIエラー0件である。[ソース実測](docs/evidence/windows/ac05-public-sp-20261202/source/public-sp-replay.json)・[配布実測](docs/evidence/windows/ac05-public-sp-20261202/package/public-sp-replay.json)・[ソース再開画面](docs/evidence/windows/ac05-public-sp-20261202/source/public-sp-reopened.png)・[配布再開画面](docs/evidence/windows/ac05-public-sp-20261202/package/public-sp-reopened.png)・[配布版プロット](docs/evidence/windows/ac05-public-sp-20261202/package/pertuzumab-sp-plot.png)・[位置18比較](docs/evidence/windows/ac05-public-sp-20261202/package/p18r-sequence-difference.png)・[Reported値の詳細](docs/evidence/windows/ac05-public-sp-20261202/package/reported-value-records.png)。全119回帰試験と`build.ps1`が成功した。

論文はCC BY 4.0であるため、例示データの出典・帰属を同梱文書に記載した。AC-05は一部検証のままにする。実データでの完全なGOI対応と、原文・入力データで利用できる実測切断位置の照合が残る。論文記載で切断位置が欠けていること自体は補完しない。[一次資料](https://www.frontiersin.org/journals/immunology/articles/10.3389/fimmu.2020.604318/full)

## 2026-12-02 AC-06 実データ再走（変更前）

原回答の引用を除き、確認結果は以下に記す。一次論文のC098/C099成熟ペアと登録Fab構造を使い、variant CDR差の選択→一意な参照配列位置→参照Fab構造→variantへの復帰を実GUIで確認する。入力は論文Fig. 6のC099重鎖F27I等とRCSB 7N3G/7N3Hの登録Fab重鎖・軽鎖配列/mmCIF、出力は配列上の差、IMGTと生配列位置、PDB author残基、参照/variant双方の座標対応、構造ファイル名、選択状態と再開記録。正常例はC099のF27IをC098へ一意に対応させ、7N3G Chain HのF27を表示してC099/7N3Hへ戻ること。境界例は構造座標のない登録配列位置が「座標なし」とされること。論文上のクローン成熟・考察を単独変異実験や構造因果の証拠に置き換えない。データと画面を用意する前に、PDB実配列の差分、IMGT位置、鎖/著者残基番号、観測残基を独立照合する。

### 実施結果

公開配列例[CSV](examples/public-maturation-pair.csv)と[出典・読込手順・解釈境界](examples/public-maturation-pair.md)、再走用GUIスクリプト[public_maturation_reference_replay.py](tests/public_maturation_reference_replay.py)を追加し、READMEから利用手順を参照できるようにした。配列はRCSB PDB 7N3G/7N3HのFab重鎖・軽鎖エンティティから抽出し、実験構造の出典とCC0 1.0区分を記録した。配布ZIPには英語のCSV/説明ファイルを含め、mmCIFは同梱しない。利用者が取得・指定してローカルに読み込む。

PDB登録重鎖230 aaはC099→C098で一意に230列対応し、ギャップなし・7差分だった。論文記載のF27I_HCは、C099 I・配列27→C098 F・配列27に一致する。C099はIMGT 28 / CDR1 / 配列27であり、7N3H author Chain H residue 27と7N3G author Chain H residue 27へそれぞれ独立に対応した。PDBの登録配列→author residue scheme→観測atom位置を各鎖で照合し、C099重鎖の登録配列位置1と230を座標なしにした。参照からvariantへの転送に曖昧な最適アラインメントはない。

Windows実GUIでC099/7N3Hの変異位置を選び、C098/7N3G参照へ移動し、参照候補名・参照リンク・PDB・Chain H・位置27を確認してC099へ戻した。参照状態で保存・再起動した後もC098/7N3Gと「C099を参照する」表示が戻り、variantへの復帰も成功した。ソース版/配布版それぞれの通常・再開GUIはWebView2 158.0.4370.45、例外0件。画面を目視し、両版で選択対象・7N3G/7N3Hの識別が一致することを確認した。[全実測JSON](docs/evidence/windows/priority-two/ac06-c098-c099-20261202/workflow.json)・[配布版の差分と参照構造](docs/evidence/windows/priority-two/ac06-c098-c099-20261202/package/aligned-f27i.png)・[配布版の参照構造と同定](docs/evidence/windows/priority-two/ac06-c098-c099-20261202/package/germline-reference-cdr1-7n3g.png)・[再開後の参照状態](docs/evidence/windows/priority-two/ac06-c098-c099-20261202/package/reopened-c098-reference-7n3g.png)。全119回帰試験が通過し、`build.ps1`で作ったZIPは35,981,844 bytes、SHA-256 `1268b5b6ba79c10a41467f6c940a25b10f177efb3851f143af4e3f7641a5d02b`。ZIP内の同梱例も検査した。

このC098/C099例では、AC-06の選択残基対応と参照/variantの識別を確認した。ただし自然に成熟したクローン群であり、単独F27Iの構築変異体ではないため、変異の因果効果や予測構造の正しさは主張しない。測定値・実験条件を追加していない。AC-07/08、AC-05の残課題を含む製品全体の合格とは扱わない。

## 2026-12-02 外部位置指標の取込（変更前スコープ）

対象は聞き取りQ2-1・Q3-1・Q4・Q5、R-17・R-23・R-25・R-30・R-32、AC-07・AC-08、V-04・V-07・V-09・V-12・V-17。AC-07/08の公開候補は、測定・配列・構造・計算指標の同一性、取得条件、再配布可否を別々に確認する。入手できない配列や構造、未報告の条件・統計量は再構成しない。

変更対象は、外部ツールが出力した配列座標付き数値トラックを、選択中の登録DNA/タンパク質配列に結びつける取込経路。入力は1-based登録配列位置、指標名、数値、単位、条件、出典を持つTSV/CSVと元ファイル、出力は元ファイルのSHA-256・行番号・取込日時・条件を保持した保存レコード、および配列上の数値トラックと対応残基の構造表示。正常例は単一鎖の連続座標を取り込み、残基選択から同じ配列位置と観測済み構造残基へ往復し、保存後に再開すること。境界例は欠測値をゼロ扱いしないこと、座標範囲外・重複・非有限値・曖昧な鎖対応を拒否または明示すること。外部指標をアプリ内計算値と誤認させず、Kyte–Doolittle疎水性を露出量・SAP・凝集率として表示しない。

### 実装・検証結果

CSV/TSVファイルとTSV貼付の両経路を追加した。入力列は`position, symbol, metric, value, unit, conditions, source`で、配列位置は1始まり。取込前に選択した登録配列の位置・残基記号と1行ずつ照合し、範囲外・記号不一致・重複・非有限値を拒否する。空欄は欠測として保持する。保存時は元バイト列、SHA-256、ファイル名、行番号、取込日時、条件、出典を保持する。Propertiesに選択可能な外部トラックを表示し、数値範囲と単位、欠測色を示す。位置を選ぶと配列の選択と既存の配列–構造対応が連動する。外部指標値自体で構造を着色する機能はまだ接続していない。

単体・回帰試験127件が通過し、Pythonコンパイル、JavaScript構文、`git diff --check`も通過。1IGTの登録重鎖とRCSB mmCIFを用いたWindows GUI再走はソース版・配布版とも通常起動と終了後再開に成功した。両版で位置53のNがChain Dのauthor residue 52A（ASN）へ対応し、外部トラック値1.25・単位`fixture units`を同じ選択位置に表示した。位置52の欠測は数値0とせず`No value recorded`とし、元TSVバイト列とSHA-256の一致を保存DBで照合した。GUIのトラック選択は再起動後に復元した。テスト用の3点の数値は合成フィクスチャであり、実験値・SAP計算値ではない。画面例：[ソース版プレビュー](docs/evidence/windows/priority-two/external-position-metrics-20261202/source/position-track-preview.png)・[ソース版連動画面](docs/evidence/windows/priority-two/external-position-metrics-20261202/source/position-track-linked.png)・[配布版プレビュー](docs/evidence/windows/priority-two/external-position-metrics-20261202/package/position-track-preview.png)・[配布版連動画面](docs/evidence/windows/priority-two/external-position-metrics-20261202/package/position-track-linked.png)。再走結果：[ソース版JSON](docs/evidence/windows/priority-two/external-position-metrics-20261202/source/position-metrics-replay.json)・[配布版JSON](docs/evidence/windows/priority-two/external-position-metrics-20261202/package/position-metrics-replay.json)。WebView2は両版158.0.4370.45、画面例外0件、非ループバック通信0件（ローカルループバック要求を除く）。

WindowsはOS選定ポートにEdge/WebView2の拒否対象6669を返すことがあり、配布版再走が`ERR_UNSAFE_PORT`で失敗した。製品コードではなくGUI再走の起動条件であることを画面とローカルURLから確認し、再走スクリプトはOS任せのポート選択をやめて49152–65535から空きを選ぶよう修正した。修正後のソース・配布再走結果を以下のJSONへ記録する。

`build.ps1`でWindows配布物を再構築した。ZIPは35,987,031 bytes、SHA-256 `957EF785C265A1EB21C5B519891A7AE95D278FE83E7A59080D7C02B5FCDD95D6`。配布版での実GUI再走はこのビルドから起動した実行ファイルを使った。

AC-07は部分確認であり、全合格にしない。次節のGDPa1実データ再走により、同じ候補のReported Titerと重鎖CDS由来CAIを二軸Plotで対にし、Plot点からDNA/CDS・保存値へ戻る経路は実測した。しかし候補は2件のみで、RNA指標、測定条件、反復、誤差は元資料にない。画面に表示されたPearson r=1.000は2点の算術結果であり、相関の科学的意味や予測妥当性を主張しない。AC-07は未合格。AC-08も未合格で、SAP/凝集率の比較は確認していない。合成位置トラックは公開実データの代替証拠にしない。

## 2026-12-03 AC-07 コドン指標の実装（変更前スコープ）

対象は聞き取りQ1・Q4・Q11・Q35・Q42、R-04・R-05・R-18・R-19・R-27・R-29・R-32・R-37、AC-04・AC-07、V-07・V-09。現在の実データGUI再走では測定値から配列差・構造へ往復し、再開できる一方、CAI/tAIとコドン使用の内部計算がなく、AC-07の実験値との同候補プロットが未成立である。RNA指標と実験条件が揃った公開例も未確認なので、今回それらを捏造・代替しない。

変更対象はローカル登録DNA中の、入力翻訳と完全一致する全長の標準核コードCDSを選択し、ヒトまたはマウスの固定参照条件でコドン使用頻度・CAI・tAIを明示的に算出する経路。入力は元DNA、確定済みCDS座標/鎖/分割、翻訳、遺伝暗号、宿主選択。出力はコドン別頻度、CAI、tAI、入力ファイルと配列のSHA-256、対象CDS/座標範囲、宿主、参照資産の版とSHA-256、手法、アプリ版、算出日時を保持したローカル結果で、実験値と同じ候補のPlot系列へ渡す。CAIはFDA HIVE CoCoPUTs object 537（2021-09、RefSeq全ゲノムCDS、taxid 9606/10090、genomic）の使用頻度基準として明示し、高発現遺伝子限定CAIとは呼ばない。tAIはdos Reis et al. 2004の標準コード表、係数とゼロ重み補正を固定し、GtRNAdb Data Release 22の高信頼核tRNAコピー数をゲノム上の代理値として明示する。両値を発現量やCHO参照値とは同一視しない。

正常例は正確な順鎖・逆鎖・join CDSで算出し、ヒト/マウスの値が参照選択で変わり、保存後に開き直しても同じ方法・系列・配列対象を確認できること。境界例は未注釈、部分CDS、曖昧塩基、非標準遺伝暗号、翻訳不一致、終止位置不整合を計算不可として理由を表示すること。開始Met・Trp・終止コドン等の除外範囲とゼロtRNA重量補正を検証し、計算値をReported実験値へ混ぜない。データの公開ライセンスは同梱・配布前に別途確認し、確認されていないライセンスを断定しない。

追加する実データGUI再走は、手元に保存済みの公開GDPa1二抗体CSVと配列/構造を入力し、実測Reported Titerと同じ候補の重鎖DNAについてCAI/tAIを計算する。候補別コドン指標のPlot点から元の重鎖DNA・CDS・保存値へ戻り、翻訳配列/構造と既存Titer表示を維持し、再起動後にも同じ値・対象・参照条件を確認する。入力にはRNA配列予測値・測定条件・反復・誤差がないため、それらを補作せず、二候補からの相関・予測性能・AC-07全体合格は主張しない。ソース版とWindows配布版の通常起動/再開を分けて記録する。

この再走で、コドン結果を開くと4ペイン上段のPropertiesが配列操作領域を押し縮め、CDSの翻訳移動ボタンを通常クリックできない配置を確認した。変更対象はPropertiesを上限付きの内部スクロール領域にし、配列本体と翻訳操作へ同時に視線・ポインターで到達できるレイアウト。正常例は1360×900で1410 ntのGDPa1 DNA、プロパティを表示したまま配列上のCDS操作を実行。境界は短い配列で不要な空白を作らず、長い参照詳細はProperties内だけでスクロールできること。対象はQ1・Q5・Q20・Q21、R-07・R-08・R-19・R-20・R-23・R-27、AC-03・AC-04・AC-07、V-09。

再開後GUIで保存済みCAI/tAIと同じDNA/CDSを確認し、DB上の元測定値と新しい算出値を`kind`で別々に照合する。回帰試験では実験記録4件の値・Reported状態・空のn/errorに加え、2候補×2指標の算出レコードとPlot対象をそれぞれ検証する。今回の再走で旧検査が観察値の総数を4件に固定しており、新規の算出観察を混同して数えていたため、出所種別を分けて判定する。

コード経路の再点検で、既存レコードは保存時に重複を抑止するが、算出関数自体は毎回先に再実行していることを確認した。R-32に沿い、DNA component・CDS・host・配列/参照ハッシュ・手法/ソフトウェア版が一致する保存済み結果を計算前に返し、対象配列・条件・版のいずれかが変わった場合だけ再計算する。正常例は同じ案件での2回目の要求が保存レコードを返し、計算関数を呼ばないこと。境界例は別宿主または異なる配列/参照/版を既存結果へ誤結合せず再計算すること。対象はQ11・Q35・Q42、R-29・R-32、AC-04・AC-07、V-07・V-09。

実データ再走を完走した後、CAIを単独の候補系列にするだけではAC-07の「実験値とコドン指標の探索」に足りず、Titer×CAIの2軸プロットから元DNA/CDSへ戻れることも必要と判断した。現在の比較計算は各候補の値だけを保持し、計算系列のcomponent/CDSを落とすため、変更対象は一意な配列計算系列のcomponent・feature_indexを比較点まで引き継ぎ、クリックで厳密なDNA/CDSを開くこと。正常例はGDPa1のTiter×human-reference CAIで2候補を対にし、Trastuzumab点から重鎖CDSへ移ること。欠測または同候補に複数の計算対象がある境界では、一意に定まらないfeatureを選択扱いしないこと。二点・未報告条件のデータに相関の科学的意味や予測性能を主張しない。対象はQ3・Q4・Q11・Q35・Q42、R-18・R-27・R-29・R-32、AC-07、V-07・V-09。

### 実装・検証結果

比較系列の値・由来とともに、各軸の配列component/CDS indexを候補ペアへ伝搬する。二軸でcomponentが食い違う場合はリンクを作らず、複数値でCDSが一意に決まらない場合はPlot選択からfeatureを指定しない。Plot点のクリックは対象DNAとCDSを同時に選び、候補、配列、Propertiesの保存済み値を更新する。比較WorkbookにもX/Y系列のsequence componentとCDS feature index、Plot対象を出す。共通系列取得のデータ形状を変更したため、参照分布比較の読取部も同じ形式に追従させた。

GDPa1公開資料のBevacizumab/Trastuzumab 2候補で、Titer×human-reference CAIをソース版とWindows配布版の双方で操作した。両点の散布、TiterとCAIの単位・由来、Trastuzumab点からHeavy chain DNA/CDS 1への移動を確認した。選択した候補・軸・DNA/CDSと計算済みCAI/tAI/GCは`.ais`再開後も復元し、保存値と一致した。既報Titer/SEC %Monomerは`Reported`のまま保持され、未報告のn/errorを空欄で維持した。PNGでTiterとTiter×CAIのPlot、構造画像を出力し、Trastuzumab重鎖FASTAが元成分と一致することを照合した。

ソース版・配布版それぞれ通常起動と再開を実施し、4回ともWebView2 158.0.4370.45、GUI例外0件。散布図のPlot click customdataにはTrastuzumab候補ID、Heavy chain DNA component ID、feature index 0が入り、再開後も同じ対象へ戻ることを確認した。[公開可能な検証サマリー](docs/evidence/windows/priority-two/gdpa1-codon-titer-link-20261203/summary.json)。入力由来の数値を含む詳細JSONと実画面キャプチャは端末内に保持し、GitHub用の記録からは除外した。初回再走ではテストが閉じたPropertiesを開く前に値を読む誤り、次の再走ではDNA選択後に無効化されたStructure exportを押す順序誤りがあった。検査手順を研究者の画面操作に合わせて修正し、最終再走を完了した。

全146回帰試験、Pythonコンパイル、JavaScript構文、`git diff --check`が成功。`build.ps1`でWindows配布物を再構築し、ZIPは36,010,890 bytes、SHA-256 `A5C0751F03F3D054629066DC9E8F9038C42FD69ED05D0999E0543C911C76817A`、実行ファイルSHA-256 `E65E0B0D8133B03E0DCE2CC346121147FD409FFDAE7E21D1BFC9A66C6FD07D17`。最終GUI再走は当該実行ファイルを使用した。

追跡上の状態：R-18/R-27の同候補散布と双方向選択をこのシナリオで確認。R-29/AC-04は標準核CDSのコドン頻度・CAI/tAI/GCと結果保持まで部分確認。後続のRNAfold実装記録で局所RNA予測・位置トラックの実装とソース/配布版GUIは確認したが、同義コドン設計の一連の比較・成熟AA一致を含むAC-04全体は未確認。AC-07もRNA実測データとの統合がなく部分確認で、合格にしない。R-32の完全一致計算結果再利用は単体試験で確認。V-07はCAI/tAIとRNA指標の定義・境界計算まで部分確認であり、他手法・統合受入が残る。ヒト/マウス参照プロファイルの再配布・商用利用条件は公式ページで明示を確認できず、`THIRD_PARTY.md`のとおり未解決。GDPa1のCSV・mmCIF原本とローカル案件は配布物に含めていない。研究者本人の受入、長時間メモリ、複数モニター/DPI、大規模負荷試験は今回の確認対象外。

## 2026-12-03 AC-07 RNA構造・位置トラック（変更前スコープ）

対象は聞き取りQ2・Q3・Q4・Q11・Q20・Q35・Q42、要求R-23・R-27・R-29・R-32・R-37、AC-04・AC-07、V-03・V-07・V-09。CAI/tAIに加えてRNAfold由来の構造・エネルギーと位置依存情報を必要時に確認し、Plot・元配列・構造へ往復したいという要求を扱う。過剰設計を避け、任意パラメータ編集やサーバー計算は加えず、固定の説明可能な標準条件を明示操作で計算する。

入力は登録済みDNAと翻訳が検証済みのCDS、範囲（whole CDS・現在の可視DNA範囲・ユーザー選択DNA範囲）、5′→3′のCDS転写配列、および固定条件（37°C、RNAfold MFEの標準エネルギーパラメータ、RNAplfold W/L=min(70, 範囲長)、u=1）とする。既知のCDS exonだけを転写方向へつなぎ、部分開始塩基を除き、入力DNA上の各塩基座標を保持する。選択範囲にCDS塩基がなければ計算しない。出力はRNAfold構造・MFE（kcal/mol）、RNAplfold由来各塩基の局所1塩基非対合確率、DNA上の1-based位置対応、入力/転写配列ハッシュ、CDS/範囲/鎖、温度・window・span・ulength等の条件、ライブラリ/手法/アプリ版、算出日時とし、SQLiteへローカル保存する。MFEは配列依存の折り畳み予測値であり、mRNA量・半減期・翻訳速度の測定値とは表示・解釈とも区別する。局所確率はRNAplfoldの窓付き平衡確率であり、MFE局所エネルギーや実測構造と呼ばない。

正常例は順鎖・逆鎖・join CDSで転写順と元DNA位置を独立照合し、同一条件再要求が保存値を再利用し、配列・領域・条件・ライブラリ版が変われば再計算すること。MFEの算出値を同じ候補のSequence computed系列としてPlotからCDSへ戻し、塩基確率は元DNAの位置トラックに保つ。塩基確率をアミノ酸構造上の残基物性として平均着色しない。RNA塩基から注釈codon、翻訳残基、構造座標への往復は既存の正確な位置対応を使う。案件再開後も対象・値・条件を復元できること。境界例は翻訳未検証/未注釈CDS、範囲外・CDS外・配列長0、曖昧な塩基、対応長/確率が不正なライブラリ出力を明示理由で拒否し、reported observationを変更しないこと。RNAfoldおよびデータ/コードのライセンス区分は第三者構成として明示し、商用再配布可否は別途確認する。今回の公開GDPa1データにRNA測定・条件はないため、RNA値・相関・予測妥当性を補作せず、AC-07全体合格とはしない。ソース版と配布版の実GUI、保存再開、Plotリンクを別途実測する。

実装着手後の科学的対応確認で、位置依存RNA確率を残基ごとに平均して構造へ投影する初期案は採用しないと記録した。単一塩基のRNA確率はアミノ酸や蛋白質表面の測定・物性ではない。DNA配列の選択を既存の注釈CDS/翻訳/構造対応へ渡して構造残基を示し、RNA確率そのものは元の転写塩基位置に表示することで、別単位間の意味を混同せず研究者の往復を保つ。

### 実装・検証結果

`antibody_insight/rna_metrics.py`にViennaRNA 2.8.0によるRNAfold MFE/構造とRNAplfold u=1の位置確率を追加した。verified CDSだけを使い、順鎖・逆鎖・join・`codon_start`を扱い、転写順RNA位置からDNAの1-based座標へ対応する。計算結果・条件・配列ハッシュ・ソフトウェア版と位置トラックをSQLiteへ保存し、同一入力では結果を再利用する。MFEは`Sequence computed`としてPlotと完全一致CDSへ戻り、pUはDNA塩基トラックに限って表示する。

実装初期の`fold_compound.probs_window` Python callbackは、2 nt範囲計算後に続くBiopython GenBank解析でWindows access violationを再現した。ViennaRNA公式の`pfl_fold_up`が返す1-based確率行列を使用し、行数・確率・モデル既定値を照合する形に変更した。同じ回帰プロセス内で短い範囲計算後にGenBankを再解析できることを含め、全試験で再走した。2 nt範囲では塩基対を作れない既定turn条件のため各pU1は1.0となる。

RNA pUを残基物性として扱わず、DNA塩基8 → 翻訳残基2 → 構造author Chain A / 10A → 同じDNA塩基8へ戻る。単一塩基から移動した時も元の塩基位置を保存し、ペプチド側で別残基を選んだ場合はその残基のコドンへ戻す。位置トラックの選択はコンポーネントごとに保存し、DNAとペプチド間の移動でRNAトラックを失わない。

ソース版とWindows配布版のWebView2 158.0.4370.45で、合成比較プロジェクトの初回起動・再開を操作した。選択範囲DNA 8–9の2塩基計算、MFE Plotから別候補を経て元のDNA/CDSへ戻る操作、pU1トラックから塩基・構造間の往復、同一候補内の別DNA成分へ移動後に元のRNA値・トラックを復元する操作、再開後のDNA範囲・値・トラックを照合した。両版ともJavaScript page errorは0件。実画面は[ソース版の塩基→構造](docs/evidence/windows/priority-two/rnafold-20261203/source-release-candidate/rna-base-to-structure.png)、[配布版のRNA/Plot](docs/evidence/windows/priority-two/rnafold-20261203/package-release-candidate/rna-folding-and-local-track.png)。機械出力は[ソース実測](docs/evidence/windows/priority-two/rnafold-20261203/source-release-candidate/desktop.json)・[配布実測](docs/evidence/windows/priority-two/rnafold-20261203/package-release-candidate/desktop.json)。

回帰156件、Pythonコンパイル、全UI JavaScript構文、`git diff --check`、`build.ps1`が成功した。配布ZIPは38,393,757 bytes、SHA-256 `2E19AA1C74D95D7F4337BE268FD5B0E8F40C88842AF06F889F732775F606A048`。配布フォルダでRNA拡張モジュール、`viennarna.libs`、ViennaRNA `COPYING`の存在を確認し、その実行ファイルで上記GUIを完走した。再現条件・試験対象・未検証範囲は[RNA実測記録](docs/evidence/windows/priority-two/rnafold-20261203/summary.ja.md)に記録した。

本変更で追跡するのはR-23（塩基位置トラック）、R-27（同一指標のPlot往復）、R-29（内部RNA計算）、R-32（条件付き保存・再利用）、V-03（第三者条件）、V-07（計算定義）、V-09（塩基から構造への位置対応）。この合成実測はAC-04の同義コドン設計検証を代替しない。AC-07は部分確認のままで、GDPa1公開CSVには対応するRNA測定値・実験条件がなく、予測妥当性・発現相関を検証していない。ViennaRNAの原文ライセンスは配布物へ含めたが、商用製品への組み込み・有償再配布の確認は未了である。

## 2026-12-03 RNAfoldの部分CDS境界対応（変更前スコープ）

対象はQ1・Q2・Q4・Q11・Q20・Q35・Q42、R-29・R-31・R-32・R-33、AC-04・AC-07、V-07・V-09。RNAfoldはDNA登録成分上の、原配列と翻訳の対応が検証された注釈CDSだけを対象とする。コドン指標の「全長CDS」制限をRNA計算へ流用せず、GenBank等で妥当な部分CDSも、注釈座標内に完全な翻訳コドンがある範囲だけ計算する。

正常例は全長の順鎖・逆鎖・join・codon_start CDS、およびタンパク質翻訳と座標が検証された部分開始CDS。境界例は5′境界のみ部分、3′境界のみ部分、両端部分、部分末端コドン、停止コドンなし、翻訳不一致、曖昧塩基、CDS外範囲とする。出力は転写方向のRNA、ViennaRNA構造/MFE、各計算塩基から元DNA座標への一対一トラック、条件・ハッシュ・ソフトウェア版・部分境界表示を既存SQLite分析として保存する。stopを含む場合は翻訳済み注釈stopだけを使う。部分境界の未翻訳塩基・frame offset塩基を折り畳みに足さず、欠損配列を推測で補わない。選択範囲に対応する完全注釈塩基がなければ計算しない。RNA予測を実測mRNA値と解釈しない。

## 実装・検証結果

`imports.read_feature`はGenBankの転写方向における5′および3′ fuzzy boundaryを保持し、翻訳との一致が検証できた部分CDS座標を登録するようにした。`rna_metrics._verified_cds`はコドン指標の全長判定から独立し、全翻訳残基および注釈terminal stopの3塩基座標を検算する。停止コドンのない配列では、翻訳対象外となる末端1–2塩基だけを除外できる。5′/3′の部分境界は計算対象名と保存条件に記録するため、表示上も「whole CDS」と誤認させない。

これに伴い、共通CDS選択肢でコドン指標とRNAfoldの可用性を別々に表現する。全長コドン指標が計算不可な部分CDSでも、verified translationがあればRNAfoldを選択できる。RNA計算時には座標と翻訳を再検証し、UIの可否表示だけを信頼境界にしない。

合成GenBank境界例で5件の正常経路（順鎖/逆鎖の部分5′、両端部分、順鎖/逆鎖の部分3′）を照合し、終端未翻訳塩基の除外、RNA位置とDNA 1-based位置の一致、部分境界ラベルを確認した。CDS末端の非翻訳塩基選択は拒否する。局所単体試験32件、全回帰163件、Python compileall、UI全JavaScriptの`node --check`、`git diff --check`が成功した。

公開Nucleotide記録ON086941.1（LC-CAB-F52抗SARS-CoV-2軽鎖可変領域、NCBI記録上mRNA、316 nt）を直接取得して注釈と配列を検算した。GenBank feature `<1..>316`、protein UOL67253.1、105 aaから315 ntの完全翻訳codonを対応付け、316番目の部分塩基を除いてRNAfoldした。MFEはこの配列・固定条件下で−91.4 kcal/mol。これはViennaRNAの予測値であり、実験値ではない。原記録のSHA-256、転写配列ハッシュ、境界・位置数は[公開記録照合JSON](docs/evidence/windows/priority-two/rnafold-20261203/partial-cds-source/public-record-check.json)へ保存した。記録自体がmRNAなので、製品のDNA import GUIを通った結果ではない。mRNA形式の製品取込を検証済みとはしない。

合成DNA GenBank fixtureを使ったWindows GUIでは、部分5′/3′境界の明示、6 ntのRNA計算、位置トラック保存、アプリ終了後の同分析・トラック再開を確認した。初回GUI再走は対象コンポーネント未選択を考慮していない試験手順で失敗したため、実画面上のDNA選択を先に行う形へ直して再走した。ソース版・配布版WebView2 158.0.4370.45とも初回/再開のJavaScript page errorは0件。再走は`tests/partial_cds_replay.py`で再現できる。画面と機械出力は[ソース版の部分CDS画面](docs/evidence/windows/priority-two/rnafold-20261203/partial-cds-source/partial-cds-boundaries.png)・[配布版の部分CDS画面](docs/evidence/windows/priority-two/rnafold-20261203/partial-cds-package/partial-cds-boundaries.png)・[ソース版GUI記録](docs/evidence/windows/priority-two/rnafold-20261203/partial-cds-source/desktop.json)・[配布版GUI記録](docs/evidence/windows/priority-two/rnafold-20261203/partial-cds-package/desktop.json)。

全163回帰試験、Python compileall、UI全JavaScriptの`node --check`、`git diff --check`と`build.ps1`が成功。現行Windows ZIPは38,395,936 bytes、SHA-256 `5B85A0C2062AB50114987E2719947925C1EABAAB1B1A13287032E53D63018E8B`。配布先のRNA拡張、ViennaRNA DLL群と原文`COPYING`を再確認し、この実行ファイルで上記GUI初回/再開を完走した。

AC-04（同義コドン設計一連）とAC-07（同一実験系の測定値・配列・構造・位置指標・元プロットを結ぶ受入）は本変更で代替せず、未合格のまま維持する。NCBI公開記録にRNA量、半減期、翻訳速度の測定はなく、相関・発現予測の妥当性は未検証。ViennaRNAの商用組み込み・有償再配布許諾も未解決である。

## 2026-12-02 外部位置指標による構造着色（変更前スコープ）

対象は聞き取りQ5・Q24、R-23・R-24・R-25・R-30・R-32、AC-08、V-09・V-17。すでに取り込んだ配列位置依存指標を、同じ登録配列に対して一意に対応する構造残基の色へ反映する。入力は選択中コンポーネントに登録済みの外部トラック、出力は選択トラック名・単位・全体範囲・欠測凡例を伴う構造着色と、残基選択の継続。正常例は疎な値と欠測を含むトラックをmmCIFの対応残基へ着色し、配列選択・構造選択・保存再開後も同じ対象を指すこと。範囲外、非対応残基、欠測、他鎖は灰色にし、選択候補以外の重ね合わせ構造へ値を転送しない。Kyte–Doolittle等の内蔵指標と外部指標を区別し、測定値や露出量と誤表示しない。10001残基を超える配列では全トラックを構造色用に取得せず、構造着色選択肢を提供しない。

### 実装・検証結果

Structureペインに`Imported position track`を加えた。選択トラック名・単位・全体値域・欠測/未対応の灰色を凡例に表示する。登録配列位置から、構造データが持つ著者鎖・残基番号・挿入コードの一意対応を引き、対応する構造だけを値域に沿って着色する。欠測、座標未観測、対象外鎖は灰色。重ね合わせた別候補構造には値を転送せず、その候補自身の通常色を維持する。内蔵疎水性カラーとは独立して切り替わる。配列選択からの`Focus residue`も実画面で照合した。長さ10001残基までのトラック全体を使い、それを超える配列では選択肢を出さない。

公開構造1IGT Heavy chainのChain Dを使い、値のない配列52、値1.25の配列53、値−0.5の配列54を含む合成トラックでソース版とWindows配布版の実GUIを再走した。配列53 Nがauthor residue 52A ASNへ対応し、配列52/53/54の配列セルと表面色がそれぞれ灰色/橙色/青色で一致すること、他鎖が灰色であること、選択残基へカメラが移ることを確認した。プロパティ表示を閉じても選択が維持され、Structure着色を含めて案件を終了・再開した後も復元した。初回再走で再開直後の初期化が保存カラーを消す不具合を発見し、配列詳細が未ロードの間は設定を保持するよう修正して再走した。両版ともWebView2 158.0.4370.45、通常/再開GUIの例外0件、外部ネットワーク要求0件。[ソース実測JSON](docs/evidence/windows/priority-two/external-position-metrics-20261202/source/position-metrics-replay.json)・[配布実測JSON](docs/evidence/windows/priority-two/external-position-metrics-20261202/package/position-metrics-replay.json)・[構造カラー画面](docs/evidence/windows/priority-two/external-position-metrics-20261202/package/position-track-structure-color.png)。

全127回帰試験、Pythonコンパイル、JavaScript構文、`git diff --check`が成功した。`build.ps1`が成功し、配布ZIPは35,988,842 bytes、SHA-256 `61C93452D411EA223AEBCA92B1F9B8028F7F0955B939164EA67A3AAA7A68AE80`。この配布版の実行ファイルで上記GUI再走と再開を完走した。最終コードでのソース版GUI再走も再成功した。

このGUIの位置指標値は画面・色・保存再開を検査する合成フィクスチャであり、実験測定値やSAPではない。AC-07/08に必要な同一実験系の測定値・配列・構造・位置指標・原プロットを結ぶ公開データ根拠は依然未確認。利用者が保有する計算トラックを実データへ安全に接続する機能はできたが、公開または利用可能な実験値で発現量/凝集と位置指標を同一案件内で比較して原プロットへ戻る科学ワークフローの実測は残る。

## 2026-12-03 優先度4 Library・Design 現行版統合再走

対象はQ1・Q2・Q6・Q15・Q19・Q26・Q27・Q34、R-06・R-09・R-12・R-14・R-19・R-22・R-33・R-36、AC-11・AC-16・AC-17、V-07・V-09・V-11・V-12。Biopython 1.88配布テストのSnapGene `.dna`（sample-d、環状境界）と明示注釈付き合成DNA/ペプチドを使い、Library登録・出典保持・比較・Project再利用、Design差分、翻訳/フレーム境界、Undo/Redo、FASTA納品を現行のソース版とWindows配布版で一通り操作した。実在抗体の配列や効果を表す入力ではない。

ソース版・配布版ともWebView2 158.0.4370.45、再走`pass=true`、JavaScript page error 0件。SnapGene 1000 nt・4 annotationの原本SHA-256と元バイトをProject/Libraryで照合し、feature/線状・環状topologyを保持した。Library DNAとProject配列の比較・再利用後も出典SHAを維持し、位置201への1塩基挿入後の1001 nt FASTAが設計配列と一致した。別シナリオで注釈`sig_peptide`のLibrary登録・83.3%配列比較・出典付き再利用・SP置換後CDS翻訳`MAMA`/成熟配列`MA`を照合した。成熟peptide内の1 codon欠失はCDS/成熟配列注釈を再計算し、翻訳後FASTAと一致した。Undo/Redo状態は別プロセス再開後にも復元した。

範囲外Design入力ではアプリ境界が`ValueError`で拒否し、GUI操作は継続、Playwright page errorは発生しなかった。配布版とソース版の全出力を[現行版再走証拠](docs/evidence/windows/priority-four/library-design-20261203/)に保存した。再現は`tests/library_replay.py`に公開SnapGene fixture directoryを渡して行う。

この統合再走は合成/公開parser fixtureでの入出力と画面動作確認であり、研究者保有のSnapGene案件や設計変異の生物活性を評価していない。実在抗体データでの実験効果、未確認ライセンス、AC-07/08の実験値との予測検証を代替しない。

## 2026-12-03 AC-08 bH1候補別AUC×SAPのGUI往復（変更前スコープ）

対象は聞き取りQ2-1・Q3-1・Q24・Q33・Q35・Q42、要求R-23・R-25・R-26・R-27・R-32、受入AC-08・AC-13・AC-15・AC-17・AC-24、技術検証V-04・V-09・V-17。既存の明示的チェーンコンテキスト付き静的SAP操作を公開bH1 SnAggRの4候補へ適用し、各候補の選択heavy chain・同じ実験モデルのlight-chain context・構造ID・保存SAP・出典付きAUC dimer fractionをGUIの候補単位散布図で対応させる。候補選択から配列・登録構造・元測定値へ戻り、保存再開後に同じ構造条件と4組の値を照合する。

入力はローカルの公開RCSB mmCIF 6MXR・6MXS・6MY4・6MY5、論文Table 2の報告値、通常GUIで利用者が明示選択するheavy/light鎖である。出力は静的heavy-chain SAP（明示した同モデルlight chainのみをコンテキストに使用）、SAP条件と構造ID、候補ごとにペアになった散布図、再開後の選択状態・値である。正常例は4候補すべてで対象鎖・context・structure hashとSAP値が保存値に一致し、4点のx/y/候補IDを照合できること。境界例は未対応・未観測残基、別鎖や別モデル、未報告のロット/n/誤差であり、値や構造文脈を推測せず誤対応を作らないこと。

本操作はAC-08の実データ候補比較経路を追加確認するもので、構造ベース予測の妥当性、SAPの独立実装との一致、因果、同一試料ロットでの構造/測定ペアを立証しない。公開論文は当該SnAggRセットで構造ベース予測の制約を報告している。x-ray構造は二量体Fabの結晶配置であり、計算値は一つの登録heavy chainと明示したlight-chain contextに限る。軽鎖以外の結晶相手、溶媒、糖鎖、分子動力学平均は計算へ自動で含めない。n=4は小標本の記述的探索に限る。これらの限界を証拠と開発記録に保ち、AC-08または製品全体を合格扱いしない。

### 実測結果

`tests/snaggr_public_replay.py`を拡張し、4候補それぞれでAUCプロット点を選択し、配列に一致したChain H構造を開き、同じ登録モデルのChain Lだけを明示コンテキストとしてSAPを計算・保存した。保存値を候補の代表構造に指定し、AUCとの散布図4点の候補ID・x/y値を照合して全点をGUIから選択した。計算後のSAP構造着色とcontext Lの凡例も確認した。選択した6MY5候補のRecords画面では、93.5% AUCのTable 2出典と53.528869982590855 SAPの計算元・context L条件を同じ候補に対して確認した。ソース版・Windows配布版の両方で別プロセス終了/再起動後も散布図と値が一致し、6MY4のChain H、Chain Lコンテキスト、構造SHA、保存SAP 49.73207344187417が復元した。再起動後にSAP着色を選ぶと同じcontext Lの凡例が表示された。初回GUIのJavaScript例外と非ループバック通信要求は両版0件。再起動時のJavaScript例外も0件で、再起動時の外部通信はこの再走で計測していない。画面画像は配列を含むため端末内の一時出力`%TEMP%\antibody-insight-snaggr-sap-records-final-20261203\`に保持し、Gitには入れない。集計証拠は[候補別サマリーJSON](docs/evidence/windows/priority-two/snaggr-sap-replay-20261203/summary.json)。

| 候補 (PDB) | AUC dimer fraction (%) | 静的heavy-chain SAP (context L) |
|---|---:|---:|
| H98M/L30bS (6MXR) | 86.1 | 52.96588517594336 |
| H98F/L30bS (6MXS) | 93.0 | 55.45593782772064 |
| H98M/L30bR (6MY4) | 89.2 | 49.73207344187417 |
| H98F/L30bR (6MY5) | 93.5 | 53.528869982590855 |

画面のPearson rは0.488、4候補、除外0と表示された。これは4点の候補単位の算術的な要約としてのみ記録し、有意性・機序・予測性能とは解釈しない。論文Table 2の測定は1 mg/mL条件の候補別報告値で、行ごとの試料ロット、反復数、誤差は示されていない。論文はこのSnAggR集合に対して既存の構造ベース凝集予測器の性能が限定的であると報告する（[Schrag et al., 2019](https://doi.org/10.1080/19420862.2019.1632114)）。使用構造は二量体FabのX-ray配置である（例：[RCSB 6MY4](https://www.rcsb.org/structure/6MY4)）。SAPは計算対象heavy chainの値であり、分子内遮蔽として明示したlight chainを使うが、二量体相手を含む全体値ではない。

反復操作で、コンテキスト選択保存中にも`Calculate SAP`が有効なままになり、構造再読込が計算完了表示をクリアし得る競合を確認した。コンテキストと計算ボタンを保存・再読込中は無効化し、モデルが再読込されてから計算可能にする修正を加えた。回帰175件、Python構文、`node --check antibody_insight/ui/workbench.js`、差分検査が成功し、`build.ps1`後の配布版を含む操作別GUI再走が成功した。Windows ZIPは38,411,441 bytes、SHA-256 `DE4354A008D1DC7C3D85A39262C4BFD8A62916B49ECBD8ADBD5D97850DA19127`。このAC-08経路は追加確認であり、AC-08および製品全体は未合格のまま維持する。

### SAP式の一次資料照合（V-04）

[Chennamsetty et al. (2009)](https://doi.org/10.1073/pnas.0904191106)の式・説明と`antibody_insight/sap.py`を照合した。コードは各対象非水素原子について、5 Å以内に側鎖原子を持つ残基の局所側鎖SASAを、完全露出ALA-X-ALA中央残基の側鎖SASAで規格化し、Black–Mould疎水性（Gly=0）を乗じて和を取り、正の原子値を構造スコアへ合計する。この形式・参照は式と整合する。製品はこの計算を一つの登録座標モデル・対象鎖に対する静的な計算として識別し、選択した追加鎖だけを文脈へ含める。原論文の軌跡平均による動的SAPとは区別される。これは式と実装条件の照合であり、独立実装との数値一致や参照値の再現検証ではない。V-04は部分確認にとどめる。

### 未解決

実測SAPの外部参照値との数値検証、別実装との一致、同一試料ロットでの測定/構造ペア、AUC反復・誤差・ロット、より広い実験候補の妥当性は未確認である。結晶中の二量体相手を除いた単一鎖静的スコアであり、溶液中の抗体全体や動的構造の凝集傾向を表さない。以上からAC-08の原因候補探索を完了したとは扱わず、製品全体の完了も主張しない。

## 2026-12-03 AC-08公開凝集率×論文MD-SAPのGUI往復

### 変更前スコープ

対象は聞き取りQ2-1・Q3-1・Q24・Q33・Q35・Q42、要求R-23・R-25・R-26・R-27・R-32、受入AC-08・AC-13・AC-15・AC-17・AC-24、技術検証V-03・V-04・V-09・V-17。候補別の同一研究内公開測定値、配列変異、WT構造上の対応残基、外部MD指標、元PlotをGUIで往復し、候補・条件・誤差・反復数と出典を保存・再開・出力で追跡する。

入力はCourtois et al.のbevacizumab研究Table 3とRCSB 1BJ1 mmCIF。論文の凝集率は全長抗体の報告値、構造はWT Fabの基準座標、SAPは著者の分子動力学由来報告値であり、製品内の単一静的構造SAPとは別指標である。1BJ1は変異体構造や糖鎖占有率・配座を示さない。正常例は各公開変異の配列とWT鎖・author residue番号の照合、候補単位Plot、測定誤差・n・出典の再表示、保存再開と画像・比較表の出力。境界例は未観測座標・対応しない鎖、論文にない試料ロットや値の推測、因果・予測・有意性の主張。

### 実装・検証結果

測定記録と候補ペア表へError / n列を加え、長い条件・出典は軸ごとの説明へ移して表の可読性を保った。Reference computedの出典付き報告平均と不確実性も取り込めるようにし、論文のSAP標準誤差はSEMとして計算値記録に保存した。SAPのnは出典にないため空欄を維持し、実験凝集率のSD/nと区別して画面と比較Excelへ出す。統計種別がReportedの場合はmeanと決めつけずReported valueと表示する。相関はPearson r (descriptive) と明示した。

ソース版とWindows配布版の実GUIで、5候補・10配列成分・10観察記録を取り込み、4つの変異位置をWT 1BJ1のauthor chain H/Lへ対応付け、各位置からPlotへ戻る操作を行った。両版で候補選択、軸・出典・SD/SEM/n、Plotと比較Excelの出力、保存後の別プロセス再開を確認した。Excelの全5候補ペアと10件の軸元記録で値・誤差・既知n/未知nを照合した。両版ともWebView2 158.0.4370.45、初回・再開時の画面例外0件。配布版ZIPは38,410,533 bytes、SHA-256 986AA504BC2319F97D3BF111AEC84C51DD2C3419725A412DBD4DEE87C2E621FF。全回帰177件、node --check、git diff --check、build.ps1と最終配布版GUI再走が成功した。

検証結果の追跡用集計は[秘匿値を含まないサマリーJSON](docs/evidence/windows/priority-two/bevacizumab-sap-20261203/summary.json)。論文レコードにはTaylor & Francisの著作権表示があり、再利用ライセンスを確認できなかったため、出典由来の数値ワークブック、数値を含む画面、データを内包する再走スクリプトは端末内に保持してGitHubへ含めない。詳細なGUI出力は端末の一時ディレクトリ %TEMP%\antibody-insight-bevacizumab-sap-final4-20261203 にある。

この再走はAC-08の一つの公開実データ経路を確認したもので、AC-08および製品全体を合格扱いしない。論文Table 3のデータは全長抗体の凝集率と、WT Fab座標を基にした著者のMD由来SAPを同じ研究内で比較できる一方、1BJ1は実際の各変異体構造を含まない。糖鎖占有率・配座、因果・予測性能、統計的有意性、SAP独立実装との数値一致、測定と構造の試料ロット対応は検証していない。

### 未解決

公開データから試料ロットまで同一の構造・測定ペアは確認していない。複数の公開実験系での候補比較、実測参照値・独立SAP実装との定義と数値の照合、AC-08の残りの科学的検証が未完了。画面と出力に示した不確実性は出典が報告した統計量であり、候補の生物学的効果や予測性能の証拠として扱わない。

## 2026-12-03 R-27候補対プロットの誤差表示（変更前スコープ）

対象は聞き取りQ3・Q5・Q20・Q27〜Q30・Q38、要求R-27、受入AC-08・AC-09・AC-15・AC-17・AC-24、技術検証V-03・V-04・V-09・V-17。二軸比較で選んだ各候補の対応値に、各軸自身の出典付き誤差統計を正しく描き、候補選択・比較表出力へ保つ。

正常例はX軸SEM、Y軸SDのように異なる誤差型を独立して表し、出典とnを軸元記録・ホバー・比較Excelで照合できること。境界例は誤差未報告の点、n不明の報告値、片側のみ誤差あり、対応値なし・複数値の候補である。欠測誤差をゼロへ置換せず誤差バーを出さない。n不明を補作せず、あいまいな候補対はPlotから除外する。ソース版とWindows配布版の実GUI、選択連動、保存再開、PNG/Excel出力で表示と数値を照合する。

### 実測結果

比較対象の各軸から誤差型・誤差値・nを独立に引き継ぎ、散布図の軸別誤差バー、候補対表、ホバー表示、ExcelのCandidates/Source recordsへ反映した。SDとSEMがともにある集計値はSDを採用し、Reported値は報告統計量を保つ。片側または両側の誤差がない候補は数値ゼロを作らずバーを出さない。n不明の外部計算値は未報告と明示する。

Courtois et al. Table 3を使う実GUI操作をソース版とWindows配布版で再走し、初回・別プロセス再開後ともGUI pass、JavaScript page error 0件、WebView2 158.0.4370.45を確認した。5候補すべてにX軸SEM、Y軸SDの各誤差バーが描画され、X側nは不明のまま、Y側は報告nを保持した。誤差バーと選択点を画面で目視し、画面・候補対表・全10軸元レコード・比較Excel間の値と不確実性を照合した。誤差未報告の候補を含む単体試験では欠測値がNoneのまま保持されることを確認した。全回帰178件、JavaScript構文、Python構文、`git diff --check`が成功。`build.ps1`後の配布版を再起動試験し、Windows ZIPは38,411,054 bytes、SHA-256 `C1050523BC3396A91917E71F769C76E4688D3C4E79ECE992F04529ADC9CC51E1`、実行ファイルSHA-256 `FB7A9DAC0B423B360236088BEA4ED20FE187E6C38AB1D890A0A003F1C11AFC48`。

値を含まない追跡用集計は[サマリーJSON](docs/evidence/windows/priority-two/bevacizumab-sap-20261203/summary.json)。著作権と再利用条件が未確認の論文数値、値が見えるスクリーンショット、データ同梱の再走スクリプトと出力ブックはローカル保持とし、GitHubには含めない。

この変更はR-27の候補対誤差表示に対する実装・実測である。元研究の不確実性表示とGUI往復は改善したが、同一ロットの測定/構造対応、独立SAP実装との数値照合、予測妥当性は確認していない。AC-08の全科学要件と製品全体の受入は未完了であり、合格とは扱わない。

## 2026-12-03 AC-24 配列比較図のSVG出力（変更前スコープ）

対象は聞き取りQ2・Q8・Q32、要求R-34、受入AC-24、技術検証V-09。Sequencesペインに現在表示している配列またはアラインメント範囲を、候補・構成要素・位置・差異・選択状態・出典が識別できる自己完結SVGとして保存する。既存FASTA、Plot PNG、Structure PNG、比較Excelの出力経路は重複実装しない。

入力は選択中の配列、任意の比較対象、現在の整列結果または可視範囲、候補名・成分名・元ファイル名・SHA-256。出力は利用者が保存先を選ぶローカルSVGである。正常例は通常のSequences操作で表示範囲を選び、アラインメント列と候補残基番号、色分け、選択位置、整列法、出典をSVG内で目視・文字照合でき、保存後もベクター画像として再読できること。境界例はギャップ、同一文字、複数最適整列、未整列の位置比較、配列長によるズーム範囲、ファイル保存キャンセル、不正SVGであり、位置対応・整列の一意性・元データを推測または改変しない。まず実装前に記載したこの範囲でUIとローカル保存境界を実装し、ソース版・配布版GUIで再走する。配列の一部を図として出力する機能であり、全種類の研究資料出力やAC-24全体の合格を意味しない。

### 実装・検証結果

Sequences見出しに`Save sequence SVG…`を追加した。現在の整列窓または最大96文字の生配列可視範囲から、クエリ/参照の文字・1始まり残基位置、候補/成分名、component key、入力ファイル名・SHA-256、差異・ギャップ・選択位置、整列法・一致率を自己完結SVGへ出す。複数最適整列では「1つの整列表示であり残基転送不可」の注意を保持する。96文字を超える非整列表示では、文字レベルの範囲へズームするまで保存を無効にする。Desktop bridgeはSVG要素/属性を許可リストで検査し、DTD/Entity、script、foreignObject、外部参照、不正形式を拒否し、既存ローカル保存処理で原子的に書き込む。

通常GUI再走は20列のAA比較（18一致/19対応列/1ギャップ）で、SVGの配列文字列と各列対応を画面内alignment objectから再構成して完全一致させ、選択位置4、差異色、候補名、出典、ハッシュを確認した。未整列の同位置比較は「未整列位置比較」として区別し、可視範囲の文字列を照合した。反復配列の複数最適整列は画面と出力に警告を保ち、残基転送操作なしを確認した。120 nt DNAでは全長表示の保存無効化と拡大後の4 nt範囲SVG出力を確認した。ソースGUI/Windows配布GUI両方で実操作し、出力SVGは別WebViewで描画して目視、GUI JavaScript errorは0件、WebView2は158.0.4370.45。安全な正/負/キャンセル/古いsession/拡張子境界の単体試験8件、全回帰188件が成功し、JavaScript構文、Python compileall、`git diff --check`も成功した。ビルド版実行ファイルSHA-256は`5CC80B75528437A54E27D591FBBFEFDABE09684E0E3E7C2A71FE71D79A246E96`、Windows ZIPは38,416,069 bytes・SHA-256 `7572F87BB2A4BFA948B13C62545C45C56CFCF1E0E33AD8E966BE01CACC5D0FD1`。実測は[サマリー](docs/evidence/windows/priority-two/sequence-svg-20261203/summary.json)と[ソースGUI](docs/evidence/windows/priority-two/sequence-svg-20261203/source/sequence-replay.json)、[配布GUI](docs/evidence/windows/priority-two/sequence-svg-20261203/package/sequence-replay.json)に記録した。

### 未解決

本証拠は合成AA/DNAデータによる表示範囲SVG出力のGUI確認であり、AC-24全体の研究資料出力、実研究資料での再利用、全種類の出力形式、研究者本人の受入は示さない。Plot/Structure/比較Excelと本配列図を含む一連の資料作成・再読を継続確認し、AC-24および製品全体は合格扱いしない。

## 2026-12-03 AC-22 WebView通信先の実GUI監査

対象は聞き取りQ12・Q35・Q40、要求R-32・R-43、受入AC-22、技術検証V-12。既存の異常終了時のSQLite rollbackへ、通常起動・選択・描画中のWebView要求URL記録と、外部HTTP(S)/WebSocketを遮断しloopbackを許可したGUI再走を加える。入力はローカル合成Projectとソース版/配布版アプリ。出力はHTTP(S)/WebSocket要求host/scheme、再読後の候補位置・Note状態、SQLite integrity checkである。通常例ではloopback以外のhostへ要求せず、外部egress遮断下でもProject表示・位置選択・Plot/Structure・Note保存を維持する。境界例は予期しない非loopback URL、強制終了後の部分入力、再試行であり、Project破損や二重取り込みを起こさない。これはOSネットワーク切断ではなくPlaywrightのWebView要求遮断である。ローカルアプリのWebView要求だけを観測し、Python依存ライブラリやOS全体のネットワーク監査へ主張を広げない。

ソース版・配布版ともWebView2 158.0.4370.45。通常再読の13件はすべて `127.0.0.1` で、予期しない外部hostは0件。Playwrightの外部HTTP(S)/WebSocket遮断を設定し、予約済み`.invalid`への画面遷移要求がWebView内で捕捉され、外へ到達せずabortすることも確認した。遮断下で配列、Plot、構造の選択・描画とNote保存が成功し、再開後の位置2とNoteを照合した。各実行の遮断区間はloopback要求13件と、意図的に遮断した`.invalid`要求1件。別プロセスを実際に終了した取込は終了コード73、部分候補0・部分sourceなし、SQLite `integrity_check=ok`、再試行で候補2件追加。 [集約](docs/evidence/windows/priority-two/ac22-network-20261203/summary.json)、[ソース版](docs/evidence/windows/priority-two/ac22-network-20261203/source/recovery.json)、[配布版](docs/evidence/windows/priority-two/ac22-network-20261203/package/recovery.json)、[画面記録](docs/evidence/windows/priority-two/ac22-network-20261203/source/online-local-workspace.png)・[外部遮断下](docs/evidence/windows/priority-two/ac22-network-20261203/package/offline-local-workspace.png)。PlaywrightによるWebView要求の範囲であり、OS/Pythonプロセス全体の通信、実際のOSネットワーク切断、破損ファイルをGUIから取り込む全境界は未検証。

## 2026-12-04 AC-24 公開GDPa1研究データでの成果物往復（変更前スコープ）

対象は聞き取りQ2・Q8・Q32・Q35、要求R-08・R-34・R-43、受入AC-17・AC-24、技術検証V-09・V-12・V-17。公開GDPa1のローカルCSV/mmCIFを使う既存の9候補GUI再走に、SEC×HIC比較Excelと、候補間で整列した重鎖AA表示範囲SVGの出力・再読検査を加える。既存のPlot PNG、Structure PNG、FASTA出力と別プロセス再開も同じ案件で照合し、測定値→配列差→座標→Plotの対象が出力前後で変わらないことを確かめる。

正常例は測定系列と候補ID、軸値、出典・条件、比較対象配列、選択残基70、構造座標、保存後の再開状態が一致すること。境界例は完全配列対応のないcetuximabを構造へ結ばないこと、HIC打切り値を観測測定値として扱わないこと、報告のない測定条件・誤差・nを出力へ補作しないこと。比較Excelは候補表・元記録を再読してGUI/Projectと照合し、SVGは候補名・配列位置・整列/差異・選択位置・出典をXMLとして検査する。公開CSV/mmCIF、案件、出力ブック、SVG、PNGはTempだけに置き、GitHubへは実装済み手順と値を含まない集計結果のみ記録する。論文図そのものを再構成したとは主張しない。

### 再走中に判明した既存検査文言の差分（変更前範囲）

AC-24再走が終盤のSAP表示確認で停止した。現GUIは`Pearson r (descriptive) not reported (<3 paired candidates)`を表示するが、GDPa1再走は旧文字列`Pearson r not reported (<3 paired candidates)`を完全一致で探している。テストの期待文言だけを現画面の記述統計ラベルへ合わせ、2点・7件除外という実値を維持する。相関計算や製品表示は変更しない。

この公開重鎖ペアは最適整列が複数あるため、R-34の境界としてSVGの位置転送不可警告が消えないことを出力XMLで確認する。これは整列の一意性や残基対応を新たに主張する変更ではなく、現行画面と出力の警告を照合する検査追加だけとする。

### 実GUI再走のPlotly更新待ち（変更前スコープ）

軸切替直後、画面には候補点が描画される前段でPlaywrightがPlotly内部の候補データを即時取得し、再走が停止した。対象はAC-17・AC-24、R-08・R-34、V-09・V-17。候補IDを含む点データが描画されるまで待ってからクリックし、既存の画面・出力値照合を維持する。製品動作・数値は変更しない。正常例は軸再計算後のTrastuzumab点選択、境界例はデータ未準備・参照分布トレース併存であり、取得不能ならタイムアウトを明示する。

### Plot PNGの長い注記が切れる問題（変更前スコープ）

今回の公開データPNGを実寸で目視したところ、先頭の大きな条件・出典注記が画像右端で切れていた。対象はR-34・AC-24、聞き取りQ2・Q8・Q32、技術検証V-09・V-17。通常例は研究条件と出典の注記が画像内に折り返され、軸・候補・選択点を維持すること。境界例は長い出典URLや多数候補である。注記の描画幅だけを調整し、出力PNGをGUIで再保存・目視する。比較ブックの全件値・出典照合と別プロセス再開は既存の同一実データ再走で維持する。測定値・統計・軸設定は変更しない。

### 実測結果

Plot PNGの条件・出典注記の折り返し幅を132文字から90文字へ調整した。公開GDPa1の9候補を用い、ソース版と再ビルドしたWindows配布版を通常GUIから操作し、SEC×HIC比較Excel、重鎖アラインメントSVG、Plot PNG、構造PNG、FASTAを保存した。Excelは9候補ペア・18軸元記録の軸、値、元記録をProjectと照合した。SVGの表示列はライブ整列と一致し、IMGT 58差異を含む一方、複数最適整列の警告と残基転送不可を維持した。Plot PNGの条件・出典が右端で切れず画像内に収まることを目視し、図の軸・候補点・選択点が維持された。

両版とも初回・別プロセス再開後のGUI判定が成功し、JavaScript例外は0件、WebView2は158.0.4370.45だった。再開後も同じ候補・配列成分・配列位置・構造座標、SEC×HIC軸、比較配列と整列状態を確認した。構造鎖の完全対応がない候補は構造へ結ばず、打切りHICは数値比較から除外した。全回帰188件、Python compileall、JavaScript構文、`git diff --check`、Windows配布ビルド、ソース/配布GUI再走が成功した。検査時の比較ファイル、構造画像、FASTA、実行ファイルとZIPのサイズ・ハッシュは[値・配列を含まない集約証拠](docs/evidence/windows/priority-two/ac24-export-roundtrip-20261204/summary.json)に記録した。入力データ、Project、値を含むExcel、配列・画像出力、GUI画面はローカルTempに限り、GitHubへ加えていない。

### 未解決

この証拠は公開データでの出力・保存再開の一経路であり、AC-24の全出力形式・全利用場面や製品全体の合格を示さない。候補固有の実験条件、反復誤差、nは原データで未報告のまま保持し、HICの打切り値も測定値として補作していない。元論文図の再構成、相関の統計的有意性、予測妥当性は主張しない。その他のエクスポート形式と研究報告への再利用性は未確認で、AC-24と製品全体の受入は未完了。

## 2026-12-04 AC-01 定型Excel入力雛形（変更前スコープ）

対象は聞き取りQ1・Q2・Q14・Q15、要求R-04・R-08、受入AC-01・AC-09・AC-17、技術検証V-09・V-12。現状は厳密な列名を持つ`.xlsx`を読めるが、GUIの「template」案内に対して雛形を取得する導線がない。原回答の引用を除き、確認結果は以下に記す。

操作はProjectを開く→Import→配列/測定値雛形を保存→記入済み公開データを選択→プレビューを確認→明示確定→候補・構成要素・元ファイルと値を照合→閉じて再開する。入力はGDPa1公開CSVから作る一時`.xlsx`、出力は保存可能な列名固定雛形、プレビュー、SQLite内の元ブック/ハッシュ/登録レコードである。データを含むワークブック、配列、候補別値、画面画像はローカルのTempに置き、追跡証拠には件数・照合成否のみ残す。

正常例では雛形の1シート目が現行Importerの列定義と完全一致し、公開候補の配列と測定値が選択した候補・成分へ正しく入り、再開後も値と出典を保つ。境界例は空の雛形、列の追加/変更、数式・エラーセル、不正な配列型、保存ダイアログ取消、重複キー、未報告条件/誤差である。空欄や未報告条件を数値・実験条件として補完せず、Importerの既存プレビュー確認と検証規則を維持する。変更範囲は雛形生成、ネイティブ保存操作、短いGUI導線と必要な回帰検証に限る。

### 実測結果

配列用/測定値用の空の`.xlsx`雛形をGUIから別々に保存できるようにした。5候補の公開GDPa1行を雛形へ記入し、ソース版とWindows配布版の両方で、配列20成分とTiter 5件のプレビュー、明示確定、プロジェクト保存、別プロセスでの再開を実行した。各配列は公開入力と完全一致し、元ブックのSHA-256・ファイル名が保存後も一致した。測定値5件も候補・単位・出典が保持され、出典にない条件・誤差・nは空欄のままだった。WebView2 158.0.4370.45、JavaScript例外0件。プレビュー画面を目視し、配列は候補名・成分名・型・長さと`0 features`、測定値は候補・指標・値・単位・種別・試料・出典を確認した。

雛形生成と境界処理の対象試験13件、全回帰192件、Python構文、JavaScript構文、`git diff --check`が成功し、Windows配布ビルドも生成できた。ソース版と配布版のGUI再走結果は[集約証拠](docs/evidence/windows/priority-two/excel-import-template-20261204/summary.json)に記録した。値・配列・入力ブック・Project・画面画像はローカルTemp内に限り、Gitに追加していない。

### 未解決

この結果は公開GDPa1を用いたExcel取込・保存再開の経路検証であり、AC-01/09の全業務形式や製品全体の合格を主張しない。雛形は入力列を明示する通常版の導線で、任意形式のExcel列を自動推測せず、配列Feature座標も作らない。実利用者固有のExcelを使った確認は未実施。条件・誤差・nが未報告のTiter値は不確かさを補作せず保持した。AC-17のPlot/構造への同期や製品全体の実データ往復はこの変更では再評価していない。

## 2026-12-04 AC-01/08 Excel受領から変異残基までの統合再走（変更前スコープ）

対象は聞き取りQ1・Q2-1・Q3-1・Q5・Q14・Q24・Q33・Q35・Q42、要求R-04・R-08・R-18・R-23・R-25・R-27・R-32・R-43、受入AC-01・AC-08・AC-17・AC-24、技術検証V-04・V-09・V-12・V-17。従来はGUIのExcel雛形取込と、別の公開SnAggR構造/測定再走が独立していた。今回、4候補の公開重/軽鎖配列とTable 2 AUC記録を雛形からGUI取込し、Plotで選んだ候補からHeavy-chain H98とLight-chain L30Bの配列残基・実験構造座標を往復し、Plot PNG出力と別プロセス再開まで同じProjectで確かめる。

入力は端末内に既に保存されているRCSB 6MXR/6MXS/6MY4 mmCIFと、SnAggR公開値を記した空欄付きExcelテンプレートである。出力はProject内の元Excel/ハッシュ/構成配列/明示登録構造/測定記録、GUIの候補バーと残基座標、保存Plot PNG、再開後の同一状態である。正常例はH98のM/F差が同じauthor residue 98へ、L30BのRがauthor residue 30Bへ対応し、選択候補のAUC値と出典をPlot上で保持すること。境界例は元表にない測定誤差・n・試料ロットを空欄/未報告のままにすること、構造の未選択鎖や欠損座標を他候補から補わないこと、非注釈タンパク質配列へFeature座標を作らないことである。全mmCIF・記入済みWorkbook・Project・値を含む画像はTempに限り、Gitには値・配列・画面を含まない集約証拠だけ残す。既存の独立SAP検査と同じlot/因果/予測の限界は引き続き主張しない。

### 再走で判明した誤差表示の矛盾（変更前スコープ）

対象は聞き取りQ3-1・Q5・Q27〜Q30・Q38、要求R-18・R-27・R-32、受入AC-08・AC-17、技術検証V-09・V-17。報告値だけで誤差・nのない4候補を通常GUIからPlot PNGへ出力した際、画面/PNGが`Summary ± SD`と誤差棒を示した。入力は全候補`Reported`・error/n未報告、出力は「SD/SEMは出典にある場合のみ表示」と伝わるPlot説明と、実際に報告された点だけの誤差棒とする。正常例は既報SD/SEMを保ち、未報告の点に棒を追加しないこと。境界例は誤差なし全点、誤差あり/なし混在、n不明の既報誤差である。Plot・保存PNG・測定記録の型と値が矛盾しないことを実GUIで照合し、測定値/統計量は変更しない。

### 実装・検証結果

集計証拠は`docs/evidence/windows/priority-two/snaggr-excel-template-20261204/summary.json`。Plot選択肢を`Summary values · SD if reported` / `Summary values · SEM if reported`とし、誤差棒は元データに誤差がある点だけの独立トレースで描くよう変更した。データ本体トレースから全点分の`error_y`を除いたため、欠測の誤差をゼロ相当の棒として描かない。測定記録や値、由来、既報誤差の計算規則は変更していない。

WindowsソースGUIと`dist/AntibodyInsight/AntibodyInsight.exe`の双方で回帰を再走し、WebView 158.0.4370.45、JavaScriptエラー0件で終了した。公開SnAggRデータは雛形をGUIから保存・記入・取込みし、4候補/8配列/4測定記録、3件の明示登録構造、H98のM/F差とL30BのRを含む3残基の配列-著者座標対応を照合した。Plotの値対応、1920×1200 PNG出力、保存後の新規プロセス再開、選択状態・出典・条件の復元を確認した。PNGを目視し、SD if reportedの表示と未報告値に棒がないことを確認した。

誤差ありの既存測定例では報告済みSEMと算出済みSEMの両方が誤差トレースに保持され、点表示と棒表示の両方で視覚的に描画された。誤差のない`Reported`値をPlotに切り替えたときは誤差棒がないことを、ソース版/配布版GUIで確認した。Python回帰は192件すべて通過し、Python/JavaScript構文検査とWindows配布ビルドも通過した。生データ、配列、値入りWorkbook、PNGは端末内Tempに残し、Gitに登録しない。

この実測はAC-01の公開形式/保存再開経路およびAC-08/17の一部実データ往復を補強する。製品全体やAC-08/17の包括合格ではない。論文の対象行には試料ロット、誤差、nの記載がないため未知のまま保持し、同一ロットの配列-構造-測定対応やSAP予測妥当性は評価していない。測定対象に対応する公開mRNA実測データも得ておらず、AC-07は未解決。配列Feature座標は推定していない。

## 2026-12-04 AC-07/08 SnAggRでの候補間配列差分・構造残基往復（変更前スコープ）

対象は聞き取りQ1・Q2-1・Q3-1・Q5・Q24・Q33・Q35・Q42、要求R-04・R-08・R-18・R-25・R-27・R-32・R-43、受入AC-01・AC-07・AC-08・AC-17・AC-24、技術検証V-09・V-12・V-17。直前のSnAggR統合再走はExcelから4候補を取り込み、AUC Plotの点から3候補/4構造鎖の残基と保存再開へ戻ったが、比較配列を開いて実変異文字を照合する操作は含まなかった。今回は既存の公開データ/GUI再走を広げ、Plotで選択したH98M/H98FとL30B S/Rの比較配列差分を同じPlot・構造案件で往復する。

入力はローカルの公開SnAggR配列・AUC Table 2・mmCIF 6MXR/6MXS/6MY4である。正常例はHeavy-chain sequence 102 M/FとLight-chain sequence 32 S/Rの各1差を比較画面で確認し、aligned referenceを開いた後に6MXR Chain H author 98、6MXS Chain H author 98、6MXR Chain L author 30B、6MY4 Chain L author 30Bへ正確に戻り、同じ4点の元AUC Plotを再選択できること。境界例は比較先が一意の配列差分でない場合に残基位置/著者番号を作らず、誤差・n・試料ロット未報告を補わず、構造を登録していない候補の座標を他候補から借りないこと。Windowsソース版・配布版GUI、PNG出力、別プロセス再開で確認し、論文の数値/配列/画像は端末内Tempのみに置く。

データソース選択では、同一CHO研究系のmRNAと抗体力価を測る公開論文を確認したが、著者のデータ可用性記述はreasonable requestであり、公開の生データ一式を今回取得・再現できないため入力には使用しない（[Kelly et al., 2026](https://doi.org/10.1002/bit.70223)）。公開図の座標を実験測定値として転記しない。AC-07のmRNA測定値の不足はそのまま未解決とし、既存公開SnAggR経路に対する配列差分のGUI検証を行う。

### 実装・検証結果

変更は再走ハーネス`tests/snaggr_excel_template_replay.py`に限定した。既存のPlot・配列比較・aligned reference・構造選択機能を通り、構造名と選択状態だけでなく読込後の正確な著者残基と分子キャンバスを待って照合する。6MXR H / 6MXS HのM/F差（sequence 102 → author 98）と6MXR L / 6MY4 LのS/R差（sequence 32 → author 30B）を、配列差分の両文字・対応位置、aligned referenceの候補・ファイル・チェーン、元Plotへの再選択まで実GUIで確認した。Plotは4候補のまま維持し、最終の6MXR light-chain S32 / author 30Bと4点のPlotを保存して別プロセスから再開した。4候補、8配列、4測定レコード、候補固有の実験構造4鎖を検証した。

Windowsソース版と既存配布版`dist/AntibodyInsight/AntibodyInsight.exe`でGUI再走し、WebView 158.0.4370.45、JavaScriptエラー0件、PNG出力1920×1200、別プロセス再開に合格した。配列差分・aligned referenceの構造・再開後の4ペイン画面を双方でキャプチャし目視確認した。初回キャプチャで構造ペインが読込中のまま撮られたことを受け、ハーネスにモデル名・チェーン・キャンバス・座標の読込完了待ちを追加した。検証手順の初期残基位置との不一致も修正し、ソース版・配布版の再走を完了した。集約証拠は`docs/evidence/windows/priority-two/snaggr-sequence-compare-20261204/summary.json`。配列、論文値、入力Workbook、プロジェクトDB、画像の実体はTempにのみ置いた。

この実測はR-08/R-18/R-25/R-27/R-32/R-43の既存機能およびAC-01/17/24の一部を確認し、AC-07/08を部分的に補強する。AC-07の候補別mRNA実測値とコード配列の根拠は依然なく、AC-08のSAPと測定値の説明・同一ロット対応も確認していない。4候補のうち構造を明示登録したのは3候補のみであり、因果推論は行わない。AC-01のSnapGene `.dna` 受領、AC-17の全表示状態、AC-24の全出力形式を包括的に合格とは扱わない。

## 2026-12-04 AC-17/18 分離窓での構造→配列選択（変更前スコープ）

対象は聞き取りQ5・Q9・Q17・Q19・Q33・Q34、要求R-08・R-09、受入AC-17・AC-18、技術検証V-09・V-11・V-17。既存の公開2H2/3C1分離窓再走は、配列から構造へ選択残基を送る一方向の経路を確認していた。構造ビュー上で研究者が残基をクリックしたときに、配列とメインPlotへ同じ選択が戻る経路は未確認である。

変更は再走ハーネスに限る。公開2H2/3C1と実験構造7DK4/7DCCを同一Projectに登録し、通常GUIで候補を選び、分離したSequences・StructuresとPlotを並べる。正規の3Dmol座標→画面変換で対応原子を実際にクリックし、StructuresのクリックからSequence position、配列選択、メイン画面の位置が一致して更新されることを照合する。正常例はマップ済みの可視残基、境界例は欠損・未対応位置である。既存のカメラ双方向同期、別プロセス再開、ウィンドウ復元、Dock後の再結合を維持して確認する。配列・測定値・画面は端末内に置き、GitHubには値や配列を含まない集約証拠を記録する。AC-23、複数モニター/DPI、研究者本人の受入は今回の範囲外とする。

### 実測結果

構造上の対応原子を実画面座標へ投影してクリックすると、Sequences・Structures・メインPlot/workspaceの選択位置が一致し、配列の選択残基と著者残基対応が保たれることを確認した。構造の選択色は全体表示では判別しにくかったため、既存の`Focus residue`を実際に操作し、選択位置へカメラが移り、`Fit`で全体表示に戻ることも確認した。ソース版・Windows配布版の双方でスクリーンショットを目視し、WebView2 158.0.4370.45、JavaScript例外0件だった。

両版で8値すべての構造カメラ同期を分離窓→メイン、メイン→分離窓の両方向で確認した。新プロセス再開後も選択候補・配列位置・構造座標・保存カメラが一致し、分離ウィンドウの位置とサイズが戻った。両窓をDockした後は4ペインの選択状態と構造座標を確認した。未観測の境界残基は「no observed coordinates」のまま残り、著者座標を補作しなかった。空の挿入コードを3Dmol atom selectorへ渡すと一致しない試験ハーネス上の問題を直した。製品コードの変更はない。

集約証拠は[分離窓・構造クリック再走](docs/evidence/windows/priority-three/public-detached-20261204-2h2-3c1/summary.json)。測定値、配列、座標、個別の試験ログとスクリーンショットは端末内に残し、集約証拠から除外した。この結果はAC-17/18のこの公開データ経路に限る部分確認である。単一モニターでの通常配置のみを実施し、AC-23長時間安定性、本人受入、複数モニター/DPI、全受入条件は評価していない。

## 2026-12-04 AC-07 公開定量データの可用性再調査

対象は聞き取りQ1・Q2・Q3・Q4・Q11・Q20・Q35・Q42、要求R-18・R-23・R-27・R-29・R-32、受入AC-07。抗体力価と同一実験系のRNA量・コード配列を結ぶ公開データを探し、公開値・配列を推定や図のデジタイズで補わず、原データの利用条件を確認する。

[Morina et al. 2025](https://doi.org/10.1016/j.jbiotec.2025.01.010)と[NCBI GEO GSE275930](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE275930)を確認した。公開記録はCHO細胞のカウント行列で、raw FASTQと抗体のコード配列は共有されていない。出版社から取得した`mmc2.xlsx`（12,365 bytes、SHA-256 `1A32E994A88437ED3D8EAE957C6F9240D80621EF3F7D76291636CB0FB889EF9F`）はプライマー、遺伝子ID、シーケンス/細胞数集計と閾値率を含むが、候補別の正確な抗体力価測定値を含まなかった。

[Ginkgo Datapointsの公開データ一覧](https://datapoints.ginkgo.bio/dataset-access)はGDPa1のExcel版を掲載し、複数の抗体開発アッセイとraw measurementsを案内する。[GDPa1の配布ページ](https://huggingface.co/datasets/ginkgo-datapoints/GDPa1)は、配列、アッセイ複製行、平均・標準偏差・複製数を含むfull datasheetを記載する一方、ファイル閲覧前にログインとアカウント情報共有への同意を要求する。今回その同意・送信を行っておらず、最新full datasheetの内容は未取得である。また、ページにある「antibody sequences」が塩基/CDS配列を意味するか、同一試料のRNA実測を含むかは確認できていないため、既存GDPa1公開CSVからそれらを補わない。

[Szkodny & Lee 2024](https://doi.org/10.1002/btpr.3466)はCHOで測定したtrastuzumab変異体の力価・配列研究で、本文のData Availabilityは研究データを責任著者への合理的な依頼で提供すると記す。一方、出版社のSupporting Information欄には`eBlockSequences.xlsx`（15 KB）、`Supplemental1.docx`（589 KB）、`Supplemental2.xlsx`（40.7 KB）、`Supplemental3.xlsx`（136.2 KB）の4ファイルが掲載されている。通常のHTTP取得では補足ファイルの配布URLがJavaScript/Cookieチャレンジを返し、現環境ではファイル内容を確認できなかった。したがって、補足ファイルが公開されていない、または正確な配列・測定値を含まないとは結論しない。内容を取得・照合できるまで、同研究の生データを製品検証には使わない。[Schneckener et al. 2026](https://doi.org/10.1016/j.nbt.2026.09.004)は同義配列と発現を扱うが、Data Availabilityは著者に共有権限がない旨を明記するため使用していない。私有データの転記、図からの測定値推定、新規配列の補作は行わない。

追加候補の[Szkodny & Lee 2025](https://doi.org/10.1002/biot.202400520)は、CHO RMCE系でtrastuzumab/adalimumabのqPとHC/LCの相対mRNA発現を測定している。出版社はSupporting Informationとして2.3 MBのPDFを掲載し、本文は主要構成要素のDNA配列が別のFASTA補足にあると記す一方、根拠データとプラスミド配列は責任著者への合理的な依頼で提供するとしている。PDF本文を部分的に確認したが、全体とFASTAを照合できず、候補別の正確な連結データも確認していない。図の概算値は転記せず、問い合わせやサインインも行っていないため、AC-07検証データには採用しない。

追加候補の[Barzadd et al. 2022](https://eprints.whiterose.ac.uk/id/eprint/188868/)は、同じCHO fed-batch研究で抗体鎖mRNA TPMと力価を報告し、RNA試料は培養8日目のn=3、力価比較も論文図でn=3としている。`Ab2-OPT-agg`は重鎖コドン最適化体で、raw RNA-seqはBioProject `PRJNA739051`に登録されている。一方、本文は抗体配列をkallisto参照へ追加したとするが、発現に使った完全な構築配列の配布は確認できない。Ab2の鎖別TPMは図示のみである。SRA readからの配列復元は行わず、図の値も転記しない。

[Mason et al. 2012](https://doi.org/10.1002/btpr.1542)は、mAb 277のAla/Gly変異と同義コドン変異でCHO mRNA量・力価を測定している。しかし完全な候補CDSは示されず、対象の結晶構造・相同性モデルは論文中で未公開と記されるため、候補配列から構造まで一意に結べない。

[McGrath et al. 2025](https://doi.org/10.1016/j.molcel.2024.11.033)は、mAb V(D)J配列をSupplementary Table S7に示し、原配列/同義コドン脱最適化体のELISAと5組のRT-qPCR mRNA量を報告する。qPCRは転写阻害剤添加前後の相対量で、培養条件はExpi293Fである。Table S7の説明範囲はV(D)J配列であり、完全鎖CDSが掲載されるとは確認できない。Figure 6eはmean±SEM表示だが、機械可読な元値を見つけていない。補足の数値データをまだ照合していないため、図から読み取ったり、標準定常領域から発現プラスミドの全配列を推定したりしない。

[Rahimi et al. 2026](https://pubs.acs.org/doi/10.1021/acssynbio.5c00861)は抗体生産性とコドン配列を比較するが、確認できた補足のqPCRはDNAコピー数であり、抗体mRNA量の測定ではないためAC-07データに含めない。

今回の調査ではAC-07の完全な同一実験データセットを確認できなかったため、AC-07は未解決のまま維持する。Ginkgoのfull datasheetはログイン前で未取得。Szkodny & Lee 2024の補足4点は掲載を確認したが内容は未取得。2025年論文のSupporting Information PDFは部分確認にとどまり、本文が指すDNA Sequences FASTAと根拠データは未取得である。公開物の掲載有無と各内容の取得状況を分けて記録する。これは製品機能の合格や研究上の因果/予測妥当性を示さない。データへの適法なアクセスが得られるか、公開補足ファイルの内容を照合できるまでは、既存公開データで確認可能な往復経路の改善を続ける。

## 2026-12-04 AC-11/16 Design最新編集の視認性（変更前スコープ）

対象は聞き取りQ6・Q15・Q19・Q26・Q34、要求R-12・R-14・R-33・R-36・R-45、受入AC-11・AC-16・AC-17、技術検証V-09・V-12。最新SnapGene再走の実画面では、201番目前への挿入後もBefore/after配列欄が先頭を表示し、操作位置と変更文字を並べて即時確認できなかった。最新編集の操作種・作業配列位置・前後値をBefore/after欄上部に小さく明示し、変更後配列の該当範囲を着色して表示する。必要に応じて、最新変更が元配列位置へ一意に対応する場合だけ元配列側も位置合わせする。

正常例は挿入・置換・欠失の前後値と位置が表示され、編集後配列の変更範囲が目に入り、Draft再開後も同じ変更を再表示すること。境界例は先頭/末尾の挿入・欠失、既存編集範囲内への後続編集、複数編集後の位置ずれで、原配列との対応が一意でないとき元配列の誤った位置を強調しない。入力はBiopython SnapGene公開parser fixtureと機能用合成DNA/AAのみ。未注釈CDSの翻訳や編集効果を補わず、研究者配列・画面は使わない。変更範囲はDesign比較欄の視覚提示と再走検証に限り、新しい配列設計・評価機能は加えない。

### 実測結果

Before/after欄上部に最新の編集種・作業配列位置・前後値・周辺配列を表示し、変更文字を強調した。Design配列を変更位置までスクロールし、複数編集後に元配列の201番へ一意に戻せる変更では「Base position 201」を示した。一方、挿入文字自身を後から置換したケースは元配列上の座標を付けず、「Base position unavailable after prior edits」と表示した。ソース版・Windows配布版のGUIでこの2ケースを操作し、画面を個別に目視した。両版でDesignの暗色テーマも確認し、コントラストと同じ座標表示を目視した。保存Draftの別プロセス再開では欠失表示とRedo履歴も復元された。

両版とも`tests/library_replay.py`の再走は成功し、WebView2 158.0.4370.45、JavaScript例外0件だった。Biopythonの公開SnapGene parser fixtureと合成GUIデータのみを使用し、対象配列、値、画面と詳細ログはローカルTempに置いた。配列や値を含まない集約証拠は[Design最新編集表示](docs/evidence/windows/priority-four/design-edit-preview-20261204/summary.json)。

配布フォルダー内のHTML/CSS/JavaScriptをソースと同一ハッシュに更新し、既存Windows実行ファイルを使った実画面を再走した。UI資源のみの変更のためPyInstaller再ビルドは行わず、Windows ZIPは更新し、ZIP内の3資源とソースのハッシュ一致を確認した。実行ファイルのハッシュは`4ACBC64EE10DDBB0613BD4DE4CA4402C1B0A205B49AD39986AE5EF1E42A43DAD`、更新ZIPは38,424,878 bytes、SHA-256 `6ECA4CD6D9A9994742D6D65F15031FF5F87DC3CA39F821074485C1DD5B4DC48B`。

### 未解決

このGUI確認は公開parser fixtureと合成配列によるDesign表示・座標対応の部分確認であり、AC-11/16/17や製品全体の受入を示さない。すべての編集境界とAC-07の公開定量データ往復は未解決のまま維持する。研究者本人の受入、AC-23、複数モニター/DPI、大規模負荷試験は依頼者の指定により対象外。配布対象のPythonコードは変更していないが、実行ファイル自体の再ビルドは未実施。

## 2026-12-04 AC-11/16/17 Design挿入境界の座標表示（変更前スコープ）

対象は聞き取りQ6・Q15・Q19・Q26・Q34、要求R-12・R-14・R-33・R-36・R-45、受入AC-11・AC-16・AC-17、技術検証V-09・V-12。最新編集の既存表示は、挿入位置を「Base position N」と表示する。挿入は塩基や残基そのものではなく境界を指すため、先頭・配列内部・末尾の区別が画面上で明示されない場合、番号を誤読しうる。

変更は最新編集の短い座標ラベルに限定する。正常例は内部挿入を「Source boundary before position N」と表示し、直前・直後配列と挿入文字が一致すること。境界例は先頭挿入を「before position 1」、末尾挿入を「after position L」と表示し、結果配列の最初/最後と変更マークを一致させること。置換・欠失は元配列の位置として表示する。以前の編集後に元配列位置が一意でない場合は、従来通り座標を表示しない。操作は既存Design Draftで先頭・末尾へ1文字ずつ挿入し、各回の間にDraftを元に戻す。入力はBiopythonの公開SnapGene parser fixtureと機能試験用配列のみで、配列や挿入文字に生物学的意味を与えない。

### 実測結果

既存の「Base position」表記を、元配列上の位置または境界であることが分かる「Source position」「Source boundary」へ変更した。組み込みの合成Example A peptide（2 aa）に1文字を先頭挿入すると「Source boundary before position 1」、末尾挿入すると「Source boundary after position 2」となり、どちらも挿入文字の強調と変更後配列が操作と一致した。前後値の非表示、誤った元座標の強調、JavaScript例外はなかった。

合成Example A peptide（2 aa）への先頭・末尾挿入は、ソース版と既存Windows配布版で各1セッションの実GUI操作を行い、WebView2 158.0.4370.45、JavaScript例外0件を確認した。加えて、公開SnapGene parser fixtureを指定した`tests/library_replay.py`をソース版・Windows配布版で各1回実行した。1000 ntの公開fixtureで先頭挿入は「Source boundary before position 1」、末尾挿入は「Source boundary after position 1000」と表示され、挿入記号の強調、操作、最終配列が一致した。両再走のJavaScript例外は0件で、画面も目視確認した。配布フォルダーの`design_ui.js`はソースとSHA-256が一致した。画面画像と配列はローカルTempに保存し、追跡対象の集約証拠は[Design挿入境界](docs/evidence/windows/priority-four/design-insertion-boundaries-20261204/summary.json)。

UI資源のみの変更のため実行ファイルの再ビルドはしていない。Windows ZIPは配布フォルダーから更新後、ZIP内のUI資源ハッシュを検査する。

### 未解決

これはAC-11/16/17と製品全体の受入を示さない。欠失、Library部品の境界挿入、複数編集後の全座標境界は今回の追加再走では確認していない。AC-07の公開定量データ往復も未解決。研究者本人の受入、AC-23、複数モニター/DPI、大規模負荷試験は依頼者の指定により対象外。

## 2026-12-04 AC-07/08 SnAggR Excel受領から4候補・8構造鎖までの再走

聞き取りQ1・Q2-1・Q3-1・Q5・Q24・Q33・Q35・Q42、要求R-04・R-08・R-18・R-25・R-27・R-32・R-43、受入AC-01・AC-07・AC-08・AC-17・AC-24、技術検証V-09・V-12・V-17に対する追加実測。直前の再走では、4測定候補のうち3候補だけに実験構造を登録していた。今回は機能範囲を増やさず、残る候補の公開mmCIFも含めて同じGUI経路を通し、候補・配列差分・構造残基・Plotの対応と保存再開を確認する。

### 実測結果

`tests/snaggr_excel_template_replay.py`を更新し、4候補すべての重鎖・軽鎖（計8構造鎖）をGUIから登録・ナビゲートする。4つの比較操作で、重鎖のM/F差を両軽鎖背景、軽鎖のS/R差を両重鎖背景で比較し、8件の配列位置―著者残基対応を照合した。4候補の測定Plotを維持したまま、Plotから配列・構造へ進み、PNGを保存し、最後に選択した候補・配列位置・著者座標・Plot指標をSQLiteへ保存して新規プロセスから再開した。配列・測定値・構造座標のハッシュ、候補件数、Plot値対応、出典・条件の再開後保持も照合した。

WindowsソースGUIと既存の`dist/AntibodyInsight/AntibodyInsight.exe`の両方で初回・新規プロセス再開が成功し、WebView2 158.0.4370.45、JavaScript例外0件。出力Plot PNGは1920×1200で、再開後の4ペイン画面、配列残基、選択構造鎖、4候補のプロットを目視した。実行ファイルは再ビルドしていない。ローカルTempの生Workbook、プロジェクトDB、配列、値、画面画像はGitへ含めず、集約証拠だけを[SnAggR 4候補再走](docs/evidence/windows/priority-two/snaggr-excel-full-four-20261204/summary.json)に保存した。

### 未解決

測定と構造が同じ調製物に由来する対応、報告されていない試料ロット・誤差・nは確認できず、値も補作していない。配列FeatureやCDSを推定せず、AC-07に必要な候補別mRNA実測値とコード配列の公開根拠は得られていないため、AC-07は未解決。AC-08のSAP予測妥当性・因果説明、AC-17の全状態復元、AC-24の全出力形式も未検証である。本結果は同一公開データで測定差→配列差→候補固有構造残基→元Plotを往復する一経路の実証で、製品全体の合格を示さない。

## 2026-12-04 AC-11/16 Library部品の末端挿入（変更前スコープ）

対象は聞き取りQ1・Q2・Q6・Q15・Q19・Q26、要求R-12・R-14・R-36・R-45、受入AC-11・AC-16・AC-17、技術検証V-07・V-09・V-12。既存の合成Library再走では、Library部品をDesign配列の内部位置へ挿入し、FASTA出力とProject保存を確認済みだが、末端境界へのLibrary部品挿入とその元配列座標表示は未確認。Designに新機能は加えず、既存の「Library部品を挿入」操作で末尾位置へ挿入する。

入力は既存の合成アミノ酸配列「MA」とLibrary部品「G」。正常例は内部挿入を維持した上で作業位置3（元配列2残基の後）へ部品を挿入し、結果「MAG」、Library出典ハッシュ、`Source boundary after position 2`、FASTA出力とProject履歴を照合する。境界例は挿入後にUndoして元配列へ戻せること、および既存の範囲外編集が配列・Redo履歴を変えないこと。公開研究配列や測定値は使わず、結果に生物学的意味を与えない。変更範囲はGUI再走ハーネスと集約証拠に限り、製品コードは必要な場合に限って変更する。

### 再走で判明した入力検証の課題（変更前スコープ）

ソースGUI再走で、2残基配列へ位置99の編集を試した際、UIはエラー文と未変更の配列・Redo履歴を維持するが、同じ無効範囲がPython bridgeへ送られ、想定内の`ValueError` tracebackが起動元へ出た。表示と保存状態は正しい一方、明白な範囲誤りをバックエンドへ送らない方が操作の静かさと診断性がよい。対象はDesignの通常編集にある範囲チェックだけとし、同じ英語エラー文を画面に出し、無効操作ではDraft・Undo/Redo・出力を変えない。バックエンドの検証は安全策として維持する。正常例は内部/末端Library挿入、境界例は範囲外編集、合成例のみを用いる。

さらに末端挿入画面を目視すると、Library部品は正しく加わるが、直前の手入力内容が編集欄に残り、Library由来の実際の挿入と違う値が表示される場合がある。Libraryから挿入・置換した後は手入力の値・理由欄を消し、挿入位置を保ち、無効化された終了位置を空にする。Library由来の値とハッシュはBefore/afterと変更台帳で確認する。通常の編集入力を残さない境界例をソースGUI・配布版GUIで照合する。

### 実装・検証結果

Designの通常編集に整数・範囲チェックを加え、無効範囲には既存と同じ画面メッセージを表示してbridgeを呼ばない。バックエンド検証も保持した。Libraryから挿入・置換した後は手入力の値・理由欄を消し、挿入位置を保ち、無効化された終了位置を空にする。再走では範囲外編集で元配列とRedoを維持し、`design_preview`呼出し0件を確認した。Library部品の内部挿入・末端挿入の位置表示、ハイライト、出典ハッシュ、Undoを照合し、Projectへの確定、FASTA出力、注釈付きDNAの翻訳確認も既存経路で再走した。

更新後のソースGUIとWindows配布版GUIはともに成功し、WebView2 158.0.4370.45、JavaScript例外0件。画面画像を目視し、末端挿入ラベル、配列の選択範囲、古い手入力値が残らないことを確認した。最初の配布版再走でUI資源がソースより古いことが判明したため、`design_ui.js`を同期して再走し、成功後にWindows ZIPを更新した。実行ファイルは再ビルドせず、ソース・配布フォルダー・ZIP内のUI資源のSHA-256が一致し、ZIP整合性検査も通過した。更新ZIPは37,628,651 bytes、SHA-256 `B815A72A5669A5C1B2371435E19C30165714599DC388C0FED7F5D42F35A3B166`。集約証拠は[Library末端挿入と入力検証](docs/evidence/windows/priority-four/design-library-terminal-boundary-20261204/summary.json)。画面画像・一時Project・配列はTempに残した。

### 未解決

この合成例はAC-11/16/17の一部を補強するもので、研究配列でのLibrary部品再利用や製品全体の合格を示さない。Libraryの先頭挿入、端点欠失、複数編集すべての座標組合せは未確認。AC-07、AC-08、AC-24の残課題も継続する。研究者本人の受入、AC-23、複数モニター/DPI、大規模負荷試験は依頼者指定により対象外。

## 2026-12-04 AC-17 観察状態のGUI再走と古い期待値の修正（変更前スコープ）

対象は聞き取りQ5・Q9・Q17・Q19・Q20・Q34、要求R-07〜R-10・R-27・R-34、受入AC-17・AC-18、技術検証V-09・V-17。`tests/workspace_replay.py`は合成プロジェクトを実GUIで開き、候補/Plot範囲・配列位置・構造カメラ・テーマ・ペイン表示・レイアウト・ノート・ブックマークを保存し、別プロセス再開で照合する。正常例は対象と観察状態の保持、境界例は欠測候補・曖昧なペアの除外と狭い画面での軸・単位表示である。入力は組み込み合成例と一時CSV、出力は一時Project、画面、再開状態の集約JSONで、研究データは使わない。

### 再走で判明した期待値の陳腐化

再走はPlot軸の意味・単位を表示するところまで進み、画面は`Y output · mg`と`X input · AU`を示した。一方、Playwright期待値は旧形式の`Y output (mg)`と`X input (AU)`を完全一致で要求して停止した。表示内容は現在のUIに沿っており、製品表示は変えない。軸ラベルと単位をそれぞれ包含確認する期待値に更新し、その後の別プロセス再開・観察状態の照合を最後まで行う。

別の2候補比較で、現UIは`Pearson r (descriptive) not reported (<3 paired candidates)`と有効ペア数を示したが、同じ再走の6箇所が旧来の`r=1.000`を期待し、集約値も係数を数値で記録していた。R-27の相関係数と有効対応件数の区別、および現実装の「3未満は報告しない」規則に合わせ、再走の期待値・集約記録を修正する。正常例は3候補以上で係数が表示されること、境界例は2候補で係数を表示せずペア数/除外数を保持することである。製品の計算・表示規則は変更しない。

再実行では初回セッションの操作を完走した後、再開側にも同じ旧`axisContext`完全一致が1箇所残っており、再開Plotの軸表示で停止した。再開側も初回と同じ軸名・単位別の確認へ更新し、AC-17の残る表示状態を最後まで照合する。

集約JSONには再開状態がある一方、再開直後の画面画像は保存していなかった。AC-17の可視確認を残すため、同じ合成Project・同じ新規プロセス再開手順で、保存状態の照合直後、レイアウトを初期化する前の画面をPNGに保存する。正常例は暗色テーマ、選択残基、構造カメラ、Plot非表示と保存済み比較範囲が再開画面で確認できること。入力値・アプリ動作は変えず、画面画像と集約証拠のみを追加する。

### 実測結果

Playwrightによる実WebView2 GUI再走は初回操作・別プロセス再開とも成功し、WebView2 158.0.4370.45、JavaScript例外0件だった。旧UI文字列に固定された期待値を軸ラベル・単位単位の意味確認へ、2候補`r=1.000`の期待値を相関非報告へ修正した。2候補では係数を表示せず「3 paired candidates未満」と有効件数を示し、欠測候補/曖昧ペアを除外することを確認した。

再開後に同じ候補・配列位置2・Cartoon表示・暗色テーマ・隠したPlotsペイン・49%の列幅・2候補/2指標の選択・構造カメラ・ブックマーク・研究ノートを確認した。Plotの軸名と単位は狭い820×600表示でも読め、Plot描画幅は278.156 pxだった。再開直後と狭い表示の実GUI画像を目視し、[AC-17集約証拠](docs/evidence/windows/priority-two/ac17-workspace-reopen-20261204/summary.json)および同フォルダーの2画面画像に保存した。

### 未解決

これは合成Exampleと一時CSVによる保存・再開/画面操作の経路確認であり、公開研究データ経路や製品全体のAC-17/18合格を示さない。実案件由来の全データ形式・全レイアウトと、AC-07/08の科学的妥当性は別途未解決。研究者本人の受入、AC-23、複数モニター/DPI、大規模負荷試験は依頼者の指定により対象外。

## 2026-12-04 AC-24 ProjectデータCSV出力（変更前スコープ）

対象は聞き取りQ3・Q3-1・Q8・Q28・Q32・Q38、要求R-17・R-18・R-34、受入AC-09・AC-17・AC-24、技術検証V-07・V-12・V-17。原回答の引用を除き、確認結果は以下に記す。既存の実GUI再走ではPlot PNGのみを出力し、観察結果の数値表は再利用できていない。

実装前の操作範囲は、既存のProject内容をResults CSVに保存し、研究データに対する再入力を求めず、保存後に同じProjectを別プロセスから再開して元データとの一致を確かめること。入力は公開SnAggRの4候補、測定表、配列、実験構造を使う既存のAC-07/08再走一式で、出力は利用者が指定するCSVと、合成値・配列・構造データを含めない集約証拠とする。個別観察値と報告/計算集計値、単位、条件、出典、元ファイル情報を行種別・列で識別する。

正常例は4候補の測定値を元の候補名・値・単位・条件・出典とともに出力し、CSVをExcelで扱えるUTF-8形式で読み戻せること。境界例は未報告の誤差・nを空欄のまま保持し、コンマ・改行・日本語を含む文字列をCSVとして正しく引用し、出力後のProject再開でも元の測定値・配列・座標ハッシュが変わらないこと。既存の配列比較SVG、構造PNG、Plot PNGも同じ実GUI経路から保存・形式検査し、個別形式の利用可能性を確認する。AC-07に不足する候補別mRNA実測値・コード配列はこの出力機能で補作せず、AC-07の合格条件として扱わない。

### 実測結果

Project全体の保存値を個票（Observation）と集計（Summary）に分けるCSV出力を追加した。値、単位、測定種別、集計の出所、条件、出典、個別サンプル、誤差種、n、入力ファイル名・行・SHA-256、計算対象の配列要素・領域・位置、集計の元となった個票IDを列で保持する。Excel向けUTF-8 BOMを付け、未登録値は空欄にする。Project全体の「Results CSV…」ボタンはデータのあるProjectで有効になる。

Windows WebView2 158.0.4370.45の実GUIで公開SnAggRの4候補を取り込み、各候補の測定値・配列・重軽鎖構造を連動させた。測定値CSV（3,896 bytes、8行）は個票4件と報告集計4件を出し、候補名、数値、単位、条件、出典、元Excel名とSHA-256を保った。Table 2で報告されない誤差・n・SD・SEMは空欄で、補作されなかった。単体試験ではコンマ・複数行・日本語、測定個票、計算値、計算集計、未知のnを再読込照合した。

同じGUIから、候補2件のR/S差・配列位置32を含む配列比較SVG（13,889 bytes）、候補・鎖・実験構造ID・著者残基30B・配列位置32を併記した構造PNG（1,444×574、781,838 bytes）、4候補の測定値と単位を示すPlot PNG（1,920×1,200、148,115 bytes）を保存した。構造・Plot画像を目視し、再開後は選択候補、参照候補、R/S差、両配列座標、構造チェーン/著者座標、4つのPlot値が戻ることを確認した。実GUIの再開画面は[集約証拠](docs/evidence/windows/priority-two/ac24-real-data-exports-20261204/summary.json)と同じ場所のPNGに記録した。CSV・SVG・構造/Plot画像、元Workbook、Project DBはローカルTempに残し、リポジトリには含めない。

`.\\.venv\\Scripts\\python.exe -m pytest -q`は193件通過した。今回の公開Projectにコドン/RNA計算値はなく、計算値CSVは合成境界試験で確認した。

### 未解決

この結果は同一の公開研究データで出力・保存・別プロセス再開まで行った受入経路であり、AC-17/24の製品全体合格ではない。AC-07に必要な候補別mRNA実測値と実験発現CDS、計算値を含む実データ出力、その他のR-34候補形式と完全なスナップショット出力は未確認。C:空き容量が再走後0.31 GBのためPyInstaller再ビルドと既存Windows実行ファイルのGUI再走は行っていない。`dist/`と研究データは削除せず維持した。

## 2026-12-04 AC-11/16/17 Design末端残基削除から納品・再開まで（変更前スコープ）

対象は聞き取りQ1・Q2・Q6・Q15・Q19・Q26・Q34、要求R-12・R-14・R-33・R-34・R-36・R-45、受入AC-11・AC-16・AC-17、技術検証V-07・V-09・V-12。既存の実GUI再走では内部の注釈付きCDS欠失とLibrary部品の先頭/末尾挿入を確認したが、外部Design配列の末端アミノ酸を削除し、画面座標・FASTA・Project履歴・別プロセス再開まで連続して照合する経路は記録されていない。

対象は既存のDesign削除と納品経路の検証に限る。正常例は合成Example Aの2残基配列から末尾1残基を削除し、残った配列、削除位置2、元配列座標、Before/After、欠失マーカー、FASTA、Project登録内容、設計意図と操作履歴が一致し、別プロセス再開後も同じDraftが表示されること。境界例は末端削除を挿入座標や隣接残基として誤表示しないこと。入力と出力は合成配列のみで、生物学的意味を付与しない。変更前に期待する挙動をGUI再走ハーネスへ記録し、ソース版と現行配布版の画面・保存再開を照合する。製品コードは不一致が実測された場合だけ変更し、集約証拠に配列値を含めない。

### 再走で判明したハーネスの同期不足

初回のDesign登録後、次の編集へ移る操作で画面がProjectへ戻っているのにDesignタブを再選択しておらず、検査がそこで停止した。次に、配列描画とProject反映の完了前に古い表示・状態を直ちに読む経路も見つかった。操作後は新しい配列の完全一致を待ち、登録後は成功ステータスが画面に出てからProject DBを照合するよう再走だけを修正した。製品動作・科学計算は変更していない。

### 実測結果

`tests/library_replay.py`の既存Library/Design実GUI経路に末端アミノ酸削除を加え、Windowsソース版と現行配布版の双方で初回操作・保存・新規プロセス再開を再走した。どちらもWebView2 158.0.4370.45、JavaScript例外0件で成功した。削除位置2を元配列の残基位置として表示し、Before/Afterと欠失マーカーを確認した。出力FASTAとProjectへ登録した配列・履歴・設計意図が一致し、新規プロセスでも同じDraftと末端座標が復元した。再開後のRedo履歴も既存経路で再確認した。

ソース版・配布版の画面画像を目視し、820×600の表示で元座標、末端欠失位置、Before/After、残存配列が読み取れることを確認した。初回失敗はハーネスの画面遷移・待機不足で、同期条件を補って両版で通過した。配列・Project・画像は`tmp/`に残し、集約証拠は[末端削除再走](docs/evidence/windows/priority-four/design-terminal-deletion-20261204/summary.json)に記録した。製品コード、配布EXE、ZIPは変更していない。

この合成境界例はAC-11/16/17の一部を補強するだけで、全Design操作、実研究データの部品再利用、AC-11/16/17全体または製品全体の合格は示さない。研究者本人の受入、AC-23、複数モニター/DPI、大規模負荷試験は依頼者の除外指定を維持する。

## 2026-12-04 AC-07/17/24 GDPa1実測・計算値をCSVへ出力（変更前スコープ）

対象は聞き取りQ2・Q3・Q8・Q32・Q38、要求R-17・R-18・R-34、受入AC-07・AC-17・AC-24、技術検証V-07・V-09・V-12・V-17。公開GDPa1でTiterとソースCDSに基づくCAI/tAIを同一Projectに保存しPlot・配列・構造へ往復した実測はあるが、その計算値を実ProjectからResults CSVへ出して候補・CDS・計算条件・出典と突合した証拠がない。既存のResults CSV出力へ確認操作を加え、機能がなければ必要最小限の修正に限る。

入力はローカルGDPa1 v1.2 CSV/mmCIFから作成した9候補Projectと、同じソースDNA全CDSで計算・保存済みのCAI/tAIである。正常例はResults CSVに18件の`Sequence computed`レコード（9候補×CAI/tAI）が出力され、各値・単位・候補・Heavy chain DNA component ID・CDS feature index・Whole CDS領域・ソースファイル/SHA-256・Human参照条件がProjectと一致し、Excel互換UTF-8 BOMを持つこと。別プロセス再開後もこの18件が保持され、再生成CSVと一致すること。後続するGUI操作で追加保存された構造解析行まで初回CSVと同一であることは求めない。境界例は計算指標を実験Titerや実測mRNAと表示せず、論文が報告しないロット・物理Sample ID・反復・誤差・`n`を補わないこと。個票・配列・構造・CSVは`tmp/`に置き、GitHubには候補別値を含まない集約証拠のみ記録する。

### 実測結果

以前の配布版ではResults CSV操作とPython側export bridgeが欠落し、ソース版と挙動が異なっていた。Windows WebView2 158.0.4370.45でGDPa1の9候補Projectをソース版と隔離再ビルド版のGUIで操作し、両版ともUTF-8 BOM付き72行CSVを出力した。18件のCAI/tAI値を保存済みProject計算、候補、Heavy chain DNA、CDS feature index、Whole CDS、入力ファイル/SHA-256およびHuman参照条件と照合した。Titerの9個票・9集計値では未報告のSample、error、SD、SEM、`n`が空欄のまま保たれ、再起動後も18計算行が再生成結果と一致した。両GUIのJavaScriptエラーは0件。

検証済みEXEを最終`dist/AntibodyInsight`から起動し、Results CSV操作が有効であることとエラー0件を別途確認した。Windows ZIPもこの同じビルドから更新し、格納UI資産のSHA-256がソースと一致した。前の配布フォルダーとZIPはローカル`tmp/`に保持している。画面・Project・個別CSV・配列・構造はローカル`tmp/`に限り、集約証拠を[GDPa1計算値CSV再走](docs/evidence/windows/priority-two/ac24-gdpa1-results-csv-20261204/summary.json)に記録した。

この再走は計算値CSVと由来の限定経路を補強するもので、AC-07、AC-17、AC-24全体または製品全体の合格は示さない。測定されていないmRNA、物理Sample、誤差、反復数を補作していない。AC-23、研究者本人の受入、複数モニター/DPI、大規模負荷試験は依頼者の除外指定を維持する。

# 2026-12-04 AI-assisted workbook import (R-33/R-38)

対象は聞き取りQ14・Q40・Q41、要求R-33・R-38、受入AC-26、技術検証V-14。ローカルOllamaへ利用者が明示的に依頼したとき、非定型Excelの選択シートと列を既存の配列または測定値入力へ対応付ける。シート・ヘッダー行・列対応と全行プレビューを見せ、配列種別や測定値区分が欠ける場合は利用者が明示する。セル値の生成・補完はAIへ任せない。

入力は24 MiB以下の`.xlsx`、利用者が選んだProject、接続済みのループバック限定ローカルモデル。処理は選択ワークシートの先頭行プレビュー（モデルへ送る値を制限）で列対応を提案し、決定的なローカル変換と既存の科学入力検証に通した後、既存のImport previewと`Save reviewed records`を利用する。保存対象は原ExcelのSHA-256・原本bytes・ファイル名とレコード。利用者確認より前のProject書き込みはない。

正常例は順序変更・余分な列・先頭メタデータ行のある配列表と測定表で、実値、対象名、単位、出典、原本ハッシュが変わらず、再表示と既存の保存承認を通ること。境界例は必須列欠落、重複見出し、空行のみ、数式/Excelエラー、未知の分子種や測定種、範囲外行、非ループバック先、AI応答の無効JSONで保存されないこと。データと画面は`tmp/`に保持し、エビデンスは合成データ・集約値に限定する。変更は読み取り・対応付け・保存承認を分離し、1ワークシートを1回ずつレビューする。Q/R/AC/Vの全体合格は別の全条件実測なしに主張しない。

### 実測結果

AI/MCPの単体試験と非定型Excelの科学入力変換を合わせて24件通過した。Python compile、JS syntax、`git diff --check`も通過した。

Windows WebView2のソース版を合成ProjectとループバックOllama stubで操作した。Project概要の読取と既存Plot/位置の切替に加え、同じExcel内の配列シートと測定シートを1回ずつ選び、列提案、型・行対応の表示、全レコードのImport preview、既存のSave reviewed recordsを確認した。未選択シートの値はモデル要求に含まれず、保存前のProjectは変わらず、承認後に配列・測定値・行番号・原本SHA-256が一致した。JavaScript例外は0件で、取込プレビュー画面を目視した。集約証拠は[AI連携とExcel取込](docs/evidence/ai-integration-20261204-summary.json)、画面と合成Projectはローカル`tmp/`に置いた。

このGUI実測はR-38/AC-26全体の合格ではない。実Ollamaモデル、配布EXE、研究者の実Excelでは再走していない。配布版のbuildはC:空きが0.75 GiBのため実行しなかった。対応済みExcel形状は行指向テーブルで、横持ち・転置データは未対応。相談例全体、許可計算、外部連携ポリシーを含む残るV-14/AC-26検証も必要である。

### R-38配列比較のMCP連動（Q13・Q39–Q41、AC-26、V-14）

MCPの既存`show_research_view`を拡張し、Project内の比較対象配列を選んで通常のSequences参照・アラインメントを表示できるようにする。入力はProject component ID、参照component ID、必要なら1-based位置とPlot指標。許可するのは同じ配列種の異なる2件のみ。異種、欠落ID、同一対象、範囲外位置は拒否する。出力は既存アラインメントと画面選択であり、MCP独自の比較アルゴリズムやProject書込みは行わない。

正常例は合成ProjectのExample B ReporterをExample A Reporterと比較し、相違位置6を既存ペインに出し、Plot選択を併用しても記録が不変であること。境界例は未登録参照、異なる配列種、同一配列対象を選べず、他のProjectデータを変更しないこと。実GUIと合成MCP clientで確認する。

#### 実測結果

既存の合成Example ProjectでExample B ReporterをExample A Reporterと同時表示し、Sequencesに8/9 paired columns、位置6のC/T差分、PlotsにExample recoveryを表示した。24件のAI/MCP・Excel単体試験を再通過し、WebView2ではループバックモデルstubからMCP clientを通した連動、JavaScript例外0件、観察記録・集計不変を確認した。MCP境界試験で未登録ID、DNA/AA不一致、同一component参照はすべて拒否した。ローカル画面は`tmp/ai-assistant-replay-*`、集約結果は[AI連携証拠](docs/evidence/ai-integration-20261204-summary.json)へ記録した。

これはQ41の二配列比較とAC-26の一経路を補強する実測で、AI相談例全体、実Ollama、配布EXEを含むR-38/AC-26全体合格ではない。実研究データの送信・利用も行っていない。

### R-38参照分布のMCP連動（Q13・Q40・Q41、AC-26、V-14）

`get_project_overview`から端末内にある参照分布の由来・母集団・指標メタデータを提示し、`show_research_view`からPlotの縦軸と互換のある参照分布を選択できるようにする。MCPは参照値を再計算せず既存の`Desktop.compare_reference`/Plots経路を使う。参照のmetric・unit・kind・regionがPlot軸と一致することを確認する。conditionsの違いは結果に示すが自動承認せず、UI既定どおり候補値を除外する。

正常例はProject内の同じ指標とローカルTAP参照を選び、母集団と参照点をPlotsに表示する。境界例は未登録参照、別metric/unit/kind/regionを拒否し、条件だけ異なる参照は明示的な不一致として候補値除外を保つ。MCP操作前後で測定・配列データは不変であることを確認する。

#### 実装・実測結果

`get_project_overview`はローカル参照カタログの出典・ライセンス・母集団・件数などのメタデータを返す。個別メンバー値は返さない。`show_research_view`へ`reference_distribution_key`を追加し、既存series IDをPlot内部キーへ解決してから、metric・unit・kind・region・ローカルカタログ登録を検証する。選択後は既存のview状態をbroadcastし、Plots側の軸・参照比較を再評価する。参照分布の独自計算は追加していない。

初回の実画面再走で、MCPからのseries IDをviewへそのまま保存するとPlotのoption valueと一致せず、さらにshared-view経由では参照選択後に互換参照一覧と比較値を再取得しない不整合を検出した。MCPでは解決済みPlotキーを保存し、shared-viewはmetric・横軸・参照・条件除外の変更時に既存`prepareAxes`経路を再実行するよう修正した。

正常例として、ローカルTAP 2のTotal CDR Length参照を、合成Projectの同metric/unit/kind/conditionsで選択し、WebView2のPlotsに664件の参照メンバーと候補値を表示した。条件差のあるseriesへ切り替えると不一致を画面表示し、候補値を除外した。単体境界試験ではmetric・unit・kind・regionの各不一致と未登録keyを拒否し、条件不一致のみは許容して除外状態を維持した。MCP操作前後で観察・集計は不変、JavaScript例外0件。29件のAI/MCP・Excel関連試験、Python構文、JavaScript構文、`git diff --check`を通過した。

画面証拠はローカル`tmp/ai-assistant-ref-replay-20261204d/ai-reference-overlay.png`と`ai-reference-condition-exclusion.png`で目視確認した。集約証拠は[AI連携検証](docs/evidence/ai-integration-20261204-summary.json)に追記した。この再走は公開ローカルTAP参照と合成観察値、ループバックOllama stubによるもので、実Ollama、配布EXE、研究者データ、R-38/AC-26全体の合格は確認していない。

### R-38原記録のAI相談（Q13・Q40・Q41、AC-26、V-14）

WebView2のチャットから`get_project_overview`と`get_observations`を使い、Example Bの記録値12.5%、sample、conditions、source、元ファイル、SHA-256を同じ内容で取得した。チャット応答でも値・sample・conditions・sourceを保持し、この相談中に記録が変わらないことを確認した。こちらも合成観察値によるMCP経路の実測で、モデルの科学的解釈品質や研究者実データでの受入評価を示すものではない。

### R-38登録構造・残基位置のMCP連動（Q41、AC-26、V-14）

`get_project_overview`で各配列componentに所属する登録構造のID・ファイル名・chain・出典区分・対応範囲を示し、`get_component_sequence`で正確な1-based配列位置と構造対応を返す。`show_research_view`でcomponent・1-based position・そのcomponentに登録されたstructure IDを同時に選べるようにする。座標や残基対応を新規計算せず、既存のProject対応とStructures paneを使う。

正常例は合成Example ProjectのPeptideと登録PDB chain Aを選び、配列position 2がauthor residue 10Aに対応して画面に表示されること。境界例は未登録structure ID、他componentのstructure ID、配列長外positionを拒否し、測定記録・配列・座標の保存データが不変であること。座標が未対応の位置は選択自体を拒否せず、MCP結果に未対応を明示して画面の既存表示へ委ねる。

#### 実装・実測結果

Project overviewに登録structureのcomponent所属、ファイル名、chain、origin、配列上のmapped rangeを含め、`get_component_sequence`に残基対応を追加した。`show_research_view`の`structure_id`は選択componentへの所属を検証し、任意の1-based位置と既存構造表示へ反映する。応答でその位置が構造対応済みかを返す。未登録ID、他component所属ID、配列長外位置は拒否する。

30件の対象試験とWebView2チャット再走で、合成2残基Peptideのsequence position 2がStructures paneのchain A・author residue 10Aとして表示された。画面証拠はローカル`tmp/ai-assistant-structure-replay-20261204e/ai-structure-residue.png`で目視確認し、JavaScript例外0件、保存済み測定記録不変を確認した。再走ハーネスでWinError 145の一時WebView2プロファイル削除を再試行するよう修正し、再走全体は終了コード0で完了した。

これはMCPから既存component・構造・残基対応を選ぶ経路の確認である。2残基は合成座標fixtureで、実抗体のCDR-H3や研究者データの残基対応を確認した証拠ではない。実Ollama、配布EXEとR-38/AC-26全体の合格も未確認である。

### R-38散布図・構造HydropathyのMCP連動（Q41、R-40、AC-26、V-14）

Q41の「凝集率の差を説明できそうな特徴は？」に対して、既存測定系列をPlotsのX/Y軸へ選び、対象の登録構造をStructuresで観察できる経路を加えた。新しい相関計算やHydropathy計算は追加せず、既存の`compare_metrics`とKyte–Doolittleの構造着色を利用する。Hydropathy指定は選択中componentに登録された構造とAA配列を要求し、`default`・`hydropathy`以外は拒否する。構造表現には既存の`Surface`・`Stick`・`Cartoon`・`Sphere`を公開し、表現変更も同じ登録構造が選ばれている場合だけ許可する。説明では散布図を記述的比較とし、n<3では相関係数が報告されないこと、Kyte–Doolittle着色がSAP・溶媒露出面積・凝集機構の証拠ではないことを明記する。

変更前の確認では、GUIにSurfaceとHydropathyの各選択肢は既にあったが、MCPからPlots軸・Surface表現・構造着色を同時に選ぶ引数がなく、同一構造を維持して着色だけ共有変更した際に3D再描画も行われなかった。Q41原文の正常経路と、同一候補への二系列の記録値がそろうケースを先に固定し、この既存UI経路をAI操作から呼び出す範囲に絞った。

正常例は合成Example ProjectでExample recoveryとSynthetic feature scoreの2候補を散布図にし、登録された合成Peptideのposition 2を保ちながらStructuresをSurface表現・Kyte–Doolittle着色へ変更すること。境界例は同じ系列のX/Y選択、未登録構造、AA以外へのHydropathy指定、構造のないcomponentへのSurface指定、未対応の表現名、SAPの直接指定を拒否し、研究記録を変えないこと。共有ビュー更新時に構造IDが変わらず色または表現だけ変わるケースでは、既存3Dビューを再描画する。

31件のAI/MCP・Excel関連試験を通過した。Windows WebView2のループバックOllama stub再走では、X/Y選択、2候補のPlotly scatter、n<3の係数非表示、構造chain A・author residue 10A、van der Waals SurfaceとHydropathyの凡例、測定記録不変、JavaScript例外0件を照合し、画面を目視した。[4ペイン画面証拠](docs/evidence/ai-q41-scatter-hydropathy.png)。試験値は画面連動確認用の合成値であり、凝集率や実抗体の説明には使っていない。実Ollama、実研究Projectでの解釈、配布EXEでの連動は未検証であり、R-38/AC-26全体の合格とはしない。公開bH1のCDR-H3実測は後続節に記録する。

#### 計算特徴量と未算出候補の表示（Q13・Q41）

Q13の「全部強調・提案するのもやりすぎ」という判断に沿い、未算出だけを理由に候補を推薦・順位付けせず、既存の計算系列と値のない候補を同じ画面へ選ぶ。MCPは`get_observations`でmetricの正確な記録を確認した後、`show_research_view`で計算系列を選び、対象候補の配列画面を開く。通常のProject計算結果とPlotの欠測表示をそのまま用い、AI独自の数値・ランキングは作らない。

Windows WebView2再走では合成GenBank配列に既存のCAI/tAI計算を実行し、Example A/BのCAI記録を得た。CDSは存在するがCAIを計算・保存していないExample Cを選択し、Plotsには2件のSequence computed値と1候補の欠測が表示されること、Sequencesの選択metricと保存stateが一致すること、相談前後でProject観察記録が変化しないことを確認した。コンポーネント選択とPlot metricを同時に共有する際、画面のmetric selectorが前の値を残す欠陥も再走で見つけたため、選択後に既存Plot軸を同期・再計算した。[4ペイン画面証拠](docs/evidence/ai-q41-unmeasured-computed-feature.png)。fixture値・CAI結果はテスト専用の合成配列によるもので、実抗体のDevelopabilityや実験候補の優先度を示さない。実研究Projectの不足値判定・科学的解釈・実Ollamaおよび配布版連動は未確認。

## 2026-12-04 Q41 重鎖CDR-H3選択のAI・配列・構造連動

### 対象と変更前の確認

原回答の引用を除き、確認結果は以下に記す。既存UIには配列範囲選択・IMGT番号付け・登録構造への残基対応がある一方、MCPは単一位置しか選べず、番号付け結果もAIから読めない。既存の番号付けと座標対応を変更せず、番号付けが明示する重鎖HのCDR3範囲をAIから同じGUIへ渡す。正常例は公開bH1重鎖のIMGT CDR3選択と座標範囲表示。境界例は非アミノ酸・不正domain index・chain不一致・未割当region・範囲外位置を状態変更前に拒否し、研究記録が不変であること。CDR-H3の選択を結合機能や凝集機序の証拠とは解釈しない。

### 実装と実測

`get_component_numbering`は既存`Desktop.numbered_domains`のIMGT結果をそのまま読み取り、chain、0-based domain index、完全性、領域ごとの1-based配列位置・残基・番号を返す。`show_research_view`は選択されたdomain index・chain・regionを現在のIMGT結果へ再照合してから範囲選択し、Sequencesの番号付け表示とStructuresの既存残基highlightを同時更新する。選択範囲内の登録構造座標対応数と未対応位置も返す。IMGT境界をAI自身に推定させず、未登録の座標を補わない。

公開bH1抗体の6MXR/6MXSを含むWebView2実再走はループバックOllama protocol stubで行った。Q41相当の依頼から`get_project_overview`→`get_component_numbering`→`show_research_view`を呼び、IMGT 105–117（配列位置97–109）のH鎖CDR3を配列・構造で選択した。論文に記載されたH98置換部位は配列102/IMGT 110で、6MXRのMと6MXSのFを確認。各13残基すべてが各登録重鎖構造へ対応し、測定記録・集計値は不変だった。JavaScript例外・外部HTTP要求は0件。Projectを閉じた別プロセスで再開し、6MXS、H鎖、CDR3、配列範囲97–109、F/IMGT 110と13/13の座標対応が復元した。RCSB座標のURL/SHA-256、画面、操作結果は[CDR-H3再走証拠](docs/evidence/ai-q41-cdr3-real-20261204/replay.json)に記録し、[6MXR画面](docs/evidence/ai-q41-cdr3-real-20261204/ai-cdr-h3-6mxr.png)、[6MXS画面](docs/evidence/ai-q41-cdr3-real-20261204/ai-cdr-h3-6mxs.png)、[再開後画面](docs/evidence/ai-q41-cdr3-real-20261204/ai-cdr-h3-reopened.png)を目視した。局所MCP endpointは画像から除外した。

対象AI/MCPとExcel試験は32件通過し、Python compile、JavaScript syntax、`git diff --check`も通過。これは公開6MXR/6MXSのCDR-H3選択・変異残基往復を示すが、R-38/AC-26全体の合格ではない。実Ollamaモデル、研究者本人のProject、配布EXE、他の番号付けschemeや部分・異常ドメインは未検証で、研究者受入とAC-23等は依頼者の除外指定を維持する。
# 2026-12-04 AC-17 最大化ペインの保存・再開（変更前スコープ）

対象は聞き取りQ9・Q17・Q34、要求R-09・R-10、受入AC-17/18、技術検証V-09・V-11・V-17。既存のソース確認で、ペイン最大化状態`focusedPane`はプロジェクト表示状態`view.presentation`へ保存されず、再開時の`prepareWorkspace()`で無条件に解除されることを確認した。最大化は一時操作だが、AC-17は表示状態・レイアウトの保存と再開を求めるため、ユーザーが保存して終了した最大化ペインを復元する。

正常例はStructuresを最大化したままProjectを保存し、アプリを終了して新規プロセスで再開した後、Structuresだけが表示され、残基・構造・カメラ等の既存状態を保ち、「Restore Structures」から4ペインへ戻れること。境界例は最大化中のペインを非表示にする操作、Detach中のメインレイアウトの最大化状態、Reset layoutで古い最大化状態が残らないことである。入力は既存の合成AC-17 Project、出力はGUI状態・再開後画面・集約JSONで、科学データを加えない。変更は一つの`presentation`値の保存・復元と再走に限り、AC-23長時間安定性、研究者本人の受入、複数モニター/DPI、大規模負荷試験を追加しない。

## 実装・検証結果

`workspace.js`で最大化対象を`view.presentation.maximizedPane`へ保存し、Project再開時に復元するよう変更した。非表示にした最大化ペインと`Reset layout`では値を消し、別ウィンドウ側でメインWorkspaceの最大化状態を上書きしない。

`tests/workspace_replay.py`をソース版と現行Windows配布版で実行し、Structuresを最大化して保存した後、新規プロセス再開でStructuresだけが表示されること、選択残基・構造カメラ・暗色テーマ・Plot非表示・比較対象が保たれることを確認した。再開後にStructuresを隠すと最大化状態が解除され、再表示とレイアウト初期化で4ペインへ戻った。両版ともWebView2 158.0.4370.45、JavaScript例外0件。再開後の最大化画面を目視確認した。集約証拠は[AC-17最大化保存・再開](docs/evidence/windows/priority-three/ac17-maximized-resume-20261204/summary.json)、画面は合成Exampleのため`tmp/p3-maximize-20261204/`に保持した。

さらに公開2H2/3C1の分離窓再走でも、配列・構造窓を開いたままメインのAntibodiesペインを最大化し、分離配列から残基を選び直した後もメインレイアウトにその状態が保持されることを確認した。両版で分離窓のView操作を無効化し、別プロセス再開後のメイン最大化状態、分離窓の配置とカメラ、Dock後に4ペインへ復帰できることを確認した。測定値や配列を含む画面・実行ログはローカル`tmp/p3-maximize-detached-20261204/`に置き、集約JSONには含めていない。

回帰試験は`pytest -q`で225件通過し、Python/JavaScript構文検査と`git diff --check`も通過した。配布フォルダーにソースと同一SHA-256の`workspace.js`を反映し、その配布版GUIを再走した。Python実行ファイルの再ビルドは不要な静的UI変更のみ。Windows ZIPも同じ配布フォルダーから再生成し、内包`workspace.js`のSHA-256一致を確認した。

この実測は合成Projectの最大化保存・再開経路であり、AC-17/18全体や製品全体の合格を示さない。単一モニターのみを使い、研究者本人の受入、AC-23、複数モニター/DPI、大規模負荷試験は依頼者の除外指定を維持する。

# 2026-12-04 R-34 注釈付きDesign配列のGenBank納品（変更前スコープ）

対象は聞き取りQ1・Q2・Q6・Q8・Q15・Q26・Q32、要求R-04・R-12・R-14・R-34・R-36、受入AC-01・AC-11・AC-16・AC-17・AC-24、技術検証V-07・V-09・V-12。現状のDesign出力はFASTAのみで、FASTAではCDS・Feature位置・配列トポロジー・注釈Qualifierを納品ファイルへ持ち越せない。R-34のプラスミドGenBank出力に対応し、編集後の注釈付きDNAを一つの標準ファイルで再利用できるようにする。

正常例は公開Biopython SnapGene parser fixtureをImportし、Libraryへ登録・Project配列と比較・Designで塩基を挿入し、GenBankへ出力後に再Importすること。塩基配列、linear/circular topology、既存Feature/Qualifier、変更後Feature座標、Library出典SHA-256・編集数・設計意図が照合できること。別の合成CDS例は置換後の翻訳Qualifierが再計算値と一致すること。境界例は円環原点をまたぐcompound locationのpart順序を保ち、exact座標・strand・topologyを確定できないFeatureや古くなったCDS翻訳を無言で出力せず、理由を表示してFASTA等の代替を選べること。入力は公開parser fixtureと試験用合成配列、出力・Project・画像はローカルTempとし、公開研究配列・測定値を含めない。

変更はDesign画面のGenBank出力、Feature演算子の保持、標準GenBankへの書出しと再Import試験に限定する。独自SnapGene writer、外部通信、未知のannotationからの予測生成は加えない。ソース版・配布版の実GUI再走、出力再Import後の値照合、回帰試験を行う。容量制約で現行実行ファイルを更新・再構築できない場合は配布版の未検証を明示する。

## 実装・検証結果

DesignのDNA編集結果を標準GenBankとして保存する操作を追加した。Project/Libraryの現在の配列・Feature・topology・SHA-256とDesign元を再照合してから書き出し、Project/Libraryファイル自体への上書きを防ぐ。Featureの`join`/`order`、Qualifier、linear/circular、検証可能なCDS翻訳、base出典SHA-256、編集数、設計意図を保持する。CDS翻訳は編集後の座標・frame・translation tableで再計算し、検証できない古い翻訳は削除して理由を注記する。fuzzy座標、失われた座標、未知topologyは推定せず、FASTA等を選ぶよう拒否する。

SnapGeneのforward/reverse/both/unspecified方向情報は`/snapgene_direction`として出力し、アプリ再取込時に`parts`へ復元する。GenBankのflat-file位置記法だけではboth/unspecifiedを正確に表せないため、そのFeatureには標準`/note`でも制約を明記する。custom qualifierを無視する外部ソフトでは位置の`+`表記を方向と誤認する余地が残るので、そうしたソフト間での意味保持は未検証である。

公開Biopython SnapGene fixture `sample-d.dna`（SHA-256 `9f2b69c06c2a49f23bd41d02672fbd4ee037ce8b575e754be79bac9834130fa3`）を用い、ソース版と新規配布EXEの実GUIでProject取込、Library登録・再開、配列比較、Library由来Design、FASTA/GenBank出力、出力再Import、Project登録まで再走した。両版でWebView2 `158.0.4370.45`、ブラウザー例外0件、100%一致、1塩基挿入後の1,001 nt、4 Featureの型・座標・既存Qualifier、出典SHA-256・設計意図を確認した。公開円環fixture `looped_feature.dna`でも円環topologyと原点をまたぐFeatureをGUIで登録し、合成GenBank試験ではpart順を再取込照合した。集約JSONと画面は[GenBank実測証拠](docs/evidence/windows/priority-four/genbank-design-20261204/summary.json)、ソース版は`source-cds-genbank-final/`、配布版は`package-cds-genbank-final/`に置いた。公開fixtureと合成入力以外の研究資料は使っていない。

初回の再構築ではPyInstallerの`--collect-all mcp`が、製品実行に使わないMCP CLIの任意依存`typer`を要求して停止した。ビルド定義を、実際に利用する`mcp.server`と`mcp.client`の収集へ限定し、追加依存を入れず再構築できることを確認した。初回の配布GUI再走では比較描画の非同期待機、Windows保存ダイアログが閉じた後のUI Automation参照切れ、ダイアログ未検出が試験ハーネスの弱点として見つかった。画面更新待機、全可視ウィンドウの識別、閉じたダイアログの再列挙を加えた。初回のソースGUI再走は一度`StackOverflowException`で終了したが、別プロセスの再走ではソース版・配布版とも全経路が成功した。発生条件は特定できていない。

最終`pytest -q`は233件通過（18.94秒）。未指定方向CDSは、同じfeature配列なら既存翻訳を保ち、塩基が変化した場合は未検証翻訳として削除する境界も確認した。CDS翻訳`MAMA`とsignal peptide翻訳`MA`を含む合成GenBankもソース版・配布版で一致した。Python構文、JavaScript構文、ファイルダイアログ試験ハーネス構文、`git diff --check`も通過した。Windows配布ZIPのCRC検証はエラーなし、内包`workspace.js`（SHA-256 `a8e28b26ae1cce26e46da83f6ea5437d2d0d13d440671e056e90e3b04b7bfc8f`）はソースと一致。EXE SHA-256 `1a1bf00e7051d365551220563fd7bb4313317b51fedeb1981d4838b1d33718ea`、ZIP SHA-256 `ed2022679b0225a670ad2eff094fee7dd5762e456f475d05c105864ddb6b9784`、ZIPサイズ50,753,325 bytes。READMEの配布同梱一致も確認し、最終再構築後のEXEでGenBank取込・確認保存、成熟配列FASTA出力、重複Import拒否を短いGUI再走で確認した（[配布EXEのダイアログ再走](docs/evidence/windows/priority-four/genbank-design-20261204/package-file-replay-final.json)）。

この証拠はR-34のDNA GenBank納品と公開SnapGeneのLibrary/Design往復を対象とし、製品全体の全R/AC/V合格を示さない。AC-23長時間安定性、研究者本人の受入、複数モニター/DPI、大規模負荷試験は依頼者の除外指定どおり評価対象外。

# 2026-12-04 V-04 静的SAPの独立算術照合

対象はV-04とAC-08のうち計算値の再現性に限る。Chennamsetty et al.は各中心原子から距離R内の残基について、近傍側鎖の露出面積を完全露出ALA-X-ALAの側鎖面積で割り、Black–Mould疎水性を重み付けした寄与を合算すると定義している。元論文の計算はシミュレーション平均を含む。製品は登録座標に対する静的スナップショットとして表示し、その差を明示している。本検証は式の算術再現を対象とし、動的SAPや凝集予測の妥当性は評価しない。

回帰時に空間セル高速化を介さない参照計算を`tests/sap_independent_reference.py`に追加した。参照側は選択鎖の原子と全近傍側鎖原子間の距離を直接走査し、5 Å境界を含む距離条件、原子寄与、残基平均、正の原子値合計を再計算する。両側で面積を比較可能にするためSASA計算とA-X-A参照表は共有するが、製品のSAP計算関数・セル事前選別は使わない。

公開GDPa1 datasetとRCSB 1N8Z/7V5Nのハッシュを照合し、Trastuzumab 1N8Z Chain B、Bevacizumab 7V5N Chain B/Fの計3鎖を独立比較した。全3鎖でchain total差は`1.2e-13`以下、最大残基平均差は`1.2e-16`以下。登録構造マッピング、scored residue数も一致した。個別値・範囲・入力SHA-256は[独立算術照合JSON](docs/evidence/windows/priority-two/sap-independent-20261204.json)に記録した。

公開入力の実行コマンドは`.venv\Scripts\python.exe tests\sap_independent_reference.py --dataset tmp\gdpa1\GDPa1_v1.2_20250814.csv --structure-dir tmp\gdpa1 --output docs\evidence\windows\priority-two\sap-independent-20261204.json`。この追加後に全回帰試験233件も通過した。

これは同じBiopython Shrake–Rupley実装を共有した静的計算の算術照合であり、独立SASA実装との検証ではない。入力構造に測定凝集値は含まれず、予測性能・因果・実験的妥当性は示さない。AC-08全体、V-04全体の受入は継続する。

FreeSASAによる独立SASA比較も評価したが、このWindows/Python 3.12環境では`pip download --only-binary=:all: freesasa`が対応wheelなしで失敗し、利用可能なC/C++ compilerもなかった。製品依存の追加やコンパイラー導入は行わず、SASAエンジン独立照合を未検証に残す。FreeSASAの[Python bindings documentation](https://freesasa.github.io/python/intro.html)はWindows wheelのPython対応範囲を3.7–3.11としている。

# 2026-12-04 AC-15 構造座標に結び付く外部残基指標（変更前スコープ）

対象は聞き取りQ4・Q7・Q32・Q33、要求R-23・R-26・R-30、受入AC-15、技術検証V-09・V-10・V-17。現行の外部位置トラックは登録配列の1始まり位置と残基記号を照合するが、構造由来の結果も同じコンポーネントへだけ保存され、どの登録構造・著者鎖・著者残基番号/挿入コードから得た値かを保持しない。そのままでは同じ配列の別構造へ同じ値を着色できる。

構造別の位置依存結果を受け入れる専用の明示入力を追加する。行には著者鎖、著者残基番号、挿入コード、残基記号、指標、値、単位、条件、出典を含める。利用者が現在選択中の登録構造を選び、保存済みの完全一致配列マッピングを再検証してから各著者座標を配列位置へ写像する。プレビューには候補・成分・構造ファイル・座標ハッシュ・鎖・写像後の配列位置を示す。保存後は対象構造を選択中に限り、既存の配列プロパティと構造色付けで観察する。

正常例は公開1IGTのように挿入コードを含む構造対応と、外部形式を模した合成値を使い、入力著者番号→配列残基→同じ構造上の色値→保存再開をGUIで照合する。これらの合成値を実験値・公開予測結果として扱わない。境界は別鎖、別構造、未マップ/欠損残基、挿入コード違い、残基記号不一致、重複行、欠測値であり、推定オフセットや別構造への転用を行わない。ファイル・DB・画面証拠はローカルに置く。

変更は入力形式、プレビューと保存、構造単位のSQLite位置指標、既存トラック選択への表示連携、およびAC-15の専用GUI再走に限定する。既存の配列位置トラックは維持する。

## 実装・検証結果

「Position metrics for selected structure」を追加した。入力列は著者鎖、著者残基番号、挿入コード、残基記号、指標、値、単位、条件、出典。登録構造の座標原本をSHA-256で確認し、保存済みの厳密な配列マッピングを原本から再生成して一致照合した後、著者座標を1始まりの配列位置へ変換する。保存時にも構造ID・座標ハッシュ・鎖・配列マッピング・残基記号を再照合する。結果は構造IDに外部キー接続し、通常の位置トラック/配列選択と同じ構造の着色で表示する。現在選択中と異なる構造IDからの値は一覧に返さない。既存の配列位置指標は引き続き全ての厳密に対応する構造で使える。

公開SnAggRの6MXR.cif（SHA-256 `cfa925a647a7cb97c07a4f13a7632ee7a6bdfdad1033d9f4a21c679f255a95b6`）をローカルから読込み、鎖Hの著者残基52A・Proが配列位置53へ対応することを使った。値0.25/0.75は入力経路を確認するための明示的な合成fixtureであり、論文値・実験値・公開計算結果ではない。別の登録構造ID、誤鎖、存在しない著者番号、挿入コード違い、残基記号違いの入力を拒否し、レビュー後の保存、構造色付け、別構造への切替、プロジェクト再開後の選択/色復元をソースGUIで確認した。WebView2は`158.0.4370.45`、再開後を含む両replay helper結果は`pass=true`、画面上の例外・外部ネットワーク要求は0。期待される無効入力の拒否は再走スクリプトの境界結果に保存する。

入力パーサ/SQLite結合の回帰試験16件と製品全体の241件（17.81秒）、Python/JavaScript構文検査、`git diff --check`は通過した。ソース版とPyInstaller配布版で同じ公開構造GUI経路を実行し、WebView2 `158.0.4370.45`、保存再開、別構造での非表示、外部通信0件を確認した（[ソース版](docs/evidence/windows/priority-two/structure-position-metric-20261204/source-replay.json)、[配布版](docs/evidence/windows/priority-two/structure-position-metric-20261204/package-replay.json)、[画面](docs/evidence/windows/priority-two/structure-position-metric-20261204/structure-position-linked.png)）。更新ZIPはCRC errorなし、内包workspace.jsとREADMEはソースと一致。EXE SHA-256 `d9fd11deedc573d567e4b3d4c62fbd82a2e32b0436fc61042f6f726cc4b15873`、ZIP SHA-256 `53797ab91f12376b8cf8a1459cf16f38ba921e0c39d2098f6fb75757a402341c`。実際の外部計算出力での科学値照合と全体受入AC-15は残る。

## 2026-12-04 AC-15 FreeSASA実出力の構造位置連動

対象は聞き取りQ4・Q7・Q32・Q33、要求R-23・R-26・R-30、受入AC-15、技術検証V-09・V-10・V-17。外部計算をアプリ内に抱え込まず、結果を再現可能な由来とともに読み込み、対象構造・残基・配列位置・色を行き来できることを検証した。絶対SASAを含むFreeSASA RSA形式とShrake–Rupleyの条件は[FreeSASA CLI documentation](https://freesasa.github.io/doxygen/CLI.html)に記載される。

公開RCSB 6MXR座標（SHA-256 `cfa925a647a7cb97c07a4f13a7632ee7a6bdfdad1033d9f4a21c679f255a95b6`）からアプリが生成した登録表示座標PDB（SHA-256 `1a41d1d6490f5ba04c692525dd9fd159dec239e9254bece7bfe9663fde986402`）と完全一致する入力を、FreeSASA CLI 2.1.2で計算した。計算はShrake–Rupley、ProtOr半径、1.40 Åプローブ、960点、タンパク質鎖H/L/A/Bを含む座標文脈。取り込んだ指標はRSA出力の残基ごとのabsolute total SASA（Å²）であり、relative値、実験測定値、SAP、凝集予測として扱わない。FreeSASA CLIは評価用に一時取得し、製品依存や配布物には追加していない。

重鎖の登録配列長236残基のうち座標で観測・対応した219位置に219値があり、対応済み位置での欠測は0、挿入コード付き位置は7。著者鎖Hの52A Proを配列位置53へ結び、配列プロパティ表示、同じ構造の残基着色、Cartoon/Fit/Focus、保存・再開で照合した。指標行は単位・条件・出典を保持し、別の登録構造へ切替えるとそのトラックは表示されない。

ソース版とローカル`dist`配布EXEのWindows GUI再走は両方で取込前後・再開後が通過し、WebView2は158.0.4370.45、予期しないJavaScript例外0、外部ネットワーク要求0。誤鎖、未対応の著者座標、誤残基記号、挿入コードを落として生じる座標/残基不一致はそれぞれ拒否された。挿入コード境界は他の同じ著者番号行を除いて試し、重複行拒否に紛れないことを確認した。配布EXE SHA-256は`d9fd11deedc573d567e4b3d4d62fbd82a2e32b0436fc61042f6f726cc4b15873`。同梱ZIPは50,760,051 bytes・CRC検査成功・SHA-256 `53797ab91f12376b8cf8a1459cf16f38ba921e0c39d2098f6fb75757a402341c`で、内包EXEと再走対象は一致する。別の配布再走に記録されたEXE SHA `56D4C36A…`でAC-15を再走したとは主張しない。集約結果は[AC-15証拠](docs/evidence/windows/priority-two/ac15-freesasa-20261204/summary.json)に記録した。座標原本、RSA、個別残基の値、Project、スクリーンショットはローカル`tmp/ac15-dssp-20261204/`に保持し、集約JSONには個別値を含めない。

変更後の全回帰試験241件（17.47秒）、再走/生成スクリプトのPython構文、集約JSONの読込、`git diff --check`が通過した。製品実行コードと依存一覧は変更していない。

この結果は一つの公開構造で外部結果の著者座標→配列位置→同構造上の表示/色を確認した部分証拠であり、別ツール形式、候補間の実研究比較、修飾・糖鎖を含む分子範囲、研究者による受入を検証していない。AC-15および製品全体の合格は宣言しない。製品コード・実行依存・ライセンス区分は変更していない。

# 2026-12-04 検証生成物の整理

Cドライブの空きが85,741,568 bytesまで減少していることを確認した。`tmp/ac24-old-dist-20261204/`（旧配布フォルダー複製、96,351,311 bytes）、`tmp/ac24-old-dist-zip-20261204.zip`（同旧版の複製ZIP、37,628,651 bytes）、PyInstaller中間生成物`build/AntibodyInsight/`（46,847,803 bytes）、`.pytest_cache/`（26,259 bytes）を削除し、182,063,104 bytesを回収した。最新の`dist/AntibodyInsight/`と`dist/AntibodyInsight-Windows-x64.zip`は保持し、ZIP SHA-256 `b0cbd2bdae4a22a54704ce8bcd3d827827b7fcdc1bbdad6fc0563a17ab8b9ad8`を照合した。削除後のCドライブ空きは267,804,672 bytes。

検証用の一時ファイルと公開データ取得物が誤ってGitへ入らないよう`.gitignore`に`tmp/`を追加した。`docs/evidence/`の集約証拠と配布物は削除していない。共有のpnpm/npm/Python/ブラウザーキャッシュとユーザーデータには触れていない。PyInstaller中間物は次の配布ビルドで再生成される。

配布版再検証前に、中間AC-24コドンCSV再走3世代、優先④の旧ソース・診断再走3件、Design削除操作の旧再走4世代、修正前Bevacizumab図再走1件をローカル`tmp/`から除去した。計20,703,504 bytesの重複生成物を削除し、当時のCドライブ空きは298,496,000 bytesだった。最終AC-24再走、公開GDPa1/SnAggR入力、現行配布物、集約証拠は保持した。

新しい配布版の全回帰とGUI再走が通った後、再生成可能な`build/AntibodyInsight/`（46,847,803 bytes）と`.pytest_cache/`（25,408 bytes）を除去した。配布EXE/ZIPを保持した状態でCドライブ空きは296,419,328 bytes。検証用最新GUI証拠と公開入力は無視対象のローカル`tmp/`へ残し、共有キャッシュやユーザーデータには触れていない。

同じ公開GUI再走のResults CSVを照合した後、旧PNG再走3件、`tests/__pycache__/`（2,158,255 bytes）、実行中プロセスがないpytest一時領域`%LOCALAPPDATA%\Temp\pytest-of-yukis\`（20,123,287 bytes）を削除した。古い出力を計25,131,077 bytes整理し、最新のPlots・Workbook・CSV・再開後画面を含む`tmp/ac08-bevacizumab-plot-csv-verified2-20261204/`は残した。整理後のCドライブ空きは約284MB。

さらに`%LOCALAPPDATA%\Temp\`直下のAntibody Insight検証生成物92件を確認した。開発記録で端末内保管を指定した`antibody-insight-gdpa1-evidence`、`antibody-insight-gdpa1-public-data`、`antibody-insight-snaggr-sap-records-final-20261203`、`antibody-insight-bevacizumab-sap-final4-20261203`は保持した。記録参照がなく使用中プロセスもない旧再走87件を削除し、合計495,441,016 bytesを整理した。FreeSASA一時ソース複製`antibody-insight-ac08-freesasa-verify-20261203`だけは内部`.git`の隠し/読み取り専用属性に対する強制削除を自動ポリシーが拒否したため保持した。最後の確認時のCドライブ空きは776,916,992 bytes。現在のFreeSASA出力、製品配布物、最新のGUI生証拠には触れていない。

# 2026-12-04 R-11/AC-12 構成要素別の指標表示（変更対象）

根拠は本人のQ18・Q19・Q37、確定要求R-11、受入AC-12、データ表現範囲を調べるV-10。Q37では抗体を親行、可変数の構成要素を子行に展開する案Bを本人が選んでいる。R-11はIgGの固定HC/LC列を避け、候補ごとに任意個数の名称・種類・配列を扱うことを定める。

変更前の実装照合では、SQLiteはcandidate→componentの一対多、一覧は親候補と構成要素子行を表示する一方、子行には種類・長さしかなく、component IDを持つCAI/tAI/RNA等の計算値は候補親行の集約に混ざっていた。列単位で値を選択・表示できても、どの構成要素に属するかを一覧から正しく確認できない。

変更範囲は、既存の列選択を使い、候補由来の測定・集計値は親行に、component IDが記録された値は該当する子行に表示すること。データは既存SQLite集計から読み、英語GUIの一覧で表示する。分子形式用の固定列・IgG専用分岐・科学的数値の再計算は追加しない。

表示後の数値ソートもQ18の操作条件に含むため、列ヘッダーでcomponent単位の指標を選んだときは、候補グループ内の子行だけを値で並べ替える。複数値・欠測値を単一値へ集約せず、曖昧な行は末尾に安定して残す。候補単位の値の既存ソートは維持する。

正常例は1構成要素のVHH、2構成要素のIgG、3個以上の任意構成例で、異なる子要素に記録された計算値が各子行にのみ出ること。候補レベルの測定値は親行に残ること。境界例は計算値なし、値の欠測、同一要素の複数feature値、同一候補の別要素の値、および親行/子行選択の状態保持。payload/linker/conjugation-site/DARの保持・表示境界と、スナップショット/再開後の表示はV-10/AC-17の関連として別途受入条件に照合し、AC-12全体の合格をこの表示変更だけで宣言しない。

## 実装・検証結果

`antibody_insight/ui/workbench.js`で親候補行と構成要素行を分離し、`component` IDのあるCAI・tAI等は同じIDの子行だけへ、測定・集計値は候補の親行だけへ表示する。適用対象外・未計算は空欄のままにし、種類、長さ、単位、計算条件、出典の表示を維持した。構成要素指標のソートは親候補の順を変えず、各親内の子行を並べる。値が複数で順序を確定できない行と欠測は末尾に置く。`drawColumnOptions()`で列チェックを複数回変更すると前回のチェックが失われる既存問題も、現在状態を読み直してから更新するよう修正した。

`tests/component_hierarchy_replay.py`で明示的な合成配列を作成し、IgG相当2要素、VHHアミノ酸配列1要素、多重特異性相当4要素、ADC相当2要素をGUIへ登録した。Human参照を用いたCAI/tAI値は既存計算コードが合成CDSから生成した表示試験値で、実験値や発現予測として扱わない。候補ごとの異なる合成親値、各componentの実値、VHHと未計算fragmentの欠測を照合し、別要素/親へ値が漏れないこと、子行ソートで親候補順が変わらないことを検証した。

Windows 11 build 26200、Python 3.12.10、PyInstaller 6.22.3、WebView2 158.0.4370.45で、ソース版と配布版の初回起動・DB保存後の新プロセス再開を各1回ずつ実施した。4走すべて合格、JavaScript例外0件。列選択、選択component、ソート方向、子行順が再開後にも復元された。受入試験は全241件が15.33秒で通過し、JavaScript/Python構文検査と`git diff --check`も通過した。

再現コマンドは`.venv\\Scripts\\python.exe tests\\component_hierarchy_replay.py docs\\evidence\\windows\\priority-four\\component-matrix-20261204 --executable dist\\AntibodyInsight\\AntibodyInsight.exe`。集約JSONとソース/配布版それぞれの初回・再開後画面は[component-matrix-20261204](docs/evidence/windows/priority-four/component-matrix-20261204/)に保存した。生成配布物のEXE SHA-256は`2ebaa7c4ce82a4bd4bead30938ed36f93b68c824a3284c0ec976ebd20222ab87`、ZIP SHA-256は`613bf9048d5acbdf4872c4f332fcf0e09ab96add8ff018f73a90b0753aa0166c`。ZIPは1,298項目すべて読込み検査に合格し、workspace.js、workbench.js、workspace.cssの各SHA-256がソースと一致した。

この結果は構成要素別の親子表示と数値連動を合成データで実測した部分証拠であり、科学計算の独立妥当性を検証したものではない。AC-12/R-11全体は未合格。候補間でのLibrary構成要素再利用をこの再走では確認していない。また、ADCのlinker・payload・結合部位・DAR分布を候補へ関連付けて保持・表示する手段は未実装/未検証であり、V-10も完了していない。次はこの必要情報を化学構造エンジンなしで記録でき、DAR分布を単一分子構造に誤表示しない最小の候補別データ経路を実装・GUI再走する。

# 2026-12-04 検証生成物とキャッシュの整理

配布版と初回/再開GUIを照合した節目で、再生成可能なPyInstaller中間物`build/AntibodyInsight/`（46,847,803 bytes）、`.pytest_cache/`（25,408 bytes）、`tests/__pycache__/`（780,724 bytes）、`antibody_insight/__pycache__/`（521,430 bytes）、このAC-12再走の重複一時出力（512,291 bytes）、生成済み`AntibodyInsight.spec`（1,638 bytes）、および実行中pytestがないことを確認した`%LOCALAPPDATA%\Temp\pytest-of-yukis\`（15,033,358 bytes）を削除した。対象の計測合計は63,722,652 bytes。Cドライブ空きは整理前637,194,240 bytes、整理後700,145,664 bytesで、実測増加は62,951,424 bytesだった。

利用者に渡す`dist/AntibodyInsight/AntibodyInsight.exe`とZIP、今回の集約JSON・4枚のGUI画面、要求対応用の既存証拠、ローカル公開データには触れていない。`docs/evidence/`は1,705ファイル/約156.7MBあるが、要求トレーサビリティの証拠なので保持した。%TEMP%のFreeSASA評価ソース複製`antibody-insight-ac08-freesasa-verify-20261203`（前回確認時31,328,285 bytes）は、内部`.git`属性のため過去の強制削除が自動承認レビューに拒否されており、回避せず残した。共有pip/pnpm/npm/ブラウザーキャッシュやユーザーデータは対象にしていない。

# 2026-12-04 R-11候補別分子情報の保存経路（実装前スコープ）

原回答の引用を除き、確認結果は以下に記す。R-11は抗体形式と可変構成要素を扱い、ADCのpayload/drug、linker、薬物結合部位、DAR分布の保持・表示を要求する。AC-12はIgG、VHH、多重特異性抗体、ADCを登録し、各構成要素と適用可能な指標を候補の親子行で確認する受入条件である。V-10はADC、糖鎖、複合体、修飾、複数構造の必要な表現範囲を判定対象にする。

今回の操作範囲は候補親行から分子詳細を開き、報告された候補形式、薬物/payload、linker、結合部位、DAR分布、出典、条件、補足を自由記述で保存し、同じ候補から再表示すること。入出力は候補IDと利用者入力の文字列から、同一ローカルSQLiteプロジェクト上の候補別文字列および英語GUI表示への往復である。正常例は合成ADC記述の保存・候補行表示・再起動後の復元。境界例は空欄、候補の取り違え、長さ上限超過、欠落した候補ID、テキストの残基番号/分布をアプリが解釈・座標転送しないこと。DAR分布は分布の記述として示し、単一の整数DARや単一分子構造へ変換しない。部位は入力時の表記・番号体系・出典を保持し、配列/座標との対応は別途照合されるまで表示上も未確定とする。

変更前の分類はQ22/R-11/AC-12/V-10。ここで行うのはADC付帯情報を保存・表示する候補別データ経路とそのGUI操作の検証であり、Q22の糖鎖・PTM・末端処理・抗原・相互作用の位置依存表示や、AC-12全体、R-11全体、V-10の合格を宣言する作業ではない。結果と未解決範囲は実走後に下記へ追記する。

## 実装・検証結果

`candidate_metadata`を既存SQLiteプロジェクトへ遅延追加する互換テーブルとして実装した。候補IDに結び付く形式、payload/drug、linker、薬物結合/結合部位、DAR分布、出典、条件、補足の8文字列をそのまま保持する。表示要求時に旧プロジェクトへテーブルを追加するだけで、プロジェクト形式番号や既存候補・測定値を変更しない。最大長は各欄20,000文字とし、無効な候補ID・非文字列・未知の欄名を拒否する。記述は解析・正規化せず、部位番号を残基や座標へ割り当てない。DAR分布を整数や単一分子へ変換しない。

候補親行の`i`ボタンから英語の**Candidate molecular details**を開き、保存後は同じ候補のボタンから再表示できるようにした。別窓へは既存のプロジェクト変更通知で更新する。境界をダイアログに明記し、入力を候補のローカル`.ais`へ保持する。READMEに操作を追記した。

`tests/test_candidate_metadata.py`で旧形式プロジェクトに対する遅延テーブル作成、入力保持、候補間分離、不正候補/欄/型/長さの拒否を検証した。全回帰は243件合格（16.33秒）。`tests/component_hierarchy_replay.py`を拡張し、合成ADC記述の入力・保存・候補別表示・新プロセス再開を追加した。`candidate-molecular-details-package-20261204/summary.json`に記録したソース版と配布版の初回/再開の4走はいずれも合格し、JavaScript例外は0件。画面は[検証証拠](docs/evidence/windows/priority-four/candidate-molecular-details-package-20261204/)に保存した。別途ソース版再走も合格した。

Windows 11 build 26200、Python 3.12.10、PyInstaller 6.22.3、WebView2 158.0.4370.45。配布ZIPは1,298項目の読込検査に合格し、`index.html`、`workbench.js`、`workspace.css`はソースと配布物でSHA-256一致を確認した。EXE SHA-256は`c3da52c69f2d2f1bfd88064a3e04f63b7745c7c9fd2ae3513811aa883a02dd15`、ZIP SHA-256は`b1756b691c8a0338d8b8a17e29a90c190b2e55785f53815d053331c6d9104d34`。

これは合成ADC表記で候補別の記述保存を確認した証拠に限る。実ADCや実験条件の妥当性、結合部位の配列/座標マッピング、化学構造・DAR解析は未検証。AC-12/R-11全体は未合格で、Q22の糖鎖/PTM/末端処理/抗原/相互作用の位置依存表示と、V-10の他のデータ表現範囲も未完了。次はQ22の位置依存注釈へ戻り、測定/配列/構造の既存位置連動とデータの出典を再利用して必要範囲を絞る。

## この節目の検証生成物整理

ビルド・全回帰・ソース/配布GUIの再開確認後、プロジェクト内の`build/AntibodyInsight/`（46,853,101 bytes）、`AntibodyInsight.spec`（1,638 bytes）、`.pytest_cache/`（25,619 bytes）、`tests/__pycache__/`（795,660 bytes）、`antibody_insight/__pycache__/`（525,661 bytes）、`tools/__pycache__/`（15,280 bytes）と、このプロジェクトの`%LOCALAPPDATA%\\Temp\\pytest-of-yukis\\`（8,319,500 bytes）を削除した。合計56,436,459 bytesの再生成物を対象にし、Cドライブ空きは633,229,312 bytesから684,961,792 bytesへ実測51,732,480 bytes増えた。後続で重複するソースのみの証拠フォルダ（474,718 bytes）も削除し、配布版とソース/配布版両方を含む一組の証拠に整理した。

TempのFreeSASA評価複製は元の31,328,285 bytesから、通常の再帰削除で書込み可能な部分を除去した。隠し・読み取り専用の`freesasa-source/.git`がWindowsからアクセス拒否となり、3,633,792 bytes残る。以前`-Force`付きの削除は自動承認レビューで拒否されているため、属性変更や別経路での回避は行っていない。Cドライブ空きは最後の実測で712,937,472 bytes（約0.66 GB）。`dist/`、参照可能な要求証拠の画像/JSON、公開例データは残した。

# 2026-12-04 AC-12 Library候補間再利用（実装前スコープ）

前回のAC-12確認ではLibrary要素を別候補へ再利用する操作を試していない。R-11/AC-12/Q18/Q19/Q37に対し、Project内の候補A由来の構成要素をローカルLibraryへ登録し、Library画面で異なる候補Bを選び、Bの構成要素として採用する実GUI操作を確認する。入力は選択中Project componentとLibrary側の登録情報、出力は候補Bに属する追加componentと保持された元ファイル/ハッシュ/注釈である。正常例は候補IDがBとなり、既存Aの構成数を変えず、元バイト列と出典が維持され、新プロセス再開後にもBの要素を選択できること。境界はソース候補と採用先候補のIDが異なることを明示し、元候補への誤帰属を拒むか検出できるかである。

## 実測結果

`tests/library_replay.py`で既存の再利用経路を、componentの元候補とは異なる候補を指定するGUI操作に変更した。`Example A`に属するProject componentをLibraryへ登録し、Library画面で`Example B`を選び`SP from Library`として採用した。`Example A`のcomponent数は変化せず、追加行は`Example B`のIDを持つ。元ファイルのバイト列、SHA-256、Libraryのorigin/notesリンクが保持された。別プロセスでProjectを開き直したあとも、Example Bのcomponent行がツリーに表示されることを確認した。

Windows配布版GUIでの再走は`pass: true`、JavaScript例外0件、WebView2 158.0.4370.45。再現結果は[`library-replay.json`](docs/evidence/windows/priority-four/candidate-library-reuse-20261204/library-replay.json)、画面は[Libraryから候補Bへの採用](docs/evidence/windows/priority-four/candidate-library-reuse-20261204/project-reuse-provenance.png)。この再走は既存のLibrary/Design経路も含み、入力は合成配列・合成観察値のみ。AC-12/R-11の構成要素再利用操作を部分検証したが、実研究データの妥当性やQ22の分子位置注釈は検証しておらず、要求全体の合格を意味しない。

## GUI再走後の生成物整理

再走終了後に`tests/__pycache__/`と`antibody_insight/__pycache__/`を削除し、pytest一時領域・PyInstaller中間物が残っていないことを確認した。Cドライブ空きは整理直前705,261,568 bytes、直後705,359,872 bytes。最終実測705,359,872 bytes（約0.66 GB）。配布物と要求証拠は保持した。FreeSASA評価複製の隠し・読み取り専用`.git`は3,633,792 bytes残存している。

# 2026-12-04 Q22/R-23 注釈から構造への位置連動（実装前スコープ）

Q22で研究者は、修飾等の「どこがどうなってるのか一目瞭然で配列・構造をみたい」と述べた。R-23は配列座標に沿う注釈トラックを求め、実験確認済みと予測/推定を区別する。既存のインポート済みsequence featureと厳密な構造残基mappingを再利用し、新しい化学モデルは導入しない。

対象操作は、由来ファイルに保持されたGenBank featureを全長表示・レター拡大の両方で見つけ、featureの一つの正確な区間を選択し、配列の選択区間と登録済みアミノ酸構造の対応残基を同時に強調すること。選択中featureの元ラベル/種類を既存コンテキスト行で示し、元qualifierはツールチップに保つ。入力はインポート済みfeatureの1-based inclusive source intervalと既存の構造mapping、出力は配列rangeと構造residue selection。正常例は合成注釈付き2残基ペプチドと合成座標を使い、1レター位置まで拡大した状態で区間・ラベル・著者残基番号を照合する。境界例は単一残基、compound featureの区間選択、featureの範囲外/座標未登録であり、複数区間を誤って連結したり、未対応位置へ構造残基を推定割当てしない。

この変更はR-23/Q22のインポート済みfeatureの発見・選択・sequence/structure往復を改善する。ユーザー独自featureの新規作成、ADC自由記述からの自動座標対応、予測/実験の自動分類、複数候補間の注釈アラインメントは今回の証拠範囲外として残し、R-23全体やQ22全体の合格を宣言しない。


# 2026-12-04 Q22/R-23 注釈トラックと構造位置連動（実装・検証）

Q22の「どこがどうなってるのか一目瞭然で配列・構造をみたい」とR-23に対応し、GenBank protein recordをAAとして読み込み、feature位置とqualifierを元座標のまま保持するようにした。protein record上の`CDS`型featureはDNAコドンとして誤計算しない。配列feature trackをレター拡大時も表示し、選んだ区間だけを範囲選択する。compound featureはクリックした一つのpartだけを選び、選択feature名・種別・出典ファイル・元qualifierを表示する。選択中featureと配列範囲はProject viewへ保存し、新規プロセス再開時に復元する。登録構造へは既存の厳密なsequence mappingだけで連動する。

変更前記録の正常例・境界例を`tests/sequence_feature_replay.py`で実行した。合成GenBankタンパク質`MA`のSite 2、compound Region、全長Regionを取り込み、単一残基・全長範囲・compoundの第二partを実画面から選択した。既知fixture構造との座標対応はsequence positions 1/2 → author residues 10/10A。single-siteは10Aのみ、全長範囲は10と10Aの両方、compoundの第二partは10Aのみを表示・強調する。出典ファイルとqualifier、feature focusとrangeの新規プロセス再開も確認した。ソース版・Windows配布版の初回と再開、計4回すべて`pass: true`、WebView2 158.0.4370.45、JavaScript例外0件。画面は目視した。合成座標・注釈はGUI検証用で、科学的な実験結果ではない。

全回帰は`244 passed in 18.70s`。Windows 11 build 26200、Python 3.12.10、PyInstaller 6.22.3で配布物を再構築し、ZIP 1,298項目の`testzip`が`null`、EXE SHA-256 `a7ad1c014a4f87490fcfb8b82978575a5d795a0c2c62f4a2d7acfed9ede07229`、ZIP SHA-256 `5f218c8e4f287ab82bf6f51238122b69832e9ae2464c4d65451f410d51b66c07`。5 UI資源（HTML、JS 2件、CSS 2件）のソース/ZIP内SHA-256一致を確認した。集約結果・ハッシュは[feature-track-replay.json](docs/evidence/windows/priority-four/sequence-feature-track-20261204/feature-track-replay.json)、代表画面は[配列範囲と構造連動](docs/evidence/windows/priority-four/sequence-feature-track-20261204/feature-range-to-structure.png)。

## 残る範囲

この証拠はR-19/R-23/Q22の位置注釈フローの一部、AC-17の選択・feature focus復元、V-09の配列位置と著者座標の一部を検証したもので、各要求の合格ではない。AC-01の`.dna`+Excel一連、R-23の実験確認/予測区別、各種糖鎖・PTM・末端処理・抗原/相互作用情報の表現、複数候補間の同等領域注釈比較、ユーザーによる自由な注釈編集は残る。ADC自由記述の自動座標化や化学構造/DAR推定は行わない。実研究者データを使った科学的妥当性もこの合成fixtureでは判定しない。

## この節目の生成物整理

本作業の最初の回帰後、端末Tempに残っていたpytest一時領域（8,484,603 bytes）、`.pytest_cache/`（25,721 bytes）、`tests/__pycache__/`（773,426 bytes）、`antibody_insight/__pycache__/`（525,963 bytes）を削除した。配布版GUIの再走後にはPyInstaller中間物`build/AntibodyInsight/`（46,853,413 bytes）、`AntibodyInsight.spec`（1,638 bytes）と再生成Python bytecodeを削除し、この整理で合計47,334,848 bytesを回収した。整理後のCドライブ空きは429,887,488 bytes（約0.40 GB）。配布物`dist/`と検証集約証拠は保持した。開発記録が端末内保管を指定する研究由来の既存一時データは今回削除していない。

## 2026-12-04 Q22/R-23 明示ジスルフィドの配列・構造連動（実装・実測）

原回答の引用を除き、確認結果は以下に記す。R-23の位置注釈要求に対して、構造原本に明示されたPDB `SSBOND` とmmCIF `_struct_conn` のdisulfide記録だけを読み、著者チェーン・著者残基番号・挿入コードを保存済みの厳密な配列対応へ結ぶ。距離・残基近接性からの推定、記録のない結合の作成、曖昧な座標の割当てはしない。

結果は既存の構造マッピングJSONへ保存する（version 4。DBスキーマ変更なし）。旧マッピングに結合情報がなければ、保存された構造原本のSHA-256と再計算した配列対応を一致確認して取得する。配列トラックには結合線・選択可能な端点を表示し、端点選択で該当配列残基と構造残基へ移動する。由来ファイル・構造Origin・著者座標を示し、source-definedであることと幾何推定をしていないことを明示する。構造を切替える読込み前後に配列トラックを再描画し、古い構造の結合表示が残らないようにした。

## 照合結果

`tests/test_structure_disulfides.py`は5件すべて合格（1.20秒）。PDBの挿入コード付き正確な一致、mmCIFの明示記録、片側未対応、誤った挿入コード、非ジスルフィド記録、近接Cysを結合扱いしない境界を照合した。JavaScript構文検査、Python構文検査、`git diff --check`も合格。

公開RCSB 8J6F mmCIF（596,678 bytes、SHA-256 `f51c6ab66afb92c32d433a232ab852246bc29e0c718d4b836200e3e2cd35778f`、entity 1、author chain H、226 aa、実験手法ELECTRON MICROSCOPY）を入力に、原文`_struct_conn`の`disulf1` H:22–H:96 と`disulf2` H:146–H:202を独立に読み、製品出力と著者番号・配列位置を照合した。ソース版の実GUI初回と別プロセス再開は両方`pass: true`、WebView2 `158.0.4370.45`、JavaScript例外0件。4端点それぞれから3D構造の対応残基を選択し、配列範囲1–226 aaとposition 202を再開後にも確認した。画面は初回・再開の両方を目視した。[集約結果](docs/evidence/windows/priority-four/disulfide-track-20261204/public-disulfide-replay.json)、[初回画面](docs/evidence/windows/priority-four/disulfide-track-20261204/8j6f-disulfide-track.png)、[再開画面](docs/evidence/windows/priority-four/disulfide-track-20261204/reopened-8j6f-disulfides.png)。再走コードは[`tests/public_disulfide_replay.py`](tests/public_disulfide_replay.py)。

この実測はR-23/Q22の明示的ジスルフィド注釈の一部、AC-17の構造・配列表示状態保存の一部、V-09の著者番号―配列位置―構造残基対応の一部、V-10の過剰推定を避けた一つの構造表現を確認した。Q22が列挙する糖鎖・PTM・末端処理・ADC・抗原・接触情報や、R-23/V-10全体を検証したものではない。製品全体の受入合格を意味しない。実行時のディスク空き容量が約0.27 GiBだったため、Windows配布版への再ビルド・同梱確認は行っていない。配布確認は空き容量を再測定してから行う。

変更後に回帰一式を`.venv\Scripts\python.exe -B -m pytest -q -p no:cacheprovider`で実行し、249件すべて合格（19.17秒）。この実行ではpytestキャッシュとPython bytecodeの新規生成を抑止した。終了後のCドライブ空きは275,857,408 bytes（約0.257 GiB）。従前の日時付き`tmp/`出力はこの実行では削除していない。削除操作は前回、実行ポリシーにより拒否されているため、別手段で迂回しなかった。

## 2026-12-04 Q22/R-23 構造記録由来の糖鎖付加位置（変更前スコープ）

聞き取りQ22は糖鎖付加部位・組成を配列/構造上で一目で見たいと述べ、R-23はその位置注釈を実験確認済み/予測・推定と区別して表示することを求める。まずmmCIFが明記する蛋白質―糖鎖成分間の共有結合`_struct_conn`だけを既存配列トラックへ表示し、`_chem_comp.type`の糖鎖分類、出典記録、著者残基番号/挿入コードを保持する。幾何やsequonから付加部位を予測しない。

入力は糖鎖成分の化学分類、明示結合記録、保存済みの蛋白質配列/著者座標対応。正常例は公開1N8Z chain CのAsn/NAG接続を元記録・配列位置・3D残基で照合する。境界例は糖鎖以外の共有結合、挿入コード不一致、糖鎖同士の接続、分類メタデータの欠落で誤った蛋白質位置を付与しないこと。まず直接結合した糖成分だけを表示し、全分岐糖鎖の組成/占有率表示は根拠なく補完せず未解決として残す。配列特徴表示・座標選択・保存/再開を再利用し、化学計算器や新規DBを追加しない。

## 2026-12-04 Q22/R-23 糖鎖付加トラック（実装・検証）

mmCIFの`_chem_comp.type`で`saccharide`と明記された成分と、`covale`等の明示共有結合で蛋白質残基へ直接結ばれる場合に限り、部位・糖成分名・化学種別・source record・ファイル・structure Origin・著者座標を保持する。糖残基を配列に誤対応させず、該当蛋白質残基だけを配列と3Dビューで選択する。複数の構造由来トラックを同一配列ビューに描くときは、画面上部で糖鎖付加を見つけやすい順にし、ジスルフィドが多数ある公開構造でも埋もれないようにした。mmCIF辞書は構造mapping、disulfide、glycan抽出で1回だけ生成する。

`tests/test_structure_glycans.py`6件と`tests/test_structure_disulfides.py`5件はすべて合格（合計11件）。非糖の共有結合、糖―糖接続、非共有結合、挿入コード不一致、糖の化学分類欠落、糖残基を配列位置へ誤割当てするケースを照合した。実構造GUIは公開1N8Z X-RAY DIFFRACTION（845,613 bytes、SHA-256 `9f22f02b6e514de56dab8a48bc31a16302a51397779e64c398ad3a7f05cb19a2`）、entity 3、author chain C、607 aaで初回/再開とも合格。原文`covale1` C:165 ASN—C:766 NAG、`covale2` C:237 ASN—C:738 NAGを独立`_pdbx_poly_seq_scheme`と照合し、配列位置165/237、3D残基選択、糖成分を配列へ割り当てないこと、source・Origin・糖種別の表示、別プロセス後の復元を確認した。WebView2 `158.0.4370.45`、JavaScript例外0件。画面は目視確認済み。変更後の回帰一式は`255 passed in 17.30s`。`-B -p no:cacheprovider`でPython bytecodeとpytest結果cacheを抑止した。検証後のCドライブ空きは246,624,256 bytes（約0.230 GiB）。`%TEMP%\pytest-of-yukis`は192 files・8,164,528 bytesで直前測定から増加なし。

[1N8Z実測集約](docs/evidence/windows/priority-four/glycan-track-20261204/public-glycan-replay.json)、[初回画面](docs/evidence/windows/priority-four/glycan-track-20261204/1n8z-glycan-links.png)、[再開画面](docs/evidence/windows/priority-four/glycan-track-20261204/reopened-1n8z-glycan-links.png)、再走コード[`tests/public_glycan_replay.py`](tests/public_glycan_replay.py)。この作業は糖鎖化の明示位置表示と直接結合成分の識別の一部だけを確認した。分岐を含む糖鎖全組成、糖鎖占有率、配列sequonからの予測、PDB形式の糖鎖化学分類は未実装/未検証であり、R-23/V-10やQ22全体の合格ではない。配布版の再ビルドも未実施。

前回の日時付き`tmp/`出力削除は実行ポリシーに拒否された。今回もその制約を迂回する削除は行わず、生成物を未削除のまま保持している。過去に測った繰り返し検証出力48フォルダー・865ファイル・91,794,333 bytes（約87.5 MiB）を含む`tmp/`、`dist/`、`.venv/`は未削除。今回増えたスクリーンショットは証拠フォルダーへ複製済みで、`tmp/`の原出力も残している。Cドライブ空きは検証前約264 MBから約247 MBへ減少しており、その差分はこの実行だけで原因を特定できていない。

## 2026-12-04 R-23 注釈の実験/推定状態を表示（変更前スコープ）

Q22/R-23の研究用途では、配列上の位置だけでなく、実験で確認された注釈と推定注釈を区別する必要がある。既に元qualifierを保持するGenBank/SnapGene featureを対象に、INSDCの`experiment`/`inference`、NCBI提出ガイドにある`experimental`、旧`evidence=experimental`/`evidence=not_experimental`だけを読み、配列トラックと選択中annotationに状態を示す。正常例はexperimental、inference、状態記述なしの3種類。境界例は実験/非実験証拠の併記、`not_experimental`のアンダースコア表記、未知値、自由記述だけであり、feature種別・ファイル名・注釈名から証拠状態を推測しない。根拠のない場合はUnknownのままにし、元qualifierの全文を保持・参照できる。出典定義は[NCBI Evidence Qualifiers](https://www.ncbi.nlm.nih.gov/genbank/evidence/)、[INSDC Feature Table](https://www.insdc.org/submitting-standards/feature-table/)、[NCBI Eukaryotic Genome Annotation Guide](https://www.ncbi.nlm.nih.gov/genbank/eukaryotic_genome_submission_annotation/)。

## 2026-12-04 R-23 注釈の実験/推定状態（実装・GUI確認）

配列上の各注釈行にExperimental / Inferred / Mixed / Status unknownを表示し、証拠詳細はツールチップへ、元qualifierは従来どおりsource tooltipへ残した。単一残基表示で注釈名と状態バッジが重ならないよう左右に分け、バッジへアクセシブル名を付けた。`experiment`、`inference`、NCBI提出資料で使われる`experimental`、旧形式`evidence=not_experimental`（アンダースコア）を扱う。未知の`evidence`値を推定へ読み替えずStatus unknownとする。ファイル名、feature種別、注釈名から状態を推測しない。

`tests/sequence_feature_replay.py`で合成2残基GenBank featureを入力し、単一残基表示と全配列表示のバッジ内容・非重複、単一サイトから著者挿入コード付き3D残基への選択、範囲選択保存と別プロセス再開をソースGUIで実測した。初回・再開とも合格、WebView2 `158.0.4370.45`、JavaScript例外0件。合成座標・配列は実験データではない。記録は[feature-track-replay.json](docs/evidence/windows/priority-four/q22-evidence-status-20261204/source/feature-track-replay.json)、[単一残基での状態表示](docs/evidence/windows/priority-four/q22-evidence-status-20261204/source/single-residue-evidence-status.png)、[再開後の選択](docs/evidence/windows/priority-four/q22-evidence-status-20261204/source/reopened-feature-range.png)。

この確認はR-23の注釈由来表示の一部、Q22の注釈表示の一部、AC-17のfeature範囲選択保存・復元の一部だけを補う。全注釈タイプ、実データ入力、配布版、R-23/Q22/AC-17全体は未判定。今回の差分では全回帰一式を再実行していない。Cドライブ空きが約0.23 GiBのため、配布物の再ビルドも未実施。

## 2026-12-04 Cドライブ整理の確認

`tmp/`は985ファイル・153,304,509 bytes。公開データ、既存開発記録が参照する検証出力、今回の証拠を除き、日付付き・未参照の生成出力23フォルダー（合計58,158,748 bytes）と、プロジェクト内`.pytest_cache`・Python bytecode cache（合計636,663 bytes）を整理対象にした。対象はすべてworkspace配下で実パスを照合し、追跡済みファイルからの参照がないことも確認した。

上記26対象への直接削除は実行ポリシーに拒否され、1件も削除されなかった。別シェル/別経路で回避していない。削除拒否直後のCドライブ空きは237,481,984 bytes（約0.221 GiB）、後続の公開GenBank GUI再走後は230,875,136 bytes（約0.215 GiB）。差分の発生源はこの作業だけでは特定できていない。`%TEMP%\pytest-of-yukis`の8,164,528 bytesはプロジェクト外の共有可能性がある一時領域として対象から外した。容量整理は未完了で、対象生成物と小さなcacheが残っている。

## 2026-12-04 R-23 公開GenBank実注釈のGUI確認（実装・実測）

NCBI RefSeq OPSIN-LCR `NG_046887.1`（Homo sapiens、6,760 nt）をfixtureとして[`tests/data/NG_046887.1.gb`](tests/data/NG_046887.1.gb)に保存した。21,485 bytes、SHA-256 `5ad7d5739f773be82ffbd05b004cbcb626c25b8bf2cc2d7af3ce6ece1f63ce92`。実際のGenBank importは17 featureを保持し、15 featureの`experiment` qualifierをExperimental、根拠qualifierを持たない2 featureをStatus unknownと表示した。元ECO/PMID・source filenameをtooltipで照合し、feature選択・注釈状態の新プロセス復元を確認した。ソースGUI初回・再開とも合格、WebView2 `158.0.4370.45`、JavaScript例外0件。個別値・画面は[集約JSON](docs/evidence/windows/priority-four/q22-evidence-status-20261204/public/public-annotation-evidence-replay.json)、[初回画面](docs/evidence/windows/priority-four/q22-evidence-status-20261204/public/ng-046887-experiment-track.png)、[再開画面](docs/evidence/windows/priority-four/q22-evidence-status-20261204/public/reopened-ng-046887-experiment-track.png)。出典は[NCBI Nucleotide NG_046887.1](https://www.ncbi.nlm.nih.gov/nuccore/NG_046887.1)と[RefSeq Functional Elements qualifier policy](https://www.ncbi.nlm.nih.gov/refseq/functionalelements/)。

これはR-23の一般feature qualifier表示、AC-05/17とV-02の一経路だけの部分証拠であり、OPSIN-LCRは抗体ではない。Q22や抗体固有の受入証拠へ流用しない。CB6抗体のGenBank `mRNA` records `MT470196.1`/`MT470197.1`は現行importerのannotated DNA/protein型に該当しないため、DNAと偽って読み込ませていない。v1.1の主入力として明記されたのはpDNA/DNAおよびAAであり、mRNA分子型の導入は別途意味を定義するまで未対応として扱う。今回は全回帰一式を再実行せず、配布版も再ビルドしていない。

## 2026-12-04 R-23 公開GenBank実注釈のGUI確認（変更前スコープ）

合成fixture確認に続き、NCBI RefSeq OPSIN-LCR `NG_046887.1` の実GenBank feature qualifier を使って、出典のある実験記述と根拠記載のない注釈の表示をGUIで照合する。NCBIが直接実験証拠のあるfeatureに`/experiment` qualifierと文献を付けるレコード形式を対象にする。対象はQ20/R-23、受入AC-05/17、技術検証V-02の入力・注釈表示経路。

正常例は実入力の15件の`experiment`付きfeatureがExperimental、qualifierのない2件がStatus unknownとなり、元のECO/PMID記述をtooltipから確認し、選択と表示状態を保存・別プロセスで復元できること。境界例は記録なしのfeatureをUnknownから推測へ変えないこと。出力は公開入力のSHA、GUI要約、初回/再開画像。OPSIN-LCRは抗体ではないため、これは一般feature表示・実GenBank importの確認に限り、抗体研究ワークフローの受入証拠へ拡張しない。source qualifierが実験を記述する範囲を超える評価もしない。

## 2026-12-04 R-28/AC-14/V-08 計算特徴量に基づくPCA（変更前スコープ）

聞き取りQ30では、PCA等の探索は明確な目的で設計し、実験値ではなくCDRのAAindexや計算指標を用いて、類似抗体の特徴や次に調べる候補を研究者自身が探索したいと述べている。仕様R-28はPCA座標を配列・構造・物性の計算特徴量から作り、実験値/測定状態は後から重ねること、使用特徴量・スケーリング・欠測処理・寄与率・負荷量を確認可能にすること、PCAをクラスタリングと混同しないことを定める。AC-14は未測定候補を計算特徴空間内で観察できることを受入対象とする。V-08は特徴量選択・集約・正規化・欠測の定義を確認対象とする。

今回の操作はPlots上で保存済みの計算済み指標から2項目以上を明示選択し、PCAを表示する。任意の実験測定系列は点の状態表示にだけ使い、数値はPCA行列へ入れない。正常例は公開GDPa1 9候補の同一重鎖CDSから算出したCAI/tAI/RNA MFEを用い、Titer既報値あり/なしを表示し、点を選ぶと同じ候補へ戻り、選択状態をProject再開後に復元すること。境界例は計算特徴量の欠測・同一候補での複数値・定数特徴量を暗黙補完または任意集約せず表示し、3候補未満、または2次元の変動を持たない場合はPCA結果を生成しないこと。PCAは中心化後、特徴量ごとの標本標準偏差で標準化し、numpy SVDで計算する。主成分の符号は任意と表示し、クラスタ、予測、活性ランキングは生成しない。新しい依存関係やDBテーブルは追加しない。

## PCA図の出力可読性修正（変更前スコープ）

実GUIで出力した公開GDPa1のPNGを目視し、近接点で抗体名が重なり候補を識別できないことを確認した。対象はQ30/R-28の計算特徴量PCA、AC-14の候補観察、AC-24の図出力、V-08の解析定義表示。変更は計算座標・候補選択・測定状態の意味を変えず、12候補以下では図中に候補番号を置いて番号と候補名の対応表をPNGへ追加する。候補が13以上の場合は個別ラベルを省き、CSV/Projectの候補情報を参照する旨を表示する。正常例は今回の10候補が図中で識別でき、名前の対応をPNG内で確認できること。境界例は候補数が12を超えても番号を切り詰めずに全候補を誤表示せず、ラベルなしの旨を明示すること。入力は保存済みPCA座標・候補名、出力は保存PNGとGUI再走記録。

PNG出力の再目視では候補対応表の追加で既存のPCA説明文が図外へ押し出されたため、説明欄を図内に予約して軸領域を下へ置く修正を行う。正常例は方法・使用特徴・寄与率・候補対応表の全文が図内に見え、散布点と軸ラベルが読めること。

追加検証で、図内の上部領域予約は軸目盛の可視領域を狭めた。修正方針を見直し、要点を短い方法注記に集約し、既存軸レイアウトのまま候補番号と対応表を描画する。正常例では注記と候補対応を維持しつつPC1/PC2の目盛・軸名を残す。

最終GUI出力で短い注記と番号自体は描画されたが、PCA用座標を旧余白レイアウトと併用し注記が散布図へ重なった。PNGの注記位置を既存の余白基準へ統一して再検証する。

目視ではPNGの候補番号と名前は読めたが、点形状だけでは測定状態を判別できない。次の出力修正では3種類の記号の意味を図中に含める。

再走で、GUI試験がProject読込前の初期ボタンを押すタイミング競合を検出した。対象Projectの候補数が描画されてからPCA操作を始めるよう再走手順に待機条件を加える。
## 2026-12-05 R-28 計算特徴量PCAの部分実装・実測

聞き取りQ30と仕様R-27/R-28、AC-14/17/24、V-08/12/17を対象とする。PlotsペインにPCA表示を追加し、Projectに保存済みの計算値から研究者が系列を明示選択する。測定系列の選択は点の状態表示にのみ使い、PCA座標へは入れない。標本SDによるz-score、listwise欠測、定数系列の除外、主成分寄与率・負荷量・任意符号を表示し、欠測/重複系列は暗黙集約・補完しない。DBスキーマ・新規依存は追加していない。

公開GDPa1の同一重鎖CDSから保存したCAI/tAIを使う10候補のGUI再走を実施した。9候補にProject内Titer記録があり、1候補はProjectに記録行がない状態として表示された。PC1 94.834%、PC2 5.166%、全10点、定数/欠測特徴なし。点の選択から同一抗体の配列へ移動し、別プロセス再開後に特徴・測定系列・選択状態を復元した。PNG出力は1920×1200。GUI初回・再開・PNG・hover画面を目視し、候補番号、候補名対応、測定状態記号、軸、方法注記、hover内のCAI/tAI値・単位・サンプル表示を確認した。最終集約証拠は docs/evidence/windows/priority-two/feature-space-20261205-final7/replay.json。

追加候補の公開元GDPa1にはTiter値があるため、今回示した「測定行なし」はProject内の取込状態だけを意味する。真の未測定候補を用いたAC-14の受入とは見なさない。実測はCAI/tAIの配列計算経路のみで、構造計算特徴、研究目的別の特徴セット妥当性、PCA以外のクラスタリング、配布版の再走は未確認。R-28/AC-14/V-08は部分実装・部分確認に留める。

検証：Windowsソース版の実GUI再走はWebView 158.0.4370.45、JavaScriptエラー0件。通常回帰260件通過（17.51秒）。node --check、証拠JSON、git diff --checkも通過。大規模負荷・AC-23・研究者本人受入・複数モニター/DPIは依頼者指定により対象外。

配布版は再ビルドしていない。C:空き約220,475,392 bytesに対し、既存dist/AntibodyInsightが約120,499,149 bytes、既存ZIPが約50,764,701 bytesであり、PyInstaller一時出力を含める余裕が乏しい。したがって現行distは今回のPCAを含む証拠ではない。

依頼された検証生成物・キャッシュの清掃は未完了。今回再測定したtmp/は最上位88項目、ファイル合計154,062,276 bytes、C:空き221,372,416 bytes（約211 MiB）。前回の生成物削除は自動レビューで拒否され、その後も削除操作は行っていない。拒否を別手段で回避していない。
### R-28 構造計算特徴量の軸統合と候補別ツールチップ（変更前スコープ）

調査でStructure computedのsample値が構造ファイル名・鎖名で候補ごとに異なり、軸全体のsample一致を要求すると正当な代表構造比較まで拒否することを確認した。仕様R-28は配列・構造・物性特徴量を対象とする。各候補の代表構造から得た同一metric/unit/kind/conditions/source/regionの1値ずつを候補間で比較し、sample文字列は一致条件にしない。一方、同一候補に複数の特徴値があれば曖昧として除外する。Plotの点hoverに、選択した特徴値・単位・候補別sampleを表示する。正常例はsampleが候補ごとに異なるStructure computed軸2本でPCAが計算され、hoverで各値・構造名/鎖を読めること。境界例は同一候補に重複値があると除外理由を保持し、集約・補完しない。入力は保存済み代表構造計算値、出力はPCA座標・hover内容・GUI再走証拠。DBスキーマ・依存関係は追加しない。

## 2026-12-05 R-28 構造sampleの候補別保持（実装・API境界検証）

候補間でsample文字列が違っても、metric/unit/kind/conditions/source/regionが同じで各候補に値が一意なら軸を比較可能にした。各点のtooltipには特徴値・単位・候補別sampleを表示する。候補ごとの重複値は集約せず除外理由に残す。合成Project DBの境界テストで、異なるモデル名・鎖名を持つStructure computed値がPCA入力になり、重複候補が除外されることを確認した。公開GDPa1 GUI再走はCAI/tAIの配列特徴のみであり、実構造計算値の作成からPCA・構造選択までの実GUI往復は未確認。最終再走のhover画像では実データ上の値・単位・サンプル文字列を確認した。DBスキーマ・依存関係は追加していない。

## 2026-12-05 AC-14 実測親配列と未測定の同義設計配列を使うPCA再走（変更前スコープ）

Q30/R-28とAC-14の実データ確認として、既存のGDPa1公開トラスツズマブ行と、既存再走で同じタンパク質を保つと照合済みのヒト/マウス同義コドン再設計配列を同一Projectへ登録する。公開元のTiterは親配列だけへ登録し、in-silico設計2候補へ測定値を複製しない。3候補すべての同一ヒト参照CAI/tAIを保存してPCAへ入力し、親1件の測定済み状態と設計2件の未測定状態を別記号で示す。候補選択から配列へ戻る操作、別プロセス再開、PNG出力も確認する。

正常例は同一アミノ酸配列・異なるCDSの3候補が2つの計算特徴から描画され、GDPa1に由来する親だけTiter値を持ち、設計配列2件を未測定として識別できること。境界例は親Titerを設計配列へ継承せず、同義設計のin-silico/未測定・参照由来を明記し、実験値・発現予測・結合能の差を主張しないこと。入力はGDPa1 v1.2公開CSVと既存の同義再設計手順、出力はPCA・UI状態・PNG・出典/配列SHA・状態の集約再走記録。新しい科学計算・スキーマ・依存関係は追加しない。

## 2026-12-05 AC-14 未測定同義設計候補のPCA（実装・実GUI実測）

既存のGDPa1 v1.2公開CSV（SHA-256 `4fed9d17118d587a46b369e2dd40941f42506e40a7850d8d896de37742a29c37`）のトラスツズマブ親`GDPa1-230`と、そのCDSをヒト/マウス参照頻度で同義置換した既存in-silico QA配列を使った。親の公表Titer 352.37 mg/Lだけを登録し、再設計配列へ測定行は作らなかった。3候補のタンパク質SHA-256は同一、CDS SHAはそれぞれ異なる。ヒト参照CAIは親0.83100247、ヒト設計1.00000000、マウス設計0.99968876。ヒト参照tAIは0.33418456、0.39588353、0.40460593。座標はこの2計算特徴だけから作り、Titerは点の測定状態と親の値表示にのみ使用した。

GUIは3/3候補を表示し、親1件をMeasured、2設計候補をNo measurement recordとして描いた。PC1 99.667%、PC2 0.333%であることを軸・注記に表示し、点hoverでは特徴値・単位・由来サンプルを読めた。未測定ヒト設計点から同じ候補のHeavy chain配列へ移り、別プロセス再開後も配列選択・2特徴・Titer系列が復元した。1920×1200 PNGを出力し、初回/再開/出力/hover画像を目視した。Windows WebView2 `158.0.4370.45`、初回/再開ともJavaScript例外0件。集約記録は [replay.json](docs/evidence/windows/priority-two/feature-space-unmeasured-20261205/replay.json)。

この確認は、公開測定親と実験していない設計候補の状態差を同じ特徴空間に重ね、保存再開・候補選択・出力する経路の部分証拠である。3候補は同じタンパク質をコードするため抗原結合候補間の差は扱わず、コドン指数から発現量・発現予測・活性を主張しない。研究者が意図する特徴選定・候補選定の妥当性、異なるアミノ酸候補、実構造特徴のGUI往復、クラスタリングは未確認。R-28/AC-14/V-08は部分確認に留まる。

再走スクリプト追加後の回帰一式は`.venv\Scripts\python.exe -X utf8 -B -m pytest -q -p no:cacheprovider`で260件合格（17.46秒）。JavaScript構文、関連4 PythonファイルのAST、再走JSONの初回/再開成功・目視フラグ・証拠ファイル存在、`git diff --check`も合格。大規模負荷試験は実施していない。

GUI再走直後のC:空きは203,141,120 bytes。続く全回帰・Git記録後の最新測定は191,631,360 bytes。workspace `tmp/`は88項目・154,062,276 bytesで変化なし。端末Tempの`pytest-of-yukis`は429 files・17,643,370 bytesで、前回確認から8,164,534 bytes増加した。新しい`pytest-23`だけで207 files・8,602,634 bytesを占める。`-B -p no:cacheprovider`はbytecodeと`.pytest_cache`を抑えるが、pytest fixtureの一時DB/ファイルはTempに残る。`playwright-artifacts-*`131個は空ディレクトリでファイル内容0 bytes。GUI再走のアプリ/DB一時領域はプロセス終了後に残っていない。テストTemp増分以外を含むC:空きの変動原因は全て特定できていない。前回、workspace内生成物とcache計26対象の削除が自動レビューで拒否され、今回も削除は行わず、別経路で回避していないため容量清掃は未完了。C:空きに余裕がないため、清掃判断が解決するまで全回帰の不要な再実行を避ける。

## 2026-12-05 R-28 実構造+配列特徴のPCA（修正・実GUI検証）

変更前スコープで予定した重鎖では、ローカルにあるGDPa1構造の厳密な重鎖対応が2候補しかなく、PCAに必要な3点に達しないと事前照合で分かった。そこで同じ候補3件（adalimumab/4NYL、bevacizumab/7V5N、trastuzumab/1N8Z）の完全対応するライト鎖に対象を揃えた。ライト鎖の静的SAPと、同じライト鎖CDSのヒトCAIを軸にし、公表Titerは測定状態だけに使った。

初回GUI再走はCAIを「Whole CDS」だけで系列化していたため、同一候補の重鎖・軽鎖CAIを区別できず3候補すべてが複数値扱いとなった。`project.measurements()`が配列計算のregionへコンポーネント名を含めるよう修正した（例：`Light chain DNA · Whole CDS`）。DBスキーマ・計算式は変更していない。異なる鎖の計算値は別系列になり、同じ鎖の重複値は従来どおり曖昧として扱う。codon保存の既存境界と重/軽鎖分離を含む17件の対象回帰が合格した。`gdpa1_real_data_replay.py`の全長GDPa1期待regionも新しい識別子に追随させた。

公開CSV・RCSB座標から作った一時Projectで、実GUI初回・別プロセス再開が通過し、WebView2 `158.0.4370.45`、JavaScript例外0件だった。ライト鎖SAP+CAIが3/9候補に描画され、残り6件はSAP欠測理由付きで除外され、補完や順位付けは行わなかった。対象3候補のTiter状態はMeasuredで、Titer値は座標へ使っていない。Plot点からbevacizumabのLight chain配列および7V5N Chain Aへ移動し、別プロセス後も候補・鎖・代表構造・両特徴選択・測定系列が戻った。1920×1200 PNG出力、画面・hover・配列/構造・再開・出力画像を目視した。詳細は[構造+配列PCA証拠](docs/evidence/windows/priority-two/feature-space-structural-20261205-final/summary.json)。

これは公開構造の3ライト鎖を使った探索的な部分確認であり、SAPは実験凝集値ではなく、CAIも発現実験値ではない。抗原結合能・開発性・次実験の妥当性は主張しない。未測定同義設計の別経路と合わせてAC-14を補うが、R-28・AC-14・AC-17・V-08・V-12・V-17は部分確認のまま。今回のGUIはソース版で、配布版は再ビルド・再走していない。

## 2026-12-05 検証一時物のCドライブ整理

最終対象回帰後に、専用pytest一時領域`%TEMP%\pytest-of-yukis`にはこのリポジトリの`pytest-23/24/25`計245ファイル・10,248,882 bytesと、最新セッションを指す`pytest-current`シンボリックリンクが残っていた。対象絶対パスが専用ルート内であること、3セッション名とリンク先、実行中pytestがないことを確認し、当該生成物の削除を試みたが、自動レビューに`blocked by policy`と拒否された。**今回も削除は1件も行われていない。**別シェル・別パス・別ツールでは回避していない。

拒否後のC:空きは203,517,952 bytes。workspace`tmp/`は993ファイル・154,062,276 bytesで、過去に削除を拒否された日付付き検証出力も残る。誤った重鎖CAIを使った初回ハーネス出力`docs/evidence/windows/priority-two/feature-space-structural-20261205/`もローカルに残るが、使用しない。追跡・納品対象の正しい実測は`feature-space-structural-20261205-final/summary.json`だけである。自動レビュー拒否により今回のCleanは未完了。以後も削除経路を変えて回避しない。

## 2026-12-05 R-28 CDR物性特徴をPCAに追加（変更前スコープ）

対象は聞き取りQ30・Q31、要求R-28、受入AC-14・AC-17、技術検証V-08・V-12・V-17。聞き取りでは実験値をPCA座標に混ぜず、CDRのAA index等の計算指標から抗体間の特徴や次の実験候補を探索したいと述べている。現状のPCAは保存済み計算値しか選べず、合成テストに`CDR hydropathy`という仮の値があるだけで、登録配列の厳密な番号付けから作るGUI計算経路がない。また、PCAの点を押すと候補の先頭componentを選び、軸値を得た鎖/配列へ戻る保証がない。

操作はPlotsのPCA feature spaceで番号付け方式、Heavy/Light鎖群、CDR1/2/3を明示して既存Biopython Kyte–Doolittle尺度の平均疎水性を計算・保存し、系列を軸に選ぶこと。入力は当該Projectに登録済みのアミノ酸配列と、source-annotated CDS translation。Immunumの完全variable-domain番号付け・一意な配列座標に基づき、計算結果は配列ダイジェスト、番号付け方式、鎖群、領域、実装/ライブラリ版を含めてローカルProjectに保存し、有効な同一結果を再利用する。PCA座標は計算値のみとし、実測値は状態表示に限る。

正常例はIMGTまたはKabatの指定領域・鎖群ごとに単一の完全domain featureが系列として現れ、別の計算特徴とともにPCAへ使え、点選択で実際の配列componentへ移動し、別プロセスでも計算結果と軸が維持されること。Boundaryは番号付け不能/不完全、非標準残基、複数の異なるdomain、欠測、LightのK/L差、同一domain配列の複数表現である。同一完全domain配列を同一候補内で二重計上せず、異なるdomain値は平均せず複数値としてPCAから除外し、欠測や非標準残基は補完しない。AAindexの特定エントリ・自動特徴セット・候補ランキング・結合能推定は追加せず、既存の説明可能な疎水性尺度を研究者が選んだ1指標として出す。

## 2026-12-05 R-28 CDR特徴の実装・実データGUI検証

`cdr_features.py`でImmunumのIMGT/Kabat完全variable-domain番号付けと、既存Biopython Kyte–Doolittle尺度によるCDR平均を実装した。番号付け方式・H/K/L鎖群・CDR1/2/3をUIで明示し、値は`sequence_region_analysis`へ入力配列SHA-256、入力形態、CDS feature index、番号付け方式、領域、method/software versionとともにローカル保存する。保存時は登録配列またはverified CDS translationの実データと照合する。同一候補内で一致する完全domain sequenceは重複統合し、異なるdomain、非標準残基、欠測は補完・平均せずPCA対象から外す。CDS translationはsource annotationに基づき、未検証の塩基範囲から作らない。

実GUIで公開GDPa1の9候補を開き、IMGT Heavy CDR3とLight CDR3を計算・選択してTiter状態を表示した。両系列とも9/9候補に一意な完全値があり、元のprotein sequenceとverified CDS translationの2系統を統合した18値を保存した。PCAはPC1 79.19%、PC2 20.81%。実験値をラベル表示した場合とラベルなしの場合で全9候補のPC座標が1e-12以内で一致した。bevacizumabの点選択からHeavy chain配列componentへ移動し、7V5N.cifのauthor chain Bが対応して表示された。アプリを別プロセスで開き直して選択軸・測定系列・対象component・構造chainを復元した。WebView 158.0.4370.45の初回/再開でJavaScript例外0件。吹き出しの重複provenanceで文字が欠ける表示を目視検出し、値・単位・CDR領域を保った簡潔な表示へ直して再走した。証拠と全候補の計算値は[`summary.json`](docs/evidence/windows/priority-two/cdr-feature-20261205/summary.json)、画像は同じフォルダに保存した。

IMGT/Kabat、鎖群、terminal stop、internal stop、非標準残基、CDS translation、保存再利用、同一domain重複、PCA target、境界値を含む関連回帰25件が合格。`node --check antibody_insight/ui/workbench.js`、Python AST、`git diff --check`も合格。Q30/R-28、AC-14/17、V-08/12/17の一部だけを実測した。GDPa1は公開benchmarkであり、研究者本人の受入や特徴量の研究目的妥当性を代替しない。Kabatは単体計算で検証し、実GUI再走はIMGTのみ。配布物は容量不足を避けて再ビルドせず、配布版での実測は未了。製品全体と要求群の合格判定は継続中。

今回の最終回帰後、C:空きは213,942,272 bytes。`%TEMP%\pytest-of-yukis`は59 files・2,500,108 bytes、workspace`tmp/`は993 files・154,062,276 bytes。GDPa1原データ、参照ファイル、既存の日時別証拠が混在する`tmp/`全体をキャッシュとは扱わない。今回の再生専用WebView/DB一時領域はプロセス終了で自動消失した。既存pytest/temp生成物の削除は以前の自動レビューで`blocked by policy`となり、今ターンも削除・別経路での回避はしていないため、ユーザー依頼のCドライブ清掃は未完了。

## 2026-12-05 R-28 CDR PCA選択から残基位置へ戻る（変更前スコープ）

`docs/SCIENTIFIC_UX.md`は候補ID・構成要素ID・元座標を選択状態として保持し、DNAとタンパク質で座標を混同しないことを定める。現状のPCAは点から正しいHeavy chain componentへ戻るが、初期残基1へ移動するだけで、CDR疎水性の元領域を配列/構造側で選択しない。このため測定値差→配列差→構造残基→元Plotの往復としては不十分。

操作は計算系列を選択してPCA点をクリックすること。入力は選択軸の保存済みnumbered CDR sequence positions、出力は同じcandidate/componentのsequence rangeと対応する3D構造残基の選択、選択状態の保存・別プロセス復元。CDR位置の連続範囲だけrangeとしてハイライトし、非連続・欠測は根拠なく範囲へ広げず、位置/未対応をそのまま扱う。既存のsequence range・構造対応・PCA clickを接続し、新規描画方式や計算モデルは追加しない。正常例は公開GDPa1 bevacizumabのIMGT Heavy CDR3が配列と7V5N author chain Bの両方で選択され、再開後も維持されること。境界例は構造未対応位置で構造残基を捏造しないこと。

## 2026-12-05 R-28 CDR PCA選択から残基位置へ戻る（実装・別プロセスGUI検証）

CDR計算結果のsequence positionsをProject測定行とfeature seriesへ保持し、PCA対象ごとに元component、feature index、CDR位置を返すようにした。位置が正の一意な整数列で連続しているときだけstart/endを公開し、非連続列にはrangeを作らない。PCA点を押すと対象componentと中央残基を選び、連続CDRなら既存sequence range操作を呼んで配列と構造の対応残基を選択する。新しい座標変換や構造描画は加えていない。

公開GDPa1のbevacizumab IMGT Heavy CDR3を実GUIで選択し、Heavy chain・7V5N.cif author chain B、配列114–129、中央位置121へ戻ることを確認した。16/16配列位置が構造へ対応し、3D選択は145 atoms。別プロセスでProjectを開き直した後も、軸・測定系列・同じcomponent/chain・中央位置・114–129のrange選択が復元し、DOM上の選択残基数は16、表示範囲は110–133 aaだった。Windows source版WebView 158.0.4370.45、再開時JavaScript例外0件。初回点選択時はDOMと4ペインの配置寸法を確認したが、WebViewの初回スクリーンショットは右ペインを白く取ることがあり視覚証拠に採用しなかった。別プロセス再開後の安定描画画面では位置・配列range・構造対応を目視した。集約証拠は[`summary.json`](docs/evidence/windows/priority-two/cdr-feature-20261205/summary.json)、安定したGUI画像は同じフォルダの`cdr-feature-reopened.png`。

IMGT/Kabat CDR計算とPCA targetを扱う関連回帰25件は機能実装後に合格し、今回追加した再開GUI検査でも位置121・range 114–129・DOM選択16件を検証した。Kabatを含む実GUI、非連続CDRの実データ表示、欠測構造残基を含むGUI境界、配布版は未確認のため本機能とR-28/AC-17/V-12/V-17は部分確認に留める。GDPa1は公開benchmarkで、研究者本人による方法妥当性の受入ではない。

この再走直後のC:空きは186,220,544 bytes。`%TEMP%\pytest-of-yukis`は78 files・3,323,232 bytesで、今回のGUI再走が新たに残したWebView/Project一時データはなかった。C:空きが乏しいため配布版再ビルドと全回帰は行っていない。既存pytest生成物の削除は以前の自動レビューで`blocked by policy`となったままであり、経路を変えた削除はしていない。依頼されたCleanは未完了。

## 2026-12-05 AC-17 R-09 最大化状態の再開（変更前スコープ）

対象はQ17、R-09、AC-17/18、V-11。特定ペインを最大化して作業を保存・終了し、次の起動でも最大化対象と、復帰可能な最大化ボタン状態が戻ることを実GUIで確認する。ソースでは`workspace.js`が`presentation.maximizedPane`を読み書きし、`workspace_replay.py`にも保存前/再開後の検査があるが、再走は最大化操作の前に候補順確認で失敗した。`candidate-identity`配下に候補選択ボタンと分子詳細ボタンが並ぶため、境界例は候補順 assertion が詳細ボタンを含めないこと。変更範囲は回帰セレクターだけで、製品UIは変えない。

## 2026-12-05 AC-17 最大化状態の保存・再開（実装・GUI検証）

製品側の最大化状態保存は既に実装済みだった。失敗原因は回帰ハーネスが`.candidate-identity button`で候補ボタンと分子詳細ボタンを同時に数えていたこと。候補選択ボタンの`aria-label`を指定するselectorへ3箇所を直し、製品挙動は変更しなかった。

合成ProjectをソースGUIで開き、候補を並べ替え、pane stateを保存後にプロセスを終了。新プロセスで同じProjectを開き、Structures paneが最大化状態、Restore操作が可能なことを確認した。候補・位置・構造表示方式・theme・Plotsの表示状態・Plot候補数・matrix候補数・camera・bookmark・Project noteも保存状態に戻り、最大化解除と非表示/復帰が操作できた。WebView2 158.0.4370.45、初回と再開時のJavaScript例外0件。スクリーンショットは目視し、最大化した構造paneとRestore controlを確認した。集約証拠は[`summary.json`](docs/evidence/windows/priority-three/maximized-pane-restart-20261205/summary.json)、画面は[`workspace-maximized-after-restart.png`](docs/evidence/windows/priority-three/maximized-pane-restart-20261205/workspace-maximized-after-restart.png)。

`workspace_replay.py`のPython ASTと`git diff --check`は別途確認する。今回の実GUI再生出力はPython一時ディレクトリに置き、終了時に自動削除した。測定時のC:空きは170,233,856 bytes、`%TEMP%\pytest-of-yukis`は78 files・3,323,232 bytes。専用pytest生成物の削除は過去に自動レビューで拒否されているため、削除経路を変えていない。したがって、依頼された既存生成物のCleanは未完了。workspace`tmp/`は公開データと参照/証拠を含むため一括削除対象にしていない。

本確認は合成データのソースGUIに限る。AC-17、AC-18、R-09、V-11は部分確認のままであり、別ウィンドウの連動、配布版、性能、全レイアウト、研究者本人受入を証明しない。複数モニター/DPIとAC-23は依頼者指示により対象外。製品全体は開発継続中。

## 2026-12-05 Q30/R-28 計算特徴量の探索的グループ化（変更前スコープ）

Q30の原文は、PCAとクラスタ分析を同じものとして扱わず、実験値ではなくCDR AA indexなど研究者が選ぶ計算指標で候補のまとまりを眺めたい、としている。R-28もPCAを低次元表示と定義し、必要なクラスタリングでは手法・特徴選択を検証事項としている。現行実装は明示選択した計算特徴だけでPCAを描くが、グループ化はない。

今回の操作は同じ計算特徴系列を明示選択し、候補者がグループ数kを指定したときだけ、選択特徴空間上の探索的グループラベルをPCA点に重ねること。研究者が特徴を選ぶ前提を保ち、実験値は点形状の状態表示だけに使う。自動k選定、活性予測、候補順位付け、強制的な生物学的解釈は加えない。各候補を1観測として扱い、PCAと同じlistwise-complete候補、標本SDによるz-score、定数特徴の除外、選択済み全特徴からのユークリッド距離を使い、Ward最小分散階層法を適用する。Ward法の使用条件と定義をSciPy一次資料で確認する。依存追加はせず、既存NumPyで最小実装し、独立参照との比較で計算を検証する。

正常例は公開候補のうちk=2または3を選ぶと、同一PCA座標にグループ色とMeasured/Unmeasured/Value missingの点形状が共存し、hover・Project再開・PNGにも方法とkが残ること。境界例は未選択、k<2または完全候補数以上、欠測/多値/定数特徴、候補順の変更で、無効な分割や測定値に基づく所属を作らないこと。未選択なら現在のPCA表示は従来通り。GUI、関連回帰と図の目視を行い、配布版は容量を測ってから判断する。

公開GUI再走では3群表示まで成功したが、元からあったhover値が指標名を含まず、CAIとtAIを区別できないことも見つかった。各軸値の直前に指標名を加え、同一単位・領域の計算値を視覚的に識別する。

## 2026-12-05 Q30/R-28 選択特徴量上の探索的Wardグループ（実装・検証）

Plotsに任意のWard group countを追加した。既定はオフで、研究者が選んだ計算特徴のみを入力とし、PCAで有効な同一listwise-complete候補、定数列除外、標本SD z-scoreを共有する。Ward最小分散階層法はEuclidean距離を使い、kは利用者指定、群は探索的表示として明記する。実験値は従来通り座標から独立し、点形状にだけ測定状態を表示する。計算は既存NumPyを用い、依存は増やしていない。群数、選択特徴、測定系列を保存状態に加え、hoverで指標名/値/単位/領域/群、PNGで手法/前処理/群所属/候補キーを示す。群の自動数選定、活性推定、ランキングは追加していない。

Wardの定義とEuclidean距離条件を[SciPy公式`linkage`資料](https://docs.scipy.org/doc/scipy/reference/generated/scipy.cluster.hierarchy.linkage.html)で確認した。独立照合ではSciPy 1.18.1 `linkage(method='ward')`と`cut_tree`に対し、3–10観測・4特徴の連続ランダム行列、k=2からn−1までの72 partitionを比較し、全て同じ候補分割を得た。単体/Project回帰の`tests/test_feature_space.py`は6件合格。Python AST、`node --check antibody_insight/ui/workbench.js`、`git diff --check`も合格。

Windows source GUIで、公開GDPa1 10候補・CAI/tAI・k=3と、公開測定親+真の未測定同義コドン設計2件・k=2をそれぞれ初回/別プロセス再開で検証した。両経路でプロット・群設定・軸・候補選択を復元し、WebView2 158.0.4370.45、JavaScript例外0件。真の未測定設計では測定済み親がGroup 1、二つのUnmeasured設計がGroup 2になったが、三者は同一Heavy-chain蛋白質のため、これは選択したコドン計算値による分割であって結合/発現の差ではない。公開10候補の方もGroup 1に複数測定候補、Group 2に測定候補とProject未登録measurement候補が混在した。両PNGは1920×1200。hover、初回/再開4ペイン、PNGを目視した。集約証拠は[公開10候補](docs/evidence/windows/priority-two/feature-space-ward-20261205/replay.json)と[未測定同義設計](docs/evidence/windows/priority-two/feature-space-unmeasured-ward-20261205/replay.json)。source-onlyで、配布版はC:容量を考慮し再ビルド・再走していない。

実験目的に適したAAindex/物性選択と実アミノ酸差を持つ候補集合での妥当性、群数選定の解釈は未検証のためR-28/AC-14/V-08は部分確認に留まる。CDR計算器は現時点でKyte–Doolittle平均のみ。Ward groupingは生物学的クラスの断定、活性予測、次実験の推薦に使えない。通常PCAや既存の他指標系列は従来通り選択できる。

再走後のC:空きは153,939,968 bytes、`%TEMP%\pytest-of-yukis`は78 files・3,323,232 bytesで、従来測定から一時領域の増加なし。再生用Project/WebViewデータは`TemporaryDirectory`で終了時に消去した。過去に専用pytest生成物の削除が自動レビューで拒否されたため、既存キャッシュを別経路で削除していない。`tmp/`も参照データ/既存証拠を含むため清掃対象にしていない。依頼された既存生成物のCleanは依然未完了。

再開時の限定再検証では`tests/test_feature_space.py`が6/6合格し、Python AST 5ファイル、JavaScript構文、証拠JSON/画像存在チェック、`git diff --check`が合格した。新規テスト一時領域は`TemporaryDirectory`終了時に消え、pytest既存Tempは78 files・3,323,232 bytesで増加なし。測定時のC:空きは151,359,488 bytes。容量清掃は引き続き未完了。

## 2026-12-05 Q30/R-28 実配列差を含む構造+配列Ward群（変更前スコープ）

目的は、先のWardがコドン特徴のみの群化と同義配列の例に偏っていたため、既存の3抗体（adalimumab/bevacizumab/trastuzumab）の公開Light-chain SAP+CAI PCA上で、実配列差を含む群化を実GUIで確かめること。測定値Titerは点形状だけに使い、群入力には2つの計算特徴量のみを渡す。ユーザー操作はPlotsで2特徴とTiterを選び、Ward群数k=2を指定し、点から候補/配列/構造へ移り、PNGを保存し、別プロセス再開後に同じ軸・群数・候補を確認する。

正常例は3候補すべてが同一のLight-chain SAP/CAI系列で描かれ、k=2群の色/hover/PNGとTiter状態が区別でき、再開後も状態とbevacizumabのLight-chain/7V5N構造が戻ること。境界例はSAP未登録の残り6候補を除外し、値を補完せず、静的SAPを実験凝集率、CAIを発現値、群を結合能・活性の証拠と解釈しないこと。変更・入力・出力範囲はこれに限定する。

初回GUI再走では計算・群割当・再開が通過した一方、4ペインの初期表示で群色の凡例がスクロール下に隠れることを目視確認した。Group色を軸選択/群数欄の直下へ移し、k指定時の凡例可視性を同じ再走で確認する。

凡例移動後の再走は、前回と同じPNG保存先を再使用したため上書き確認を通る保存完了表示を取得できず、集約結果を更新しなかった。画面では凡例を確認したが、再開/PNGの最新証拠としては採用せず、新しい出力先で再実測する。

## 2026-12-05 Q30/R-28 構造+配列特徴上のWard群（実GUI再走・修正）

GDPa1公開データの異なるタンパク質候補3件（adalimumab、bevacizumab、trastuzumab）で、Light-chain静的SAPとLight-chain CAIからPCA/Ward k=2を実測した。Group 1はadalimumab、Group 2はbevacizumabとtrastuzumab。Titerは全候補Measuredの表示状態だけに使い、群計算には含めない。SAP欠測の6候補は補完せず除外した。これは選択特徴上の探索群であり、生物学的クラスや活性/結合/凝集/発現結果を示さない。

初回GUIと別プロセス再開はWindows source版/WebView2 158.0.4370.45で成功し、JavaScript例外0件。PCA点からbevacizumab Light chainと7V5N author chain Aへ移動し、再開後の対象/構造、2軸、Titer表示、Ward k=2を復元した。凡例位置を修正し、4ペイン初期画面で測定記号とGroup 1/2の色対応を目視確認した。hover、配列/構造遷移、再開画面、1920×1200 PNGも目視した。詳細と画像は[構造+配列Ward再走](docs/evidence/windows/priority-two/feature-space-structural-ward-final-20261205/summary.json)。前の出力先を上書きする再走は保存確認で完了表示を得られなかったため採用せず、新しい出力先を使った再走のみを証拠とする。

この追加により実配列差を含む構造+配列のWard表示/連動は確認したが、R-28/AC-14/V-08は部分確認のまま。特に目的別AAindex/物性選択、未測定かつアミノ酸差を持つ実候補、群の生物学的妥当性、配布版での本経路は未確認。大規模負荷試験と配布再ビルドは行っていない。

再走完了後のC:空きは170,131,456 bytes。既知の`%TEMP%\pytest-of-yukis`は78 files・3,323,232 bytesで増加せず、Replay/WebView2用の当該一時ディレクトリも残っていない。一方、今回の再走前178,438,144 bytesから約8.3 MB減っており、原因は特定できていない。以前専用pytest生成物の削除は自動レビューで拒否されているため、今回も既存Tempや`tmp/`を別経路で削除していない。容量清掃は未完了。

## 2026-12-05 Q30/R-28 Ward群の測定状態独立性（変更前スコープ）

Q30、R-28、AC-14、V-08に対し、計算特徴量だけで決まる群と実測状態表示が分離している境界を単体確認する。入力は既存の5候補合成fixtureの2つの計算軸とTiter測定系列。正常例ではTiter数値を変更してもPCA座標とWard割当が変わらないこと。境界例では一候補の測定行を削除してMeasuredからUnmeasuredへ変えてもWard割当が不変であること、他候補の測定値系列を保持して状態を判定可能にすること。機能コード・データ形式は変更せず、結果は既存のWard境界テストに追加する。

既存の`tests/test_feature_space.py`へ境界を加えた。Titer数値変更で座標/群が不変、AのTiter行削除後はAがUnmeasuredになり群割当は候補ごとに不変であることを確認した。同テスト6件は`TemporaryDirectory`を使って1.46秒で合格。Python AST、JavaScript構文、`git diff --check`も合格。これは合成fixture上のユニット境界確認で、AC-14や科学的妥当性全体の受入ではない。

## 2026-12-05 GUI検証ハーネスのPlaywright一時領域（変更前スコープ）

開発ハーネス保守（製品コード変更なし）。`tests/desktop_replay.py`は既存WebView2へCDP接続して実GUIを操作する。PlaywrightのCDP接続時に`%TEMP%\playwright-artifacts-*`を作る仕様をローカル同梱版のコードと公式APIに照合した。再走直後は同名ディレクトリ60個・ファイル0件・内容0 bytes。接続Browserを正常終了時に明示closeし、生成ディレクトリをPlaywright側の通常cleanupへ渡す。正常例はGUIを1プロセス再走し、成功後に作成数が増えず、アプリ停止も従来どおり完了すること。境界例はリプレイ失敗時に製品データを変更せず、既存の過去artifactディレクトリを削除/清掃対象に含めないこと。

Playwright公式APIの[`Browser.close()`](https://playwright.dev/python/docs/api/class-browser)は、接続済みBrowserでは生成contextを片付けてBrowser serverから切断する。合成Projectで1プロセスsource GUI smokeを実行し、WebView2 158.0.4370.45、GUI pass、JavaScript例外0件。`playwright-artifacts-*`は再走前後とも60個、ファイル0件・内容0 bytesで、新規残留なし。検証一時Project/Profileも終了後に残らない。既存artifactは削除していない。

smoke終了後のC:空きは166,748,160 bytes。pytest専用Tempは78 files・3,323,232 bytesで変化なし。テスト中にもC:空きが約1.8 MB減ったが、該当するテスト生成物の増加は観測されず原因は特定できていない。過去に削除を拒否されたpytest Tempは今回も消去しておらず、代替経路での回避もしていないため、Clean依頼は未完了。

## 2026-12-05 Q30/R-28 CDRの明示選択計算特徴（変更前スコープ）

Q30で研究者が優先した「どの物性値を取るか」を明示選択できるようにする。入力は登録済み完全可変ドメインのHeavy/Light配列または検証済みCDS翻訳、IMGT/Kabat、鎖群、CDR1/2/3、選んだ特徴量。追加候補は要求に挙がるCDR残基数と、Biopython ProtParam `charge_at_pH`の推定正味電荷。電荷のpHはUIで明示し0–14の範囲を保存する。既存Kyte–Doolittle平均疎水性も同じ選択UIに置く。各特徴を単位/条件/ソフトウェア版付きでローカル保存し、PCAで明示選択でき、点から正しい配列へ戻るようにする。R-28/AC-14/AC-17/V-08/V-12/V-17に対応する。

正常例は特徴名/単位/条件が異なる別系列として候補毎に1値を保存し、同じ設定の再計算は再利用し、pH変更は別系列になること。境界例は番号付け不能/不完全/複数の異なる可変ドメインを平均せず、電荷/疎水性は非標準残基を補完せず欠測にし、残基数は番号付け済み位置のみを数え、pH範囲外を拒否すること。外部データ、追加依存、DBスキーマ、ランキングは追加しない。

## 2026-12-05 Q30/R-28 CDR組成特徴の選択（変更前スコープ）

Q30/R-28の特徴候補にある組成を、小規模候補でも情報量を無断で増やさない形で追加する。入力は既存の完全番号付けCDR、IMGT/Kabat、鎖群、領域、および利用者が選んだ標準アミノ酸1種。選んだ残基のCDR内構成比を百分率で計算し、特徴選択UIから一度に1系列を計算する。20残基を自動でPCAへ投入しない。計算済み系列には残基コード、単位、番号付け、領域、出典、ソフトウェア版を保持し、選択してPCA・候補/配列/構造間の移動に使えるようにする。出典/ライセンスを確認できるAAindexデータベースは追加しない。

正常例は選んだ残基の数/番号付け済みCDR残基数×100を候補ごとにローカル保存し、同じ設定の再計算を再利用、異なる残基選択を別系列として保持すること。境界例はCDR残基が空、番号付けが不完全/曖昧、非標準残基を含む場合に値を補完せず欠測とすること。公開GDPa1の9候補を対象に、初回GUI、保存値、PCAから配列/構造への選択、終了後の再開を確かめる。対応はQ30/R-28/AC-14/AC-17/V-08/V-12/V-17。変更は既存CDR特徴計算器、状態、GUI、回帰手順に限定する。

## 2026-12-05 Q30/R-28 CDR特徴の選択（実装・検証）

既存CDR計算器に、平均Kyte–Doolittle疎水性、番号付け残基数、利用者が選んだ標準残基1種の構成比（%）、指定pHでの推定側鎖電荷を追加した。20種類すべての残基比率を自動で特徴空間に入れない。別々の保存系列とし、選択残基/pHを系列名に含め、同一設定は再利用する。構成比・電荷・疎水性は非標準残基を含む領域を欠測とし、構成比はCDR長を分母にする。残基数だけは番号付けされた全位置を数える。検証済みCDS翻訳と登録蛋白質配列は独立source lineageとして保持する。追加DB項目・依存・AAindex配布データは導入していない。

電荷計算は初回設計の誤りをGUI再確認時に修正した。Biopython `ProteinAnalysis.charge_at_pH`はfree-peptide N/C terminiを含む。番号付けCDRは完全長鎖内の部分領域なので、「net CDR charge」と誤認させず、「estimated CDR side-chain charge」と明示し、ProtParam値からN-terminal positive項とC-terminal negative項を差し引く。pH 7.4なら式は`Qside = QProtParam − 1/(1+10^(7.4−7.5)) + 1/(1+10^(3.55−7.4))`。pKa表による近似で、抗体構造の局所環境・実測電荷を表すものではない。N/C-terminal groupをProtParamが加算する根拠は[Biopython公式実装](https://github.com/biopython/biopython/blob/master/Bio/SeqUtils/IsoelectricPoint.py)。pH表記は別系列を保つためround-trip可能な値とした。

`tests/test_cdr_features.py`は22/22合格。正常・境界を含み、IMGT/Kabat、Heavy/Light、CDS翻訳照合、残基数、選択残基W構成比、側鎖電荷とpH、非標準残基欠測、設定別系列再利用、PCA navigation targetを確認した。JavaScript構文、Python AST、`git diff --check`も合格した。数値はBiopython ProtParamの結果と、同ライブラリのN/C端項を除く式から独立再計算して照合した。

Windows source GUIでは公開GDPa1の9 IgGを初回/終了後の別プロセス再開で確認した。登録配列/verified CDSの各特徴値に2つのsource lineageを記録し、各系列9候補を取得した。Heavy/Light CDR3疎水性をPCAで選び、9候補を描画。Titer表示を追加しても計算座標は不変。Heavy CDR3の残基数、W構成比、pH 7.4側鎖電荷も保存し、再開後に組成対象W・電荷pH・プロット選択を復元した。bevacizumab Heavy-chain点からIMGT CDR3 114–129へ移動し、7V5N author chain Bの構造16/16配列位置・145 atomsを確認。WebView2 158.0.4370.45、初回/再開JavaScript例外0件。PCA、hover、再開4ペインのPNGを目視した。証拠は[GDPa1 CDR特徴GUI再走](docs/evidence/windows/priority-two/cdr-features-selectable-rerun1-20261205/summary.json)。

結果はR-28/AC-14/AC-17/V-08/V-12/V-17の部分確認に限る。公開GDPa1 9候補は測定済みで、未測定の異配列候補に対する研究者の受入・特徴選択妥当性は確認していない。AAindexの任意尺度選択、同一条件の生物学的反復/活性結果と特徴の検証、目的別特徴量組は残る。組成は一度に1アミノ酸の比率を作るUIであり、20項目を自動選択しない。PCA/Ward群は探索表示で、結合能/活性/発現/Developabilityを予測・推薦しない。配布版は低容量のため今回再ビルド/再走していない。AC-23、研究者本人受入、複数モニター/DPI、大規模負荷試験は依頼者指定により対象外。

### 今回の検証生成物とC:容量

GDPa1 Project、報告表、WebView2 Profileは`TemporaryDirectory`で終了時に消え、Replay後のWebView2専用Profile残留は0件。途中終了したGUI replayが作った空の`playwright-artifacts-*`を自分が作った3件だけ削除し、個数は63から60へ減った。残る60ディレクトリは内容0 files。pytest専用Tempは78 files・3,323,232 bytesで前回計測から変化なし。C:空きは実行後152,719,360 bytes、空フォルダー清掃後152,104,960 bytesで、削除後にむしろ614,400 bytes減った。Playwright失敗コールバックを意図的に発生させる再走も行い、例外伝播後の新規artifact 0件・Profile 0件・既存artifact総数60件を確認した。正常GUI再走でもartifact総数は60件のまま。最後の再走後C:空きは149,516,288 bytes、pytest専用Tempは78 files・3,323,232 bytes、Playwright artifactは60 directories・0 files。C:空きが変動する原因は特定できず、製品やReplayの生成物とは断定しない。過去にpytest専用Tempの削除は自動レビューで拒否されたため、再試行・別経路削除はしていない。既存`tmp/`・公開データ・証拠は維持した。C:の全体Cleanは未完了。

先行コミット/pushの後に再測定すると、C:空きは141,930,496 bytesだった。直前GUI後から7,585,792 bytes減った一方、pytest専用Temp・Playwright artifact・WebView2 Profileの数と容量に変化はない。書き込み元は特定できず、Git操作や別プロセスのどれかに断定しない。全体Cleanは未完了として追跡する。

## 2026-12-05 Q30/R-28 AAindex1の選択可能なCDR特徴（変更前スコープ）

目的はQ30の「物性値を何取るか」を研究者が選べるようにし、固定されたKyte–Doolittle疎水性だけでは探索できないCDRのAAindex特徴を追加すること。仕様はR-28、Q30。評価対象はAC-14/V-08（計算特徴のみで特徴空間を作り、測定状態は座標に混ぜない）、AC-17/V-12（保存・再開）、V-17（選択対象をプロットから配列・構造へ追跡）との対応を保つ。

操作はローカルAAindex1形式ファイルを読み込み、利用可能なエントリから1尺度、IMGT/Kabat・Heavy/Light・CDR1/2/3、平均・中央値・合計の集約を選び、プロジェクト配列とverified CDS翻訳から計算する。入力は選択したソースファイルの内容、SHA-256、accession、20標準アミノ酸値、番号付け結果。出力はCDR残基ごとの値、選択集約値、出典・参照・方法・入力hashを付けたローカル保存系列で、既存Plots/PCAの軸選択へ渡す。

正常例はペア列順にエンコードされた標準20残基のAAindex1 entryを複数含むファイルから任意の1 entryを選び、同じCDR値を独立計算と照合し、保存後にプロット選択できること。境界例は破損形式、重複accession/残基、非標準または欠損index値、非標準CDR残基を欠測扱いにしてゼロ補完しないこと。選択ファイルはネットワーク送信せず、アプリ配布物にAAindexデータを同梱しない。集約値は記述特徴であり抗原結合能・活性を予測しない。配布・再配布のライセンスを推定せず、利用者提供データだけをそのProject内で処理する。

## 2026-12-05 Q30/R-28 AAindex1 CDR特徴の実装・GUI確認

公式AAindex資料の20残基値とI行のペア列順に従うローカル専用パーサーを追加した。source fileは5 MiBまで、UTF-8/ASCII、accession、残基集合、20値を検査し、不正・重複・欠損 entryは理由を返す。AAindexデータベースをアプリに同梱せず、読み込んだ値も外部送信しない。ユーザーは1 entry、IMGT/Kabat、Heavy/Light、CDR1–3、mean/median/sumを選べる。集計前の位置・アミノ酸・index値、source SHA-256、accession、記述、引用、集約方法を保存し、同じ尺度版を method identity に含める。Plot/PCAは既存の系列一覧から利用できる。

対象変更は`antibody_insight/aaindex.py`、`cdr_features.py`、`desktop.py`、4ペインUI、計算テストと実GUI再走。未知または尺度側で欠ける残基は系列値を欠測にし、補完しない。PCAのz-scoreは現在の既存方法であり、選択した特徴間だけを標準化することをUIにも表示する。CDR尺度値・平均・中央値・合計は記述的比較で、結合能・活性・発現の予測ではない。

検証: AAindexパーサーとCDR集約の対象テスト10/10合格、Python AST・JavaScript syntax・重複HTML ID・`git diff --check`合格。Windows WebView2 158.0.4370.45実GUIで合成配列3件・合成尺度2件を読み、各系列3値を保存、選択した2系列からPCA（PC1 98.8%、PC2 1.2%）を表示した。別プロセスで同じProjectを再開し、同一source hashを再読込して0 calculated/3 reused、保存値・2軸の復元、JS例外0を確認した。画面は[初回PCA](docs/evidence/windows/priority-two/aaindex-cdr-20261205/aaindex-feature-space.png)、[再開後](docs/evidence/windows/priority-two/aaindex-cdr-20261205/aaindex-feature-reopened.png)、[全記録](docs/evidence/windows/priority-two/aaindex-cdr-20261205/summary.json)。source fixtureは合成であり、実AAindexデータベースの実ファイル読込み・scaleの生物学的妥当性・研究者受入は未検証。R-28、AC-14/17、V-08/12は部分確認に留まり、AAindex点から配列・構造へ戻るV-17の本機能固有の再走は未実施。

### 検証後のC:と一時生成物

再走終了後はC:空き342,192,128 bytes（326.3 MiB）。pytest専用Tempは78 files・3,323,232 bytes、Playwright artifactは60ディレクトリ・0 files、専用WebView2 Profileは0件で、再走前からpytest/Playwright残量は増えていない。今回使ったProject/source/WebView2一時領域はスクリプト終了時に消去された。空の既存Playwrightディレクトリ削除は自動審査で拒否され、迂回せず残した。アプリのPython bytecodeは0.53 MiB。C:空きは今回の再走中に85 MiBから334 MiB付近まで変動し、該当キャッシュ件数・サイズでは説明できない。Clean対象の検証残量とC:の変動要因は未解決。

## 2026-12-05 Q30/R-28 AAindex1の公開実データ照合と配列・構造往復

公式AAindex1 release 9.2（2017-02-13、566 entries）をローカルで読み込み、GDPa1の公開配列からadalimumab、bevacizumab、trastuzumabの完全長Heavy chainを用意し、RCSB 7V5Nの実験座標をbevacizumabへ結合した。AAindex1、GDPa1 CSV、7V5N mmCIF、Project、WebView2 profileはTemporaryDirectory内だけで扱い、raw sourceをリポジトリ・配布物へ含めていない。再走スクリプトは入力ファイルを受け取り、ネットワーク取得は行わない。

公式データで選んだARGP820101（疎水性）とBHAR880101（柔軟性）の平均を、IMGT Heavy CDR3について候補ごとに計算した。14、16、13残基の各位置と値を読み直し、直接平均を独立再計算して全6値が1e-12以内で一致した。3候補×2尺度のPCAはPC1 89.1%、PC2 10.9%。測定値はこの一時Projectへ入れておらず、機能・活性・発現の関連や尺度選定の生物学的妥当性は主張しない。

実GUIでbevacizumabのPCA点をクリックすると、Heavy chainの配列位置121、IMGT CDR3範囲114–129へ移動し、7V5N作者鎖Bの残基104、16/16座標を表示した。GDPa1再走に使っている独立CIF author-scheme照合も通り、構造全体のsequence-to-author mappingが一致した。別プロセスで再開後もPCA表示、2軸、候補、位置、座標を復元し、同じAAindex source hashを再読込すると0 calculated・3 reused、JavaScript例外0。WebView2 158.0.4370.45。

公式配布ファイルは拡張子なしのaaindex1名であるため、AAindex1 file inputのacceptへ.aaindex1とapplication/octet-streamを加えた。実GUIでは拡張子なしファイルをロードできた（ネイティブ選択ダイアログの候補表示は未確認）。再走と証拠は[aaindex_public_replay.py](tests/aaindex_public_replay.py)および[evidence summary](docs/evidence/windows/priority-two/aaindex-public-real-20261205/summary.json)。

対象検証はtests/test_aaindex.pyとtests/test_cdr_features.pyの32件が合格。追加実GUI再走も初回・再開の両runがpass。全体要求についてはR-28、AC-14/17、V-08/12/17の部分確認に留まり、測定結果を用いた研究妥当性、他条件・尺度、研究者受入、保存全体は未完了。製品全体は開発中。

### 検証生成物とC:容量

今回作成した公開ソース、Project、WebView2 profile、pytest basetempはプロセス終了時に自動消去され、専用一時ディレクトリの残留は0件。証拠はsummaryと3画面だけ。GUI再走直後の測定はC:空き327,249,920 bytes。pytest専用Tempは78 files・3,323,232 bytes、Playwright artifactは60 directories・0 filesで、前回記録から件数・容量の増加はない。これら既存領域は前回の自動審査拒否を回避せず保持した。GUI再走直後から追測までの容量変化は計測済み一時領域では説明できず、原因は特定できない。
追測時のC:空きは325,619,712 bytes。専用pytest/Playwright領域の件数・容量に変化はなく、GUI再走直後からの変化元は特定できない。

## 2026-12-05 Q30/R-28 実測Titer重ね合わせと保存再開

### 変更スコープ

Q30/R-28の公開AAindex1 CDR特徴を、実測結果の状態表示と同じProjectで確認する。AC-14/V-08は測定記録をラベルに使っても計算特徴によるPCAを変えないこと、AC-17/V-12は表示設定を別プロセス再開後にも復元すること、V-17は候補点から配列・構造の同一残基に戻れることを観測対象とした。

入力はGDPa1公開CSV、AAindex1 release 9.2、RCSB 7V5N mmCIF。4候補のHeavy chainをProjectへ入れ、GDPa1 Titerが数値である3候補だけにReference measuredの記録を追加する。空欄のnivolumab Titerから数値やサンプルを補作しない。正常例は3つの数値記録とその来歴が測定済みとして表示されること、境界例は空欄を「このProjectに測定記録なし」と表示し、実験が実施されなかったとの推論をしないこと。

### 実測結果

公式AAindex1の566 entryからARGP820101とBHAR880101を読み込み、4候補×2尺度のHeavy CDR3平均8値を配列残基別の値から独立再計算し、全て1e-12以内で一致した。計算特徴2軸のPCAはPC1 93.4%、PC2 6.6%。Titer表示を選ぶ前後で候補4件を維持し、全PC1/PC2座標が1e-12以内で不変であることを確認した。

GDPa1のTiter 313.39、89.39、352.37 mg/Lをそれぞれadalimumab、bevacizumab、trastuzumabのReference measured値としてGUI表とpoint hoverに表示した。nivolumabの原CSVはTiterが空欄で、数値行を取り込まなかった。方法の由来とGDPa1条件をsource/conditionsへ記録したが、CSVは候補別の生産batch、物理sample、replicateを識別しない。TiterやAAindexを結合能・活性・発現・開発性の予測または順位として解釈しない。

bevacizumabのPCA点をクリックし、Heavy chain配列位置121、IMGT CDR3範囲114–129、7V5N author chain B残基104へ移動した。16/16位置が構造座標化され、独立mmCIF author-scheme照合も一致した。別プロセス再開後は測定series、4点と同じ座標、候補・位置・構造選択を復元し、同一AAindex source再読込は0 calculated・4 reused。WebView2 158.0.4370.45、初回/再開JS例外0。対象再走は[JSON](docs/evidence/windows/priority-two/aaindex-public-overlay-20261205/summary.json)、[PCA](docs/evidence/windows/priority-two/aaindex-public-overlay-20261205/public-aaindex-pca.png)、[Titer状態表示](docs/evidence/windows/priority-two/aaindex-public-overlay-20261205/public-aaindex-measurement-overlay.png)、[配列・構造](docs/evidence/windows/priority-two/aaindex-public-overlay-20261205/public-aaindex-residue-structure.png)、[再開後](docs/evidence/windows/priority-two/aaindex-public-overlay-20261205/public-aaindex-reopened.png)。

### 検証範囲と残課題

標準回帰294件が16.00秒で合格。1件の失敗で比較APIにsequence_positionsフィールドが含まれる実装契約を確認し、値を変えずにテスト期待値へ`None`を追加した。35 test modulesを`python -B`、`PYTHONDONTWRITEBYTECODE=1`、pytest cache無効、TemporaryDirectory basetempで実行した。

GUI再走は配布exeではなく現行Python sourceから起動した。`dist/AntibodyInsight/AntibodyInsight.exe`は2026-12-04のビルドで現行UI sourceより古く、AC-26の配布版一致・fresh buildは未検証。AC-14、AC-17、R-28、V-08、V-12、V-17の確認はこのデータ・系列・操作経路に限る部分合格。尺度の研究目的適合性、他公開測定データ・他尺度、実研究者受入、全要求は未完了。製品全体は開発中。

### 検証後のC:容量と一時生成物

cleanup前316,669,952 bytes、回帰終了後311,050,240 bytes（5,619,712 bytes減）。新しい公開ソース/Project/profile領域0件、今回の一時pytest basetemp0件。以前からのpytest Tempは78 files・3,323,232 bytes、仮想環境のbytecodeは4,751 files・57,031,947 bytes。`.pytest_cache`と`tests/__pycache__`も残る。Playwright artifactは当初60の空directoryだったが最終再測で0件となり、こちらの削除操作は拒否されたため消失元は断定しない。Python/pytestによる新規bytecode・cache生成を避けて実行したが、C:使用量の減少要因は計測済み一時領域では説明できない。

依頼された一時生成物・cacheの掃除に向け、Antibody Insight専用領域と実行中processを確認した。対象cacheとpytest一時領域だけを限定削除するPowerShell操作は自動レビューの`blocked by policy`で実行前に拒否され、cacheは削除されていない。迂回削除はしない。最終C:空きは311,050,240 bytes。Clean阻害要因は未解決。

## 2026-12-05 検証cacheを再生成しない実行入口

### 変更前スコープ

関連するQ/R/AC/Vの製品機能変更なし。ローカル検証用の`tests/run_suite.py`、Python起動を行う`start.ps1`、手順を定める`AGENTS.md`のみを対象にする。既存テストを入力し、終了コードを出力する。通常・失敗どちらでもpytest basetempは一時ディレクトリから消え、Python bytecodeとpytest cacheを新規作成しないことを確認する。製品データや証拠は削除しない。

### 実装と検証

`tests/run_suite.py`はproject rootを明示してからpytestを起動し、`PYTHONDONTWRITEBYTECODE=1`、`sys.dont_write_bytecode`、`-p no:cacheprovider`、`TemporaryDirectory` basetempを適用する。`AGENTS.md`の標準回帰コマンドをこのrunnerへ切替え、`start.ps1`のPython起動にも`-B`を追加した。

新runnerの初回は実行ファイルの検索pathが`tests/`から始まり、`antibody_insight`をimportできずcollectionで停止した。project rootを`sys.path`とcwdへ追加して再実行し、全35 test modulesの294件が16.21秒で合格。今回の専用pytest tempは実行後0件。既存の`.pytest_cache`（4 files/1,069 bytes）、`tests/__pycache__`（10 files/193,800 bytes）、venv bytecode（4,751 files/57,031,947 bytes）は同じ量のまま残り、Playwright artifactは0件。自動レビュー拒否のため既存cacheの削除は未実施。

runner実行前のC:空き311,050,240 bytes、実行後313,933,824 bytes。増加2,883,584 bytesは専用tempが0件に戻った状態で観測され、増減の由来は特定できない。大規模負荷試験は行っていない。

push後の最終追測は312,860,672 bytes（直前値から1,073,152 bytes減）。新しいpytest tempは0件、既存pytest Tempは78 files・3,323,232 bytes、venv bytecodeは4,751 files・57,031,947 bytesで容量不変。cache/tempの変化では約1MBの減少を説明できず、原因は未特定。

### 2026-12-05 Clean前の再測定

次の検証に入る前に、関連するAntibody Insight/pytestプロセスがないことを確認してから、対象を読み取り計測した。C:空きは307,294,208 bytes（0.286 GiB）。本プロジェクトのvenv全体の`.pyc/.pyo`は4,754 files・57,316,473 bytes、`tests/__pycache__`は10 files・193,800 bytes、`.pytest_cache`は4 files・1,069 bytes、このユーザーのpytest一時領域は78 files・3,323,232 bytes。合計60,834,574 bytesで、前回の概算よりvenv内bytecodeを広く数え直した。共有pip cacheは24 files・2,344,373 bytesで今回の削除対象から除外した。

前回の限定削除コマンドは自動レビューに`blocked by policy`と拒否され、実行前に停止した。ファイルは削除されていない。この拒否を迂回する削除は行わない。現在測れた約60.8 MBの対象cacheはC:空きの逼迫に寄与するが、過去に観測した数GBの空き容量変動は説明しない。cache-free runnerは維持し、削除の阻害と残存量を未解決事項として記録する。

### 2026-12-05 検証証拠と優先②データ候補の棚卸し

C:空きは306,311,168 bytes（0.285 GiB）。`docs/evidence/windows`は1,793 files・173,911,160 bytes（165.9 MiB）の論理サイズで、Offline/ReparsePoint属性は0 files。Git追跡済み672 files、未追跡1,121 files。受入要求と開発記録が参照する証拠を含むため一括削除しない。前項のcache 60,834,574 bytesと合わせ、調査対象の検証関連ファイルは約224 MiB相当。これは現在の逼迫に寄与するが、数GB規模の過去変動源は依然として特定できない。削除可能な重複・一時物の切り分けとcleanは、自動レビューによる削除拒否のため未完了。

優先②の候補として、[AbBiBenchの1n8zデータ](https://huggingface.co/datasets/AbBibench/Antibody_Binding_Benchmark_Dataset/tree/main/binding_affinity)と[元論文](https://arxiv.org/html/2506.04235)を一次資料で確認した。trastuzumab–HER2系の419 Heavy-chain variant、直接Kd由来スコア（報告KdをMへ換算して`-log10(Kd [M])`化）、PDB 1N8Zが記載され、データセット全体のlicenseはCC-BY-4.0。論文の前処理では測定欠落行を除外しているため、このソースだけから未測定候補を主張することはできない。CSVは105 kBの個別ファイルで大規模負荷ではないが、まだダウンロード・製品投入していない。次の実データ検証では実測値と計算特徴を同じassay内で照合し、未測定状態はソースに記録がないこととassay未実施を区別する。

#### 変更前スコープ：AbBiBench 1n8z優先②GUI再走

- 対象: Q30、R-28、AC-14、V-08。製品コードの変更は、不具合が実測で見つかった場合に限定する。
- 入力: CC-BY-4.0の公式`1n8z_benchmarking_data.csv`（105 kB、SHA-256 `2CA138B0C6324B3CFA074DFDAA9FCED69D2777E7E90D384D1CFB2FB2BD720348`）、公式AAindex1。
- 操作: trastuzumab–HER2 1n8z assayのHeavy/Light paired sequenceと`binding_score`を同一Projectへ取り込み、Heavy CDR3の計算特徴2軸でPCAを行い、同じassayのKd由来scoreをoverlayする。描画前後の全座標、score値・単位・candidate対応を独立照合し、候補クリックと再開状態もGUIで確認する。
- 正常例: sourceの419 unique paired variantsと419 numeric scoresが全て対応し、計算特徴のPCAへ同assayのscoreを重ねる。
- 境界例: 公開variantのHeavy CDR3へ明示的な1残基置換を加えたhypothetical design candidateを1件だけ追加し、元419行との重複がないことと測定記録なし表示を確認する。これはProject内に値がないことの確認であり、他研究で未測定との主張やscore予測・候補推薦ではない。
- 出力: SQLite ProjectとWebView profileは自動消去されるTemporaryDirectory内、保存証拠は`docs/evidence/windows/priority-two/abbibench-1n8z-20261205/`のsummary JSONとGUI screenshot。生CSVは保持・commitしない。構造連動はこの再走の対象外。

実行前の追加条件: 一時Projectへ保存する前にsource CSVのSHA-256、419行・419 unique heavy/light pair・0 missing score・121-aa Heavy/109-aa Lightを検証する。PCAは`Mean CDR AAindex`計算値だけで作り、同assayのpKd値は色・状態表示だけに使う。設計候補を含む全420点とsourceのscore対応を検証し、scale選択前後の座標が1e-12以内で一致することを境界条件とする。

#### 実測結果・評価

最初のGUI走行はPlotlyに0点しか描かず失敗した。原因は再走スクリプトが複数checkboxへ合成`change` eventを順に投げ、最初の変更による入力再描画後に古いDOM要素を操作していたことだった。UIを変更せず、各軸を現在のcheckboxから実クリックで逐次選択するよう再走コードを修正した。次の実GUI走行では420点を描画し、PCA座標が確認できた。

公式CSV 104,757 bytesをSHA-256 `2ca138b0c6324b3cfa074dfdaa9fced69d2777e7e90d384d1cfb2fb2bd720348`で特定。419行は全てnumeric scoreを持ち、Heavy/Light配列長121/109 aa、419 unique pair。PCA対象として公式AAindex1のARGP820101とBHAR880101を選び、IMGT Heavy CDR3の420候補×2指標=840個の平均値を残基値から独立算術再計算した結果、Project保存値と全て1e-12以内で一致した。PCAのPC1/PC2説明率は85.2742%/14.7258%。score overlay前後で420点全ての座標が1e-12以内で不変で、419 measured・0 numeric value missing・1 Project内記録なしのhypothetical G103A候補だった。全419 scoreをsource配列rowへ結びつけ、GUI pointから配列のG103A位置103へ移動した。

別プロセスでProjectを再開し、2 feature axis、Kd-derived series、420点、design候補の選択を復元。source/reopen GUIはWebView2 158.0.4370.45、JavaScript例外0。画面を目視確認し、証拠は[JSON](docs/evidence/windows/priority-two/abbibench-1n8z-20261205/summary.json)、[重ね合わせ](docs/evidence/windows/priority-two/abbibench-1n8z-20261205/abbibench-1n8z-affinity-overlay.png)、[再開後](docs/evidence/windows/priority-two/abbibench-1n8z-20261205/abbibench-1n8z-reopened.png)。raw CSVは保持せず、TemporaryDirectory内のProject/WebView profileと今回のPlaywright artifactは終了後0件。証拠3 filesは合計284,605 bytes。実行後C:空き287,113,216 bytes（0.267 GiB）。venv bytecode・tests bytecode・`.pytest_cache`・既存pytest Tempは前回と同じサイズだった。

判定はR-28/AC-14/V-08の一assay部分確認。design候補の「未測定」はこのProjectに記録がない意味に限定し、他研究で未測定との主張やKd予測をしていない。二つの計算尺度の選択が研究仮説に適するか、生物学的関連、別assay、全受入条件は未検証。priority 1/2の完成判定と製品全体の完了判定は行わない。

## 2026-12-05 優先② 1N8Z測定変異と実験参照構造の往復確認

### 変更前スコープ

根拠はQ5、Q17、Q19、Q20、Q30、Q35、R-08、R-09、AC-06、AC-17、AC-24、AC-25、V-09、V-11、V-17。配列比較・参照構造検査・Plot・Project再開の既存経路を優先し、製品コードは実GUIで不足が見つかった場合に限って変更する。

入力はAbBiBench 1n8z公開affinity CSVのvariant行037/134と、RCSB PDB 1N8ZのmmCIF。variant 037/134はHeavy chain配列位置100のY/Gのみが互いに異なり、Kd由来スコアはそれぞれ8.129011186239424、7.686343653381969（−log10(Kd [M])）。両方とも1N8Z配列からは複数置換を持つため、因果効果・順位・予測の証拠にはしない。1N8ZはHerceptin Fab–HER2複合体のX線構造であり、参照候補の実験座標として登録する。variant構造と表示しない。

操作は、2 variantと測定値を一時Projectへ取り込み、Project内に測定値のない別候補として1N8Zのfull Heavy chainを登録する。Plotでvariant 037を選び、variant 134との配列差を比較し、続けて1N8Z reference Heavy chainへalignしてIMGT CDR3の配列位置100を選択する。reference inspectionの範囲表示、author chain/residue対応、配列・構造画像出力、variantへの復帰、Project再開後の対象・値・座標を確認する。

正常例は同じCSVの2測定点が各行の値・単位・出典と一致し、位置100 Y/G差が表示され、1N8Z Chain Bの著者残基100をquery variantの位置100から選べること。構造は原データどおりExperimental originとし、参照対象であることはreference inspectionの範囲表示で区別する。境界例は1N8Z参照候補に測定行を補作せず、Plotが2点のままであること、Heavy chain候補へ誤ったChain Aを割り当てられないこととする。

出力はsummary JSON、実画面のPlot/配列差/参照構造/再開後画面とPNG export。生CSV、mmCIF、一時Project、WebView profileはTemporaryDirectory内だけで扱い、自動削除後に残存を測る。今回のソースGUI再走は配布版・全体受入の証明にしない。

### 実測結果・評価

row 037/134は位置100のY/Gのみが互いに異なる。CSV値はそれぞれ8.129011186239424、7.686343653381969、単位は−log10(Kd [M])。両者は1N8Z参照配列から6/5置換を持つため、Y100Gだけを値差の原因とする解釈はしない。1N8ZのPDB座標はRCSB配布mmCIF 845,613 bytes、SHA-256 9f22f02b6e514de56dab8a48bc31a16302a51397779e64c398ad3a7f05cb19a2。

実GUIでvariant 037のPlot点から候補を選び、variant 134との位置100 Y/G差、次に実験構造1N8Z Chain BのG100を確認した。画面にはReference coordinates for 1n8z variant 037 / Heavy chainとChain B · 100 · sequence 100が表示され、variant 037の構造と誤認しない。誤ったChain AのHeavy chainへの割当は拒否され、測定値のない参照候補はプロット2点の外に保たれた。別プロセス再開後も参照範囲・位置100・構造を復元し、variantへ戻ると座標未登録が明示された。両測定値を維持し、variant 134のPlot点へ戻った。

プロットPNGは1920×1200、構造PNGは1598×752で出力。1N8Z reference inspectionとPlotの対象・値・来歴をGUI画面で目視確認した。WebView2 158.0.4370.45、source/reopenともJavaScript例外0、UIからの外部HTTP要求0。初回の数値精度・SVG tooltip・参照画面状態に対する再走ハーネスの誤判定を修正して完走したもので、製品コードの変更はない。保存証拠は[summary JSON](docs/evidence/windows/priority-two/abbibench-reference-20261205/summary.json)、[配列差](docs/evidence/windows/priority-two/abbibench-reference-20261205/1n8z-variant-sequence-difference.png)、[参照構造](docs/evidence/windows/priority-two/abbibench-reference-20261205/1n8z-reference-residue-inspection.png)、[再開後](docs/evidence/windows/priority-two/abbibench-reference-20261205/1n8z-reference-after-reopen.png)、[Plot export](docs/evidence/windows/priority-two/abbibench-reference-20261205/1n8z-measured-variants-5.png)、[structure export](docs/evidence/windows/priority-two/abbibench-reference-20261205/1n8z-reference-residue-100-5.png)。

本件はAC-06/17/24/25、R-08/09、V-09/11/17の部分証拠であり、AC-06を含む要求全体の合格にはしない。異なるassay・変異群・配列長、別種の挿入欠失を含む対応、配布版、研究者受入、AAindex残基点からの全往復は未検証。実データ処理ではvariant 037と134の測定差は記述値に留め、因果・予測・順位づけに使わない。

## 2026-12-05 GUI再走子プロセスのbytecode生成防止

### 変更前スコープ

製品Q/R/AC/V機能変更なし。変更対象はtests/desktop_replay.pyのsource GUI起動環境だけとする。既存記録にある4,751件は12月4日の古い測定値で、今回の標準回帰・実GUI再走の比較基準は4,754 files/57,316,473 bytes。今回開始時の新規bytecode増加は確認されていない。親Pythonの-Bは子プロセスに自動継承されないため、再走ハーネスへPYTHONDONTWRITEBYTECODEを明示して予防する。正常例はGUI起動・再開後もbytecode件数・容量不変、pytest cacheとTemp replay領域不変、一時Project/profileが終了後0件。境界例はGUI異常終了時も再利用Projectや既存cacheを削除しないこと。出力はbytecode件数、cache/Temp容量、C:空きとGUI再走結果で確認する。cache削除や一括削除は対象にしない。

### 実装と検証

tests/desktop_replay.pyのsource childへsys.dont_write_bytecodeとPYTHONDONTWRITEBYTECODE=1を設定した。変更後にAbBiBench参照構造GUI再走をTemporaryDirectory出力で再実行して合格し、venv bytecodeは前後とも4,754 files/57,316,473 bytes、Project/WebView/Playwright一時領域は終了後0件。標準回帰294件も21.57秒で合格し、現存のtests/__pycache__ 10 files/193,800 bytes、.pytest_cache 4 files/1,069 bytes、pytest Temp 78 files/3,323,232 bytesは変化なし。GUI一時実行中のC:空きは258,396,160から257,794,048 bytesへ602,112 bytes減ったが、計測したTemporaryDirectoryの残存は0で減少要因は特定できない。既存cache・証拠の削除は行っていない。

## 2026-12-05 優先③ 分離Sequence/Structure窓の実データ再走

### 変更前スコープ

根拠はQ5、Q9、Q17、Q19、Q33、Q34、R-08、R-09、AC-17、AC-18、V-09、V-11、V-17。12月4日に記録された配布版確認はその時点のビルドに限定されるため、12月5日現在のsource GUIを別に再走する。製品コードはこの作業では変更しない。

入力は公開2H2/3C1 pseudovirus neutralizationデータとPDB 7DK4/7DCC。正常例はPlot候補から3C1を選び、重鎖IMGT CDR3の96–108をSequenceとStructureの分離窓で同期し、構造クリック・双方向カメラ操作・別プロセス再開・4ペインへの再結合を行う。境界例は未観測の配列位置1を構造座標へ誤対応させないこと、非連続または座標未割当の範囲操作で既存選択を壊さないこと、分離中も隠した構造窓を不必要に再読込しないこと。対象環境は単一モニターであり、複数モニター/DPIとAC-23長時間安定性は依頼者指定により対象外。

出力はsource GUIの再走JSONと、初回のSequence/Structure分離画面、再開後、再結合後の画面。公開構造、Project、WebView2 profile、その他の再走出力はTemporaryDirectory内に置き、画面証拠4枚と集約JSONのみ残す。

### 実測結果・評価

現在のHEAD `d67ab91`上で`tests/public_detached_panes_replay.py`のsource経路を実行。2H2は0.025 µg/mL、3C1は0.508 µg/mLとして表示され、3C1のIMGT 58は7DCC Chain A author residue 53へ対応した。構造を選ぶとPlot・Sequence・Structureの対象が揃い、位置1は座標未割当のまま、位置53では堆積座標へ戻る。IMGT CDR3 96–108の13位置全てが座標を持つこと、8カメラ値の双方向同期、候補固有カメラの復元、両窓の並列配置を確認した。別プロセス後も3C1・測定値・座標・カメラ・分離状態・ウィンドウ矩形を復元し、選択範囲を保ってSequence/Structure両窓をDockし、4ペイン状態へ戻せた。Structure非表示時は隠した構造窓を再読込しない。WebView2 158.0.4370.45、再走結果`pass=true`、`errors=[]`。4画面を目視確認した。

保存証拠は[集約JSON](docs/evidence/windows/priority-three/detached-source-rerun-20261205/summary.json)、[分離Sequence](docs/evidence/windows/priority-three/detached-source-rerun-20261205/detached-sequences-3c1-cdr3.png)、[分離Structure](docs/evidence/windows/priority-three/detached-source-rerun-20261205/detached-structures-3c1-cdr3.png)、[再開後Sequence](docs/evidence/windows/priority-three/detached-source-rerun-20261205/detached-sequences-after-restart.png)、[再結合後4ペイン](docs/evidence/windows/priority-three/detached-source-rerun-20261205/workspace-after-dock.png)。PDBは7DK4が3,482,871 bytes、SHA-256 `764a3dc4687020a933a1d0f359986234f1211bc601b63c4dfeed85ad3a23638a`、7DCCが3,556,227 bytes、SHA-256 `c6ec0d3b5d7fd99869843cc690dd58a713f80fb7341f9867d14c2ebcece2e568`。初回走行はGUI自体が合格した後に記録ラッパーがJSONキーを誤認して証拠保存前に終了したため、判定キーを修正して再走した。これは製品障害ではない。今回の再走はsource GUIのみで、配布版の現行source同期は未検証。

再走前C:空きは251,858,944 bytes、再走後249,761,792 bytes（2,097,152 bytes減）。その後の測定は248,905,728 bytes。venv bytecodeは4,754 files/57,316,473 bytes、tests bytecodeは10 files/193,800 bytesで直前の基準から変化なし。再走のTemporaryDirectoryは0件。今回の証拠は4 PNGとJSONに限定した。C:空きの減少要因は断定せず、既存cache・過去の証拠は削除していない。現状では配布再ビルドを開始せず、V-11 sourceのみの部分証拠として扱う。AC-17/18、R-08/09、V-09/11/17は当該公開データ経路の部分確認であり、要求全体の合格とはしない。

## 2026-12-05 V-01 SnapGene Viewer機能境界の確認

### 変更前スコープ

根拠はQ1、Q21、R-21、V-01と製品要求v1.1第5.1節。現行のSnapGene free Viewer modeを無料の独立アプリと誤認しないこと、Antibody Insightの観察・計算・Design機能とSnapGene固有機能を混同しないことを確認する。製品の機能範囲や要求を削減せず、機能追加もしない。

### 実測結果・評価

2026-12-05にSnapGene公式の[Viewerページ](https://www.snapgene.com/snapgene-viewer/)と[Viewer Modeサポート記事](https://support.snapgene.com/hc/en-us/articles/30921331709076-SnapGene-Viewer-Mode)を確認した。公式説明では、version 7.2.1以前はViewerと有償版が別アプリだったが、version 8.0以降は単一アプリ内のfree Viewer modeである。free modeはplasmid mapの閲覧、feature注釈、配列共有を提供し、sequence editing/alignment/cloning等はunrestricted modeの機能として区別されている。

現行ソースでは`.dna`読み込みにBiopython 1.88の`SnapGeneIO`を使用し、`requirements.txt`にSnapGene SDK依存はなく、UIでSnapGene製品機能やfeature parityを名乗っていない。Antibody Insight Designの配列編集はQ/R要求に基づく独自機能として`Design EXT`内に置かれ、SnapGene free modeの機能とは説明していない。公開parser fixtureを使う[source/配布GUI実測](docs/evidence/windows/priority-four/current-build-library-snapgene-20261204/summary.json)と[SnapGene importの照合](docs/evidence/windows/public-snapgene.json)がある。

関連するV-02では、公開`.dna` fixtureの入力・annotation・Topology・原本SHA保持をソース/配布GUIで確認した。一方、コード上はSnapGene writerがなく、sequence deliveryはFASTA/GenBankであり、native `.dna` re-exportには対応しない。原本のバイト列を保持する入力経路は確認できたが、`.dna`への書き戻し・SnapGeneでの再読込を含む相互運用性は未検証である。これをV-02の部分証拠として記録する。

基本指標コードの監査では、DNAの長さ・塩基組成・GC数・既知塩基だけを分母にしたGC%、21 bp局所GC、線状/環状DNA分子量と、蛋白質の残基数・分子量・pI・pH 7電荷・吸光係数・平均疎水性を確認した。`tests/test_properties.py`をcache生成なしで再実行し、既知分子量/pKa、未知塩基・残基の扱い、環状境界と元座標を含む3件が0.10秒で合格した。venv bytecode 4,754件、tests bytecode 10件は変化しなかった。これはR-21候補の一部指標の数値検証であり、全指標のViewer対応を意味しない。

この確認で無料Viewerと有償SnapGeneの大枠の境界、製品コードの依存・表示境界を部分確認した。ただしV-01が求める現行Viewerの全観察機能と指標の厳密な対応表、R-21に列挙した各指標の計算式・単位・入力条件の対応、実Viewer画面とAntibody Insight画面の逐項GUI比較は未完了であり、V-01/R-21を合格扱いにしない。

## 2026-12-05 C:空き・検証キャッシュの再測定

優先③のsource GUI再走は一時Project/profileをTemporaryDirectoryで扱い、終了後の再走専用Tempは0件。`tests/test_properties.py`は`-B -p no:cacheprovider`で3件合格し、venv bytecode 4,754件、tests bytecode 10件の増加はなかった。直後のC:空きは303,292,416 bytes、さらに後の確認では302,186,496 bytes。pytest Tempは78 files/3,323,232 bytes、`.pytest_cache`は4 files/1,069 bytes、`tests/__pycache__`は10 files/193,800 bytes。`docs/evidence`は1,885 files/186,461,557 bytes、`dist`は1,299 files/171,263,850 bytesで、これらは検証証拠・配布物でありcacheとは区別する。測定間でC:空きが約58 MB増えた区間の原因は不明で、今回のtestは前後8,192 bytes減。既存cacheや証拠は削除していない。現容量では配布再ビルドを開始しない。

## 2026-12-05 V-03 ViennaRNA 2.8.0の配布通知監査

### 変更前スコープ

根拠は要求V-03とQ1/Q21、および全体ライセンス台帳です。RNAfold/RNAplfoldの実装や科学機能を削らず、既存wheel・原ライセンス・Windows配布ZIPの通知内容をハッシュで照合します。ライセンス条項の解釈や許諾取得を技術検証の合格へ読み替えません。

### 実測結果・評価

requirements.txtとインストール済みMETADATAはViennaRNA 2.8.0を示す。仮想環境のlicenses/COPYING、リポジトリのthird_party/ViennaRNA-2.8.0-COPYING、2026-12-04作成の既存Windows ZIP内にある原ライセンスとdist-infoライセンスのSHA-256はすべて7776cce4c6155eba82ea6bcb5c108f25b9fb0f604664421bfd6da94930028d8cで一致した。ZIP内のTHIRD_PARTY.mdもローカル版と同じSHA-256であり、第三者通知文書が配布物へ含まれることを確認した。ZIP全体のSHA-256は5f218c8e4f287ab82bf6f51238122b69832e9ae2464c4d65451f410d51b66c07。照合値は監査JSON docs/evidence/license-audit-20261205/vienna-rna-package.jsonに記録した。この既存ZIPは現HEADからの再ビルド品ではない。

同梱COPYINGには研究・教育・商用利用と改変を許す文言がある一方、メディア費用を除く有償再配布の制限、著者・研究機関への謝辞、商用製品へ含める前の著者連絡の要請がある。naview.cの別著作権表示もある。公式のViennaRNA COPYINGと同じ条項を確認した。これは配布通知の技術監査であり、法的判断・商用許諾ではない。著者への連絡、naview.cのwheel内コード該当性、全runtime依存・参照データ・TAP/SAPの商用配布レビューは未確認である。したがってV-03は部分確認のまま開いておく。ANARCI名はruntime dependency/source監査範囲で見つからず、これをV-03全体の完了根拠にはしない。

### C:検証生成物の整理状態

2026-12-05の再測定はC:空き293,830,656 bytes。pytest用一時ディレクトリは3,323,232 bytes、.pytest_cacheは1,069 bytes、tests/__pycache__は193,800 bytes。仮想環境324,317,215 bytes、docs/evidence 186,461,557 bytes、dist 171,263,850 bytesは実行環境・検証証拠・既存配布物としてキャッシュとは分けた。以前のローカル再帰削除は自動レビューでblocked by policyとなったため、今回も削除や別経路での迂回をしていない。以後のテストは-B -p no:cacheproviderを使い、不要なbytecode/pytest cacheの増加を抑える。現時点で安全に実行できたクリーンアップはなく、既存の一時物は残っている。空き容量では現行sourceからの配布再ビルドを開始しない。
## 2026-12-05 V-03 runtime依存通知の不足とビルド前照合

### 変更前スコープ

現行Windows配布物に実際に含まれるPython依存と、各依存の元ライセンス文書を調べる。利用機能・依存を削らず、条項の分類を独断で変更しない。配布物に通知がないものは、現在の配布物で検証済みとみなさず、ソース側で次回ビルドへ反映する。

### 実測結果・修正

PyInstallerの再帰archive viewerで既存exe内のBio.SeqIO.SnapGeneIO、openpyxl、defusedxmlを確認し、展開済み配布物のwebviewコードも確認した。一方、Biopython 1.88のLICENSE.rst、openpyxl 3.1.5のLICENCE.rst、defusedxml 0.7.1のPSFライセンス、pywebview 6.2.1のBSDライセンスは、既存bundle内で期待位置・内容の一致を確認できなかった。requirements.txtからmarkerをWindows環境で評価して求めたruntime推移依存は40配布物であり、インストール済み配布物が供給する77件・292,771 bytesのライセンス/著作者通知をthird_party/runtime-licenses/へ正確な原文として収録した。集合とSHA-256は同フォルダのmanifestにある。proxy-tools 0.1.0だけはwheel配布物内に原ライセンス文書がなく、メタデータ表示を保持して未解決としている。

再現確認用にtools/collect_runtime_licenses.pyを追加した。--checkは現在のrequirementsから再構成した依存閉包・package version・metadata・原文hash・ファイル集合をsnapshotと照合する。build.ps1はPyInstallerの前にこの照合を必須化した。すでにthird_party全体を配布へ含めているため、次回の配布ビルドは収録済みsnapshotをそのまま同梱する。source上の検査は成功し、40配布物・77ファイルを照合した。古いZIP内の期待pathとhashの完全一致は27/77件で、50件は未一致だった。今回のsource修正で旧ZIPが遡及修正されたとは扱わない。

proxy-toolsはインストールMETADATAとPyPI 0.1.0がMITを示す一方、現在のupstream repository LICENSE.txtはBSD表記と未置換placeholderを含む。version/tagと配布元の対応も未確認のため、THIRD_PARTY.mdへ両方の一次情報を記し、分類は決めていない。全runtime依存の商用利用・再配布判断、参照DBデータの条件、ViennaRNA著者への連絡はなお未完了であり、V-03は未合格を維持する。

ライセンス監査の記録時点C:空きは118,812,672 bytes。その後は118,710,272、123,396,096、123,486,208 bytesを観測した。監査開始時の293,236,736 bytesから大きく変動した区間の原因は未特定である。今回追加したruntime notice snapshotは292,771 bytes、upstream noticeは1,436 bytesで、差全量の原因とは断定しない。既存ZIPは2026-12-04作成のまま、配布再ビルドは空き容量のため開始していない。
### 追記: proxy-toolsの手動出典通知

upstream repositoryのLICENSE.txtをthird_party/manual-license-notices/proxy_tools-0.1.0-upstream-LICENSE.txtへ原文保存した。サイズ1,436 bytes、SHA-256 a428fb8a2e762af3eb0a6edbbb88e9b42ccfee80fd9b423958bcacf9b9abbfe4。出典、ハッシュ、version/tag未照合、MIT/BSD表記不一致をthird_party/runtime-license-supplements.jsonに記録し、collect_runtime_licenses.py --checkがファイルhashを検査する。配布物へのsource inclusionはthird_party既存のadd-data設定に含まれるが、現行ZIPは未再ビルド。

## 2026-12-05 R-21 DNA基本指標・試料量換算

### 根拠・範囲

原回答の引用を除き、確認結果は以下に記す。AC-01（`.dna`受領）とAC-03（プラスミド全体から個別コドンへの観察）は関連する実業務シナリオとして追跡する。V-01の現行SnapGene Viewerとの厳密な対応、V-02の`.dna`相互運用性は未確定のまま維持する。

対象操作はSequencesペインでDNAを選び、Propertiesを開き、対象範囲を確認すること。入力は登録済みDNAの全体または表示範囲、topology、試料質量（ng）、試料体積（µL）。出力はA/C/G/T組成（既知塩基を分母とする割合）、既存ssDNA平均質量、新しいdsDNA平均分子量、質量から推定した濃度（ng/µL）・コピー数・コピー数/µL。製品表示は英語とする。

### 科学的定義・境界

Biopythonの`molecular_weight`は既定値が一本鎖であるため、既存ssDNA値を維持したまま`double_stranded=True`の別値を加えた。全長が環状DNAの場合だけdsDNA計算にも環状topologyを適用し、部分範囲は線状二本鎖として扱う。未確定塩基がある場合は分子量と試料換算を利用不可とする。試料換算は平均分子量（Da=g/mol）、Avogadro定数、質量・体積を使う理論推定であり、純度や実測コピー数を保証しない。部分範囲を入力した場合は、その範囲自体が精製二本鎖分子であるという仮定を画面に示す。配列分子量の定義は[Biopython公式API](https://biopython.org/docs/latest/api/Bio.SeqUtils.html)を参照。

追加境界検査（Q21/R-21、AC-01/03関連、V-01/02未合格の扱いは維持）：入力値が個別には有限でも、極端な質量・体積比で派生する濃度またはコピー数が数値範囲を超える場合は結果を表示せず入力エラーとする。正常例は100 ng/10 µL、境界例は1e308 ng/1e-308 µLおよび整数float変換範囲外。

### 実測・未検証

`tests/test_properties.py`の局所回帰4件が成功（2026-12-05、0.11秒）。ACGT 4 ntの線状dsDNAは2507.6054 Da、環状dsDNAは2471.5748 Da。20,000 Daの分子を100 ng/10 µLとした計算例は10 ng/µL、3.01107038×10^12 copies、3.01107038×10^11 copies/µL。非正値・無限大・bool入力、派生値のoverflow、float変換範囲外を拒否する。`node --check antibody_insight/ui/properties.js`とPython AST検査は成功。pytestは`-B -p no:cacheprovider`で実行し、今回の実行によるbytecode・pytest cache生成を避けた。初回試験の2失敗は既存期待値の誤記と返却schema拡張による期待データ不足であり、期待値を修正後に再走した。

実画面の操作、.dna実データでの算出照合、配布版、現行SnapGene Viewerとの指標差分、実測試料による濃度・コピー数の独立照合は未実施。Computer Use初期化もkernel assetsのパス不存在で失敗し、GUI操作は行っていない。AC-01/03、V-01/02の合格証拠には算入しない。記録時点のCドライブ空きは122,081,280 bytes、Gは115,974,144 bytesであり、ビルド・GUI再生は容量回復まで保留。以前のキャッシュ削除は自動審査で拒否され、今回も削除していない。原因未確認の空き容量減少をこの実装や小容量差分に帰属させない。

## 2026-12-05 R-21 pH依存の蛋白質電荷

### 変更前スコープ

Q21の基本指標要望とR-21の「pHに応じた電荷」、R-29の計算定義を根拠とする。AC-02の候補比較とAC-17の表示状態再開に関係し、配列由来計算のV-07を継続扱いとする。Sequencesペインで蛋白質を選択しPropertiesを開き、pH入力を変えた際に、現在の配列範囲に対する推定正味電荷（e）が変わる操作を対象にする。入力は登録済みAA配列/選択範囲と明示されたpH、出力は当該pHの電荷と同じ値を示すラベル。旧`charge7` API値は保持する。

正常例はMAのpH 7と5でBiopythonの端末基pKaに基づく計算値が変わること。pHは0–14の有限実数に限定し、範囲外・非数値・NaN/Inf・boolは拒否する。未対応/曖昧残基を既知残基として補完しない。電荷は自由なN/C末端を持つ未修飾鎖として計算し、構造環境や実測電荷を表すとは解釈しない。pH設定はProjectのview stateへ保存し、再開後も同値を復元する。候補利用者試験ではなく、後続の実GUI受入に必要な最小機能と単体境界試験を先に行う。

### 実装結果・評価

Propertiesに蛋白質専用のCharge at pH入力を加え、計算値ラベルと入力値を連動させた。Project view stateへpHを保存し、他ウィンドウから届くview更新時にも再描画する。旧`charge7`値は維持し、曖昧残基を含む配列ではpH依存電荷を欠測にする。数値モデルはBiopython `IsoelectricPoint.charge_at_pH`を使用する（[公式API](https://biopython.org/docs/1.83/api/Bio.SeqUtils.IsoelectricPoint.html)）。

2026-12-05に`tests/test_properties.py`と`tests/test_desktop_windows.py`を`-B -p no:cacheprovider`で実行し14件が2.42秒で成功。MAのpH 5では端末基式の期待値と一致し、pH 7既存値を維持する。範囲外、NaN/Inf、bool、文字列、float変換範囲外は拒否される。view stateをProject SQLiteへ保存して読み直す単体テストも成功した。`node --check`（properties.js/workbench.js）、Python AST、HTMLParser、`git diff --check`が成功した。

実アプリのpH入力、候補変更をまたぐ選択同期、プロセス再起動後の操作確認は未実施であり、AC-02/17の合格には算入しない。実GUIはComputer Use初期化のpath error、空き容量は直近でC: 115,802,112 bytes、G: 110,010,368 bytesのため再走しない。

## 2026-12-05 R-21 primer melting temperature

### 変更前スコープ

Q21のSnapGene Viewer相当の基本指標、R-21のprimer Tmを根拠とする。AC-01/03の`.dna`・プラスミド配列観察に関連し、現行SnapGeneの式・機能境界V-01と配列計算定義V-07は継続扱い。SequencesでDNA範囲を選択し、PropertiesのScopeをSelected rangeにしてPrimer Tmを計算する。入力は選択塩基、Na+濃度（mM）、primer濃度（nM）、出力は推定温度（°C）・長さ・計算条件。初期値は公式SnapGeneのPCR primer前提50 mM Na+、0.25 µMに合わせるが、実装はBiopythonの`Tm_NN`でありSnapGeneの算法一致とは主張しない。

正常例は`ATGCGTACGTTAGCTAGCTAGG`、50 mM Na+、250 nM primerでBiopythonの最近接塩基対モデルを再現すること。境界は2–200 nt、ACGTのみ、有限正値の条件とし、配列中の曖昧塩基・長さ外・無効濃度を拒否する。選択塩基全体を完全にアニーリングする区間とみなし、ミスマッチ、5′非結合tail、loop、ヘアピン/二次構造はモデル化しない。SnapGeneが最近接塩基対法、50 mM Na+、0.25 µM PCR primerを示す出典は[公式Tm説明](https://support.snapgene.com/hc/en-us/articles/10242720294036-How-does-SnapGene-estimate-oligonucleotide-primer-melting-temperatures-Tm)、Biopython引数の濃度単位と最近接塩基対APIは[公式API](https://biopython.org/docs/dev/api/Bio.SeqUtils.MeltingTemp.html)。

### 実装結果・評価

DNA PropertiesにSelected rangeを追加し、該当範囲が選ばれた時だけPrimer Tm estimateを表示する。1-based start/endをDesktop bridgeが対象DNAへ照合し、結果に長さ・Na+・primer濃度を返す。固定既定値だけの出力ではなくNa+とprimer濃度を利用者が指定できる。プロダクト表示は英語。

2026-12-05の`tests/test_properties.py`、`tests/test_desktop_windows.py`は16件が1.90秒で成功。22 nt例は57.7215789707 °C。条件変更でTmが変わり、不正配列・長さ外・非正値/非有限/範囲外条件は拒否。bridgeテストは1-based 3–24の選択が22 ntだけを計算し、範囲外・逆転・bool座標を拒否することを確認した。JavaScript構文検査と`git diff --check`も成功。

実GUIで範囲選択→Selected range→Tm計算を操作した証拠、`.dna`に既存primer annotationがある実データ照合、SnapGene現行Viewerとの数値差分、PCR bufferのMg/dNTP条件を含む独立実験照合は未実施。これは最近接塩基対による局所Tm推定であり、primer design、最適annealing温度、SnapGene算法の再実装とは扱わない。AC-01/03、V-01/07は未合格のまま。GUI基盤はComputer Useのkernel assets path errorで起動できず、直近のC/G空きは115,834,880/110,010,368 bytes。

### 次のsource GUI再走（変更前スコープ）

入力は既存の合成例`sequences.csv`と`coordinate-example.gb`だけ。SequencesでExample AのPeptideを開きpH 5の電荷表示を照合し、Example plasmidで1-based塩基3–11を選び、Properties scopeをSelected rangeとしてTmを計算する。正常例はAA `MA`、DNA 3–11 nt、50 mM Na+、250 nM primerであり、Python側の同じBiopython関数と画面値を照合する。Projectを閉じて新しいsourceプロセスで再開し、選択範囲とpH設定を照合する。JSON、画面PNGを`docs/evidence/windows/priority-two/r21-properties-20261205/source/`へ保持し、HTTP外部通信がないことも検査する。これは合成データのsource GUI検証であり、AC-01、AC-03、AC-17、V-01、V-07全体の合格や配布版の検証とはしない。大規模負荷、AC-23、研究者本人、複数モニター/DPIは試験しない。

## 2026-12-05 R-21 pH・Tm source GUI再走

### 実測・画面照合

`tests/r21_properties_replay.py`を追加し、既存の`tests/desktop_replay.py`経由で実際のWebView2ウィンドウを操作した。2回のsourceプロセス起動（WebView2 158.0.4370.45）でページエラーはなく、外部HTTP要求は0件。Example Aの`MA`でpH 5を確定すると電荷は`0.02 e`となり、Python側の同じBiopython計算を小数第2位で再現した。Example plasmidの1-based範囲3–11（`AACCCGCCA`、9 nt）では、50 mM Na+・250 nM primerのTmは`35.31 °C`でPython側と一致した。Projectを閉じて新しいプロセスで再開し、DNA選択範囲とpH 5設定を復元した。JSONと全画面・値拡大のPNGを`docs/evidence/windows/priority-two/r21-properties-20261205/source/`に保存し、表示値を目視照合した。

このGUI証拠は合成配列を使ったsource版の操作・保存・再開に限る。研究用`.dna`の取込、既存primer annotationとの照合、SnapGene現行Viewerとの数値一致、独立PCR条件の実験検証、配布exeでの再走はしていない。よってAC-01/03の実データ受入、AC-17全体、V-01/07の合格証拠には算入せず、未合格のままとする。

### 要求・証拠索引への追記（変更前スコープ）

索引にはQ21/R-21の計算表示、AC-17の選択・pH状態再開、V-07の計算器連携、V-11のsource WebView起動証拠を追加する。正常例、操作、入力、表示値は直前のGUI実測のとおり。これは対象操作の部分証拠であり、AC-01/03の`.dna`・全プラスミド/コドン経路、AC-17全体、V-01のViewer対照、V-07の独立科学検証、V-11の性能・配布・分離窓は合格にしない。索引で対象IDと証拠リンクを更新し、判定状態は部分/未確認のまま保つ。

### 検証生成物と空き容量

再走用DBとWebView2プロファイルは`TemporaryDirectory`を用い、両プロセス終了後に自動削除された。実行後、`antibody-insight-r21-gui-*`と`antibody-insight-webview-replay-*`の残留はなかった。今回の再走は`-B`で起動し、pytestを実行していない。既存のpytest関連残量は、`%TEMP%\pytest-of-yukis`が18ファイル・1,351,680 bytes、`.pytest_cache`が4ファイル・1,069 bytes、`tests/__pycache__`が10ファイル・193,800 bytes。以前の再帰削除は自動レビューで拒否されており、これら既存物は削除・迂回操作をしていない。再走後の実測空き容量はC: 104,009,728 bytes、G: 98,807,808 bytes。証拠PNG・開発記録の追加分は合計239,662 bytes。

## 2026-12-05 R-21 実SnapGeneバイナリ上のTm GUI照合（変更前スコープ）

Q21/R-21のプライマーTm、AC-01のSnapGene `.dna`取り込み、V-01/07/11の機能境界・計算・source GUIに対し、既存のBiopython 1.88公開`sample-d.dna`（SHA-256 `9f2b69c06c2a49f23bd41d02672fbd4ee037ce8b575e754be79bac9834130fa3`）をimport dialog経由で取り込み、注釈付きFeatureA内の1-based範囲50–71を選択してTmを表示する。期待配列は`CATAGCTGCTGGAAGCTAACGA`、50 mM Na+・250 nM primerでPython参照値58.4148556928 °C。正常例は選択・注釈・source bytes/hash保持とGUI値の一致。長さ・塩基・条件の境界は既存`test_properties.py`の単体検査を参照する。公開parser fixtureは研究抗体・実験配列ではないため、AC-01/03全体、SnapGene Viewer数値対照、独立PCR妥当性の合格にはしない。ローカルsource版だけを使い、実験値を作らず、再走JSON/PNGを別の優先②証拠フォルダーに出力する。

## 2026-12-05 R-21 実SnapGeneバイナリTm実GUI再走

### 実測結果

`tests/public_snapgene.py`を拡張し、Biopython 1.88公開`sample-d.dna`をアプリのimport dialogから読み込んだ。原本SHA-256は`9f2b69c06c2a49f23bd41d02672fbd4ee037ce8b575e754be79bac9834130fa3`、1,000 nt・linear。FeatureA promoter（50–150、forward）内の50–71（`CATAGCTGCTGGAAGCTAACGA`、22 nt）を選び、50 mM Na+・250 nM primerで画面Tm`58.41 °C`をBiopython参照値58.4148556928 °Cと照合した。source bytesとhashが取り込みProject内に保持され、別sourceプロセス再開後も範囲50–71を復元し、Tmを再計算して同じ表示値となった。WebView2 158.0.4370.45、JavaScript例外0、外部HTTP要求0。全画面と値切り出しPNG、集約JSONを`docs/evidence/windows/priority-two/r21-properties-20261205/public-dna/`へ保存し、目視確認した。

### 判定と制約

これは実SnapGeneバイナリ形式のsource GUI操作確認だが、入力はライブラリの公開parser fixtureで、研究者の抗体plasmidや実験データではない。Excel入力も独立に入力した長さ1,000 ntで、assayではない。よってAC-01の研究実務受入全体、AC-03の全プラスミドからコドンへの粒度往復、V-01の現行SnapGene Viewerとの数値/機能対照、V-02の書き出し互換、V-07の独立科学検証、配布exe受入を合格にしない。Tm計算は選択配列を完全アニーリング領域と仮定したBiopythonモデルであり、SnapGeneの値と同一とは主張しない。

一時Projectと分離WebView2プロファイルはrun終了時に削除され、今回のprefixのTemp残留は0件。今回も`-B`で実行し、pytest cache/bytecodeを生成していない。終了直後のC:空き104,853,504 bytes、G:99,610,624 bytes。既存pytest関連残量と削除阻害は上の記録のまま。

## 2026-12-05 R-21 Tm最近接塩基対parameter table見直し（変更前スコープ）

Q21/R-21のTm計算とAC-01/03の`.dna`範囲利用を、V-01/07の科学計算定義に沿って狭く見直す。公式SnapGene資料は最近接塩基対の「up-to-date parameters」とSantaLucia & Hicks 2004を引用し、Biopython 1.88公式APIはDNA_NN4を同論文のparameter tableと明記するため、完全一致DNA duplexの近似にDNA_NN4を明示指定するのが最も根拠に近いと推論する。これはSnapGene内部の完全再現ではない。同資料が記すprimer binding-site dynamic programming、mismatch/dangling-end/loop対応は実装対象にせず、現在の完全対合選択範囲モデルとsalt correction 5を明示する。

入力・操作は公開sample-d.dnaの1-based 50–71 ntをGUI選択し、50 mM Na+・250 nMで再計算する。正常例はDNA_NN4参照値58.34469592099572 °C、既存DNA_NN3との差を記録する。別の22 nt単体例は57.65387878362111 °Cを期待し、無効配列・2–200 nt・濃度境界の既存検査を維持する。API値・UI説明・expected test値を一緒に更新し、実GUIを再走する。Viewer非搭載のため現行Viewerとの実数値照合はできず、V-01とR-21の逐項一致は未合格のままにする。出典: [SnapGene公式Tm説明](https://support.snapgene.com/hc/en-us/articles/10242720294036-How-does-SnapGene-estimate-oligonucleotide-primer-melting-temperatures-Tm)、[Biopython 1.88公式API](https://biopython.org/docs/1.88/api/Bio.SeqUtils.MeltingTemp.html)。

## 2026-12-05 R-21 Tm parameter table更新・再検証結果

### モデル選択

現行SnapGeneの[公式Tm説明](https://support.snapgene.com/hc/en-us/articles/10242720294036-How-does-SnapGene-estimate-oligonucleotide-primer-melting-temperatures-Tm)は最近接塩基対法と50 mM Na+/0.25 µM PCR primerを示し、SantaLucia & Hicks 2004を参照している。[Biopython 1.88公式API](https://biopython.org/docs/1.88/api/Bio.SeqUtils.MeltingTemp.html)ではDNA_NN4が同2004年のparameter tableと明記されるため、完全対合範囲の近似にはDNA_NN4を選んだ。これは文献参照からの推論であり、SnapGene内部の式・自由エネルギーparameter set・数値を同一と確認したものではない。Biopython salt correction 5（SantaLucia 1998）は継続し、同記事に記載のないsalt補正式まで一致すると主張しない。SnapGene側のprimer-template最適結合探索、mismatch、dangling end、loopは未実装。UIに採用tableと対象外モデルを英語で明示した。

### 実測・限界

`properties.py`で`DNA_NN4`を明示し、単体/bridgeの期待値を更新。`test_properties.py`と`test_desktop_windows.py`は16件が2.42秒で成功。22 nt単体例は57.6538787836 °C。公開`.dna`の50–71範囲は58.3446959210 °C（GUI表示58.34）、合成9 nt範囲は35.0578843785 °C（GUI表示35.06）。直前のDNA_NN3値との差は各例で-0.068、-0.070、-0.255 °C。両GUI再走のWebView2は158.0.4370.45、JavaScript例外0、外部HTTP要求0。再開後も範囲・pH 5状態が復元され、再計算値も一致。画像とJSONは同じsource/public-dnaフォルダーへ再保存して目視確認した。node --check、Python AST、`git diff --check`成功。

この機能変更はsource版のみ。SnapGene Viewerは端末の登録アプリ・コマンド一覧に見つからず、現行Viewer実数値との対照は未実施。現行ソースからの配布版再ビルド/GUIも未実施で、C:空き約97.3 MiB、G:約92.4 MiBを確認したため今回開始しない。研究試料の実験Tmは未照合。

## 2026-12-05 C:空き容量と検証生成物の再監査

### 測定

C:空きは監査中に約68.9–73.6 MB（約66–70 MiB）の範囲で変動した。現行作業ツリー内の大きな領域は`tmp/` 146.9 MiB（993 files）、`docs/evidence/` 178.2 MiB（1,898 files）、`dist/` 163.3 MiB（1,299 files）、使用中の`.venv/` 309.3 MiB（11,380 files）。これは同一時点のPowerShell再帰集計であり、キャッシュ総量とは区別する。

通常のpytest関連残量は`%TEMP%\pytest-of-yukis` 18 files/1,351,680 bytes、`.pytest_cache` 4 files/1,069 bytes、`tests/__pycache__` 10 files/193,800 bytes。`tmp/`には公開参照TSV、PDF、入力データ、複数回のGUI再生出力が混在し、全体を単純に破棄できる一時キャッシュとは確認できなかった。証拠、現行配布物、稼働中の仮想環境も保持対象とした。

### 対応・残課題

`AGENTS.md`の回帰試験手順は`tests/run_suite.py`を`-B`で起動し、pytest cache providerを無効化して、basetempを`TemporaryDirectory`で終了時に破棄する設定になっている。以後の試験はこの手順を使う。前回の再帰削除は自動レビューで`blocked by policy`となったため、別コマンドやUIによる迂回削除は行わない。今回は既存ファイルを削除しておらず、ディスク圧迫の主因を通常キャッシュとは断定しない。`tmp/`の再生出力と入力データを個別に分類し、安全な保持・整理範囲を決めること、配布再ビルドを実施できる空き容量を確保することが未解決。

## 2026-12-05 Q21 制限酵素認識部位をプラスミドマップで観察（変更前スコープ）

聞き取りQ1・Q21、要求R-21・R-29、受入AC-01・AC-03、技術検証V-01・V-07を対象とする。原回答の引用を除き、確認結果は以下に記す。現行アプリの既存Map/配列選択を拡張し、検索対象酵素を入力して認識位置・鎖方向・Biopythonが定義する切断位置を同じプラスミド上で確認し、認識部位の操作で配列へ移動・範囲選択できるようにする。消化シミュレーションやクローニング設計は追加しない。

正常例は公式InvivoGen pFUSE-CHIg-hG1 TDSの環状4,426 bp配列を照合し、EcoRI 559、EcoRV 567、XhoI 570、NheI 577、PvuII 242、HindIII 246/2819、SgfI 11の認識位置直後の切断境界が資料のラベルと一致すること。BsaIの順方向・逆方向、複数一致、円環原点をまたぐ認識配列も単体検査する。境界例は線状配列端、円環境界、非ACGT IUPAC塩基、未登録酵素、認識部位なしで、曖昧塩基を含む場合は未検出の認識部位があり得ることを示し、完全な否定結果と誤認させない。UI操作は「Mapを開く→酵素名を検索→サイト行を選ぶ→同じ座標範囲をSequencesで確認」とする。Biopython 1.88既存依存を使い、他の入力形式・配列座標を変えない。

試験は小さな単体・bridge回帰と既存Windows回帰手順で実施する。C:空きが直近約54 MBのため配布再ビルドや画像証拠の大量生成は行わない。実GUIでの同一サイト選択と配布版の操作は未確認とし、AC-01/03、R-21、V-01/07は今回のコード実装だけで合格にしない。

### 実装・科学照合・実GUI結果

`antibody_insight/restriction_sites.py`を追加し、既存Biopython 1.88の1,088酵素定義から入力名に一致するものだけを検索する。線状・環状・Topology unknownを分け、逆向き認識配列と原点をまたぐ一致を位置変換する。1-based inclusiveの認識範囲、向き、円環wrap、Biopythonの「3′ fragment先頭」切断座標を返す。曖昧IUPAC記号を含む配列では一致した完全部位のみ表示し、追加部位が見落とされ得る状態を返す。

既存`desktop.py`のsession/component検証を通すbridgeと、Sequencesの既存Mapに英語の酵素名検索・環状/線状サイト目盛り・位置一覧を追加した。サイト行を選ぶと範囲内の塩基を選択し、原点をまたぐ範囲は偽の連続選択にせず開始位置だけを選ぶ。検索名は候補ごとの既存view stateへ保存し、結果は実配列から再計算する。Biopythonが報告する第一の3′ fragment境界を表示し、切断消化・フラグメント予測は行わない。初回GUI再走で検索件数が更新されても選択肢が空のままになるUI同期欠陥を検出し、検索応答後の結果revisionを更新して修正した。

[公式InvivoGen pFUSE-CHIg-hG1 TDS](https://www.invivogen.com/sites/default/files/invivogen/products/files/pfuse_chig_hg1_tds.pdf)の4,426 bp円環配列を一時GenBank入力にし、製品資料上の切断境界と照合した。EcoRIの認識559–564/cut after 559、EcoRV 565–570/567、XhoI 570–575/570、NheI 577–582/577、PvuII 240–245/242、HindIII 246–251/246および2819–2824/2819、SgfI 7–14/11で一致した。Biopython公式[Restriction cookbook](https://biopython.org/DIST/docs/cookbook/Restriction.html)にある検索位置の意味（3′ fragment先頭）に従い、UIでcut-after位置へ変換した。これはvector配列上のサイト照合であり、全抗体pDNA・配列注釈の検証ではない。

`tests/test_restriction_sites.py`はEcoRI 1-based位置、BsaI forward/reverseと複数一致、線状/円環境界、曖昧記号、未知酵素・不正入力を検査し、`test_desktop_windows.py`でDNA component bridgeを照合した。全309件の回帰試験は`.venv\Scripts\python.exe -B tests\run_suite.py`で24.19秒・309 passed。Python AST、`node --check`、`git diff --check`も成功。4,426 bp配列の初回検索は約459.6 ms（定義読み込みを含む）、同一プロセス再検索は10回中央値0.966 ms、最大1.352 ms。

`tests/restriction_site_replay.py`でWebView2 158.0.4370.45のsource GUIを円環pFUSE・線状46 bp境界例・原点をまたぐ円環8 bp例について実操作した。酵素検索、未知酵素の検証エラー、サイト選択から塩基位置/範囲への移動、map表示、別sourceプロセス再開後の検索条件と選択復元を確認した。各ケースのページ例外0、外部HTTP要求0。検証対象は[円環pFUSE再走](docs/evidence/windows/priority-two/r21-restriction-20261205/source/summary.json)、[線状GUI再走](docs/evidence/windows/priority-two/r21-restriction-20261205/linear/summary.json)、[円環wrap再走](docs/evidence/windows/priority-two/r21-restriction-20261205/circular-wrap/summary.json)と各画面PNG。未知酵素を意図的に送った際、sourceコンソールにはbridgeのValueError stack traceが出たが、GUIにはエラーメッセージが出て古い候補サイトは無効になり、再検索が通ることを確認した。

### 判定・未確認

Q1/Q21/R-21とAC-03を部分補強する。Map上の選択から認識部位の6塩基へ移るが、全長から抗体CDS/個々のコドン・翻訳領域までの連続往復はこのデータで確認していない。入力は公式TDSからの配列転記であり、研究者の`.dna`、Excel、完全な抗体pDNAではないためAC-01/03を合格にしない。V-07は既存Biopythonモデルと独立TDSラベルの座標照合部分のみ。SnapGene Viewerの現行版との機能境界・数値一致は比較できておらずV-01未確認、R-21全体も未完了。配布exeからの画面再走も未実施。

### C:一時領域の状態

新しいpytest実行はcache provider/bytecodeを無効化し、実GUI再走はProject・隔離WebView2 profileを`TemporaryDirectory`で終了時に破棄した。再走後に対応する`antibody-insight-*`一時ディレクトリの残留はなく、C:空きは54,222,848 bytesだった。一方、以前からある`%TEMP%\pytest-of-yukis` 18 files/1,351,680 bytes、`.pytest_cache` 4 files/1,069 bytes、`tests/__pycache__` 10 files/193,800 bytesは残っている。現行測定の`tmp/`は154,349,211 bytes、`docs/evidence/`は187,125,482 bytes、`dist/`は171,263,850 bytes、`.venv/`は324,317,215 bytes。`tmp/`には入力・公開資料・過去の再走出力が混在し、証拠・配布物・使用中venvも保持する。前回自動レビューで再帰削除がblocked by policyだったため、今回も既存ファイルを削除せず迂回もしなかった。よって新規検証の一時領域は自動清掃できたが、以前からあるキャッシュ/証拠の手動整理と再ビルド可能な空き容量確保は未解決。今回distは再ビルドしていない。

## 2026-12-05 Q1/Q21 AC-03 円環原点をまたぐCDSコドン対応（変更前スコープ）

対象はQ1/Q21、R-21、AC-03、V-09。既存検査は線状CDS、reverse strand、イントロン接合、codon_startを扱うが、環状プラスミドの原点をまたぐCDSと、その境界を一つのコドンがまたぐケースのGUI再開証拠がない。現在のimports.read_feature・codon_positions・coding_range_contextのままで正しい対応を返すかを先に確認し、失敗した場合だけ必要最小限を修正する。

正常例は15 bpの合成円環GGCTAAATTCTAAATとCDS join(14..15,1..13)で、翻訳MAKF、第1コドンATGの元DNA座標は翻訳順に[14,15,1]。DNA位置1または14から同じ第1残基へ移り、対応塩基の根拠と翻訳を表示し、source codonへ戻れることを期待する。範囲14–15または1–1はコドンの選択部分として扱い、原点をまたぐ偽の連続DNA範囲は作らない。入力・出力は小さなGenBank/FASTAとそのCDS座標、正常/境界例は円環joinとcodon-splitである。

実GUIはDNAを選ぶ→コドン同定→同一候補の翻訳配列へ移る→source codonへ戻る→Projectを別プロセスで再開し対象と座標を照合する。合成配列のみで実験的・抗体配列の証拠ではないためAC-03全体を合格にはせず、全プラスミドから構造残基までの実データ往復とも区別する。画面表示に欠けがあれば現物を確認してから対応範囲を決める。

### 実装・検証結果

`imports.read_feature`、`codon_positions`、`coding_range_context`の既存処理は期待する翻訳順・元座標を返したため、製品コードは変更せず、GenBank/FASTA合成fixtureと境界回帰試験だけを追加した。全回帰310件は`.venv\Scripts\python.exe -B tests\run_suite.py`で24.72秒・310 passed。GUI再走`tests/circular_cds_replay.py`はsourceプロセスと新プロセス再開の両方でpass、WebView2 158.0.4370.45、ページ例外0。Translation rowが画面表示されること、`Translation 1 · M · ATG · DNA 14, 15, 1`、元塩基1/14/15の強調、同じ候補の翻訳配列への移動・復帰、新プロセス再開後の位置1・候補・コドン対応を照合した。

[集約JSON](docs/evidence/windows/priority-two/circular-cds-wrap-20261205/summary.json)、[コドン画面](docs/evidence/windows/priority-two/circular-cds-wrap-20261205/origin-wrapping-codon.png)、[再開後画面](docs/evidence/windows/priority-two/circular-cds-wrap-20261205/origin-wrapping-after-reopen.png)。15 bpの合成例のみであり、実プラスミド・抗体構築物、全プラスミドからの連続ズーム、構造座標までの往復は検証していない。したがってQ1/Q21・R-21・AC-03・V-09を部分証拠として追記し、要求全体は未合格のままとする。

### C:生成物と残容量

再走後のC:空きは41,873,408 bytes。新規GUIの`TemporaryDirectory`は0件残留。既存pytest関連領域は`%TEMP%\pytest-of-yukis` 18 files/1,351,680 bytes、`.pytest_cache` 4 files/1,069 bytes、`tests/__pycache__` 10 files/193,800 bytesで、合計1,546,549 bytes。今回これら3箇所に限定した削除を試したが、自動審査が`blocked by policy`として実行前に拒否したため、いずれも削除されていない。別コマンド・UIで迂回していない。これらのキャッシュ容量だけでは現在の空き不足全体を説明できない。`tmp/`は入力と過去の再走出力が混在し、証拠・dist・使用中venvにも未整理生成物と保持すべき成果が混在するため、勝手に一括削除しない。C:空き確保は未解決。

## 2026-12-05 Q3/Q5/Q7 AC-06 公開成熟ペアの測定値→配列差→構造→Plot 往復（変更前スコープ）

対象はQ3/Q5/Q7、R-08/R-09/R-17/R-18/R-25/R-27、AC-06/AC-17、V-09/V-17。既存のC098/C099例は配列・7N3G/7N3H実験構造・F27I_HC位置往復を実GUIで確認済みだがassay値は含まない。公表Figure 2AのWT(B) pseudovirus neutralization IC50を、配列/構造と同じProjectに保持した場合、Plotで候補差を表示し、C099のCDRH1差異から構造上の対応残基を観察し、保存・再開後に同じ対象と値へ戻れるかを確認する。製品コードの変更は、既存Project/import/plot/structure経路に欠陥を実測した場合に限る。

入力は`public-maturation-pair.csv`、`public-maturation-neutralization.csv`、7N3G/7N3H mmCIF、実装UI。正常例はC098 1,551 ng/mL、C099 27 ng/mLのWT(B) IC50と、C099 Heavy sequence position 27 Ile/IMGT 28 CDR1/7N3H author H:27からC098 position 27 Phe/7N3G H:27への参照往復。測定値はStanford CoV-RDBがMuecksch et al. Figure 2Aに対応付けて掲載する値で、論文Figure 2AはHIV-1 pseudotype assay・HT1080/ACE2cl.14・2 independent experimentsの平均を示す。2件の平均値を`Reference measured`/`Mean`/n=2として記録し、未報告の誤差・replicate個別値・時点・replicate setを補作しない。今回の正常例は同一条件の2候補と、構造上未観測の残基を扱う。条件不一致や測定欠損の表示はこの再走の検証範囲外とする。C099の7つの重鎖差異全体を単独F27I変異の因果効果と主張しない。

### 実装・検証結果

`examples/public-maturation-neutralization.csv`を追加し、取り込み後の保存レコードにも条件、出典、`Reference measured`、平均、n=2、未報告の誤差・日時・replicate setが空であることを確認する単体試験を追加した。既存のProject、Plot、配列・構造経路に欠陥は再現しなかったため製品コードは変更していない。`.venv\Scripts\python.exe -B -m pytest -p no:cacheprovider -q tests/test_public_maturation_data.py`は1 passed。試験実行器を使わないこの一回の直接実行ではpytestの一時ルートを指定しなかった。以後の試験は一時領域を終了時に破棄する`.venv\Scripts\python.exe -B tests/run_suite.py ...`を使う。

`tests/public_maturation_reference_replay.py`を更新し、Plotで2値・単位・候補数を照合してC099の点をクリック、選択候補の配列差と7N3Hを確認、C098/7N3Gの対応残基へ移動して戻り、別プロセスで再開して同じ系列と値に戻る経路を追加した。ソースGUIと再開GUIの両方がpass、WebView2 158.0.4370.45、ページ例外0。保存後の値はC098 1,551、C099 27 ng/mL。画面目視でも候補表の値、C099選択、IMGT 28/CDR1/sequence 27、C098 referenceとC099 variantの識別、再開後のPlotを照合した。

[再走JSON](docs/evidence/windows/priority-two/ac06-c098-c099-20261205/workflow.json)、[PlotからC099を選択](docs/evidence/windows/priority-two/ac06-c098-c099-20261205/source/neutralization-plot-selected-c099.png)、[配列差](docs/evidence/windows/priority-two/ac06-c098-c099-20261205/source/aligned-f27i.png)、[再開後のC098参照構造](docs/evidence/windows/priority-two/ac06-c098-c099-20261205/source/reopened-c098-reference-7n3g.png)、[再開後C099へ戻ったPlot](docs/evidence/windows/priority-two/ac06-c098-c099-20261205/source/neutralization-plot-after-reopen.png)。

Q5/R-08/R-27、R-17、R-25、AC-06/AC-17、V-09/V-17の部分証拠に限定する。R-08の双方向連動、R-15の一覧操作全体、AC-06の構成された単一変異と野生型の正確な受入、AC-17のレイアウト・ノート復元、V-09/17全体は未確認。試験したC098/C099は自然成熟ペアで、7つの重鎖差異があり、F27I単独の因果効果を表さない。raw curve・個別replicate・誤差値も未取得。配布exeからの再走は未実施。

### C:生成物とキャッシュ

GUI再走のProjectと一時WebView2 profileは`TemporaryDirectory`終了時に消え、対応する`antibody-insight-maturation-pair-*`は残らなかった。証拠フォルダは11ファイル/3,296,029 bytes（10 PNGとJSON）。次回以降の再走は受入根拠に必要な4 PNGだけ生成するようスクリプトを絞った。この回で生成した重複6 PNGの削除を試したが自動審査に`blocked by policy`で拒否され、1枚も削除されなかった。迂回していない。

既存のpytest領域は`%TEMP%\pytest-of-yukis` 18 files/1,351,680 bytes、`.pytest_cache` 4 files/1,069 bytes、`tests/__pycache__` 10 files/193,800 bytes。前回これらの削除も自動審査に拒否されており、今回も削除していない。合計1,546,549 bytes。C:空きは最初の観測33,898,496 bytes、GUI再走直後29,855,744 bytes、直近測定22,347,776 bytes。GUI再走後も空きが減った原因をこの試験だけに特定できない。既存キャッシュの削除と空き容量回復は未解決。研究成果・直接の受入証拠は保持する。

## 2026-12-05 Q3/Q5/Q7 Results CSV・Plot PNGの保存と再開後照合（続き）

対象はQ3/Q5/Q7、R-17/R-34、AC-06/AC-17/AC-24、V-09/V-17の部分確認。前回の公開成熟ペア再走はProject内の値とPlot・配列・構造の往復を確認したが、このペアでネイティブ保存ダイアログからResults CSVとPlot PNGを実際に保存し、別プロセス再開後のCSVと照合していなかった。製品コードの変更は対象にしない。入力はC098/C099の公表IC50平均値、既存のFab配列、7N3G/7N3H実験構造、現行GUI。正常例は1551/27 ng/mL、同じ条件・出典・Wild Type (B)・Mean・n=2を保持し、誤差・個別replicate・時点・replicate setは空欄のまま出力すること。境界例は観測レコードとReported summaryの二種類が混在するCSV、および構造で未観測の残基であり、欠測座標や未報告値を補作しない。

操作はPlotでC099を選ぶ→Results CSVを保存→配列差と7N3G参照構造を観察→同じProjectを別プロセスで再開→C099へ戻る→Results CSV、Plot PNG、配列比較SVG、構造PNGを保存した。CSVは再開前後ともUTF-8 BOM付き2,112 bytes、SHA-256 `a3bc8c0c3c2251b75fb1187c289178b11a7be5d42760f671e98c4b76619ae7d0`で完全一致し、Observation 2行とReported Summary 2行に候補ID、値、ng/mL、測定区分、条件、出典、n、空欄の誤差・時点・replicate情報を照合した。入力CSVのsource rowは1/2で、ファイルSHA-256も保持された。再開後にGUIから保存したPlot PNGは132,101 bytes、1920×1200、SHA-256 `50bf66beaeae4e2cf3b3b74d02cae61d6f342697479424f4bbffbb9170a8bd75`。Sequence SVGは13,793 bytes、viewBox `0 0 1080 406`、SHA-256 `e3cdbc0eb9222985855ac2f70dfd352ad9afd65997bc65f1a648329a9b1cffb1`。C099 query position 27、候補ラベル、保存列の配列文字が現在の表示アラインメントと一致した。Structure PNGは1,113,859 bytes、1598×734、SHA-256 `0634f4a8efdadbfa7a69b5f682657548c4c8e25b26736c3acb84673f430f784d`。source/restart GUIは両方pass、WebView2 158.0.4370.45、ページ例外0。4ペイン画面も目視し、候補名、選択状態、IC50値/単位、IMGT 28/CDR1/sequence 27、7N3G参照と7N3H候補、再開後のPlot/Structureを確認した。

[再走JSON](docs/evidence/windows/priority-two/ac06-c098-c099-20261205/workflow.json)、[Plot上のC099選択](docs/evidence/windows/priority-two/ac06-c098-c099-20261205/source/neutralization-plot-selected-c099.png)、[F27I配列差](docs/evidence/windows/priority-two/ac06-c098-c099-20261205/source/aligned-f27i.png)、[再開後の参照構造](docs/evidence/windows/priority-two/ac06-c098-c099-20261205/source/reopened-c098-reference-7n3g.png)、[再開後C099のPlot/Structure](docs/evidence/windows/priority-two/ac06-c098-c099-20261205/source/neutralization-plot-after-reopen.png)。R-34/AC-24は同じProjectのResults CSV、sequence SVG、structure PNG、Plot PNGを保存・照合した部分確認であり、全入力形式/出力形式・全研究資料再利用は未合格。AC-17は測定系列・候補選択・reference contextの一部のみで、layout/notes、全状態と配布版は未確認。AC-23等の除外範囲を拡大していない。

### この再走の一時領域とClean

Project、隔離WebView2 profile、CSV/PNG/SVG一時出力は`TemporaryDirectory`で自動破棄し、`antibody-insight-maturation-*`残留は見つからなかった。初回の再走後C:空きは17,891,328 bytes、追加3形式のGUI再走後は13,266,944 bytes。既知のpytest cache/bytecode（計1,546,549 bytes）と過去再走の余分な6 PNG（約2,011,684 bytes）に限定して前回削除を試みたが、自動レビューが`blocked by policy`として実行前に拒否した。いずれも残存し、別経路で削除していない。通常のpytest cacheだけではC:の空き不足全体を説明できず、空き容量問題は未解決。

### 2026-12-05 Temp検証生成物の再監査

`%TEMP%`のAntibody Insight関連5ディレクトリは合計117,762,328 bytes（`gdpa1-evidence` 82,565,310、`gdpa1-public-data` 24,892,930、`snaggr-sap-records-final` 5,037,148、`bevacizumab-sap-final4` 1,633,148、`ac08-freesasa-verify` 3,633,792）。各ディレクトリの過去の開発記録には、配列を含むGUI証拠・公開構造原本・ライセンス制約のため端末内だけで保持すると記録されている。`gdpa1-evidence`内で`docs/evidence/`に同名・同サイズ・同SHA-256のファイルがあるものは123件/21,257,666 bytes、残り440ファイルは同じ条件で一致する保存先が見つからなかった。完全一致分だけの削除を試みたが、自動レビューが`blocked by policy`として実行前に拒否したため、対象はすべて残存する。固有データの削除や別経路での迂回は行っていない。C:空きは監査後5,062,656 bytes。Tempの既存証拠と製品再ビルド可能な空き容量の問題は未解決。

### 2026-12-05 C:容量・一時領域再確認

対象はQ3/Q5/Q7、R-17/R-34、AC-17/AC-24、V-09/V-17の部分証拠と検証一時データの保全。操作は固定ドライブの空き容量と、対象5ディレクトリのファイル数・合計サイズを読み取り確認すること。入力は現行ローカル作業領域と%TEMP%\antibody-insight-*、出力はこの記録と次の検証可否。正常境界はSHA-256まで一致する既存証拠複製だけを整理候補として扱い、保存先が一致しない構造・研究資料は維持する。

2026-12-05 15:41:45 +09:00 の実測でC:空きは2854912 bytes。対象5ディレクトリは114128536 bytes（antibody-insight-gdpa1-evidence 82565310 bytes、antibody-insight-gdpa1-public-data 24892930 bytes、antibody-insight-snaggr-sap-records-final-20261203 5037148 bytes、antibody-insight-bevacizumab-sap-final4-20261203 1633148 bytes、antibody-insight-ac08-freesasa-verify-20261203 0 bytes）。gdpa1-evidence内の完全一致複製は123 files/21,257,666 bytes、未照合は440 files。完全一致複製の削除は前回の試行で自動レビューに拒否されており、本確認では削除を再試行していない。試験キャッシュを残さない既存	ests/run_suite.py設定を確認したが、再ビルドや実GUI再走は空き容量不足のため未実施。R-34のFASTA出力経路は既存実装と以前のGUI再走証拠を確認できる一方、AC-17/AC-24は全要求ではなく部分確認に留まる。
15:42:15 +09:00の追測でC:空きは2,543,616 bytesだった。15:41:45の実測から30秒で310,272 bytes減少したが、発生元は特定していない。
### 2026-12-05 Q3/Q5/Q7 AC-17 公開実データ再開カバレッジ拡張

対象はQ3/Q5/Q7/Q17/Q34、R-09/R-17/R-34、AC-17/AC-24、V-09/V-11/V-17。既存`public_maturation_reference_replay.py`はC098/C099の測定値、候補・残基選択、参照構造、CSV/画像出力を新プロセス後に確認するが、同じ公開データで研究ノートと4ペインレイアウトの復元は確認していない。`workspace_replay.py`の合成データ再開にはその2項目の確認があるため、公開測定ペア側にも保存操作を追加する。

操作はC098/C099測定ペアを通常の4ペインで観察し、Project noteを保存、Structuresを最大化してProjectを閉じ、新プロセスでC098の7N3G参照表示・Plot値・位置27・ノート・Structures最大化を確認する。その後ペインを復帰して、既存のCSV/PNG/SVG出力再開照合を続ける。入力は例示の公開測定CSVと7N3G/7N3H mmCIF、出力は既存`ac06-c098-c099-20261205`の再走JSONと再開後スクリーンショット。正常例は1551/27 ng/mLと同じ候補/残基/構造/レイアウト/ノートの復元、境界例は7つの重鎖差がある自然成熟ペアであり、F27I単独の因果効果と主張しないこと。C:空きは2026-12-05 15:48時点で1,425,408 bytes。再走と配布ビルドは未実施。スクリプト変更後も、実行されるまではAC-17/AC-24の追加受入証拠に数えない。
更新結果（2026-12-05 15:52:01 +09:00）：	ests/public_maturation_reference_replay.pyに公開ペアのProject note保存、Structures最大化、別プロセス再開後の復元確認を追加し、再開後にペインを復帰して既存のCSV/PNG/SVG照合へ進む順序にした。Python AST parseとgit diff --checkは成功。pytest/GUI/配布版の再走は未実施のため受入証拠は増えていない。コード変更は検証スクリプトのみ。変更前のC:空きは1032192 bytes。
### 2026-12-05 優先度②の小規模回帰結果

`python -B tests/run_suite.py tests/test_project.py tests/test_desktop_windows.py` は20 passed（3.68秒）、`python -B tests/run_suite.py tests/test_public_maturation_data.py tests/test_mature_coordinates.py` は8 passed（0.90秒）。SQLiteのProject保存と複数ペイン状態merge、C098/C099公開測定値の出典・単位・未報告値保持、成熟ペプチド座標の境界fixtureを確認した。いずれもpytest/bytecode cacheを無効にした一時basetempを使用し、実行後の`antibody-insight-pytest-*`は0件。15:57:55 +09:00時点のC:空きは2,560,000 bytes。これは単体・データ照合であり、GUI再開、実データでのレイアウト/ノート、配布版の検証証拠には数えない。
### 2026-12-05 Computer UseによるCleanの実行可否

ユーザーは`%TEMP%\antibody-insight-gdpa1-evidence`内の完全一致複製123 files/21,257,666 bytesの削除を明示承認し、未照合440 filesと他の研究資料は対象外とした。Computer Use skillの手順・削除確認規則を読み、確認を得た後にnode_replと専用CUAの初期化を試したが、両方とも「failed to write kernel assets: 指定されたパスが見つかりません」でUI state取得前に失敗した。CUA reset後の再試行も同じ結果で、Explorer操作・削除は一切実行されていない。C:空きは2026-12-05 16:44:27 +09:00に2,719,744 bytes。ユーザー指定のComputer UseでCleanする経路は未完了。ツールが復旧したら同じ承認範囲だけをExplorerで処理し、対象0件と空き容量を確認する。

## 2026-12-06 保存・再開の確認と検証出力の抑制

Q5・Q8・Q17・Q34、R-09・R-34、AC-17・AC-24、V-11・V-12・V-17。入力は既存の合成Projectと公開測定例、操作は保存、別プロセスでの再開、出力の照合。成功した定例再走はJSON、明示的に証拠を採取する場合は必要なスクリーンショット、画面取得後に失敗した場合は診断画像1枚を保存する。空き容量不足の場合はGUI起動・ビルド前に停止する。正常例は再開結果を維持して生成物を抑えること、境界例は画像取得前の失敗と、元のエラーを覆わずに診断を試みること。製品のデータ・画像出力仕様は従来どおり。着手時のC:空きは5,038,886,912 bytes。

回帰は311件成功（27.87秒）。合成GUIの定例再走は開始・再開とも成功し、出力は `desktop.json` 1件（1,942 bytes）。空き容量ゼロで処理を拒否すること、画像取得エラーが元の検証例外を置き換えないことを模擬入力で確認した。

公開Projectの再走は画面操作によるノートと最大化状態の保存をSQLiteに反映した後、ソース版と再生成した配布EXEの両方で新プロセスを開いた。両版でStructuresの最大化、ノートの全文、参照構造の鎖と残基、4ペインへの復帰、測定値1551/27 ng/mLを照合した。Results CSV（各2,112 bytes）は各版の再開前後で完全一致し、Sequence SVG、Structure PNG、Plot PNGもGUIのファイル出力から検査した。WebView2 158.0.4370.45、ページ例外0。証拠を指定して保存した [再走JSON](docs/evidence/windows/priority-two/ac17-public-restart-20261206/workflow.json) と画像8枚の計は3,398,508 bytes。再開したソース版の最大化画面と配布版の4ペイン画面を目視した。今回のProjectに限った部分証拠で、全永続化項目、バックアップ復元、全出力形式、全配布回帰は未検証。

配布ZIPは51,109,675 bytes（SHA-256 `bdf550cb9571d8cd493dc85ae566094605e6998a84e59efc960e5c5bea316856`）。ZIPの1,379ファイルは展開済み配布フォルダとハッシュが一致し、英語UIの17ファイル、README、ライセンス文書はソースと一致した。実GUIの起動確認には同じ内容の展開済みEXE（SHA-256 `775a8639000fee08e3c12d90390a232383d9d46467b35d26befdfa15611f91f1`）を使用した。

pytest、隔離WebView2、公開Projectの今回の一時ディレクトリは再走後0件。PyInstallerの中間ファイルは固定の `build/` に1組（47,484,633 bytes）残る。再走後のC:空きは2,319,630,336 bytesで、観測された空きの減少全体はこれらの生成物だけでは説明できない。

## 2026-12-06 Projectのバックアップ・復元と破損入力

Q12・Q34・Q35・Q40、R-09・R-43、AC-17・AC-22、V-11・V-12。既存の英語ガイドで案内する、終了後の `.ais` 単体コピーを検証する。合成Projectに配列、構造原本、測定値、研究ノートを含め、既存の中断復旧とループバック限定GUI検証を通してから通常終了する。バックアップ先から別のフォルダに復元し、元のパスがない状態で再起動する。正常例はSQLite整合性、原本BLOB、選択と表示、測定値・単位とノートの復元。境界例は開いているProjectに対して破損したファイルを選び、表示と保存済みデータを維持すること。検証結果はJSONのみを既定とする。

ソース版・配布EXEともWindowsの通常の閉じる操作で終了コード0を確認した。閉じた77,824 bytesの `.ais` にはジャーナル等の付随ファイルがなく、バックアップ・復元直後の3ファイルでSHA-256が一致した。元のパスを使えなくしてから、日本語名を含む別フォルダで復元版を起動した。整合性検査、外部キー検査、原本6件の内容ハッシュ、構造1件、ノートと選択状態を照合した。GUIではA鎖の残基10Aと配列位置2、測定値0・12.5 %、ノート全文が復元された。開いている状態で破損した `.ais` をネイティブダイアログから選ぶとエラーが表示され、同じセッション・保存状態で作業を続けられた。

インポート中断では子プロセス終了コード73、部分行0件、再試行で候補2件の追加を確認した。外部アクセスを遮断したWebView再読み込みでも操作でき、ページ起因の外部要求は0件。ページ例外は両版0件。ソース版は意図的な破損入力でSQLite例外のスタックをコンソールへ出した。Python仮想環境の起動プロセスと実ウィンドウ所有プロセスが異なることを初回試行で確認し、一時ディレクトリ内のPIDを使って閉じる操作とファイルダイアログを対象プロセスに固定した。回帰試験311件成功（23.16秒）。

[ソース版の再走JSON](docs/evidence/windows/priority-two/ac22-backup-20261206/source.json)、[配布版の再走JSON](docs/evidence/windows/priority-two/ac22-backup-20261206/package.json)、[配布版の復元後画面](docs/evidence/windows/priority-two/ac22-backup-20261206/restored-local-workspace.png)。今回の証拠は合成Projectの通常終了時バックアップと指定した障害ケースに限る。稼働中バックアップ、全データ型、ライブラリや外部参照の別ファイル、OSやネイティブ層を含む通信は検証範囲外とした。

## 2026-12-06 選択した参照データのバックアップと再登録

Q7・Q8・Q27・Q34、R-09・R-13・R-34、AC-10・AC-17・AC-24、V-12・V-17。Projectは選択した参照版のSHA-256を保持し、データ本体は端末内の参照ライブラリに置く。既存のSourceダイアログから、選択版の原本をローカルファイルに保存できるようにする。入力は公開TAP 2を元にしたテスト用参照パッケージと合成候補値。別の参照ライブラリでProjectを開いて正確な版の再登録を確認する。正常例は出力バイト・SHA-256・分布・値・単位・条件設定の一致、境界例は別版だけが存在する場合と、参照ライブラリ上で原本が変更された場合。版の自動置換とProjectへの参照パッケージ複製を避ける。

Sourceに **Save reference file…** を追加した。読み出したバイトを固定版のSHA-256と照合し、別版の内容や参照ライブラリ内への書き戻しを拒否する。参照が一時的にない状態でノート等を保存しても、既に明示した条件差の設定を保持する。利用者が参照版や計測軸を選び直したときは条件差の許可を解除する。英語READMEに `.ais` と原本を一緒に保管し、復元先で登録する手順を追記した。

ソース版と新しい配布版のWindows GUIで、通常比較、再開、別参照ライブラリへの復元の3段階を確認した。元の版がない間は同梱の別版を選ばず、元のファイルの取り込みを案内した。ノートを編集してから保存原本を再登録すると、同じ版の664件、合成候補の80・90 aa、条件差を含める設定が復元された。出力原本は131,397 bytesで入力と完全一致。SHA-256は `5975066511c5d4bfa62eee29200052bfe46dddc9d4fb04e1b59026cde261652f`。配布版の復元画面を目視し、両版ともページ例外0。回帰312件通過。既存再走の軸表記とテスト版の表示期待値を現行画面に合わせた後に再走した。

定例再走は [ソース版JSON](docs/evidence/windows/priority-two/ac10-reference-restore-20261206/source/reference-replay.json) のみ。配布版は [JSON](docs/evidence/windows/priority-two/ac10-reference-restore-20261206/package/reference-replay.json) と [復元画面1枚](docs/evidence/windows/priority-two/ac10-reference-restore-20261206/package/reference-restored.png) を保存した。検査用ワークブック・Plot出力・Projectを含む一時領域は終了時に破棄した。ZIPは51,110,840 bytes、SHA-256 `e8db72da9ec0012793cd314f3b3e0ea032866a845f1b847095f1ecf223b2751a`。同梱された変更対象のUIとREADMEはソースと同一。終了時のC:空きは2,316,615,680 bytes。この証拠は指定した参照版と比較条件に限り、別保存のLibraryや全種類の参照データは未検証。

## 2026-12-06 Libraryの移動とProject内の由来保存

Q19・Q26・Q27・Q34、R-09・R-12・R-13・R-43、AC-11・AC-17・AC-22、V-09・V-12。入力は注釈付き合成GenBankと既存Project。Library部品をProjectに再利用し、同じ部品を比較した状態で終了する。`.ail` と `.ais` を別のフォルダにコピーし、Libraryが開いていない場合も再利用済み部品と由来が表示されること、対応する `.ail` を開くと比較が戻ることを確認する。境界例は別のLibraryしかない場合と、由来の書き込みが失敗した場合。Project部品と由来を同一トランザクションで保存し、比較状態は部品IDで維持する。

Project再開時にLibraryがないと比較先を空にしていたため、部品IDと比較状態を保持し、対応するLibraryを開くようSequencesに示すように変更した。Libraryを開いた時点で、対象IDが存在する場合に比較を再表示する。Projectへの採用時は、配列・注釈・入力原本と由来行を同一SQLiteトランザクションで登録する。由来保存を拒否するテスト用トリガーでは、部品・由来・入力原本がすべてロールバックされた。

ソース版と再生成したWindows配布版で、15 ntの合成GenBank部品を再利用・比較して通常終了した。`.ail` と `.ais` のバイト一致コピーを、元のパスがない新規プロファイルから開いた。Libraryを開かずにProject側の部品・由来・原本・注釈2件を確認した。同名・同原本でも別IDのLibraryでは比較が戻らず、対応する `.ail` で同じ15列と100%の整列が再表示された。両版ともWebView2 158.0.4370.45、ページ例外0。回帰は313件通過（27.11秒）。初回の証拠画像にLibrary画面が写ったため、再走では表示中のタブを確認してからProject画面を撮影し、配布版を目視した。

[ソース版JSON](docs/evidence/windows/priority-four/library-restore-20261206/source.json)、[配布版JSON](docs/evidence/windows/priority-four/library-restore-20261206/package.json)、[比較復元画面](docs/evidence/windows/priority-four/library-restore-20261206/library-comparison-restored.png)。配布ZIPは51,109,780 bytes、SHA-256 `713ff12045d371ac39c44c91e63bf07fad6759b0099dd60eb35df685e448434f`。変更した英語UI・READMEはZIPとソースで一致した。保存した比較画面は配布版1枚。終了時のC:空きは2,314,883,072 bytes。対象は合成GenBankの部品とProject比較で、別形式の実研究LibraryやDesign下書きの移動検証は未実施。

## 2026-12-06 分離SequencesでのLibrary比較復元と再結合

Q5・Q17・Q19・Q26・Q34、R-08・R-09・R-12・R-13、AC-11・AC-17・AC-18、V-09・V-11・V-17。合成GenBank部品の保存済み比較を別のSequences窓で表示して終了する。移動したProjectを再開し、メインでLibraryを開き直したときに、同じ別窓で比較が戻り、塩基選択が双方向に同期し、Dock後も選択を維持することをGUIで検証する。境界例はLibraryが未接続、または同名でIDの違うLibraryが接続された場合。検証の既定出力はJSONのみ。長時間、複数モニター、DPIは対象外。

分離SequencesがLibrary部品の一覧を読まず、メインで比較できる部品が別窓で対象外になる問題を修正した。別窓で部品を表示し、メインでLibraryを開く・登録する・編集する場合は分離Sequencesに更新を通知する。Library全体をProjectへ複製しない。Libraryの管理画面に移る操作はメイン側に置く。

ソース版と新Windows配布EXEで、分離時、別プロセス再開後の別窓、別IDのLibraryを開いた場合、正しい `.ail` を開いた後、Dock後を操作した。正しいLibraryで15列・100%の整列が戻り、別窓の塩基4はメインへ、メインの塩基7は別窓へ反映された。Dock後のSQLite状態でも塩基7と比較先が一致した。WebView2 158.0.4370.45、別窓のページ例外0。最初の再走ではアラインメント表示に通常配列用のDOM選択子を使って待機が失敗したため、実際のアラインメント列の座標ラベルに合わせて再走した。回帰試験313件通過（22.56秒）。[ソース版JSON](docs/evidence/windows/priority-three/detached-library-20261206/source.json)・[配布版JSON](docs/evidence/windows/priority-three/detached-library-20261206/package.json)・[分離Sequencesの目視確認画面](docs/evidence/windows/priority-three/detached-library-20261206/library-comparison-restored.png)。合成GenBankと単一モニターで検証した。

同じ配布EXEで既存の分離窓回帰も再走した。構造カメラ8値のメイン・別窓間の双方向一致、820×600の別窓、配列範囲、再開時のカメラ一致、Dock、標準の閉じるボタンを確認し、ページ例外0。[定例回帰JSON](docs/evidence/windows/priority-three/detached-library-20261206/pane-routine.json)だけを保存した。ZIPは51,111,056 bytes、SHA-256 `7753a75265be062fd38afa9511e1840be677492d5000e05cac1fc7e983545922`。終了時のC:空きは2,308,452,352 bytes、今回の隔離WebView2と再走用一時領域は残留0件。

## 2026-12-06 Design下書きの移動と案件切り替え

Q6・Q8・Q15・Q26・Q34、R-06・R-09・R-12・R-14・R-34、AC-11・AC-16・AC-17・AC-24、V-09・V-12。Libraryから作った合成配列の設計を下書きで保存し、同じ `.ais` を移動して編集内容、Redo、意図、元配列と部品の識別を照合する。入力は局所検証用の合成配列で、正常例は同じ編集結果のFASTA出力と由来付きのProject登録。境界例はLibrary未接続、別Library、登録直後に下書きのない別Projectへ切り替える場合。別Projectに元の設計内容が残る既存の状態処理を修正対象とする。

案件を切り替えるとDesign画面の下書き・計算結果を開いたProjectの保存状態から作り直すようにした。元配列の読込とプレビューが遅れて戻った場合も、開始時点と同じProject・同じ要求かを確認してから反映する。保存済みDesignを含むProjectを開き直したときは、そのProject自身の下書きを表示する。

ソース版と配布EXEで、明示的に線状とした15 ntの合成GenBankを元に、Library部品追加と1塩基置換を適用した。Undoして通常終了し、移動したProjectからRedoして得たFASTAが移動前と完全一致した（SHA-256 `907911b8e9dc8209cd4b3f5c14d009eec7a5ddd2006bca4fa73985c3ba0c15ca`）。Library未接続・別Libraryでは登録を拒否した。正しいLibraryを開いてGenBankを保存し、Biopythonで読み直して全CDS `MPAMA`、成熟領域10–15、翻訳 `MA` を照合した。Project登録後に元配列・追加部品の原本SHA-256、意図、編集2件が残り、別Projectに切り替えると元の下書きが表示されず、別Projectの保存状態にも残らないことを確認した。初回のGenBank出力試行は雛形のトポロジーが未記載のため、製品が出力を拒否した。線状指定をテスト用ファイルに記録して再走した。

回帰313件通過（19.65秒）。Windows GUI両版でページ例外0。故意のLibrary不一致テストではソース版のコンソールに橋渡し層の例外を出す。出力したFASTAとGenBankは一時領域で照合し、終了時に破棄した。[ソース版JSON](docs/evidence/windows/priority-four/design-draft-restore-20261206/source.json)・[配布版JSON](docs/evidence/windows/priority-four/design-draft-restore-20261206/package.json)・[復元画面](docs/evidence/windows/priority-four/design-draft-restore-20261206/design-after-restore.png)。配布ZIPは51,110,377 bytes、SHA-256 `022bd1120def2ca54b906b69b65572e7cc757ae5eb34e8ae3de42e012d002000`、収録したDesign UIはソースと一致。今回の一時領域は残留0件、C:空きは2,304,360,448 bytes。対象は合成データとこの設計操作に限り、研究者の実案件と全出力形式は未検証。

## 2026-12-06〜08 Design登録とGenBank出力の元データ照合

Q6・Q8・Q15・Q26、R-06・R-12・R-14・R-34、AC-11・AC-16、V-12。入力はProjectまたはLibraryから読み込んだ合成Designの元配列と編集履歴。正常例は同じ元データからProject登録し、GenBankに整合する注釈を出力できること。境界例は元のID・原本ハッシュ・配列文字が変わらず注釈・分子種・線状／環状の情報だけが変わった下書きで、登録・注釈付き出力の前に拒否し、元のProjectを保持すること。通常のFASTA出力や未確定トポロジーの扱いは従来の契約に従う。

Project登録とGenBank出力の元データ照合を共通化した。元配列を保存先から読み直し、所属、分子種、配列、原本ハッシュ、注釈、トポロジーを下書きと比較する。Libraryから挿入した部品はProject登録時に分子種も確認する。登録結果には同じSQLiteトランザクションが返す構成要素IDを使う。

回帰319件通過（21.73秒）。ProjectとLibraryを元にした下書きで、注釈・分子種・トポロジーを個別に変えた計6ケースは、登録とGenBank出力の両方を止めた。出力ダイアログを開かず、登録済みProjectの要約も変わらなかった。GUI再走では同じ部品ID・原本ハッシュ・配列を保ったまま、検証用 `.ail` の注釈だけを削った。正しいLibraryを開き直すと、同じ編集履歴から登録し、GenBankの全CDSと成熟領域を再照合できた。

配布版を作り直し、最新EXEで同じGUI再走を行った。WebView2 158.0.4370.61、初回・復元後ともページ例外0、正常終了。Libraryの注釈だけを変更した画面で、登録とGenBank出力が「The Design source changed」で停止することを確認した。正しいLibraryへ戻した後のFASTA再出力、GenBankの全CDS `MPAMA*` と成熟領域10–15の `MA`、移動後Redo、設計意図の復元、別Projectで下書きが消えることも通過した。[ソース版JSON](docs/evidence/windows/priority-four/design-source-validation-20261206/source.json)、[配布版JSON](docs/evidence/windows/priority-four/design-source-validation-20261206/package.json)、[注釈不一致時の画面](docs/evidence/windows/priority-four/design-source-validation-20261206/design-source-guard.png)。回帰319件は21.73秒で通過済み。配布ZIP 51,109,273 bytes、SHA-256 `7289a73fc9d665e14703a2fe7971e6c0bdc6c2c71d3b44846a58542496b4fd07`。`dist/` は展開版とZIP各1つ。専用GUI一時領域は終了後0件、C:空き2,105,421,824 bytes。証拠は合成 `.ail` / `.gb` に限り、研究者の実資料と全設計入力形式は未判定。

## 2026-12-08 公開SnapGene fixtureでLibrary・Design・納品まで再走

変更前スコープはQ6・Q15・Q26、R-12・R-14・R-33・R-34・R-36、AC-11・AC-16、V-02・V-09・V-12。目的は、注釈付きSnapGene DNAを端末内で読み、Libraryへ登録し、Project配列との比較・再利用からDesign差分確認と配列出力まで同じ入力を通すことである。Biopython 1.88の公開テストfixture `sample-d.dna` と `looped_feature.dna` だけを隔離一時領域に取得し、抗体研究データとして扱わない。

正常例はsample-Dの配列・4注釈・線状トポロジー・原本SHAをProjectとLibraryで照合し、既存Sequencesビューで一致比較、指定した候補へ再利用、201塩基位置への1塩基挿入の前後差、FASTA配列とGenBank再読込結果を検証する。境界例は環状fixtureの原点をまたぐ複合注釈、strand未指定／bothをGenBankで近似せざるを得ない状態で、原本由来の修飾情報・警告・位置を勝手に確定しないこと。実測は現行ソース版と配布EXEのGUI操作、Project/Libraryの保存値、出力バイト・再読込を照合する。既存 `tests/library_replay.py` を再利用し、入力 fixture・出力・隔離WebView2は一時領域に置く。保存する証拠は再走JSONと要求確認に必要な画面に絞り、実研究資料の受入やAC-11/16全体の合格とは区別する。

実測結果：公式の [Biopython 1.88 SnapGene test fixtures](https://github.com/biopython/biopython/tree/biopython-188/Tests/SnapGene) を一時領域へ取得し、SHA-256を固定値と照合した。`sample-d.dna` は15,730 bytes、1,000 nt、linear、4注釈、SHA-256 `9f2b69c06c2a49f23bd41d02672fbd4ee037ce8b575e754be79bac9834130fa3`。`looped_feature.dna` はcircular、10 nt、原点をまたぐ注釈区間 `[3,10), [1,2)`、SHA-256 `4812fccc232c3d3b7874e70b92e2bf252d9cb2052d98e7f90348b73c03877e11`。

ソース版・配布EXEの `tests/library_replay.py --snapgene-directory` GUI再走は両方 `pass=true`、ページ例外0、WebView2 158.0.4370.61。sample-DをProjectとLibraryに別々に取り込み、配列・注釈・topology・原本バイト・ハッシュを照合。Libraryを閉じて再度開き、SequencesペインでProjectとの100%一致比較を確認した。明示した候補への再利用では原本・注釈・hash由来を保持。DesignではLibrary配列の201塩基位置にAを挿入し、差分と履歴を表示して候補へ登録。FASTAは1,001 ntの設計配列と一致（配列SHA-256 `bb452a5049328b609682408469b5e14c84835ae72fa433dd8690a77574984156`）。GenBankは再読込後に配列・4注釈・linear topologyを照合し、原本hash・設計意図を保持（出力SHA-256 `7de8605b057a6a65f2b6b0dfd080c38b14da509f26d5f92dd17e96a63b20963e`）。円状の境界fixtureはLibraryの再開後もtopology・区間順・原本バイトを維持した。ソース／配布JSONの主要値は一致する。

受入範囲はこの公開fixtureと操作経路に限る。研究者の実 `.dna`、Excel、全SnapGene修飾・qualifier種、未知strandを含む円状データのGUI Design出力、実案件のAC-11/AC-16全条件、配列と実構造の往復は未確認。初回のUTF-8ラッパー再走ではLibraryを開き直す際にアプリプロセス終了（`StackOverflowException`）とダイアログ消失を一度記録した。続く計測付きソース版および配布版の再走は同じ操作を通過し、障害は再現していない。原因未特定として残し、全体受入合格とはしない。

## 2026-12-08 Library再オープンダイアログの再現性調査

変更前範囲はQ6・Q26、R-12・R-33、AC-11、V-12。SnapGene fixtureを含む累積ソース版GUI再走で、登録後に同じ `.ail` をOpen libraryから再度選ぶ正常操作を確認する。境界例は先行する複数のファイルダイアログと、円状fixture登録後に再度Open libraryを選ぶ位置。アプリ／テストハーネスのどちらに原因があるか決めつけず、再走成功と失敗の双方を記録する。

直接実行の累積ソース再走2回で同じOpen library操作に失敗した。1回目はコンソールにプロセス終了と `StackOverflowException` が記録され、2回目はAntibody Insightのメイン窓が残るもののネイティブ選択窓がなく、15秒で再走が失敗した。終了時画面を[保存](docs/evidence/windows/priority-four/snapgene-library-design-20261208/failure/native-dialog-missing.png)。一方、SnapGene操作だけを新規ソースプロセスで実行、UI Automation計測を付けた累積ソース再走、配布EXEの累積再走、pywebviewログを有効にした累積ソース再走は通過した。失敗回数・通過回数・解釈は[診断JSON](docs/evidence/windows/priority-four/snapgene-library-design-20261208/failure/diagnostic.json)に記録した。

この差からタイミングや再走補助の累積状態が関係する可能性はあるが、現時点では原因を特定できない。実ユーザーの反復ダイアログ操作にも関わるので製品／受入確認の残課題として保持し、AC-11を全合格としない。長時間負荷試験には広げない。

## 2026-12-08 円状SnapGene featureのDesign出力（変更前スコープ）

Q6・Q15・Q26、R-12・R-14・R-36、AC-11・AC-16、V-02・V-09・V-12。入力は公式 `looped_feature.dna` と既存 `.ail` Library。正常例は円状10 nt配列の原点跨ぎfeature `[3,10), [1,2)` をLibraryからDesign baseに選び、feature内の5番目前へAを挿入して、差分・出力・Project登録を同じGUIで行う。GenBankをBiopythonで読み戻し、配列長11、円状topology、feature区間の順序・位置・strand未指定、source hash、編集意図を照合する。GenBankで表現できないSnapGene directionは製品の注記として保持し、strandを推測して確定しない。境界例は編集前後で原点を跨ぐ2区間の意味と特別なstrand状態が変わらないこと。出力は一時領域、画面JSONと差分／登録画像だけを保存し、研究者実資料やAC-11/16全体の合格とは区別する。

## 2026-12-08 SnapGene GUI再走の実行分離（変更前スコープ）

Q6・Q26、R-12・R-33、AC-11、V-12。対象は再走補助だけであり製品機能・ユーザー操作は変えない。前段のSynthetic Library/Design/再開GUI後に同一Python.NET UI AutomationプロセスでSnapGene GUIを開くと不定の窓状態が出たため、optional SnapGeneシナリオを新しいPythonプロセスに分離し、実行結果・画面証拠を親の全再走へ結合する。正常例は通常の全再走と分離子プロセス双方の結果が失われず、源版・配布版で個別に検証できること。境界例は子プロセス失敗時に終了画面を失わず、失敗を合格として扱わないこと。キャッシュ・研究データは対象外。

## 2026-12-08 円状SnapGene featureのDesign出力（実装・実測）

既存の `tests/library_replay.py` に円状fixtureのGUI Design出力を追加した。Library部品をDesign baseに選び、5番目前へAを挿入し、設計差分からGenBankへ出力して再読込し、Projectにも登録する。`looped_feature.dna` の `[3,10), [1,2)` は出力後 `[3,11), [1,2)`、strandは入力・出力とも `None`、topologyはcircularで一致した。GenBankでSnapGeneの `unspecified` directionを確定扱いせず、「GenBank location syntax cannot express that state exactly」の注記を保持。出力に原本SHA-256 `4812fccc232c3d3b7874e70b92e2bf252d9cb2052d98e7f90348b73c03877e11` と編集意図が残る。出力SHA-256は両版 `a181d01d31cfb9526e50a208560153bf3b25efe3eceeed641ed518f3c3150c21`。

同一Python.NET UI Automationプロセスの累積再走では、SnapGene GUIが他のGUI再走の後に不定となったため、optional SnapGene経路を新しいPythonプロセスで起動し、結果JSONを親へ結合、選定画像だけ親の出力先へコピーする再走補助を追加した。通常の全経路をソース版・配布EXEで再実行し、双方 `pass=true`、ページ例外0、WebView2 158.0.4370.61、円状GenBank出力ハッシュ一致。作業用JSONと選定画面を保存した。ソース版の画面目視も済み。[ソースJSON](docs/evidence/windows/priority-four/snapgene-library-design-20261208/source/library-replay.json)・[配布JSON](docs/evidence/windows/priority-four/snapgene-library-design-20261208/package/library-replay.json)・[円状Design差分画面](docs/evidence/windows/priority-four/snapgene-library-design-20261208/package/snapgene-circular-design-difference.png)。

追記訂正：この実行分離以前の累積ソース再走では同じ箇所で2回失敗し、うち1回はプロセス終了、もう1回はネイティブ選択窓不在だった。「障害は再現していない」という前記の表現は後続の再走で覆ったため撤回する。実行分離後の全経路は通過したが、旧実行法での原因と、ユーザーの長期反復使用で再発しないことまでは確認していない。これはテストハーネスの分離であり、製品側原因を確定したとは扱わない。AC-11/16は引き続き部分確認。
回帰319件通過（22.29秒）。`tests/library_replay.py` の単体再走構文確認も通過。製品コード変更なしのため配布物は再ビルドせず、同一dist EXEをGUI再走した。

## 2026-12-08 環状配列の原点挿入（変更前スコープ）

Q6・Q15・Q26、R-12・R-14・R-36、AC-11・AC-16、V-02・V-09・V-12。入力は原点をまたぐ注釈付き環状SnapGeneまたはGenBank配列とLibrary由来のDesign下書き。操作は原点直前（位置1）または末端直後（長さ+1）への挿入、設計差分確認、GenBank出力、再読込とする。正常例は交差注釈だけが挿入塩基を含み、無関係な注釈の座標・順序、鎖方向、トポロジー、原本由来と編集意図を保つこと。境界例は端に接しても原点をまたがない注釈、線状配列、方向や区間順が曖昧な円状注釈で、意味を取り違えず曖昧なものは拒否すること。公開fixtureと合成データで単体・回帰・実GUIを確認し、研究者の実資料は使用しない。

Designのプレビュー・Project登録・GenBank出力が同一のトポロジーを使うよう揃えた。以前はプレビューと登録だけが円状座標を受け取り、GenBank出力は線状の座標変換を行っていたため、保存ファイルの原点側featureが1塩基ずれていた。検証中に出力と再読込の不一致を検出して修正した。

原点直前への挿入は、円状配列の順序付きfeatureだけを鎖向きと区間順に従って更新する。Forwardまたは方向未指定の高座標→低座標区間は低座標側を原点まで広げ、reverseの低座標→高座標区間は挿入塩基を独立区間として区間順の間に置く。末端直後では原点をまたぐfeatureの高座標側だけを広げる。原点をまたがないfeatureの内容は増やさず座標だけを変換する。区間順・方向が曖昧、未知座標、fuzzy境界の注釈は推測せず拒否する。

`tests/test_design.py` の円状・線状・曖昧方向・reverse strand・GenBank再読込を含む回帰を実行し、323件通過（20.21秒）。公式Biopython 1.88 SnapGene fixtureを使った統合GUI再走はソース版と再ビルドした配布EXEの双方で `pass=true`、ページ例外0、WebView2 158.0.4370.61。環状10 ntの公開fixtureに位置1でCを挿入し、11 nt、円状topology、原点跨ぎfeature `[[4,11,null],[1,3,null]]`、SnapGene方向未指定、原本SHA-256、編集意図をGenBank再読込後とProject登録後に照合した。GenBank出力SHA-256は両版 `700c488b1aea88165a923dc432f58ad28c4a377d1087647d972347dff9dc6fa3`。逆鎖の抽出配列も挿入前 `TTAAC` から挿入塩基のreverse-complementを挟んだ `TTGAAC` となり、GenBank再読込後に一致することを単体試験で確認。両版の目視画面と再走JSONは[証拠フォルダ](docs/evidence/windows/priority-four/circular-origin-insert-20261208/)へ保存した。

今回の証拠は公開fixtureと合成Projectに限る。研究者の実 `.dna` / Excel、全SnapGene qualifier・方向・fuzzy区間の組合せ、Structureとの往復、AC-11・AC-16全条件は未確認のままであり、この変更のみで受入全体の合格とはしない。配布ZIPは51,111,151 bytes、SHA-256 `58fecf8a18be6537b54d97c3361fe223f4946fde31c648d4468a0cf87474908b`。終了時のC:空きは1,909,817,344 bytes。

## 2026-12-08 DesignのCAI参照配列生成（変更前スコープ）

Q6・Q15、R-14・R-36、AC-04・AC-16、V-07・V-09・V-12。対象操作はDesignで検証済み注釈CDSを選び、明示したHumanまたはMouseの同梱参照に対して、各残基を同義コドンのままCAI最大となる配列へ置き換えること。これは参照相対のin-silico候補生成であり発現量改善予測とは扱わない。通常例は標準遺伝暗号の検証済みCDSについて、正鎖・逆鎖・複合/原点跨ぎfeatureを入力し、元/変更DNA、翻訳一致、CAI・tAI・GC差、注釈・末端stop・トポロジー・由来hash・設計履歴を画面と保存後に照合する。境界例は未知鎖向き、曖昧塩基、未検証翻訳、未対応遺伝暗号、対応参照がない場合で、推測せず変更を拒否する。実測には公開GDPa1を使い、出典外の実験条件・測定値を付けない。正常なGUI生成、Design差分確認、明示確定、FASTA/GenBank出力・再読込、別プロセス再開を確認する。大規模負荷試験、AC-23、研究者本人の受入は対象外。

## 2026-12-08 DesignのCAI参照配列生成（実装・実測）

`codon_metrics.py` に、検証済みCDSの翻訳順コドン位置を使う決定的な同義置換を追加した。選択した同梱Human/Mouse RefSeqゲノム全CDS頻度で各アミノ酸の最大頻度コドンを使い、最大値が同率なら入力コドンを維持する。Design履歴に入力/出力CDS、CDS featureのSHA-256、コドン対応、由来・参照プロファイルのhash、手法版、前後指標、翻訳hashを固定し、再開・再計算時に照合する。再生時は入力全配列hash、CDS翻訳・位置、feature全体、参照metadataとscore、変更台帳の一致も検証し、変更済み入力・注釈・履歴の不一致を拒否する。正鎖、逆鎖、join、codon_start offset、未知鎖・翻訳不一致・曖昧配列のケースを単体とDesign統合試験で確認した。

Design Workbenchへ検証済みCDSと参照の選択、候補生成、残基ごとの変更一覧、CAI/tAI/GCの前後比較を追加した。候補追加前に利用者が配列差を確認し、候補と意図を明示してProjectへ登録する。別プロセス再開後も同じ配列、計算値、Plotの対象を復元した。`GDPa1-230` の公開GDPa1 v1.2行では、Human候補が249 codon/309 ntを同義変更しCAI 0.8310→1.0000、tAI 0.3342→0.3959、CDS GC 53.0758→61.3019%。Mouse候補は246 codon/306 ntを同義変更しCAI 0.8084→1.0000、tAI 0.1553→0.1904、GC 53.0758→62.6609%。双方で重鎖翻訳のSHA-256が入力と一致し、実験値は0件。測定ではなく、同梱したRefSeq genomic CDS頻度に対する再現可能なスコア最適化であり、発現量・CHO適合性の予測ではない。

公開CSVは外部一時領域だけに取得し、GUIは外部HTTP要求0件。ソースGUIと `dist/AntibodyInsight/AntibodyInsight.exe` の双方で候補生成、差分、FASTA出力/再読込、保存、別プロセス再開後の指標・Plotを確認した。FASTAの出力hashも双方で一致した。元CSVからは線状/円状topologyが分からないためGenBank出力は双方で拒否され、配列出力時に topology を推測しないことを確認した。GenBankの実出力・再読込は、別の既知topology fixtureを用いる `tests/test_design.py` で確認している。このGDPa1行には成熟切断境界がなく、全長重鎖翻訳の一致だけを確認した。証拠は[GUI統合JSON](docs/evidence/windows/priority-four/cai-guided-design-20261208/codon-design-replay.json)、[Human Design画面](docs/evidence/windows/priority-four/cai-guided-design-20261208/package/codon-design-preview-human.png)、[Mouse Design画面](docs/evidence/windows/priority-four/cai-guided-design-20261208/package/codon-design-preview-mouse.png)、[再開後](docs/evidence/windows/priority-four/cai-guided-design-20261208/package-restart/codon-workflow-after-restart.png)。

最終回帰は330件通過（21.25秒）。`node --check` と `git diff --check` も通過。配布EXEは14,143,844 bytes、SHA-256 `a587931d676dfe9de8587ea56468f680bb62d209e14ee674fb5a121630c2aef7`。配布ZIPは51,122,466 bytes、SHA-256 `06d3f5710bf32b9b217f3e0faa7cb72188e857265238e1d5826f81796a7b9630`。確認時のC:空きは1,861,623,808 bytesで、GDPa1 CSVとFASTA出力の一時領域が消去されたことを確認した。

本記録はR-36全体またはAC-04/16全条件の合格を意味しない。利用可能な参照はHuman/Mouseのみで、CHO等の宿主別プロファイル、コドン以外の最適化目的、SP付替えと由来確認、HC/LC組合せ、CDR移植、プラスミド組込み、一括変異生成は別途実装・検証が必要。GDPa1の成熟境界が未注釈であるため成熟AA配列の同一性もここでは判定していない。対応する残課題を維持する。

## 2026-12-09 番号付けに基づくCDR移植（変更前スコープ）

Q2・Q6・Q15・Q26、R-06・R-14・R-36、AC-06・AC-16、V-07・V-09・V-12。既存のIMGT/Kabat番号付けとDesignの変更台帳を使い、Project内に登録済みの抗体AA配列から選んだCDRを、同一の番号付け鎖型・方式が確認されたAAベースへ移植する。今回の対象は公開C098/C099重鎖のIMGT CDR1で、C098を標的、C099を供与元とし、移植前後を照合してDesign候補として登録・FASTA出力する。記録する値は供与元と標的のsequence hash、Project component ID、numbering engine/version、方式・鎖・ドメイン、CDR範囲と番号ラベル、置換前後の配列、および既存Design intent。実験値は移植の証拠に使わない。

正常例は両ドメインが完全な番号付けアンカーを持ち、同じH/K/L鎖型・番号方式で、CDR領域の残基位置が連続して一意に対応すること。境界例は鎖型不一致、未完ドメイン、曖昧残基、対象CDRなし、番号付け再計算の不一致、供与元変更、同一配列へのno-opで拒否し、推測で境界・コドン・構造を補わない。DNA/CDSへの変換はコドン選択と配列注釈の検証を別途要するため、この経路では実施しない。既存の比較・翻訳確認・Design保存/出力を再利用し、R-36やAC-06/16全体の合格とは扱わない。

## 2026-12-09 Design再開後の自己重複表示（変更前スコープ）

Q15、R-14・R-36、AC-17、V-12。保存済みDesignを再開すると、同じ設計component自身をProject内の完全重複として報告する問題を修正する。対象component IDだけを重複集計から除外し、別componentの同一配列は引き続き表示する。正常例は再開した単一Designで自己重複警告が消え、境界例は別登録の完全一致配列が残ること。設計配列、履歴、候補帰属、保存内容は変更しない。

## 2026-12-09 CDR移植差分のGUI根拠表示（変更前スコープ）

Q15、R-14・R-36、AC-06・AC-16、V-09・V-12。実画面でCDR移植した際、Before/Afterには配列差が見える一方、直近の変更欄に番号方式・CDR・鎖・番号ラベル・供与元hashが出ず、台帳まで左ペインをスクロールする必要があった。直近変更の横へ番号付き範囲と供与元component/hashを表示する。正常例はIMGT CDR1/Hと配列番号・番号ラベル・source hashを同時に照合でき、境界例は挿入番号を含む長いCDRでも既存の完全な台帳記録を保持すること。

## 2026-12-09 番号付けに基づくCDR移植（実装・source/package GUI実測）

`numbering.py` の既存IMGT/Kabat割当を再利用し、完全アンカーを持つ同じH/K/L鎖型ドメインからCDR1/2/3を抽出してAA標的へ置換するDesign操作を追加した。番号範囲の欠落・曖昧アミノ酸・未完ドメイン・鎖型不一致・同一CDR・番号付け/供与元変更を拒否する。登録と出力の前にProjectから両配列とsource hashを再取得し、操作時点の全配列hash、番号付け方式/engine version、鎖・ドメイン、AA位置、番号ラベル、CDR hash、変更前後を照合する。履歴、既存Before/After、FASTA出力、Project保存を再利用する。DNA/CDSやコドン、変異体構造は生成しない。

公開 `examples/public-maturation-pair.csv` のC098重鎖を標的、C099重鎖を供与元として、IMGT CDR1/Hを移植した。対象はsequence position 26–33、IMGTラベル `27, 28, 29, 30, 35, 36, 37, 38`。配列は `GFTVSSNY` から `GITVSSNY` に変わり、全長230 aaの出力SHA-256は `a6c54893dacb472e8726b2c9f7c1e34186021c4735d8701c2757e90091724783`。出力FASTAは再読込後に配列完全一致、ファイルSHA-256 `765b97cbaed5590309010b035cfaa77254058990cd7fba5df459f7702a005511`。source版・配布EXE版とも実GUIで番号ドメイン選択、CDR差分、供与元hash、FASTA、候補登録、別プロセス再開後の対象・intent・番号ラベル・履歴を確認した。両版WebView2 158.0.4370.61、page errors 0、初回/再開とも外部HTTP 0。

回帰は333件通過（25.18秒）。追加した境界・保存試験3件と自己重複表示試験1件も通過。ビルドした展開版EXEは14,151,728 bytes、SHA-256 `7dfbef72dd993004354b8cad66e567eec503ada52656e317471517c5df3a01ac`。ZIPは51,132,065 bytes、SHA-256 `47197f5505b1988bb75c47d499e7f65cd4c9a1186a671739c6110206f50dd3af`。build出力はruntime license snapshotを40 distributions/77 files/292,771 bytesで検証した一方、`proxy_tools`にはdistribution側からlicense textが供給されず、supplemental notice 1件を確認した。このライセンス記録の完全性は引き続き未解消事項。

C098/C099は自然成熟系列であり、移植したハイブリッド配列はin-silico設計例に過ぎない。実験値は移植に割り当てず、結合・発現・因果・構造を予測したとは扱わない。AC-06は構造参照/変異体構造を使わない経路の部分確認、AC-16はAA FASTAの部分確認（DNA翻訳整合性とGenBank未確認）、AC-17/V-12はこのProjectの再開履歴だけの部分確認。R-36全体のSP付替え、鎖組合せ、プラスミド、バッチ変異等は残る。よってR-36/AC-06/AC-16/AC-17/V-07/V-09/V-12全体の合格ではない。

## 2026-12-09 軽鎖CDR移植の公開データGUI検証（変更前スコープ）

Q2-2・Q6・Q15・Q26、R-06・R-14・R-36、AC-06・AC-16・AC-17、V-07・V-09・V-12。先に検証した公開C098/C099重鎖IMGT CDR1移植と同じ機能を、C098軽鎖を標的・C099軽鎖を供与元として実GUIで確認する。対象CDR、番号ラベル、全配列/原本hash、出力FASTA、Project登録を独立照合し、別プロセス再開後にも最後の設計を確認する。正常例は同じL鎖型・完全番号ドメイン内で差のあるCDR1を明示置換し、境界例は既存回帰で確認済みのH/L鎖不一致と同一配列no-opを維持する。公開配列は自然成熟系列であり測定差を単独CDRの効果に結びつけない。研究者実資料、構造予測、DNA/コドン変換を対象に加えない。

### 実測結果

既存IMGT番号付けでC098/C099軽鎖をK鎖の完全ドメインとして割り当て、CDR1はsequence position 27–33、IMGTラベル `27, 28, 29, 30, 36, 37, 38` と照合した。GUIで `QSVSSSY`→`QSIGSSY` をsource版・配布EXE双方で適用し、Before/After、供与元とSHA-256、Project登録、別プロセス再開後の同じDesign意図・component・番号履歴を確認した。全215 aa配列SHA-256 `d8b4bb30c7386c5e34fc38bf30c2cdaafb2fb95f2c190f1a73534027c16313e9`。出力FASTAをBiopythonで読み直して配列完全一致、ファイルSHA-256 `6c3a7c813f95170a53c5ffbe35e6992b32348aa61db2ff9b5664ede67d87ba16`。両GUIはWebView2 158.0.4370.61、page errors 0、初回・再開後の非local HTTP 0。再開画面を目視確認した。結果は[source JSONと画面](docs/evidence/windows/priority-four/numbered-cdr-graft-20261209/source/light-chain/cdr-graft-replay.json)、[配布版JSONと画面](docs/evidence/windows/priority-four/numbered-cdr-graft-20261209/package/light-chain/cdr-graft-replay.json)。回帰334件通過（21.30秒）、JS構文と差分空白確認も通過。

公開C098/C099は自然成熟系列であり、置換配列はin-silico比較に限る。AC-06は構造操作を含まず、AC-16はAA FASTAだけでDNA翻訳/GenBank未確認、AC-17/V-12は同Projectを再開した一例。V-07/V-09は既存Immunum 2.1.0のIMGT K割当とsequence mappingの部分確認である。R-36のSP付け替え、鎖組合せ、プラスミド組込み、一括変異生成等と各AC/V全体は引き続き未合格。

## 2026-12-09 CDR Designから元配列の実験構造への往復（変更前スコープ）

Q2-2・Q5・Q6・Q15・Q26、R-06・R-08・R-14・R-25・R-36、AC-06・AC-16・AC-17、V-09・V-12。公開C098/C099重鎖IMGT CDR1移植を、元候補C098の実験Fab構造7N3Gへ移って観察し、同じDesign差分へ戻る。使用するC098配列と7N3G Chain Hのpolymer sequence、sequence 27→author H:27の対応を独立照合する。正常例は移植後も明示的に元配列のみの構造を表示し、同じIMGT 28/CDR1のPheを見てDesignへ戻れること。境界例は未観測座標を構造のない残基として表示し、変異体構造・構造指標を作らないこと。7N3Gは実験構造、公開配列・構造だけを使い、C098/C099自然成熟系列から単独変異の因果を主張しない。mmCIFはテスト用一時領域へ取得し、製品の起動・再開で外部通信しないことを確かめる。source版・配布EXEのGUIと再開後のDesign状態を確認する。

### 実測結果

RCSBの[7N3G C098 Fab entry](https://www.rcsb.org/structure/7N3G)から`7N3G.cif` 1,043,187 bytesをテストのTemporaryDirectoryへ取得し、SHA-256 `e537a0db948654957ecc23e13029bdb0b5de1b71ff8c89d2d48b88b331e175c8`を記録した。7N3G Entity 1のpolymer sequenceとProjectのC098 Heavy配列が完全一致し、Chain Hの230 sequence positionsをauthor scheme/observed atomsと独立照合。217位置に観測座標があり、position 27 Pheはauthor H:27、IMGT 28/CDR1で一致した。

source版と配布EXEの両方でC098へC099 IMGT CDR1を適用後、Designから`View base structure · WT only`を操作してC098/7N3G Chain Hを開き、position 27のPheを構造・番号付け画面で確認し、同じDesign差分へ戻った。source/packageとも `pass=true`、page errors 0、アプリの非local HTTP 0、WebView2 158.0.4370.61。アプリ終了・新プロセス後の選択/intent/番号履歴も復元し、登録したgraft componentの構造数は0件。変異体構造や構造指標は生成されない。[source再走JSON](docs/evidence/windows/priority-four/numbered-cdr-graft-20261209/source/structure/cdr-graft-replay.json)・[source元構造と復帰](docs/evidence/windows/priority-four/numbered-cdr-graft-20261209/source/structure/cdr-graft-base-wt-structure.png)・[配布版JSON](docs/evidence/windows/priority-four/numbered-cdr-graft-20261209/package/structure/cdr-graft-replay.json)・[配布版元構造/復帰](docs/evidence/windows/priority-four/numbered-cdr-graft-20261209/package/structure/cdr-graft-base-wt-structure.png)。mmCIFは一時領域で、アプリプロジェクトや配布物へ複製していない。

この実測は公開自然成熟系列のC098 base構造へ移る一例で、単独変異効果・結合/発現効果・CDR graft後の構造を示さない。AC-06は元配列上の構造観察のみ、AC-16はAA FASTAのみ、AC-17/V-12はこのProjectの保存再開のみで各要求全体は未合格。R-06/R-08/R-25/R-36とV-09等は引き続き未完了項目を持つ。

## 2026-12-09 Design保存時のsignal/mature peptide翻訳Qualifier整合性（変更前スコープ）

Q2・Q6・Q15・Q26、R-12・R-14・R-36、AC-11・AC-16・AC-17、V-02・V-09・V-12。入力は明示座標と翻訳規則を持つ注釈付きDNA、CDS、およびLibrary由来のannotated DNA part。操作はDesignでの置換/挿入/欠失、翻訳表示、GenBank出力、Project登録、再読込とする。正常例ではCDSとの一意な塩基/reading-frame対応が証明できる`sig_peptide`/`mat_peptide`のtranslation qualifierを編集DNAから再計算し、Design、保存Project、GenBankで同じ値を保つ。境界例ではCDS ownerの複数/不在、座標欠落、frame不整合、曖昧なstrandで編集後の翻訳を推定しない。元の注釈塩基配列がそのまま残る場合だけ元qualifierを保持し、配列が変わって検証不能なら古いtranslationを除いて理由を記録する。順方向と逆方向、通常の一致、変更対象の配列、非一意ownerを単体・GUI・再開で照合する。研究者の実験資料は使用しない。

### 実測結果

DesignのCDS翻訳後に`sig_peptide`と`mat_peptide` qualifierを共通の厳密な対応規則で更新するよう修正した。一意なCDS、完全なframe、全コドンがCDS翻訳範囲内にある場合だけ新翻訳を保存する。更新後のfeature塩基配列が元featureと異なり、翻訳を一意に再計算できない場合は既存qualifierを除き、Project注釈とGenBank noteに理由を残す。feature配列が不変なら、対応CDSが一意でない場合も既存qualifierを維持する。GenBank exportでは従来から再計算されていた`sig_peptide`と保存Projectの値が食い違う経路をなくした。

順鎖・逆鎖の単体試験、CDS ownerが複数の変更/非変更境界、GenBank再読込で未検証translationを除外する境界、Project登録後の配列とQualifierの一致を追加した。対象`tests/test_design.py`は36件（3.02秒）、全回帰は336件（18.58秒）通過。source版・更新配布EXEの合成GUI再走は両方`pass=true`、page errors 0、WebView2 158.0.4370.61。入力 `ATGCCTATGGCTTAA` へLibraryの `ATGGCT` を位置1–6に置換し、出力DNA `ATGGCTATGGCTTAA`、CDS `MAMA`、`sig_peptide` qualifier `MA`、GenBank再Import、Project登録後および別プロセス再開後の同値を照合した。再開後にGUIで保存componentを再選択した。JSONは[source](docs/evidence/windows/priority-four/signal-translation-consistency-20261209/source-verified/library-replay.json)・[配布版](docs/evidence/windows/priority-four/signal-translation-consistency-20261209/package-verified/library-replay.json)、画面は各フォルダの`design-signal-region-reuse.png`と`design-signal-region-committed.png`。

`build.ps1`はruntime license snapshot（40 distributions、77 files、292,771 bytes）を検証し、EXE 14,151,678 bytes（SHA-256 `a6b7c1675bf2c43552453b4fb6450f625cd7b95c75e9c7545dee16d5dc5625cb`）とZIP 51,131,255 bytes（SHA-256 `5f47113f34820375fad110696721b856902618c10ba1c6bcaef1656d9502094e`）を更新した。ビルド警告として`proxy_tools`配布物からlicense本文を取得できず、補足notice 1件は検証済みだが、ライセンス本文の配布状態は未解決として残す。ビルド後のC:空きは1,799,110,656 bytes。

ここで確認した翻訳は合成配列上のCDS/feature対応のみであり、signal peptideの切断位置、分泌量、機能や実験効果を推定しない。研究者の実資料を使った受入、全入出力・Library/Design要求全体、配布ライセンスの完全性は未確認のまま残る。

## 2026-12-09 Library signal peptide長変更Design（変更前スコープ）

Q6・Q15・Q26、R-12・R-14・R-36、AC-11・AC-16・AC-17、V-02・V-09・V-12。入力は一意にcodon対応するannotated DNA/CDS、`sig_peptide`と下流`mat_peptide`、異なる長さのLibrary signal peptide DNA。操作はsignal peptide featureの全範囲を置換し、配列差・翻訳・GenBank・Project保存/再開まで確認する。正常例は3 nt単位の長さ変更でCDS、signal/mature feature座標、translation qualifier、既存測定や候補IDが整合すること。境界例は非一意CDS owner、欠落/不確かな座標、元featureの非codon境界、1–2 ntのframeshiftで、曖昧な注釈を伸縮せず、再計算不能な古い翻訳を残さない。signal配列とin-frame translationだけを扱い、cleavage site、分泌や発現を推定しない。公開/合成のfixtureのみを使い、source版・配布EXEの実GUIと別プロセス再開を照合する。

### 実測結果

長さ変更時のpeptide注釈伸縮を`mat_peptide`だけでなく、元座標が一意なCDSへcodon alignedに属する`sig_peptide`にも許可した。位置とstrandに従ってCDS DNAからtranslation table/frameを適用し、peptide feature自体を再計算する。全CDSが完全翻訳できなくてもfeature範囲を独立に翻訳できる時はその範囲だけを更新する。検証できず、元feature配列または関連CDS coding contextが変化している時は古いqualifierを除き、理由を注記する。変更が関連CDS/feature範囲へ及ばない場合はsource qualifierを保持する。CDS owner不在/複数、non-codon-aligned境界、曖昧座標のlength-changing editは拒否する。

合成Library part `ATGGCTGCT`（annotated signal peptide `MAA`）を、`ATGCCT`（`MP`）の前駆体signal region 1–6へ置換。3 nt延長により出力DNAは`ATGGCTGCTATGGCTTAA`、CDSは`MAAMA`、signal peptideは`MAA`、下流mature peptideは位置10–15の`MA`となった。source版と配布EXEの両方でLibrary登録/比較、Design差分、FASTA、GenBank再Import、Project登録、別プロセス再開後の全配列・CDS/peptide座標・Qualifierを照合。双方GUIは`pass=true`、page errors 0、WebView2 158.0.4370.61。[source JSON](docs/evidence/windows/priority-four/signal-peptide-length-change-20261209/source-gui/library-replay.json)・[source Design画面](docs/evidence/windows/priority-four/signal-peptide-length-change-20261209/source-gui/design-signal-region-reuse.png)・[source Project画面](docs/evidence/windows/priority-four/signal-peptide-length-change-20261209/source-gui/design-signal-region-committed.png)・[配布版JSON](docs/evidence/windows/priority-four/signal-peptide-length-change-20261209/package-gui/library-replay.json)・[配布版Design画面](docs/evidence/windows/priority-four/signal-peptide-length-change-20261209/package-gui/design-signal-region-reuse.png)・[配布版Project画面](docs/evidence/windows/priority-four/signal-peptide-length-change-20261209/package-gui/design-signal-region-committed.png)。比較は83.3%・5/6 paired columnsだがoptimal alignmentが複数で、residue transfer unavailableと表示されるため、比較結果を座標移送に使わずDesign範囲は明示入力した。

順鎖/逆鎖、3 nt length change、downstream 1 nt frameshiftでSPは保ちmature peptideの古いtranslation qualifierを除く境界、CDS owner不在/複数とcodon非整合境界の拒否、GenBankで未検証qualifierを出力しないことを単体確認。`tests/test_design.py`は40件（2.76秒）、全回帰340件（18.10秒）通過。`build.ps1`のruntime license snapshotは40 distributions/77 files/292,771 bytesを検証し、EXE 14,153,069 bytes（SHA-256 `d64ffdf79330eabff5aba120a77f5aaf786613397c59ccbaa284da7e7a3f8bf9`）、ZIP 51,133,777 bytes（SHA-256 `9d14b27bbb23133679ff0626a863f2940687dcdc3f73424d2e83b2fc6a99bfcc`）を更新。`proxy_tools`配布物のlicense本文欠落警告は継続し、補足notice 1件のみ検証済み。C:空きは1,797,255,168 bytes。

合成注釈とLibrary partだけの設計・保存検証であり、SP cleavage, secretion, expression, binding, potencyまたは実験効果は評価しない。研究者の実資料受入、全strand/fuzzy/joined feature条件、R-12/R-14/R-36、AC-11/16/17およびV-02/09/12全体の合格を意味しない。

## 2026-12-09 Design Library部品の注釈付き組込み（変更前スコープ）

Q6・Q15・Q26、R-06・R-12・R-14・R-36、AC-11・AC-16・AC-17、V-02・V-09・V-12。入力は明示されたDNA plasmid/backboneと、sequence・exact coordinate・strand・qualifierを持つLibrary DNA part。操作はDesignのLibrary insert/replaceを行い、挿入位置を利用者が指定する。正常例は、受け側Featureを編集長分だけ移動し、供与part Featureを挿入先へoffsetして、塩基・Feature・CDS/peptide translation・出典hash・履歴がGenBank再読込とProject保存/別プロセス再開後も一致すること。境界例はfuzzy/remote/欠落座標、Feature範囲と供与配列長の不一致、複合feature順・逆鎖、円状originへの挿入、非一意CDS対応である。座標や翻訳を推測せず安全でない注釈付き挿入を拒否し、未知topologyは既存規則に従いGenBank出力しない。合成・公開fixtureのみを用い、source版と配布版GUIで確認する。大規模負荷試験、研究者本人の受入、AC-23は対象外。

### 実測結果

Library部品をInsert/Replaceしたとき、部品の各exact Featureのstrand・複合part順・qualifierを維持し、挿入先座標へ移すよう修正した。置換範囲に同type・同座標の既存Featureが一つある場合は供与Featureで置き換える。CDS/peptide translationは編集後DNAから再計算する。record-level `source` Featureは供与生物を完成construct全体へ誤帰属しないため転送せず、原データとFeature snapshotはLibraryのsource hash/Design履歴に保つ。fuzzy・欠落・範囲外座標は拒否する。

12 nt circular backboneへ、9 nt `ATGGCTTAA` cassetteを位置5から挿入。配列、CDS `MA`、signal peptide `MA`、joined feature `[[5,7],[11,13]]`、reverse-strand primer `[8,10]`、backbone marker移動後の`[16,18]`を照合した。GenBank再Importで円状topologyと注釈が一致し、Project登録後にLibrary source hashと元Feature snapshotが履歴へ保存された。Feature snapshotを書き換えたcommitは拒否されProject行数不変。

`tests/test_design.py` 42件、全回帰342件通過。`tests/library_replay.py`のsource版・配布EXEは双方`pass=true`、errors 0、WebView2 158.0.4370.61。source/package GUI、GenBank再Import、Project再開後の部品選択を[証拠フォルダ](docs/evidence/windows/priority-four/annotated-library-feature-transfer-20261209/)へ保存した。配布物EXE 14,154,972 bytes（SHA-256 `b6eb144c133001434b3b47d4478dfc0a8b729ca7e68d207e391afc23bf22a245`）、ZIP 51,135,309 bytes（SHA-256 `d37045a8926283d29337ed26539892e90f89f39cae83545991f0ca0504919ca5`）。runtime license snapshot 40 distributions/77 files/292,771 bytes確認。`proxy_tools` license本文不足のbuild警告は継続。作業後の再測定でC:空きは1,794,797,568 bytes。今回のGUI再走一時出力3フォルダ（計4,005,021 bytes）は証拠を複製しhash一致を確認後、Computer Useでの削除確認待ち。 |

この再走は合成constructのみで、ligation strategy、発現、分泌、抗体機能、実験成功を示さない。source/GUIの単一経路であり、複数挿入・全feature種・あらゆるfuzzy/joined/circular配置、研究者実データ、AC-11/16/17またはR-12/14/36全体の受入合格を意味しない。

## 2026-12-09 Designの明示置換によるvariant batch（変更前スコープ）

Q6・Q15・Q26、R-06・R-14・R-36、AC-16・AC-17、V-09・V-12。入力は現在のDesign配列と、利用者が名前を付けて列挙するvariantごとの一つ以上の置換。各variantは同一の表示中配列から独立に作り、1-based sequence positionsと元残基が完全一致する場合だけ適用する。正常例は複数行・複数置換、翻訳/Feature/QC、変更台帳、variantごとの別候補、multi-record FASTA、保存再開後の同じ配列と出典を確認すること。境界例は未知/範囲外/曖昧位置、元残基不一致、同一variant内の同位置重複、空variant/重複名、同じ結果配列を持つ異なる履歴である。配列同一は警告表示して登録を許し、異なる設計履歴を潰さない。全組合せや候補効果の予測は生成しない。合成/公開配列でsource版と配布EXEのGUIを確認する。AC-23・研究者本人受入・大規模負荷試験は対象外。

### 実測結果

Designに、名前付きvariantを1行ずつ入力し、同一の表示中配列から独立に作成する操作を追加した。例は`Serine | A3S`。1-based表示配列位置と元記号の完全一致を確認し、空行は無視、空variant・重複名・同位置の複数指定・no-op・未知/範囲外・元記号不一致は拒否する。同じ配列結果でも履歴が異なれば残し、Previewで既存/同一batch内の重複を表示する。共通編集に挿入・欠失があっても、variant置換の座標は共通編集後の表示配列とそのFeatureを基準に適用し、CDS/peptideの再計算は既存Design規則を使う。

一括Project登録は全variantを別componentとして選択中候補へ追加し、各出力にvariant名・置換・設計意図・元配列/hash・共通編集とvariant編集履歴・検証値を保存する。`project.commit`へ複数Design履歴を同じSQLite transactionで登録する経路を追加し、component名衝突は事前拒否する。Preview中と登録後の両方からmulti-record FASTAを書き出せるようにし、登録後はProject内の保存component IDを使う。WindowsのFASTA保存フィルターも`.fa/.faa/.fna/.fasta`に合わせた。

合成Projectの`MA`へ共通挿入を行い表示配列`MGA`を作成、`A3S`/`A3T`を同じ位置から独立に適用した。出力`MGS`/`MGT`は同じ候補内の別component・別履歴となり、Preview FASTAとProject登録後/別プロセス再開後のFASTAをGUI保存ダイアログから出力・再Importし、両配列を照合した。source版・配布EXEともGUI `pass=true`、errors 0、WebView2 158.0.4370.61。履歴2件の共通batch ID、元配列/候補、表示座標基準、multi-record配列を確認した。合成DNA fixtureでは共通in-frame挿入後、CDS翻訳`MAPMA`→`MAPVA`とmature region translation`VA`、位置10–15をProject保存後に確認した。[source JSON](docs/evidence/windows/priority-four/design-variant-batch-20261209/source-gui/variant-batch-replay.json)・[source controls](docs/evidence/windows/priority-four/design-variant-batch-20261209/source-gui/variant-batch-controls.png)・[source Preview](docs/evidence/windows/priority-four/design-variant-batch-20261209/source-gui/variant-batch-review.png)・[配布版JSON](docs/evidence/windows/priority-four/design-variant-batch-20261209/package-gui/variant-batch-replay.json)・[配布版controls](docs/evidence/windows/priority-four/design-variant-batch-20261209/package-gui/variant-batch-controls.png)・[配布版Preview](docs/evidence/windows/priority-four/design-variant-batch-20261209/package-gui/variant-batch-review.png)・[GUI replay](tests/design_variant_batch_replay.py)・[回帰試験](tests/test_design.py)。`test_design.py` 54件、全回帰354件通過。

`build.ps1`のruntime license snapshotは40 distributions/77 files/292,771 bytesを検証。EXE 14,162,227 bytes（SHA-256 `e76d90bfa8b91c46a6e96459ea8397d42d8c7d58c28c3556aa71d2e648b35845`）、ZIP 51,144,765 bytes（SHA-256 `c2339b770d927382fc0438aa0fd81fe11416068787e753ea038bbdd895429853`）。`proxy_tools`からlicense本文を取得できず、補足notice 1件のみの警告は継続。最終回帰とsource/package GUI再走後のC:空きは1,751,638,016 bytes。

今回のGUI受入は短い合成AA sequenceであり、抗体実配列での番号付け・変異効果や研究者本人の受入を示さない。DNA batch GUI、組合せ全体、鎖の明示的組み換え、R-36全体、AC-16/17全体の合格を意味しない。variantは利用者が列挙した置換のみで、直積候補・効果予測は生成しない。AC-23・長時間安定性・複数モニター/DPI・研究者本人の受入・大規模負荷試験は今回未実施。

## 2026-12-09 再開時のC:再測定

最終回帰直後の記録ではC:空き641,859,584 bytesだったが、今回の再開時は1,157,345,280 bytes（1.078 GiB）を実測した。前回の読み取り専用フォルダ計測（build 47,574,238 bytes、dist 172,273,517 bytes、tests 1,768,975 bytes、docs/evidence 200,180,231 bytes、LocalAppData\Temp 276,422,911 bytes、ユーザーcache 55,422,516 bytes）では、この短時間の差を説明できない。外部/バックグラウンド書き込みか一時的な再生成かは特定できていない。その後、初回のbuild preflightは空き不足で拒否されたが、再測定では同じ1 GiB条件を満たしたため正規の`build.ps1`を再実行した。再走後は1,149,767,680 bytes。前検査の一時的な不一致原因は未特定。未承認ファイル/キャッシュの削除は行っていない。

## 2026-12-09 Heavy/Light chainの明示ペア作成（変更前スコープ）

Q6・Q15・Q26、R-12・R-14・R-36、AC-16・AC-17、V-09・V-12。利用者がProject componentまたは開いているLibrary partを選び、HeavyとLightの役割を明示して、新候補に2本のsequence componentを作る。DNA同士またはAA同士のみ許可し、sequence、exact Feature、source hash、双方のsource ID/名称/候補・Library情報、意図、ペアIDをProject内履歴へ保存する。正常例はAA pairと、CDS/peptide注釈付きDNA pairのpreview・二件FASTA・保存・別プロセス再開後の同一性を確認する。境界例はmolecule種不一致、source消失/変更、既存candidate名との衝突であり拒否する。同一sourceまたは同一sequenceは明示warning後、利用者の選択を許す。ペアの結合性・機能・発現・抗原特異性は推定しない。合成fixtureでsource GUIを確認し、C:空きに余裕が生じれば配布版も再走する。AC-23・長時間安定性・複数モニター/DPI・研究者本人の受入・大規模負荷試験は対象外。

### 実測結果

Design WorkbenchへProject/LibraryのsequenceをHeavy/Lightとして明示選択し、新candidateへ2 componentを追加するpair作成を実装した。mixed AA/DNAと既存candidate名は拒否。同一sourceはwarning後に利用可能とし、Library metadataやsourceがreview後に変わればsignature照合で保存を拒否する。各componentには元sequence/Feature、元のsource hash・ID・候補/Library名、相手chain、意図、pair IDをDesign historyとして保存する。previewはsource hash、length、Feature数、折りたたみ可能なFeature type/label/location、CDSのsource translation、両sequenceを表示する。sequenceとFeature全体をWebViewへ送らず、保存時はsourceのFeatureを完全保持する。structures/測定値はpair候補へ移さず、compatibility推定を表示しない。

合成DNAのProject HeavyとProject Light（同一peptide translation `MPMA`、synonymous DNA異なり）を用い、source版・配布EXE双方でrole選択、preview内のFeature type/label/location展開、source hash/CDS translation、正確な両sequence、2件FASTAのnative save、Project保存、別プロセス再開後の再export/reimportを確認。両方`pass=true`、page errors 0、正常終了、WebView2 158.0.4370.61。[source JSON](docs/evidence/windows/priority-four/design-chain-pair-20261209/source-gui/chain-pair-replay.json)・[source controls](docs/evidence/windows/priority-four/design-chain-pair-20261209/source-gui/chain-pair-controls.png)・[source preview](docs/evidence/windows/priority-four/design-chain-pair-20261209/source-gui/chain-pair-review.png)・[package JSON](docs/evidence/windows/priority-four/design-chain-pair-20261209/package-gui/chain-pair-replay.json)・[package controls](docs/evidence/windows/priority-four/design-chain-pair-20261209/package-gui/chain-pair-controls.png)・[package preview](docs/evidence/windows/priority-four/design-chain-pair-20261209/package-gui/chain-pair-review.png)・[GUI replay](tests/design_chain_pair_replay.py)・[regression tests](tests/test_design.py)。Backend testsはProject/Library横断でDNA feature保持、同一AA source warning、mixed kind・既存候補・stale Library metadata rejectionを照合。`test_design.py` 57件、全回帰357件（20.79秒）、JS構文pass。最新版の配布物からもGUI再走pass。

`build.ps1`完了。runtime license snapshot 40 distributions/77 files/292,771 bytes。更新後のEXE 14,169,299 bytes（SHA-256 `B708455234D7639902D65746153D61DB248FE871EDEA4D0CD011149AEDCC6E57`）、ZIP 51,151,657 bytes（SHA-256 `9B3C17D627F4737E83BA7296BC61A180276CAC723C0891ACA62BB32412591172`）。build 47,595,224 bytes、dist 172,300,979 bytes、pair source/package evidence 279,703 bytes。GUI再走後C:空き1,137,037,312 bytes。`proxy_tools`のlicense本文を取得できない警告は継続し、補足notice 1件のみ検証済み。

GUIは合成15 nt DNAのみ。研究抗体の実Heavy/Light pairing、鎖番号付け/構造対応、生物学的互換性、binding/発現/機能は未評価。R-12/R-14/R-36、AC-16/17、V-09/12の部分証拠であり全受入合格ではない。研究者本人の受入、AC-23、長時間安定性、複数モニター/DPI、大規模負荷試験は対象外。

## 2026-12-09 優先③ 現行配布版で公開抗体の分離窓を再検証

### 変更前の検証範囲

Q5・Q9・Q17・Q19・Q20・Q33・Q34、R-08・R-09、AC-17・AC-18、V-09・V-11・V-17。今回更新した配布版が実際の公開研究値・実験座標を用いた分離窓経路を維持するか、Plot→候補→配列番号→構造座標、sequence rangeの双方向同期、独立native window、camera、保存再開、Dockを確認する。対象は既定の公開2H2/3C1 workflowと小規模synthetic境界再走。AC-23、研究者本人の受入、複数monitor/DPI、大規模負荷試験は含めない。

### 実測結果

現行source版と、直前にbuildしたWindows配布EXEの双方で `tests/public_detached_panes_replay.py` を実行し、双方`pass=true`、page errors 0、WebView2 158.0.4370.61を確認。公開値は2H2 `0.025 µg/mL`、3C1 `0.508 µg/mL`。3C1のIMGT 58→sequence 53→7DCC author Chain A 53、2H2のIMGT 58→7DK4 author chain a 53、CDR3 range 96–108の13/13座標化を確認した。7DCC上で未観測のsequence position 1は座標へ割り当てず、structure click→sequence position 54の同期を照合。Plotから2H2を選び、構造参照、sequence、測定値へ戻る経路も一致した。

Sequence/Structure native windowを同一monitor上に横並びにし、8値cameraの双方向同期、candidate切替後の個別camera復元、選択範囲・候補・camera・window geometryの別プロセス再開、非表示中の選択保持、Dock後の4ペイン復帰を確認。geometryはprimary work area 1536×976上で各768×976。別の現行配布版synthetic replayでも範囲逆ドラッグ、Plot起点の候補選択、座標なしcomponent、820×600 pane resize、閉じるボタンからのDockを確認した。

集約証拠は[公開workflow JSON](docs/evidence/windows/priority-three/detached-public-current-20261209/summary.json)、[公開source/package GUI](docs/evidence/windows/priority-three/detached-public-current-20261209/)、[synthetic source/package JSONと必要画面](docs/evidence/windows/priority-three/panes-current-20261209/)、[`public_detached_panes_replay.py`](tests/public_detached_panes_replay.py)、[`panes_replay.py`](tests/panes_replay.py)。PDB座標は再走中にRCSBから読み込み、テストの一時領域が終了時に削除した。PDBのURL、byte数、SHA-256は集約JSONへ記録。重複する成功スクリーンショットのみ今回作成した証拠folderから整理し、受入説明に必要な表示と再開/復帰の画面は保持した。

本結果はこの公開workflowと現行Windows配布物に対する部分検証で、AC-17/18、R-08/09、V-09/11/17全体の合格ではない。単一monitorでの実測のみで、複数monitor/DPIは依頼者指定により未実施。`proxy_tools`のlicense本文不足は引き続きbuild時の未解決事項。

## 2026-12-09 優先④ 公開3C1配列のHeavy/Light pair（変更前スコープ）

Q6・Q15・Q26、R-12・R-14・R-36、AC-16・AC-17、V-09・V-12。公開7DCC由来の同一3C1 candidate内のHeavy/Light AA componentをDesignで明示選択し、新candidateを作る。正常例はsource sequenceのexact一致、長さ、source fileと個別sequenceを区別したhash、source/partner/intent/pair IDの履歴、2-record FASTAのnative save/reimport、別プロセス再開後の同一配列と再出力をsource GUI・現行配布EXEの両方で確認する。境界は元の3C1測定値・実験構造が新candidateへ転記されず、source候補とその値・structureが保持されること。PDB内同一Fabの配列を利用するが、pair操作はaffinity、発現、機能、抗原特異性を予測しない。AC-23・研究者本人の受入・複数monitor/DPI・大規模負荷試験は対象外。

### 実測結果

7DCCから得た公開3C1 Heavy/Light（222 aa / 214 aa）を用い、source版と最新版Windows配布EXEの両方でpair preview、source file/sequence hash確認、完全配列確認、保存、native paired FASTAの出力・再Import、Project再起動後の再出力を確認。双方pass、page errors 0、WebView2 158.0.4370.61。両chainは同一multi-record FASTA由来なのでsource file SHA-256は同じ`6ecf2b2840b86abbbc1173b55f9a5201b0129d6efe6e9eb380ae4cb7c0f99e11`だが、Heavy sequence SHA-256 `0c4e5ae3ba547e7f320bbaa0dc6e45c549d49c34a5090da470689b016261ac83`とLight `77107f385b1a1f6830edb3c5e2c937cbff074dfb677d9a1fff6cc7cfa4ebe03a`は異なることを確認した。誤読を避けるためpreviewはProvenance hashesを展開表示し、履歴はsource file hashと両sequence hashを個別表示する。

保存後も元3C1の測定値`0.508 µg/mL`と2件の実験structureはsource candidateに留まり、新候補の測定値0件・structure 0件を照合。2 chainの設計履歴・pair ID・intentは保存される。証拠は[集約JSON](docs/evidence/windows/priority-four/public-chain-pair-20261209/public-chain-pair-replay.json)、[source GUI](docs/evidence/windows/priority-four/public-chain-pair-20261209/source/)、[配布版GUI](docs/evidence/windows/priority-four/public-chain-pair-20261209/package/)、[`public_chain_pair_replay.py`](tests/public_chain_pair_replay.py)。先行するsynthetic annotated DNAのsource/package replayも[既存証拠](docs/evidence/windows/priority-four/design-chain-pair-20261209/)でpassを再確認した。

全回帰357件（20.77秒）、JS構文、`git diff --check` pass。`build.ps1`のruntime license snapshot 40 distributions/77 files/292,771 bytes。EXE 14,169,299 bytes（SHA-256 `B708455234D7639902D65746153D61DB248FE871EDEA4D0CD011149AEDCC6E57`）、ZIP 51,154,646 bytes（SHA-256 `908F682346554D8AE8F83E5DF7BF66AF4A1F89241BF6882D95BABC14ED4DF9B2`）。build 47,595,340 bytes、dist 172,304,748 bytes、pair public evidence 261,631 bytes。再走後C:空き1,120,247,808 bytes。`proxy_tools`のlicense本文未提供警告は継続。

これは公開3C1の配列引き渡し経路であり、新しいpairの機能・結合・発現・抗原特異性を示さない。R-12/R-14/R-36、AC-16/17、V-09/12の全条件や研究者本人の受入合格ではない。

## 2026-12-09 Antibodiesのテキスト検索と階層表示（変更前スコープ）

Q36・Q37、R-15・R-16・R-24、AC-12。対象はローカルProjectのAntibodies一覧と、選択中componentのSequencesペイン。テキスト検索入力はcandidate名、component名、候補メタデータ（notes等）、Design intent/operation reasonを検索し、親candidateを表示対象にして配下の全componentを残す。候補や残基の選択状態は検索で変更しない。DNA/AA motif検索は既存のSequencesペイン内 `Find motif` に分離し、検索scopeに `Whole sequence` と `Selected range` を用意する。正常例はDesign intent/notesにある語で候補を絞り、全配列または利用者が選んだ配列範囲内で完全一致motifを強調して選択位置へ移動し、次/前ヒットでも同範囲を維持すること。同じmetric/unit/method/conditionsと `Whole CDS` regionを持つ鎖別CAI/tAIは1列にそろえ、値をそれぞれのcomponent子行へ示す。component ID・component label・CDS feature/sourceは個別に保持する。抗体全体の値は親行だけに残す。境界例は候補名/component名以外の文字列、検索0件、選択範囲なし、motifが選択範囲をまたぐ場合、複数hit、環状DNAのorigin跨ぎ、同一componentに複数CDSがある場合で、テキスト検索が配列文字列やDesignのbefore/after配列を走査しないこと、異なるregion/条件/方法の値を同列に混ぜないことを確認する。類似性・定量指標検索、Reference横断検索、設計意図を推論する検索は追加しない。V-09等の座標検証は今回の一覧検索・表示経路の対象外。RegressionはWindows Python 3.12標準手順を使い、source GUIで検索と親子行を確認する。配布再ビルドはC:空き容量の実測後に、AGENTS.md記載の1 GiB preflightを満たす場合のみ実施する。

### 実測結果

`project.measurements()`が算出系列のregionにcomponent名を重複埋め込みしていたため、CAI/tAIのHeavyとLightが別列に分かれていた。regionを`Whole CDS`とし、鎖の識別はcomponent ID・component label・sample/CDS featureで保持するよう変更。これにより同一method/conditions/sourceの鎖別値を共通列の各子行に並べ、candidate-level observationは親行だけに残す。R-17の対象・由来・単位・計算条件は維持した。Antibodiesの`Text search`は候補名、構成要素名、候補metadata、Design intent/operation reasonのみを部分一致検索し、sequence文字列やDesign before/after配列を検索対象にしない。検索時は親行配下のcomponent行と既存選択を維持し、表示件数/全件数と0件状態を示す。Sequenceの既存`Find motif`をDNA/AA検索と明示した。

全回帰357件（19.71秒）、codon metric対象18件（1.12秒）、JavaScript構文、Python AST、`git diff --check`がpass。合成Projectのsource GUI初回/別プロセス再開は両方`pass=true`、page errors 0、WebView2 158.0.4370.61。合成IgG/VHH/多重特異性/ADCを親行・子行で表示し、候補値が親行だけに残ること、同じCAI/tAI列にHeavy 0.776774/0.327842、Light 0.704633/0.257774を出し、他のDNA子行にも値、AA成分には適用なし`—`を示すことを確認。[初回画面](docs/evidence/windows/priority-one/text-search-hierarchy-20261209/source/source-initial.png)・[再開画面](docs/evidence/windows/priority-one/text-search-hierarchy-20261209/source/source-reopen.png)。

大文字の`REPORTED NOTATION`でADC notes、小文字語`paratope variants`でVHH Design intentを検索し、検索中も候補/残基選択は変わらない。テキスト`ATG`は0件だが、DNA motif検索は位置1・8・31の3件を強調・移動し、次/前ヒットで復帰。Selected rangeでは実画面上のポインタドラッグで範囲1–10を選び、`ATG`を1・8で検出、次/前ヒットで8/1へ移動しても範囲を保持した。範囲1–7では8のhitを除外し、範囲未選択時は検索を実行せず選択を促す。検索scopeの選択肢が切れずに見えることも再撮影で確認した。AA motif `MADE`は1/1、`YYYYYY`は0件で選択位置を動かさない。[範囲検索画面](docs/evidence/windows/priority-one/text-search-hierarchy-20261209/source/source-reopen-selected-range-search.png)、[集約JSON](docs/evidence/windows/priority-one/text-search-hierarchy-20261209/source/summary.json)、[GUI再走スクリプト](tests/component_hierarchy_replay.py)。

入力と値は合成fixtureのみで、実抗体データ・科学的効果・現行配布版GUIは未確認。円状origin跨ぎの再試験、Project横断・Library/Reference検索、similarity/metric検索、R-24の全着色手段も未確認である。このsource GUI実測はR-15/R-16/R-24、AC-12全体の合格を意味しない。再計測したC:空きは約1.04 GiBでAGENTS.mdのbuild最低preflight 1 GiBをわずかに上回るだけのため、作業領域を圧迫する再ビルドは見送り、現行配布版は未検証のまま記録する。今回キャッシュ・利用者データ・既存受入証拠は削除していない。

## 2026-12-09 優先② 公開C098/C099測定値からPlot・配列・構造を往復（変更前スコープ）

Q3・Q5・Q7・Q19・Q29・Q35、R-08・R-09・R-17・R-18・R-25・R-27・R-34、AC-06・AC-17・AC-24・AC-25、V-09・V-11・V-17。既存公開測定CSVのC098 1551 ng/mL/C099 27 ng/mLと同じ論文由来の7N3G/7N3H mmCIFだけを入力に使い、現行source GUIでProjectへ受領、PlotからC099を選び、C099 Heavy 27 Ile/C098 Heavy 27 Pheの配列差、IMGT 28/CDR1、author H:27、各実験構造へ移動する。Plotへ戻り、Project再開後の値・選択・参照文脈、CSV/SVG/PNG出力と出典を照合する。正常例は公表された値・単位・条件・summary n=2を保持し、同じ対象を行き来できること。境界例は個別replicate/error/raw curveがないこと、C099が7つの重鎖差を持つ自然成熟抗体でF27I単独効果を示さないこと、座標未観測位置を補わないこと。公開PDB取得は検証スクリプト一時領域に限定し、研究者資料は送信しない。source初回/再開を検証し、現行配布版・AC-23・研究者本人受入・複数monitor/DPI・大規模負荷はこの再走対象にしない。buildはC:空きの余裕を再測定して判断する。

### 実測結果

現行source版を2プロセスで起動し、両方`pass=true`、page errors 0、WebView2 158.0.4370.61。公開記録はC098 1551 ng/mL/C099 27 ng/mL、Reference measured / Mean / n=2 / Wild Type (B)と同一条件・出典で表示。報告のないerror・replicate・event timeは補わない。PlotからC099を選択し、Heavy chain 27 IをC098の27 Fへアライン。独立照合で230 aa全長・gapなし・一致率96.96%・重鎖差7件を確認し、position 27をIMGT 28/CDR1へ対応付けた。RCSB mmCIFのpolymer-to-author tableと観測原子を別に照合し、7N3G/7N3Hのauthor H:27と配列27の対応が一致。両構造上のposition 27へ移動してPlotへ戻り、1551/27の値を維持した。

別プロセス再開後も2値・参照文脈・Structure最大化・Project note・C099復帰を照合。出力CSVは再開前後とも2,112 bytes・同一SHA-256で、観測2行と報告summary2行、条件・出典・値・単位を保持。Plot PNG 1920×1200、Sequence SVGはposition 27・両候補名・表示alignment列、Structure PNG 1598×734を検査。[集約JSON](docs/evidence/windows/priority-two/ac06-c098-c099-current-source-20261209/summary.json)、[配列差とPlot・構造](docs/evidence/windows/priority-two/ac06-c098-c099-current-source-20261209/source/aligned-f27i.png)、[再開後のPlot・構造](docs/evidence/windows/priority-two/ac06-c098-c099-current-source-20261209/source/neutralization-plot-after-reopen.png)。

この公開データ経路はsource版の部分実測であり、R-08/09/17/18/25/27/34、AC-06/17/24/25、V-09/11/17全体を合格としない。C098/C099は自然成熟ペアで、F27I単独の因果効果を示す実験ではない。raw curve、replicate/error、条件違い、実研究者受入、現在の配布版は未確認。7N3G/7N3Hだけを一時領域へ取得し、プロセス終了後に同prefixの一時ディレクトリが0件であることを確認。研究資料は送信していない。再走後C:空きは1,114,025,984 bytes。buildは行わず、distの実行ファイルは前回ビルド時のままである。

## 2026-12-09 優先② GDPa1実データでのCAI/tAI系列識別回帰（変更前スコープ）

Q3・Q5・Q21・Q29・Q35、R-08・R-16・R-17・R-21・R-23・R-27・R-32、AC-07・AC-14・AC-17・AC-24、V-07・V-09・V-11・V-17。入力は作業領域に既存の公開GDPa1 CSVと対応mmCIF（`tmp/gdpa1/`）で、研究者の資料は使わない。現行source GUIで9候補の公表測定値とHeavy配列/CDSのCAI/tAIを同一Projectで観察し、component・sample・CDS feature・出典・条件・単位を保持したままPlot→配列差/番号→実験構造、保存・別プロセス再開、CSV/FASTA/XLSX/PNG出力まで確認する。Regionは生物学的範囲の`Whole CDS`として保持し、component名をRegionに重複挿入して系列を分断しない。正常例は9候補の算出値・出典・component一致と保存後の再現。境界はHeavy/Light componentを取り違えないこと、未報告Titer誤差/replicate/nを空欄に保つこと、配列対応が一意でないcetuximab構造を未結合とすること。現行配布版・AC-23・研究者本人受入・複数monitor/DPI・大規模負荷は対象外。再走出力は一時領域へ置き、必要なGUI/データ証拠だけを保持する。

### 実測結果

`gdpa1_real_data_replay.py`に残っていた旧`Region`文字列を2箇所とも`Whole CDS`へ更新。実Projectの各CAI/tAI行は`Component=Heavy chain DNA`、sample/CDS feature・source hash・Human reference conditionsを別々に保持する。スクリプトは合成値を補わず、エクスポートとProject再開後にこの識別を検査する。

公開GDPa1 9候補・27 reported measurement rowsで現行source GUI初回/別プロセス再開が両方`pass=true`、errors 0、WebView2 158.0.4370.61。9候補のCAI/tAIを保存・再開し、Results CSV 72行に18算出指標を出力。候補・component・feature・file hash・値・単位・source・Human conditionsを照合し、未報告Titer sample/error/nを空欄のまま保持した。FASTA 466 aaをsource配列と照合し、SEC×HIC workbookは9候補18 recordsとProject値を照合。Titer、Titer×CAI、SEC×HICのPNG、IMGT 58/CDR2のT/P配列差、実験構造、codon/Project再開後画面を確認した。IMGT 58の配列差を含む重鎖alignmentは複数最適解のため残基移送不可の警告を保持。配列-構造mappingが不成立のcetuximabは構造未結合のままとした。[集約JSON](docs/evidence/windows/priority-two/gdpa1-real-data-current-source-20261209/summary.json)、[IMGT 58配列差と構造](docs/evidence/windows/priority-two/gdpa1-real-data-current-source-20261209/source/imgt-58-sequence-structure-difference.png)、[再開後4ペイン](docs/evidence/windows/priority-two/gdpa1-real-data-current-source-20261209/source/workspace-after-restart.png)、[結果CSV表示](docs/evidence/windows/priority-two/gdpa1-real-data-current-source-20261209/source/gdpa1-calculated-results-export.png)。

これは公開9候補を用いたcurrent source GUIの部分検証で、AC-07/14/17/24等の全体合格・因果/予測妥当性・研究者本人受入・配布版は未確認。GDPa1 sourceファイルはローカル既存データから読み、ネットワーク取得なし。再走時に作成したProject/WebView一時データは`TemporaryDirectory`終了後に消え、prefix一致ディレクトリ0件。選別したsummary JSONと8画面だけを保持した。再走後C:空き1,099,362,304 bytes。1 GiB build最低値を約18 MiB上回るだけのため配布再ビルドを行わず、distは未更新。

## 2026-12-09 V-04 公開SnAggR 4構造のSAP独立算術照合（変更前スコープ）

根拠は聞き取りQ2-1・Q3-1・Q24・Q33・Q35・Q42、要求R-23・R-25・R-27・R-32、受入AC-08・AC-15・AC-17・AC-24、技術検証V-04・V-09・V-17。既存の公開SnAggR GUI再走は、4つのbH1-Fab候補について報告AUC dimer fraction、候補ごとの完全な重鎖/軽鎖配列対応、実験構造、明示したLight-chain contextを含む静的Heavy-chain SAPをPlotsで結んだ。一方、SAP値は同じ製品計算関数が返す値であり、4構造すべてで数値式と残基別トラックを独立照合していない。

入力は既存の公開6MXR/6MXS/6MY4/6MY5 mmCIF（`tmp/snaggr/`）と再走で確定した候補配列・author H/L対応。製品の静的SAP結果を既存の全探索・距離式参照計算と照合する。参照側は空間セル事前選別を使わず、Heavy-chain各原子について選択したH/Lの完全側鎖原子を明示的に距離判定する。出力は対象鎖H、明示context鎖L、各配列位置の対応/採点数、構造全体の正の原子SAP合計、残基値、絶対差、座標SHA-256だけを含む集約JSONとする。研究者データは入力しない。mmCIF・配列・測定値・Project・生画面を複製または外部送信しない。

正常例は4構造すべてで、製品計算・保存済み/GUI表示・独立参照の構造ハッシュ、mapping/scored position数、残基トラック、総和が一致すること。総和差の許容値は1e-10、残基別差は1e-12とする。境界例は配列/author位置不一致、context鎖欠落、未観測位置、不完全側鎖を誤対応・補完・採点せず、入力hash違いは照合前に停止すること。AUC dimer fractionと静的SAPは同じ候補単位で観察可能な記述値として保持し、4点から因果・予測・統計的有意性を主張しない。変更対象は検証ハーネスと集約証拠だけとし、製品のSAP定義・閾値・UI・計算値は変えない。長時間/大規模負荷試験と配布再ビルドは行わない。

### 実測結果

`tests/sap_independent_reference.py`の直接式参照を明示context鎖へ拡張し、`tests/snaggr_public_replay.py`で同じ4つの公開mmCIFを用いて、候補ごとのHeavy H/Light L配列対応、GUIのSAP、SQLite保存値、全残基トラックを比較した。source GUI初回と別プロセス再開は成功し、JavaScript例外0、外部HTTP要求0。4候補のAUC Plotは4組を表示し、`Pearson r (descriptive) 0.488`と記述統計表示を確認した。合成単一残基fixtureで直接式値が製品値と一致することと、自己context・不存在context・非タンパクcontextの拒否も回帰試験に追加した。SAP固有16件、全回帰361件（22.28秒）が成功。[集約JSON](docs/evidence/windows/priority-two/snaggr-context-sap-independent-20261209/summary.json)、[AUC×SAP Plot](docs/evidence/windows/priority-two/snaggr-context-sap-independent-20261209/auc-vs-context-sap.png)、[再開後画面](docs/evidence/windows/priority-two/snaggr-context-sap-independent-20261209/workspace-after-restart.png)。

| 構造 | AUC dimer fraction | 静的Heavy H SAP | Heavy 対応/採点 | Light L 対応 | 総和差 | 最大残基差 |
|---|---:|---:|---:|---:|---:|---:|
| 6MXR | 86.1% | 52.9658851759433 | 219/219 | 218 | 2.13e-14 | 1.11e-16 |
| 6MXS | 93.0% | 55.4559378277208 | 217/217 | 218 | 1.28e-13 | 1.11e-16 |
| 6MY4 | 89.2% | 49.7320734418742 | 223/223 | 218 | 1.42e-14 | 5.55e-17 |
| 6MY5 | 93.5% | 53.5288699825908 | 222/222 | 218 | 2.84e-14 | 5.55e-17 |

各値は製品計算・保存値・独立直接距離式で許容値内に一致した。参照側は製品の空間セル事前選別を使わないが、Biopython Shrake–Rupley SASA、原子半径、1.4 Å probe、960点、疎水性係数およびALA-X-ALA参照面積を共有するため、SASA engine/parameterization自体の独立検証ではない。AUC値の候補別試料ロット、誤差、n、反復数は原報表から不明のまま。4件の記述比較で因果・予測・統計的有意性は主張せず、AC-08/V-04全体も未合格のまま維持する。検証はsource版のみで、distは本変更を含まない。再走直後C:空きは約1.10 GB、build.ps1の1 GiB最小余裕を大きく超えないため再ビルドしなかった。

## 2026-12-09 Q22/R-23 抗原抗体の構造近接残基（変更前スコープ）

根拠は聞き取りQ22・Q24、要求R-23・R-25、受入AC-17、技術検証V-09・V-10。Q22は抗原と抗体の相互作用残基を配列/構造上で見たいと述べ、R-23は位置依存注釈、R-25は構造内の抗原表示を求める。製品から結合の実験証明や親和性を導出せず、登録座標に対する選択鎖と明示された相手蛋白鎖の重原子間距離が5.0 Å以下である残基対を「Interface proximity」として表示する。距離条件はGUIに常時明示し、選択中配列残基・構造上の相手残基・著者番号を往復させる。

入力は公開実験複合体1N8Z mmCIF、厳密に配列対応した選択protein chain、利用者が明示する別protein chain。正常例はtrastuzumab Heavy chain BとHER2 chain Cの座標から、距離≤5.0 Åの全残基対を独立直接距離参照と照合し、配列track選択で標的残基と相手chain残基を構造表示し、Project保存・新プロセス再開後に同じ近接結果を再表示できること。境界例は同一chain、存在しない/非protein chain、選択鎖の未対応author残基、occupancy 0/欠落座標を補完しないこと、閾値ちょうど、境界より外の距離であり、未観測配列位置を補わない。残基の他原子が欠落している場合も、実在座標の重原子だけから得た近接として限定表示する。

変更は既存の配列feature track・構造表示・Project view stateを再利用し、専用相互作用DB、化学結合推定、binding/affinityスコア、複合体予測は追加しない。この実測は幾何学的な近接表示の一構造例であり、実験的相互作用の同定、Q22/R-23/R-25全体、AC-17、V-09/10全体の合格を意味しない。研究者の実資料は用いず、配布版再ビルド/再走はC:の空き余裕が不足するため保留する。結果と残課題は実走後に追記する。

### 実測結果

`structures.interface_contacts`で利用者が明示した相手protein chainに対する観測済み重原子の残基対を計算する。閾値ちょうど5.0 Åは含め、occupancy 0・水素/重水素・欠落座標は含めない。選択対象鎖は保存済みmappingをmmCIF/PDB原本から再計算して完全一致させ、相手鎖は配列位置へ推定割当てしない。選択時は相手残基も配列trackに著者chain/残基番号と最短距離を示し、配列側の密集位置は`Select interface residue`から確実に選べるようにした。選択した全残基対を3Dへ強調表示して周辺へ拡大し、カメラ・相手chainの選択をProject viewに保存・復元する。

公開RCSB 1N8Z mmCIF（845,613 bytes、SHA-256 `9f22f02b6e514de56dab8a48bc31a16302a51397779e64c398ad3a7f05cb19a2`、X-RAY DIFFRACTION）でtrastuzumab Heavy chain B↔HER2 chain Cを両方向から確認した。製品のNeighborSearch結果を、生mmCIF atom-site座標に対する別実装のchunked direct-distance総当たりと全残基対・最小距離で照合。B→Cは10 target positions/25 residue pairs、C→Bは11/25で一致し、最大最短距離差は6.54e-6 Å。source GUI初回2件と別プロセス再開はすべてpass、JavaScript例外0、WebView2 158.0.4370.61。Sequence markerおよび密集interface residue selectorから配列位置、著者番号、3Dの相手鎖残基へ移り、両チェーン間を往復した。再開後もB→Cの25対と10位置、選択位置33、cameraを復元した。画面を目視確認済み。[集約JSON](docs/evidence/windows/priority-four/interface-contact-track-20261209/source/summary.json)、[Heavy→HER2](docs/evidence/windows/priority-four/interface-contact-track-20261209/source/interface-heavy-to-her2.png)、[HER2→Heavy](docs/evidence/windows/priority-four/interface-contact-track-20261209/source/interface-her2-to-heavy.png)、[再開後](docs/evidence/windows/priority-four/interface-contact-track-20261209/source/interface-after-restart.png)、[GUI再走](tests/public_interface_contacts_replay.py)。

初回GUI走査で密集したHER2位置のマーカー同士がポインターを遮る問題を発見したため、全位置を著者番号・距離付きで選択するリストを加えて再走した。幾何近接はPDBに存在する座標の記述であり、binding evidence・親和性・エネルギー評価ではない。一公開複合体の部分確認に限られ、Q22/R-23/R-25、AC-17、V-09/10全体は未合格。他の抗体・抗原複合体、残基の欠落を含む全条件、配布版、研究者本人受入は未確認。C:空き容量はbuild.ps1の1 GiB最低値を下回ったため配布再ビルドを行わず、今回のsource変更を含むdist GUIは未確認。実行後の全回帰は368 passed（21.32秒）、pytest cache/bytecodeを残さないrunnerの一時領域は終了時に解放された。実行後C:空きは1,069,576,192 bytes（0.996 GiB）。

## 2026-12-09 Q2/AC-02 公開3抗体のCDR・FR番号付き比較（変更前スコープ）

根拠はQ2、R-19・R-22、AC-02、V-07・V-09。研究者本人は固定した解析順序を持たず、抗原認識の差ではCDR/FR配列の番号付き整列と配列ロゴを使うと述べている。現行の公開抗体比較GUI経路を拡張し、3件を同じ番号体系で登録してFR1/CDR1/FR2/CDR2/FR3/CDR3/FR4を切り替え、差異・領域別一致度・残基頻度ロゴを見て、選択位置を元配列/実験構造へ戻す。

入力は公開1IGT・1MCPの構造由来鎖と公開AAA58746.1配列であり、プラスミド全体または研究者案件と同一視しない。正常例は完全な同鎖型ドメイン3件で全7領域を比較でき、分母と欠番が可視であること。境界は欠番/不一致長を一致残基として数えないこと、短い非抗体配列へ誤番号を付けないこと、選択残基を元配列・author座標へ正しく対応すること。変更はGUI再走と比較証拠に限定し、番号付けアルゴリズムと領域境界定義は変更しない。
### 実測結果

公開RCSB配列・座標1IGT（Heavy 444 aa）、1MCP（Heavy 222 aa）、NCBI AAA58746.1（Anti-digoxin 135 aa）を用いたnumbering_replay.pyのsource GUI初回/再開はともにpass=true、JavaScript例外0、WebView2 158.0.4370.61。FR1/CDR1/FR2/CDR2/FR3/CDR3/FR4をすべて切り替え、番号付き3候補行、領域ごとの一致率分子/分母、残基頻度ロゴ列を照合した。1IGT対1MCP / 1IGT対Anti-digoxinの一致率は順に、FR1 23/25・14/25、CDR1 7/8・4/8、FR2 12/17・9/17、CDR2 2/8・3/7、FR3 22/38・20/38、CDR3 3/11・4/9、FR4 10/11・10/11。ロゴ列数は25・9・17・10・38・13・11。1IGTのIMGT 58→配列位置53→実験構造author D:52Aを確認した。2FB4由来の19残基CDR3挿入順と2 aa短配列のunassigned境界も既存再走で維持される。[集約JSON](docs/evidence/windows/priority-two/ac02-numbered-region-current-source-20261209/source/summary.json)、[3候補比較とロゴ](docs/evidence/windows/priority-two/ac02-numbered-region-current-source-20261209/source/three-antibody-cdr-fr-logo.png)、[残基から構造への選択](docs/evidence/windows/priority-two/ac02-numbered-region-current-source-20261209/source/selected-coordinate.png)、[再走スクリプト](tests/numbering_replay.py)。

独立回帰はtests/run_suite.py tests/test_numbering.py tests/test_regions.pyで7 passed（0.92秒）。直前の製品変更を含む全回帰は368 passed（21.32秒）。公開FASTA/mmCIFは試験一時領域へ取得し終了時に破棄。集約JSONには入力ファイルhashと選択配列hashを記録し、保持する画面は2枚に絞った。本確認は既存公開タンパク質配列と1IGT構造での比較で、3件のプラスミド受領・任意GOI選択・測定値との連動・研究者本人受入を実証しない。AC-02、R-19/22/23、V-07/09は部分確認のままであり、製品全体または各要求の合格ではない。

C:空き容量は直前の1,007,108,096 bytes（0.938 GiB）から最終確認時341,839,872 bytes（0.318 GiB）に減少。今回の試験一時領域は0件だが、約0.62 GiB減少の発生源は特定できていない。空きが低いため以後のGUI再走・ビルドを止めた。利用者データやキャッシュの削除は行っていない。

## 2026-12-09 Q1/Q2/R-04・R-11・R-19・R-20・R-33 AC-02/03: 注釈付きCDSから候補タンパク質を登録（変更前スコープ）

**今回の変更前スコープ:** 根拠はQ1/Q2原文、R-04/R-11/R-19/R-20/R-33、AC-02/AC-03、V-02/V-07/V-09/V-12。対象はSequencesで選択中のローカルGenBank/SnapGene DNA componentと、`imports.read_feature`が塩基・鎖・読み枠・翻訳表・source translationを検証した一つのCDS。現状は翻訳trackと既存の同一候補内AA配列への完全一致ナビゲーションを持つが、受領したプラスミドのCDS翻訳を独立AA componentとしてProjectへ直接登録する操作がなく、プラスミドしか受領していない候補を抗体配列比較・構造対応へ渡すにはファイル書き出し/再取込が必要。実装は選択CDS翻訳を利用者が明示したcomponent名で同一candidateへ登録し、source component ID、CDS index・label・location、coding条件、元ファイル名/hash、翻訳hashをローカルProjectに保存し、既存codon↔AA往復操作を使う。シグナル配列の切除、GOI境界の推定、翻訳不一致/未検証CDSの採用は行わない。正常例は順方向・逆鎖・codon_start・joined CDSの検証済み翻訳を正確に登録・再開し、CDS選択からAA選択、元コドンへ戻れること。境界例は非CDS/不正index・未検証翻訳・空/重複component名・別候補への誤紐付けを拒否すること。表示文は両入力形式に正確であること（現状はSnapGene `.dna`由来にも「GenBank feature」と表示する）。ローカル試験/GUIのみで確認し、研究者資料を外部送信しない。C:空きは着手時約1.07 GiBのため再走256 MiB条件は満たすが、配布ビルド1 GiB条件に実運用余裕がない場合はbuildを行わない。

### 実測結果

`Desktop.register_cds_translation`はparserが検証済みとしたGenBank CDSだけを、利用者が指定した名前で元候補へ登録する。source component、feature index/location/parts、strand/frame/table、source-file SHA-256、翻訳SHA-256と長さをProjectに保存し、配列詳細で由来を表示する。登録後は既存のcodon↔AAリンクに同じ候補の新しいcomponentを渡し、元CDSの該当コドンへ戻る。重複名と未検証translationは保存しない。

`cds_codon_start_2.gb`（合成・非研究用、10 nt、`codon_start=2`）のsource GUI初回と別プロセス再開で、2 aa `MA`の登録、同一候補の保持、選択状態復元、元コドンへの往復がpass。両source GUI走査でJavaScript例外0。画面を目視し、再開後も形式を決めつけない「CDS feature」、位置、strand、frame/table、source/translation hashが表示されることを確認した。[集約結果・hash](docs/evidence/windows/priority-two/cds-to-protein-20261209/source/summary.json)、[登録入力](docs/evidence/windows/priority-two/cds-to-protein-20261209/source/cds-registration.png)、[再開後の由来表示](docs/evidence/windows/priority-two/cds-to-protein-20261209/source/registered-protein-after-reopen.png)、[GUI再走](tests/cds_translation_registration_replay.py)。

境界・逆鎖・joined CDS・frame offset・誤登録拒否を含む対象回帰12 passed、標準runnerの全回帰373 passed（27.50秒）、`node --check antibody_insight/ui/workbench.js`成功。製品入力は合成fixtureのみであり、SnapGene `.dna`からのCDS登録、研究者の実プラスミド、成熟境界/SP/GOI選択、3候補CDR/FR比較、測定値・構造・元Plotへ続く一連の実研究フローは未確認。従ってAC-02/03および関連R/Vは部分証拠のみで未合格。source版のGUI確認であり配布版再ビルド/GUIは未実施。実走後のC:空きは1.07 GiBでbuild最小余裕1 GiBにほぼ接するためbuildを見送った。

## 2026-12-09 Q1/Q2 AC-02/03 公開長鎖配列でCDS登録（変更前スコープ）

**今回の変更前スコープ:** 前項のCDS登録機能は10 nt・2 aaの合成例でのみGUI実証したため、Q1/Q2、R-04/R-11/R-19/R-20/R-33、AC-02/03、V-02/V-07/V-09/V-12の根拠として長鎖の実配列対で登録後も利用できるか確認する。入力はGDPa1 v1.2の外部保持CSVから公開Trastuzumab row GDPa1-230のheavy-chain DNA/protein対のみ。これは物理プラスミドや測定試料の完全な由来を証明せず、DNAの最初9 ntを除く境界はsource proteinへの完全翻訳一致で検証された導出境界として明記する。CSV原本と配列本文はリポジトリ/証拠へ保存・pushせず、一時プロジェクトも再走終了時に破棄する。正常例は検証済みCDSをDNAだけの候補へ登録し、全長翻訳hash/length/sequenceを公開protein列と一致させ、初期codon→登録protein→元codonと保存後の別プロセス再開を実画面で確認する。境界は公開proteinに一致しない/停止位置不正の翻訳を登録しないこと（既存の拒否回帰を再利用）。出力はCSV hash・行ID・由来境界・翻訳hash・GUI例外と必要最小限の画面のみ。差異が出た場合は登録・座標対応を修正し、なければ製品コードを増やさず証拠に限界を記録する。

### 実測結果

公開GDPa1 v1.2 CSV（SHA-256 `4fed9d17118d587a46b369e2dd40941f42506e40a7850d8d896de37742a29c37`）のGDPa1-230から1410 nt heavy-chain DNA/466 aa protein対を読み込み、DNA componentのみの候補を作成した。base 10開始のCDSは同じ公開proteinへの全長translation一致から導出した境界であり、元プラスミド上の実験注釈ではない。画面から翻訳を登録後、AA配列hash/長さの一致、同一候補への保存、codon→protein→source codon、別プロセス再開後の同じcomponent/座標への往復を確認。source GUI初回/再開はpass、WebView2 158.0.4370.61、JavaScript例外0、製品GUIからの外部HTTP 0。画面目視済み。[集約hash/判定](docs/evidence/windows/priority-two/cds-to-protein-gdpa1-20261209/source/summary.json)。スクリーンショット3枚は端末内の同フォルダーに保持し、配列断片を含むためremoteには送っていない。

CSVはアプリ実行中だけ一時フォルダーに置き、生成Project/CSVとも終了時に破棄した（該当一時フォルダー残存0件）。この確認はペア配列から導出したGenBank境界による1候補の全長翻訳登録であり、物理SnapGene plasmid、研究者案件、成熟境界/SP/GOI、CDR/FR比較、測定値/構造/Plotとの同一Project内の一連往復を実証しない。実画面初回/reopenで使ったpublic source pairはGenBankであり、SnapGene `.dna`のverified CDS登録は未確認。端末のアプリ一覧/標準配置確認でSnapGene Viewerは見つからなかった。従ってAC-02/03と関連R/Vは部分証拠のみで未合格。製品コードは追加変更なし。

## 2026-12-09 Q1 AC-02/03 V-02 SnapGene CDS終止注釈の検証（変更前スコープ）

**今回の変更前スコープ:** Q1/R-04・R-19・R-20・R-33、AC-02/03、V-02/V-09に関係するSnapGene `.dna` CDS読み込みで、公開Biopython fixture `pFA-KanMX4.dna` のfeature 6/7の翻訳拒否理由を分解する。file/sequenceをSHA-256で識別し、配列翻訳・translation qualifierの長さと一致を測り、feature 6の正常例は終止コドンを塩基から検証した上で終止記号をタンパク質componentへ入れずCDSとして使えること、feature 7の翻訳不一致境界例は未検証のまま拒否することを期待値にする。feature 6はsource UIから同じcandidateへ登録し、別プロセス再開後にprotein↔source codonへ戻ることまで確認する。続いてこの確認の再現経路を、backend準備Projectではなく、製品のファイル選択→`.dna` preview→confirmから始める。previewで元file名/構成・featureをレビューし、確定後に元binary SHA・DNA・annotationを一件として保存できること、同じ画面でWhole record→CDS注釈選択→個々の塩基へズームしてからcodon往復できること、別プロセス再開直後に同じDNA component/positionが戻ることを期待する。製品入力/出力は対象注釈、translationの可否・長さ、project登録可能性・保存後の選択/座標で、元ファイル・配列本文は一時保存のみにする。正常例と不一致/終止欠落境界例の小さな回帰を加える。SnapGene Viewer操作、抗体plasmidの意味付け、他featureの不一致を救済したとは扱わない。

### 実測結果

公開Biopython SnapGene fixture（file SHA-256 `73f034602def35033bb2cbaad43aec8b697f2a20f834f6192a821e203682905e`、3941 nt）で、KanR CDSのsource `/translation` は配列からの全翻訳270文字と一致し、最終文字`*`は有効な終止コドンだった。従来の`cds=True`翻訳は終止を除く269 aaを返すため、完全一致比較が正しい注釈を誤って未検証扱いしていた。source translationが正確に`protein + "*"`で、かつ塩基列から終止が検証された時だけ受け入れるよう変更し、登録タンパク質は269 aaのまま維持。終止なし配列への`*`付加と、1残基差異+`*`の注釈は未検証として拒否する。

製品のImportダイアログで`.dna`を選択し、feature previewを開いてから確定。1 candidate/1 DNA componentになり、保存binary SHAと全配列がparser入力に一致することをSQLiteで照合した。GUIのWhole record `1–3941 nt`からAnnotationsでKanR CDSを選び、sliderで`459–459 nt`へズームしてcodon 1へ移動。KanR (feature 7)を画面で明示選択し、base 459のATGから269 aaのタンパク質componentを登録、同じcandidate内保持・source codonへの復帰を確認。別プロセス再開直後、操作前にDNA component、position 459、1 nt visible range、CDS feature index 6が復元され、その後protein→source codonへ戻った。source GUI両プロセス`pass=true`、JavaScript例外0、外部HTTP要求0、WebView2 158.0.4370.61。保存後にCDS feature位置、鎖/frame/table、source file SHA、翻訳SHA/長さが画面表示されることを目視確認。[集約JSON](docs/evidence/windows/priority-two/snapgene-cds-terminal-stop-20261209/source/summary.json)、[Import preview](docs/evidence/windows/priority-two/snapgene-cds-terminal-stop-20261209/source/snapgene-import-preview.png)、[全長表示](docs/evidence/windows/priority-two/snapgene-cds-terminal-stop-20261209/source/snapgene-whole-record.png)、[codon 1へのズーム](docs/evidence/windows/priority-two/snapgene-cds-terminal-stop-20261209/source/snapgene-cds-before-registration.png)、[再開・由来](docs/evidence/windows/priority-two/snapgene-cds-terminal-stop-20261209/source/snapgene-cds-after-reopen.png)、[再走script](tests/snapgene_cds_registration_replay.py)、[境界回帰](tests/test_coordinate_integrity.py)。この公開fixtureの別CDS (AmpR)はsource translationと配列の不一致が残るため従来どおり拒否。fixture本体はGUI再走前後の一時領域だけに置き、作業領域への残存0件。

対象coordinate回帰15 passed、標準runner全回帰376 passed (25.38秒)、`git diff --check`成功。実験由来の抗体plasmidではなく、1つの公開SnapGene fixtureに限る。SnapGene Viewer操作、実抗体pDNA、成熟境界/SP/GOI選択、3候補CDR/FR比較、測定値/構造/Plotへの同一Project統合、配布EXE確認は未検証。AC-02/03・R/Vは部分証拠で未合格。

## 2026-12-10 Q1/R-04 AC-01/03 V-09 SnapGene翻訳不一致の取込表示（変更前スコープ）

**変更前スコープ:** Q1/R-04・R-19/R-20/R-33、AC-01/03、V-09/V-12に関係する既存`.dna`取込の正常例と境界例を再確認する。対象は公開Biopython `pFA-KanMX4.dna`（file SHA-256 `73f034602def35033bb2cbaad43aec8b697f2a20f834f6192a821e203682905e`）。正常例KanRは、終止を検証した269 aa translationを同一candidateへ登録し、全長から塩基/codonへ移動後、別プロセス再開して同じ座標と由来を復元する。境界例AmpRは、座標から得る翻訳よりsource qualifierが1残基長く、23残基後に1残基が挿入された形であるため未検証のままにする。Import previewにfeature名と不一致理由が見え、未検証CDSを登録しないことをGUIと小さな回帰で確認する。塩基配列本文は一時領域と端末内スクリーンショットだけに置き、コミットする集約JSONには本文を含めない。製品実装修正を要しない場合は既存の安全な拒否挙動を維持し、受入条件全体を合格扱いしない。

### 実測結果

AmpRのsource `/translation`は終止記号込み288残基、注釈座標から算出した翻訳は終止込み287残基。前後の完全一致を照合すると23残基後にだけ1残基分の挿入があり、parserは`Source translation differs from the calculated CDS.`として翻訳を未検証に保つ。terminal stopを持つ翻訳欄でも1残基余分なケースを小さな合成回帰に追加し、coordinate integrity試験16件が成功した。取込previewと配列paneの両方でAmpR名・不一致理由が表示され、登録ボタンが生成されないことを実GUIで確認。KanRは終止検証後の269 aaとして同一candidateへ登録され、全長→459 nt/codon 1→protein→source codonを操作し、別プロセス再開直後のDNA component・position・1 nt幅・CDS選択の復元後も同じ往復が成功。両GUI process pass、WebView2 `158.0.4370.61`、JavaScript例外0、外部HTTP0。[集約JSON](docs/evidence/windows/priority-two/snapgene-ampR-translation-warning-20261209/source/summary.json)、[Import previewのAmpR警告](docs/evidence/windows/priority-two/snapgene-ampR-translation-warning-20261209/source/snapgene-ampR-unverified-preview.png)、[AmpR未検証画面と登録不可](docs/evidence/windows/priority-two/snapgene-ampR-translation-warning-20261209/source/snapgene-ampR-registration-blocked.png)、[GUI再走](tests/snapgene_cds_registration_replay.py)、[境界回帰](tests/test_coordinate_integrity.py)。画面画像は配列本文を含むため端末内のみ。coordinate integrity試験16件、標準runner全回帰377件（26.84秒）pass、`git diff --check`成功。製品コード変更は不要で、既存の安全な拒否挙動を維持した。

この証拠は公開の非抗体plasmid 1件に限る。研究者の抗体pDNA、SP/GOIの生物学的境界、複数CDSから重鎖/軽鎖を選ぶ実データ、SnapGene Viewerとの相互互換、AC-01/03全体は未確認のまま。AC-02/03・R/Vは部分証拠で未合格。配布EXEは再ビルドしていない。

## 2026-12-10 Q1/R-04 AC-01/03 V-09 GenBank抗体plasmidのCDS文脈表示（変更前スコープ）

**変更前スコープ:** Q1/R-04・R-19/R-20/R-33、AC-01/03、V-09/V-12に関係する注釈付き円環DNAの取込・選択を実データで確認する。対象はNCBI GenBank `LT727560.1` `pQEB1sFv`（4204 bp、11 features）と`LT727364.1` `pQE2C11sFv`（4210 bp、11 features）。両者は`CDS` labelしか持たない一方、raw qualifierの`note`にはscFv、chloramphenicol resistance、ampicillin resistanceが記されている。既存GUIはqualifier noteをpreview/配列feature選択/円環mapに出していないため、利用者がどのCDSを抗体GOIとして読むか識別できない。raw labelとqualifierを変更・補作せず、取込preview、annotation list、map選択にnoteの出典情報を簡潔に表示する。正常例は2 plasmidを同じProjectへ取り込み、円環全長からscFv注釈へ移動し、同注釈のverified translation (249 aa / 251 aa)を同一candidate内で登録してsource codonへ往復、Project再開後にも選択と由来を復元すること。境界例はnote欠落・空欄では説明を作らず、Resistance CDS等の別注釈をscFv扱いしないこと。出力はSHA・長さ・feature位置/種類・translation長・登録candidate/selection/再開状態だけとし、塩基・タンパク質本文とGUI画像は端末内の一時領域に置く。実抗体の標的、機能、親和性や研究者本人の受入を主張せず、AC-01/03全体の合格ともしない。

### 実測結果

`desktop.py`の取込preview payloadにraw `note` qualifierを渡し、配列annotation一覧と円環map selectorでは元label/typeが汎用`CDS`の場合だけnoteを添えて表示するようにした。元のGenBank label/qualifierは変更・補作しない。GUIで2レコードのImport preview、3つのCDS注釈の区別、mapでのscFv選択、全長4204/4210 ntからposition 91へ移動し、verified CDS translation 249/251 aaを別componentとして各source candidateへ登録、protein/source codonを往復した。note欠落/空欄の境界では汎用`CDS`表示を保ち、説明を生成しないことも確認した。別プロセス再開後に2件目のcandidate・DNA・position 91・1 nt表示・CDS由来を確認して、同じsource codonへ戻った。初回/再開GUIはいずれも成功、WebView2 `158.0.4370.61`、JavaScript例外0、外部HTTP要求0。標準runner全回帰377件（26.24秒）成功、`git diff --check`成功。[集約JSON](docs/evidence/windows/priority-two/public-genbank-scfv-context-20261210/source/summary.json)・[GUI再走](tests/public_antibody_plasmid_replay.py)。preview、map、再開画面を含む画像は同`source/`フォルダーに保持し、配列本文を含むためcommit対象から除外する。

これは公開GenBankの細菌性scFv vector 2件での部分証拠。3抗体の実pDNA、抗原/機能/親和性、CDR/FR注釈と比較、source featureの生物学的境界、SnapGene Viewer相互互換は未確認。R-04/R-19/R-20/R-33、AC-01/03、V-09/12全体は未合格。配布EXEは未更新。

## 2026-12-10 Q1/R-19/R-22 AC-02/17 IMGT採番からsource codonへの公開scFv往復

**検証対象:** 直前のGenBank GUI再走で保存・登録した2つのscFv translationをIMGTで表示し、同じH-domain CDR3の比較列、配列位置、元のDNA codonが一致するかを見る。採番・chain typeはImmunum 2.1.0の計算出力として扱い、独立した番号付け正解や結合活性の証拠とは解釈しない。CDR3を選んだ比較とsource codonをProject再開後に復元することも確認する。配列本文・CDR列を含む画面画像は端末内にとどめ、証拠JSONには長さ・位置・label・hashだけを残す。

**実測結果:** `LT727560.1`はcomputed H 1–119 (CDR3 12 aa) / K 135–241 (9 aa)、`LT727364.1`はH 1–116 (CDR3 9 aa) / K 135–241 (9 aa)を返した。GUIのIMGT comparisonでH-CDR3の12列、9 paired known positions、2/9 identityを表示し、`LT727364.1` IMGT 105 → scFv sequence 97 → source DNA base 379へ移動。3番目の別プロセス再開では同じ2 H-domain comparison、CDR3 region、IMGT 105/sequence 97選択、DNA base 379への復帰を確認した。3 GUI processすべてpass、WebView2 `158.0.4370.61`、JavaScript例外0、外部HTTP 0。[集約JSON](docs/evidence/windows/priority-two/public-genbank-scfv-context-20261210/source/summary.json)・[IMGT CDR3比較と再開](docs/evidence/windows/priority-two/public-genbank-scfv-context-20261210/source/public-scfv-imgt-cdr3-after-restart.png)・[GUI再走](tests/public_antibody_plasmid_replay.py)。画像は配列本文を含むため端末内のみ。標準runner全377件（26.24秒）は先行実施済みで、今回の再走追加はGUI script/evidenceのみ。

この比較は公開scFv 2件での採番表示・連動・再開の部分証拠。Immunumのchain type/numberingを独立の参照データで照合していない。3候補、全CDR/FR、研究者の実験用pDNA、実測の結合差、AC-02/17全体、配布版は未確認。AC-02の3抗体CDR/FR比較を合格扱いしない。

## 2026-12-14 PR #1 Web UI 科学計算・入出力の照合（変更前スコープ）

**変更前スコープ:** 依頼者指定のWeb UIをPython版の研究データ契約へ照合する。対象はQ1–Q3、Q5、Q19–Q24、Q27–Q30、Q33、Q35に関係するR-04/R-08/R-10/R-13/R-17/R-18/R-19/R-20/R-21/R-22/R-25/R-26/R-27/R-29/R-31/R-32/R-33/R-34/R-43/R-45、AC-01/02/03/09/10/13/17/22/24、V-04/07/09/11/12/17のWeb実装上の証拠であり、受入条件全体の合格ではない。操作はFASTA/GenBank/PDB/測定CSVの取込、IMGT/Kabat境界・残基対応の閲覧、候補/構造/プロットの選択、JSON出力、再読込・ブラウザー再起動。入出力は公開C098/C099配列・7N3G/7N3H構造、合成GenBank/CSV境界例、同梱TAP-2参照、ブラウザー保存領域とJSON。対象は`web/src/domain/`、`web/src/App.tsx`、関連4ペインおよびWeb用試験。正常例は同一研究対象の測定・番号付き配列・構造残基・Plotへの往復、保存後の再現。境界例は非抗体配列、挿入/欠損/曖昧な構造対応、複数PDBモデル/代替原子、DNA曖昧塩基・フレーム外塩基、環状/逆鎖/複合GenBank feature、空欄・ND・異なる単位/条件、破損または旧形式の保存データ、容量制限。根拠のない採番・翻訳・指標・条件・集計を確定値として表示せず、ユーザー選択と対象の対応を保つ。配色・フォント・4ペイン配置は変更対象外。後続では実行結果とGUI確認、未検証範囲を追記する。

### 実装・検証結果（2026-12-14）

`web/src/domain/sequenceTools.ts`でタンパク質指標・DNA primer Tmの式/定数をPython版のBiopython ProtParam・DNA_NN4と揃え、境界入力を未定義値として扱った。ライセンス確認が未了のCAI参照データは同梱せず、Web上でも未利用と表示する。GenBankはfeatureの座標・鎖・frame・translation tableとsource translationを照合し、標準コードで検証できたCDSだけをDNA–protein連動に用いる。配列component切替では対応するDNA/AA間だけ座標を変換し、未連結の異種配列を誤った残基位置として表示しない。

`structuralAlignment.ts`ではPDBのmodel/alternate location・MSE・元素/占有率、sequence-to-residue mapping、3点未満のRMSD拒否、H/L contact、static SAPを確認した。SAPは対象鎖の配列–構造mappingを経由し、root Pythonの7N3H heavy-chain結果と全残基で一致（総和差0）。Plots/Antibodiesでは単位・測定条件・測定種別が合うTAP-2分布だけを比較し、n=1等で不明なSD/SEMを0と表示しない。CSVのND・検閲値・不正行は除外理由/件数を表示する。

破損・不完全なproject JSON、IndexedDB、localStorageを検証し、PDB本文も含めたローカル保存・復元を追加した。実ブラウザーで4ペイン、C098/C099切替、配列残基と構造残基の連動、DNA codon→対応protein位置への復帰、測定値とPlotの維持、reload後のproject/選択復元を確認した。スタイルシートの配色・フォント・配置は変更していない。参照されないAI Studioスクリーンショット4件（約0.95 MiB）と未使用のAI Studio秘密情報テンプレート`web/.env.example`を削除した。

**実行結果:** 既存Node依存を使ったTypeScript `tsc --noEmit`成功、domain suite 5/5成功、Vite production build成功、`git diff --check`成功。ビルドはminify後2.18 MB（gzip約685 kB）の単一JS chunkで、3Dmol由来の`eval`警告とVite設定の将来互換警告が出る。UIはプロジェクト実データと公開7N3G/7N3Hを使ったローカルブラウザーで操作確認済み。

**CI/マージ:** この端末では`npm`コマンドを利用できず、`web/node_modules`も別のTemp環境へのjunctionであるため、ローカルでは`npm ci`を実行しなかった。初回のGitHub CIはjunction由来lockfileの欠落を検出したため、空の一時作業域でnpm registry由来のlockfileを再生成。再実行ではクリーンrunner上で`npm ci`・lint・production build・domain testsがすべて成功した。PR #1をSquash merge（`0a200178e39e2067ce8b1b2be616ca15c36b4c7f`）。IMGT/Kabat全配列の独立参照による全数照合、実研究者の受入、製品要求全体の受入は未確認であり、合格扱いしない。

## 2026-12-14 Python版4ペインの候補色を観察ビューへ接続（変更前スコープ）

**変更前スコープ:** Q5/Q43、R-08/R-45、AC-02/03/06の操作理解を支える表示、V-17に関係する候補色の一貫性を改善する。対象は`antibody_insight/ui/workbench.js`と`workspace.css`。抗体一覧・Plotで使う既存の候補識別色を、Sequences/Structuresの同一候補表示へ小さな色票として再利用する。操作は合成Example projectで候補Aのsequence/structureを選択し、候補Bへ切り替えて両paneの表示を追う。入出力は`.ais`の既存candidate/componentと画面だけで、DBや科学値は変更しない。正常例は両paneの文字labelと色票が同じcandidateを示し、切替時に両方同時に変わること。境界例はproject/component未選択でlabelと色票を残さず、candidate名・構成要素名を省略しないこと。実データの色や意味、測定値、配列・構造mappingは変更せず、デザイン仕様の候補識別色と一致させる。

## 2026-12-14 Python版Sequencesペインの最小表示高（変更前スコープ）

**変更前スコープ:** Q5/Q43、R-08/R-45、AC-02/03/06の観察操作で、Propertiesを開いても配列/翻訳対応へ届く状態を保つ。対象は`antibody_insight/ui/workspace.css`の`#sequenceBody`。実画面再走は合成Example plasmidで範囲選択後にPropertiesとRNA解析を開き、RNA trackから翻訳先ペプチドへ進む。入出力は既存`.ais`、位置track、Sequencesペイン。正常例は解析パネルと塩基・コドン内容の両方が見え、Inspect peptide操作が使えること。境界例は低いウィンドウでPropertiesが開いた状態、解析結果がない状態、未選択状態。科学値、候補選択、配列範囲、見た目の配色・書体・配置は変更しない。再走で配列本文が押しつぶされた場合は、最小表示高を確保してパネル側をスクロール可能にする。

**実装・検証結果:** `#sequenceBody`に5remの最小高を設定し、Propertiesが開いても配列本文を独立してスクロールできるようにした。Windows 1239×824、WebView2 158.0.4370.61で`tests/desktop_replay.py --evidence`の開始・再開が両方成功し、DNA範囲→RNA位置track→対応ペプチド構造→元DNA位置への復帰を確認。別の実画面操作ではExample AからExample Bへの切替でSequencesとStructuresの色票が両方`rgb(19, 123, 115)`から`rgb(189, 99, 11)`に変わり、両ペインのcandidate表示が一致した。候補切替時に測定値や科学値は変更していない。`.\.venv\Scripts\python.exe -B .\tests\run_suite.py`は377件成功（20.77秒）、`node --check antibody_insight/ui/workbench.js`と`git diff --check`も成功。画面とJSONは`docs/evidence/windows/python-ui-20261214/`に保存した。実データでの研究者評価、AC-02等の製品受入全体、複数DPI/モニターはここでは検証していない。

## 2026-12-14 Python版のペイン文言を簡潔化（変更前スコープ）

**変更前スコープ:** 研究者本人の今回の指摘「WEB版は文字数少なくて快適だ」とQ5/Q43、R-08/R-45に基づき、Python版の4ペインとPropertiesで操作ボタン・見出しと重複する説明を減らす。対象は`antibody_insight/ui/workbench.js`と`properties.js`の未選択・未登録・未計算状態の短文。入出力は既存project、登録済み構造/測定値、画面文言のみ。正常例は未選択、データなし、未計算の各状態を短い英語で区別し、隣接するボタンと情報から次の操作が分かること。境界例は構造座標の未登録と未選択、測定値ゼロ件、CDS未注釈、RNA未計算を混同せず、計算済みの条件・出典・ハッシュ等の詳細情報と、チェーン/注釈の複製時に測定結果を再割当しない保証文を保持すること。配色・書体・配置・科学計算・データは変更しない。
## 2026-12-14 Web版UIのPython版への移植（継続中）

**変更前スコープ:** 研究者本人の最新指示「WEB版UIはなるべく完全に近い形で移植」に基づき、Web版React UIをPython版WebView2で使うための機能・表示差を縮める。根拠はQ5/Q17/Q23/Q39/Q43、R-07/R-08/R-45。対象はPython版の`antibody_insight/ui/index.html`・`workbench.js`・`workspace.js`・`library_ui.js`・`design_ui.js`・`workspace.css`・Library件数用の`antibody_insight/library.py`と`tests/test_library.py`、Web版の`web/src/App.tsx`・`web/src/index.css`の常時共通ヘッダー、簡潔な操作メニュー、タブ切替時の操作配置、4ペイン、色・文字・余白・操作フィードバック。既存のPython API、`.ais`保存、オフライン処理を維持し、外部フォント/CDN接続を製品実行時に追加しない。正常例はProject/Library/Designの切替後も共通ヘッダーを保ち、各作業内で文脈に沿う操作が使え、Project 4ペインの選択連動も保持されること。境界例は未選択project、長い候補名/プロジェクト名、ダークモード、無効操作、狭い画面でも科学データと必須ラベルが欠けないこと。科学計算、元データ、測定値、保存形式、機密データの扱いは変更しない。WebとPythonの機能差は実装・実測で照合し、未移植機能を完了扱いしない。

**今回の実装・確認:** 共通ヘッダーをWeb版のProject/Library/Designタブ、プロジェクトピル、`Import`・`Menu`・テーマ切替の階層へ寄せ、全タブで共通表示する。Python固有のLibraryデータ管理とDesignの作成/保存/出力は、各作業ペイン内に配置する。Project 4ペインの39:61・44:56初期比率、余白、カード面、見出し、ボタン、ローカル同梱のIBM Plex Sans/JetBrains Mono、ライト/ダークの共通色トークン、選択/無効/hover状態のフィードバックをWeb版に合わせた。長いプロジェクト名は操作ボタン幅を押し広げず省略表示し、hover titleとアクセシブル名には全名を残す。幅767px以下の縦積みCSSも移植した。科学計算、保存形式、オフライン境界は変更していない。

WebView2 158.0.4370.61でデスクトップ幅1236×824の4ペインを実表示確認し、ライト/ダーク切替、メニュー項目と無効状態、プロジェクトピルから既存ダイアログが開くことを確認した。幅786pxの空プロジェクト画面も確認し、再起動後に「No project open」のaccessible label/tooltipが更新されることを確認した。実名の長いプロジェクト名での省略表示はコードに実装したがGUI未確認。WebとPythonで保存・取込方式が異なるため、WebのJSON操作をそのまま移さず、Python版の`.ais`項目を残した。幅767px以下の縦積みはCSSに実装したが、ウィンドウをそこまで縮めるComputer Useの操作は成功せず未確認。全回帰377件成功（21.54秒）、`node --check`を変更したJavaScript 4ファイルで実行、`git diff --check`成功。検証後のC:空きは716,812,288 bytesで、AGENTS.mdのビルド条件1 GiBを満たさないため、配布ビルドは実行しない。

### 2026-12-14 画面ごとの残差を追加調整

React版と照合し、Project/Library/Designの全画面で共通ヘッダーとproject titleを保つ。Designのタブ/見出しからPython固有の`EXT`表示を外し、`Design`・`Diff`・`Sequences ↗`の短い見出しへそろえた。差分数はWeb版と同じ位置ごとの比較で表示する。Heavy/Lightペア機能は残し、Designの主作業面を先に見せるため折りたたみ既定にした。Libraryは`Library`と全体件数を見出しに出し、絞り込み後の一致件数とは分ける。`+ New part`から既存のソースファイル登録へ進む。ローカルLibraryの新規作成/選択とProject componentの登録は詳細側に保持し、重複していた空状態説明を省いた。Design未選択文も`Choose a sequence.`へ短縮した。`library.summary()`に全体件数を追加し、検索中もWeb版と同じ全体件数を維持する。

WebView2 158.0.4370.61、1236×824でLibraryとDesignを再起動後に目視確認した。Libraryは`Library 0`、`+ New part`（Library未作成時disabled）、New/Open libraryを表示し、中央の説明文を出さない。検索語の入力でClearを表示し、Clear後に再度隠れることも確認した。Designはペア操作を閉じて`Design`・Base sequence・短い未選択文・`Diff`・`Sequences ↗`を表示し、ペア欄の展開/折りたたみで既存操作を維持する。Libraryのライト/ダーク表示も実画面で確認した。実projectや実Libraryを開いた状態の新旧比較、Library登録/出力、絞り込み中の件数、Designの差分数が変化する状態は未確認。幅767px以下の実画面確認も未了。回帰377件成功（19.79秒）、`node --check`対象2 JavaScript成功、Library検索時の全体/一致件数分離テスト追加、`git diff --check`成功。測定時のC:空き745,627,648 bytes（約711 MiB）で1 GiB未満のためビルドしない。

## 2026-12-15 日常のGUI確認と容量管理

変更前の対象は Q12/Q35、R-43、AC-22、V-11 の一時プロファイル検証と開発手順。入力は合成案件、出力は正常終了と残留有無のJSON。通常の開発はソース起動とし、配布確認時だけexeとZIPを生成する。正常終了で試験自身のプロファイルが消えること、異常終了や他プロセスの同時起動でも別の試験のファイルを削除・計上しないことを対象とする。
正常終了のGUI試験を、試験親が作成した専用Tempと起動したGUIのPIDに限定した。ソース版を実際に起動し、専用領域にEBWebViewができたこと、ウィンドウを閉じた後の終了コード0、プロファイル残留0件を確認した。結果は docs/evidence/windows/profile-cleanup-source-20261215.json。開始直前のCドライブ空き391,946,240 bytes、終了後 391725056 bytes。ドライブ全体の差からアプリ単体の使用量は推定しない。今回の実測範囲は正常終了。


## 2026-12-15 PR #2 Web版の変更意図をPython版へ移植（継続中）

GitHub PR #2「Improve TAP-2 visualizations and simplify plot UI text」をmainへマージした。主な意図は、TAP-2参照分布と候補値を同じ尺度で読むこと、配列取込時に候補名・鎖を整理して比較を始めやすくすること、注釈DNA・複数候補配列の比較を見やすくすること、狭い画面で操作を保つこと。Web側の変更はPlots、FASTA取込、Sequences、Structures、Design、Antibodies、Dialogs、responsive CSSに及ぶ。

Python版の参照比較は既に条件一致・不一致を検査し、不一致を既定で除外し、参照ヒストグラムと出典情報を表示していた。今回、その既存経路にWeb版と同じ分位点（5/25/50/75/95%）、条件整合時に限った候補percentile / Normal・Borderline・Flag区分、Bar/Box/Dist/Profile表示、FASTA Auto分類、3件以上のbase-anchored stack比較を接続した。Auto分類はWeb版同様、プロジェクトへのFASTA取込だけに置き、Libraryの既存ファイル登録方式は増やしていない。比較区分は参照集団内の位置を示し、臨床的リスクとは表現しない。条件不一致は既定で除外し、明示的に含めても不一致と表示する。新しい独自分析モードやPython専用の比較機能は追加しない。

対象境界は空・欠測の参照、候補値が最小/最大を外れる場合、下位/上位5%尾部、条件不一致、同一候補の曖昧な複数測定。対象試験はtests/test_references.py、通常利用経路はPlotsの既存reference controls。科学値、単位、測定条件、出典、保存形式は変更しない。

### 実装・検証結果（2026-12-15）

`alignment.align_stack`で選択配列を基準に各同種配列を独立にpairwise alignmentし、挿入列を統合して表示する。Web版同様、全配列の同時最適化（MSA）とは扱わない。FASTA AutoはWeb版の長さ・ヘッダー・曖昧塩基ルールに合わせ、判定不能時は明示選択を要求する。

WebView2 158.0.4370.61のソース版GUI再走でBar/Box/Dist/Profile、3配列stackとsingle表示への復帰、AA/DNA混在FASTAの候補・鎖・型プレビューと確定保存、ローカル分布、664件のTAP-2比較、条件不一致の既定除外と明示override、Plot選択、別プロセス再開後の配列・参照・選択復元を確認した。FASTAは「Replay antibody」のHeavy/Light AA 2件と「Reporter construct」のDNA 1件として保存され、再開後にも存在した。結果は`docs/evidence/windows/web-pr2-parity-source-rerun9-20261215/reference-replay.json`。専用単体試験と回帰試験は383件成功（22.51秒）、変更したJavaScript 5ファイルの`node --check`と`git diff --check`も成功。GUI再走時のC:空きは開始325,099,520 bytes、終了324,538,368 bytes。今回出力したJSONは2,080 bytes、画像は102,785 bytes。研究者本人の受入、全受入条件、配布ビルドは未確認。配布ビルドは本変更の確認範囲外とし、実施していない。

\n

## 2026-12-15 PR #2 と Python 移植の独立レビュー対応

**変更前スコープ（基点 05b9c5d、Q5/Q7/Q9/Q19/Q27、R-08/09/13/27/33、AC-08/10/12/17、V-04/12/17）：**

- FASTA → Web の候補・鎖・計算対象。完全な候補名が同じ H/L は一組に保ち、先頭48文字だけが同じ別名は結合しない。両版の Auto では、短く型を決められない ACGT 列を無断で AA とせず、明示指定を残す。
- TAP-2 → Python 版の候補値。条件一致時の分位・区分を保ち、不一致は既定で除外。明示表示しても元の値と条件差だけで、候補に分位・区分を付けない。欠測とゼロを区別する。
- Python 版のローカル Dist / Profile → 一覧・配列・構造。候補点を選び、表示中の構成要素と一意に対応する場合は同じ種類・名称を優先する。ビンや古い描画から選択せず、軸・表示・選択を .ais 再開後も照合する。計算方式・保存形式は変更しない。

**変更と検証結果：**

- Web は候補の完全名でグループ化し、長い表示だけを UI で省略する。両版で Auto が短い A/C/G/T/N のみの列（12文字未満・型の手掛かりなし）を保留し、DNA と明記した ACGY は DNA と扱う。Web で先頭48文字が共通の別候補を再読込しても別 ID で、混成の指標は生成されなかった。曖昧な型のままでは Import は無効、明示指定で有効。曖昧なレコードを含むドロップはファイル単位で止まった。
- Python では分位・区分を求める条件と値を表示する条件を分離した。従来の単体試験は異条件の明示表示時にも区分を要求しており、AC-10 と直前の開発記録に反するため修正した。同梱 TAP-2（664件）と合成 55 aa の一致条件では Normal / P96、別の定義では既定除外、明示表示でも値だけで判定・色・ツールチップなし。Profile の All は、一致条件の行に限って参照分位を保持し、不一致は Project range と明記する。従来は All で一致行まで Project range に変わっていた。
- 候補点の選択を共通化し、対象 ID があるときはそれを優先し、曖昧な複数の構成要素から先頭を勝手に選ばない。同梱例を基にした合成データ（共通の測定条件、5% と 12.5%）で Bar / Box / ローカル Dist / Profile の A・B 間の Peptide 選択を確認。ビンは選択対象外。Dist の B と Profile の A をそれぞれ別の Desktop セッションで .ais から復元し、A の配列位置2、構造の鎖 A・残基 10A、比較相手、指標、表示形式を照合した。参照 Dist でも候補点を選択し、PNG 生成を確認した。
- Linux / Python 3.12.16、書込可能な試験用データ領域とプロキシ用 socksio を使用。`python -B tests/run_suite.py` は変更前383件、変更後384件成功（6.25秒、既存プラグインの非推奨警告1件）。Web は Node 24、`npm run lint`、`npm run build`、`node --import tsx --test src/domain/webviewEngine.test.ts`（9件、変更前7件）成功。`node --check antibody_insight/ui/workbench.js`、`git diff --check` 成功。
- 画面確認は Chromium 158 と Playwright で Web ビルドおよび Python ソース UI を操作。後者はテスト用ブリッジで Desktop / WindowAPI を呼び出し、追加した `tests/reference_replay.py` の Plot 部分も確認した。Windows WebView2、ネイティブのファイル選択、配布版、研究者受入は未確認。Stack の整列差と測定要約値の扱いは変更していない。

## 2026-12-15 研究データ表示の再検証（PR #3 の変更を含む作業コピー）

**変更前の確認条件：**

- Q28/28-1/30、R-17/18/27、AC-09/10/17、V-04/12/17。両版で同梱例の個別値 0, 2, 4 AU（別の sample ID、同じ Run 1）と、個別値がなく平均 5 AU・SEM 0.5・n 不明の候補を比較する。個別値だけを数える Bar / Box と、候補単位の Dist / Profile を区別し、別条件・別単位・複数の代表値・欠測のある場合も確認する。対象 ID、単位、元の値と .ais 再開を照合し、保存形式や計算条件は変更しない。
- Q1/2/5/19/29、R-08/19/22、AC-01/02、V-07/09/17。Web の Stack で ACDEFG / ACDMEFG / ACDFG を基準配列と比較し、挿入と欠失がそれぞれ1、置換0で、挿入列の後もクリック位置が元の配列と一致することを確認する。ギャップ、番号付け、長い入力も対象とする。

**実測と判断：**

- 変更前は同じ測定で sample ID が違うだけで Web の系列が分かれ、Python も同梱の Demo signal と Example recovery で Box / Dist / Profile を表示できなかった。変更後は単位（大文字小文字を含む）・種類・条件・出典の違いを保ちつつ、sample ID は読取値に付けておく。別の反復群や、群を指定していない複数の測定を一つの平均にはしない。Web の異なる単位・条件の列には理由を表示し、数値での並べ替えを無効にした。CSV では反復群、統計量、n、SD、SEM を保持し、ラベルが他の候補や ID と衝突する場合は ID を使う。
- 両版とも個別 0, 2, 4 AU と、報告平均 5 AU（SEM 0.5、n 不明）の同梱例で、個別表示と Box は前者の3点だけ、Dist は 2 と 5 の候補2件。Python の同梱 Plotly Basic は box 指定を受けても折れ線しか描画しなかったため、Web と同じ線形補間による四分位と最小・最大のひげを図形で描く。実際の SVG で 0 / 1 / 2 / 3 / 4 に対応する箱と線、個別3点を確認し、中央の点から Example B / Peptide → Example A / Peptide へ移動。合成した測定参照群 0〜4 では平均 2 の P60 を個別3点・Box に表示せず、平均と参照 Dist にだけ表示する。
- A=個別10、B=報告平均20（n=5）、C=欠測では、個別・Box は A だけ、要約は B だけ、候補単位では A と B。Python は絞り込み後の候補数も照合。664件の TAP-2 参照を選んだまま別指標へ移ると読込中で止まっていた。変更後は参照を一時停止して回収率 0 / 12.5 % を表示し、元の指標に戻ると同じ参照を復元する。別条件で表示を許可した値は無判定のまま。Excel・PNG、参照ファイルの復元と .ais 再開も確認した。
- Web Stack は従来の6列ではなく7列（ACD-EFG / ACDMEFG / ACD--FG）で、挿入1、欠失1、置換0。E4 ↔ E5、F5 ↔ F4 は元位置に対応し、ギャップや同点の対応先を推定しない。C098 / C099 の例で IMGT と Kabat、未採番の3本目を足したときの列と3D表示を確認した。既存の Python 整列と未採番の合成例 5,244 組（同点 2,543 組）を比較し経路・一意性の相違なし。これは基準配列に対する独立の整列であり、多重整列の最適性や欠失の由来を示すものではない。上限を超える比較は元の添字で代替しない。
- [Linux ソース版の実測](docs/evidence/linux/measurement-stack-source-20261215.json)。Python 3.12.16 で `python -B tests/run_suite.py` は変更前後とも384件合格（既存の警告1件）。Node 24.24.0 で `npm run lint`、`npm run build`、`node --import tsx --test src/domain/webviewEngine.test.ts` は25件合格（既存9、測定9、Stack 7）。ローカルの `npx tsx` は IPC 作成が拒否されたため Node ローダーで同じテスト入口を実行。ビルドの Vite 設定・バンドルサイズ・3Dmol.js の警告は残る。
- 画面は Linux Chromium 158 + Playwright。Web のビルドで7経路、Python はテスト用ブリッジから Desktop / WindowAPI を呼んで `tests/measurement_replay.py` と `tests/reference_replay.py` を再走（ファイル選択は代替）。Windows WebView2・実際のファイル選択・配布版・研究者受入は未確認。Web の CSV は空の数値欄を無効行として数え、Python のように欠測行そのものは保存しない。Web のプロジェクト形式や Python の .ais 形式、科学計算、依存関係は変更していない。

## 2026-12-15 選択・参照・再開の再検証（main a09f402）

**変更前の確認条件：**

- Q1/5/5-1/9/18/37、R-08/09/10/15/16/27、AC-06/07/08/09/12/17/18/24/25、V-09/11/12/17/18。Python 同梱例の Example A / Peptide から B の 12.5 % を棒・候補行・表の範囲で選び、同じ要素に戻ることを確認する。Web は C099 / Light から C098 を選択する。対象の再選択では位置を保ち、複数の対応候補がある場合は先頭を推測しない。入力データと出力の ID、位置、単位と保存・再開を照合する。
- Q1/2/5/19/28/29/30、R-09/10/13/19/22/27、AC-01/02/09/10/17、V-04/07/09/12/17。Stack で2ページ目以降の位置と表示範囲、Profile で参照版を記憶し、再開時の同一性を確認する。参照が欠ける場合や別版を追加した場合に、同じ値を意図せず別版で評価しない。実測と未確認を区別する。
- 変更前は Python の B の棒は Peptide に移るが、同じデータを表の Plot selection と候補行から選ぶと Reporter に変わり、再開後も Reporter だった。Web の棒では Light が Heavy に変わった。旧 Workspace 再走は非表示の Bars で停止した。既存の可視操作を使い、再走時の行・値・単位・状態の検証を残す。Linux ソース UI の確認と Windows・配布版・研究者による受入を混同しない。
- 追加の変更前検査（Q5/18、R-15/16、AC-12/17、V-10/11、デザイン §2.1–2.4）：同梱例と区切りのない長い要素名で、長さ・種類・候補件数と測定欄の境界を 768 / 820 / 920 / 1236 px で測定した。ボタンが右の欄へ一律16 px はみ出し、狭い幅で件数の一部が隠れた。全幅で種類と長さが同じセル内にあり、件数と検索欄が重ならないことを確認する。

**変更と実測：**

- Python の候補行・表の Plot selection・Plot 上の点で構成要素の決め方を共通化。明示された ID を優先し、対応する要素を特定できなければ候補を開いて選択を求める。同梱例で Example B の 12.5 % はどの経路でも Peptide に戻り、表を並べ替えても位置・ID と測定欄の対応を保った。長さの表示は 4 幅とも隣の測定欄から 6 px 以上内側に収まり、件数と検索欄は重ならなかった。
- Stack は選択位置に追従する状態と、手動で別のページを見ている状態を区別した。60 列の合成例で位置 30 のまま 49–60 列を保存し、新しいセッションでも同じ列を表示。位置追従のブックマークへ戻すと 25–48 列と位置 30 の強調を復元した。Workspace 再走では A 10A、二軸の比較範囲、カメラ、ノート、ダーク表示とペイン最大化も確認した。
- Profile は選択した TAP-2 参照版のキーを既存の .ais 表示状態に保存する。単独版は初回に固定し、未選択で複数あれば選んでもらう。保存後に別版を置いても元の P99 を維持し、明示的に合成別版を選ぶと P1。別版が欠けると分位なしで Project range と表示し、同じファイルの再取込で P1 に戻った。異条件は All でも無判定。SQLite のスキーマや科学計算は変更していない。
- Web は候補名・Bar・Dist・Profile のいずれから C098 / C099 を往復しても、対応が一意な Light の L:27 を維持した。対応が複数ある場合は選択を求め、構造未登録・読込失敗時に他の鎖を表示しない。ブラウザ内の保存領域と Web Crypto が使える場合に限り、同じデータの再読込で対象・比較先・位置・Plot 表示・軸を復元する。同じ ID でも測定値が変わった場合と JSON の明示読込は初期表示とした。Web のカメラや全レイアウトの保存ではない。
- 古い再走は現行の Menu と Bar を操作し、SVG の図形・値・単位・対象 ID・鎖の一致を検査する。SnAggR 再走のうち測定表示と出力を合成例で確認（Excel テンプレート → 取込 → 棒 → CSV／1920×1200 PNG → 再開、二軸散布図、個別値のない Box、Dist・Profile）。値と ID の入れ替え、誤値、図種の違いも検出した。公開構造 4 件の mmCIF は同梱されず、構造取込以降の通し検証はしていない。
- [Linux ソース版の照合結果](docs/evidence/linux/selection-and-reference-source-20261215.json)。Python 3.12.16 で `python -B tests/run_suite.py` は 384 件合格（既存の警告 1 件）。Node 24.24.0 で `npm run lint`・`npm run build` 成功、`node --import tsx --test src/domain/webviewEngine.test.ts` は 25 件から 33 件へ増え全件合格。Vite・バンドルサイズ・3Dmol.js に関する既存の警告は残る。
- Chromium 158 と Playwright で Web のローカルビルド、ならびに Python の `workspace_replay.py`、`selection_replay.py`、`measurement_replay.py`、`reference_replay.py` を確認した。Python はテスト用の Desktop / WindowAPI ブリッジ経由でファイル選択を代替。現行 Windows WebView2、ネイティブ操作、実機の複数画面・DPI、配布 EXE／ZIP、研究者受入は未確認。AC-17 と AC-25 を含む製品全体の合格とはしない。

## 2026-12-15 README と利用ガイドの見直し

- 変更前の確認（Q5/18、R-08/09/10、AC-17/25、V-09/17/18、デザイン §2）：既存 README は Windows 手順から始まり、Web の起動・保存形式と異なること、現行の Menu 操作と確認範囲が分かりにくかった。初めて使う研究者が最初の画面で対象を追える流れを示し、詳しい説明はデスクトップガイドへ分ける。Linux ブラウザで合成例の候補・値・残基とメニュー表記を照合し、Windows のコマンドはスクリプトと照合する。機能・計算・配布物は変更しない。

- README を 135 行から 52 行へ整理し、実画面の合成例を添付。測定・座標・参照・出力とバックアップの詳細を英語ガイドに分け、Windows と Web の起動・保存形式を区別した。相対リンク・アンカー 22 件と、Windows スクリプトの入力・出力パスを照合した。
- Chromium 158 で両版の Menu → Switch example…、12.5 % → Example B / Peptide → Example A / Peptide の位置 2 → A 10A を確認。対象は Chrome のローカル Web 開発サーバーと、ネイティブ選択を代替した Linux の Python ソース。Web の JSON 出力も確認。キャッシュだけでの npm ci は依存ファイルが未取得で止まったため、固定済み依存を使って localhost の案内コマンドを再走した。Windows のコマンドは静的照合で、Windows 起動・配布物作成は未実行。

## 2026-12-15 製品入口としての README プレビュー

- 変更前の確認（Q1/5/9/18、R-08/09/10、AC-17/25、V-09/17/18、デザイン §2）：短縮版は機能と手順を説明するが、最初に研究者の問いと実データ表示の動線を見せていなかった。先頭にロゴ・製品の用途・ローカル起動への入口・合成例の実画面を置く。グラフの 12.5 %、候補と鎖、位置 2 と A 10A を操作前後で検証し、静止画と短い実操作 GIF の両方を用意する。CI とプレビュー状態だけを表示し、未公開のライブデモ・Windows 配布版を利用可能と表示しない。

- ロゴ・「From an assay result to the right chain and residue」・ローカル試用リンクを先頭へ移動し、Source preview と実在の Web main CI へのバッジを置いた。公開デモやバイナリへの誘導は設けていない。操作と制約は実画面の後に置き、既存の起動案内とデスクトップガイドを残した。
- 同梱の合成例を Linux Chromium 158 の Desktop / WindowAPI で操作し、B の 12.5 % 選択で Peptide を保持、登録のない構造を他で代替せず、A に戻って位置 2 → Chain A 10A を照合。ライト・ダーク両方の静止画と、ポインター位置のみ付した実操作8.25秒のGIF（1200×800、1回再生）を採取した。ネイティブ選択は代替。配布版や研究者の受入を示す資料ではない。
- GitHub用Markdownをローカルでレンダリングし、ライト・ダーク・390 pxで試用リンクと静止画を確認。アンカー10箇所・ローカル参照16箇所を照合した。Chromiumでは折りたたみを開くまでGIFを要求せず、読んでから開いても再生されることを確認。GitHub上では未公開。

## 2026-12-15 実在の抗体を使った README プレビュー

- 変更前条件（Q1/5/18/19/28、R-08/13/19/22/27、AC-02/06/09/10、V-07/09/12/17、デザイン §2）：二残基の合成例では抗体の CDR と参照比較が伝わらない。既存公表値を条件・単位・種類と照合し、同一の候補と重鎖のまま、分布→CDR3→著者座標を実際に操作して確認する。参照集団内の計算値と実験構造を別のものとして表示し、因果や臨床上の優劣を推測しない。公開モデルに複数ランがあり元の計算値の対応モデルを確認できない場合は PSH を表示しない。

- [実画面の照合記録](docs/evidence/linux/cd20-tap2-readme-20261215.json)。同梱の TAP-2 参照から Rituximab 47 aa（P44）と Obinutuzumab 51 aa（P78）を元の単位・条件のまま表示。両方は664件の参照集団に含まれ、アプリ表示は Normal。区分は臨床評価ではない。Zenodo の著者モデルZIP（チェックサム照合）には各抗体3ランのモデルがあり、PSH値を特定のランと結び付けられなかったため使用しない。
- 左の分布から候補を実選択し、重鎖Hを維持、IMGT CDR3帯から 2OSL / 3PP3 の著者座標へ往復した。トップ静止画は Rituximabの97–110列（14/14座標）と IMGT111＝2OSL H103を実表示。GIFでは IMGT112.1＝2OSL H104、IMGT112＝3PP3 H103 も確認した。1380×960・10.7秒のGIF、ライト/ダーク静止画、CDR/残基の拡大を採取した。全画面はLinux Chromium + Desktop/WindowAPI の実表示。アプリコード・計算・参照パッケージは変更していない。
- 新しいアイコン／明暗の製品ワードマークを組み込み、CTAと根拠の見える構成にした。READMEのリンク、ライト・ダーク・390 px、クリック後のGIF再生をローカルで検証した。GitHubへの公開・Windows配布版の再試験は行っていない。
