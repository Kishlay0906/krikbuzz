import { useState, type FormEvent } from "react";

import { NavLink, Navigate } from "react-router";

import {
  AuthError,
  login,
  signup as register
} from "./auth-api";

import { useAuth } from "./AuthProvider";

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
  const { startSession } = useAuth();

  

  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(false);

  async function submit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (pending) return;

    const form = event.currentTarget;

    const data = new FormData(form);

    const name = String(
      data.get("name") ?? ""
    ).trim();

    const email = String(
      data.get("email") ?? ""
    ).trim();

    const password = String(
      data.get("password") ?? ""
    );

    if (signup && !name) {
      return setError("Enter your display name.");
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return setError("Enter a valid email address.");
    }

    if (!password.trim()) {
      return setError("Enter your password.");
    }

    setError("");
    setPending(true);

    let registered = false;

    try {
      const session = signup
        ? await register({
            name,
            email,
            password
          })
        : await login({
            email,
            password
          });

      registered = signup;

if (!form.isConnected) return;

await startSession(session);
    } catch (err) {
      if (registered) {
        setCreated(true);
      } else {
        setError(
          err instanceof AuthError
            ? err.message
            : "Could not start your session. Please try again."
        );
      }
    } finally {
      setPending(false);
    }
  }

  if (created) {
    return (
      <div role="alert" className="min-h-[22rem]">
        <p>
          Your account was created, but we couldn't
          confirm your session.
        </p>

        <NavLink
          to="/login"
          className="match-link mt-5"
        >
          Log in
        </NavLink>
      </div>
    );
  }

  return (
    <form
      method="post"
      className="grid gap-5"
      onSubmit={submit}
      aria-busy={pending}
      onInput={() => setError("")}
    >
      {signup && (
        <label>
          Display name

          <input
            name="name"
            autoComplete="nickname"
            required
            readOnly={pending}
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
          readOnly={pending}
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
            readOnly={pending}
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

      {error && (
        <p role="alert" className="text-accent">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="match-link mt-1 cursor-pointer justify-between disabled:cursor-wait disabled:opacity-70"
      >
        {pending
          ? signup
            ? "Creating account…"
            : "Logging in…"
          : signup
            ? "Create account"
            : "Log in"}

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
  const { user, status, refresh } = useAuth();

  if (status === "checking") {
    return (
      <main className="py-8" role="status">
        Checking your session…
      </main>
    );
  }

  if (status === "ready" && user) {
    return <Navigate to="/matches/demo" replace />;
  }

  return (
    <main className="access" data-signup={signup}>
      <Stadium />
      <FieldArt />

      <section aria-labelledby="access-title">
        <h1 id="access-title">
          {signup ? "Join Krikbuzz" : "Welcome back"}
          <span className="text-secondary">.</span>
        </h1>

        <nav aria-label="Account" className="access-switch">
          <NavLink to="/login">Log in</NavLink>
          <NavLink to="/signup">Sign up</NavLink>
        </nav>

        {status === "unavailable" && (
          <button
            type="button"
            className="mb-3 min-h-11 text-accent underline"
            onClick={() => void refresh()}
          >
            Session unavailable. Retry
          </button>
        )}

        <AuthForm key={String(signup)} signup={signup} />
      </section>
    </main>
  );
}