"""Replay recovery, offline use and restoration from a closed project backup."""
import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect
from desktop_replay import check_replay_space, open_project_menu, run
from file_replay import choose_file, close_project_window
from antibody_insight import example, imports, project


def interrupt_writer(db, source):
    packet=imports.parse_file(source)
    first,_second=packet["records"]

    def interrupted_input():
        yield first
        # The actual commit loop has saved the first row inside its transaction.
        os._exit(73)

    packet["records"]=interrupted_input()
    project.commit(db,packet)


def check_database(path):
    with project.connection(path) as conn:
        assert conn.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
        structure_count = conn.execute("SELECT count(*) FROM structure").fetchone()[0]
        sources = {row["hash"]: hashlib.sha256(row["bytes"]).hexdigest()
                   for row in conn.execute("SELECT hash,bytes FROM source")}
        assert sources and all(key == digest for key, digest in sources.items())
        assert structure_count > 0
    summary = project.summary(path)
    summary.pop("title")
    return summary, sources, structure_count


def verify(output, executable, *, evidence=False):
    check_replay_space(output.parent)
    output.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        db=Path(tmp)/"Recovery.ais"
        source=Path(tmp)/"Interrupted.csv"
        source.write_text("candidate,component,kind,sequence\nC,Part,AA,MA\nD,Part,AA,AA\n")
        project.create_project(db)
        example.populate(db)
        before=project.summary(db)
        child=subprocess.run([sys.executable,__file__,"--interrupt",db,source])
        assert child.returncode==73 and project.summary(db)==before
        packet=imports.parse_file(source)
        with project.connection(db) as conn:
            assert conn.execute("PRAGMA integrity_check").fetchone()[0]=="ok"
            assert not conn.execute("SELECT 1 FROM source WHERE hash=?",(packet["sha"],)).fetchone()
        project.commit(db,packet)
        assert len(project.summary(db)["candidates"])==len(before["candidates"])+2
        online_requests=[]
        offline_requests=[]
        blocked_external_requests=[]
        external_block_probe=None
        allowed_hosts={"127.0.0.1","localhost","::1"}

        def offline(page,_pid):
            nonlocal external_block_probe
            expect(page.locator("#coordinate")).to_contain_text("Chain A", timeout=20000)

            def record_online(req):
                parsed=urlsplit(req.url)
                if parsed.scheme in {"http","https","ws","wss"}:
                    online_requests.append({"scheme":parsed.scheme,"host":parsed.hostname,"path":parsed.path})
            page.on("request",record_online)
            page.reload()
            expect(page.locator("#coordinate")).to_contain_text("Chain A",timeout=20000)
            page.locator('[data-base="2"]').click()
            expect(page.locator("#coordinate")).to_contain_text("10A")
            expect(page.locator("#plot .point").first).to_be_visible()
            expect(page.locator("#molecule canvas").first).to_be_visible()
            external=[item for item in online_requests if item["host"] not in allowed_hosts]
            assert not external,external
            page.remove_listener("request",record_online)

            def keep_loopback_only(route):
                parsed=urlsplit(route.request.url)
                if parsed.scheme not in {"http","https","ws","wss"}:
                    route.continue_()
                    return
                offline_requests.append({"scheme":parsed.scheme,"host":parsed.hostname,"path":parsed.path})
                if parsed.hostname not in allowed_hosts:
                    blocked_external_requests.append(route.request.url)
                    route.abort("internetdisconnected")
                    return
                route.continue_()
            page.route("**/*",keep_loopback_only)
            probe=page.context.new_page()
            probe.route("**/*",keep_loopback_only)
            try:
                probe.goto("https://offline-check.invalid/ping",wait_until="commit",timeout=5000)
                external_block_probe="unexpectedly-reached"
            except Exception:
                external_block_probe="blocked-before-network"
            finally:
                probe.close()
            assert external_block_probe=="blocked-before-network",external_block_probe
            assert blocked_external_requests==["https://offline-check.invalid/ping"],blocked_external_requests
            page.reload()
            expect(page.locator("#coordinate")).to_contain_text("Chain A",timeout=20000)
            page.locator('[data-base="2"]').click()
            expect(page.locator("#coordinate")).to_contain_text("10A")
            expect(page.locator("#plot .point").first).to_be_visible()
            expect(page.locator("#molecule canvas").first).to_be_visible()
            open_project_menu(page, "note")
            page.locator("#noteText").fill("Offline observation at A 10A.")
            page.locator("#saveNote").click()
            expect(page.locator("#noteDialog")).not_to_be_visible()
            assert blocked_external_requests==["https://offline-check.invalid/ping"],blocked_external_requests

        result=run(db,output.parent,False,executable,offline,close_window=close_project_window)
        database_before, sources_before, structures_before = check_database(db)
        state=database_before["state"]
        assert state["note"]=="Offline observation at A 10A." and state["position"]==2
        assert not any(db.with_name(db.name + ending).exists() for ending in ("-journal", "-wal", "-shm"))
        backup = Path(tmp) / "Backup" / db.name
        restored = Path(tmp) / "復元フォルダ" / "Restored project.ais"
        backup.parent.mkdir()
        restored.parent.mkdir()
        shutil.copy2(db, backup)
        shutil.copy2(backup, restored)
        digest = hashlib.sha256(db.read_bytes()).hexdigest()
        assert all(hashlib.sha256(item.read_bytes()).hexdigest() == digest for item in (backup, restored))
        db.rename(db.with_name("Original parked.ais"))
        assert not db.exists()
        assert check_database(restored) == (database_before, sources_before, structures_before)
        damaged = restored.parent / "Damaged.ais"
        damaged.write_bytes(b"Invalid project fixture; this file does not contain a SQLite database.\n")
        restored_plot = {}

        def inspect_restored(page, pid):
            expect(page.locator("#coordinate")).to_contain_text("Chain A · 10A · sequence 2",timeout=20000)
            expect(page.locator("#pos")).to_have_value("2")
            expect(page.locator("#plot .point").first).to_be_visible()
            expect(page.locator("#axisContext")).to_contain_text("Example recovery · %")
            values = page.locator("#plot").evaluate("element=>element.data.flatMap(trace=>Array.from(trace.y))")
            assert sorted(values) == [0, 12.5], values
            restored_plot.update(metric="Example recovery", unit="%", values=values)
            expect(page.locator("#molecule canvas").first).to_be_visible()
            open_project_menu(page, "note")
            expect(page.locator("#noteText")).to_have_value(state["note"])
            page.locator("#noteDialog").press("Escape")
            expect(page.locator("#noteDialog")).not_to_be_visible()
            if evidence:
                page.screenshot(path=str(output.with_name("restored-local-workspace.png")))
            before_open = page.evaluate("async()=> await window.pywebview.api.current()")
            open_project_menu(page, "openProject")
            choose_file(pid, damaged)
            expect(page.locator("#status")).to_contain_text("file is not a database")
            after_open = page.evaluate("async()=> await window.pywebview.api.current()")
            assert before_open == after_open
            expect(page.locator("#coordinate")).to_contain_text("Chain A · 10A · sequence 2")

        restored_result = run(restored, output.parent, True, executable, inspect_restored,
                              close_window=close_project_window)
        assert check_database(restored) == (database_before, sources_before, structures_before)
        assert hashlib.sha256(backup.read_bytes()).hexdigest() == digest
        result.update(interrupted_writer_exit=73,integrity_check="ok",partial_import_rows=0,
                      partial_source_retained=False,retry_candidates_added=2,online_page_requests=online_requests,
                      observed_hosts=sorted({item["host"] for item in online_requests}),
                      external_hosts=sorted({item["host"] for item in online_requests if item["host"] not in allowed_hosts}),
                      offline_page_requests=offline_requests,
                      blocked_external_requests=blocked_external_requests,
                      external_block_probe=external_block_probe,
                      online_reload=True,offline_reload=True,persisted_position=2,
                      offline_mode="external HTTP(S)/WebSocket denied; loopback allowed",
                      backup=dict(sha256=digest, bytes=backup.stat().st_size, source_blobs=len(sources_before),
                                  structures=structures_before, original_path_available=False,
                                  restored_database_matches=True, damaged_open_rejected=True,
                                  active_project_preserved=True, restored_gui=restored_result,
                                  restored_plot=restored_plot))
        output.write_text(json.dumps(result,indent=2),encoding="utf-8")


if __name__=="__main__":
    if sys.argv[1:2]==["--interrupt"]:
        interrupt_writer(Path(sys.argv[2]),Path(sys.argv[3]))
    else:
        parser=argparse.ArgumentParser(description=__doc__)
        parser.add_argument("output",type=Path)
        parser.add_argument("--executable",type=Path)
        parser.add_argument("--evidence", action="store_true", help="Keep GUI evidence screenshots on success.")
        args=parser.parse_args()
        verify(args.output,args.executable,evidence=args.evidence)
