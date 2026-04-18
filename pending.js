// pages/api/pending.js
import { ethers } from "ethers";
import { DEFAULT_RPCS } from "../../lib/constants";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { privateKey } = req.body;
  if (!privateKey) return res.status(400).json({ error: "Private key required" });

  try {
    const pk = privateKey.startsWith("0x") ? privateKey : "0x" + privateKey;
    const wallet = new ethers.Wallet(pk);
    const address = wallet.address;

    const pendingNonces = new Set();

    for (const rpc of DEFAULT_RPCS.slice(0, 3)) {
      try {
        const provider = new ethers.JsonRpcProvider(rpc);
        await Promise.race([
          provider.getBlockNumber(),
          new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 5000)),
        ]);

        const [confirmed, pending] = await Promise.all([
          provider.getTransactionCount(address, "latest"),
          provider.getTransactionCount(address, "pending"),
        ]);

        for (let n = confirmed; n < pending; n++) {
          pendingNonces.add(n);
        }
        break; // got a response, stop trying more RPCs
      } catch {
        continue;
      }
    }

    return res.status(200).json({
      address,
      pendingNonces: Array.from(pendingNonces).sort((a, b) => a - b),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
