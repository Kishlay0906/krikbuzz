import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router";
import { useAuth } from "./AuthProvider";
import type { User } from "./auth-api";

export function AccountMenu() {
  const { user, status } = useAuth();
  const { pathname } = useLocation();
  const login = useRef<HTMLAnchorElement>(null);

  if (status === "checking") {
    return (
      <span
        className="size-11"
        role="status"
        aria-label="Checking session"
      />
    );
  }

  if (!user) {
    return (
      <NavLink ref={login} to="/login">
        Log in
      </NavLink>
    );
  }

  return (
    <Profile
      key={user.id + pathname}
      user={user}
      onLogout={() =>
        requestAnimationFrame(() => login.current?.focus())
      }
    />
  );
}

function Profile({
  user,
  onLogout
}: {
  user: User;
  onLogout: () => void;
}) {
  const { logout, status, refresh } = useAuth();

  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(word => Array.from(word)[0])
    .join("")
    .toUpperCase();

  useEffect(() => {
    if (!open) return;

    function outside(event: Event) {
      if (
        event.target instanceof Node &&
        !root.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }

    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);

    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function signOut() {
    if (pending) return;

    setPending(true);
    setError(false);

    try {
      await logout();
      onLogout();
    } catch {
      setError(true);
      setPending(false);
    }
  }

  return (
    <div ref={root} className="relative z-50">
      <button
        ref={trigger}
        type="button"
        aria-label={`Account for ${user.name}`}
        aria-expanded={open}
        aria-controls={open ? "account-panel" : undefined}
        onClick={() => setOpen(v => !v)}
        className="grid size-11 cursor-pointer place-items-center rounded-full border border-secondary bg-primary text-base font-bold text-white aria-expanded:ring-2 aria-expanded:ring-accent"
      >
        {initials}
      </button>

      {open && (
        <div
          id="account-panel"
          className="absolute right-0 top-full mt-3 w-[min(18rem,88vw)] border border-line border-t-2 border-t-secondary bg-surface shadow-2xl motion-safe:animate-[reveal-form_180ms_ease-out_both]"
        >
          <div className="bg-linear-to-br from-primary/25 to-transparent p-5 [overflow-wrap:anywhere]">
            <p className="eyebrow">{user.role} account</p>

            <p className="mt-2 font-heading text-xl text-ink">
              {user.name}
            </p>

            <p className="mt-1 font-normal">
              {user.email}
            </p>
          </div>

          {status === "unavailable" && (
            <button
              type="button"
              onClick={() => void refresh()}
              className="min-h-11 px-5 text-accent underline"
            >
              Retry session check
            </button>
          )}

          {error && (
            <p role="alert" className="px-5 pb-3 text-accent">
              Logout failed. Please retry.
            </p>
          )}

          <button
            type="button"
            onClick={signOut}
            disabled={pending}
            className="flex min-h-12 w-full cursor-pointer items-center justify-between border-t border-line px-5 text-base text-ink hover:bg-primary/20 disabled:cursor-wait"
          >
            {pending ? "Logging out…" : "Log out"}

            <span aria-hidden="true" className="text-xl text-accent">
              →
            </span>
          </button>
        </div>
      )}
    </div>
  );
}