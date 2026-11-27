"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { api, type Message } from "@/lib/platform";
import {
  invalidate,
  receiveMessage,
  readConversation,
  renameChat,
} from "@/lib/platform-cache";
import { useSession } from "./session";

type Status = "connecting" | "live" | "reconnecting" | "offline";
const Connection = createContext<Status>("connecting");
export function useConnection() {
  return useContext(Connection);
}
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user, refresh } = useSession();
  const [state, setState] = useState<{ userId: string; status: Status } | null>(
    null,
  );
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let stopped = false,
      connecting = false,
      socket: WebSocket | null = null,
      timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0,
      lastSeen = Date.now();
    const abort = new AbortController();
    const seen = new Set<string>();
    const status = (status: Status) => setState({ userId, status });
    const schedule = () => {
      if (stopped) return;
      clearTimeout(timer);
      status(navigator.onLine ? "reconnecting" : "offline");
      timer = setTimeout(
        () => void connect(),
        Math.min(30000, 500 * 2 ** Math.min(attempts++, 6)) +
          Math.random() * 300,
      );
    };
    async function connect() {
      if (stopped || connecting || socket) return;
      if (!navigator.onLine) {
        schedule();
        return;
      }
      connecting = true;
      try {
        const { ticket } = await api<{ ticket: string }>(
          "/realtime-ticket",
          {},
          abort.signal,
        );
        if (stopped) return;
        if (!navigator.onLine) {
          schedule();
          return;
        }
        const url =
          process.env.NEXT_PUBLIC_WEBSOCKET_URL ||
          (location.protocol === "https:"
            ? "wss://" + location.host + "/platform/ws"
            : "ws://127.0.0.1:8000/platform/ws");
        socket = new WebSocket(url);
        socket.onopen = () => {
          lastSeen = Date.now();
          socket?.send(JSON.stringify({ ticket }));
        };
        socket.onmessage = (frame) => {
          lastSeen = Date.now();
          let event;
          try {
            event = JSON.parse(frame.data);
          } catch {
            return;
          }
          if (event.type === "ping") {
            socket?.send(JSON.stringify({ type: "pong" }));
            return;
          }
          if (event.type === "pong") return;
          if (event.type === "ready") {
            attempts = 0;
            status("live");
            invalidate();
            return;
          }
          if (event.id && seen.has(event.id)) return;
          if (event.id) {
            seen.add(event.id);
            if (seen.size > 1024) seen.delete(seen.values().next().value!);
          }
          if (event.type === "message.created") {
            receiveMessage(
              event.message as Message & { conversation_id: string },
              event.unread,
            );
            invalidate(["/notifications/count", "/dashboard"]);
          } else if (event.type === "conversation.read") {
            readConversation(
              event.conversation_id,
              event.reader_id,
              event.read_at,
              userId!,
            );
            invalidate(["/notifications/count", "/dashboard"]);
          } else if (event.type === "case.message")
            invalidate(["/cases/" + event.case_id + "/messages"]);
          else if (event.type === "chat.title")
            renameChat(event.chat_id, event.title, event.title_status);
          else if (event.type === "invalidate") {
            invalidate(event.paths);
            if (event.paths.includes("/auth/me")) void refresh();
          }
        };
        socket.onerror = () => socket?.close();
        socket.onclose = () => {
          socket = null;
          schedule();
        };
      } catch {
        if (!stopped) schedule();
      } finally {
        connecting = false;
      }
    }
    const heartbeat = setInterval(() => {
      if (socket?.readyState === WebSocket.OPEN) {
        if (Date.now() - lastSeen > 75000)
          socket.close(4000, "Heartbeat timed out");
        else socket.send(JSON.stringify({ type: "ping" }));
      }
    }, 25000);
    const online = () => {
      if (!socket && !stopped) {
        clearTimeout(timer);
        void connect();
      }
    };
    const offline = () => {
      status("offline");
      socket?.close();
    };
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    void connect();
    return () => {
      stopped = true;
      abort.abort();
      clearTimeout(timer);
      clearInterval(heartbeat);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      if (socket) {
        socket.onclose = null;
        socket.close();
      }
    };
  }, [userId, refresh]);
  useEffect(() => {
    const mutation = (event: Event) => {
      const path = (event as CustomEvent<{ path: string }>).detail.path;
      if (
        path.startsWith("/auth/") ||
        path === "/realtime-ticket" ||
        path.endsWith("/messages") ||
        path.endsWith("/read")
      )
        return;
      const root = "/" + path.split("/")[1];
      invalidate([root, ...(root === "/preparations" ? ["/agreements"] : [])]);
    };
    window.addEventListener("platform-mutation", mutation);
    return () => window.removeEventListener("platform-mutation", mutation);
  }, []);
  return (
    <Connection.Provider
      value={state && state.userId === userId ? state.status : "connecting"}
    >
      {children}
    </Connection.Provider>
  );
}
/** Quiet when live; visible with a reconnect action when updates are interrupted. */
export function ConnectionStatus() {
  const state = useConnection();
  const reload = useCallback(
    () => window.dispatchEvent(new Event("online")),
    [],
  );
  if (state === "live" || state === "connecting")
    return <span className="sr-only" role="status">{state === "live" ? "Live updates on" : "Connecting"}</span>;
  return (
    <span className="lm-status" data-state={state} role="status" aria-live="polite">
      {state === "offline" ? "Offline" : "Reconnecting…"}
      <button type="button" className="lm-link" onClick={reload}>
        Retry
      </button>
    </span>
  );
}
