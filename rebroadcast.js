// pages/api/rebroadcast.js
import { ethers } from "ethers";
import { DEFAULT_RPCS } from "../../lib/constants";

async function getProvider() {
  for (const rpc of DEFAULT_RPCS) {
    try {
      const provider = new ethers.JsonRpcProvider(rpc);
      await Promise.race([
        provider.getBlockNumber(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 6000)),
      ]);
      return provider;
    } catch {
      continue;
    }
  }
  throw new Error("All RPC endpoints unreachable");
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { signedTx } = req.body;
  if (!signedTx) return res.status(400).json({ error: "Signed transaction required" });

  try {
    const provider = await getProvider();
    const txResponse = await provider.broadcastTransaction(signedTx);
    return res.status(200).json({
      txHash: txResponse.hash,
      etherscanUrl: `https://etherscan.io/tx/${txResponse.hash}`,
      status: "rebroadcast",
    });
  } catch (err) {
    const msg = err.message || "";
    // These errors mean the tx is already in the mempool or confirmed — not a real failure
    if (msg.includes("already known") || msg.includes("nonce too low") || msg.includes("replacement transaction underpriced")) {
      return res.status(200).json({ status: "already_known", message: msg });
    }
    return res.status(500).json({ error: msg });
  }
}
