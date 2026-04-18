// pages/index.js
import { useState, useEffect, useRef, useCallback } from "react";

// ── Token data ─────────────────────────────────────────────────────────────────
const KNOWN_TOKENS = {
  USDT: { address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6 },
  USDC: { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 },
  DAI:  { address: "0x6B175474E89094C44Da98b954EedeAC495271d0F", decimals: 18 },
  WETH: { address: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", decimals: 18 },
  WBTC: { address: "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599", decimals: 8 },
  SHIB: { address: "0x95aD61b0a150d79219dCF64E1E6Cc01f0B64C4cE", decimals: 18 },
  PEPE: { address: "0x6982508145454ce325ddbe47a25d4ec3d2311933", decimals: 18 },
  APE:  { address: "0x4d224452801aCed8B2F0aebE155379bb5D594381", decimals: 18 },
};

// ── API helpers ────────────────────────────────────────────────────────────────
const api = async (endpoint, body) => {
  const r = await fetch(`/api/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return r.json();
};

// ── Main component ─────────────────────────────────────────────────────────────
export default function Home() {
  const [tab, setTab] = useState("send");

  // Settings
  const [privateKey, setPrivateKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [gasDivisor, setGasDivisor] = useState(1.8);
  const [enableRebroadcast, setEnableRebroadcast] = useState(true);
  const [rebroadcastInterval, setRebroadcastInterval] = useState(30);
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Wallet info
  const [walletAddress, setWalletAddress] = useState("");
  const [balance, setBalance] = useState("--");
  const [currentNonce, setCurrentNonce] = useState(null);
  const [baseFee, setBaseFee] = useState("--");

  // Send form
  const [selectedToken, setSelectedToken] = useState("USDT");
  const [tokenAddress, setTokenAddress] = useState(KNOWN_TOKENS.USDT.address);
  const [tokenDecimals, setTokenDecimals] = useState(KNOWN_TOKENS.USDT.decimals);
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [autoNonce, setAutoNonce] = useState(true);
  const [manualNonce, setManualNonce] = useState(0);
  const [isSending, setIsSending] = useState(false);

  // Rebroadcast state
  const [signedTx, setSignedTx] = useState(null);
  const [activeTxHash, setActiveTxHash] = useState(null);
  const rebroadcastRef = useRef(null);
  const rebroadcastCount = useRef(0);

  // Pending
  const [pendingNonces, setPendingNonces] = useState([]);
  const [selectedNonce, setSelectedNonce] = useState(null);
  const [isFetchingPending, setIsFetchingPending] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  // Console log
  const [logs, setLogs] = useState([]);
  const consoleRef = useRef(null);

  // Stored settings key (sessionStorage — never localStorage for keys)
  const SESSION_KEY = "ethtx_session";

  // ── Logging ──────────────────────────────────────────────────────────────────
  const log = useCallback((tag, msg, type = "info") => {
    const ts = new Date().toLocaleTimeString("en-US", { hour12: false });
    setLogs((prev) => [...prev.slice(-199), { ts, tag, msg, type, id: Date.now() + Math.random() }]);
  }, []);

  useEffect(() => {
    if (consoleRef.current) {
      consoleRef.current.scrollTop = consoleRef.current.scrollHeight;
    }
  }, [logs]);

  // ── Load session settings on mount ───────────────────────────────────────────
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_KEY);
      if (saved) {
        const s = JSON.parse(saved);
        if (s.privateKey) setPrivateKey(s.privateKey);
        if (s.gasDivisor) setGasDivisor(s.gasDivisor);
        if (s.enableRebroadcast !== undefined) setEnableRebroadcast(s.enableRebroadcast);
        if (s.rebroadcastInterval) setRebroadcastInterval(s.rebroadcastInterval);
        log("SYS", "Session settings restored");
      }
    } catch {}
    log("SYS", "ETH TX MANAGER ONLINE // MAINNET");
    log("SYS", "Private key is processed server-side only, never stored permanently");
  }, []);

  // ── Auto balance refresh ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!privateKey) return;
    fetchBalance();
    const timer = setInterval(fetchBalance, 15000);
    return () => clearInterval(timer);
  }, [privateKey]);

  // ── Token selection ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (selectedToken !== "Custom") {
      setTokenAddress(KNOWN_TOKENS[selectedToken].address);
      setTokenDecimals(KNOWN_TOKENS[selectedToken].decimals);
    }
  }, [selectedToken]);

  // ── API calls ─────────────────────────────────────────────────────────────────
  async function fetchBalance() {
    if (!privateKey) return;
    const data = await api("balance", { privateKey });
    if (data.error) { log("ERR", data.error, "error"); return; }
    setBalance(data.balance);
    setWalletAddress(data.address);
    setCurrentNonce(data.nonce);
    setBaseFee(data.baseFeeGwei);
  }

  function saveSettings() {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({
        privateKey, gasDivisor, enableRebroadcast, rebroadcastInterval,
      }));
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 2000);
      log("SYS", "Settings saved to session (cleared when tab closes)");
      if (privateKey) fetchBalance();
    } catch (e) {
      log("ERR", "Could not save settings: " + e.message, "error");
    }
  }

  function stopRebroadcast() {
    if (rebroadcastRef.current) {
      clearInterval(rebroadcastRef.current);
      rebroadcastRef.current = null;
    }
    rebroadcastCount.current = 0;
    setSignedTx(null);
    setActiveTxHash(null);
    setIsSending(false);
    log("SYS", "Rebroadcast stopped");
  }

  async function sendTransaction() {
    if (!privateKey) { log("ERR", "No private key — go to SETTINGS tab", "error"); setTab("settings"); return; }
    if (!recipient || !recipient.startsWith("0x") || recipient.length !== 42) {
      log("ERR", "Invalid recipient address (must be 0x + 40 hex chars)", "error"); return;
    }
    if (!amount || parseFloat(amount) <= 0) {
      log("ERR", "Amount must be greater than 0", "error"); return;
    }
    if (!tokenAddress || !tokenAddress.startsWith("0x") || tokenAddress.length !== 42) {
      log("ERR", "Invalid token contract address", "error"); return;
    }

    setIsSending(true);
    log("TX", `Broadcasting ${amount} ${selectedToken} → ${recipient.slice(0, 10)}...`);

    const payload = {
      privateKey,
      tokenAddress,
      recipient,
      amount: parseFloat(amount),
      decimals: tokenDecimals,
      gasDivisor: parseFloat(gasDivisor),
      customNonce: autoNonce ? null : parseInt(manualNonce),
    };

    const data = await api("send", payload);

    if (data.error) {
      log("ERR", data.error, "error");
      setIsSending(false);
      return;
    }

    log("OK", `TX SENT >> ${data.etherscanUrl}`, "success");
    setActiveTxHash(data.txHash);

    if (enableRebroadcast && data.signedTx) {
      setSignedTx(data.signedTx);
      rebroadcastCount.current = 0;
      log("TX", `Auto-rebroadcast every ${rebroadcastInterval}s (max 50 attempts)`);

      rebroadcastRef.current = setInterval(async () => {
        if (rebroadcastCount.current >= 50) { stopRebroadcast(); return; }
        rebroadcastCount.current++;

        const rb = await api("rebroadcast", { signedTx: data.signedTx });

        if (rb.status === "already_known") {
          log("OK", "TX CONFIRMED — stopping rebroadcast", "success");
          stopRebroadcast();
        } else if (rb.error) {
          log("RB", `#${rebroadcastCount.current} error: ${rb.error}`, "warn");
        } else {
          log("RB", `#${rebroadcastCount.current} rebroadcast OK | ${data.txHash.slice(0, 18)}...`);
        }
      }, rebroadcastInterval * 1000);
    } else {
      setIsSending(false);
    }

    // refresh balance and pending
    setTimeout(fetchBalance, 3000);
  }

  async function fetchPending() {
    if (!privateKey) { log("ERR", "Set private key first", "error"); return; }
    setIsFetchingPending(true);
    log("MEM", "Scanning mempool for pending nonces...");
    const data = await api("pending", { privateKey });
    setIsFetchingPending(false);
    if (data.error) { log("ERR", data.error, "error"); return; }
    setPendingNonces(data.pendingNonces);
    if (data.pendingNonces.length === 0) {
      log("OK", "No pending transactions found", "success");
    } else {
      log("MEM", `Found ${data.pendingNonces.length} pending nonce(s): ${data.pendingNonces.join(", ")}`);
    }
  }

  async function cancelPending() {
    if (!privateKey || selectedNonce === null) return;
    setIsCancelling(true);
    log("CNCL", `Cancelling nonce ${selectedNonce} (0-ETH self-send at 2x gas)...`);
    const data = await api("cancel", { privateKey, nonce: selectedNonce });
    setIsCancelling(false);
    if (data.error) { log("ERR", data.error, "error"); return; }
    log("OK", `Cancel TX >> ${data.etherscanUrl}`, "success");
    setTimeout(fetchPending, 3000);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────────
  const logColor = (type) => {
    if (type === "error") return "#ff003c";
    if (type === "success") return "#00ff41";
    if (type === "warn") return "#ffb300";
    return "#00cc33";
  };

  const tagColor = (tag) => {
    if (tag === "ERR") return "#ff003c";
    if (tag === "OK") return "#00ff41";
    if (tag === "RB") return "#00ccff";
    if (tag === "CNCL") return "#ffb300";
    return "#005c18";
  };

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Share+Tech+Mono&family=Orbitron:wght@400;700;900&display=swap');

        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

        :root {
          --g: #00ff41;
          --g2: #00cc33;
          --g3: #005c18;
          --g4: #003010;
          --bg: #000000;
          --bg2: #030a03;
          --bg3: #050f05;
          --panel: #060d06;
          --border: #00ff41;
          --border-dim: #004d14;
          --red: #ff003c;
          --amber: #ffb300;
          --cyan: #00ccff;
          --text: #00cc33;
          --text-dim: #005c18;
          --font-mono: 'Share Tech Mono', 'Courier New', monospace;
          --font-head: 'Orbitron', monospace;
        }

        html, body { background: var(--bg); color: var(--g); font-family: var(--font-mono); min-height: 100vh; }

        /* Scanline overlay */
        body::before {
          content: '';
          position: fixed; top: 0; left: 0; right: 0; bottom: 0;
          background: repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,255,65,0.015) 2px, rgba(0,255,65,0.015) 4px);
          pointer-events: none; z-index: 9999;
        }

        /* Subtle green glow at top */
        body::after {
          content: '';
          position: fixed; top: 0; left: 0; right: 0; height: 1px;
          background: var(--g); box-shadow: 0 0 20px 4px rgba(0,255,65,0.4);
          pointer-events: none; z-index: 9999;
        }

        .app { display: flex; flex-direction: column; min-height: 100vh; max-width: 1200px; margin: 0 auto; padding: 0 12px 12px; }

        /* Title bar */
        .titlebar {
          display: flex; align-items: center; justify-content: space-between;
          padding: 10px 4px; border-bottom: 1px solid var(--border-dim);
          margin-bottom: 12px; flex-shrink: 0;
        }
        .titlebar-left { display: flex; align-items: center; gap: 14px; }
        .titlebar-logo {
          font-family: var(--font-head); font-size: 13px; font-weight: 900;
          color: var(--g); letter-spacing: 3px;
          text-shadow: 0 0 12px rgba(0,255,65,0.5);
        }
        .titlebar-badge {
          font-size: 10px; color: var(--text-dim); letter-spacing: 2px;
          border: 1px solid var(--border-dim); padding: 2px 8px;
        }
        .titlebar-right { display: flex; align-items: center; gap: 24px; font-size: 11px; color: var(--text-dim); }
        .balance-display { color: var(--g); }
        .balance-val { color: var(--g); font-size: 12px; }
        .addr-display { color: var(--text-dim); font-size: 10px; }

        /* Tabs */
        .tabs { display: flex; gap: 2px; margin-bottom: 10px; border-bottom: 1px solid var(--border-dim); }
        .tab-btn {
          background: none; border: none; border-bottom: 2px solid transparent;
          color: var(--text-dim); font-family: var(--font-mono); font-size: 11px;
          letter-spacing: 2px; padding: 8px 20px; cursor: pointer;
          transition: all 0.15s; text-transform: uppercase;
        }
        .tab-btn:hover { color: var(--g); }
        .tab-btn.active { color: var(--g); border-bottom-color: var(--g); }

        /* Layout */
        .body-area { flex: 1; display: flex; flex-direction: column; gap: 10px; }
        .panel {
          background: var(--panel); border: 1px solid var(--border-dim);
          padding: 16px; position: relative;
        }
        .panel-title {
          font-size: 9px; letter-spacing: 3px; color: var(--text-dim);
          text-transform: uppercase; margin-bottom: 14px;
          display: flex; align-items: center; gap: 8px;
        }
        .panel-title::after {
          content: ''; flex: 1; height: 1px; background: var(--border-dim);
        }

        /* Grid for send+settings */
        .send-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        .send-grid-wide { grid-column: 1 / -1; }
        @media (max-width: 700px) { .send-grid { grid-template-columns: 1fr; } }

        /* Form fields */
        .field { display: flex; flex-direction: column; gap: 5px; margin-bottom: 12px; }
        .field:last-child { margin-bottom: 0; }
        .field label { font-size: 10px; letter-spacing: 2px; color: var(--text-dim); text-transform: uppercase; }
        .field input, .field select, .field textarea {
          background: #000; color: var(--g); border: 1px solid var(--border-dim);
          font-family: var(--font-mono); font-size: 12px; padding: 8px 10px;
          outline: none; width: 100%; transition: border-color 0.15s;
          appearance: none; -webkit-appearance: none;
        }
        .field input:focus, .field select:focus, .field textarea:focus { border-color: var(--g); }
        .field input::placeholder { color: var(--border-dim); }
        .field select { cursor: pointer; }
        .field select option { background: #000; color: var(--g); }

        .field-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }

        /* Checkbox */
        .check-row { display: flex; align-items: center; gap: 10px; cursor: pointer; }
        .check-row input[type=checkbox] {
          width: 14px; height: 14px; accent-color: var(--g); cursor: pointer;
          background: #000; border: 1px solid var(--border-dim);
        }
        .check-row span { font-size: 11px; color: var(--text); }

        /* Buttons */
        .btn {
          background: var(--panel); color: var(--g); border: 1px solid var(--g);
          font-family: var(--font-mono); font-size: 11px; letter-spacing: 2px;
          padding: 10px 20px; cursor: pointer; text-transform: uppercase;
          transition: all 0.15s; width: 100%;
        }
        .btn:hover { background: var(--g4); }
        .btn:active { background: var(--g3); }
        .btn:disabled { opacity: 0.3; cursor: not-allowed; }
        .btn-primary { background: var(--g4); border-color: var(--g); }
        .btn-primary:hover { background: var(--g3); color: #fff; }
        .btn-danger { border-color: var(--red); color: var(--red); }
        .btn-danger:hover { background: rgba(255,0,60,0.15); }
        .btn-amber { border-color: var(--amber); color: var(--amber); }
        .btn-amber:hover { background: rgba(255,179,0,0.1); }
        .btn-row { display: flex; gap: 8px; }
        .btn-row .btn { flex: 1; }

        /* Pending list */
        .pending-list { display: flex; flex-direction: column; gap: 3px; max-height: 220px; overflow-y: auto; }
        .pending-item {
          padding: 8px 12px; border: 1px solid var(--border-dim); cursor: pointer;
          font-size: 11px; color: var(--text); transition: all 0.1s;
          display: flex; justify-content: space-between; align-items: center;
        }
        .pending-item:hover { border-color: var(--g); color: var(--g); }
        .pending-item.selected { border-color: var(--g); color: var(--g); background: var(--g4); }
        .pending-badge { font-size: 9px; letter-spacing: 1px; color: var(--amber); border: 1px solid var(--amber); padding: 1px 6px; }

        /* Console */
        .console-wrap {
          border: 1px solid var(--border-dim); border-top: 1px solid var(--g);
          background: var(--bg);
        }
        .console-header {
          background: var(--panel); padding: 5px 12px;
          display: flex; justify-content: space-between; align-items: center;
          border-bottom: 1px solid var(--border-dim);
        }
        .console-header span { font-size: 9px; letter-spacing: 3px; color: var(--text-dim); }
        .console-clear { background: none; border: none; color: var(--text-dim); font-family: var(--font-mono); font-size: 9px; cursor: pointer; letter-spacing: 1px; }
        .console-clear:hover { color: var(--g); }
        .console-body { height: 180px; overflow-y: auto; padding: 8px 12px; font-size: 11px; line-height: 1.7; }
        .console-body::-webkit-scrollbar { width: 4px; }
        .console-body::-webkit-scrollbar-thumb { background: var(--border-dim); }
        .log-line { display: flex; gap: 10px; }
        .log-ts { color: var(--border-dim); flex-shrink: 0; }
        .log-tag { flex-shrink: 0; min-width: 36px; font-weight: bold; }
        .log-msg { word-break: break-all; }
        .log-msg a { color: var(--cyan); text-decoration: none; }
        .log-msg a:hover { text-decoration: underline; }

        /* Status bar */
        .statusbar {
          border-top: 1px solid var(--border-dim); padding: 4px 4px;
          display: flex; gap: 20px; font-size: 10px; color: var(--text-dim); flex-shrink: 0;
          margin-top: 10px;
        }
        .statusbar span { display: flex; align-items: center; gap: 5px; }
        .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--g); display: inline-block; animation: blink 2s infinite; }
        @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0.2} }

        /* Rebroadcast active indicator */
        .rb-active {
          border: 1px solid var(--amber); padding: 8px 12px;
          display: flex; justify-content: space-between; align-items: center;
          font-size: 11px; color: var(--amber); margin-bottom: 10px;
          animation: pulse-border 2s infinite;
        }
        @keyframes pulse-border { 0%,100%{border-color:rgba(255,179,0,0.8)} 50%{border-color:rgba(255,179,0,0.2)} }

        /* Hint text */
        .hint { font-size: 10px; color: var(--text-dim); letter-spacing: 1px; margin-top: 4px; }

        /* Scrollbars global */
        * { scrollbar-width: thin; scrollbar-color: var(--border-dim) var(--bg); }
      `}</style>

      <div className="app">
        {/* ── Title bar ── */}
        <div className="titlebar">
          <div className="titlebar-left">
            <div className="titlebar-logo">▣ ETH TX MANAGER</div>
            <div className="titlebar-badge">v2.1 // MAINNET</div>
          </div>
          <div className="titlebar-right">
            {walletAddress && (
              <span className="addr-display">{walletAddress.slice(0, 6)}...{walletAddress.slice(-4)}</span>
            )}
            <span className="balance-display">
              ◉ {balance === "--" ? "-- ETH" : `${balance} ETH`}
            </span>
            {baseFee !== "--" && (
              <span>BASE: {baseFee} gwei</span>
            )}
          </div>
        </div>

        {/* ── Rebroadcast active banner ── */}
        {activeTxHash && (
          <div className="rb-active">
            <span>⟳ REBROADCASTING // {activeTxHash.slice(0, 18)}... // attempt #{rebroadcastCount.current}</span>
            <button className="btn btn-danger" style={{ width: "auto", padding: "4px 14px", fontSize: "10px" }} onClick={stopRebroadcast}>
              ■ STOP
            </button>
          </div>
        )}

        {/* ── Tabs ── */}
        <div className="tabs">
          {[["send", ">> SEND TOKENS"], ["settings", "// SETTINGS"], ["pending", "~~ PENDING"]].map(([id, label]) => (
            <button key={id} className={`tab-btn ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>

        <div className="body-area">
          {/* ════════════════════════════════ SEND TAB ════════════════════════ */}
          {tab === "send" && (
            <>
              <div className="send-grid">
                {/* Token panel */}
                <div className="panel">
                  <div className="panel-title">Token Selection</div>

                  <div className="field">
                    <label>Token</label>
                    <select value={selectedToken} onChange={e => setSelectedToken(e.target.value)}>
                      {Object.keys(KNOWN_TOKENS).map(t => <option key={t}>{t}</option>)}
                      <option value="Custom">Custom</option>
                    </select>
                  </div>

                  <div className="field">
                    <label>Contract Address</label>
                    <input
                      value={tokenAddress}
                      onChange={e => setTokenAddress(e.target.value)}
                      placeholder="0x..."
                      readOnly={selectedToken !== "Custom"}
                      style={{ opacity: selectedToken !== "Custom" ? 0.5 : 1 }}
                    />
                  </div>

                  <div className="field">
                    <label>Decimals</label>
                    <input
                      type="number" value={tokenDecimals}
                      onChange={e => setTokenDecimals(parseInt(e.target.value))}
                      min={0} max={18}
                      readOnly={selectedToken !== "Custom"}
                      style={{ opacity: selectedToken !== "Custom" ? 0.5 : 1 }}
                    />
                  </div>
                </div>

                {/* TX details panel */}
                <div className="panel">
                  <div className="panel-title">Transaction Parameters</div>

                  <div className="field">
                    <label>Recipient Address</label>
                    <input
                      value={recipient}
                      onChange={e => setRecipient(e.target.value)}
                      placeholder="0x742d35Cc..."
                    />
                  </div>

                  <div className="field">
                    <label>Amount</label>
                    <input
                      type="number" value={amount}
                      onChange={e => setAmount(e.target.value)}
                      placeholder="0.00" min="0" step="any"
                    />
                  </div>

                  <div className="field">
                    <label>Nonce Mode</label>
                    <div className="field-row" style={{ marginTop: 2 }}>
                      <label className="check-row">
                        <input type="checkbox" checked={autoNonce} onChange={e => setAutoNonce(e.target.checked)} />
                        <span>Auto (recommended)</span>
                      </label>
                      {!autoNonce && (
                        <input
                          type="number" value={manualNonce}
                          onChange={e => setManualNonce(parseInt(e.target.value))}
                          min={0} placeholder="nonce"
                        />
                      )}
                    </div>
                    {currentNonce !== null && (
                      <div className="hint">Current pending nonce: {currentNonce}</div>
                    )}
                  </div>
                </div>

                {/* Send button row */}
                <div className="send-grid-wide">
                  <div className="btn-row">
                    <button
                      className="btn btn-primary"
                      onClick={sendTransaction}
                      disabled={isSending}
                      style={{ fontSize: "12px", padding: "14px" }}
                    >
                      {isSending ? "⟳ BROADCASTING..." : "▶  SEND TRANSACTION"}
                    </button>
                    {activeTxHash && (
                      <button className="btn btn-danger" onClick={stopRebroadcast} style={{ flex: "0 0 220px" }}>
                        ■  STOP REBROADCAST
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Active TX info */}
              {activeTxHash && (
                <div className="panel" style={{ borderColor: "var(--amber)" }}>
                  <div className="panel-title" style={{ color: "var(--amber)" }}>Active Transaction</div>
                  <div style={{ fontSize: "11px", color: "var(--amber)", wordBreak: "break-all" }}>
                    {activeTxHash}
                    <br />
                    <a href={`https://etherscan.io/tx/${activeTxHash}`} target="_blank" rel="noreferrer"
                      style={{ color: "var(--cyan)", fontSize: "10px" }}>
                      ↗ View on Etherscan
                    </a>
                  </div>
                </div>
              )}
            </>
          )}

          {/* ════════════════════════════════ SETTINGS TAB ════════════════════ */}
          {tab === "settings" && (
            <div className="send-grid">
              <div className="panel">
                <div className="panel-title">Private Key // AES-128 Encrypted in Transit</div>

                <div className="field">
                  <label>Private Key (64 hex chars, no 0x)</label>
                  <input
                    type={showKey ? "text" : "password"}
                    value={privateKey}
                    onChange={e => setPrivateKey(e.target.value)}
                    placeholder="64 hex characters"
                    autoComplete="off"
                  />
                  <button className="btn" style={{ marginTop: 6 }} onClick={() => setShowKey(v => !v)}>
                    {showKey ? "◎ HIDE KEY" : "◎ SHOW KEY"}
                  </button>
                </div>

                <div className="field">
                  <label>Gas Divisor</label>
                  <input
                    type="number" value={gasDivisor}
                    onChange={e => setGasDivisor(parseFloat(e.target.value))}
                    min={1} max={10} step={0.1}
                  />
                  <div className="hint">1.2=cheap/slow  1.8=balanced  3.0=fast/pricey</div>
                </div>

                <button
                  className={`btn btn-primary ${settingsSaved ? "btn-amber" : ""}`}
                  onClick={saveSettings}
                  style={{ marginTop: 4 }}
                >
                  {settingsSaved ? "✓ SAVED" : "▣  SAVE SETTINGS"}
                </button>
                <div className="hint" style={{ marginTop: 8 }}>
                  Settings are stored in your browser session only — never on a server. They are cleared when you close this tab.
                </div>
              </div>

              <div className="panel">
                <div className="panel-title">Rebroadcast Settings</div>

                <div className="field">
                  <label className="check-row" style={{ marginBottom: 10 }}>
                    <input type="checkbox" checked={enableRebroadcast} onChange={e => setEnableRebroadcast(e.target.checked)} />
                    <span>Enable auto-rebroadcast</span>
                  </label>
                </div>

                <div className="field">
                  <label>Rebroadcast Interval (seconds)</label>
                  <input
                    type="number" value={rebroadcastInterval}
                    onChange={e => setRebroadcastInterval(parseInt(e.target.value))}
                    min={5} max={300} disabled={!enableRebroadcast}
                    style={{ opacity: enableRebroadcast ? 1 : 0.4 }}
                  />
                  <div className="hint">Re-sends tx every N seconds until confirmed (max 50 attempts)</div>
                </div>

                <div className="panel-title" style={{ marginTop: 20 }}>Wallet Info</div>
                {walletAddress ? (
                  <div style={{ fontSize: "11px", color: "var(--text)", lineHeight: 2 }}>
                    <div>ADDRESS: <span style={{ color: "var(--g)" }}>{walletAddress}</span></div>
                    <div>BALANCE: <span style={{ color: "var(--g)" }}>{balance} ETH</span></div>
                    <div>NONCE:   <span style={{ color: "var(--g)" }}>{currentNonce}</span></div>
                    <div>BASE FEE: <span style={{ color: "var(--g)" }}>{baseFee} gwei</span></div>
                  </div>
                ) : (
                  <div className="hint">Save settings with a private key to load wallet info</div>
                )}

                <button className="btn" onClick={fetchBalance} style={{ marginTop: 12 }}>
                  ⟳  REFRESH BALANCE
                </button>
              </div>

              {/* Token reference */}
              <div className="panel send-grid-wide">
                <div className="panel-title">Token Reference</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: "6px", fontSize: "11px" }}>
                  {Object.entries(KNOWN_TOKENS).map(([symbol, info]) => (
                    <div key={symbol} style={{ padding: "6px 10px", border: "1px solid var(--border-dim)", display: "flex", justifyContent: "space-between", color: "var(--text)" }}>
                      <span style={{ color: "var(--g)", minWidth: 40 }}>{symbol}</span>
                      <span style={{ color: "var(--text-dim)", fontSize: 10 }}>{info.address.slice(0, 12)}...{info.address.slice(-6)}</span>
                      <span style={{ color: "var(--amber)" }}>{info.decimals}d</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ════════════════════════════════ PENDING TAB ════════════════════ */}
          {tab === "pending" && (
            <div className="send-grid">
              <div className="panel">
                <div className="panel-title">Pending Transactions</div>

                <p style={{ fontSize: "11px", color: "var(--text-dim)", marginBottom: 14, lineHeight: 1.7 }}>
                  Fetch unconfirmed nonces from the mempool. Select one and cancel it by broadcasting a 0-ETH self-send at 2× gas price, which replaces the stuck transaction.
                </p>

                <button className="btn" onClick={fetchPending} disabled={isFetchingPending}>
                  {isFetchingPending ? "⟳ SCANNING MEMPOOL..." : "⟳  FETCH PENDING"}
                </button>

                <div style={{ marginTop: 14, marginBottom: 6, fontSize: "10px", color: "var(--text-dim)", letterSpacing: 2 }}>
                  PENDING NONCES:
                </div>

                <div className="pending-list">
                  {pendingNonces.length === 0 ? (
                    <div style={{ fontSize: "11px", color: "var(--text-dim)", padding: "10px 0" }}>
                      {isFetchingPending ? "scanning..." : "No pending nonces — click Fetch to check"}
                    </div>
                  ) : (
                    pendingNonces.map(n => (
                      <div
                        key={n}
                        className={`pending-item ${selectedNonce === n ? "selected" : ""}`}
                        onClick={() => setSelectedNonce(n)}
                      >
                        <span>NONCE {n}</span>
                        <span className="pending-badge">PENDING</span>
                      </div>
                    ))
                  )}
                </div>

                <div style={{ marginTop: 14 }}>
                  <button
                    className="btn btn-danger"
                    onClick={cancelPending}
                    disabled={selectedNonce === null || isCancelling}
                  >
                    {isCancelling ? "⟳ SENDING CANCEL TX..." : `✕  CANCEL NONCE ${selectedNonce !== null ? selectedNonce : "-- (SELECT ONE)"}`}
                  </button>
                </div>
              </div>

              <div className="panel">
                <div className="panel-title">How Cancellation Works</div>
                <div style={{ fontSize: "11px", color: "var(--text-dim)", lineHeight: 2 }}>
                  <div>1. App sends a <span style={{ color: "var(--g)" }}>0 ETH</span> transaction to your own address</div>
                  <div>2. Same nonce as the stuck transaction</div>
                  <div>3. Gas price set to <span style={{ color: "var(--g)" }}>2× base fee</span> to outbid the original</div>
                  <div>4. Miners replace the stuck tx with this one</div>
                  <div>5. You pay only the cancel gas (~21,000 gas)</div>
                  <br />
                  <div style={{ color: "var(--amber)" }}>Cost ≈ 21,000 × current_gas_price</div>
                  <br />
                  <div>After cancellation, nonce is freed and you can resend.</div>
                </div>

                {walletAddress && (
                  <>
                    <div className="panel-title" style={{ marginTop: 20 }}>Quick Actions</div>
                    <a
                      href={`https://etherscan.io/address/${walletAddress}`}
                      target="_blank" rel="noreferrer"
                      style={{ display: "block", color: "var(--cyan)", fontSize: "11px", marginBottom: 8 }}
                    >
                      ↗ View address on Etherscan
                    </a>
                    <a
                      href="https://etherscan.io/gastracker"
                      target="_blank" rel="noreferrer"
                      style={{ display: "block", color: "var(--cyan)", fontSize: "11px" }}
                    >
                      ↗ Check current gas prices
                    </a>
                  </>
                )}
              </div>
            </div>
          )}

          {/* ── Console ── */}
          <div className="console-wrap">
            <div className="console-header">
              <span>// CONSOLE OUTPUT // LIVE</span>
              <button className="console-clear" onClick={() => setLogs([])}>CLR</button>
            </div>
            <div className="console-body" ref={consoleRef}>
              {logs.map(entry => (
                <div className="log-line" key={entry.id}>
                  <span className="log-ts">[{entry.ts}]</span>
                  <span className="log-tag" style={{ color: tagColor(entry.tag) }}>{entry.tag}</span>
                  <span className="log-msg" style={{ color: logColor(entry.type) }}>
                    {entry.msg.includes("etherscan.io") ? (
                      <>
                        {entry.msg.split("https://")[0]}
                        <a href={"https://" + entry.msg.split("https://")[1]} target="_blank" rel="noreferrer">
                          {"https://" + entry.msg.split("https://")[1]}
                        </a>
                      </>
                    ) : entry.msg}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Status bar ── */}
        <div className="statusbar">
          <span><span className="dot" /> MAINNET</span>
          <span>CHAIN ID: 1</span>
          <span>RPC: 5 ENDPOINTS</span>
          {walletAddress && <span>ADDR: {walletAddress.slice(0, 10)}...</span>}
          <span style={{ marginLeft: "auto", color: "var(--border-dim)" }}>
            KEY PROCESSED SERVER-SIDE // NOT STORED PERMANENTLY
          </span>
        </div>
      </div>
    </>
  );
}
