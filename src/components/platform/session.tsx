"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { api, ApiError, type User } from "@/lib/platform";

type SessionState = {
  user: User | null;
  loading: boolean;
  refresh: () => Promise<User | null>;
  logout: () => Promise<void>;
};
const Session = createContext<SessionState | null>(null);
export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const refresh = useCallback(async () => {
    try {
      const u = await api<User>("/auth/me");
      setUser(u);
      return u;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    api<User>("/auth/me")
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
    const check = () => {
      void refresh();
    };
    const ended = () => {
      setUser(null);
      router.refresh();
    };
    const visibility = () => {
      if (document.visibilityState === "visible") check();
    };
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    window.addEventListener("session-ended", ended);
    document.addEventListener("visibilitychange", visibility);
    const channel = new BroadcastChannel("legalmind-session");
    channel.onmessage = ended;
    const interval = setInterval(
      () => {
        void api("/auth/refresh", {}).catch(() => {
          void refresh();
        });
      },
      15 * 60 * 1000,
    );
    return () => {
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("session-ended", ended);
      document.removeEventListener("visibilitychange", visibility);
      channel.close();
      clearInterval(interval);
    };
  }, [refresh, router]);
  async function logout() {
    await api("/auth/logout", {});
    setUser(null);
    sessionStorage.removeItem("legalmind-guest");
    const channel = new BroadcastChannel("legalmind-session");
    channel.postMessage("logout");
    channel.close();
    window.location.replace("/");
  }
  return (
    <Session.Provider value={{ user, loading, refresh, logout }}>
      {children}
    </Session.Provider>
  );
}
export function useSession() {
  const s = useContext(Session);
  if (!s) throw new Error("Session provider missing");
  return s;
}
export function Header() {
  const { user, logout } = useSession();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const path = usePathname();
  if (path === "/inspect" || path.startsWith("/admin/ingest")) return null;
  return (
    <>
      <header className="lm-header">
        <Link className="lm-brand" href="/" onClick={() => setOpen(false)}>
          LegalMind<span>✦</span>
        </Link>
        <button
          className="lm-menu"
          aria-expanded={open}
          aria-controls="main-nav"
          onClick={() => setOpen(!open)}
        >
          Menu
        </button>
        <nav
          id="main-nav"
          className={open ? "open" : ""}
          aria-label="Main navigation"
        >
          {[
            ["/ask", "Ask AI"],
            ["/wakeels", "Find a Wakeel"],
            ...(user
              ? [
                  ["/dashboard", "Dashboard"],
                  ["/messages", "Messages"],
                  ["/agreements", "Agreements"],
                  ["/cases", "Cases"],
                  ["/notifications", "Notifications"],
                ]
              : []),
          ].map(([href, title]) => (
            <Link
              key={href}
              href={href}
              aria-current={path === href ? "page" : undefined}
              onClick={() => setOpen(false)}
            >
              {title}
            </Link>
          ))}
          {user ? (
            <>
              <Link href="/profile" onClick={() => setOpen(false)}>
                {user.name.split(" ")[0]}
              </Link>
              <button
                className="lm-link"
                onClick={() => void logout().catch((e) => setError(e.message))}
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <Link href="/login" onClick={() => setOpen(false)}>
                Log in
              </Link>
              <Link
                className="lm-button small"
                href="/register"
                onClick={() => setOpen(false)}
              >
                Get started
              </Link>
            </>
          )}
        </nav>
      </header>
      {error && (
        <p role="alert" className="lm-error">
          {error}
        </p>
      )}
    </>
  );
}
export function Private({
  children,
  role,
}: {
  children: ReactNode;
  role?: User["role"];
}) {
  const { user, loading } = useSession();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (!loading && !user)
      router.replace("/login?next=" + encodeURIComponent(path));
  }, [loading, user, path, router]);
  if (loading || !user)
    return (
      <p className="lm-loading" role="status">
        Checking your session…
      </p>
    );
  if (role && user.role !== role)
    return (
      <div className="lm-empty">
        <h1>Access restricted</h1>
        <Link href="/dashboard">Return to your dashboard</Link>
      </div>
    );
  return <div key={user.id}>{children}</div>;
}
