import { sql } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { createUserSchema } from "@groot/core/auth/auth.schema";
import { parseBody } from "@groot/core/utils/controller.utils";
import { hashPassword } from "@groot/core/utils/password.utils";
import type { AppEnv } from "@groot/core/types";
import { db, users } from "../../db";

/**
 * Zero-setup owner account: while the deployment has no users, the first
 * sign-in creates one with the credentials it was given, then core's login
 * handler signs it in. After that this is one indexed read per login.
 *
 * Runs in front of `POST /api/v1/auth/login`. The insert is conditional, so two
 * racing first sign-ins still leave exactly one owner, an admin like the first
 * account of groot's own setup. The password must meet the rules for a new
 * account; login itself only checks that one was sent.
 */
export const firstOwner = createMiddleware<AppEnv>(async (c, next) => {
  const [anyUser] = await db.select({ id: users.id }).from(users).limit(1);
  if (!anyUser) {
    const { email, password } = await parseBody(c, createUserSchema);
    const hash = await hashPassword(password);
    const now = Date.now();
    await db.run(sql`
      INSERT INTO users (email, password, is_admin, created_at, updated_at)
      SELECT ${email}, ${hash}, 1, ${now}, ${now}
      WHERE NOT EXISTS (SELECT 1 FROM users)`);
  }
  await next();
});
