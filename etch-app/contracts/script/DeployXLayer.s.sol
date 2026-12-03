// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import "../src/EtchRegistry.sol";
import "../src/TapeOutCircuitAdapter.sol";

contract DeployXLayer is Script {
    function run() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address relayerAddr = vm.envAddress("RELAYER_PUBLIC_ADDRESS");
        address tapeOutProcessor = vm.envOr("TAPEOUT_PROCESSOR_ADDRESS", address(0));
        uint256 circuitId = vm.envOr("TAPEOUT_CIRCUIT_ID", uint256(0));
        uint256 issuanceFeeWei = vm.envOr("ISSUANCE_FEE_WEI", uint256(0));

        vm.startBroadcast(deployerKey);

        address adapterAddr;
        if (tapeOutProcessor != address(0)) {
            TapeOutCircuitAdapter liveAdapter = new TapeOutCircuitAdapter(tapeOutProcessor);
            adapterAddr = address(liveAdapter);
        } else {
            // Safe dry-run fallback; hot-swap to TapeOutCircuitAdapter via setCircuitAdapter() once taped out
            PureBooleanFallbackAdapter fb = new PureBooleanFallbackAdapter();
            adapterAddr = address(fb);
        }

        EtchRegistry registry = new EtchRegistry(
            relayerAddr,
            adapterAddr,
            circuitId,
            issuanceFeeWei
        );
        vm.stopBroadcast();

        console2.log("Circuit Adapter deployed on X Layer at:", adapterAddr);
        console2.log("EtchRegistry deployed on X Layer at:", address(registry));
        console2.log("Relayer:", relayerAddr);
        console2.log("TapeOut Processor:", tapeOutProcessor);
        console2.log("Circuit ID:", circuitId);
    }
}
