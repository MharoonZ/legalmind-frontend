import "server-only";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

export async function requireLocalAdmin() {
  if (process.env.NODE_ENV !== "development") notFound();
  const host = (await headers()).get("host");
  let local = false;
  try {
    const hostname = new URL(`http://${host || ""}`).hostname.toLowerCase();
    local = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  } catch { /* Invalid hosts fail closed. */ }
  if (!local) notFound();
}
