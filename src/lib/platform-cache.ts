import {
  ApiError,
  api,
  type Conversation,
  type Message,
  type Chat,
} from "./platform";

type Snapshot = {
  data: unknown;
  error: string;
  updatedAt: number;
  hasMore: boolean;
};
type Entry = {
  key: string;
  path: string;
  snapshot: Snapshot;
  listeners: Set<() => void>;
  pending?: Promise<void>;
  controller?: AbortController;
  dirty?: boolean;
};
export const EMPTY: Snapshot = {
  data: null,
  error: "",
  updatedAt: 0,
  hasMore: false,
};
const entries = new Map<string, Entry>();
const TTL = 30_000;
function entry(key: string, path: string): Entry {
  let value = entries.get(key);
  if (!value) {
    if (entries.size >= 60) {
      const oldest = [...entries.values()].find(
        (v) => !v.listeners.size && !v.pending,
      );
      if (oldest) entries.delete(oldest.key);
    }
    value = { key, path, snapshot: EMPTY, listeners: new Set() };
    entries.set(key, value);
  }
  return value;
}
function emit(value: Entry) {
  for (const listener of value.listeners) listener();
}
export function snapshot(key: string, path: string) {
  return entry(key, path).snapshot;
}
export function subscribe(key: string, path: string, listener: () => void) {
  const value = entry(key, path);
  value.listeners.add(listener);
  return () => {
    value.listeners.delete(listener);
  };
}
export async function load(
  key: string,
  path: string,
  force = false,
): Promise<void> {
  const value = entry(key, path);
  if (value.pending) return value.pending;
  if (!force && Date.now() - value.snapshot.updatedAt < TTL) return;
  const controller = new AbortController();
  value.controller = controller;
  value.dirty = false;
  value.pending = (async () => {
    try {
      const data = await api<unknown>(path, undefined, controller.signal);
      if (controller.signal.aborted || entries.get(key) !== value) return;
      value.snapshot = {
        data,
        error: "",
        updatedAt: Date.now(),
        hasMore: Array.isArray(data) && data.length === 200,
      };
      emit(value);
    } catch (error) {
      if (!controller.signal.aborted && entries.get(key) === value) {
        value.snapshot = {
          ...value.snapshot,
          ...(error instanceof ApiError &&
          [401, 403, 404].includes(error.status)
            ? { data: null }
            : {}),
          error: error instanceof Error ? error.message : "Unable to load.",
        };
        emit(value);
      }
    } finally {
      value.pending = undefined;
      if (value.dirty && value.listeners.size && entries.get(key) === value)
        void load(key, path, true);
    }
  })();
  return value.pending;
}
export async function loadMore(key: string, path: string) {
  const value = entry(key, path);
  if (!Array.isArray(value.snapshot.data)) return;
  const previous = value.snapshot.data;
  const rows = await api<{ id: string }[]>(
    path + (path.includes("?") ? "&" : "?") + "offset=" + previous.length,
  );
  if (entries.get(key) !== value) return;
  const current = value.snapshot.data as { id: string }[];
  const ids = new Set(current.map((r) => r.id));
  value.snapshot = {
    ...value.snapshot,
    data: [...current, ...rows.filter((r) => !ids.has(r.id))],
    hasMore: rows.length === 200,
  };
  emit(value);
}
export function clearPlatformCache() {
  for (const value of entries.values()) {
    value.controller?.abort();
    value.snapshot = EMPTY;
    emit(value);
  }
  entries.clear();
}
export function invalidate(paths?: string[]) {
  for (const value of entries.values()) {
    const path = value.path.split("?")[0];
    if (paths && !paths.some((p) => path === p || path.startsWith(p + "/")))
      continue;
    value.snapshot = { ...value.snapshot, updatedAt: 0 };
    if (value.pending) value.dirty = true;
    else if (value.listeners.size) void load(value.key, value.path, true);
  }
}
export function updateData<T>(path: string, change: (data: T) => T) {
  for (const value of entries.values()) {
    if (value.path !== path) continue;
    if (value.pending) value.dirty = true;
    if (value.snapshot.data === null) continue;
    value.snapshot = {
      ...value.snapshot,
      data: change(value.snapshot.data as T),
    };
    emit(value);
  }
}
export function receiveMessage(
  message: Message & { conversation_id: string },
  unread?: number,
) {
  updateData<Conversation>(
    "/conversations/" + message.conversation_id,
    (thread) => ({
      ...thread,
      messages: thread.messages?.some((m) => m.id === message.id)
        ? thread.messages
        : [...(thread.messages || []), message],
    }),
  );
  let missing = false;
  updateData<Conversation[]>("/conversations", (threads) => {
    const found = threads.find((t) => t.id === message.conversation_id);
    if (!found) {
      missing = true;
      return threads;
    }
    // Authoritative counts avoid double increments when an HTTP snapshot
    // already contains this message before its socket event arrives.
    return [
      {
        ...found,
        unread: unread ?? found.unread,
      },
      ...threads.filter((t) => t.id !== found.id),
    ];
  });
  if (missing) invalidate(["/conversations"]);
}
export function readConversation(
  id: string,
  readerId: string,
  at: string,
  userId: string,
) {
  updateData<Conversation>("/conversations/" + id, (thread) => ({
    ...thread,
    messages: thread.messages?.map((m) =>
      m.sender_id !== readerId && new Date(m.created_at) <= new Date(at)
        ? { ...m, read_at: at }
        : m,
    ),
  }));
  if (readerId === userId)
    updateData<Conversation[]>("/conversations", (rows) =>
      rows.map((r) => (r.id === id ? { ...r, unread: 0 } : r)),
    );
}
export function renameChat(id: string, title: string, title_status: string) {
  updateData<Chat[]>("/chats", (rows) =>
    rows.map((row) => (row.id === id ? { ...row, title, title_status } : row)),
  );
  updateData<Chat>("/chats/" + id, (row) => ({ ...row, title, title_status }));
}
