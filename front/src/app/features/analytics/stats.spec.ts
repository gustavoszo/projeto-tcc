import { chiSquareSurvival, kruskalWallis, mean, median, mulberry32, quantileSorted, std } from './insights.calc';

describe('estatística básica', () => {
  it('mediana de quantidade ímpar e par', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it('mediana ignora valores extremos (robustez)', () => {
    expect(median([10, 11, 12, 13, 10_000])).toBe(12);
    expect(mean([10, 11, 12, 13, 10_000])).toBeGreaterThan(2000);
  });

  it('quantil interpola entre os pontos', () => {
    const s = [10, 20, 30, 40];
    expect(quantileSorted(s, 0)).toBe(10);
    expect(quantileSorted(s, 1)).toBe(40);
    expect(quantileSorted(s, 0.5)).toBe(25);
    expect(quantileSorted(s, 0.1)).toBeCloseTo(13, 10);
  });

  it('quantil de lista vazia é NaN', () => {
    expect(Number.isNaN(quantileSorted([], 0.5))).toBeTrue();
  });

  it('desvio-padrão amostral (n-1)', () => {
    expect(std([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.13809, 4);
    expect(std([5])).toBe(0);
  });

  it('média de lista vazia é zero', () => {
    expect(mean([])).toBe(0);
  });
});

describe('gerador pseudoaleatório com semente', () => {
  it('mesma semente, mesma sequência', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 20; i++) expect(a()).toBe(b());
  });

  it('semente diferente, sequência diferente', () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it('valores no intervalo [0, 1) e média perto de 0,5', () => {
    const r = mulberry32(7);
    const xs = Array.from({ length: 5000 }, () => r());
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThan(1);
    expect(mean(xs)).toBeCloseTo(0.5, 1);
  });
});

describe('qui-quadrado e Kruskal-Wallis', () => {
  it('valores críticos conhecidos a 5%', () => {
    expect(chiSquareSurvival(3.841, 1)).toBeCloseTo(0.05, 3);
    expect(chiSquareSurvival(5.991, 2)).toBeCloseTo(0.05, 3);
    expect(chiSquareSurvival(9.488, 4)).toBeCloseTo(0.05, 3);
  });

  it('x = 0 dá probabilidade 1', () => {
    expect(chiSquareSurvival(0, 3)).toBe(1);
  });

  it('exemplo publicado (Hollander & Wolfe): H = 0,7714 e p = 0,68', () => {
    const r = kruskalWallis([
      [2.9, 3.0, 2.5, 2.6, 3.2],
      [3.8, 2.7, 4.0, 2.4],
      [2.8, 3.4, 3.7, 2.2, 2.0],
    ]);
    expect(r).not.toBeNull();
    expect(r!.h).toBeCloseTo(0.7714, 3);
    expect(r!.p).toBeCloseTo(0.68, 2);
  });

  it('grupos bem separados dão p pequeno', () => {
    const r = kruskalWallis([[1, 2, 3, 4, 5], [11, 12, 13, 14, 15], [21, 22, 23, 24, 25]]);
    expect(r!.p).toBeLessThan(0.01);
  });

  it('grupos iguais dão p alto', () => {
    const r = kruskalWallis([[1, 2, 3, 4, 5], [1, 2, 3, 4, 5]]);
    expect(r!.p).toBeGreaterThan(0.9);
  });

  it('menos de dois grupos com dados não tem teste', () => {
    expect(kruskalWallis([[1, 2, 3]])).toBeNull();
    expect(kruskalWallis([[1, 2, 3], []])).toBeNull();
  });

  it('todos os valores iguais (só empates) não tem teste', () => {
    expect(kruskalWallis([[5, 5], [5, 5]])).toBeNull();
  });
});
