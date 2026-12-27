# TAP 2 モデル計算

## 要件と検証

| 項目 | 内容 | 受入条件と検証 |
| --- | --- | --- |
| Q | 登録した抗体の TAP-2 指標をどの根拠で比較できるか | 配列、モデル、計算条件を特定できる |
| R | ローカルで既存の ABodyBuilder2 Fv モデルを公式 TAP 2.0.1 で評価する | IMGT 番号の H/L、完全な配列、宣言したモデル版を照合する |
| AC | 5 指標を出典付きで返す | 公式固定モデルの回帰値と照合し、不適切な入力や依存欠落では値を返さない |
| V | 公式テストと境界試験 | PSH/PPC/PNC は絶対誤差 0.0001、SFvCSP は 0.01 以内。CDR 長は整数一致 |

操作はモデルを選び、モデル生成法と版を確認してローカル計算する。入力は IMGT 番号付き、水素を除いた ABodyBuilder2 の H/L 座標と対応する VH/VL 配列。出力は値、単位、手法、版、モデル SHA-256 と計算条件。実験構造や生成法不明の構造には適用しない。入力を外部に送らない。

正常例は公式の固定モデル。境界例は鎖欠落、配列不一致、重複番号、水素、複数モデル、未確認の生成法、ライブラリ欠落。生成法の宣言は真正性を証明しないため、利用者が出典を確認する必要がある。

## 実行と照合

`tools/tap2_model.py` は標準入力の JSON を受け、標準出力に結果 JSON を一つ返す。入力キーは `model_method`、`model_version`、`pdb_text`、`heavy_sequence`、`light_sequence`。SHA-256 は `pdb_text` の UTF-8 バイト列を対象とする。失敗時は `status: error` と終了コード 1 を返す。

公式 [TAP 2.0.1](https://github.com/oxpig/TAP/tree/v2.0.1) の `CreateAnnotation` を使用する。計算用 Python に `tap-developability==2.0.1` と Biopython、NumPy、SciPy、FreeSASA が必要。配列からの構造生成は行わず、各依存ライブラリの版を結果に記録する。Windows の標準アプリ配布物には計算環境を同梱しない。

公式テストの [固定モデル](https://github.com/oxpig/TAP/tree/ecd57bf7ab583dfe9fce1261da9cdb93ec522b55/tests/data/models) と [期待値](https://github.com/oxpig/TAP/blob/ecd57bf7ab583dfe9fce1261da9cdb93ec522b55/tests/test_profilers.py) を使用する。SHA-256 は試験コードに記録した。ローカルのモデル保存先を `TAP2_FIXTURE_DIR` に設定して `python -B -m unittest discover -s tests -p test_tap2_model.py -v` を実行する。試験は取得や送信を行わない。論文の参照分布と TAP 2.0.1 の全件同値は未検証。
