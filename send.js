// pages/api/send.js
import { ethers } from "ethers";
import { DEFAULT_RPCS, ERC20_TRANSFER_ABI } from "../../lib/constants";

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

  const {
    privateKey,
    tokenAddress,
    recipient,
    amount,
    decimals,
    gasDivisor = 1.8,
    customNonce = null,
  } = req.body;

  // Input validation
  if (!privateKey) return res.status(400).json({ error: "Private key required" });
  if (!tokenAddress || !tokenAddress.startsWith("0x") || tokenAddress.length !== 42)
    return res.status(400).json({ error: "Invalid token address" });
  if (!recipient || !recipient.startsWith("0x") || recipient.length !== 42)
    return res.status(400).json({ error: "Invalid recipient address" });
  if (!amount || parseFloat(amount) <= 0)
    return res.status(400).json({ error: "Amount must be greater than 0" });

  try {
    const provider = await getProvider();
    const pk = privateKey.startsWith("0x") ? privateKey : "0x" + privateKey;
    const wallet = new ethers.Wallet(pk, provider);

    // Check ETH balance for gas
    const ethBalance = await provider.getBalance(wallet.address);
    if (ethBalance === 0n) {
      return res.status(400).json({ error: "Zero ETH balance — cannot pay gas" });
    }

    // Get gas parameters
    const block = await provider.getBlock("latest");
    const baseFee = block.baseFeePerGas;
    if (!baseFee) return res.status(500).json({ error: "Could not read base fee" });

    const maxFeePerGas = (baseFee * BigInt(Math.round(gasDivisor * 10))) / 10n;
    const maxPriorityFeePerGas = ethers.parseUnits("1", "gwei");

    // Get nonce
    const nonce =
      customNonce !== null && customNonce !== undefined
        ? parseInt(customNonce)
        : await provider.getTransactionCount(wallet.address, "pending");

    // Build ERC-20 transfer calldata manually
    // Function sig: transfer(address,uint256) = 0xa9059cbb
    const recipientPadded = recipient.slice(2).padStart(64, "0");
    const amountWei = BigInt(Math.floor(parseFloat(amount) * 10 ** parseInt(decimals)));
    const amountHex = amountWei.toString(16).padStart(64, "0");
    const data = "0xa9059cbb" + recipientPadded + amountHex;

    const tx = {
      to: tokenAddress,
      value: 0n,
      gasLimit: 100000n,
      maxFeePerGas,
      maxPriorityFeePerGas,
      data,
      chainId: 1,
      nonce,
      type: 2,
    };

    const signedTx = await wallet.signTransaction(tx);
    const txResponse = await provider.broadcastTransaction(signedTx);

    return res.status(200).json({
      txHash: txResponse.hash,
      etherscanUrl: `https://etherscan.io/tx/${txResponse.hash}`,
      nonce,
      signedTx, // returned so client can rebroadcast if needed
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
