import { headers } from "next/headers";
import { notFound } from "next/navigation";

function isLoopbackHost(value: string | null): boolean {
  if (!value) return false;
  try {
    const hostname = new URL(`http://${value}`).hostname.toLowerCase();
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
  } catch {
    return false;
  }
}

export async function requireLocalAdmin() {
  // No login exists yet. Never render administration from a hosted build or LAN URL.
  if (process.env.NODE_ENV !== "development") notFound();
  if (!isLoopbackHost((await headers()).get("host"))) notFound();
}
