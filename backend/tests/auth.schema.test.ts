import { describe, expect, it } from "vitest";
import { loginSchema, signupSchema } from "../src/modules/auth/auth.schema.js";

const credentials = {
  email: "  Fan@Example.com ",
  password: "  Match day 42!  "
};

const signup = {
  ...credentials,
  name: "  Kishlay Anand  "
};

describe("authentication schemas", () => {
  it("normalizes signup details and preserves password spaces", () => {
    expect(signupSchema.parse(signup)).toEqual({
      email: "fan@example.com",
      name: "Kishlay Anand",
      password: credentials.password
    });
  });

  it("accepts login without a name", () => {
    expect(loginSchema.parse(credentials)).toEqual({
      email: "fan@example.com",
      password: credentials.password
    });
  });

  it("rejects an invalid email on both routes", () => {
    const invalid = {
      ...credentials,
      email: "invalid"
    };

    expect(loginSchema.safeParse(invalid).success).toBe(false);

    expect(
      signupSchema.safeParse({ ...invalid, name: "Fan" }).success
    ).toBe(false);
  });

  it.each(["", "   "])("rejects a blank password %j", (password) => {
    expect(
      loginSchema.safeParse({ ...credentials, password }).success
    ).toBe(false);

    expect(
      signupSchema.safeParse({ ...signup, password }).success
    ).toBe(false);
  });

  it("requires a nonblank name at signup", () => {
    expect(signupSchema.safeParse(credentials).success).toBe(false);

    expect(
      signupSchema.safeParse({ ...signup, name: " " }).success
    ).toBe(false);
  });

  it("rejects a client-supplied admin role", () => {
    const forged = {
      ...signup,
      role: "admin"
    };

    expect(signupSchema.safeParse(forged).success).toBe(false);
  });
});