
import { useState, useEffect, useRef } from "react";
import {
  Contract,
  BrowserProvider,
  JsonRpcProvider
} from "ethers";

import {
  Zap,
  Trophy,
  Wallet,
  RotateCcw,
  Target,
  RefreshCw,
  Medal
} from "lucide-react";

const CONTRACT_ADDRESS =
  "0xBE88208b161283b91A15fF939E3Ff60cb4ebFeDE";

const CONTRACT_ABI = [
  "function submitRecord(uint256 reactionTime) external",
  "function bestTimes(address) view returns (uint256)",
  "function getRecordCount() view returns (uint256)",
  "function getRecord(uint256 index) view returns (tuple(address player, uint256 reactionTime, uint256 timestamp))"
];

const BASE_CHAIN_ID = 8453;
const BASE_CHAIN_HEX = "0x2105";
const BASE_RPC_URL = "https://mainnet.base.org";

type Phase = "idle" | "waiting" | "ready" | "result" | "early";

type LeaderboardEntry = {
  player: string;
  reactionTime: number;
};

export default function App() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [reaction, setReaction] = useState<number | null>(null);

  const [best, setBest] = useState<number | null>(() => {
    const saved = localStorage.getItem("blockdash-best");
    return saved ? Number(saved) : null;
  });

  const [wallet, setWallet] = useState("");

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [leaderboardLoading, setLeaderboardLoading] = useState(true);
  const [leaderboardError, setLeaderboardError] = useState("");

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const startedAt = useRef(0);

  useEffect(() => {
    void loadLeaderboard();

    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  async function loadLeaderboard() {
    setLeaderboardLoading(true);
    setLeaderboardError("");

    try {
      const provider = new JsonRpcProvider(BASE_RPC_URL);

      const contract = new Contract(
        CONTRACT_ADDRESS,
        CONTRACT_ABI,
        provider
      );

      const count = Number(await contract.getRecordCount());

      setTotalRecords(count);

      if (count === 0) {
        setLeaderboard([]);
        setLeaderboardLoading(false);
        return;
      }

      const bestByPlayer = new Map<string, LeaderboardEntry>();

      // Read records in small batches to avoid overwhelming the RPC.
      const batchSize = 20;

      for (let start = 0; start < count; start += batchSize) {
        const end = Math.min(start + batchSize, count);

        const indexes = Array.from(
          { length: end - start },
          (_, i) => start + i
        );

        const records = await Promise.all(
          indexes.map(index => contract.getRecord(index))
        );

        for (const record of records) {
          const player = String(record.player);
          const reactionTime = Number(record.reactionTime);

          if (
            !player ||
            !Number.isFinite(reactionTime) ||
            reactionTime < 50 ||
            reactionTime > 3000
          ) {
            continue;
          }

          const key = player.toLowerCase();
          const previous = bestByPlayer.get(key);

          if (
            !previous ||
            reactionTime < previous.reactionTime
          ) {
            bestByPlayer.set(key, {
              player,
              reactionTime
            });
          }
        }
      }

      const sorted = Array.from(bestByPlayer.values())
        .sort((a, b) => a.reactionTime - b.reactionTime)
        .slice(0, 10);

      setLeaderboard(sorted);
    } catch (error: any) {
      console.error("Leaderboard error:", error);

      setLeaderboardError(
        "Could not load leaderboard. Please try again."
      );
    } finally {
      setLeaderboardLoading(false);
    }
  }

  function startGame() {
    if (timer.current) clearTimeout(timer.current);

    setReaction(null);
    setPhase("waiting");

    const delay = 1500 + Math.random() * 3500;

    timer.current = setTimeout(() => {
      startedAt.current = performance.now();
      setPhase("ready");
    }, delay);
  }

  async function handleClick() {
    if (phase === "waiting") {
      if (timer.current) clearTimeout(timer.current);
      setPhase("early");
      return;
    }

    if (phase === "ready") {
      const result = Math.round(
        performance.now() - startedAt.current
      );

      setReaction(result);
      setPhase("result");

      if (wallet && result >= 50 && result <= 3000) {
        await submitBlockchainRecord(result);
      }

      if (best === null || result < best) {
        setBest(result);
        localStorage.setItem("blockdash-best", String(result));
      }
    }
  }

  async function connectWallet() {
    const ethereum = (window as any).ethereum;

    if (!ethereum) {
      alert("Please install Rabby or MetaMask.");
      return;
    }

    try {
      await ethereum.request({
        method: "eth_requestAccounts"
      });

      try {
        await ethereum.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: BASE_CHAIN_HEX }]
        });
      } catch (error: any) {
        if (error.code === 4902) {
          await ethereum.request({
            method: "wallet_addEthereumChain",
            params: [{
              chainId: BASE_CHAIN_HEX,
              chainName: "Base",
              nativeCurrency: {
                name: "Ether",
                symbol: "ETH",
                decimals: 18
              },
              rpcUrls: [BASE_RPC_URL],
              blockExplorerUrls: ["https://basescan.org"]
            }]
          });
        } else {
          throw error;
        }
      }

      const provider = new BrowserProvider(ethereum);
      const network = await provider.getNetwork();

      if (Number(network.chainId) !== BASE_CHAIN_ID) {
        alert("Please switch to Base Mainnet.");
        return;
      }

      const signer = await provider.getSigner();

      setWallet(await signer.getAddress());

      alert("Wallet connected to Base Mainnet!");
    } catch (error: any) {
      alert(error.message || "Wallet connection failed.");
    }
  }

  async function submitBlockchainRecord(time: number) {
    const ethereum = (window as any).ethereum;

    if (!ethereum || !wallet) {
      alert("Connect your wallet first.");
      return;
    }

    try {
      const provider = new BrowserProvider(ethereum);
      const signer = await provider.getSigner();
      const network = await provider.getNetwork();

      if (Number(network.chainId) !== BASE_CHAIN_ID) {
        alert("Please switch to Base Mainnet first.");
        return;
      }

      const contract = new Contract(
        CONTRACT_ADDRESS,
        CONTRACT_ABI,
        signer
      );

      const tx = await contract.submitRecord(time);

      alert("Transaction sent! Waiting for confirmation...");

      await tx.wait();

      alert("Your record is now saved on Base Mainnet!");

      // Refresh leaderboard after successful transaction.
      await loadLeaderboard();

    } catch (error: any) {
      alert(
        error.reason ||
        error.message ||
        "Transaction failed."
      );
    }
  }

  const address = wallet
    ? `${wallet.slice(0, 6)}...${wallet.slice(-4)}`
    : "";

  return (
    <main className="app">
      <nav className="navbar">
        <div className="brand">
          <div className="brand-icon">
            <Zap size={22} />
          </div>

          <span>
            BLOCK<span className="accent">DASH</span>
          </span>
        </div>

        <button className="wallet-button" onClick={connectWallet}>
          <Wallet size={17} />
          {wallet ? address : "Connect Wallet"}
        </button>
      </nav>

      <section className="hero">
        <div className="eyebrow">
          <span className="pulse" /> BASE MAINNET ARCADE
        </div>

        <h1>
          TEST YOUR <span>REFLEXES.</span>
        </h1>

        <p className="subtitle">
          Wait for green. Click as fast as you can.
          Challenge your reaction time.
        </p>

        <div className="stats">
          <div className="stat">
            <Trophy size={20} />
            <span>PERSONAL BEST</span>
            <strong>
              {best !== null ? `${best} ms` : "--"}
            </strong>
          </div>

          <div className="stat">
            <Target size={20} />
            <span>LAST REACTION</span>
            <strong>
              {reaction !== null ? `${reaction} ms` : "--"}
            </strong>
          </div>
        </div>

        <button
          className={`game-area ${phase}`}
          onClick={handleClick}
          disabled={
            phase === "idle" ||
            phase === "result" ||
            phase === "early"
          }
        >
          {phase === "idle" && (
            <>
              <Zap size={48} />
              <strong>READY TO PLAY?</strong>
              <span>Press the start button below</span>
            </>
          )}

          {phase === "waiting" && (
            <>
              <div className="waiting-circle" />
              <strong>WAIT FOR GREEN...</strong>
              <span>Don't click yet!</span>
            </>
          )}

          {phase === "ready" && (
            <>
              <div className="target-circle">
                <Zap size={54} />
              </div>
              <strong>CLICK NOW!</strong>
              <span>AS FAST AS YOU CAN</span>
            </>
          )}

          {phase === "result" && (
            <>
              <Trophy size={48} />
              <strong>{reaction} MS</strong>
              <span>
                {reaction! < 200
                  ? "INCREDIBLE REFLEXES!"
                  : reaction! < 300
                  ? "GREAT REACTION!"
                  : reaction! < 400
                  ? "NICE TRY!"
                  : "KEEP PRACTICING!"}
              </span>
            </>
          )}

          {phase === "early" && (
            <>
              <RotateCcw size={48} />
              <strong>TOO EARLY!</strong>
              <span>Wait until the screen turns green.</span>
            </>
          )}
        </button>

        <button
          className="start-button"
          onClick={startGame}
          disabled={phase === "waiting" || phase === "ready"}
        >
          <Zap size={19} />
          {phase === "idle" ? "START GAME" : "PLAY AGAIN"}
        </button>

        <div className="network-note">
          <span className="network-dot" />
          BASE MAINNET · LIVE NETWORK
        </div>
      </section>

      {/* LEADERBOARD */}

      <section
        className="leaderboard-section"
        style={{
          width: "min(680px, 92%)",
          margin: "70px auto 60px",
          padding: "28px",
          border: "1px solid rgba(255,255,255,0.10)",
          borderRadius: "18px",
          background: "rgba(255,255,255,0.025)",
          boxSizing: "border-box"
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            marginBottom: "24px"
          }}
        >
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px"
              }}
            >
              <Trophy size={23} color="#65a8ff" />
              <h2 style={{ margin: 0, fontSize: "23px" }}>
                LEADERBOARD
              </h2>
            </div>

            <p
              style={{
                margin: "8px 0 0",
                opacity: 0.6,
                fontSize: "12px",
                letterSpacing: "1px"
              }}
            >
              TOP 10 PLAYERS · BASE MAINNET
            </p>
          </div>

          <button
            onClick={() => void loadLeaderboard()}
            disabled={leaderboardLoading}
            title="Refresh leaderboard"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "7px",
              padding: "10px 13px",
              borderRadius: "9px",
              border: "1px solid rgba(255,255,255,0.15)",
              background: "rgba(255,255,255,0.06)",
              color: "inherit",
              cursor: leaderboardLoading ? "wait" : "pointer"
            }}
          >
            <RefreshCw
              size={15}
              className={leaderboardLoading ? "spin" : ""}
            />
            <span style={{ fontSize: "12px" }}>REFRESH</span>
          </button>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginBottom: "18px",
            fontSize: "12px",
            opacity: 0.55
          }}
        >
          <span>{totalRecords} ONCHAIN RECORDS</span>
          <span>LOWER IS BETTER</span>
        </div>

        {leaderboardLoading ? (
          <div
            style={{
              textAlign: "center",
              padding: "35px 10px",
              opacity: 0.7
            }}
          >
            <RefreshCw size={24} />
            <p>Loading onchain records...</p>
          </div>
        ) : leaderboardError ? (
          <div
            style={{
              textAlign: "center",
              padding: "25px 10px"
            }}
          >
            <p style={{ color: "#ff7777" }}>
              {leaderboardError}
            </p>

            <button
              onClick={() => void loadLeaderboard()}
              className="start-button"
            >
              TRY AGAIN
            </button>
          </div>
        ) : leaderboard.length === 0 ? (
          <div
            style={{
              textAlign: "center",
              padding: "35px 10px",
              opacity: 0.65
            }}
          >
            <Trophy size={34} />
            <p>No records yet.</p>
            <span style={{ fontSize: "13px" }}>
              Be the first player on the leaderboard!
            </span>
          </div>
        ) : (
          <div>
            {leaderboard.map((entry, index) => {
              const isCurrentPlayer =
                wallet &&
                entry.player.toLowerCase() === wallet.toLowerCase();

              return (
                <div
                  key={entry.player}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "42px minmax(0, 1fr) auto",
                    alignItems: "center",
                    gap: "12px",
                    padding: "15px 12px",
                    marginBottom: "8px",
                    borderRadius: "10px",
                    background: isCurrentPlayer
                      ? "rgba(70,145,255,0.13)"
                      : "rgba(255,255,255,0.035)",
                    border: isCurrentPlayer
                      ? "1px solid rgba(90,160,255,0.35)"
                      : "1px solid transparent"
                  }}
                >
                  <div
                    style={{
                      fontWeight: 800,
                      fontSize: "16px",
                      opacity: index < 3 ? 1 : 0.55,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center"
                    }}
                  >
                    {index === 0 ? (
                      <Medal size={23} color="#f5c451" />
                    ) : index === 1 ? (
                      <Medal size={23} color="#c5ccd8" />
                    ) : index === 2 ? (
                      <Medal size={23} color="#cd8c59" />
                    ) : (
                      `#${index + 1}`
                    )}
                  </div>

                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: "14px",
                        fontWeight: 700,
                        overflow: "hidden",
                        textOverflow: "ellipsis"
                      }}
                    >
                      {entry.player.slice(0, 6)}...
                      {entry.player.slice(-4)}
                    </div>

                    {isCurrentPlayer && (
                      <span
                        style={{
                          color: "#70adff",
                          fontSize: "10px",
                          letterSpacing: "1px"
                        }}
                      >
                        YOU
                      </span>
                    )}
                  </div>

                  <strong
                    style={{
                      fontSize: "16px",
                      color: "#73b0ff",
                      whiteSpace: "nowrap"
                    }}
                  >
                    {entry.reactionTime} ms
                  </strong>
                </div>
              );
            })}
          </div>
        )}

        <div
          style={{
            marginTop: "20px",
            paddingTop: "15px",
            borderTop: "1px solid rgba(255,255,255,0.08)",
            fontSize: "11px",
            opacity: 0.45,
            textAlign: "center"
          }}
        >
          VERIFIED ON BASE MAINNET · ONCHAIN DATA
        </div>
      </section>

      <footer>
        BLOCKDASH © 2026 · AN INDEPENDENT COMMUNITY GAME
      </footer>
    </main>
  );
}
