import { describe, expect, it } from "vitest";
import {
  computeEmberCount,
  computeEmberVisualState,
  createEmberParticle,
  stepEmberParticle,
} from "@presentation/lib/ember-simulation";

function makeDeterministicRandom(values: number[]): () => number {
  let index = 0;
  return () => {
    const value = values[index % values.length] ?? 0.5;
    index += 1;
    return value;
  };
}

describe("ember-simulation", () => {
  it("ajusta a quantidade de partículas de acordo com a largura da tela", () => {
    expect(computeEmberCount(390)).toBe(28);
    expect(computeEmberCount(768)).toBe(44);
    expect(computeEmberCount(1440)).toBe(64);
  });

  it("cria partículas na base quando startAtBottom=true", () => {
    const random = makeDeterministicRandom([0.4, 0.5, 0.5, 0.25, 0.5]);
    const particle = createEmberParticle(1280, 720, random, true);

    expect(particle.y).toBeGreaterThan(720);
    expect(particle.life).toBe(0);
    expect(particle.speedY).toBeGreaterThan(0);
    expect(particle.kind).toBe("ember");
  });

  it("faz a fuligem subir e balançar ao longo do tempo", () => {
    const random = makeDeterministicRandom([0.1, 0.5, 0.5, 0.5, 0.5]);
    const initial = createEmberParticle(1280, 720, random, false);
    const updated = stepEmberParticle(initial, 0.05, 1280, 720, random);

    expect(updated.y).toBeLessThan(initial.y);
    expect(updated.life).toBeGreaterThan(initial.life);
  });

  it("recicla a partícula na base quando ela sai do topo da tela", () => {
    const random = makeDeterministicRandom([0.5, 0.5, 0.5, 0.5, 0.5]);
    const nearTop = {
      ...createEmberParticle(1280, 720, random, false),
      y: -20,
      speedY: 200,
    };

    const recycled = stepEmberParticle(nearTop, 0.1, 1280, 720, random);

    expect(recycled.y).toBeGreaterThan(720);
    expect(recycled.life).toBe(0);
  });

  it("calcula opacidade válida com fade-in ao nascer e fade-out ao esfriar", () => {
    const random = makeDeterministicRandom([0.5, 0.5, 0.5, 0.5, 0.5]);
    const base = createEmberParticle(1280, 720, random, true);

    const born = computeEmberVisualState({ ...base, life: 0, maxLife: 10 });
    const mid = computeEmberVisualState({ ...base, life: 3, maxLife: 10 });
    const dying = computeEmberVisualState({ ...base, life: 9.9, maxLife: 10 });

    expect(born.opacity).toBe(0);
    expect(mid.opacity).toBeGreaterThan(0.2);
    expect(mid.opacity).toBeLessThanOrEqual(1);
    expect(dying.opacity).toBeLessThan(mid.opacity);
  });
});
