import * as argon2 from "argon2";
import { beforeAll, describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../src/modules/auth/password.js";

describe("password helpers", () => {
  const password = "  Match day 42!  ";
  let storedHash: string;

  beforeAll(async () => {
    storedHash = await hashPassword(password);
  });

  it("creates an Argon2id hash and verifies the correct password", async () => {
    expect(storedHash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(storedHash, password)).toBe(true);
  });

  it("rejects the wrong password", async () => {
    expect(await verifyPassword(storedHash, "wrong password")).toBe(false);
  });

  it("preserves spaces in passwords", async () => {
    expect(await verifyPassword(storedHash, password.trim())).toBe(false);
  });

  it("uses a fresh salt for every hash", async () => {
    const secondHash = await hashPassword(password);

    expect(secondHash).not.toBe(storedHash);
    expect(await verifyPassword(secondHash, password)).toBe(true);
  });

  it("accepts hashes created by the original admin seed", async () => {
    const originalHash = await argon2.hash(password, {
      type: argon2.argon2id
    });

    expect(await verifyPassword(originalHash, password)).toBe(true);
  });
});