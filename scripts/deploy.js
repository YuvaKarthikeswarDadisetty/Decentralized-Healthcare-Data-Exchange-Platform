const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const Factory = await hre.ethers.getContractFactory("HealthcareDataExchange");
  const contract = await Factory.deploy();
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  console.log(`HealthcareDataExchange deployed to: ${address}`);

  const addressTarget = path.join(__dirname, "..", "frontend", "src", "lib", "deployed-address.json");
  fs.writeFileSync(addressTarget, JSON.stringify({ address, chainId: 31337 }, null, 2));

  const artifact = await hre.artifacts.readArtifact("HealthcareDataExchange");
  const abiTarget = path.join(__dirname, "..", "frontend", "src", "abi", "HealthcareDataExchange.json");
  fs.writeFileSync(abiTarget, JSON.stringify(artifact.abi, null, 2));

  console.log(`Updated frontend contract address + ABI.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
