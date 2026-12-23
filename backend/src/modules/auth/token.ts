import { errors, jwtVerify, SignJWT } from "jose";
import { z } from "zod";

const issuer = "krikbuzz";
const audience = "krikbuzz-api";
const userIdSchema = z.string().uuid();

export function createTokenService(secret: string) {
  const key = new TextEncoder().encode(secret);

  if (key.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 bytes.");
  }

  function sign(userId: string): Promise<string> {
    return new SignJWT()
      .setProtectedHeader({
        alg: "HS256",
        typ: "JWT"
      })
      .setSubject(userIdSchema.parse(userId))
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(key);
  }

  async function verify(token: string): Promise<string | null> {
    try {
      const { payload } = await jwtVerify(token, key, {
        algorithms: ["HS256"],
        typ: "JWT",
        issuer,
        audience,
        requiredClaims: ["sub", "iat", "exp"],
        maxTokenAge: "1h"
      });

      const result = userIdSchema.safeParse(payload.sub);

      return result.success ? result.data : null;
    } catch (error) {
      if (error instanceof errors.JOSEError) {
        return null;
      }

      throw error;
    }
  }

  return { sign, verify };
}