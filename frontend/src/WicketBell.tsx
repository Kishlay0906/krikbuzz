import { useEffect, useState } from "react";
import { useAuth } from "./AuthProvider";

async function api(path: string, body?: object) {
  const res = await fetch("/api/matches/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "X-Krikbuzz": "1",
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(10000)
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error?.message || "Please retry.");
  }

  return data;
}

export function WicketBell() {
  const { user } = useAuth();

  if (
    !user ||
    !import.meta.env.PROD ||
    !window.isSecureContext ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  ) {
    return null;
  }

  return <Bell key={user.id} />;
}

function Bell() {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);

  const path = "demo/push/";

  useEffect(() => {
    let active = true;

    const timer = window.setTimeout(() => {
      if (active) {
        setError("Check connection and retry.");
      }
    }, 15000);

    async function check() {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();

      const enabled =
        sub &&
        (
          await api(path + "status", {
            endpoint: sub.endpoint
          })
        ).subscribed;

      if (active) {
        setOn(Boolean(enabled));
        setError("");
      }
    }

    void check()
      .catch(() => {
        if (active) {
          setError("Could not check alerts.");
        }
      })
      .finally(() => window.clearTimeout(timer));

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [attempt]);

  async function toggle() {
    if (on === null) {
      setError("");
      retry(n => n + 1);
      return;
    }

    setBusy(true);
    setError("");

    try {
      if (
        !on &&
        (await Notification.requestPermission()) !== "granted"
      ) {
        setError("Allow notifications in site settings.");
        return;
      }

      const { pushManager } =
        await navigator.serviceWorker.ready;

      let sub = await pushManager.getSubscription();

      if (on) {
        if (sub) {
          await api(path + "unsubscribe", {
            endpoint: sub.endpoint
          });
        }
      } else {
        if (!sub) {
          const { publicKey } = await api("push/public-key");

          sub = await pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: publicKey
          });
        }

        await api(path + "subscribe", sub.toJSON());
      }

      setOn(!on);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Please retry."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-full">
      <button
        type="button"
        aria-pressed={on ?? undefined}
        disabled={busy || (on === null && !error)}
        onClick={() => void toggle()}
        className="
          inline-flex min-h-11 items-center gap-2
          rounded-full border border-[#d11046]
          px-4 text-sm font-bold text-[#fff5f5]
          aria-pressed:bg-[#d11046]
          disabled:opacity-60
        "
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          <path
            d="M6 10a6 6 0 0 1 12 0c0 5 2 5 2 7H4c0-2 2-2 2-7ZM10 20q2 3 4 0M12 2v2"
          />
        </svg>

        {busy
          ? "Saving…"
          : on === null
            ? error
              ? "Retry"
              : "Checking…"
            : on
              ? "Wicket alerts on"
              : "Wicket alerts off"}
      </button>

      {error && (
        <p role="alert" className="mt-2 max-w-64 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}