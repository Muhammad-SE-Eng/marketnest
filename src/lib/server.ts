import { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { createHash } from "node:crypto";
import { getServerSession, type NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
const g = globalThis as typeof globalThis & { mn?: PrismaClient };
export const db = (g.mn ??= new PrismaClient());
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function ensure(
  v: unknown,
  message = "Permission denied",
  status = 403,
): asserts v {
  if (!v) throw new Problem(status, message);
}
export const name = z.string().trim().min(1).max(100);
export const credentials = z.strictObject({
  email: z.email().max(250).toLowerCase(),
  password: z
    .string()
    .min(10)
    .refine((v) => Buffer.byteLength(v) <= 72, "Use up to 72 bytes"),
});
export async function throttle(scope: string, max: number) {
  const key = createHash("sha256")
    .update(scope + ":" + Math.floor(Date.now() / 600000))
    .digest("hex");
  const b = await db.bucket.upsert({
    where: { key },
    create: { key, count: 1, expiry: new Date(Date.now() + 600000) },
    update: { count: { increment: 1 } },
  });
  ensure(b.count <= max, "Too many requests. Try again later.", 429);
  if (Math.random() < 0.02)
    await db.bucket.deleteMany({ where: { expiry: { lt: new Date() } } });
}
export function origin() {
  const url = new URL(process.env.NEXTAUTH_URL!);
  ensure(url.protocol === "https:" || url.hostname === "localhost");
  return url.origin;
}
export const auth: NextAuthOptions = {
  pages: { signIn: "/" },
  session: { strategy: "jwt", maxAge: 28800 },
  providers: [
    Credentials({
      credentials: { email: { type: "email" }, password: { type: "password" } },
      async authorize(data, req) {
        const v = credentials.safeParse({
          email: data?.email,
          password: data?.password,
        });
        if (!v.success) return null;
        await throttle("login" + v.data.email, 15);
        await throttle("ip" + (req.headers?.["x-real-ip"] || "local"), 100);
        const u = await db.user.findUnique({ where: { email: v.data.email } });
        const valid = await compare(
          v.data.password,
          u && !u.demo ? u.hash : "$2b$12$" + "a".repeat(53),
        );
        if (!u || !valid || u.disabled || u.demo) return null;
        return { id: u.id, email: u.email, name: u.name };
      },
    }),
  ],
  callbacks: {
    session({ session, token }) {
      return { ...session, user: { ...session.user, id: token.sub } };
    },
  },
};
export async function identity() {
  const session = await getServerSession(auth);
  const id = (session?.user as { id?: string })?.id;
  return id
    ? db.user.findUnique({
        where: { id, disabled: false, demo: false },
        select: {
          id: true,
          name: true,
          email: true,
          admin: true,
          shop: true,
          addresses: true,
        },
      })
    : null;
}
