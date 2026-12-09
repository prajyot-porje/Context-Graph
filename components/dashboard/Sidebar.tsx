"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { WorkspaceLink as Link } from "@/components/ui/WorkspaceLink";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  Circle,
  Folder,
  GitFork,
  Import,
  LogOut,
  Network,
  NotebookText,
  Plug,
  Settings,
  X,
} from "lucide-react";
import { useSession, signOut } from "@/lib/auth-client";
import { useGraph } from "@/components/providers/GraphProvider";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { Skeleton } from "@/components/ui/Skeleton";
import type { ContextNode } from "@/types";

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = useSession();
  const { nodes, isLoading, error, selectedNodeId, setSelectedNodeId } =
    useGraph();
  const {
    status,
    activeView,
    setActiveView,
    mobileOpen,
    setMobileOpen,
    collapsedScopes,
    toggleScope,
    setNoteId,
  } = useWorkspace();
  const [treeOpen, setTreeOpen] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);
  const sidebar = useRef<HTMLElement>(null);
  const profile = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!profileOpen) return;
    const close = (event: MouseEvent) => {
      if (!profile.current?.contains(event.target as Node))
        setProfileOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setProfileOpen(false);
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", key);
    };
  }, [profileOpen]);
  useEffect(() => {
    if (!mobileOpen) return;
    previousFocus.current = document.activeElement as HTMLElement;
    sidebar.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileOpen(false);
      }
      if (event.key === "Tab") {
        const items = sidebar.current?.querySelectorAll<HTMLElement>(
          "a[href], button:not([disabled])",
        );
        if (!items?.length) return;
        if (event.shiftKey && document.activeElement === items[0]) {
          event.preventDefault();
          items[items.length - 1].focus();
        } else if (
          !event.shiftKey &&
          document.activeElement === items[items.length - 1]
        ) {
          event.preventDefault();
          items[0].focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      previousFocus.current?.focus();
    };
  }, [mobileOpen, setMobileOpen]);
  const view = activeView;
  const navigation = [
    {
      href: "/dashboard?view=graph",
      label: "Graph",
      Icon: Network,
      active: pathname === "/dashboard" && view !== "notes",
    },
    {
      href: "/dashboard?view=notes",
      label: "Notes",
      Icon: NotebookText,
      active: pathname === "/dashboard" && view === "notes",
    },
    {
      href: "/connect",
      label: "Connections",
      Icon: Plug,
      active: pathname === "/connect",
    },
  ];
  const chooseScope = (node: ContextNode) => {
    setNoteId(null);
    setSelectedNodeId(node.id);
    setMobileOpen(false);
    if (pathname !== "/dashboard") router.push("/dashboard?view=graph");
  };
  const renderScope = (
    node: ContextNode,
    depth = 0,
    ancestors = new Set<string>(),
  ): ReactNode => {
    if (ancestors.has(node.scope)) return null;
    const children = nodes.filter((n) => n.parent_scope === node.scope);
    const nextAncestors = new Set(ancestors).add(node.scope);
    const collapsed = collapsedScopes.has(node.id);
    return (
      <li key={node.id}>
        <div
          className="cg-scope-row"
          style={{
            paddingInlineStart:
              "calc(var(--space-2) + " +
              Math.min(depth, 4) +
              " * var(--space-3))",
          }}
        >
          {children.length > 0 ? (
            <button
              className="cg-scope-expander"
              aria-label={(collapsed ? "Expand " : "Collapse ") + node.title}
              aria-expanded={!collapsed}
              onClick={() => toggleScope(node.id)}
            >
              {collapsed ? (
                <ChevronRight size={14} />
              ) : (
                <ChevronDown size={14} />
              )}
            </button>
          ) : (
            <span className="cg-scope-spacer" />
          )}
          <button
            className="cg-scope-item"
            aria-pressed={selectedNodeId === node.id}
            onClick={() => chooseScope(node)}
            title={node.title}
          >
            {children.length ? <Folder size={16} /> : <Circle size={12} />}
            <span>{node.title}</span>
          </button>
        </div>
        {children.length > 0 && !collapsed && (
          <ul>
            {children.map((child) =>
              renderScope(child, depth + 1, nextAncestors),
            )}
          </ul>
        )}
      </li>
    );
  };
  const roots = nodes.filter(
    (node) =>
      !node.parent_scope || !nodes.some((n) => n.scope === node.parent_scope),
  );
  const run = status.run;
  const resume = run && ["waiting", "review", "failed"].includes(run.status);
  return (
    <>
      {mobileOpen && (
        <button
          className="cg-navigation-backdrop"
          tabIndex={-1}
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        ref={sidebar}
        id="context-sidebar"
        className="cg-sidebar cg-app-sidebar"
        data-open={mobileOpen}
        aria-label="Application navigation"
      >
        <div className="cg-sidebar-profile" ref={profile}>
          <button
            className="cg-profile-button"
            onClick={() => setProfileOpen(!profileOpen)}
            aria-expanded={profileOpen}
            aria-label="Account menu"
          >
            <UserAvatar
              name={session?.user.name}
              image={session?.user.image}
              size={36}
            />
            <span>
              <strong>{session?.user.name || "Your account"}</strong>
              <small>Personal context</small>
            </span>
            <ChevronDown size={16} />
          </button>
          <button
            className="cg-icon-button cg-sidebar-close"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          >
            <X size={18} />
          </button>
          {profileOpen && (
            <div className="cg-profile-menu">
              <Link
                href="/settings#account"
                onClick={() => setProfileOpen(false)}
              >
                <Settings size={16} />
                Account settings
              </Link>
              <button
                onClick={async () => {
                  await signOut();
                  router.replace("/login");
                  router.refresh();
                }}
              >
                <LogOut size={16} />
                Sign out
              </button>
            </div>
          )}
        </div>
        <nav className="cg-workspace-nav" aria-label="Workspace">
          {navigation.map(({ href, label, Icon, active }) => (
            <Link
              key={label}
              loadingLabel={label}
              prefetch={href === "/connect" ? true : undefined}
              href={href}
              aria-current={active ? "page" : undefined}
              onClick={(event) => {
                setMobileOpen(false);
                if (
                  href.startsWith("/dashboard?") &&
                  !event.metaKey &&
                  !event.ctrlKey &&
                  !event.shiftKey &&
                  !event.altKey
                )
                  setActiveView(
                    href.includes("view=notes") ? "notes" : "graph",
                  );
                if (
                  pathname === "/dashboard" &&
                  href.startsWith("/dashboard?") &&
                  !event.metaKey &&
                  !event.ctrlKey &&
                  !event.shiftKey &&
                  !event.altKey
                ) {
                  event.preventDefault();
                  window.history.pushState(null, "", href);
                }
              }}
            >
              <Icon size={19} />
              <span>{label}</span>
              {label === "Connections" &&
                status.connections.some((c) => !c.revoked_at) && (
                  <span className="cg-nav-count">
                    {status.connections.filter((c) => !c.revoked_at).length}
                  </span>
                )}
            </Link>
          ))}
          <Link
            href={resume ? "/connect?attempt=" + run.id : "/connect?add=import"}
            onClick={() => setMobileOpen(false)}
          >
            <Import size={19} />
            <span>
              {resume
                ? run.status === "review"
                  ? "Resume review"
                  : "Resume import"
                : "Import context"}
            </span>
            {run?.status === "review" && <span className="cg-status-dot" />}
          </Link>
        </nav>
        <div className="cg-sidebar-scopes">
          <button
            className="cg-scope-heading"
            aria-expanded={treeOpen}
            onClick={() => setTreeOpen(!treeOpen)}
          >
            <GitFork size={16} />
            <span>Your context</span>
            {treeOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
          </button>
          {treeOpen && (
            <div className="cg-tree-scroll">
              {isLoading ? (
                <div
                  className="cg-sidebar-hint cg-tree-skeleton"
                  role="status"
                  aria-label="Loading context scopes"
                >
                  <span className="sr-only">Loading context…</span>
                  <Skeleton height={16} width="80%" />
                  <Skeleton height={16} width="65%" />
                  <Skeleton height={16} width="72%" />
                </div>
              ) : error && !nodes.length ? (
                <p className="cg-sidebar-hint">
                  Context could not load. Use Refresh to retry.
                </p>
              ) : !nodes.length ? (
                <p className="cg-sidebar-hint">
                  Your saved context will appear here.
                </p>
              ) : (
                <ul aria-label="Context scopes">
                  {roots.map((node) => renderScope(node))}
                </ul>
              )}
            </div>
          )}
        </div>
        <div className="cg-sidebar-bottom">
          <Link className="cg-capture-status" href="/settings#capture">
            <span
              className="cg-status-dot"
              data-paused={!status.captureEnabled}
            />
            <span>
              Capture {status.captureEnabled ? "enabled" : "paused"}
              <small>
                {status.failedCount
                  ? status.failedCount + " notes need retry"
                  : status.pendingCount
                    ? status.pendingCount + " notes waiting"
                    : "Manage capture preferences"}
              </small>
            </span>
            <ChevronRight size={15} />
          </Link>
          <div className="cg-sidebar-utilities">
            <Link href="/settings" loadingLabel="Settings">
              <Settings size={18} />
              Settings
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </aside>
    </>
  );
}
