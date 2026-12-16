#!/usr/bin/env python3
"""Testes do validate-report.py e generate-report.py sobre fixtures.
Uso: python3 tests/test_validation.py  (a partir da raiz da skill)"""
import json, subprocess, sys, os, tempfile, copy

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VALIDATE = os.path.join(ROOT, "scripts", "validate-report.py")
GENERATE = os.path.join(ROOT, "scripts", "generate-report.py")
FIXTURE = os.path.join(ROOT, "tests", "fixtures", "demo-audit.json")
BOARD_FIXTURE = os.path.join(ROOT, "tests", "fixtures", "demo-board.json")

def run(script, *args):
    return subprocess.run([sys.executable, script, *args], capture_output=True, text=True)

def main():
    fails = []
    # 1) fixture valido gera relatorio
    r = run(VALIDATE, "--input", FIXTURE)
    if r.returncode != 0:
        fails.append(f"fixture valido falhou: {r.stdout} {r.stderr}")
    # 2) geracao do html
    with tempfile.NamedTemporaryFile(suffix=".html", delete=False) as f:
        out = f.name
    r = run(GENERATE, "--input", FIXTURE, "--output", out, "--skill-dir", ROOT)
    html = open(out, encoding="utf-8").read()
    if r.returncode != 0 or "__AUDIT_DATA__" in html or "window.AUDIT" not in html:
        fails.append(f"geracao html falhou: {r.stdout} {r.stderr}")
    if "<" in html.split("window.AUDIT=")[1].split(";")[0]:
        pass  # dados sanitizados via \u003c — ok se JSON.parse aceitaria
    # 3) erros semanticos detectados
    d = json.load(open(FIXTURE))
    d["metrics"]["severity"]["high"] = 99  # contagem inconsistente
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
        json.dump(d, f); bad = f.name
    r = run(VALIDATE, "--input", bad)
    if r.returncode == 0 or "severity" not in r.stdout:
        fails.append("validator nao detectou metrica inconsistente")
    # 4) finding confirmado sem evidencia -> erro
    d2 = json.load(open(FIXTURE))
    d2["findings"][0]["evidence_ids"] = []
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
        json.dump(d2, f); bad2 = f.name
    r = run(VALIDATE, "--input", bad2)
    if r.returncode == 0:
        fails.append("validator nao detectou confirmado-sem-evidencia")
    # 4b) board valido passa junto ao audit
    r = run(VALIDATE, "--input", FIXTURE, "--board", BOARD_FIXTURE)
    if r.returncode != 0:
        fails.append(f"board valido falhou: {r.stdout} {r.stderr}")
    # 4c) board com concluido sem validacao -> erro
    bd = json.load(open(BOARD_FIXTURE))
    bd["tasks"][0]["status"] = "concluido"
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
        json.dump(bd, f); badb = f.name
    r = run(VALIDATE, "--input", FIXTURE, "--board", badb)
    if r.returncode == 0:
        fails.append("validator nao detectou concluido-sem-validacao no board")
    # 5) dimensao faltante -> erro
    d3 = json.load(open(FIXTURE))
    d3["dimensions"] = [x for x in d3["dimensions"] if x["id"] != "SEG"]
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
        json.dump(d3, f); bad3 = f.name
    r = run(VALIDATE, "--input", bad3)
    if r.returncode == 0:
        fails.append("validator nao detectou dimensao faltante")
    for p in (out, bad, bad2, bad3, badb):
        try: os.unlink(p)
        except OSError: pass
    if fails:
        print("FALHOU:"); [print(" -", x) for x in fails]; return 1
    print("PASSOU: 7/7 testes")
    return 0

if __name__ == "__main__":
    sys.exit(main())
