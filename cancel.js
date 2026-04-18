// pages/api/cancel.js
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

  const { privateKey, nonce } = req.body;
  if (!privateKey) return res.status(400).json({ error: "Private key required" });
  if (nonce === undefined || nonce === null) return res.status(400).json({ error: "Nonce required" });

  try {
    const provider = await getProvider();
    const pk = privateKey.startsWith("0x") ? privateKey : "0x" + privateKey;
    const wallet = new ethers.Wallet(pk, provider);

    const block = await provider.getBlock("latest");
    const baseFee = block.baseFeePerGas;

    // 2x base fee to ensure it replaces the stuck tx
    const maxFeePerGas = baseFee * 2n;
    const maxPriorityFeePerGas = ethers.parseUnits("3", "gwei");

    // Self-send with 0 ETH — cancels the stuck nonce
    const tx = {
      to: wallet.address,
      value: 0n,
      gasLimit: 21000n,
      maxFeePerGas,
      maxPriorityFeePerGas,
      chainId: 1,
      nonce: parseInt(nonce),
      type: 2,
    };

    const txResponse = await wallet.sendTransaction(tx);

    return res.status(200).json({
      txHash: txResponse.hash,
      etherscanUrl: `https://etherscan.io/tx/${txResponse.hash}`,
      cancelledNonce: nonce,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
