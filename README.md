# HEALTHLEDGER — Decentralized Healthcare Data Exchange Platform

A recruiter-ready Web3 healthcare data exchange prototype built with Solidity, Hardhat, React, Vite, ethers.js and MetaMask.

## Core idea

The platform demonstrates consent-driven healthcare data exchange without putting clinical payloads directly on-chain. The blockchain stores record hashes, encrypted/off-chain references, provider verification state, consent state and an immutable access audit trail.

**Never put raw PHI/PII on a public blockchain.** For a production system, encrypt clinical payloads off-chain and keep only cryptographic commitments and access-control state on-chain.

## Features

- MetaMask wallet connection
- Local Hardhat network (chain ID 31337)
- Patient record registry with hash + encrypted URI/CID
- Provider registration and owner verification
- Time-bound, purpose-bound consent
- View/share permission flags
- Consent revocation
- On-chain access logging
- Emergency "break-glass" access event
- Portfolio-style patient dashboard
- Audit timeline
- Demo mode with sample data before deployment
- Dark wooden / copper / parchment visual system inspired by the supplied CarbonVault reference
- Responsive recruiter-facing presentation UI

## Run locally

### 1. Install

```bash
npm install
npm install --workspace frontend
```

### 2. Start a local blockchain

Terminal 1:

```bash
npm run node
```

Import one of the Hardhat test accounts into MetaMask using its private key. Configure MetaMask network:

- Network name: Local Hardhat
- RPC URL: http://127.0.0.1:8545
- Chain ID: 31337
- Currency symbol: ETH

### 3. Compile and deploy

Terminal 2:

```bash
npm run compile
npm run deploy:local
```

The deploy script automatically writes the deployed contract address into:

`frontend/src/lib/deployed-address.json`

### 4. Start the UI

```bash
npm run dev
```

Open the Vite URL shown in the terminal, usually `http://localhost:5173`.

Connect MetaMask and use the **Deploy & Connect** / **Workspace** flows.

## Optional browser deployment

The UI is intentionally structured around MetaMask transactions. For a production deployment, you can add the compiled artifact bytecode to the deployment screen and deploy directly from the browser wallet. The included Hardhat deployment script is the recommended local development path because it is deterministic and easy to debug.

## Architecture

```text
┌───────────────────────────────────────────────────────────────────┐
│                         HEALTHLEDGER UI                           │
│  React + Vite + ethers.js + MetaMask                             │
└───────────────────────────────┬───────────────────────────────────┘
                                │ JSON-RPC / signed tx
                                ▼
┌───────────────────────────────────────────────────────────────────┐
│                  HealthcareDataExchange.sol                      │
│                                                                   │
│  Providers │ Records │ Consents │ Access Logs │ Emergency Access │
└───────────────────────────────┬───────────────────────────────────┘
                                │
                                ▼
                 Local EVM / Hardhat (31337)

Clinical payloads: encrypted off-chain storage (IPFS/S3/health-data vault)
On-chain: hashes, references, permissions, timestamps and audit events
```

## Production hardening roadmap

- DID / Verifiable Credentials for provider identity
- KMS/HSM-backed envelope encryption
- Private or permissioned EVM network for regulated workloads
- Consent policy engine with jurisdictional rules
- Attribute-based access control
- Key rotation and revocation
- Zero-knowledge proofs for selective disclosure
- HIPAA/GDPR/local-law compliance review
- Formal verification + professional smart-contract audit
- Event indexing using The Graph or an enterprise indexer

## License

MIT

### Verifying a provider in the local demo

The deploying wallet is the contract owner. A provider wallet should first call **Register** from the Provider Network screen. Then the owner can verify that wallet using the contract's `setProviderVerification(provider, true)` function. After verification, the patient can enter the provider's full wallet address in Consent Vault and create a time-bound consent.
