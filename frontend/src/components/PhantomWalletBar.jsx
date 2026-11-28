import { useState, useEffect, useCallback } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import bs58 from "bs58";
import toast from "react-hot-toast";
import {
  Wallet,
  Link2,
  Unlink,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  Copy,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { api, useAuthStore } from "../store/authStore";
import {
  SOLANA_CLUSTER,
  fetchWalletBalances,
  getExplorerAddressUrl,
  getT2TMintPubkey,
  shortenAddress,
} from "../utils/solanaClient";

const PhantomWalletBar = ({ refreshTrigger = 0, mintAddress = null, onWalletLinked = null }) => {
  const { connection } = useConnection();
  const {
    publicKey,
    connected,
    connecting,
    wallet,
    wallets,
    select,
    connect,
    disconnect,
    signMessage,
  } = useWallet();
  const { setVisible } = useWalletModal();
  const { user, setUserWallet } = useAuthStore();

  const [balances, setBalances] = useState({ solBalance: 0, tokenBalance: 0, ataAddress: null });
  const [loadingBal, setLoadingBal] = useState(false);
  const [linking, setLinking] = useState(false);

  const connectedAddress = publicKey?.toBase58() || null;
  const isLinked = Boolean(connectedAddress && user?.walletAddress === connectedAddress);

  const loadBalances = useCallback(async () => {
    if (!publicKey) return;
    try {
      const res = await fetchWalletBalances(connection, publicKey, mintAddress);
      setBalances(res);
    } catch {
      // Keep previous balances if RPC temporarily fails
    }
  }, [connection, publicKey, mintAddress]);

  const handleManualRefresh = async () => {
    setLoadingBal(true);
    await loadBalances();
    setLoadingBal(false);
  };

  useEffect(() => {
    let active = true;
    if (!publicKey) return undefined;
    fetchWalletBalances(connection, publicKey, mintAddress)
      .then((res) => {
        if (active) setBalances(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [connection, publicKey, mintAddress, refreshTrigger]);

  const handleConnectPhantom = async () => {
    try {
      const phantomEntry = wallets.find(
        (w) => w.adapter.name.toLowerCase().includes("phantom")
      );
      if (phantomEntry && (phantomEntry.readyState === "Installed" || phantomEntry.readyState === "Loadable")) {
        select(phantomEntry.adapter.name);
        // WalletProvider connects asynchronously after select, or open modal if no provider detected
        setTimeout(async () => {
          try {
            await connect();
          } catch {
            // If direct connect isn't ready yet, fall back to modal
            setVisible(true);
          }
        }, 50);
      } else {
        setVisible(true);
      }
    } catch (err) {
      toast.error(err?.message || "Could not open wallet selector");
      setVisible(true);
    }
  };

  const handleVerifyAndLink = async () => {
    if (!connectedAddress) return;
    if (!signMessage) {
      toast.error("Your connected wallet does not support message signing.");
      return;
    }

    setLinking(true);
    try {
      const challengeRes = await api.post("/wallet/challenge", {
        walletAddress: connectedAddress,
      });
      const messageBytes = new TextEncoder().encode(challengeRes.data.message);
      const sigBytes = await signMessage(messageBytes);
      const signature = bs58.encode(sigBytes);

      const linkRes = await api.post("/wallet/link", {
        walletAddress: connectedAddress,
        signature,
      });

      setUserWallet(linkRes.data.walletAddress, linkRes.data.walletVerifiedAt);
      toast.success(linkRes.data.message || "Phantom wallet linked!");
      loadBalances();
      if (onWalletLinked) onWalletLinked(linkRes.data.walletAddress);
    } catch (err) {
      const msg = err?.message || err?.response?.data?.message || "Wallet verification cancelled";
      toast.error(msg.includes("rejected") ? "Signature cancelled in Phantom" : msg);
    } finally {
      setLinking(false);
    }
  };

  const handleUnlink = async () => {
    try {
      await api.delete("/wallet/link");
      setUserWallet(null, null);
      toast.success("Wallet unlinked from T2T account");
    } catch {
      toast.error("Could not unlink wallet");
    }
  };

  const handleCopy = async () => {
    if (!connectedAddress) return;
    await navigator.clipboard?.writeText(connectedAddress).catch(() => {});
    toast.success("Wallet address copied");
  };

  const resolvedMint = mintAddress || getT2TMintPubkey().toBase58();

  return (
    <div
      className="grid-card"
      style={{
        gridColumn: "1 / -1",
        padding: "20px 24px",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "16px",
        border: isLinked ? "1px solid var(--green-100)" : "1px solid var(--glass-border)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
        <div
          style={{
            width: "44px",
            height: "44px",
            borderRadius: "14px",
            background: "linear-gradient(135deg, var(--green-50), var(--glass-strong))",
            border: "1px solid var(--green-100)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "var(--green-700)",
            flexShrink: 0,
          }}
        >
          <Wallet size={22} />
        </div>

        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h3 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 800, textTransform: "none", letterSpacing: 0, color: "var(--text-primary)" }}>
              {connected ? `${wallet?.adapter?.name || "Phantom"} Connected` : "Solana Wallet (Phantom)"}
            </h3>
            <span className="status-chip ok" style={{ fontSize: "0.62rem" }}>
              SOLANA {SOLANA_CLUSTER.toUpperCase()}
            </span>
            {isLinked && (
              <span className="status-chip ok" style={{ fontSize: "0.62rem", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <CheckCircle2 size={11} /> LINKED TO T2T
              </span>
            )}
          </div>

          {connected ? (
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "6px", flexWrap: "wrap", fontSize: "0.8rem", color: "var(--text-secondary)" }}>
              <code style={{ background: "var(--bg)", padding: "3px 8px", borderRadius: "6px", fontWeight: 700, color: "var(--text-primary)" }}>
                {shortenAddress(connectedAddress, 6)}
              </code>
              <button
                type="button"
                onClick={handleCopy}
                title="Copy address"
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", display: "inline-flex", alignItems: "center", gap: "3px", fontSize: "0.75rem" }}
              >
                <Copy size={12} /> Copy
              </button>
              <a
                href={getExplorerAddressUrl(connectedAddress)}
                target="_blank"
                rel="noreferrer"
                style={{ color: "var(--green-700)", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: "3px", textDecoration: "none", fontSize: "0.75rem" }}
              >
                Explorer <ExternalLink size={11} />
              </a>
              <span style={{ color: "var(--border-strong)" }}>|</span>
              <span>
                CODA/T2T Balance:{" "}
                <strong style={{ color: "var(--green-700)" }}>
                  {balances.tokenBalance.toLocaleString(undefined, { maximumFractionDigits: 4 })} T2T
                </strong>
              </span>
              <span style={{ color: "var(--border-strong)" }}>·</span>
              <span>{balances.solBalance.toFixed(4)} SOL</span>
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={loadingBal}
                title="Refresh on-chain balance"
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", display: "inline-flex", alignItems: "center" }}
              >
                <RefreshCw size={12} style={{ animation: loadingBal ? "spin 1s linear infinite" : "none" }} />
              </button>
            </div>
          ) : (
            <p style={{ margin: "4px 0 0", fontSize: "0.8rem", color: "var(--text-secondary)" }}>
              Connect Phantom on Solana {SOLANA_CLUSTER} to receive T2T (CODA) SPL rewards directly when scanning QR codes.
              {user?.walletAddress ? ` (Previously linked: ${shortenAddress(user.walletAddress)})` : ""}
            </p>
          )}
          <p style={{ margin: "4px 0 0", fontSize: "0.7rem", color: "var(--text-muted)" }}>
            SPL Mint:{" "}
            <a href={getExplorerAddressUrl(resolvedMint)} target="_blank" rel="noreferrer" style={{ color: "var(--text-secondary)" }}>
              {shortenAddress(resolvedMint, 6)}
            </a>
          </p>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
        {!connected ? (
          <>
            <button
              type="button"
              onClick={handleConnectPhantom}
              disabled={connecting}
              className="btn-primary-green"
              style={{ padding: "10px 18px", fontSize: "0.84rem" }}
            >
              <Wallet size={15} /> {connecting ? "Connecting..." : "Connect Phantom"}
            </button>
            <button
              type="button"
              onClick={() => setVisible(true)}
              className="table-action-btn"
              style={{ padding: "10px 14px" }}
            >
              Other Wallets
            </button>
          </>
        ) : (
          <>
            {!isLinked ? (
              <button
                type="button"
                onClick={handleVerifyAndLink}
                disabled={linking}
                className="btn-primary-green"
                style={{ padding: "9px 16px", fontSize: "0.82rem" }}
              >
                <ShieldCheck size={15} /> {linking ? "Sign in Phantom..." : "Verify & Link Wallet"}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleUnlink}
                className="table-action-btn"
                style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}
              >
                <Unlink size={12} /> Unlink
              </button>
            )}
            <button
              type="button"
              onClick={() => setVisible(true)}
              className="table-action-btn"
              style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}
            >
              <Link2 size={12} /> Switch
            </button>
            <button
              type="button"
              onClick={disconnect}
              className="table-action-btn"
              style={{ borderColor: "#fecaca", background: "var(--red-50)", color: "#b91c1c", display: "inline-flex", alignItems: "center", gap: "5px" }}
            >
              <LogOut size={12} /> Disconnect
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default PhantomWalletBar;

