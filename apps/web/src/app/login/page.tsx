import { AuthExperience, type AuthMode } from "@/components/account/AuthExperience";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const params = await searchParams;
  const initialMode: AuthMode =
    params.mode === "signup" || params.mode === "recover" ? params.mode : "login";
  return <AuthExperience initialMode={initialMode} />;
}
