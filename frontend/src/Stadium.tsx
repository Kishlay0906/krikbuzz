import { useEffect, useRef } from "react";

function paint(canvas: HTMLCanvasElement, lights: boolean) {
  const ctx = canvas.getContext("2d");

  const w = canvas.clientWidth;
  const h = canvas.clientHeight;

  if (!ctx || !w || !h) return;

  const dpr = Math.min(window.devicePixelRatio, 2);

  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);

  ctx.scale(dpr, dpr);

  // Stadium curvature

  const curve = (x: number) => (2 * x / w - 1) ** 2;

  const bend = Math.min(0.17, 0.075 * w / h);

  const rim = (x: number) =>
    h * (0.52 - bend * curve(x));

  const depth = (x: number) =>
    h * (0.31 + 1.3 * bend * curve(x));

  const y = (x: number, t: number) =>
    rim(x) + t * depth(x);

  // Floodlights and atmospheric glow

  if (lights) {
    for (let x = 36; x < w; x += 64) {
      const top = rim(x);

      const glow = ctx.createRadialGradient(
        x,
        top,
        0,
        x,
        top,
        76
      );

      glow.addColorStop(0, "#ffe0e066");
      glow.addColorStop(1, "#ff0a5400");

      ctx.fillStyle = glow;

      ctx.fillRect(x - 76, top - 76, 152, 152);
    }

    ctx.shadowColor = "#ff9a9a";

    for (let x = 0; x < w; x += 4) {
      if (x % 64 < 12) continue;

      ctx.shadowBlur = 12 * dpr;
      ctx.fillStyle = "#ffada2";
      ctx.fillRect(x, rim(x), 3, 4);

      ctx.shadowBlur = 4 * dpr;
      ctx.fillStyle = "#fff5f5";
      ctx.fillRect(x, rim(x), 2.5, 2);
    }

    return;
  }

  // Reproducible spectator distribution

  let seed = 42;

  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }

  // Curved stadium architecture

  const control = (t: number) =>
    2 * y(w / 2, t) - y(0, t);

  const band = (
    top: number,
    bottom: number,
    color: string
  ) => {
    ctx.beginPath();

    ctx.moveTo(0, y(0, top));

    ctx.quadraticCurveTo(
      w / 2,
      control(top),
      w,
      y(w, top)
    );

    ctx.lineTo(w, y(w, bottom));

    ctx.quadraticCurveTo(
      w / 2,
      control(bottom),
      0,
      y(0, bottom)
    );

    ctx.closePath();

    ctx.fillStyle = color;
    ctx.fill();
  };

  // Stadium roof

  band(-0.08, 1, "#0c0509");
  band(-0.09, -0.08, "#cf4a56");
  band(0.02, 0.09, "#561526");
  band(0.12, 0.14, "#b4444f");

  // Spectator stands

  for (const tier of [0.22, 0.48, 0.74]) {
    band(tier, tier + 0.17, "#240911");

    for (let i = 0; i < w * 4; i++) {
      const x = random() * w;

      if (x % 72 < 5) continue;

      const brightness = random();

      ctx.fillStyle =
        brightness > 0.95
          ? "#ffe0e0"
          : brightness > 0.6
            ? "#eb2a54"
            : "#953049";

      ctx.globalAlpha = 0.15 + random() * 0.7;

      ctx.fillRect(
        x,
        y(x, tier + random() * 0.17),
        1.5,
        1
      );
    }

    ctx.globalAlpha = 1;

    band(tier + 0.17, tier + 0.19, "#84112d");
    band(tier + 0.19, tier + 0.195, "#ff788b");
  }

  // Boundary and outfield

  band(0.96, 1, "#ad123c");
  band(0.99, 1, "#ffe0e0");
  band(1, 2, "#1a3023");
  band(1.05, 1.06, "#819a7a");
}

export function Stadium() {
  const stands = useRef<HTMLCanvasElement>(null);
  const lamps = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const base = stands.current;
    const lights = lamps.current;

    if (!base || !lights) return;

    const observer = new ResizeObserver(() => {
      paint(base, false);
      paint(lights, true);
    });

    observer.observe(base);

    return () => observer.disconnect();
  }, []);

  return (
    <div className="stadium" aria-hidden="true">
      <canvas ref={stands} />
      <canvas ref={lamps} />
    </div>
  );
}