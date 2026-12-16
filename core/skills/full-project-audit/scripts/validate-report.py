#!/usr/bin/env python3
"""Valida audit-data.json contra o contrato (schemas/) + regras semânticas do guia.
Uso: python3 validate-report.py --input <audit-data.json> [--json]
Saida: exit 0 se sem erros fatais, 1 se houver. Warnings nao bloqueiam."""
import json, sys, argparse, collections

DIMS = ["SEG","ARQ","STK","COD","PER","DB","DEP","INF","DSO","TST","UX","OBS","ESC","MAN","DOC"]
SEV = ["critical","high","medium","low","info"]
ACTIVE_STATES = {"confirmado","potencial","inconclusivo"}

def err(E,m): E.append(m)
def warn(W,m): W.append(m)

def validate(d):
    E, W = [], []
    for k in ["schema_version","methodology_version","template_version","audit","dimensions","skills",
              "raw_findings","findings","evidence","stack","metrics","quality_gate","remediation",
              "history","validation"]:
        if k not in d: err(E,f"campo obrigatorio ausente: {k}")
    if E: return E,W

    a=d["audit"]
    if a.get("mode")!="diagnostico": err(E,"audit.mode deve ser 'diagnostico'")
    if not isinstance(a.get("round"),int) or a["round"]<1: err(E,"audit.round invalido")
    if not a.get("snapshot",{}).get("kind"): err(E,"audit.snapshot.kind ausente")

    dims={x["id"]:x for x in d["dimensions"]}
    missing=[x for x in DIMS if x not in dims]
    if missing: err(E,f"dimensoes ausentes das 15: {missing}")
    for did,dm in dims.items():
        s=dm.get("score")
        if s is not None and not (0<=s<=100): err(E,f"{did}.score fora de 0-100: {s}")
        c=dm.get("coverage")
        if c is not None and not (0<=c<=100): err(E,f"{did}.coverage fora de 0-100: {c}")
        st=[x["status"] for x in dm.get("controls",[])]
        avaliados=[x for x in dm.get("controls",[]) if x["status"] in ("aprovado","parcial","reprovado")]
        if s is None and avaliados: warn(W,f"{did}: score null com {len(avaliados)} controles avaliados")
        if s is not None and not avaliados: warn(W,f"{did}: score {s} sem controle avaliado")
        if any(x["status"]=="parcial" and not x.get("reason") for x in dm["controls"]):
            warn(W,f"{did}: controle parcial sem reason")

    findings=d["findings"]
    ids=[f["id"] for f in findings]
    dup=[i for i,c in collections.Counter(ids).items() if c>1]
    if dup: err(E,f"IDs de findings duplicados: {dup}")

    ev={e["id"] for e in d["evidence"]}
    fids=set(ids)
    for f in findings:
        for eid in f.get("evidence_ids",[]):
            if eid not in ev: err(E,f"{f['id']}: evidence_id quebrado {eid}")
        if f.get("dimension_id") not in DIMS: err(E,f"{f['id']}: dimension_id invalido {f.get('dimension_id')}")
        if f.get("severity") not in SEV: err(E,f"{f['id']}: severity invalida {f.get('severity')}")
        if f.get("status")=="confirmado" and not f.get("evidence_ids"):
            err(E,f"{f['id']}: status confirmado sem evidencia")
        if f.get("status")=="potencial" and not f.get("review",{}).get("notes"):
            warn(W,f"{f['id']}: potencial sem nota de revisao")
        for rid in f.get("related_ids",[]):
            if rid not in fids: warn(W,f"{f['id']}: related_id desconhecido {rid}")
        m=f.get("method")
        if m=="dynamic" and not any(e.get("method")=="dynamic" for e in d["evidence"] if e["id"] in f.get("evidence_ids",[])):
            warn(W,f"{f['id']}: method dynamic sem evidencia dinamica")

    rf=d["raw_findings"]
    for r in rf:
        if r.get("discarded") and not r.get("discard_reason"): err(E,f"raw {r['id']}: descartado sem motivo")
        if not r.get("discarded") and r.get("unique_id") not in fids and r.get("unique_id") is not None:
            err(E,f"raw {r['id']}: unique_id quebrado {r.get('unique_id')}")

    sk=d["skills"]
    skids={s["id"] for s in sk}
    for f in findings:
        for sid in f.get("skill_ids",[]):
            if sid not in skids: warn(W,f"{f['id']}: skill_id desconhecido {sid}")
    for s in sk:
        if s["status"] in ("concluida","parcial") and not s.get("evidence_ids") and not s.get("raw_finding_ids"):
            warn(W,f"skill {s['id']}: {s['status']} sem evidencias nem findings")

    m=d["metrics"]; sev=m["severity"]
    active=[f for f in findings if f["status"] in ACTIVE_STATES]
    sevcount=collections.Counter(f["severity"] for f in active)
    for s in SEV:
        if sev[s]!=sevcount[s]: err(E,f"metrics.severity.{s}={sev[s]} != {sevcount[s]} achados ativos")
    if m["active_total"]!=len(active): err(E,f"metrics.active_total={m['active_total']} != {len(active)}")
    if m["unique_total"]!=len(findings): err(E,f"metrics.unique_total={m['unique_total']} != {len(findings)}")
    if m["raw_total"]!=len(rf): err(E,f"metrics.raw_total={m['raw_total']} != {len(rf)}")
    discarded=[r for r in rf if r.get("discarded")]
    if m["discarded_total"]!=len(discarded): err(E,f"metrics.discarded_total={m['discarded_total']} != {len(discarded)}")
    nondiscard=[r for r in rf if not r.get("discarded")]
    mapped={r["unique_id"] for r in nondiscard if r.get("unique_id")}
    if len(mapped)==len(fids):
        exp=len(nondiscard)-len(fids)
        if m["duplicate_total"]!=exp: err(E,f"metrics.duplicate_total={m['duplicate_total']} != {exp}")
    else:
        if m["duplicate_total"]!=0 or len(mapped)<len(nondiscard):
            warn(W,"duplicate_total nao reconciliado: nem todos os brutos mapeiam a um grupo")
    hs=m.get("health_score")
    if hs is not None and not (0<=hs<=100): err(E,f"health_score fora de 0-100: {hs}")
    aval=[dm for dm in dims.values() if dm["score"] is not None]
    if aval and hs is not None:
        tw=sum(x["weight"] for x in aval)
        calc=round(sum(x["score"]*x["weight"] for x in aval)/tw,1)
        if abs(calc-hs)>0.15: err(E,f"health_score={hs} != calculado {calc} (media ponderada das dimensoes)")
    if not aval and hs is not None: err(E,"health_score com valor mas nenhuma dimensao avaliada")

    g=d["quality_gate"]
    if not g.get("policy_version"): err(E,"quality_gate sem policy_version")
    if not g.get("criteria"): warn(W,"quality_gate sem criteria registrados")
    open_crit=[f["id"] for f in findings if f["severity"]=="critical" and f["status"]=="confirmado"]
    if open_crit and g["status"]=="aprovado":
        err(E,f"gate aprovado com criticos confirmados abertos: {open_crit}")
    if not open_crit and g["status"]=="reprovado" and not g.get("blockers"):
        warn(W,"gate reprovado sem criticos confirmados e sem blockers registrados")
    if g["status"]=="aprovado_com_ressalvas" and not g.get("exceptions"):
        warn(W,"gate aprovado_com_ressalvas sem exceptions")

    for r in d["remediation"]:
        for fid in r.get("finding_ids",[]):
            if fid not in fids: warn(W,f"remediation {r['id']}: finding_id desconhecido {fid}")
    return E,W

VALID_STATUS={"backlog","prioridade_alta","em_andamento","validacao","concluido"}
def validate_board(b,audit_ids,fids):
    E,W=[],[]
    for k in ["schema_version","project_id","board_id","revision","audit_refs","tasks","event_log"]:
        if k not in b:err(E,f"board: campo ausente {k}")
    if E:return E,W
    ids=[t["id"] for t in b["tasks"]]
    dup=[i for i,c in collections.Counter(ids).items() if c>1]
    if dup:err(E,f"board: ids de tarefas duplicados {dup}")
    for t in b["tasks"]:
        if t.get("status") not in VALID_STATUS:err(E,f"board {t['id']}: status invalido {t.get('status')}")
        for fid in t.get("finding_ids",[]):
            if fid not in fids:warn(W,f"board {t['id']}: finding_id desconhecido {fid}")
        if t.get("audit_id") not in audit_ids:warn(W,f"board {t['id']}: audit_id nao vinculado {t.get('audit_id')}")
        for dep in t.get("dependency_task_ids",[]):
            if dep not in ids:warn(W,f"board {t['id']}: dependencia desconhecida {dep}")
        if t.get("status")=="em_andamento" and (t.get("approval") or {}).get("status")!="approved":
            err(E,f"board {t['id']}: em andamento sem aprovacao")
        if t.get("status")=="validacao" and not t.get("execution_evidence_ids"):
            err(E,f"board {t['id']}: em validacao sem evidencia de implementacao")
        if t.get("status")=="concluido" and (t.get("validation") or {}).get("status")!="passed":
            err(E,f"board {t['id']}: concluido sem validacao passed")
    return E,W

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--input",required=True)
    ap.add_argument("--board",default=None,help="correction-board.json opcional")
    ap.add_argument("--json",action="store_true")
    a=ap.parse_args()
    try:
        d=json.load(open(a.input,encoding="utf-8"))
    except Exception as e:
        print(f"FATAL: input nao e JSON valido: {e}"); return 1
    E,W=validate(d)
    if "correction_board_ref" not in d:
        warn(W,"correction_board_ref ausente (campo v1.1)")
    if a.board:
        try:
            b=json.load(open(a.board,encoding="utf-8"))
            audit_ids={d["audit"]["id"]}|{h.get("audit_id") for h in d.get("history",[]) if isinstance(h,dict)}
            fids={f["id"] for f in d.get("findings",[])}
            be,bw=validate_board(b,audit_ids,fids);E+=be;W+=bw
        except Exception as e:
            err(E,f"board: nao e JSON valido: {e}")
    out={"status":"falhou" if E else "passou","errors":E,"warnings":W}
    if a.json: print(json.dumps(out,ensure_ascii=False,indent=1))
    else:
        print(("FALHOU" if E else "PASSOU")+f" — {len(E)} erros, {len(W)} warnings")
        for x in E: print("  ERRO:",x)
        for x in W: print("  WARN:",x)
    # grava validacao de volta no dataset? nao — gerador decide. retorna status.
    return 1 if E else 0

if __name__=="__main__":
    sys.exit(main())
