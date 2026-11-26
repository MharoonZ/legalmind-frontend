"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { api, ApiError, type User } from "@/lib/platform";
import { clearPlatformCache } from "@/lib/platform-cache";
import { ThemeToggle } from "./theme";
import { NotificationCount } from "./workflow-ui";

type SessionState = {
  user: User | null;
  loading: boolean;
  refresh: (force?: boolean) => Promise<User | null>;
  logout: () => Promise<void>;
};
const Session = createContext<SessionState | null>(null);
export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const userRef = useRef<User | null>(null);
  const inFlight = useRef<Promise<User | null> | null>(null);
  const lastCheck = useRef(0);
  const generation = useRef(0);
  const router = useRouter();
  const refresh = useCallback(function checkSession(
    force = true,
  ): Promise<User | null> {
    if (inFlight.current)
      return force
        ? inFlight.current.then(() => checkSession(true))
        : inFlight.current;
    if (!force && Date.now() - lastCheck.current < 15000)
      return Promise.resolve(userRef.current);
    const version = generation.current;
    const pending = (async () => {
      try {
        const next = await api<User>("/auth/me");
        if (version !== generation.current) return userRef.current;
        if (userRef.current?.id !== next.id) clearPlatformCache();
        userRef.current = next;
        setUser(next);
        return next;
      } catch (error) {
        if (
          version === generation.current &&
          error instanceof ApiError &&
          error.status === 401
        ) {
          if (userRef.current) clearPlatformCache();
          userRef.current = null;
          setUser(null);
        }
        return null;
      } finally {
        if (version === generation.current) {
          lastCheck.current = Date.now();
          inFlight.current = null;
          setLoading(false);
        }
      }
    })();
    inFlight.current = pending;
    return pending;
  }, []);
  useEffect(() => {
    void refresh(false);
    const check = () => {
      if (document.visibilityState === "visible") void refresh(false);
    };
    const page = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setLoading(true);
        void refresh();
      } else check();
    };
    const ended = () => {
      generation.current++;
      inFlight.current = null;
      setLoading(false);
      clearPlatformCache();
      userRef.current = null;
      setUser(null);
      router.refresh();
    };
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", page);
    window.addEventListener("session-ended", ended);
    document.addEventListener("visibilitychange", check);
    const channel = new BroadcastChannel("legalmind-session");
    channel.onmessage = () => {
      setLoading(true);
      void refresh();
    };
    const interval = setInterval(
      () => {
        if (userRef.current)
          void api("/auth/refresh", {}).catch(() => void refresh());
      },
      15 * 60 * 1000,
    );
    return () => {
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", page);
      window.removeEventListener("session-ended", ended);
      document.removeEventListener("visibilitychange", check);
      channel.close();
      clearInterval(interval);
    };
  }, [refresh, router]);
  const logout = useCallback(async () => {
    await api("/auth/logout", {});
    generation.current++;
    inFlight.current = null;
    clearPlatformCache();
    userRef.current = null;
    setUser(null);
    sessionStorage.removeItem("legalmind-guest");
    const channel = new BroadcastChannel("legalmind-session");
    channel.postMessage("logout");
    channel.close();
    window.location.replace("/");
  }, []);
  const value = useMemo(
    () => ({ user, loading, refresh, logout }),
    [user, loading, refresh, logout],
  );
  return <Session.Provider value={value}>{children}</Session.Provider>;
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
  const header = useRef<HTMLElement>(null);
  const legacy = path === "/inspect" || path.startsWith("/admin/ingest");
  useEffect(() => {
    const node = header.current;
    if (!node) return;
    const observer = new ResizeObserver(() =>
      document.documentElement.style.setProperty(
        "--lm-header-height",
        node.getBoundingClientRect().height + "px",
      ),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [legacy]);
  if (legacy) return null;
  return (
    <>
      <header className="lm-header" ref={header}>
        <Link className="lm-brand" href="/" onClick={() => setOpen(false)}>
          LegalMind<span>✦</span>
        </Link>
        <ThemeToggle />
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
              {href === "/notifications" && user && <NotificationCount />}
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
