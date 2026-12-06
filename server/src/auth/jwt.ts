import { SignJWT, jwtVerify } from "jose";
import type { User } from "../types.js";

const ALGORITHM = "HS256";

function secretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export async function signToken(user: User, secret: string): Promise<string> {
  return new SignJWT({ email: user.email })
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(user.id)
    .setIssuer("aura-ai")
    .setAudience("aura-web")
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secretKey(secret));
}

export interface TokenPayload {
  sub: string;
  email?: string;
}

export async function verifyToken(token: string, secret: string): Promise<TokenPayload> {
  const { payload } = await jwtVerify(token, secretKey(secret), {
    algorithms: [ALGORITHM],
    issuer: "aura-ai",
    audience: "aura-web",
  });
  if (!payload.sub) throw new Error("Token sin sujeto");
  return { sub: payload.sub, email: typeof payload.email === "string" ? payload.email : undefined };
}
