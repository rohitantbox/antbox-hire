import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { findActiveEmployee, hirePermissionsOf } from "@/server/people";

const allowedDomain = (process.env.ALLOWED_EMAIL_DOMAIN ?? "theantbox.com").toLowerCase();
const devLoginEnabled = process.env.AUTH_DEV_LOGIN === "true" && process.env.NODE_ENV !== "production";

/** Only active AntBox People employees with at least one Hire permission can sign in. */
async function hireUserByEmail(email: string) {
  const emp = await findActiveEmployee({ email });
  if (!emp) return { error: "not_in_people" as const };
  const perms = await hirePermissionsOf(emp.id);
  if (!perms.size) return { error: "no_access" as const };
  return { id: emp.id };
}

class NoAccess extends CredentialsSignin {
  code = "no_access";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: "/login", error: "/login" },
  trustHost: true,
  providers: [
    // Same Google OAuth client as AntBox People; Hire's callback URL is added to it.
    Google({ authorization: { params: { hd: allowedDomain, prompt: "select_account" } } }),
    ...(devLoginEnabled
      ? [
          Credentials({
            id: "dev",
            name: "Dev login",
            credentials: { email: { label: "Work email", type: "email" } },
            async authorize(credentials) {
              const email = String(credentials?.email ?? "").trim().toLowerCase();
              const found = email ? await hireUserByEmail(email) : null;
              if (!found || "error" in found) throw new NoAccess();
              return { id: found.id, email };
            },
          }),
        ]
      : []),
  ],
  callbacks: {
    async signIn({ account, profile, user }) {
      if (account?.provider === "dev") return devLoginEnabled;
      if (account?.provider !== "google") return false;
      const email = (profile?.email ?? user.email ?? "").toLowerCase();
      // `hd` is only a hint; check the Workspace domain and verified email ourselves.
      if (!profile?.email_verified || !email.endsWith(`@${allowedDomain}`) || profile.hd !== allowedDomain) return "/login?error=domain";
      const found = await hireUserByEmail(email);
      if ("error" in found) return `/login?error=${found.error}`;
      return true;
    },
    async jwt({ token, user, account }) {
      if (account && user) {
        const found = await hireUserByEmail((token.email ?? user.email ?? "").toLowerCase());
        token.employeeId = "error" in found ? undefined : found.id;
      }
      return token;
    },
    async session({ session, token }) {
      session.employeeId = token.employeeId as string | undefined;
      return session;
    },
  },
});

export { devLoginEnabled };
