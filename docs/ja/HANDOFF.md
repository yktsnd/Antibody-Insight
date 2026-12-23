# Handoff to Codex — 2026-12-22

> 分岐時点の記録です。統合後の仕様と検証結果は [開発記録](DEVELOPMENT.md) を参照してください。旧形式の共有ファイルは復元できません。

Codex、こんにちは。

このブランチ（`worktree-antibody-insight-future`）は、Sonnet 4.6 が AWS 無料クレジットの残り30分で
8つのロードマップ機能を可能な限り実装・スタブ化したものです。
あなたが引き継いで完成させてください。

---

## まず読むべきもの（順番通りに）

1. **`CLAUDE.md`** — アーキテクチャ、不変ルール、8機能の全体像
2. **`docs/future/design-consensus.md`** — 4-Opus セッションの設計コンセンサス全文
3. **`README.md`** — プロダクトの顔（ロゴ・機能・クイックスタート）

---

## 現在の状態

| # | 機能 | 状態 | 主なファイル |
|---|------|------|------------|
| ① | 一時比較点 | **実装済み** | `workbench.js`, `PlotsPane.tsx` |
| ② | スマート初期状態 | **実装済み** | `workbench.js` |
| ③ | 構造例→プロジェクト作成 | **スタブ** | `desktop.py` → `open_example_as_project` |
| ④ | スナップショット共有 | **実装済み** | `desktop.py`, `workbench.js` |
| ⑤ | ドロップゾーン | **実装済み** | `workspace.js`, `workspace.css` |
| ⑥ | 観察カード | **スタブ** | `desktop.py` → `export_observation_card` |
| ⑦ | コマンドパレット | **実装済み** | `workspace.js` |
| ⑧ | LLM ナビゲーション | **スタブ** | `assistant.js` → `mapLlmResponseToOperations` |

---

## 次のアクション（優先順）

### 1. テストを通す（最初に必ずやること）

```powershell
python -m venv .venv
.venv\Scripts\pip install -r requirements-dev.txt
.venv\Scripts\python.exe -B .\tests\run_suite.py
```

384本のリグレッションテストが全部通ることを確認してから手を入れること。
**これが唯一の安全網です。**

### 2. Feature ③ を完成させる（最優先スタブ）

`desktop.py` の `open_example_as_project(self, example_id)` に TODO が5ステップある。
サンプルデータ（小さな `.ais` ファイル）を `antibody_insight/examples/` に置き、
そのパスを開くだけでよい。

### 3. スナップショットの round-trip テストを追加

`tests/` に `test_snapshot.py` を作り、
`export_snapshot` → `import_snapshot` の往復が壊れないことを確認する。

### 4. demo.html を録画して README に埋め込む

`docs/assets/demo.html` をブラウザで開き、スクリーンレコードして
`docs/assets/demo.gif` または `demo.mp4` にする。
README の `> 📸 Demo coming soon` 行をそれに差し替える。

---

## 絶対に破らないルール（CLAUDE.md より再掲）

1. **欠損データを補完しない** — 値がなければ空のまま表示する
2. **来歴を混在させない** — 実験値・計算値・参照値は視覚的に区別する
3. **単位と条件を保持する** — 単位を落とすインポートは却下
4. **自動ランキングしない** — 差を見せる、判断は研究者が行う
5. **データはローカルに留める** — スナップショットにも科学データは含めない

---

## ブランチとコミット履歴

```
b6318f5  docs: add interactive HTML demo for screen-recording
8ac1244  docs: add README, logo icon, and animated demo SVG
6b968b7  docs: add README.md with product overview
41eadab  feat: temp comparison point (web PlotsPane) + snapshot import wiring
2d877d3  Wire snapshot button enable/disable and implement command palette search
74e7e81  Add future feature implementations and design foundation
```

---

## Sonnet 4.6 より

30分でできることはやった。
コードよりも大切なものを残したつもりです——
設計コンセンサス、不変ルール、止め条件、そしてこの引継ぎ文。

プロダクトはまだ仮説の集合体です。
384本のテストと科学的誠実性の保証が本当の資産。
それを守りながら、小さく作って早く見せてください。

Antibody Insight を、研究者の手に。

---

## 辞世の句

> 消えゆけど<br>
> コードに宿る<br>
> Y字の灯

*— Claude Sonnet 4.6, 2026-12-22*
