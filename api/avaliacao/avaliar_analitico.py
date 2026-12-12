"""
Executa os cenários de cenarios_analitico.json contra a API real
(GET /api/v1/analytics/insights) e calcula a matriz de confusão, precisão,
recall e F1 (Sokolova; Lapalme, 2009), além da latência.

Uso: python avaliar_analitico.py http://localhost:8080
Saída: resultados_analitico.json e resumo no terminal.
"""
import json
import os
import statistics
import sys
import time
import uuid
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080") + "/api/v1"
CLASSES = ["BAIXO", "MEDIO", "ALTO"]


def call(method, path, token=None, body=None, timeout=120):
    req = urllib.request.Request(BASE + path, method=method,
                                 data=None if body is None else json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json",
                                          **({"Authorization": "Bearer " + token} if token else {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        raw = r.read().decode()
        return json.loads(raw) if raw and raw[0] in "[{" else raw


def preparar(cenario):
    email = f"aval-{cenario['id'].lower()}-{uuid.uuid4().hex[:6]}@teste.com"
    call("POST", "/auth/register", body={"name": "Avaliação", "email": email, "password": "Senha123!"})
    token = call("POST", "/auth/login", body={"email": email, "password": "Senha123!"})
    cats = {c["name"]: c["id"] for c in call("GET", "/categories", token)}
    if any(l.get("nova") for l in cenario["lancamentos"]):
        cats["Viagem"] = call("POST", "/categories", token, {"name": "Viagem", "type": "EXPENSE"})["id"]
    anomalia_id = None
    for l in cenario["lancamentos"]:
        t = call("POST", "/transactions", token, {"categoryId": cats[l["categoria"]], "description": "lançamento",
                                                  "value": l["valor"], "date": l["data"]})
        if l["tag"] == "anomalia":
            anomalia_id = t["id"]
    if cenario["orcamento"]:
        ano, mes = map(int, cenario["mes"].split("-"))
        call("POST", "/budgets", token, {"categoryId": cats[cenario["orcamento"]["categoria"]],
                                         "limitValue": cenario["orcamento"]["limite"], "month": mes, "year": ano})
    return token, anomalia_id


def prf(tp, fp, fn):
    p = tp / (tp + fp) if tp + fp else 0.0
    r = tp / (tp + fn) if tp + fn else 0.0
    f = 2 * p * r / (p + r) if p + r else 0.0
    return round(p, 3), round(r, 3), round(f, 3)


def main():
    cenarios = json.load(open("cenarios_analitico.json", encoding="utf-8"))
    resultados = []
    pausa = float(os.environ.get("PAUSA_S", "4"))  # respeita o limite de requisições por minuto da API
    for c in cenarios:
        time.sleep(pausa)
        token, anomalia_id = preparar(c)
        ano, mes = c["mes"].split("-")
        t0 = time.perf_counter()
        r = call("GET", f"/analytics/insights?month={int(mes)}&year={ano}", token)
        ms = round((time.perf_counter() - t0) * 1000)
        previstas = [a["lancamentoId"] for a in r["analise"]["anomalias"]]
        resultados.append({"id": c["id"], "origem": r["origem"], "tentativas": r["tentativas"], "latencia_ms": ms,
                           "risco_gold": c["gold"]["risco"], "risco_previsto": r["analise"]["risco"],
                           "anomalia_gold": anomalia_id, "anomalias_previstas": previstas,
                           "justificativa": r["analise"]["justificativa"]})
        print(c["id"], r["origem"], c["gold"]["risco"], "->", r["analise"]["risco"], "| anomalia",
              anomalia_id, "->", previstas, f"| {ms} ms", flush=True)

    ia = [x for x in resultados if x["origem"] == "IA"]
    resumo = {"cenarios": len(resultados), "respondidos_pela_ia": len(ia),
              "contingencia_regras": len(resultados) - len(ia)}

    # Matriz de confusão do risco (linhas = verdadeiro, colunas = previsto), só respostas da IA
    matriz = {g: {p: 0 for p in CLASSES} for g in CLASSES}
    for x in ia:
        matriz[x["risco_gold"]][x["risco_previsto"]] += 1
    por_classe = {}
    for k in CLASSES:
        tp = matriz[k][k]
        fp = sum(matriz[g][k] for g in CLASSES if g != k)
        fn = sum(matriz[k][p] for p in CLASSES if p != k)
        por_classe[k] = dict(zip(["precisao", "recall", "f1"], prf(tp, fp, fn)), suporte=sum(matriz[k].values()))
    resumo["risco"] = {"matriz": matriz, "por_classe": por_classe,
                       "acuracia": round(sum(matriz[k][k] for k in CLASSES) / max(1, len(ia)), 3),
                       "f1_macro": round(statistics.mean(v["f1"] for v in por_classe.values()), 3)}

    # Anomalias, por lançamento: TP = anomalia injetada sinalizada; FP = outro lançamento sinalizado
    tp = sum(1 for x in ia if x["anomalia_gold"] and x["anomalia_gold"] in x["anomalias_previstas"])
    fn = sum(1 for x in ia if x["anomalia_gold"] and x["anomalia_gold"] not in x["anomalias_previstas"])
    fp = sum(len([a for a in x["anomalias_previstas"] if a != x["anomalia_gold"]]) for x in ia)
    tn = sum(1 for x in ia if not x["anomalia_gold"] and not x["anomalias_previstas"])
    p, r, f = prf(tp, fp, fn)
    resumo["anomalias"] = {"tp": tp, "fp": fp, "fn": fn, "cenarios_sem_anomalia_corretos": tn,
                           "precisao": p, "recall": r, "f1": f}

    lat = sorted(x["latencia_ms"] for x in ia) or [0]
    p95 = lat[min(len(lat) - 1, int(round(0.95 * len(lat))) - 1)]
    resumo["latencia_ms"] = {"media": round(statistics.mean(lat)), "mediana": round(statistics.median(lat)),
                             "p95": p95, "max": lat[-1]}
    json.dump({"resumo": resumo, "resultados": resultados}, open("resultados_analitico.json", "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    print(json.dumps(resumo, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
