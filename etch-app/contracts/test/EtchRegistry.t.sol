// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../src/EtchRegistry.sol";
import "../src/TapeOutCircuitAdapter.sol";

contract MockXLayerTapeOutProcessor is ITapeOutProcessor {
    // Mirrors the live processor ABI: one input byte in, one output byte out, LSB-first.
    function eval(uint256, bytes calldata input) external pure override returns (bytes memory) {
        uint256 inputBits = uint8(input[0]);
        uint256 E = (inputBits >> 0) & 1;
        uint256 N = (inputBits >> 1) & 1;
        uint256 C = (inputBits >> 2) & 1;
        uint256 P = (inputBits >> 3) & 1;
        uint256 A = (inputBits >> 4) & 1;
        uint256 W = (inputBits >> 5) & 1;
        uint256 y0 = E & ((1 - N) | A | (1 - C));
        uint256 y1 = E & ((1 - N) | ((1 - A) & (C ^ P)));
        uint256 y2 = E & ((1 - N) | A | (C & (P | (1 - W))));
        return abi.encodePacked(uint8((y2 << 2) | (y1 << 1) | y0));
    }
}

contract EtchRegistryTest is Test {
    EtchRegistry public registry;
    MockXLayerTapeOutProcessor public processor;
    TapeOutCircuitAdapter public adapter;
    PureBooleanFallbackAdapter public fallbackAdapter;

    address public owner = address(0xA11CE);
    address public relayer = address(0xBEEF);
    address public brand = address(0xB4A4D);
    address public container = address(0xC047A1);
    address public attacker = address(0xBAD);

    bytes32 public serialHash;
    bytes32 public salt = keccak256("random-salt-0042");
    string public rawPin = "7K9M2X4P";
    bytes32 public pinHash;
    string public owner1Secret = "ET-94F2-K8B1-X3M7";
    bytes32 public owner1Commitment;

    function setUp() public {
        vm.warp(1_800_000_000); // forge starts at timestamp 1; `block.timestamp - 1 days` below would underflow
        vm.startPrank(owner);
        processor = new MockXLayerTapeOutProcessor();
        adapter = new TapeOutCircuitAdapter(address(processor));
        fallbackAdapter = new PureBooleanFallbackAdapter();
        registry = new EtchRegistry(relayer, address(adapter), 42, 0);
        vm.stopPrank();

        vm.prank(brand);
        registry.registerBrand("Atelier Perak Nusantara", "Kotagede, Yogyakarta", container);

        serialHash = keccak256(abi.encodePacked(brand, "KTG-SLV-2026-0042"));
        pinHash = keccak256(abi.encodePacked(serialHash, rawPin, salt));
        owner1Commitment = keccak256(abi.encodePacked(serialHash, owner1Secret));

        vm.prank(brand);
        registry.issuePassport(
            serialHash,
            "Hand-Forged 925 Sterling Signet Ring",
            "925 Sterling Silver, 14.2g",
            "tr_manifest_0042",
            pinHash,
            salt,
            uint64(block.timestamp - 1 days),
            365 days
        );
    }

    function test_DetailedVerificationReturnsExactCircuitProof() public view {
        (uint8 verdict, uint256 inputBits, address adapterAddr, address procAddr, uint256 circuitId) =
            registry.verifyPassportDetailed(serialHash);
        assertEq(verdict, registry.VERDICT_AUTHENTIC_UNCLAIMED());
        assertEq(inputBits, 35); // b0=1, b1=1, b2=0, b3=0, b4=0, b5=1 -> 0b100011 = 35
        assertEq(adapterAddr, address(adapter));
        assertEq(procAddr, address(processor));
        assertEq(circuitId, 42);
    }

    function test_CircuitEnforcedClaimAndCloneTrap() public {
        // 1. Valid claim governed by EtchVerifyGate (returns 011 = 3)
        vm.prank(relayer);
        uint8 claimVerdict = registry.claimPassport(serialHash, rawPin, owner1Commitment, "A. Wijaya");
        assertEq(claimVerdict, registry.VERDICT_CLAIM_APPROVED());
        assertEq(registry.verifyPassportStatus(serialHash), registry.VERDICT_AUTHENTIC_CLAIMED());

        // 2. Counterfeiter tries to re-claim copied QR -> EtchVerifyGate returns 100 (4)
        vm.prank(relayer);
        uint8 cloneVerdict = registry.claimPassport(serialHash, "WRONGPIN", keccak256("fake"), "Fake");
        assertEq(cloneVerdict, registry.VERDICT_CLONE_ALERT_DUPLICATE());
    }

    function test_CircuitEnforcedBruteForceLock() public {
        vm.startPrank(relayer);
        assertEq(registry.claimPassport(serialHash, "AAAA1111", owner1Commitment, "G1"), 1);
        assertEq(registry.claimPassport(serialHash, "BBBB2222", owner1Commitment, "G2"), 1);
        assertEq(registry.claimPassport(serialHash, "CCCC3333", owner1Commitment, "G3"), 5);
        // Even with valid PIN after lock, circuit still blocks with 101 (5)
        assertEq(registry.claimPassport(serialHash, rawPin, owner1Commitment, "Late"), 5);
        vm.stopPrank();
    }

    function test_HotSwapCircuitAdapterWithoutRedeployingRegistry() public {
        vm.prank(owner);
        registry.setCircuitAdapter(address(fallbackAdapter), 99);

        (uint8 verdict, , address adapterAddr, , uint256 circuitId) = registry.verifyPassportDetailed(serialHash);
        assertEq(verdict, registry.VERDICT_AUTHENTIC_UNCLAIMED());
        assertEq(adapterAddr, address(fallbackAdapter));
        assertEq(circuitId, 99);
    }

    function test_SecondaryResaleAndRevocation() public {
        vm.prank(relayer);
        registry.claimPassport(serialHash, rawPin, owner1Commitment, "A. Wijaya");

        string memory owner2Secret = "ET-22AA-77BB-99CC";
        bytes32 owner2Commitment = keccak256(abi.encodePacked(serialHash, owner2Secret));

        vm.prank(relayer);
        registry.transferOwnership(serialHash, owner1Secret, owner2Commitment, "D. Santoso");
        assertEq(registry.getProvenance(serialHash).length, 2);

        vm.prank(brand);
        registry.revokePassport(serialHash, "RECALLED");
        assertEq(registry.verifyPassportStatus(serialHash), registry.VERDICT_REVOKED_VOID());
    }

    function test_Exhaustive64VectorsAdapterMatchesFallback() public view {
        for (uint256 i = 0; i < 64; i++) {
            uint8 vLive = adapter.evaluateVerdict(42, i);
            uint8 vFallback = fallbackAdapter.evaluateVerdict(42, i);
            assertEq(vLive, vFallback);
        }
    }

    // QA-01: duplicate serial rejected, a fresh serial still issues
    function test_DuplicateSerialRejected() public {
        vm.prank(brand);
        vm.expectRevert(bytes("ETCH_SERIAL_ALREADY_EXISTS"));
        registry.issuePassport(serialHash, "Copy", "", "tr", pinHash, salt, 0, 0);

        bytes32 other = keccak256(abi.encodePacked(brand, "KTG-SLV-2026-0043"));
        vm.prank(brand);
        registry.issuePassport(other, "Ring 43", "", "tr", pinHash, salt, 0, 0);
        assertEq(registry.verifyPassportStatus(other), registry.VERDICT_AUTHENTIC_UNCLAIMED());
    }

    // QA-16: the relayer key can never issue or revoke
    function test_RelayerCannotIssueOrRevoke() public {
        vm.startPrank(relayer);
        vm.expectRevert(bytes("ETCH_BRAND_NOT_REGISTERED"));
        registry.issuePassport(keccak256("x"), "Fake", "", "tr", pinHash, salt, 0, 0);
        vm.expectRevert(bytes("ETCH_NOT_ISSUING_BRAND"));
        registry.revokePassport(serialHash, "hijack");
        vm.stopPrank();
        vm.prank(attacker);
        vm.expectRevert(bytes("ETCH_NOT_ISSUING_BRAND"));
        registry.revokePassport(serialHash, "hijack");
    }

    // QA-17: claimed passport moves 010 -> 110 once the warranty lapses
    function test_WarrantyExpiry() public {
        vm.prank(relayer);
        registry.claimPassport(serialHash, rawPin, owner1Commitment, "A. Wijaya");
        assertEq(registry.verifyPassportStatus(serialHash), registry.VERDICT_AUTHENTIC_CLAIMED());
        vm.warp(block.timestamp + 366 days);
        assertEq(registry.verifyPassportStatus(serialHash), registry.VERDICT_AUTHENTIC_EXPIRED_WARRANTY());
    }
}
