// A deployment that ran an earlier version: its database has no admin flag or
// token version yet, a live session, and an ADMIN_AUTH_KEY core now refuses.
import { env } from "cloudflare:test";
import { beforeAll, expect, test } from "vitest";
import { SignJWT } from "jose";
import { hashPassword } from "@groot/core/utils/password.utils";
import { bootWorker } from "../../apps/web/src/server/worker/boot";
import type { WorkerBindings } from "../../apps/web/src/server/entry.worker";
import { ORIGIN, OWNER } from "./helpers";

const MIGRATION = "0004_user_admin_and_token_version.sql";
const JWT_KEY = "an-earlier-deployment-jwt-key-0123456789"; // gitleaks:allow (fake)
const SHORT_ADMIN_KEY = "short-admin-key"; // gitleaks:allow (fake)

let app: Awaited<ReturnType<typeof bootWorker>>;

/** A session token as versions before `tokenVersion` minted it. */
function oldToken(userId: number, email: string) {
  return new SignJWT({ userId, email })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(new TextEncoder().encode(JWT_KEY));
}

const me = (token: string) =>
  app.request(`${ORIGIN}/api/v1/auth/me`, { headers: { authorization: `Bearer ${token}` } });

beforeAll(async () => {
  const password = await hashPassword(OWNER.password);
  const insertUser = env.DB.prepare(
    "INSERT INTO users (id, email, password, created_at, updated_at) VALUES (?, ?, ?, 1, 1)",
  );
  await env.DB.batch([
    env.DB.prepare("ALTER TABLE users DROP COLUMN is_admin"),
    env.DB.prepare("ALTER TABLE users DROP COLUMN token_version"),
    env.DB.prepare("DELETE FROM d1_migrations WHERE name = ?").bind(MIGRATION),
    env.DB.prepare("INSERT INTO kv (key, value) VALUES ('feedbackbee:jwt_secret_key', ?)").bind(
      JSON.stringify(JWT_KEY),
    ),
    insertUser.bind(3, OWNER.email, password),
    insertUser.bind(4, "second@test.dev", password),
  ]);
  const bindings = { ...env, ADMIN_AUTH_KEY: SHORT_ADMIN_KEY } as unknown as WorkerBindings;
  app = await bootWorker(bindings, ORIGIN);
});

test("sessions from before the upgrade stay valid, and the first account is the admin", async () => {
  const owner = await me(await oldToken(3, OWNER.email));
  expect(owner.status).toBe(200);
  expect(await owner.json()).toMatchObject({ data: { email: OWNER.email, isAdmin: true } });

  const second = await me(await oldToken(4, "second@test.dev"));
  expect(await second.json()).toMatchObject({ data: { isAdmin: false } });
});

test("a too-short ADMIN_AUTH_KEY does not stop the boot, and does not open the admin API", async () => {
  const users = (key: string) =>
    app.request(`${ORIGIN}/api/v1/auth/users`, { headers: { "x-admin-auth-key": key } });
  expect((await users(SHORT_ADMIN_KEY)).status).toBe(403);
  const row = await env.DB.prepare(
    "SELECT value FROM kv WHERE key = 'feedbackbee:admin_auth_key'",
  ).first<{ value: string }>();
  expect((await users(JSON.parse(row!.value))).status).toBe(200);
});

test("signing out ends every session of the account", async () => {
  const token = await oldToken(3, OWNER.email);
  const signedOut = await app.request(`${ORIGIN}/api/v1/auth/logout`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
  });
  expect(signedOut.status).toBe(200);
  expect((await me(token)).status).toBe(401);
  expect((await me(await oldToken(4, "second@test.dev"))).status).toBe(200);
});
