"use client";

import { useEffect, useRef } from "react";
import {
  computeEmberCount,
  computeEmberVisualState,
  createEmberParticle,
  stepEmberParticle,
  type EmberParticle,
} from "@presentation/lib/ember-simulation";

/**
 * Fundo atmosférico streetwear com fuligens em brasa subindo suavemente.
 *
 * - Usa Canvas 2D otimizado com pausa automática em abas ocultas.
 * - Respeita `prefers-reduced-motion: reduce` para acessibilidade.
 * - `pointer-events-none` garante zero interferência em cliques e leitura.
 *
 * Desenvolvedor: Luis "BG"
 */
export function EmberBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mediaQuery.matches) {
      return;
    }

    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }

    let width = window.innerWidth;
    let height = window.innerHeight;
    let particles: EmberParticle[] = [];
    let animationFrameId = 0;
    let lastTimestamp = performance.now();
    let isPaused = document.visibilityState === "hidden";

    function resizeCanvas() {
      if (!canvas || !context) {
        return;
      }

      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = computeEmberCount(width);
      if (particles.length === 0) {
        particles = Array.from({ length: targetCount }, () =>
          createEmberParticle(width, height, Math.random, false),
        );
      } else if (particles.length < targetCount) {
        while (particles.length < targetCount) {
          particles.push(createEmberParticle(width, height, Math.random, false));
        }
      } else if (particles.length > targetCount) {
        particles = particles.slice(0, targetCount);
      }
    }

    function drawFrame(now: number) {
      if (!context) {
        return;
      }

      const dtSeconds = (now - lastTimestamp) / 1000;
      lastTimestamp = now;

      context.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i += 1) {
        const current = particles[i];
        if (!current) {
          continue;
        }

        const next = stepEmberParticle(current, dtSeconds, width, height);
        particles[i] = next;

        const visual = computeEmberVisualState(next);
        if (visual.opacity <= 0.01) {
          continue;
        }

        context.save();
        context.globalAlpha = visual.opacity;
        context.globalCompositeOperation = next.kind === "ash" ? "source-over" : "lighter";

        // Halo quente da brasa
        if (next.kind !== "ash") {
          const glow = context.createRadialGradient(
            next.x,
            next.y,
            0,
            next.x,
            next.y,
            visual.glowRadius,
          );
          glow.addColorStop(0, visual.glowColor);
          glow.addColorStop(1, "rgba(0, 0, 0, 0)");
          context.fillStyle = glow;
          context.beginPath();
          context.arc(next.x, next.y, visual.glowRadius, 0, Math.PI * 2);
          context.fill();
        }

        // Núcleo irregular da fuligem/faísca
        context.translate(next.x, next.y);
        context.rotate(next.rotation);
        context.fillStyle = visual.coreColor;
        context.beginPath();
        context.ellipse(0, 0, next.radius * next.elongation, next.radius * 0.72, 0, 0, Math.PI * 2);
        context.fill();

        context.restore();
      }

      if (!isPaused) {
        animationFrameId = window.requestAnimationFrame(drawFrame);
      }
    }

    function handleVisibilityChange() {
      isPaused = document.visibilityState === "hidden";
      if (!isPaused) {
        lastTimestamp = performance.now();
        animationFrameId = window.requestAnimationFrame(drawFrame);
      } else {
        window.cancelAnimationFrame(animationFrameId);
      }
    }

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    if (!isPaused) {
      lastTimestamp = performance.now();
      animationFrameId = window.requestAnimationFrame(drawFrame);
    }

    return () => {
      window.cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", resizeCanvas);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Brilho sutil de braseiro na base da tela */}
      <div className="ember-bottom-glow absolute inset-x-0 bottom-0 h-[42vh]" />
      <div className="ember-bottom-glow-warm absolute inset-x-0 bottom-0 h-[26vh]" />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
