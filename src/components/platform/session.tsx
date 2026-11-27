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

type SessionState = {
  user: User | null;
  loading: boolean;
  refresh: (force?: boolean) => Promise<User | null>;
  logout: () => Promise<void>;
};
const Session = createContext<SessionState | null>(null);
/** Non-sensitive layout hint so signed-in pages reserve the sidebar before the session check. */
function hint(signedIn: boolean) {
  try {
    if (signedIn) localStorage.setItem("legalmind-auth", "1");
    else localStorage.removeItem("legalmind-auth");
    document.documentElement.toggleAttribute("data-auth", signedIn);
  } catch {}
}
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
        hint(true);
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
          hint(false);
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
      hint(false);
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
    hint(false);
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
      <div className="lm-page" role="status" aria-label="Checking your session">
        <div className="lm-stack loose">
          <span className="lm-skeleton title" />
          <span className="lm-skeleton block" />
          <span className="lm-skeleton block" style={{ height: 200 }} />
        </div>
      </div>
    );
  if (role && user.role !== role)
    return (
      <div className="lm-page narrow">
        <div className="lm-card lm-empty" role="alert">
          <h2>You do not have permission to view this page</h2>
          <p>
            This area is available to {role === "user" ? "client" : role}{" "}
            accounts.
          </p>
          <Link className="lm-button secondary" href="/dashboard">
            Return to your dashboard
          </Link>
        </div>
      </div>
    );
  return <div key={user.id}>{children}</div>;
}
