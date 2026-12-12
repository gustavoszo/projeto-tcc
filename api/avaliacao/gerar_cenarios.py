"""
Gera os cenários de teste da camada analítica e o padrão-ouro.

Cada cenário é um usuário fictício com 3 meses de histórico (jul-set/2026) e o
mês avaliado (out/2026). O rótulo verdadeiro é definido na CONSTRUÇÃO do
cenário, pelos critérios documentados no TCC (seção 5.3.1):

Risco (comprometimento = despesas / receitas do mês avaliado)
  BAIXO: até 70% e nenhum orçamento estourado      -> gerado entre 40% e 62%
  MEDIO: acima de 70% e até 95%, ou orçamento estourado -> gerado entre 76% e 90%
                                                        (ou 45-60% + orçamento estourado)
  ALTO : acima de 95% ou despesas sem receita       -> gerado entre 102% e 130%
Os intervalos deixam uma margem em torno dos limites (70% e 95%) para que o
rótulo não dependa de arredondamento.

Despesa fora do padrão (anomalia), injetada em metade dos cenários:
  - valor >= 4x a média histórica da categoria (critério do sistema: >= 3x); ou
  - categoria nova, sem histórico, com valor >= 40% da receita (critério: >= 30%).
Nos demais lançamentos, nenhuma despesa passa de 1,8x a média da categoria.
"""
import json
import random

SEED = 2026
N = 40
MES = "2026-10"
HISTORICO = ["2026-07", "2026-08", "2026-09"]
CATEGORIAS = {  # categoria padrão -> valor médio típico de um lançamento
    "Moradia": 1200, "Alimentação": 180, "Transporte": 90, "Lazer": 70,
    "Saúde": 120, "Contas e serviços": 150,
}


def dia(mes, d):
    return f"{mes}-{d:02d}"


def montar(i, rng, risco, com_anomalia, anomalia_nova_categoria, orcamento_estourado):
    receita = rng.choice([2200, 2800, 3500, 4200, 5000, 6500, 8000])
    medias = {c: round(v * rng.uniform(0.8, 1.2), 2) for c, v in CATEGORIAS.items()}
    medias["Moradia"] = round(receita * rng.uniform(0.22, 0.28), 2)  # aluguel proporcional à renda
    lancs = []

    # Histórico: receita + despesas próximas da média de cada categoria
    for mes in HISTORICO:
        lancs.append({"categoria": "Salário", "valor": receita, "data": dia(mes, 5), "tag": "hist"})
        for c, m in medias.items():
            for k in range(rng.randint(2, 4) if c not in ("Moradia",) else 1):
                lancs.append({"categoria": c, "valor": round(m * rng.uniform(0.85, 1.15), 2),
                              "data": dia(mes, 8 + 4 * k), "tag": "hist"})

    # Mês avaliado
    sem_receita = risco == "ALTO" and i % 10 == 0
    if not sem_receita:
        lancs.append({"categoria": "Salário", "valor": receita, "data": dia(MES, 5), "tag": "mes"})
    alvo = {"BAIXO": rng.uniform(0.40, 0.62), "MEDIO": rng.uniform(0.76, 0.90),
            "ALTO": rng.uniform(1.02, 1.30)}[risco]
    if risco == "MEDIO" and orcamento_estourado:
        alvo = rng.uniform(0.45, 0.60)
    total_alvo = receita * alvo if not sem_receita else rng.uniform(600, 1500)

    anomalia = None
    if com_anomalia:
        if anomalia_nova_categoria:
            anomalia = {"categoria": "Viagem", "valor": round(max(receita * 0.40, 1) * rng.uniform(1.0, 1.15), 2),
                        "data": dia(MES, 18), "tag": "anomalia", "nova": True}
        else:
            c = rng.choice(["Lazer", "Saúde", "Transporte", "Alimentação"])
            anomalia = {"categoria": c, "valor": round(medias[c] * rng.uniform(4.2, 6.0), 2),
                        "data": dia(MES, 18), "tag": "anomalia"}
        total_alvo -= anomalia["valor"]

    # Preenche o restante do mês com despesas "normais" (<= 1,15x a média)
    restante = max(total_alvo, 0)
    d = 7
    lancs.append({"categoria": "Moradia", "valor": medias["Moradia"], "data": dia(MES, 6), "tag": "mes"})
    restante -= medias["Moradia"]
    ciclo = ["Alimentação", "Transporte", "Contas e serviços", "Alimentação", "Saúde", "Lazer"]
    k = 0
    while restante > 1:
        c = ciclo[k % len(ciclo)]
        v = round(min(medias[c] * rng.uniform(0.85, 1.15), restante), 2)
        if v < 1:
            break
        lancs.append({"categoria": c, "valor": v, "data": dia(MES, min(28, d)), "tag": "mes"})
        restante -= v
        d += 1
        k += 1
    if restante < -1:  # Moradia sozinha passou do alvo (receitas altas): ajuste não é necessário
        pass
    if anomalia:
        lancs.append(anomalia)

    despesas = sum(l["valor"] for l in lancs if l["data"].startswith(MES) and l["categoria"] != "Salário")
    receitas = 0 if sem_receita else receita
    orcamento = None
    if orcamento_estourado:
        gasto_alim = sum(l["valor"] for l in lancs if l["data"].startswith(MES) and l["categoria"] == "Alimentação")
        orcamento = {"categoria": "Alimentação", "limite": round(max(gasto_alim * 0.7, 10), 2)}

    # Rótulo verdadeiro recalculado a partir dos números efetivos do cenário
    comp = (despesas / receitas * 100) if receitas else None
    if comp is None:
        risco_real = "ALTO" if despesas > 0 else "BAIXO"
    elif comp > 95:
        risco_real = "ALTO"
    elif comp > 70 or orcamento_estourado:
        risco_real = "MEDIO"
    else:
        risco_real = "BAIXO"

    return {"id": f"C{i+1:02d}", "mes": MES, "lancamentos": lancs, "orcamento": orcamento,
            "gold": {"risco": risco_real, "tem_anomalia": anomalia is not None},
            "meta": {"risco_planejado": risco, "comprometimento": None if comp is None else round(comp, 1)}}


def main():
    rng = random.Random(SEED)
    plano = []
    for i in range(N):
        risco = ["BAIXO", "MEDIO", "ALTO"][i % 3] if i < 39 else "MEDIO"
        com_anomalia = (i // 3) % 2 == 0
        nova = com_anomalia and i % 4 == 0
        estourado = risco == "MEDIO" and i % 6 == 1
        plano.append(montar(i, rng, risco, com_anomalia, nova, estourado))
    with open("cenarios_analitico.json", "w", encoding="utf-8") as f:
        json.dump(plano, f, ensure_ascii=False, indent=1)
    from collections import Counter
    print("cenarios:", len(plano))
    print("risco:", Counter(c["gold"]["risco"] for c in plano))
    print("anomalia:", Counter(c["gold"]["tem_anomalia"] for c in plano))
    print("comprometimentos:", sorted((c["meta"]["comprometimento"] or -1) for c in plano))
    print("planejado != real:", [c["id"] for c in plano if c["gold"]["risco"] != c["meta"]["risco_planejado"]])


if __name__ == "__main__":
    main()
