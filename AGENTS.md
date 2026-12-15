# Antibody Insight 開発規則

起動時に [開発指示](docs/requirements/Antibody_Insight_Agent_Launch_Prompt.md)、[仕様 v1.1](docs/requirements/Antibody_Insight_Product_Requirements_with_Interview.md)、[聞き取り原文](docs/requirements/Antibody_Insight_Interview_Record.md)、[ゴール](GOAL.md)、[開発記録](DEVELOPMENT.md) を読む。最新の明示指示、本人の発言（後の訂正を優先）、確定仕様、技術候補の順で判断する。

Antibodies、Sequences、Structures、Plots を中心に、同じ対象を往復して研究者が判断できることを優先する。基本版の受領・観察・検証・出力を維持する。Design、Advanced Analytics、AI Integration は同じ製品の拡張。フェーズによる要求削減をしない。英語で製品を提供し、日本語で管理・報告する。

変更前に Q/R/AC/V、操作、入出力、対象、正常例と境界例を記す。科学計算・描画は既存ライブラリを優先し、対象・座標・単位・欠測・出典を独立の値と照合する。研究資料は端末内に保つ。確定要求、科学的意味、ライセンス区分の変更、外部共有、破壊的操作は依頼者に確認する。各変更で実行・GUI確認・修正を繰り返し、証拠と残課題を開発記録に残す。再開時は最新の実測から再走し、製品全体の合格には各受入条件の実測を要する。

Windows の Python 3.12 用仮想環境に `requirements-dev.txt` を入れる。日常のUI確認は `.\start.ps1` でソースを起動する。GUI再走も通常はソースで実行する。配布確認時だけ `.\build.ps1` でexeとZIPを作り、再走スクリプトに `--executable dist/AntibodyInsight/AntibodyInsight.exe` を渡す。回帰試験は `.\.venv\Scripts\python.exe -B .\tests\run_suite.py`（一時basetempを使用し、bytecodeとpytest cacheを残さない）。

`antibody_insight/desktop.py` がローカルファイル操作、`project.py` がSQLite保存と集計、`imports.py`・`alignment.py`・`structures.py` が科学データの処理、`ui/` が4ペインの表示を担当する。`examples/` に英語の入力例、`tests/` に照合手順、`docs/evidence/` に実測を置く。

定例のGUI再走は結果JSONを残す。`desktop_replay.py` と `public_maturation_reference_replay.py` は受入証拠を採取するときだけ `--evidence` を渡す。他の再走で画像が既定の場合は一時出力先で実行し、失敗の診断画像と受入に必要な画像だけを保存する。再走は一時領域と出力先に各256 MiB、ビルドは一時領域と作業先に各1 GiBの空きを確保してから始める。配布物は `dist/` に最新版の展開済みアプリとZIPを各1つ保持する。既存の受入証拠と研究資料は保持する。

GUI試験では起動側が試験専用の一時フォルダーを確保し、終了処理で子プロセスを閉じてから片付ける。残留したときは今回のパス・容量を記録し、原因を直してから反復する。容量を調べるときはドライブ全体の空きと、試験が作ったファイルの増減を個別に測る。
