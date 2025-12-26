const {
  time,
  loadFixture,
} = require("@nomicfoundation/hardhat-toolbox/network-helpers");
const { anyValue } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");
const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("LiquidityLock", function () {
  // NOTE: all fixture-style helpers below are regular async functions on purpose.
  // Using loadFixture inside another fixture snapshot causes InvalidSnapshot errors,
  // so each helper composes other helpers via direct calls instead of nested loadFixture.

  const RektHolders = async () => {
    const [owner, firstAccount, secondAccount, treasury] =
      await ethers.getSigners();
    const baseURI = "baseURI";
    const RektToken = await ethers.getContractFactory("Rekt");
    const rektToken = await RektToken.deploy();
    const rektTokenAddress = await rektToken.getAddress();

    const RektLock = await ethers.getContractFactory("LockingModule");
    const rektLock = await RektLock.deploy(baseURI, rektTokenAddress);
    const rektLockAddress = await rektLock.getAddress();
    const tokenAmount = 2000;
    const tokenAmount2 = 100;
    await rektToken.transfer(firstAccount, tokenAmount);
    await rektToken.transfer(secondAccount, tokenAmount2);

    const duration = 8000000;
    await rektToken.connect(firstAccount).approve(rektLockAddress, tokenAmount);
    await rektToken
      .connect(secondAccount)
      .approve(rektLockAddress, tokenAmount);
    await expect(rektLock.connect(firstAccount).lock(tokenAmount, duration)).not
      .to.be.reverted;
    await expect(rektLock.connect(secondAccount).lock(tokenAmount2, duration))
      .not.to.be.reverted;
    return {
      rektLock,
      rektToken,
      owner,
      firstAccount,
      secondAccount,
      treasury,
      rektLockAddress,
    };
  };

    const deployLiquidityLock = async () => {
    const [ownerLiquidity, firstAccount, secondAccount] =
      await ethers.getSigners();
    const Wentoken = await ethers.getContractFactory("Airdrop");
    const wentoken = await Wentoken.deploy();
    const wentokenAddress = await wentoken.getAddress();
    const LiquidityLock = await ethers.getContractFactory("LiquidityLock");
    const { treasury, rektLockAddress } = await RektHolders();

    const ll = await LiquidityLock.deploy(
      rektLockAddress,
      treasury,
      wentokenAddress
    );
    const llAddress = await ll.getAddress();
    return {
      ll,
      llAddress,
      ownerLiquidity,
      firstAccount,
      secondAccount,
      wentoken,
    };
  };

  const deployRandomToken = async () => {
    const [owner, firstAccount, secondAccount] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("Token");
    const token = await Token.deploy();
    const tokenAddress = await token.getAddress();
    return { token, tokenAddress, owner, firstAccount, secondAccount };
  };

  describe("Lock Liquidity", function () {
    it("Should fail on zero lock amount", async function () {
      const { ll, firstAccount } = await deployLiquidityLock();
      const { tokenAddress } = await deployRandomToken();
      const amount = 0;
      const duration = 8000000;
      await expect(
        ll.connect(firstAccount).ltLock(amount, duration, tokenAddress, 0, {
          value: "100000000000000000",
        })
      ).to.be.revertedWithCustomError(ll, "InvalidAmount()");
    });

    it("Should fail locking more Tokens than owned", async function () {
      const { ll, firstAccount } = await deployLiquidityLock();
      const { token, owner, tokenAddress } = await deployRandomToken();
      const tokenAmount = 20;
      await token.connect(owner).transfer(firstAccount, tokenAmount);

      const amount = 30;
      const duration = 8000000;
      await expect(
        ll.connect(firstAccount).ltLock(amount, duration, tokenAddress, 0, {
          value: "100000000000000000", // Sending 0.1 ETH as msg.value
        })
      )
        .to.be.revertedWithCustomError(ll, "InsufficientFunds")
        .withArgs(tokenAmount, amount);
    });

    it("Should Lock with the right params", async function () {
      const { ll, llAddress, firstAccount } = await deployLiquidityLock();
      const { token, owner, tokenAddress } = await deployRandomToken();
      const tokenAmount = 20;
      await token.connect(owner).transfer(firstAccount, tokenAmount);

      const amount = 20;
      const duration = 8000000;
      await token.connect(firstAccount).approve(llAddress, tokenAmount);
      await expect(
        ll.connect(firstAccount).ltLock(amount, duration, tokenAddress, 0, {
          value: "100000000000000000", // Sending 0.1 ETH as msg.value
        })
      ).not.to.be.reverted;
    });

    it("Should have the correct lock details", async function () {
      const { ll, llAddress, firstAccount } = await deployLiquidityLock();
      const { token, owner, tokenAddress } = await deployRandomToken();
      const tokenAmount = 20;
      await token.connect(owner).transfer(firstAccount, tokenAmount);

      const amount = 20;
      const duration = 8000000;
      await token.connect(firstAccount).approve(llAddress, tokenAmount);
      const _numLLT = await ll.numLLT();
      // _numLLT = Number(_numLLT);
      await expect(
        await ll
          .connect(firstAccount)
          .ltLock(amount, duration, tokenAddress, 0, {
            value: "100000000000000000", // Sending 0.1 ETH as msg.value
          })
      ).not.to.be.reverted;

      await expect((await ll.detailsLockID(_numLLT))[3]).to.be.equal(
        firstAccount.address
      );
      await expect((await ll.detailsLockID(_numLLT))[5]).to.be.equal(amount);
    });
  });

  describe("Proposals", function () {
    const liquidityLocked = async () => {
      const { ll, llAddress, firstAccount, ownerLiquidity } = await deployLiquidityLock();
      const { token, owner, tokenAddress } = await deployRandomToken();
      const tokenAmount = 200;
      await token.connect(owner).transfer(firstAccount, tokenAmount);

      const duration = 8000000;
      await token.connect(firstAccount).approve(llAddress, tokenAmount);
      const _numLLT = await ll.numLLT();
      await ll
        .connect(firstAccount)
        .ltLock(tokenAmount, duration, tokenAddress, 0, {
          value: "100000000000000000", // Sending 0.1 ETH as msg.value
        });

      return { ll, _numLLT, firstAccount, ownerLiquidity, tokenAmount, token };
    };

    const ProposalCreated = async () => {
      const proposalReason =
        "0x68656c6c6f000000000000000000000000000000000000000000000000000000";
      const { ll, _numLLT, ownerLiquidity, tokenAmount, token, firstAccount } =
        await liquidityLocked(); // reuse the direct helper to avoid nested snapshots

      const _numProposal = await ll.numProposals();
      await ll.connect(ownerLiquidity).createProposal(_numLLT, proposalReason);

      return { ll, _numLLT, ownerLiquidity, _numProposal, tokenAmount, token, firstAccount };
    };

    it("Should revert if proposal is not created by owner", async function () {
      const proposalReason =
        "0x68656c6c6f000000000000000000000000000000000000000000000000000000";
      const { ll, _numLLT, firstAccount, ownerLiquidity } = await loadFixture(
        liquidityLocked
      );

      await expect(
        ll.connect(firstAccount).createProposal(_numLLT, proposalReason)
      ).to.be.reverted;
      await expect(
        ll.connect(ownerLiquidity).createProposal(_numLLT, proposalReason)
      ).not.to.be.reverted;
    });

    it("Should revert if creating proposal for non existence locked liquidity", async function () {
      const proposalReason =
        "0x68656c6c6f000000000000000000000000000000000000000000000000000000";
      const { ll, ownerLiquidity } = await loadFixture(liquidityLocked);

      await expect(
        ll.connect(ownerLiquidity).createProposal(5, proposalReason)
      ).to.be.revertedWithCustomError(ll, "NotLocked()");
    });

    it("Should revert if creating proposal too close to deadline", async function () {
      const proposalReason =
        "0x68656c6c6f000000000000000000000000000000000000000000000000000000";
      const { ll, _numLLT, ownerLiquidity } = await loadFixture(
        liquidityLocked
      );

      const startTime = (await ll.detailsLockID(_numLLT))[6];
      const skip = Number(startTime) + 7_000_000;

      await time.increaseTo(skip);

      await expect(
        ll.connect(ownerLiquidity).createProposal(_numLLT, proposalReason)
      ).to.be.revertedWithCustomError(ll, "Deadline()");
    });

    it("Should revert if a Non veNFT holder votes", async function () {
      const { ll, _numProposal } = await loadFixture(ProposalCreated);
      const YAY = 0;
      const NAY = 1;
      await expect(
        ll.voteOnProposal(_numProposal, YAY)
      ).to.be.revertedWithCustomError(ll, "NotVeNFTHolder()");
    });

    it("Should revert if voting after voting Period", async function () {
      const { firstAccount, secondAccount } = await loadFixture(RektHolders);
      const { ll, _numProposal } = await loadFixture(ProposalCreated);

      const NAY = 1;
      const WEEK = 604_800;

      await expect(ll.connect(firstAccount).voteOnProposal(_numProposal, NAY))
        .not.to.be.reverted;

      await time.increase(WEEK);
      await expect(
        ll.connect(secondAccount).voteOnProposal(_numProposal, NAY)
      ).to.be.revertedWithCustomError(ll, "Deadline()");
    });

    it("Shouldn't allow voting with No voting power", async function () {
      const { ll, _numProposal, firstAccount } = await loadFixture(ProposalCreated);

      const NAY = 1;

      await expect(ll.connect(firstAccount).voteOnProposal(_numProposal, NAY))
        .not.to.be.reverted;

      await expect(
        ll.connect(firstAccount).voteOnProposal(_numProposal, NAY)
      ).to.be.revertedWithCustomError(ll, "NoVotingPower()");
    });

    it("Shouldn't allow voting on non created proposals", async function () {
      const { ll, _numProposal, firstAccount } = await loadFixture(ProposalCreated);

      const YAY = 0;
      const NAY = 1;

      await expect(
        ll.connect(firstAccount).voteOnProposal(3, NAY)
      ).to.be.revertedWithCustomError(ll, "NoProposal()");
    });

    const proposalVotedNay = async () => {
      const { firstAccount, secondAccount } = await RektHolders();
      const { ll, _numProposal, tokenAmount, token, _numLLT, ownerLiquidity } = await ProposalCreated(); // includes the lock state so we do not redeploy later

      const NAY = 1;
      const WEEK = 604_800;

      await ll.connect(firstAccount).voteOnProposal(_numProposal, NAY);
      await ll.connect(secondAccount).voteOnProposal(_numProposal, NAY);

      return {
        ll,
        WEEK,
        firstAccount,
        secondAccount,
        _numProposal,
        tokenAmount,
        token,
        _numLLT,
        ownerLiquidity,
      };
    };

    const proposalVotedYay = async () => {
      const { firstAccount, secondAccount } = await RektHolders();
      const { ll, _numProposal, tokenAmount, token } = await ProposalCreated();

      const YAY = 0;
      const WEEK = 604_800;

      await ll.connect(firstAccount).voteOnProposal(_numProposal, YAY);
      await ll.connect(secondAccount).voteOnProposal(_numProposal, YAY);

      return {
        ll,
        WEEK,
        firstAccount,
        secondAccount,
        _numProposal,
        tokenAmount,
        token,
      };
    };

    it("Shouldn't pass the proposal", async function () {
      const { ll, _numProposal, firstAccount } = await loadFixture(
        proposalVotedNay
      );
      console.log("proposalVotedNay", _numProposal);
      await expect(await ll.checkProposalResult(_numProposal)).to.be.equal(
        false
      );
    });

    it("Shouldn't let a false account withdraw the locked LT", async function () {
      const { ll, _numLLT, ownerLiquidity } = await loadFixture(proposalVotedNay);
      await expect(
        ll.connect(ownerLiquidity).ltUnlock(_numLLT)
      ).to.be.revertedWithCustomError(ll, "NotOwner");
    });

    it("Shouldn't let a withdrawal before the unlock time", async function () {
      const { ll, _numLLT, firstAccount } = await loadFixture(proposalVotedNay);
      await expect(
        ll.connect(firstAccount).ltUnlock(_numLLT)
      ).to.be.revertedWithCustomError(ll, "NotDeadline");
    });

    it("Shouldn't let withdrawal while Paused", async function () {
      const { ll, _numLLT, WEEK, firstAccount } = await loadFixture(proposalVotedNay);
      const duration = 8000001;
      await time.increase(duration);
      await expect(
        ll.connect(firstAccount).ltUnlock(_numLLT)
      ).to.be.revertedWithCustomError(ll, "LTPaused()");
    });

    it("Can only be executed by Owner", async function () {
      const { ll, _numProposal, WEEK, ownerLiquidity, firstAccount } = await loadFixture(proposalVotedNay);
      await time.increase(WEEK);
      await expect(
        ll.connect(firstAccount).executeProposal(_numProposal, [], [])
      ).to.be.reverted;
      await expect(
        ll.connect(ownerLiquidity).executeProposal(_numProposal, [], [])
      ).not.to.be.reverted;
    });

    it("Can only be executed by Owner After the Voting Period", async function () {
      const { ll, _numProposal, ownerLiquidity } = await loadFixture(proposalVotedNay);

      await expect(
        ll.connect(ownerLiquidity).executeProposal(_numProposal, [], [])
      ).to.be.revertedWithCustomError(ll, "NotDeadline()");
    });

    const proposalExecutedNay = async () => {
      const { _numLLT, ownerLiquidity, firstAccount } = await loadFixture(
        liquidityLocked
      );
      const { ll, _numProposal, WEEK, tokenAmount, token } = await proposalVotedNay();
      await time.increase(WEEK);
      await ll.connect(ownerLiquidity).executeProposal(_numProposal, [], []);

      return {
        ll,
        _numLLT,
        ownerLiquidity,
        firstAccount,
        _numProposal,
        tokenAmount,
        token,
      };
    };

    const proposalExecutedYay = async () => {
      const { _numLLT, ownerLiquidity, firstAccount } = await loadFixture(
        liquidityLocked
      );
      const { ll, _numProposal, WEEK, tokenAmount, token } = await proposalVotedYay();
      await time.increase(WEEK);
      const holdersAmount = Number(tokenAmount) * 0.1;
      await ll
        .connect(ownerLiquidity)
        .executeProposal(_numProposal, [firstAccount.address], [holdersAmount]);

      return {
        ll,
        _numLLT,
        ownerLiquidity,
        firstAccount,
        _numProposal,
        tokenAmount,
        token,
        holdersAccount,
      };
    };

    it("Should let withdrawal after execution if proposal fails", async function () {
      const { ll, _numLLT, firstAccount } = await loadFixture(
        proposalExecutedNay
      );
      const duration = 8000001;
      await time.increase(duration);
      await expect(ll.connect(firstAccount).ltUnlock(_numLLT)).not.to.be
        .reverted;
    });

    it("Should send the correct amount of tokens after withdrawal", async function () {
      const { ll, _numLLT, firstAccount, tokenAmount, token } =
        await loadFixture(proposalExecutedNay);
      const duration = 8000001;
      await time.increase(duration);
      const beforeBalance = await token.balanceOf(firstAccount);
      await ll.connect(firstAccount).ltUnlock(_numLLT);
      const afterBalance = await token.balanceOf(firstAccount);

      await expect(afterBalance).to.be.greaterThan(beforeBalance);
      await expect(afterBalance).to.be.equal(tokenAmount);
    });

    it("Shouldn't be able to claim twice", async function () {
      const { ll, _numLLT, firstAccount, tokenAmount, token } =
        await loadFixture(proposalExecutedNay);
      const duration = 8000001;
      await time.increase(duration);
      await ll.connect(firstAccount).ltUnlock(_numLLT);
      const beforeBalance = await token.balanceOf(firstAccount);

      await expect(
        ll.connect(firstAccount).ltUnlock(_numLLT)
      ).to.be.revertedWithCustomError(ll, "Claimed()");
      const afterBalance = await token.balanceOf(firstAccount);
      await expect(afterBalance).to.be.equal(beforeBalance);
    });
   // not required
    // it ("Should send the correct amount of tokens after withdrawal", async function () {
    //     const {treasury} = await loadFixture(RektHolders);
    //     const {ll, _numLLT, firstAccount, tokenAmount, token} = await loadFixture(proposalExecutedYay);
    //     const treasuryBalance = await token.balanceOf(treasury);

    //     await expect(treasuryBalance).to.be.greaterThan(0);

    // });
  });
});
