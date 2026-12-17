/**
 * Simulação física pura das fuligens e brasas subindo no fundo da Chatuba Store.
 * Separada do Canvas DOM para ser 100% determinística e testável via Vitest.
 *
 * Desenvolvedor: Luis "BG"
 */

export type EmberKind = "spark" | "ember" | "ash";

export interface EmberParticle {
  baseX: number;
  x: number;
  y: number;
  radius: number;
  elongation: number;
  rotation: number;
  rotationSpeed: number;
  speedY: number;
  windDrift: number;
  driftAmplitude: number;
  driftFrequency: number;
  phase: number;
  life: number;
  maxLife: number;
  flickerPhase: number;
  flickerSpeed: number;
  kind: EmberKind;
}

export interface EmberVisualState {
  opacity: number;
  glowRadius: number;
  coreColor: string;
  glowColor: string;
}

export type RandomFn = () => number;

function range(min: number, max: number, random: RandomFn): number {
  return min + (max - min) * random();
}

export function computeEmberCount(viewportWidth: number): number {
  if (viewportWidth < 640) {
    return 28;
  }
  if (viewportWidth < 1024) {
    return 44;
  }
  return 64;
}

function pickEmberKind(random: RandomFn): EmberKind {
  const roll = random();
  if (roll < 0.28) {
    return "spark";
  }
  if (roll < 0.78) {
    return "ember";
  }
  return "ash";
}

export function createEmberParticle(
  width: number,
  height: number,
  random: RandomFn = Math.random,
  startAtBottom = false,
): EmberParticle {
  const safeWidth = Math.max(width, 320);
  const safeHeight = Math.max(height, 320);
  const kind = pickEmberKind(random);
  const baseX = range(0, safeWidth, random);
  const maxLife =
    kind === "spark"
      ? range(4.5, 8.5, random)
      : kind === "ember"
        ? range(7, 13, random)
        : range(9, 16, random);

  const y = startAtBottom
    ? safeHeight + range(4, 48, random)
    : range(safeHeight * 0.05, safeHeight * 1.05, random);

  const initialLife = startAtBottom ? 0 : range(0, maxLife * 0.85, random);

  const radius =
    kind === "spark"
      ? range(0.9, 1.8, random)
      : kind === "ember"
        ? range(1.4, 2.9, random)
        : range(1.9, 3.6, random);

  const speedY =
    kind === "spark"
      ? range(42, 78, random)
      : kind === "ember"
        ? range(24, 52, random)
        : range(14, 30, random);

  return {
    baseX,
    x: baseX,
    y,
    radius,
    elongation: kind === "ash" ? range(1.5, 2.6, random) : range(1.1, 1.9, random),
    rotation: range(0, Math.PI * 2, random),
    rotationSpeed: range(-1.4, 1.4, random),
    speedY,
    windDrift: range(-10, 14, random),
    driftAmplitude: range(10, 38, random),
    driftFrequency: range(0.7, 1.8, random),
    phase: range(0, Math.PI * 2, random),
    life: initialLife,
    maxLife,
    flickerPhase: range(0, Math.PI * 2, random),
    flickerSpeed: kind === "spark" ? range(8, 15, random) : range(4, 9, random),
    kind,
  };
}

export function stepEmberParticle(
  particle: EmberParticle,
  dtSeconds: number,
  width: number,
  height: number,
  random: RandomFn = Math.random,
): EmberParticle {
  const clampedDt = Math.max(0, Math.min(dtSeconds, 0.1));
  const nextLife = particle.life + clampedDt;
  const nextY = particle.y - particle.speedY * clampedDt;

  if (nextLife >= particle.maxLife || nextY < -24) {
    return createEmberParticle(width, height, random, true);
  }

  const nextBaseX = particle.baseX + particle.windDrift * clampedDt;
  const sway = Math.sin(nextLife * particle.driftFrequency + particle.phase) * particle.driftAmplitude;
  let nextX = nextBaseX + sway;

  // Envolve suavemente nas bordas horizontais se o vento empurrar para fora
  if (nextX < -30) {
    nextX = width + 20;
  } else if (nextX > width + 30) {
    nextX = -20;
  }

  return {
    ...particle,
    baseX: nextBaseX,
    x: nextX,
    y: nextY,
    life: nextLife,
    rotation: particle.rotation + particle.rotationSpeed * clampedDt,
  };
}

export function computeEmberVisualState(particle: EmberParticle): EmberVisualState {
  const progress = Math.max(0, Math.min(1, particle.life / Math.max(particle.maxLife, 0.001)));

  // Fade-in rápido ao surgir na base e fade-out suave conforme esfria subindo
  const fadeIn = Math.min(1, progress / 0.12);
  const fadeOut = progress > 0.55 ? Math.max(0, 1 - (progress - 0.55) / 0.45) : 1;
  const flicker =
    0.72 + 0.28 * Math.sin(particle.life * particle.flickerSpeed + particle.flickerPhase);

  const baseAlpha =
    particle.kind === "spark" ? 0.92 : particle.kind === "ember" ? 0.78 : 0.42;

  const opacity = Math.max(0, Math.min(1, fadeIn * fadeOut * flicker * baseAlpha));

  if (particle.kind === "spark") {
    return {
      opacity,
      glowRadius: particle.radius * 4.5,
      coreColor: progress < 0.35 ? "#fef08a" : "#fb923c",
      glowColor: "rgba(249, 115, 22, 0.85)",
    };
  }

  if (particle.kind === "ember") {
    return {
      opacity,
      glowRadius: particle.radius * 3.8,
      coreColor: progress < 0.4 ? "#fb923c" : "#e11d48",
      glowColor: "rgba(225, 29, 72, 0.75)",
    };
  }

  return {
    opacity,
    glowRadius: particle.radius * 2.2,
    coreColor: progress < 0.45 ? "#991b1b" : "#52525b",
    glowColor: "rgba(153, 27, 27, 0.35)",
  };
}
