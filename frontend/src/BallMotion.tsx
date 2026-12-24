import { useEffect, useRef, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { MathUtils, type Group } from "three";

export function BallMotion({ children }: { children: ReactNode }) {
  const group = useRef<Group>(null);
  const flight = useRef<Animation | undefined>(undefined);
  const canvas = useThree(state => state.gl.domElement);
  const invalidate = useThree(state => state.invalidate);

  const motion = useRef({
    active: false,
    skipDelta: true,
    time: 0,
    scroll: 0,
    x: 0,
    y: 0
  });

  useEffect(() => {
    const m = motion.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let inView = false;
    flight.current = canvas
  .closest(".ball-art")
  ?.getAnimations?.()
  .find(animation => animation.id === "stadium-flight");

    function centre() {
      m.x = 0;
      m.y = 0;
    }

    function sync() {
      m.active = inView && !document.hidden && !reduced.matches;
      m.skipDelta = true;
      centre();

      if (reduced.matches && group.current) {
        m.time = 0;
        group.current.rotation.set(0, 0, 0);
        m.scroll = 0;
        group.current.position.set(0, 0, 0);
        group.current.scale.setScalar(1);
      }

      if (!document.hidden) invalidate();
    }

    function move(event: PointerEvent) {
      if (!m.active || event.pointerType === "touch") return;

      const rect = canvas.getBoundingClientRect();

      if (!rect.width || !rect.height) return;

      m.x = 2 * (event.clientX - rect.left) / rect.width - 1;
      m.y = 2 * (event.clientY - rect.top) / rect.height - 1;
    }

    const observer = new IntersectionObserver(([entry]) => {
      inView = entry?.isIntersecting ?? false;
      sync();
    });

    observer.observe(canvas);

    reduced.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);

    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerleave", centre);
    canvas.addEventListener("pointercancel", centre);

    window.addEventListener("blur", centre);

    return () => {
      observer.disconnect();

      reduced.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);

      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", centre);
      canvas.removeEventListener("pointercancel", centre);

      window.removeEventListener("blur", centre);
    };
  }, [canvas, invalidate]);

  useFrame((state, delta) => {
    const ball = group.current;
    const m = motion.current;

    if (!ball || !m.active) return;

    const dt = m.skipDelta ? 0 : Math.min(delta, 0.05);

    m.skipDelta = false;
    m.time += dt;

    const t = m.time - 1 + Math.exp(-m.time);

   const progress =
  flight.current?.effect?.getComputedTiming().progress ?? 1;

if (progress === 1) {
  flight.current = undefined;
}

const spin = Math.sin(Math.PI * progress);

const tilt =
  0.18 * (1 - Math.cos(t * 0.8)) +
  1.35 * spin;

    const distance = Math.min(
      window.innerHeight * 0.6,
      state.size.height * 1.25
    );

    const target = MathUtils.smoothstep(
      window.scrollY,
      0,
      Math.max(1, distance)
    );

    m.scroll = MathUtils.damp(m.scroll, target, 9, dt);

    const p = m.scroll;

    ball.scale.setScalar(1 - 0.32 * p);

    ball.position.x = 0.15 * p;

    ball.position.y =
      0.032 * Math.sin(t * 1.45) +
      0.12 * Math.sin(Math.PI * p);

    ball.rotation.z = -t * 0.22 - p * Math.PI;

    ball.rotation.x = MathUtils.damp(
      ball.rotation.x,
      m.y * 0.24,
      6,
      dt
    );

    ball.rotation.y = MathUtils.damp(
      ball.rotation.y,
      tilt + m.x * 0.34,
      6,
      dt
    );

    state.invalidate();
  });

  return <group ref={group}>{children}</group>;
}