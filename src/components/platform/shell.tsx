"use client";
/** Application chrome: sidebar layout for signed-in work, top navigation for visitors. */
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "./session";
import { ThemeToggle } from "./theme";
import { ConnectionStatus } from "./realtime";
import { Icon, Logo, type IconName } from "./icons";
import { Avatar, Button, Menu, useData, useToast } from "./ui";

type NavItem = { href: string; label: string; icon: IconName; badge?: "messages" | "notifications" | "hiring" };
type NavGroup = { label: string; items: NavItem[] };
type Counts = { unread: number; messages: number; hiring: number };

const ASSISTANT: NavItem = { href: "/ask", label: "AI assistant", icon: "sparkle" };
const ACCOUNT: NavGroup = {
  label: "Account",
  items: [
    { href: "/notifications", label: "Notifications", icon: "bell", badge: "notifications" },
    { href: "/profile", label: "Profile", icon: "user" },
    { href: "/settings", label: "Settings", icon: "settings" },
  ],
};
export const NAVIGATION: Record<string, NavGroup[]> = {
  user: [
    {
      label: "Workspace",
      items: [
        { href: "/dashboard", label: "Dashboard", icon: "home" },
        ASSISTANT,
        { href: "/wakeels", label: "Find Wakeels", icon: "search" },
        { href: "/workspaces", label: "My Wakeels", icon: "users" },
        { href: "/hiring", label: "Hiring requests", icon: "handshake", badge: "hiring" },
        { href: "/messages", label: "Messages", icon: "message", badge: "messages" },
      ],
    },
    {
      label: "Records",
      items: [
        { href: "/cases", label: "Cases", icon: "briefcase" },
        { href: "/agreements", label: "Agreements", icon: "scroll" },
        { href: "/documents", label: "Documents", icon: "folder" },
        { href: "/calendar", label: "Calendar", icon: "calendar" },
      ],
    },
    ACCOUNT,
  ],
  wakeel: [
    {
      label: "Practice",
      items: [
        { href: "/dashboard", label: "Dashboard", icon: "home" },
        { href: "/workspaces", label: "My clients", icon: "users" },
        { href: "/hiring", label: "Hiring requests", icon: "handshake", badge: "hiring" },
        { href: "/messages", label: "Messages", icon: "message", badge: "messages" },
        ASSISTANT,
      ],
    },
    {
      label: "Records",
      items: [
        { href: "/cases", label: "Cases", icon: "briefcase" },
        { href: "/agreements", label: "Agreements", icon: "scroll" },
        { href: "/documents", label: "Documents", icon: "folder" },
        { href: "/calendar", label: "Calendar", icon: "calendar" },
      ],
    },
    ACCOUNT,
  ],
  admin: [
    {
      label: "Platform",
      items: [
        { href: "/dashboard", label: "Dashboard", icon: "home" },
        { href: "/admin", label: "Administration", icon: "shield" },
        { href: "/admin/library", label: "Legal library", icon: "book" },
        ASSISTANT,
      ],
    },
    ACCOUNT,
  ],
};
/** Routes rendered without the sidebar even when signed in. */
const AUTH_ROUTES = ["/login", "/register", "/forgot-password", "/reset-password"];
const PUBLIC_ONLY = ["/"];
const DUAL = ["/ask", "/wakeels", "/agreements/invite"];
const starts = (path: string, list: string[]) =>
  list.some((item) => path === item || path.startsWith(item + "/"));

function isCurrent(path: string, href: string) {
  // The legal library lives under /admin but has its own navigation entry.
  if (href === "/admin" && isCurrent(path, "/admin/library")) return false;
  return path === href || path.startsWith(href + "/");
}

function Sidebar({ onNavigate }: { onNavigate: () => void }) {
  const { user, logout } = useSession();
  const path = usePathname();
  const toast = useToast();
  const counts = useData<Counts>(user ? "/notifications/count" : null);
  const groups = user ? NAVIGATION[user.role] : [];
  const badge = (item: NavItem) =>
    item.badge === "messages"
      ? counts.data?.messages
      : item.badge === "notifications"
        ? counts.data?.unread
        : item.badge === "hiring"
          ? counts.data?.hiring
          : 0;
  return (
    <aside className="lm-sidebar" id="app-navigation" aria-label="Main navigation">
      <div className="lm-sidebar-brand">
        <Link className="lm-brand" href="/dashboard" onClick={onNavigate}>
          <Logo />
        </Link>
      </div>
      <nav className="lm-sidebar-nav">
        {groups.map((group) => (
          <div key={group.label} role="group" aria-label={group.label}>
            <div className="lm-nav-label">{group.label}</div>
            {group.items.map((item) => {
              const count = badge(item) || 0;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="lm-nav-item"
                  aria-current={isCurrent(path, item.href) ? "page" : undefined}
                  onClick={onNavigate}
                >
                  <Icon name={item.icon} />
                  <span>{item.label}</span>
                  {count > 0 && (
                    <span className="lm-count" aria-label={count + " new"}>
                      {count > 99 ? "99+" : count}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
        {!user &&
          [0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} className="lm-skeleton" style={{ height: 30, margin: "4px 0" }} />
          ))}
      </nav>
      {user && (
        <div className="lm-sidebar-foot">
          <Menu
            label="Account menu"
            align="up"
            trigger={
              <span className="lm-account">
                <Avatar name={user.name} />
                <div>
                  <strong>{user.name}</strong>
                  <small>{user.role === "user" ? "Client" : user.role}</small>
                </div>
                <Icon name="more" size={16} />
              </span>
            }
          >
            <div className="lm-menu-head">
              <strong>{user.name}</strong>
              {user.email}
            </div>
            <div className="lm-menu-sep" />
            <Link className="lm-menu-item" role="menuitem" href="/profile" onClick={onNavigate}>
              <Icon name="user" size={16} /> Profile
            </Link>
            <Link className="lm-menu-item" role="menuitem" href="/settings" onClick={onNavigate}>
              <Icon name="settings" size={16} /> Settings
            </Link>
            <div className="lm-menu-sep" />
            <button
              className="lm-menu-item danger"
              role="menuitem"
              onClick={() => void logout().catch((error) => toast.error(error, "You could not be signed out. Please try again."))}
            >
              <Icon name="logout" size={16} /> Log out
            </button>
          </Menu>
        </div>
      )}
    </aside>
  );
}

function AppShell({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const [open, setOpen] = useState(false);
  const counts = useData<Counts>(user ? "/notifications/count" : null);
  // The drawer closes when a link is chosen (onNavigate) and on Escape.
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);
  return (
    <div className="lm-root lm-app" data-nav={open ? "open" : "closed"}>
      <Sidebar onNavigate={() => setOpen(false)} />
      <button className="lm-scrim" aria-label="Close navigation" tabIndex={open ? 0 : -1} onClick={() => setOpen(false)} />
      <div className="lm-content">
        <header className="lm-topbar">
          <button
            className="lm-icon-button lm-menu-button"
            aria-label="Open navigation"
            aria-expanded={open}
            aria-controls="app-navigation"
            onClick={() => setOpen(true)}
          >
            <Icon name="menu" size={20} />
          </button>
          <Link className="lm-brand" href="/dashboard">
            <Logo size={24} />
          </Link>
          <span className="lm-topbar-spacer" />
          <ConnectionStatus />
          <Link className="lm-icon-button" href="/notifications" aria-label="Notifications" title="Notifications">
            <Icon name="bell" size={19} />
            {counts.data?.unread ? (
              <span className="lm-count">{counts.data.unread > 9 ? "9+" : counts.data.unread}</span>
            ) : null}
          </Link>
          <ThemeToggle />
        </header>
        <div className="lm-main">{children}</div>
      </div>
    </div>
  );
}

function PublicShell({ children, pending }: { children: ReactNode; pending: boolean }) {
  const { user } = useSession();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <div className={"lm-root lm-public" + (pending ? " pending" : "")}>
      <header className="lm-public-header" data-open={open}>
        <Link className="lm-brand" href="/">
          <Logo />
        </Link>
        <nav className="lm-public-nav" id="public-navigation" aria-label="Main navigation" onClick={() => setOpen(false)}>
          <Link href="/ask" aria-current={isCurrent(path, "/ask") ? "page" : undefined}>
            AI assistant
          </Link>
          <Link href="/wakeels" aria-current={isCurrent(path, "/wakeels") ? "page" : undefined}>
            Find a Wakeel
          </Link>
          <Link href="/#how-it-works">How it works</Link>
        </nav>
        <div className="lm-public-actions">
          <ThemeToggle />
          {user ? (
            <Button href="/dashboard" size="small" iconRight="arrowRight">
              Dashboard
            </Button>
          ) : (
            <>
              <Button href="/login" variant="ghost" size="small" className="lm-hide-mobile">
                Log in
              </Button>
              <Button href="/register" size="small">
                Get started
              </Button>
            </>
          )}
          <button
            className="lm-icon-button lm-public-menu"
            aria-label="Menu"
            aria-expanded={open}
            aria-controls="public-navigation"
            onClick={() => setOpen(!open)}
          >
            <Icon name={open ? "x" : "menu"} size={20} />
          </button>
        </div>
      </header>
      {children}
    </div>
  );
}

/** Chooses the chrome for the current route and session. */
export function Chrome({ children }: { children: ReactNode }) {
  const { user, loading } = useSession();
  const path = usePathname();
  // Retained corpus tools bring their own page frame.
  if (path === "/inspect" || path.startsWith("/admin/ingest")) return <>{children}</>;
  if (starts(path, AUTH_ROUTES)) return <div className="lm-root">{children}</div>;
  const dual = starts(path, DUAL);
  if (PUBLIC_ONLY.includes(path) || (dual && !user))
    return <PublicShell pending={dual && loading}>{children}</PublicShell>;
  return <AppShell>{children}</AppShell>;
}
