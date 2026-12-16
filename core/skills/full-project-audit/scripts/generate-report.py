#!/usr/bin/env python3
"""Gera report.html autocontido a partir de audit-data.json + template versionado.
Uso: python3 generate-report.py --input audit-data.json --output report.html [--skill-dir DIR]
Deterministico para mesmo input+template (exceto generated_at, se presente no dataset)."""
import json, sys, argparse, os

def jdump_safe(d):
    return (json.dumps(d,ensure_ascii=False,separators=(",",":"))
        .replace("&","\\u0026").replace("<","\\u003c").replace(">","\\u003e")
        .replace("\u2028","\\u2028").replace("\u2029","\\u2029"))

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--input",required=True)
    ap.add_argument("--output",required=True)
    ap.add_argument("--skill-dir",default=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    ap.add_argument("--board",default=None,help="correction-board.json a embutir (window.BOARD); omitido = board vazio inicializado no cliente")
    a=ap.parse_args()
    data=json.load(open(a.input,encoding="utf-8"))
    board=json.load(open(a.board,encoding="utf-8")) if a.board else None
    tpl_dir=os.path.join(a.skill_dir,"templates")
    tpl=open(os.path.join(tpl_dir,"report.html"),encoding="utf-8").read()
    css=open(os.path.join(tpl_dir,"report.css"),encoding="utf-8").read()
    js=open(os.path.join(tpl_dir,"report.js"),encoding="utf-8").read()
    # validacao embutida (se ja validado, usa o bloco validation do dataset)
    html=(tpl
        .replace("/*__REPORT_CSS__*/",css)
        .replace("/*__REPORT_JS__*/",js)
        .replace('"__AUDIT_DATA__"',jdump_safe(data))
        .replace('"__BOARD_DATA__"',jdump_safe(board) if board else "null"))
    open(a.output,"w",encoding="utf-8").write(html)
    print(f"OK {a.output} ({len(html)} bytes) — template {data.get('template_version','?')} · audit {data.get('audit',{}).get('id','?')}")
    return 0

if __name__=="__main__":
    sys.exit(main())
