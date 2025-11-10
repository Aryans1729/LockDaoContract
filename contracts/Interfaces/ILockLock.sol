// SPDX-License-Identifier: MIT
pragma solidity 0.8.19;

interface ILockLock {
    function balanceOf(address owner) external view returns (uint256);

    function getVotingPower(
        uint256 _tokenID
    ) external view returns (uint256 votingPower);

    function tokenOfOwnerByIndex(
        address owner,
        uint256 index
    ) external view returns (uint256);
}
