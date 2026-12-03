// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IEtchCircuitAdapter
/// @notice Stable adapter interface between EtchRegistry and any X Layer TapeOut Processor ABI.
/// @dev Decouples EtchRegistry from processor-specific calldata formats (uint256, bytes, uint8[]).
interface IEtchCircuitAdapter {
    function evaluateVerdict(uint256 circuitId, uint256 inputBits) external view returns (uint8 verdict);
    function processorAddress() external view returns (address);
}

/// @title ITapeOutProcessor
/// @notice The live X Layer TapeOut processor (a CPU's circuits contract, from the factory's cpuAt(i)).
/// @dev Verified against mainnet 2026-12-03: eval(uint256,bytes) returns (bytes), bits packed LSB-first
///      (bit i = byte[i >> 3] >> (i & 7) & 1) for inputs and outputs. Reverts for circuits with latches.
interface ITapeOutProcessor {
    function eval(uint256 circuitId, bytes calldata input) external view returns (bytes memory output);
}

/// @title TapeOutCircuitAdapter
/// @notice Translates Etch's canonical 6-bit state vector into the target TapeOut Processor call
///         and masks the 3-bit VerdictCode (0..7).
contract TapeOutCircuitAdapter is IEtchCircuitAdapter {
    address public immutable override processorAddress;

    constructor(address _processorAddress) {
        require(_processorAddress != address(0), "ETCH_ZERO_PROCESSOR");
        processorAddress = _processorAddress;
    }

    function evaluateVerdict(uint256 circuitId, uint256 inputBits) external view override returns (uint8 verdict) {
        // Mask strictly to 6-bit input domain (0..63)
        bytes memory out = ITapeOutProcessor(processorAddress).eval(circuitId, abi.encodePacked(uint8(inputBits & 0x3F)));
        require(out.length > 0, "ETCH_EMPTY_CIRCUIT_OUTPUT");
        // Mask strictly to 3-bit output verdict (0..7): y0 = bit 0, y1 = bit 1, y2 = bit 2
        verdict = uint8(out[0]) & 0x07;
    }
}

/// @title PureBooleanFallbackAdapter
/// @notice Deterministic on-chain adapter implementing the exact 6-input, 3-output EtchVerifyGate
///         Boolean algebra. Used for local Foundry testing or pre-tapeout dry runs before
///         swapping in the live TapeOutCircuitAdapter via EtchRegistry.setCircuitAdapter().
contract PureBooleanFallbackAdapter is IEtchCircuitAdapter {
    function processorAddress() external view override returns (address) {
        return address(this);
    }

    function evaluateVerdict(uint256, uint256 inputBits) external pure override returns (uint8 verdict) {
        uint256 E = (inputBits >> 0) & 1;
        uint256 N = (inputBits >> 1) & 1;
        uint256 C = (inputBits >> 2) & 1;
        uint256 P = (inputBits >> 3) & 1;
        uint256 A = (inputBits >> 4) & 1;
        uint256 W = (inputBits >> 5) & 1;

        uint256 y0 = E & ((1 - N) | A | (1 - C));
        uint256 y1 = E & ((1 - N) | ((1 - A) & (C ^ P)));
        uint256 y2 = E & ((1 - N) | A | (C & (P | (1 - W))));

        verdict = uint8((y2 << 2) | (y1 << 1) | y0);
    }
}
