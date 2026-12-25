/// <reference types="vite/client" />
import { WicketBell } from "./WicketBell";
import { AuthProvider } from "./AuthProvider";
import { AccountMenu } from "./AccountMenu";
import { AuthPage } from "./AuthPage";
import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  Route,
  Routes
} from "react-router";

import "@fontsource-variable/instrument-sans/index.css";
import brandMark from "./krikbuzz.webp";
import "./styles.css";
import { Stadium } from "./Stadium";

const matchPath = "/matches/demo";
const BallScene = lazy(() => import("./BallScene"));

const MatchScore = lazy(async () => {
  const module = await import("./MatchScore");

  return {
    default: module.MatchScore
  };
});

let introPlayed = false;

function launchBall(element: HTMLDivElement | null) {
  if (!element || introPlayed) return;

  introPlayed = true;

  const reduced = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );

  if (
    reduced.matches ||
    window.scrollY > 0 ||
    location.hash ||
    !element.animate
  ) {
    return;
  }

  const box = element.getBoundingClientRect();

  const centreX = box.left + box.width / 2;
  const centreY = box.top + box.height / 2;

  const mobile = window.matchMedia("(width < 40rem)").matches;

  const x =
    window.innerWidth * (mobile ? 0.89 : 0.56) - centreX;

  const y = window.innerHeight * 0.86 - centreY;

  if (y < 60) return;

  const pose = (
    dx: number,
    dy: number,
    scale: number
  ) =>
    `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`;

  const flight = element.animate(
    [
      {
        transform: pose(x, y, 0.09),
        easing: "cubic-bezier(.28,.03,.64,.65)"
      },
      {
        offset: 0.44,
        transform: pose(
          mobile ? x : x * 0.32,
          y * 0.22,
          mobile ? 0.33 : 0.58
        ),
        easing: "cubic-bezier(.22,.48,.36,1)"
      },
      {
        offset: 0.73,
        transform: pose(
          0,
          -box.height * 0.07,
          mobile ? 1.12 : 1.22
        ),
        easing: "cubic-bezier(.34,0,.2,1)"
      },
      {
        transform: pose(0, 0, 1)
      }
    ],
    {
      id: "stadium-flight",
      duration: 1600,
      delay: 150,
      fill: "backwards"
    }
  );

  element.style.pointerEvents = "none";

  const hurry = () => flight.updatePlaybackRate(4);

  const stop = () => flight.cancel();

  const cleanup = () => {
    element.style.pointerEvents = "";

    window.removeEventListener("scroll", hurry);
    window.removeEventListener("resize", stop);

    reduced.removeEventListener("change", stop);
  };

  window.addEventListener("scroll", hurry, {
    once: true
  });

  window.addEventListener("resize", stop);

  reduced.addEventListener("change", stop);

  flight.finished.then(cleanup, cleanup);

  return () => {
    stop();
    cleanup();
  };
}

class SafeScene extends Component<{
  show: (ready: boolean) => void;
}> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.show(false);
  }

  render() {
    if (this.state.failed) return null;

    return (
      <Suspense fallback={null}>
        <BallScene onReady={() => this.props.show(true)} />
      </Suspense>
    );
  }
}

function HeroBall() {
  const [ready, setReady] = useState(false);
  const art = useRef<HTMLDivElement>(null);

  const [showScene, setShowScene] = useState(false);

  useLayoutEffect(() => launchBall(art.current), []);

  useEffect(() => {
    const el = art.current;

    if (!el) return;

    let active = true;

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    function sync() {
      if (!active) return;

      if (reduced.matches) {
        setReady(false);
      }

      setShowScene(!reduced.matches);
    }

    const flight = el
      .getAnimations?.()
      .find(a => a.id === "stadium-flight");

    if (flight) {
      void flight.finished.then(sync, sync);
    } else {
      sync();
    }

    reduced.addEventListener("change", sync);

    return () => {
      active = false;
      reduced.removeEventListener("change", sync);
    };
  }, []);

  return (
    <div
      ref={art}
      className={
        ready && showScene
          ? "ball-art before:hidden after:hidden"
          : "ball-art"
      }
      style={{
        background: "transparent",
        filter: [
          "contrast(1.04)",
          "saturate(1.03)",
          "drop-shadow(0 16px 14px rgb(0 0 0 / 55%))",
          "drop-shadow(12px -8px 32px rgb(209 16 70 / 26%))"
        ].join(" ")
      }}
      aria-hidden="true"
    >
      {showScene && <SafeScene show={setReady} />}
    </div>
  );
}
function Home() {
  return (
    <main className="fixture">
      <Stadium />

      <div className="fixture-copy">
        <p className="eyebrow flex items-center gap-3">
          <span className="h-px w-8 bg-secondary" />
          Demo match · 5 overs
        </p>

        <h1>
          India <em>vs</em>
          <br />
          Australia
        </h1>

        <div className="flex flex-wrap items-center justify-center gap-x-6 sm:justify-start">
          <Link className="match-link" to={matchPath}>
            Open match centre
            <span aria-hidden="true">→</span>
          </Link>

          <a
            href="#how-to-play"
            className="inline-flex min-h-11 items-center gap-2 text-sm font-bold"
          >
            How to play
            <span aria-hidden="true">↓</span>
          </a>
        </div>
      </div>

      <HeroBall />

      <section
        id="how-to-play"
        className="over-guide"
        aria-labelledby="guide-title"
      >
        <p className="eyebrow">Predictions</p>

        <h2 id="guide-title">Call the next over</h2>

        <p>
          Pick a run range before the first delivery.
          Once the over starts, your pick is locked.
        </p>

        <ul aria-label="Run ranges">
          <li>0–5</li>
          <li>6–10</li>
          <li>11+</li>
        </ul>

        <p>
          Earn <strong>10 points</strong> for the right range
          or <strong>3</strong> for a neighbouring range.
        </p>

        <Link className="match-link mt-6" to={matchPath}>
          Open match centre
          <span aria-hidden="true">→</span>
        </Link>
      </section>
    </main>
  );
}

function MatchCentre() {
  return (
    <main className="space-y-5 py-8">
      <Stadium />

      <div className="match-heading flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">
          Match centre
        </h1>

        <WicketBell />
      </div>

      <Suspense
        fallback={
          <p role="status" className="panel text-muted">
            Loading match…
          </p>
        }
      >
        <MatchScore />
      </Suspense>
    </main>
  );
}
function NotFound() {
  return (
    <main className="py-8">
      <h1 className="text-3xl font-bold">
        404 — Page not found
      </h1>

      <Link
        className="mt-6 inline-block text-accent underline"
        to="/"
      >
        Back home
      </Link>
    </main>
  );
}

const root = document.getElementById("root");

if (!root) {
  throw new Error("Missing #root in index.html");
}

createRoot(root).render(
  <BrowserRouter>
    <AuthProvider>
      <div className="page-shell">
      <header className="site-header">
        <Link
  to="/"
  className="inline-flex min-h-11 items-center gap-2"
  style={{
    fontFamily: '"Instrument Sans Variable", var(--font-body)'
  }}
>
  <img
    src={brandMark}
    alt=""
    width={39}
    height={40}
    className="h-9 w-auto invert sm:h-11"
  />

  <span className="text-[1.625rem] font-bold leading-none tracking-[-0.05em] sm:text-[1.875rem]">
    Krikbuzz
  </span>
</Link>

       <nav aria-label="Main">
  <NavLink to="/" end>
    Home
  </NavLink>

  <NavLink to={matchPath}>
    Match centre
  </NavLink>
<AccountMenu />
</nav>
      </header>

      <Routes>
        <Route path="/" element={<Home />} />

        <Route
          path={matchPath}
          element={<MatchCentre />}
        />

        <Route
  path="/login"
  element={<AuthPage />}
/>

<Route
  path="/signup"
  element={<AuthPage signup />}
/>

        <Route path="*" element={<NotFound />} />
      </Routes>
       </div>
    </AuthProvider>
  </BrowserRouter>
);

if (
  import.meta.env.PROD &&
  "serviceWorker" in navigator
) {
  navigator.serviceWorker
    .register("/sw.js")
    .catch(() => {
      console.warn(
        "Krikbuzz offline mode could not start."
      );
    });
}