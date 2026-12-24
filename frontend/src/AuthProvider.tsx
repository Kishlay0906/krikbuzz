import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from "react";

import type { Session, User } from "./auth-api";

type Auth = {
  user: User | null;

  status:
    | "checking"
    | "ready"
    | "unavailable";

  startSession: (session: Session) => Promise<void>;

  logout: () => Promise<void>;

  refresh: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

export function useAuth() {
  const auth = useContext(AuthContext);

  if (!auth) {
    throw new Error("useAuth needs an AuthProvider");
  }

  return auth;
}

async function sessionRequest(
  action: "check" | "start" | "logout",
  token?: string
) {
  const headers = new Headers({
    "X-Krikbuzz": "1"
  });

  if (token) {
    headers.set("Authorization", "Bearer " + token);
  }

  const path =
    action === "logout" ? "logout" : "session";

  const res = await fetch("/api/auth/" + path, {
    method: action === "check" ? "GET" : "POST",
    headers,
    credentials: "same-origin",
    signal: AbortSignal.timeout(10000)
  });

  if (action === "check" && res.status === 401) {
    return null;
  }

  if (!res.ok) {
    throw new Error(
      "Could not update your session. Please retry."
    );
  }

  if (action === "logout") {
    return null;
  }

  const { user }: {
    user: User | null;
  } = await res.json();

  if (user === null && action === "check") {
    return null;
  }

  if (
    !user?.id ||
    !user.name ||
    !user.email ||
    (user.role !== "fan" && user.role !== "admin")
  ) {
    throw new Error("Invalid session response.");
  }

  return user;
}

export function AuthProvider({
  children
}: {
  children: ReactNode;
}) {
  const [user, setUser] = useState<User | null>(null);

  const [status, setStatus] =
    useState<Auth["status"]>("checking");

  const version = useRef(0);

  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) return;

    const current = ++version.current;

    try {
      const account = await sessionRequest("check");

      if (current !== version.current) return;

      setUser(account);

      setStatus("ready");
    } catch {
      if (current === version.current) {
        setStatus("unavailable");
      }
    }
  }, []);

  useEffect(() => {
    void refresh();

    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);

    return () => {
      version.current++;

      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);

  async function change(
    action: "start" | "logout",
    token?: string
  ) {
    if (busy.current) {
      throw new Error(
        "A session update is already running."
      );
    }

    busy.current = true;

    version.current++;

    try {
      setUser(await sessionRequest(action, token));

      setStatus("ready");
    } finally {
      busy.current = false;
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        status,
        refresh,

        startSession: session =>
          change("start", session.token),

        logout: () => change("logout")
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}