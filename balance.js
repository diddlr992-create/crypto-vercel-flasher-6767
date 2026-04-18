// pages/api/balance.js
import { ethers } from "ethers";
import { DEFAULT_RPCS } from "../../lib/constants";

async function getProvider() {
  for (const rpc of DEFAULT_RPCS) {
    try {
      const provider = new ethers.JsonRpcProvider(rpc);
      await Promise.race([
        provider.getBlockNumber(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 5000)),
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

  const { privateKey } = req.body;
  if (!privateKey) return res.status(400).json({ error: "Private key required" });

  try {
    const provider = await getProvider();
    const wallet = new ethers.Wallet(privateKey.startsWith("0x") ? privateKey : "0x" + privateKey);
    const address = wallet.address;

    const [balanceWei, nonce, block] = await Promise.all([
      provider.getBalance(address),
      provider.getTransactionCount(address, "pending"),
      provider.getBlock("latest"),
    ]);

    const balanceEth = ethers.formatEther(balanceWei);
    const baseFeeGwei = block.baseFeePerGas
      ? ethers.formatUnits(block.baseFeePerGas, "gwei")
      : "0";

    return res.status(200).json({
      address,
      balance: parseFloat(balanceEth).toFixed(6),
      nonce,
      baseFeeGwei: parseFloat(baseFeeGwei).toFixed(2),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
