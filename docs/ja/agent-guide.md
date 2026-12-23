# Antibody Insight 開発規則

起動時に [公開製品要件](../../docs/requirements/Product_Requirements_Public.md)、[ゴール](GOAL.md)、[設計仕様](../../docs/design/DESIGN_SPEC.ja.md)、[開発記録](DEVELOPMENT.md) を読む。実装を変える前に、該当する要件と受入条件、既存の実測を対応づける。

Antibodies、Sequences、Structures、Plots を中心に、同じ対象を往復して研究者が判断できることを優先する。基本版の受領・観察・検証・出力を維持する。Design、Advanced Analytics、AI Integration は同じ製品の拡張。フェーズによる要求削減をしない。英語で製品を提供し、日本語で管理・報告する。

変更前に、公開要件・受入条件との対応、操作、入出力、対象、正常例と境界例を記す。科学計算・描画は既存ライブラリを優先し、対象・座標・単位・欠測・出典を独立の値と照合する。研究資料は端末内に保つ。確定要求、科学的意味、ライセンス区分の変更、外部共有、破壊的操作は依頼者に確認する。各変更で実行・GUI確認・修正を繰り返し、証拠と残課題を開発記録に残す。再開時は最新の実測から再走し、完了判定は実際に確認した受入条件と実行環境に限る。

Windows の Python 3.12 用仮想環境に `requirements-dev.txt` を入れる。日常のUI確認は `.\start.ps1` でソースを起動する。GUI再走も通常はソースで実行する。配布確認時だけ `.\build.ps1` でexeとZIPを作り、再走スクリプトに `--executable dist/AntibodyInsight/AntibodyInsight.exe` を渡す。回帰試験は `.\.venv\Scripts\python.exe -B .\tests\run_suite.py`（一時basetempを使用し、bytecodeとpytest cacheを残さない）。

`antibody_insight/desktop.py` がローカルファイル操作、`project.py` がSQLite保存と集計、`imports.py`・`alignment.py`・`structures.py` が科学データの処理、`ui/` が4ペインの表示を担当する。`examples/` に英語の入力例、`tests/` に照合手順、`docs/evidence/` に実測を置く。

定例のGUI再走は結果JSONを残す。`desktop_replay.py` と `public_maturation_reference_replay.py` は受入証拠を採取するときだけ `--evidence` を渡す。他の再走で画像が既定の場合は一時出力先で実行し、失敗の診断画像と受入に必要な画像だけを保存する。再走は一時領域と出力先に各256 MiB、ビルドは一時領域と作業先に各1 GiBの空きを確保してから始める。配布物は `dist/` に最新版の展開済みアプリとZIPを各1つ保持する。既存の受入証拠と研究資料は保持する。

GUI試験では起動側が試験専用の一時フォルダーを確保し、終了処理で子プロセスを閉じてから片付ける。残留したときは今回のパス・容量を記録し、原因を直してから反復する。容量を調べるときはドライブ全体の空きと、試験が作ったファイルの増減を個別に測る。
