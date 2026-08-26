import { BrowserProvider, Contract, JsonRpcSigner } from "ethers";
import abi from "../abi/HealthcareDataExchange.json";
import deployed from "./deployed-address.json";

export const EXPECTED_CHAIN_ID = Number(import.meta.env.VITE_CHAIN_ID || deployed.chainId || 31337);
export const CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS || deployed.address || "";

export function getBrowserProvider() {
  if (!window.ethereum) throw new Error("MetaMask is not installed. Install MetaMask to continue.");
  return new BrowserProvider(window.ethereum);
}

export async function getActiveWalletAccount() {
  const provider = getBrowserProvider();
  const accounts = await provider.send("eth_accounts", []);
  const network = await provider.getNetwork();
  const address = accounts[0] || "";
  const signer = address ? await provider.getSigner(address) : null;
  return {
    address,
    chainId: Number(network.chainId),
    provider,
    signer
  };
}

export async function connectWallet() {
  const provider = getBrowserProvider();
  const accounts = await provider.send("eth_requestAccounts", []);
  const network = await provider.getNetwork();
  const address = accounts[0] || "";
  // A BrowserProvider is read-only until a JsonRpcSigner is obtained from it.
  // Return the signer here so every write path uses MetaMask for the tx.
  const signer = address ? await provider.getSigner(address) : null;
  return {
    address,
    chainId: Number(network.chainId),
    provider,
    signer
  };
}

/*
 * IMPORTANT:
 * MetaMask deliberately does not expose a dapp API that can directly choose
 * Account 1 / Account 2. A dapp can request permissions, but the user must
 * select the active account in MetaMask. After the user switches accounts,
 * MetaMask emits accountsChanged and the UI updates automatically.
 *
 * We therefore use wallet_requestPermissions only to make the account picker
 * available, then re-read eth_accounts. If the active account did not change,
 * the UI tells the user exactly what to do instead of falsely claiming that
 * the account was changed.
 */
export async function requestAccountChange() {
  const provider = getBrowserProvider();
  const before = await provider.send("eth_accounts", []);

  try {
    await provider.send("wallet_requestPermissions", [{ eth_accounts: {} }]);
  } catch (error) {
    // Older/non-MetaMask injected wallets may not support this method.
    if (error?.code !== -32601 && !String(error?.message || "").toLowerCase().includes("method")) {
      throw error;
    }
  }

  const accounts = await provider.send("eth_accounts", []);
  const network = await provider.getNetwork();
  const address = accounts[0] || "";
  return {
    address,
    previousAddress: before[0] || "",
    changed: Boolean(address && address.toLowerCase() !== String(before[0] || "").toLowerCase()),
    chainId: Number(network.chainId),
    provider
  };
}

export async function switchToExpectedNetwork() {
  const provider = getBrowserProvider();
  const hexChainId = `0x${EXPECTED_CHAIN_ID.toString(16)}`;

  try {
    await provider.send("wallet_switchEthereumChain", [{ chainId: hexChainId }]);
  } catch (error) {
    if (error?.code === 4902) {
      await provider.send("wallet_addEthereumChain", [{
        chainId: hexChainId,
        chainName: "Local Hardhat",
        nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
        rpcUrls: ["http://127.0.0.1:8545"],
      }]);
    } else {
      throw error;
    }
  }

  const network = await provider.getNetwork();
  return Number(network.chainId);
}

export function getContract(runner) {
  if (!CONTRACT_ADDRESS) {
    throw new Error("Contract is not deployed. Run npm run deploy:local first.");
  }
  return new Contract(CONTRACT_ADDRESS, abi, runner);
}

export async function getSigner() {
  const provider = getBrowserProvider();
  return provider.getSigner();
}

export function isSigner(value) {
  return value instanceof JsonRpcSigner;
}
