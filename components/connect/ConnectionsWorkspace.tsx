"use client";
import { useEffect, useState } from "react";
import { WorkspaceLink as Link } from "@/components/ui/WorkspaceLink";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Plus,
  Plug,
  RefreshCw,
  Unplug,
} from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import type { Connection, SetupStatus } from "@/lib/setup";
import { ProviderLogo } from "./ProviderLogo";
import { WorkspaceSkeleton } from "@/components/dashboard/WorkspaceLoading";
const SetupClient = dynamic(() => import("./SetupClient"), {
  loading: () => <WorkspaceSkeleton kind="setup" />,
});

export function ConnectionsWorkspace({
  initial,
  appUrl,
  attempt,
  add,
}: {
  initial: SetupStatus;
  appUrl: string;
  attempt?: string;
  add?: string;
}) {
  const { status, refreshStatus, navigationBusy, setNavigationBusy } =
    useWorkspace();
  const router = useRouter();
  const params = useSearchParams();
  const [confirmation, setConfirmation] = useState<Connection | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const showFlow = params.has("attempt") || params.has("add");
  useEffect(() => () => setNavigationBusy(false), [setNavigationBusy]);
  async function disconnect() {
    if (!confirmation || busy) return;
    setBusy(true);
    setNavigationBusy(true);
    setError("");
    try {
      const response = await fetch("/api/connections/" + confirmation.id, {
        method: "DELETE",
      });
      if (!response.ok)
        throw new Error("Could not disconnect this client. Try again.");
      await refreshStatus();
      setConfirmation(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not disconnect.");
    } finally {
      setBusy(false);
      setNavigationBusy(false);
    }
  }
  if (showFlow)
    return (
      <div className="cg-connections-flow">
        <div className="cg-flow-back" inert={navigationBusy}>
          <Link href="/connect" className="cg-nav-button">
            <ArrowLeft size={16} />
            All connections
          </Link>
        </div>
        <SetupClient
          // Internal history updates must not remount an in-progress task.
          // Only a new server navigation selects a different task instance.
          key={attempt || add}
          initial={attempt ? initial : { ...initial, run: null }}
          appUrl={appUrl}
          embedded
          onBusyChange={setNavigationBusy}
        />
      </div>
    );
  return (
    <div className="cg-connections-page">
      <div className="cg-connections-heading">
        <div>
          <h2>Your connected tools</h2>
          <p>Give the AI tools you use access to your saved context.</p>
        </div>
        <Link href="/connect?add=client" className="cg-nav-button">
          <Plus size={17} />
          Connect an AI
        </Link>
      </div>
      {error && (
        <p role="alert" className="cg-inline-error">
          {error}
        </p>
      )}
      {status.run &&
        ["waiting", "review", "failed"].includes(status.run.status) && (
          <div className="cg-import-notice">
            <div>
              <strong>
                {status.run.status === "review"
                  ? "Your context draft is ready"
                  : "An import is in progress"}
              </strong>
              <p>
                {status.run.status === "review"
                  ? "Review the notes before they join your saved context."
                  : "Continue where you left off. Your saved context stays in place."}
              </p>
            </div>
            <Link
              href={"/connect?attempt=" + status.run.id}
              className="cg-nav-button"
            >
              {status.run.status === "review"
                ? "Review notes"
                : "Resume import"}
              <ArrowUpRight size={16} />
            </Link>
          </div>
        )}
      <div className="cg-connections-list-heading">
        <h3>Clients</h3>
        <button
          className="cg-icon-button"
          aria-label="Refresh connections"
          disabled={refreshing}
          onClick={async () => {
            setRefreshing(true);
            setError("");
            try {
              await refreshStatus();
            } catch {
              setError("Connections could not refresh. Try again.");
            } finally {
              setRefreshing(false);
            }
          }}
        >
          <RefreshCw size={17} />
        </button>
      </div>
      {status.connections.length ? (
        <ul className="cg-connection-list">
          {status.connections.map((connection) => (
            <li key={connection.id} className="cg-connection-row">
              <div className="cg-connection-identity">
                <ProviderLogo
                  provider={
                    connection.provider === "claude" ||
                    connection.provider === "chatgpt"
                      ? connection.provider
                      : "other"
                  }
                  size={28}
                />
                <div>
                  <strong>{connection.client_name || "MCP client"}</strong>
                  <p>
                    {connection.last_seen
                      ? "Last activity " +
                        new Date(connection.last_seen).toLocaleString()
                      : "No observed activity"}
                  </p>
                </div>
              </div>
              <span
                className="cg-connection-state"
                data-revoked={!!connection.revoked_at}
              >
                {connection.revoked_at ? (
                  <Unplug size={15} />
                ) : (
                  <Check size={15} />
                )}
                {connection.revoked_at ? "Disconnected" : "Connected"}
              </span>
              {connection.revoked_at ? (
                <Link href="/connect?add=client" className="cg-nav-button">
                  Reconnect
                </Link>
              ) : (
                <button
                  className="cg-nav-button"
                  disabled={busy}
                  onClick={() => setConfirmation(connection)}
                >
                  Disconnect
                </button>
              )}
              {confirmation?.id === connection.id && (
                <div
                  className="cg-connection-confirm"
                  role="group"
                  aria-label="Confirm disconnect"
                >
                  <p>
                    Disconnect {connection.client_name}? Its access will be
                    revoked. Your saved context stays.
                  </p>
                  <div>
                    <button
                      className="cg-nav-button"
                      disabled={busy}
                      onClick={() => setConfirmation(null)}
                    >
                      Cancel
                    </button>
                    <button
                      className="cg-nav-button"
                      disabled={busy}
                      onClick={() => void disconnect()}
                    >
                      {busy ? "Disconnecting…" : "Confirm disconnect"}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="cg-connections-empty">
          <Plug size={32} strokeWidth={1.5} />
          <h3>Connect your first AI tool</h3>
          <p>Your saved context stays here, ready for the tools you choose.</p>
          <Link href="/connect?add=client" className="cg-nav-button">
            Connect an AI
            <ArrowUpRight size={16} />
          </Link>
        </div>
      )}
      <div className="cg-connections-footer">
        <div>
          <h3>Bring existing context</h3>
          <p>
            Import selected notes from an AI conversation, write your own, or
            paste a memory export. Review everything before saving.
          </p>
        </div>
        <button
          className="cg-nav-button"
          onClick={() => router.push("/connect?add=import")}
        >
          Import context
          <ArrowUpRight size={16} />
        </button>
      </div>
      <p className="cg-connections-disclosure">
        Client names are self-reported. Connected means authenticated activity
        has been observed; it does not indicate that a client is online.
      </p>
    </div>
  );
}
