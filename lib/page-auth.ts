import { redirect } from "next/navigation";
import { getAuthContext, hasAgeConsent } from "./auth";

export async function getPageAuth() {
  const [auth, ageOk] = await Promise.all([getAuthContext(), hasAgeConsent()]);
  return { auth, ageOk };
}

export async function requireUserPage(nextPath = "/account") {
  const auth = await getAuthContext();
  if (!auth) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return auth;
}

export async function requireAdminPage(nextPath = "/admin") {
  const auth = await getAuthContext();
  if (!auth) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  if (auth.user.role !== "admin") redirect("/forbidden");
  return auth;
}
