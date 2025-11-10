//RektLock.test
const {
    time,
    loadFixture,
  } = require("@nomicfoundation/hardhat-toolbox/network-helpers");
const { anyValue } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");
const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("RektLock", function () {
    const deployRektLock = async () => {
        const [owner, firstAccount, secondAccount] = await ethers.getSigners();
        const baseURI = "baseURI";
        const RektToken = await ethers.getContractFactory("Rekt");
        const rektToken = await RektToken.deploy();
        const rektTokenAddress = await rektToken.getAddress();

        const RektLock = await ethers.getContractFactory("LockingModule");
        const rektLock = await RektLock.deploy(baseURI, rektTokenAddress);
        const rektLockAddress = await rektLock.getAddress();
        return {rektLock, rektToken, owner, firstAccount, secondAccount, rektLockAddress};
    }

    describe("Lock", function () {
        it("Should fail on zero lock amount", async function () {

          const { rektLock, firstAccount } = await loadFixture(deployRektLock);
          const amount = 0;
          const duration = 8000000;
          await expect(rektLock.connect(firstAccount).lock(amount, duration)).to.be.revertedWithCustomError(
            rektLock,
            "InvalidAmount()"
          );

        });

        it("Should fail locking more Rekt than owned", async function () {

          const { rektLock, firstAccount, rektToken } = await loadFixture(deployRektLock);
          const tokenAmount = 20;
          await rektToken.transfer(firstAccount, tokenAmount);

          const amount = 30;
          const duration = 8000000;
          await expect(rektLock.connect(firstAccount).lock(amount, duration)).to.be.revertedWithCustomError(
            rektLock,
            "InsufficientFunds")
            .withArgs(tokenAmount, amount);

        });

        it("Should fail if duration exceeds maximum duration", async function () {
            // MINDURATION = 7_776_000; //3 Months = 7,776,000;
            // MAXDURATION = 31_104_000; //12 Months = 31104000;

          const { rektLock, firstAccount, rektToken } = await loadFixture(deployRektLock);
          const tokenAmount = 20;
          await rektToken.transfer(firstAccount, tokenAmount);

          const duration = 31104001;
          await expect(rektLock.connect(firstAccount).lock(tokenAmount, duration)).to.be.revertedWithCustomError(
            rektLock,
            "InvalidDuration()"
            );
        });

        it("Should fail if duration exceeds minimum duration", async function () {

          const { rektLock, firstAccount, rektToken } = await loadFixture(deployRektLock);
          const tokenAmount = 20;
          await rektToken.transfer(firstAccount, tokenAmount);

          const duration = 7775999;
          await expect(rektLock.connect(firstAccount).lock(tokenAmount, duration)).to.be.revertedWithCustomError(
            rektLock,
            "InvalidDuration()"
            );
        });

        it("Shouldn't revert with the right parameters", async function () {

          const { rektLock, firstAccount, rektToken, rektLockAddress } = await loadFixture(deployRektLock);
          const tokenAmount = 20;
          await rektToken.transfer(firstAccount, tokenAmount);

          const duration = 8000000;
          await rektToken.connect(firstAccount).approve(rektLockAddress, tokenAmount);
          await expect(rektLock.connect(firstAccount).lock(tokenAmount, duration)).not.to.be.reverted;

        });

        it("Should mint an NFT after locking", async function () {

            const { rektLock, firstAccount, rektToken, rektLockAddress } = await loadFixture(deployRektLock);
            const tokenAmount = 20;
            await rektToken.transfer(firstAccount, tokenAmount);
  
            const duration = 8000000;

            const initBalance = await rektLock.balanceOf(firstAccount);

            await rektToken.connect(firstAccount).approve(rektLockAddress, tokenAmount);
            await rektLock.connect(firstAccount).lock(tokenAmount, duration);
            const finalBalance = await rektLock.balanceOf(firstAccount);

            await expect(finalBalance).to.be.greaterThan(initBalance);
  
        });

        it("Should have the appropriate locked amount", async function () {

            const { rektLock, firstAccount, rektToken, rektLockAddress } = await loadFixture(deployRektLock);
            const tokenAmount = 20;
            await rektToken.transfer(firstAccount, tokenAmount);
  
            const duration = 8000000;

            await rektToken.connect(firstAccount).approve(rektLockAddress, tokenAmount);
            await rektLock.connect(firstAccount).lock(tokenAmount, duration);
            const tokenId = await rektLock.tokenOfOwnerByIndex(firstAccount, 0);

            await expect((await rektLock.tokenIDLockedDetails(tokenId))[2]).to.be.equal(tokenAmount);
        });
    
        
    });

    describe ("Unlock", function () {
        let _rektLock;
        let _firstAccount;
        let _secondAccount;
        let _rektToken;
        let _rektLockAddress;
        let duration;
        let tokenAmount;
        let tokenId;
        let _owner;

        beforeEach(async function () {
            const { rektLock, firstAccount, secondAccount, owner, rektToken, rektLockAddress } = await loadFixture(deployRektLock);
            _rektLock = rektLock;
            _firstAccount = firstAccount;
            _secondAccount = secondAccount;
            _owner = owner;
            _rektToken = rektToken;
            _rektLockAddress = rektLockAddress;
            tokenAmount = 20;
            await rektToken.transfer(firstAccount, tokenAmount);
  
            duration = 8000000;

            await rektToken.connect(firstAccount).approve(rektLockAddress, tokenAmount);
            await rektLock.connect(firstAccount).lock(tokenAmount, duration);
            tokenId = await rektLock.tokenOfOwnerByIndex(firstAccount, 0);
        });

        it("Shouldn't unlock till deadline", async function () {
            await expect(_rektLock.connect(_firstAccount).unlock(tokenId)).
            to.be.revertedWithCustomError(
                _rektLock,
                "NotDeadline()"
            );
        });

        it("Should revert if a different NFT owner tries to unlock", async function () {
            const endTime = (await _rektLock.tokenIDLockedDetails(tokenId))[1];
            await time.increaseTo(endTime);
            await expect(_rektLock.connect(_owner).unlock(tokenId)).
            to.be.revertedWithCustomError(
                _rektLock,
                "NotOwner()"
            );
            await _rektLock.connect(_firstAccount).transferFrom(_firstAccount, _secondAccount, tokenId);
            await expect(_rektLock.connect(_firstAccount).unlock(tokenId)).
            to.be.revertedWithCustomError(
                _rektLock,
                "NotOwner()"
            );
        });

        it("Shouldn't revert if the correct owner unlocks at deadline", async function () {
            const endTime = (await _rektLock.tokenIDLockedDetails(tokenId))[1];
            await time.increaseTo(endTime);
            await expect(_rektLock.connect(_firstAccount).unlock(tokenId)).
            not.to.be.reverted
        });

        it("Shouldn't revert if the correct owner unlocks at deadline after selling the NFT", async function () {
            const endTime = (await _rektLock.tokenIDLockedDetails(tokenId))[1];
            await time.increaseTo(endTime);
            await _rektLock.connect(_firstAccount).transferFrom(_firstAccount, _secondAccount, tokenId);
            await expect(_rektLock.connect(_secondAccount).unlock(tokenId)).
            not.to.be.reverted
        });

        it("Should release correct amount after unlocking", async function () {
            const endTime = (await _rektLock.tokenIDLockedDetails(tokenId))[1];
            await time.increaseTo(endTime);
            await _rektLock.connect(_firstAccount).transferFrom(_firstAccount, _secondAccount, tokenId);
            const initBalance = await _rektToken.balanceOf(_secondAccount);
            await expect(initBalance).to.be.equal(0);
            await expect(_rektLock.connect(_secondAccount).unlock(tokenId)).
            not.to.be.reverted;
            const finalBalance = await _rektToken.balanceOf(_secondAccount);
            await expect(finalBalance).to.be.greaterThan(initBalance);
            await expect(finalBalance).to.be.equal(tokenAmount);
        });

    })
});
