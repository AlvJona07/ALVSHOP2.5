"use client";

import React, { useEffect, useRef } from "react";

interface SnowDot {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  alpha: number;
}

interface SnowCrystal {
  x: number;
  y: number;
  size: number;
  vy: number;
  phase: number;
  swaySpeed: number;
  swayAmp: number;
  rot: number;
  rotSpeed: number;
  alpha: number;
}

/**
 * Dibuja un copo de nieve cristalino de 6 puntas directamente en Canvas 2D
 * (cero nodos DOM extra, 60fps constantes en móvil y escritorio).
 */
function drawCrystal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rot: number,
  alpha: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = `rgba(224, 242, 254, ${alpha})`;
  ctx.lineWidth = Math.max(1, size * 0.13);
  ctx.lineCap = "round";

  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -size);
    // Pequeñas ramitas laterales del copo
    ctx.moveTo(0, -size * 0.58);
    ctx.lineTo(size * 0.24, -size * 0.78);
    ctx.moveTo(0, -size * 0.58);
    ctx.lineTo(-size * 0.24, -size * 0.78);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Capa 2 (z-index: 20, pointer-events: none):
 * Combina puntos de nieve rápidos + copos de nieve ❄ lentos con balanceo horizontal.
 */
export function ChristmasSnow() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const isMobile = width < 768;
    const dotCount = isMobile ? 26 : 56;
    const crystalCount = isMobile ? 8 : 16;

    // Puntos de nieve rápidos
    const dots: SnowDot[] = Array.from({ length: dotCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 2.1 + 0.8,
      vy: Math.random() * 1.15 + 0.65,
      vx: (Math.random() - 0.5) * 0.35,
      alpha: Math.random() * 0.5 + 0.2,
    }));

    // Copos de nieve más grandes, caída más lenta y balanceo horizontal (translateX)
    const crystals: SnowCrystal[] = Array.from({ length: crystalCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      size: Math.random() * 4.5 + 4.5,
      vy: Math.random() * 0.42 + 0.24,
      phase: Math.random() * Math.PI * 2,
      swaySpeed: Math.random() * 0.018 + 0.01,
      swayAmp: Math.random() * 0.55 + 0.3,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.012,
      alpha: Math.random() * 0.38 + 0.25,
    }));

    function onResize() {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    }

    function draw() {
      if (!ctx) return;
      if (document.hidden) {
        animId = requestAnimationFrame(draw);
        return;
      }

      ctx.clearRect(0, 0, width, height);

      // 1. Puntos de nieve rápidos
      for (const d of dots) {
        d.y += d.vy;
        d.x += d.vx;
        if (d.y > height + 6) {
          d.y = -6;
          d.x = Math.random() * width;
        }
        if (d.x > width + 6) d.x = -6;
        if (d.x < -6) d.x = width + 6;

        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(219, 234, 254, ${d.alpha})`;
        ctx.fill();
      }

      // 2. Copos de nieve lentos con balanceo horizontal
      for (const c of crystals) {
        c.phase += c.swaySpeed;
        c.y += c.vy;
        c.x += Math.sin(c.phase) * c.swayAmp;
        c.rot += c.rotSpeed;

        if (c.y > height + 16) {
          c.y = -16;
          c.x = Math.random() * width;
        }
        if (c.x > width + 16) c.x = -16;
        if (c.x < -16) c.x = width + 16;

        drawCrystal(ctx, c.x, c.y, c.size, c.rot, c.alpha);
      }

      animId = requestAnimationFrame(draw);
    }

    window.addEventListener("resize", onResize);
    animId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none select-none fixed inset-0 z-20 opacity-85"
    />
  );
}
