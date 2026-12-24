export type User = {
  id: string;
  name: string;
  email: string;
  role: "fan" | "admin";
};

export type Session = {
  token: string;
  user: User;
};

type Credentials = {
  email: string;
  password: string;
};

export class AuthError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);

    this.name = "AuthError";
    this.status = status;
  }
}

function isUser(value: unknown): value is User {
  if (!value || typeof value !== "object") {
    return false;
  }

  const user = value as Partial<User>;

  return (
    typeof user.id === "string" &&
    user.id.length > 0 &&
    typeof user.name === "string" &&
    typeof user.email === "string" &&
    (user.role === "fan" || user.role === "admin")
  );
}

async function request(
  path: "login" | "signup" | "me",
  init: RequestInit
) {
  let response: Response;

  try {
    response = await fetch(`/api/auth/${path}`, {
      ...init,
      signal: AbortSignal.timeout(10000)
    });
  } catch {
    throw new AuthError(
      0,
      "Could not reach Krikbuzz. Please try again."
    );
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const message = data?.error?.message;

    throw new AuthError(
      response.status,
      typeof message === "string"
        ? message
        : "Authentication failed. Please retry."
    );
  }

  const user: unknown = data?.user;

  if (!isUser(user)) {
    throw new AuthError(502, "Invalid user response.");
  }

  return {
    user,
    token: data.token as unknown
  };
}

async function authenticate(
  path: "signup" | "login",
  body: Credentials & { name?: string }
): Promise<Session> {
  const { user, token } = await request(path, {
    method: "POST",

    headers: {
      "Content-Type": "application/json"
    },

    body: JSON.stringify(body)
  });

  if (typeof token !== "string" || !token.trim()) {
    throw new AuthError(502, "Missing session token.");
  }

  return {
    user,
    token
  };
}

export function signup({
  name,
  email,
  password
}: Credentials & { name: string }) {
  return authenticate("signup", {
    name: name.trim(),
    email: email.trim(),
    password
  });
}

export function login({
  email,
  password
}: Credentials) {
  return authenticate("login", {
    email: email.trim(),
    password
  });
}

export async function getCurrentUser(
  token: string
): Promise<User> {
  const { user } = await request("me", {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  return user;
}