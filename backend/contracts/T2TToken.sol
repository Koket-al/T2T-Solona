// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title T2T Token
 * @notice ERC-20 reward token for the T2T recycling ecosystem.
 * Users collect points by scanning caps (sip & earn) and recycling bottles
 * at smart bins. The backend converts those points into T2T tokens by
 * minting them to the platform treasury wallet. Users then spend tokens
 * on marketplace items and lottery tickets inside the app.
 */
contract T2TToken {
    string public name = "Trash to Token";
    string public symbol = "T2T";
    uint8 public decimals = 18;

    address public owner;
    uint256 public totalSupply;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed tokenOwner, address indexed spender, uint256 value);
    event Mint(address indexed to, uint256 value, string reason);

    modifier onlyOwner() {
        require(msg.sender == owner, "Only the contract owner can do this");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    /// @notice Standard ERC-20 transfer
    function transfer(address to, uint256 value) public returns (bool) {
        _transfer(msg.sender, to, value);
        return true;
    }

    /// @notice Standard ERC-20 approve
    function approve(address spender, uint256 value) public returns (bool) {
        allowance[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    /// @notice Standard ERC-20 transferFrom
    function transferFrom(address from, address to, uint256 value) public returns (bool) {
        require(allowance[from][msg.sender] >= value, "Allowance too low");
        allowance[from][msg.sender] -= value;
        _transfer(from, to, value);
        return true;
    }

    /// @notice Mint new tokens. Only the owner (backend treasury wallet) can mint.
    function mint(address to, uint256 value, string calldata reason) external onlyOwner {
        totalSupply += value;
        balanceOf[to] += value;
        emit Transfer(address(0), to, value);
        emit Mint(to, value, reason);
    }

    /// @notice Burn tokens from the treasury (e.g. when tokens are redeemed)
    function burn(uint256 value) external onlyOwner {
        require(balanceOf[msg.sender] >= value, "Not enough tokens");
        totalSupply -= value;
        balanceOf[msg.sender] -= value;
        emit Transfer(msg.sender, address(0), value);
    }

    function _transfer(address from, address to, uint256 value) internal {
        require(to != address(0), "Cannot send to zero address");
        require(balanceOf[from] >= value, "Not enough tokens");
        balanceOf[from] -= value;
        balanceOf[to] += value;
        emit Transfer(from, to, value);
    }
}
