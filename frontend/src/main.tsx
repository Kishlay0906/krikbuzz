/// <reference types="vite/client" />
import { Component, lazy, Suspense } from "react";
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

class HeroBall extends Component {
  state = {
    ready: false,
    failed: false
  };

  static getDerivedStateFromError() {
    return {
      failed: true
    };
  }

  render() {
    const { ready, failed } = this.state;

    const visible = ready && !failed;

    return (
     <div
  className={
    visible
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
        {!failed && (
          <Suspense fallback={null}>
            <BallScene
              onReady={() =>
                this.setState({ ready: true })
              }
            />
          </Suspense>
        )}
      </div>
    );
  }
}
function Home() {
  return (
    <main className="fixture">
      <Stadium />

      <div>
        <p className="eyebrow flex items-center gap-3">
          <span className="h-px w-8 bg-secondary" />
          Demo match · 5 overs
        </p>

        <h1>
          India <em>vs</em>
          <br />
          Australia
        </h1>

        <Link className="match-link" to={matchPath}>
          Open match centre
          <span aria-hidden="true">→</span>
        </Link>
      </div>

      <HeroBall />
    </main>
  );
}

function MatchCentre() {
  return (
    <main className="space-y-5 py-8">
      <Stadium />

      <h1 className="text-3xl font-bold tracking-tight">
        Match centre
      </h1>

      <section
        className="panel ball-art"
        aria-labelledby="match-title"
      >
        <p className="eyebrow">Sample score</p>

        <h2
          id="match-title"
          className="mt-2 text-xl font-semibold"
        >
          India <span className="text-muted">vs</span> Australia
        </h2>

        <div className="mt-5 flex flex-wrap items-baseline gap-x-4">
          <p className="score">
            <span className="sr-only">
              India, 42 runs for 2 wickets
            </span>

            <span aria-hidden="true">42/2</span>
          </p>

          <p className="text-muted tabular-nums">
            3.2 of 5 overs
          </p>
        </div>

        <p className="mt-5 border-t border-line pt-4 text-sm text-muted">
          Run rate

          <strong className="ml-2 text-ink tabular-nums">
            12.60
          </strong>
        </p>
      </section>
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
        </nav>
      </header>

      <Routes>
        <Route path="/" element={<Home />} />

        <Route
          path={matchPath}
          element={<MatchCentre />}
        />

        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  </BrowserRouter>
);