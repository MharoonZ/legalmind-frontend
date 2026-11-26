import { notFound } from "next/navigation";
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
