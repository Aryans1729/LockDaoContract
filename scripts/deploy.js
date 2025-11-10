const {
  RektToken,
  baseURI,
  treasuryAddress,
  wenToken,
} = require("../constants");
const hre = require("hardhat");

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  // Deploy the RektLock Contract
  console.log("Deploying RektLock...");
  const RektLock = await hre.ethers.deployContract("LockingModule", [
    baseURI,
    RektToken,
  ]);
  await RektLock.waitForDeployment();
  console.log("RektLock contract deployed to:", RektLock.target);

  // Deploy the Liquidity Lock Contract
  const LiquidityLock = await hre.ethers.deployContract(
    "LiquidityLock",
    //hehe2
    // [RektToken, RektLock.target, treasuryAddress, wenToken]
    [RektLock.target, treasuryAddress, wenToken]
    //hehe
  );
  await LiquidityLock.waitForDeployment();
  console.log("LiquidityLock contract deployed to:", LiquidityLock.target);

  // Sleep for 30 seconds to let Etherscan catch up with the deployments
  await sleep(30 * 1000);

  // Verify the Liquidity Locking Contract
  await hre.run("verify:verify", {
    address: LiquidityLock.target,
    constructorArguments: [RektLock.target, treasuryAddress, wenToken],
  });

  // Verify the RektLock Contract
  await hre.run("verify:verify", {
    address: RektLock.target,
    constructorArguments: [baseURI, RektToken],
  });
}

// We recommend this pattern to be able to use async/await everywhere
// and properly handle errors.
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
