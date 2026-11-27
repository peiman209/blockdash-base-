
import { useState, useEffect, useRef } from "react";
import { Contract } from "ethers";

const CONTRACT_ADDRESS =
  "0x929f44beb6d736e68eaba801a3ef5b74a3be1b0a";

const CONTRACT_ABI = [
  "function submitRecord(uint256 reactionTime) external",
  "function bestTimes(address) view returns (uint256)",
  "function getRecordCount() view returns (uint256)",
  "function getRecord(uint256 index) view returns (tuple(address player, uint256 reactionTime, uint256 timestamp))"
];
import { Zap, Trophy, Wallet, RotateCcw, Target } from "lucide-react";
import { BrowserProvider } from "ethers";

type Phase = "idle" | "waiting" | "ready" | "result" | "early";

export default function App() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [reaction, setReaction] = useState<number | null>(null);
  const [best, setBest] = useState<number | null>(() => {
    const saved = localStorage.getItem("blockdash-best");
    return saved ? Number(saved) : null;
  });
  const [wallet, setWallet] = useState("");
  const [countdown, setCountdown] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startedAt = useRef(0);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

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
    const result = Math.round(performance.now() - startedAt.current);
    setReaction(result);
    setPhase("result");

    if (best === null || result < best) {
      setBest(result);
      localStorage.setItem("blockdash-best", String(result));

      if (wallet && result >= 50 && result <= 3000) {
        await submitBlockchainRecord(result);
      }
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
      method: "eth_requestAccounts",
    });

    try {
      await ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: "0x14A34" }],
      });
    } catch (error: any) {
      if (error.code === 4902) {
        alert("Please add Base Sepolia to your wallet first.");
        return;
      }
      throw error;
    }

    const provider = new BrowserProvider(ethereum);
    const signer = await provider.getSigner();
    setWallet(await signer.getAddress());

    alert("Wallet connected to Base Sepolia!");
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

      if (Number(network.chainId) !== 84532) {
        alert("Please switch to Base Sepolia first.");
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
      alert("Your record is now saved on Base Sepolia!");
    } catch (error: any) {
      alert(error.reason || error.message || "Transaction failed.");
    }
  }

  async function switchNetwork() {
    const ethereum = (window as any).ethereum;
    if (!ethereum) return;
    try {
      await ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: "0x14A34" }],
      });
    } catch (error: any) {
      if (error.code === 4902) {
        alert("Please add Base Sepolia network to your wallet first.");
      } else {
        alert("Could not switch network.");
      }
    }
  }

  const address = wallet
    ? `${wallet.slice(0, 6)}...${wallet.slice(-4)}`
    : "";

  return (
    <main className="app">
      <nav className="navbar">
        <div className="brand">
          <div className="brand-icon"><Zap size={22} /></div>
          <span>BLOCK<span className="accent">DASH</span></span>
        </div>

        <button className="wallet-button" onClick={connectWallet}>
          <Wallet size={17} />
          {wallet ? address : "Connect Wallet"}
        </button>
      </nav>

      <section className="hero">
        <div className="eyebrow"><span className="pulse" /> BASE SEPOLIA ARCADE</div>
        <h1>TEST YOUR <span>REFLEXES.</span></h1>
        <p className="subtitle">
          Wait for green. Click as fast as you can. Challenge your reaction time.
        </p>

        <div className="stats">
          <div className="stat">
            <Trophy size={20} />
            <span>PERSONAL BEST</span>
            <strong>{best !== null ? `${best} ms` : "--"}</strong>
          </div>
          <div className="stat">
            <Target size={20} />
            <span>LAST REACTION</span>
            <strong>{reaction !== null ? `${reaction} ms` : "--"}</strong>
          </div>
        </div>

        <button
          className={`game-area ${phase}`}
          onClick={handleClick}
          disabled={phase === "idle" || phase === "result" || phase === "early"}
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
              <div className="target-circle"><Zap size={54} /></div>
              <strong>CLICK NOW!</strong>
              <span>AS FAST AS YOU CAN</span>
            </>
          )}

          {phase === "result" && (
            <>
              <Trophy size={48} />
              <strong>{reaction} MS</strong>
              <span>
                {reaction! < 200 ? "INCREDIBLE REFLEXES!" :
                 reaction! < 300 ? "GREAT REACTION!" :
                 reaction! < 400 ? "NICE TRY!" : "KEEP PRACTICING!"}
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
          TESTNET MODE · BASE SEPOLIA
        </div>
      </section>

      <footer>
        BLOCKDASH © 2026 · AN INDEPENDENT COMMUNITY GAME
      </footer>
    </main>
  );
}
