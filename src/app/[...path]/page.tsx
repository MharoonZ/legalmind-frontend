import { notFound } from "next/navigation";
import type { Metadata } from "next";
import PlatformPage from "@/components/platform/pages";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TITLES: Record<string, string> = {
  ask: "AI legal assistant",
  wakeels: "Find a Wakeel",
  login: "Log in",
  register: "Create an account",
  "forgot-password": "Forgot password",
  "reset-password": "Reset your password",
  dashboard: "Dashboard",
  hire: "Hire a Wakeel",
  hiring: "Hiring requests",
  workspaces: "Workspaces",
  messages: "Messages",
  agreements: "Agreements",
  cases: "Cases",
  documents: "Documents",
  calendar: "Calendar",
  profile: "Profile",
  settings: "Settings",
  notifications: "Notifications",
  admin: "Administration",
};
/** Only known shapes render; everything else is a real 404. */
function valid(path: string[]) {
  const [name, id, third, fourth] = path;
  const uuid = (value?: string) => Boolean(value && UUID.test(value));
  if (!Object.prototype.hasOwnProperty.call(TITLES, name)) return false;
  if (path.length === 1) return name !== "hire";
  if (name === "admin" && id === "library") return path.length === 2 || (path.length === 3 && uuid(third));
  if (path.length === 2) {
    if (name === "hire") return uuid(id);
    if (name === "agreements" && ["create", "invite", "invitations"].includes(id)) return true;
    if (name === "cases" && id === "new") return true;
    return ["ask", "wakeels", "messages", "agreements", "cases", "hiring", "workspaces"].includes(name) && uuid(id);
  }
  if (path.length === 3) {
    if (name === "agreements") return ["new", "request", "create"].includes(id) && uuid(third);
    if (name === "cases") return (id === "new" && uuid(third)) || (uuid(id) && third === "edit");
    return false;
  }
  return path.length === 4 && name === "agreements" && id === "new" && uuid(third) && uuid(fourth);
}

export default async function Page({ params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  if (!valid(path)) notFound();
  return <PlatformPage path={path} />;
}

export async function generateMetadata({ params }: { params: Promise<{ path: string[] }> }): Promise<Metadata> {
  const { path } = await params;
  return {
    title: ((Object.prototype.hasOwnProperty.call(TITLES, path[0]) && TITLES[path[0]]) || "Workspace") + " | LegalMind",
    // Only the public entry pages are indexable; everything else is private.
    robots: !["ask", "wakeels"].includes(path[0]) || path.length > 1 ? { index: false, follow: false } : undefined,
  };
}
