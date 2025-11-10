// SPDX-License-Identifier: MIT
pragma solidity 0.8.19;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract Rekt is ERC20 {
    constructor() ERC20("REKT", "REKT") {
        _mint(msg.sender, 1000 * 10 ** 18);
    }
}