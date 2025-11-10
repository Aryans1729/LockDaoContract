require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

// Build networks object conditionally to avoid validation errors during local runs
const networks = {};
if (process.env.RPC_URL && process.env.PRIVATE_KEY) {
  networks.mumbai = {
    url: process.env.RPC_URL,
    accounts: [process.env.PRIVATE_KEY],
  };
}

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.19",
    settings: {
      viaIR: true,
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks,
  etherscan: {
    apiKey: process.env.ETHERSCAN_API_KEY,
  },
};

