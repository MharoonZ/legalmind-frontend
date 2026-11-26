import { notFound } from "next/navigation";
import type { Metadata } from "next";
import PlatformPage from "@/components/platform/pages";

export default async function Page({
  params,
}: {
  params: Promise<{ path: string[] }>;
}) {
  const { path } = await params;
  const [name, id, third, fourth] = path;
  const known = [
    "ask",
    "login",
    "register",
    "forgot-password",
    "reset-password",
    "wakeels",
    "dashboard",
    "messages",
    "agreements",
    "cases",
    "profile",
    "notifications",
    "settings",
    "admin",
  ];
  const uuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const resource = [
    "ask",
    "wakeels",
    "messages",
    "agreements",
    "cases",
  ].includes(name);
  const creation =
    (name === "agreements" && ["new", "request"].includes(id)) ||
    (name === "cases" && id === "new");
  const valid =
    (path.length === 2 && name === "cases" && id === "new") ||
    (path.length === 1 && known.includes(name)) ||
    (path.length === 2 && resource && uuid.test(id)) ||
    (path.length === 3 && creation && uuid.test(third)) ||
    (path.length === 4 &&
      name === "agreements" &&
      id === "new" &&
      uuid.test(third) &&
      uuid.test(fourth));
  if (!valid) notFound();
  return <PlatformPage path={path} />;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ path: string[] }>;
}): Promise<Metadata> {
  const { path } = await params;
  const titles: Record<string, string> = {
    ask: "AI legal assistant",
    wakeels: "Find a Wakeel",
    login: "Log in",
    register: "Create an account",
    dashboard: "Dashboard",
    messages: "Messages",
    agreements: "Service agreements",
    cases: "Cases",
    profile: "Your profile",
    settings: "Account settings",
    notifications: "Notifications",
    admin: "Administration",
    "forgot-password": "Recover your account",
    "reset-password": "Reset your password",
  };
  return {
    title: (titles[path[0]] || "Workspace") + " | LegalMind",
    robots:
      !["ask", "wakeels"].includes(path[0]) || path.length > 1
        ? { index: false, follow: false }
        : undefined,
  };
}
