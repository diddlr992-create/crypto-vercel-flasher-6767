# ETH TX MANAGER v2.1 — Vercel Deployment

## Files in this folder

```
eth-tx-manager/
├── package.json          ← dependencies (Next.js + ethers.js)
├── next.config.js        ← Next.js config
├── vercel.json           ← Vercel deployment config
├── lib/
│   └── constants.js      ← token addresses, RPC list
└── pages/
    ├── _app.js           ← Next.js app wrapper
    ├── index.js          ← full React UI (hacker green)
    └── api/
        ├── balance.js    ← GET wallet balance + nonce + base fee
        ├── send.js       ← SEND ERC-20 token transaction
        ├── rebroadcast.js← rebroadcast a signed tx
        ├── pending.js    ← fetch pending nonces from mempool
        └── cancel.js     ← cancel stuck tx by nonce
```

---

## Deploy to Vercel (3 steps)

### Option A — Drag & Drop (easiest)

1. Go to https://vercel.com → Log in → "Add New Project"
2. Choose **"Deploy from a folder"** or drag the `eth-tx-manager` folder
3. Click **Deploy** — done in ~60 seconds

### Option B — GitHub (recommended for updates)

1. Push this folder to a GitHub repo
2. Go to https://vercel.com → "Add New Project" → Import from GitHub
3. Select the repo → click **Deploy**

### Option C — Vercel CLI

```bash
npm install -g vercel
cd eth-tx-manager
vercel
# Follow the prompts — defaults are all correct
```

---

## How the architecture works

```
Browser (React UI)
    ↓  POST /api/balance
    ↓  POST /api/send
    ↓  POST /api/rebroadcast
    ↓  POST /api/pending
    ↓  POST /api/cancel

Vercel Serverless Functions (Node.js)
    ↓  ethers.js connects to RPC
    ↓  Signs transactions server-side
    ↓  Broadcasts to Ethereum network

Ethereum Mainnet (via public RPCs)
```

---

## Security notes

- Private keys are sent over HTTPS to Vercel's serverless functions
- Keys are **never logged or stored** — they exist only in the function's memory for the duration of the request (~200ms)
- All RPC calls go server-side — your key never touches the blockchain directly from the browser
- Session settings (including the key) are stored in `sessionStorage` — cleared when the tab closes
- For production use with real funds, consider self-hosting or running the desktop version instead

---

## Customising RPC endpoints

Edit `lib/constants.js`:

```js
export const DEFAULT_RPCS = [
  "https://your-private-rpc.com",
  "https://1rpc.io/eth",
  // ...
];
```

---

## Local development

```bash
cd eth-tx-manager
npm install
npm run dev
# Open http://localhost:3000
```
