# Antibody Insight — プロダクトデザイン仕様書・検討評価記録

**作成日:** 2026-11-28  
**対象:** Antibody Insight デスクトップアプリケーション（英語UI・ローカル完結型）  
**根拠資料:** `Antibody_Insight_Design_Brief.md`、[製品要求仕様書 v1.1](../requirements/Antibody_Insight_Product_Requirements_with_Interview.md)、[聞き取り原文 Q1–Q43](../requirements/Antibody_Insight_Interview_Record.md)

---

## 1. デザイン成果物一覧（具体的な視覚成果物）

1. **インタラクティブ高精細プロトタイプ（英語UI・実動WebGL/Plotly/SVG）**
   - 本体: [`docs/design/prototype/index.html`](prototype/index.html)
   - デザインシステム（Light / Dark トークン）: [`docs/design/prototype/styles.css`](prototype/styles.css)
   - 統一合成研究データセット: [`docs/design/prototype/data.js`](prototype/data.js)
   - 抗体Fv 3D座標生成（VH+VL 9ストランドβバレル＋CDRループ＋側鎖原子）: [`docs/design/prototype/pdb_gen.js`](prototype/pdb_gen.js)
   - 4ペイン連動・画面状態コントローラ: [`docs/design/prototype/app.js`](prototype/app.js)
2. **高解像度レンダリング画像（1680×1020 @1.5x · 全10枚）**
   - 1) 基本4ペイン（ライト）: [`renders/01-project-4pane-overview.png`](renders/01-project-4pane-overview.png)
   - 1b) 基本4ペイン（ダーク）: [`renders/01b-project-4pane-dark.png`](renders/01b-project-4pane-dark.png)
   - 2) Sequences 拡大（CDR-H3 + 位置依存トラック + 一致度表）: [`renders/02-sequences-zoomed-cdr-tracks.png`](renders/02-sequences-zoomed-cdr-tracks.png)
   - 3) Plasmid → コドン/SP切断/配列詳細: [`renders/03-plasmid-to-sequence-detail.png`](renders/03-plasmid-to-sequence-detail.png)
   - 4) Structures 横並び・疎水性表面比較: [`renders/04-structures-compare-overlay.png`](renders/04-structures-compare-overlay.png)
   - 5) Antibodies & Plots 定量データ比較（EXP/INT/EXT区分 + Thera-SAbDab参照）: [`renders/05-antibodies-plots-quantitative.png`](renders/05-antibodies-plots-quantitative.png)
   - 6) Library 閲覧・構成要素選択: [`renders/06-library-parts-browser.png`](renders/06-library-parts-browser.png)
   - 7) Design 拡張版（改変前後比較 + WT構造参照）: [`renders/07-design-before-after.png`](renders/07-design-before-after.png)
   - 8) AI サイドパネル展開状態（低優先度拡張）: [`renders/08-ai-side-panel-open.png`](renders/08-ai-side-panel-open.png)

> **注記（データの性質と未確認事項）**  
> 本デザイン成果物では、名称・配列・番号付け・数値・3D構造が全画面間で矛盾しないよう、架空の合成研究案件 `HER2-Panel-2026-11.ais`（7候補・3連測定値・240点の合成臨床抗体参照分布・アルゴリズム生成Fv座標）を使用しています。実測のPDB/実験データではありません。また、参考製品（LiteFold、OpenProtein.AI、Asimov Kernel）については、Web検索によりUI構成・設計思想の概要を調査しましたが、商用アカウント内の実スクリーンショット目視までは行っていないため、確認済み事実と設計上の解釈を区別しています。

---

## 2. コア設計思想：「文字で説明せず、配置と視覚体系で伝える」

既存の実装プロトタイプ（`docs/evidence/workspace.png` 等）は機能検証として堅実である一方、ツールバーの素朴なボタン群、階層ツリーのみの一覧、単調な白背景が情報の関連性を視覚的に伝えきれていませんでした。本研究デザインでは、以下の5原則で **Precision Scientific Studio** を構築しました。

### 2.1 非対称4ペイン構成と可変比率
- **右列（61%）を Sequences + Structures に割り当て**、左列（39%）の Antibodies + Plots で全体俯瞰と選択を担う。
- 作業目的に応じてスプリッタや最大化ボタンで即座に領域配分を切り替え（State 02 で Sequences 67%、State 04 で Structures 67%、State 05 で定量左列 57%）。
- 4ペインすべてに同一のウィンドウ操作アイコン（新規ウィンドウ化・最大化・エクスポート）を右上へ統一配置。

### 2.2 意味を混同しない4層のカラーアーキテクチャ
1. **候補識別色（Candidate Identity）:** `mAb-01 WT`（Teal `#0F766E`）、`mAb-02 W99F`（Amber `#D97706`）、`mAb-03 Opt`（Cobalt `#2563EB`）、`mAb-04 DM`（Crimson `#DC2626`）、`VHH-05`（Violet）、`BsAb-06`（Emerald）。一覧のドット、アラインメントのラベル、プロットの点・棒、3D重ね合わせで同一候補を追跡可能。ただし表面物性着色時（State 04）は識別色を強制せず、物性カラースケールを優先する。
2. **抗体領域色（Region Bands）:** `SP`（Indigo）、`CDR1`（Soft Gold）、`CDR2`（Soft Peach）、`CDR3`（Soft Rose `#FCE7F3`）、`FR`（Neutral Slate）。配列セルの背景は淡色に留め、主役である残基文字の判読性を最優先。
3. **変異差異（Diff）と選択位置（Selection）の分離:** 基準配列との差異は `淡黄背景 + 右上ドット記号`（色覚多様性対応）、選択中の残基は `濃色塗り + 高コントラスト外枠リング` で表現し、CDR着色や差異と絶対に混同させない。
4. **値の性質・由来（Provenance）:** Antibodiesグリッドでは上部グループ見出し `Experimental · Lab` / `Computed · INT/EXT` と、各列ヘッダ内の文字ラベル `EXP`（実験値）・`INT`（内部計算）・`EXT`（外部計算）・`REF`（公開参照）の二軸を色＋テキストバッジで明示。欠測は `—` とし、決して `0` にしない（State 05 の棒グラフでも `ADC-07` を `Missing (Pending)` として空白で表現）。

### 2.3 科学データの主役化（文字説明の排除）
- 上部ヘッダは **40px** に圧縮し、大きなロゴ・ヒーローバナー・KPIカード・用語解説を一切置かない。
- `Expression` / `Binding` / `Developability` 等の専用アプリタブを作らず、`Antibodies` ペイン内の列プリセット切替（`Developability | Expression | Seq QC`）で対応。
- `Structures` 内のHUDは四隅の半透明チップ（代表構造の `★ Rep` 印、実験/予測の別、`RMSD`、物性カラーバー）のみに限定し、分子描画を妨げない。

---

## 3. 研究場面ごとの成立確認（Brief Section 8 対応）

| 研究場面 | 画面上の操作と連動（本デザインでの成立） | 対応スクリーンショット |
|---|---|---|
| 実験値の異なる2抗体を比較 | Antibodies表またはPlots散布図から `mAb-01 WT` と `mAb-02 W99F` を選択 → Sequencesで `H:W99F (IMGT 107)` を確認 → Structuresで重ね合わせ・表面疎水性を比較 | `01`, `04`, `05` |
| 同義コドン変更の確認 | `mAb-03 Opt` を選択し `DNA / Codon` モードへ切替 → 塩基差異の強調、AA一致度 `100%`、CAI `0.84→0.94`、Local GC% トラックを連続観察 | `02`（表）, `06`（SP比較） |
| 凝集率差の探索 | Plotsで `Agg 40°C (%) [EXP]` vs `SAP Score [EXT]`（`r=0.96, n=6`）を確認し、`mAb-04` や `mAb-02` をクリックして3D疎水性表面へ移動 | `04`, `05`, `08` |
| CDRの違いを確認 | Sequencesで `CDR-H3` または `89–114` を選択、保存性ロゴと位置別SAP/KDトラックを確認し、任意残基クリックで3D棒表示を連動 | `01`, `02` |
| プラスミド構成の確認 | `Plasmid` モードで環状マップ（7,420 bp）＋直線IGVトラック＋連続ズームスライダ＋SP切断箇所 `Cys22 \| Glu1` とコドンを観察 | `03` |
| 上市抗体等との比較 | Plotsの `Thera-SAbDab (n=240)` チェックで臨床抗体分布を背景に重ね、自候補の位置を評価 | `01`, `05` |
| 配列設計の確認（Design） | `Design` タブで改変前後1塩基/1残基Diff、翻訳QC、`WT ONLY` 明記の構造参照、変更台帳と出力FASTAを確認 | `07` |
| AIと研究相談（低優先度） | 右端トグルでローカルMCPパネルを開閉し、4ペインを保ったまま `mAb-04` の解析・操作チップ・承認付き編集提案を確認 | `08` |

---

## 4. 自律的なデザイン批判・改善ログ（Iteration 1 → 2 → 3）

初期案をそのまま完成品とせず、Headless Edge + WebGL で実画面（1680×1020）をレンダリングして目視検査し、以下の具体的欠陥を特定・修正しました。

### 第1回レンダリングの観察で判明した問題点と修正（→ Iteration 2）
1. **Antibodies 表の右端クリッピング（01, 01b, 08）:** 初期案では37%幅の列に6列を詰め込んだため `COMPUTED` ヘッダや `TAP`/`pI` 列が右端で切れていた。さらに AI パネル表示時（08）にツールバーのフィルタ欄とタブが窮屈だった。  
   → **修正:** 通常4ペイン時は `Developability` プリセットを主指標4列（`Agg 40°C`, `KD`, `SAP`, `TAP`）に凝縮し、定量比較モード（05）で全6列＋Statusを展開するレスポンシブ列設計に変更。ヘッダに `flex-wrap` を許容して重なりをゼロにした。
2. **Sequences 領域帯ラベルの切れ（`CDR-H...`）:** 1セル20pxの中に文字を入れたため `CDR-H3` が途中で切れていた。  
   → **修正:** 連続する同一領域をグルーピングした結合スパンバー（`band-span`）に変更し、`FR3` / `CDR-H3 (13 aa)` / `FR4` が正確に中央揃えで表示されるようにした。
3. **Structures ツールバーの衝突（05, 08）:** 左列拡大時やAIパネル表示時に `Color: Candidate / Chain` と `Sync Cam` が重なっていた。  
   → **修正:** ペインヘッダの折り返しと `min-height` 指定、選択要素幅の調整により、どのペイン幅でも衝突しない構成に改善。
4. **Plots 散布図のラベル重なり・Y軸タイトル欠落・参照点の人工的模様:** 初期案では `mAb-01 WT` と `mAb-03 Opt` の文字ラベルが重なり、左余白不足でY軸ラベルが切れていた。また `Thera-SAbDab` の擬似乱数が螺旋模様を作っていた。  
   → **修正:** 余白を `l:54, b:44` に拡張し、候補ごとに `textposition` を振り分けて重複を解消。参照点は線形合同法＋Box-Muller変換による自然な2次元分布に刷新し、State 05の棒グラフには欠測 `ADC-07` の `Missing (Pending)` 明示領域を追加した。
5. **State 08（AIパネル）の科学的整合性不備:** AIの回答は `mAb-04` と `H:Y105W (IMGT 113)` を指摘しているのに、Structures のオーバーレイ表示が `mAb-02`・`H:W99` のままになっていた。  
   → **修正:** 選択連動ロジックを統一し、State 08 では Sequences・Structures・Plots・StatusBar・AIチップのすべてが `mAb-04` と `H:Y105W (pos 105 / IMGT 113)` を指すように修正した。
6. **Sequences 拡大（02）・Plasmid（03）・Library（06）・Design（07）の下部余白:** 拡大時に無意味な空白が残っていた。  
   → **修正:** 説明カードではなく実研究情報（02: 領域別配列一致率マトリクスと残基テレメトリ表、03: SnapGene指標付きFeature表、06: プロジェクト横断利用実績とSP三層構造図、07: 構成マップ・変更台帳・出力FASTAプレビュー）を配置し、情報密度を高めた。

### 第2回レンダリングの再検査と最終微調整（→ Iteration 3）
- 第2回の9枚を全点再確認し、表・図・3D表面・ダークモードの可読性が大きく向上したことを確認。
- さらに細部点検で発見した **State 08 配列トラックの表記ゆれ（`WT vs F99` → `WT vs DM`）** と **State 04 右ビューポート下部のカラーバーとRMSDチップの余白接近（`96px → 72px`）** を修正し、第3回キャプチャで最終確認を完了。

---

## 5. 開発者への申し送り・技術的制約

- 既存の `antibody_insight/` 実装（65件の回帰試験および未コミットの `properties.py` 等）は一切変更・破壊していません。
- 本デザインプロトタイプで採用した CSS トークン（`styles.css`）、テーブルの階層＋由来バッジ構造、連結領域スパンバー、3Dmol HUD配置は、そのまま既存の `antibody_insight/ui/`（pywebview + WebView2 + 3Dmol.js + Plotly.js）へ段階的・可逆的に移植可能です。
- 実際の実装移行時は、`Antibodies` の列表示切り替えと `Plots` の2軸・欠測処理が既存の `project.py` / `comparison.py` の契約（曖昧・欠測値の除外、代表構造の不変性）を厳密に維持することを確認してください。
