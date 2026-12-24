import { useState } from "react";
import { NavLink } from "react-router";

import { Stadium } from "./Stadium";

import ball from "./ball-poster.webp";

import "./auth.css";

function FieldArt() {
  return (
    <div className="field-art" aria-hidden="true">
      <svg viewBox="0 0 400 400" fill="none">
        <circle
          cx="200"
          cy="200"
          r="188"
          stroke="#ffe0e04d"
        />

        <circle
          cx="200"
          cy="200"
          r="178"
          stroke="#ffe0e055"
          strokeDasharray="1 9"
        />

        <circle
          cx="200"
          cy="200"
          r="138"
          stroke="#ffe0e030"
        />

        <g className="shots">
          {[
            -148,
            -103,
            -79,
            -44,
            -34,
            18,
            62,
            111,
            149
          ].map((angle, i) => {
            const end = [
              12, 44, 8, 25, 51, 6, 40, 19, 33
            ][i];

            const colour =
              i % 3 === 0 ? "#ff0a54" : "#ffe0e0";

            return (
              <g
                key={angle}
                transform={`rotate(${angle} 200 200)`}
              >
                <path
                  d={`M200 200V${end}`}
                  stroke={colour}
                  strokeOpacity=".6"
                />

                <circle
                  cx="200"
                  cy={end}
                  r="3"
                  fill={colour}
                />
              </g>
            );
          })}
        </g>
      </svg>

      <img src={ball} alt="" />
    </div>
  );
}

function AuthForm({ signup }: { signup: boolean }) {
  const [visible, setVisible] = useState(false);

  return (
    <form
      method="post"
      className="grid gap-5"
      onSubmit={e => e.preventDefault()}
    >
      {signup && (
        <label>
          Display name

          <input
            name="name"
            autoComplete="nickname"
            required
          />
        </label>
      )}

      <label>
        Email address

        <input
          type="email"
          name="email"
          autoComplete="email"
          required
        />
      </label>

      <div>
        <label htmlFor="password">
          Password
        </label>

        <div className="relative">
          <input
            id="password"
            name="password"
            type={visible ? "text" : "password"}
            autoComplete={
              signup
                ? "new-password"
                : "current-password"
            }
            required
          />

          <button
            type="button"
            className="absolute inset-y-0 right-0 w-16 cursor-pointer text-sm font-bold text-accent"
            onClick={() => setVisible(v => !v)}
          >
            {visible ? "Hide" : "Show"}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled
        className="match-link mt-1 justify-between disabled:cursor-not-allowed"
      >
        {signup ? "Create account" : "Log in"}

        <span aria-hidden="true">→</span>
      </button>
    </form>
  );
}

export function AuthPage({
  signup = false
}: {
  signup?: boolean;
}) {
  return (
    <main className="access" data-signup={signup}>
      <Stadium />

      <FieldArt />

      <section aria-labelledby="access-title">
        <h1 id="access-title">
          {signup ? "Join Krikbuzz" : "Welcome back"}

          <span className="text-secondary">.</span>
        </h1>

        <nav
          aria-label="Account"
          className="access-switch"
        >
          <NavLink to="/login">
            Log in
          </NavLink>

          <NavLink to="/signup">
            Sign up
          </NavLink>
        </nav>

        <AuthForm
          key={String(signup)}
          signup={signup}
        />
      </section>
    </main>
  );
}