/// <reference types="vite/client" />

import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  Route,
  Routes
} from "react-router";

import "./styles.css";
import { Stadium } from "./Stadium";

const matchPath = "/matches/demo";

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

      <div className="ball-art" aria-hidden="true" />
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
          className="inline-flex items-center gap-2 text-xl font-black italic"
        >
          <svg
            aria-hidden="true"
            width="28"
            height="28"
            viewBox="0 0 28 28"
          >
            <circle
              cx="14"
              cy="14"
              r="13"
              className="fill-accent"
            />

            <path
              d="M4 7Q16 12 20 25M8 3Q20 9 24 21"
              className="fill-none stroke-canvas"
              strokeWidth="1.5"
              strokeDasharray="2 1"
            />
          </svg>

          <span>
            Krikbuzz <span className="text-accent">Live</span>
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