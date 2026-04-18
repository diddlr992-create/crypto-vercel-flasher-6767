// lib/constants.js

export const DEFAULT_RPCS = [
  "https://1rpc.io/eth",
  "https://rpc.ankr.com/eth",
  "https://eth.meowrpc.com",
  "https://eth-pokt.nodies.app",
  "https://gateway.tenderly.co/public/mainnet",
];

export const KNOWN_TOKENS = {
  USDT: { address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6 },
  USDC: { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 },
  DAI:  { address: "0x6B175474E89094C44Da98b954EedeAC495271d0F", decimals: 18 },
  WETH: { address: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", decimals: 18 },
  WBTC: { address: "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599", decimals: 8 },
  SHIB: { address: "0x95aD61b0a150d79219dCF64E1E6Cc01f0B64C4cE", decimals: 18 },
  PEPE: { address: "0x6982508145454ce325ddbe47a25d4ec3d2311933", decimals: 18 },
  APE:  { address: "0x4d224452801aCed8B2F0aebE155379bb5D594381", decimals: 18 },
};

export const ERC20_TRANSFER_ABI = [
  "function transfer(address to, uint256 amount) returns (bool)",
  "function balanceOf(address owner) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
];
