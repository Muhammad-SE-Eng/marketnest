import NextAuth from "next-auth";
import { auth } from "@/lib/server";
const handler = NextAuth(auth);
export { handler as GET, handler as POST };
