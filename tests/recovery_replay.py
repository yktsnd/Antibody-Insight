"""Recover an interrupted local import and inspect a project with WebView offline."""
import argparse
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect
from desktop_replay import run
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


def verify(output,executable):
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
            page.screenshot(path=str(output.with_name("online-local-workspace.png")))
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
            page.locator("#note").click()
            page.locator("#noteText").fill("Offline observation at A 10A.")
            page.locator("#saveNote").click()
            expect(page.locator("#noteDialog")).not_to_be_visible()
            page.screenshot(path=str(output.with_name("offline-local-workspace.png")))
            assert blocked_external_requests==["https://offline-check.invalid/ping"],blocked_external_requests
        result=run(db,output.parent,False,executable,offline)
        state=project.summary(db)["state"]
        assert state["note"]=="Offline observation at A 10A." and state["position"]==2
        result.update(interrupted_writer_exit=73,integrity_check="ok",partial_import_rows=0,
                      partial_source_retained=False,retry_candidates_added=2,online_page_requests=online_requests,
                      observed_hosts=sorted({item["host"] for item in online_requests}),
                      external_hosts=sorted({item["host"] for item in online_requests if item["host"] not in allowed_hosts}),
                      offline_page_requests=offline_requests,
                      blocked_external_requests=blocked_external_requests,
                      external_block_probe=external_block_probe,
                      online_reload=True,offline_reload=True,persisted_position=2,
                      offline_mode="external HTTP(S)/WebSocket denied; loopback allowed")
        output.write_text(json.dumps(result,indent=2),encoding="utf-8")


if __name__=="__main__":
    if sys.argv[1:2]==["--interrupt"]:
        interrupt_writer(Path(sys.argv[2]),Path(sys.argv[3]))
    else:
        parser=argparse.ArgumentParser(description=__doc__)
        parser.add_argument("output",type=Path)
        parser.add_argument("--executable",type=Path)
        args=parser.parse_args()
        verify(args.output,args.executable)
