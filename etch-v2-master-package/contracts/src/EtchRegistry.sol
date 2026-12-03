// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./TapeOutCircuitAdapter.sol";

/// @title EtchRegistry
/// @notice Immortal proof-of-origin registry for physical goods on X Layer + TapeOut + TapeRelay.
/// @dev V2 Hardened Architecture:
///      1. Uses pluggable IEtchCircuitAdapter so X Layer TapeOut Processor ABI changes never
///         require redeploying the registry or migrating issued passports.
///      2. Circuit-Enforced State Transitions: BOTH passive reads (verifyPassportStatus) AND
///         active state transitions (claimPassport) consult EtchVerifyGate deterministically
///         to govern claim approval, duplicate clone traps, and brute-force locking.
contract EtchRegistry {
    // -------------------------------------------------------------------------
    // CONSTANTS — Canonical 3-bit Circuit Verdict Codes (EtchVerifyGate)
    // -------------------------------------------------------------------------
    uint8 public constant VERDICT_INVALID_UNKNOWN = 0;            // 000
    uint8 public constant VERDICT_AUTHENTIC_UNCLAIMED = 1;        // 001
    uint8 public constant VERDICT_AUTHENTIC_CLAIMED = 2;          // 010
    uint8 public constant VERDICT_CLAIM_APPROVED = 3;             // 011
    uint8 public constant VERDICT_CLONE_ALERT_DUPLICATE = 4;      // 100
    uint8 public constant VERDICT_CLONE_ALERT_BRUTEFORCE = 5;     // 101
    uint8 public constant VERDICT_AUTHENTIC_EXPIRED_WARRANTY = 6; // 110
    uint8 public constant VERDICT_REVOKED_VOID = 7;               // 111

    uint8 public constant MAX_FAILED_ATTEMPTS = 3;

    // Anomaly types emitted for Brand Anti-Counterfeit Radar
    uint8 public constant ANOMALY_WRONG_PIN = 1;
    uint8 public constant ANOMALY_DUPLICATE_CLAIM = 2;
    uint8 public constant ANOMALY_BRUTEFORCE_LOCKED = 3;

    // -------------------------------------------------------------------------
    // STATE VARIABLES
    // -------------------------------------------------------------------------
    address public owner;
    address public relayer;
    IEtchCircuitAdapter public circuitAdapter;
    uint256 public verifyCircuitId;
    uint256 public issuanceFeeWei;

    struct Brand {
        string name;
        string originLocation;
        address containerAddress; // TapeOut ERC-6551 Circuit Container owning DeWEB viewer
        bool isActive;
        uint64 registeredAt;
    }

    struct Passport {
        bytes32 serialHash;        // keccak256(abi.encodePacked(brandAddr, serialId))
        address brand;
        string productName;
        string materialSpec;
        string tapeRelayManifest;  // TapeRelay manifest ID for macro photos & craft clip
        bytes32 pinHash;           // keccak256(abi.encodePacked(serialHash, normalizedPinRaw, salt))
        bytes32 salt;              // Unique 32-byte per-item salt
        bytes32 ownerCommitment;   // keccak256(abi.encodePacked(serialHash, transferSecret))
        string ownerDisplayLabel;  // Consumer chosen display alias (e.g. "A. Wijaya")
        // Tightly packed metadata & flags
        uint64 manufacturedAt;
        uint64 warrantyExpiresAt;
        uint64 claimedAt;
        uint16 transferCount;
        uint8 failedClaimAttempts;
        bool isClaimed;
        bool isRevoked;
    }

    struct TransferRecord {
        string fromLabel;
        string toLabel;
        uint64 transferredAt;
        bytes32 txNoteHash;
    }

    mapping(address => Brand) public brands;
    mapping(bytes32 => Passport) public passports;
    mapping(bytes32 => TransferRecord[]) private provenanceHistory;

    // -------------------------------------------------------------------------
    // EVENTS
    // -------------------------------------------------------------------------
    event BrandRegistered(address indexed brand, string name, string originLocation, address containerAddress);
    event PassportIssued(
        bytes32 indexed serialHash,
        address indexed brand,
        string productName,
        string tapeRelayManifest,
        uint64 warrantyExpiresAt
    );
    event PassportClaimed(
        bytes32 indexed serialHash,
        address indexed brand,
        string ownerDisplayLabel,
        uint64 claimedAt,
        uint8 circuitVerdict
    );
    event OwnershipTransferred(
        bytes32 indexed serialHash,
        address indexed brand,
        string fromLabel,
        string toLabel,
        uint16 transferCount
    );
    event PassportRevoked(bytes32 indexed serialHash, address indexed brand, string reason);
    event AnomalyDetected(
        bytes32 indexed serialHash,
        address indexed brand,
        uint8 anomalyType,
        uint8 totalFailedAttempts,
        uint8 circuitVerdict,
        uint64 timestamp
    );
    event RelayerUpdated(address indexed oldRelayer, address indexed newRelayer);
    event CircuitAdapterUpdated(address indexed adapter, address indexed processor, uint256 circuitId);
    event IssuanceFeeUpdated(uint256 newFeeWei);

    // -------------------------------------------------------------------------
    // MODIFIERS
    // -------------------------------------------------------------------------
    modifier onlyOwner() {
        require(msg.sender == owner, "ETCH_NOT_OWNER");
        _;
    }

    modifier onlyRelayer() {
        require(msg.sender == relayer || msg.sender == owner, "ETCH_NOT_RELAYER");
        _;
    }

    modifier onlyActiveBrand() {
        require(brands[msg.sender].isActive, "ETCH_BRAND_NOT_REGISTERED");
        _;
    }

    // -------------------------------------------------------------------------
    // CONSTRUCTOR
    // -------------------------------------------------------------------------
    constructor(
        address _relayer,
        address _circuitAdapter,
        uint256 _verifyCircuitId,
        uint256 _issuanceFeeWei
    ) {
        require(_relayer != address(0), "ETCH_ZERO_RELAYER");
        require(_circuitAdapter != address(0), "ETCH_ZERO_ADAPTER");
        owner = msg.sender;
        relayer = _relayer;
        circuitAdapter = IEtchCircuitAdapter(_circuitAdapter);
        verifyCircuitId = _verifyCircuitId;
        issuanceFeeWei = _issuanceFeeWei;
    }

    // -------------------------------------------------------------------------
    // BRAND MANAGEMENT & ISSUANCE
    // -------------------------------------------------------------------------
    function registerBrand(
        string calldata _name,
        string calldata _originLocation,
        address _containerAddress
    ) external {
        require(bytes(_name).length > 0 && bytes(_name).length <= 120, "ETCH_INVALID_NAME");
        brands[msg.sender] = Brand({
            name: _name,
            originLocation: _originLocation,
            containerAddress: _containerAddress,
            isActive: true,
            registeredAt: uint64(block.timestamp)
        });
        emit BrandRegistered(msg.sender, _name, _originLocation, _containerAddress);
    }

    function issuePassport(
        bytes32 _serialHash,
        string calldata _productName,
        string calldata _materialSpec,
        string calldata _tapeRelayManifest,
        bytes32 _pinHash,
        bytes32 _salt,
        uint64 _manufacturedAt,
        uint64 _warrantyDurationSeconds
    ) external payable onlyActiveBrand {
        require(msg.value >= issuanceFeeWei, "ETCH_INSUFFICIENT_FEE");
        require(_serialHash != bytes32(0), "ETCH_ZERO_SERIAL");
        require(_pinHash != bytes32(0), "ETCH_ZERO_PIN_HASH");
        require(bytes(_productName).length > 0, "ETCH_EMPTY_PRODUCT");
        require(bytes(_tapeRelayManifest).length > 0, "ETCH_EMPTY_MANIFEST");
        require(passports[_serialHash].brand == address(0), "ETCH_SERIAL_ALREADY_EXISTS");

        uint64 expiresAt = uint64(block.timestamp) + _warrantyDurationSeconds;

        passports[_serialHash] = Passport({
            serialHash: _serialHash,
            brand: msg.sender,
            productName: _productName,
            materialSpec: _materialSpec,
            tapeRelayManifest: _tapeRelayManifest,
            pinHash: _pinHash,
            salt: _salt,
            ownerCommitment: bytes32(0),
            ownerDisplayLabel: "",
            manufacturedAt: _manufacturedAt,
            warrantyExpiresAt: expiresAt,
            claimedAt: 0,
            transferCount: 0,
            failedClaimAttempts: 0,
            isClaimed: false,
            isRevoked: false
        });

        emit PassportIssued(_serialHash, msg.sender, _productName, _tapeRelayManifest, expiresAt);
    }

    function revokePassport(bytes32 _serialHash, string calldata _reason) external {
        Passport storage p = passports[_serialHash];
        require(p.brand == msg.sender, "ETCH_NOT_ISSUING_BRAND");
        require(!p.isRevoked, "ETCH_ALREADY_REVOKED");
        p.isRevoked = true;
        emit PassportRevoked(_serialHash, msg.sender, _reason);
    }

    function resetFailedAttempts(bytes32 _serialHash) external {
        Passport storage p = passports[_serialHash];
        require(p.brand == msg.sender, "ETCH_NOT_ISSUING_BRAND");
        p.failedClaimAttempts = 0;
    }

    // -------------------------------------------------------------------------
    // CIRCUIT-ENFORCED CLAIM, CLONE TRAP & SECONDARY TRANSFER
    // -------------------------------------------------------------------------

    /// @notice Executes consumer first-claim governed directly by the TapeOut EtchVerifyGate circuit.
    /// @dev The TapeOut circuit evaluates the 6-bit state vector (including PIN verification bit b3)
    ///      and dictates whether ownership is granted (011), duplicate clone is flagged (100),
    ///      brute-force lock is active (101), or passport is void (111).
    function claimPassport(
        bytes32 _serialHash,
        string calldata _normalizedPinRaw,
        bytes32 _newOwnerCommitment,
        string calldata _ownerDisplayLabel
    ) external onlyRelayer returns (uint8 verdictCode) {
        Passport storage p = passports[_serialHash];
        require(p.brand != address(0), "ETCH_PASSPORT_NOT_FOUND");
        require(_newOwnerCommitment != bytes32(0), "ETCH_ZERO_COMMITMENT");

        // Check cryptographic PIN commitment
        bool pinMatches = keccak256(abi.encodePacked(_serialHash, _normalizedPinRaw, p.salt)) == p.pinHash;

        // For an already-claimed passport, ANY claim submission sets intent bit b3 = 1
        // so EtchVerifyGate deterministically triggers VERDICT_CLONE_ALERT_DUPLICATE (100)
        // unless revoked (111) or brute-force locked (101) takes higher precedence.
        bool pinContextBit = p.isClaimed ? true : pinMatches;

        uint256 inputBits = encodeCircuitInputs(_serialHash, pinContextBit);
        verdictCode = circuitAdapter.evaluateVerdict(verifyCircuitId, inputBits);

        // Circuit Decision 1: Revoked (111)
        if (verdictCode == VERDICT_REVOKED_VOID) {
            revert("ETCH_PASSPORT_REVOKED");
        }

        // Circuit Decision 2: Already Brute-Force Locked (101)
        if (verdictCode == VERDICT_CLONE_ALERT_BRUTEFORCE) {
            emit AnomalyDetected(
                _serialHash,
                p.brand,
                ANOMALY_BRUTEFORCE_LOCKED,
                p.failedClaimAttempts,
                verdictCode,
                uint64(block.timestamp)
            );
            return verdictCode;
        }

        // Circuit Decision 3: Duplicate Claim Clone Trap (100)
        if (verdictCode == VERDICT_CLONE_ALERT_DUPLICATE) {
            unchecked {
                if (p.failedClaimAttempts < type(uint8).max) {
                    p.failedClaimAttempts += 1;
                }
            }
            emit AnomalyDetected(
                _serialHash,
                p.brand,
                ANOMALY_DUPLICATE_CLAIM,
                p.failedClaimAttempts,
                verdictCode,
                uint64(block.timestamp)
            );
            return verdictCode;
        }

        // Circuit Decision 4: Valid First-Time Claim Approved (011)
        if (verdictCode == VERDICT_CLAIM_APPROVED) {
            string memory label = bytes(_ownerDisplayLabel).length > 0 ? _ownerDisplayLabel : "Verified Owner";
            p.isClaimed = true;
            p.claimedAt = uint64(block.timestamp);
            p.ownerCommitment = _newOwnerCommitment;
            p.ownerDisplayLabel = label;

            provenanceHistory[_serialHash].push(TransferRecord({
                fromLabel: brands[p.brand].name,
                toLabel: label,
                transferredAt: uint64(block.timestamp),
                txNoteHash: keccak256("INITIAL_RETAIL_CLAIM")
            }));

            emit PassportClaimed(_serialHash, p.brand, label, p.claimedAt, verdictCode);
            return verdictCode;
        }

        // Circuit Decision 5: Unclaimed but PIN did not match (001) -> increment counter & re-evaluate circuit
        p.failedClaimAttempts += 1;
        uint256 postFailBits = encodeCircuitInputs(_serialHash, false);
        uint8 postFailVerdict = circuitAdapter.evaluateVerdict(verifyCircuitId, postFailBits);

        uint8 anomalyType = postFailVerdict == VERDICT_CLONE_ALERT_BRUTEFORCE
            ? ANOMALY_BRUTEFORCE_LOCKED
            : ANOMALY_WRONG_PIN;

        emit AnomalyDetected(
            _serialHash,
            p.brand,
            anomalyType,
            p.failedClaimAttempts,
            postFailVerdict,
            uint64(block.timestamp)
        );
        return postFailVerdict;
    }

    function transferOwnership(
        bytes32 _serialHash,
        string calldata _currentTransferSecret,
        bytes32 _nextOwnerCommitment,
        string calldata _nextOwnerDisplayLabel
    ) external onlyRelayer {
        Passport storage p = passports[_serialHash];
        require(p.brand != address(0), "ETCH_PASSPORT_NOT_FOUND");
        require(p.isClaimed && !p.isRevoked, "ETCH_INVALID_TRANSFER_STATE");
        require(_nextOwnerCommitment != bytes32(0), "ETCH_ZERO_COMMITMENT");

        bytes32 checkCommitment = keccak256(abi.encodePacked(_serialHash, _currentTransferSecret));
        require(checkCommitment == p.ownerCommitment, "ETCH_INVALID_OWNER_SECRET");

        string memory prevLabel = p.ownerDisplayLabel;
        string memory nextLabel = bytes(_nextOwnerDisplayLabel).length > 0
            ? _nextOwnerDisplayLabel
            : "Verified Collector";

        p.ownerCommitment = _nextOwnerCommitment;
        p.ownerDisplayLabel = nextLabel;
        p.transferCount += 1;

        provenanceHistory[_serialHash].push(TransferRecord({
            fromLabel: prevLabel,
            toLabel: nextLabel,
            transferredAt: uint64(block.timestamp),
            txNoteHash: keccak256("SECONDARY_RESALE")
        }));

        emit OwnershipTransferred(_serialHash, p.brand, prevLabel, nextLabel, p.transferCount);
    }

    // -------------------------------------------------------------------------
    // DETERMINISTIC TAPEOUT CIRCUIT VERIFICATION VIEWS (ZERO-WALLET DEWEB READS)
    // -------------------------------------------------------------------------

    function encodeCircuitInputs(bytes32 _serialHash, bool _pinContextBit) public view returns (uint256 bits) {
        Passport memory p = passports[_serialHash];
        if (p.brand == address(0)) return 0;

        uint256 b0 = 1; // serialExists
        uint256 b1 = p.isRevoked ? 0 : 1; // isNotRevoked
        uint256 b2 = p.isClaimed ? 1 : 0; // alreadyClaimed
        uint256 b3 = _pinContextBit ? 1 : 0; // pinMatchOrClaimIntent
        uint256 b4 = p.failedClaimAttempts >= MAX_FAILED_ATTEMPTS ? 1 : 0; // attemptThresholdHit
        uint256 b5 = block.timestamp <= p.warrantyExpiresAt ? 1 : 0; // withinWarranty

        bits = b0 | (b1 << 1) | (b2 << 2) | (b3 << 3) | (b4 << 4) | (b5 << 5);
    }

    /// @notice Primary read-only verification entry point called by Air-Gapped DeWEB Mobile Passport.
    function verifyPassportStatus(bytes32 _serialHash) external view returns (uint8 verdict) {
        uint256 bits = encodeCircuitInputs(_serialHash, false);
        return circuitAdapter.evaluateVerdict(verifyCircuitId, bits);
    }

    /// @notice Full audit view returning exact 6-bit input vector + circuit proof metadata for third-party verifiers.
    function verifyPassportDetailed(bytes32 _serialHash)
        external
        view
        returns (
            uint8 verdict,
            uint256 inputBits,
            address adapterAddr,
            address processorAddr,
            uint256 circuitId
        )
    {
        inputBits = encodeCircuitInputs(_serialHash, false);
        verdict = circuitAdapter.evaluateVerdict(verifyCircuitId, inputBits);
        adapterAddr = address(circuitAdapter);
        processorAddr = circuitAdapter.processorAddress();
        circuitId = verifyCircuitId;
    }

    function getProvenance(bytes32 _serialHash) external view returns (TransferRecord[] memory) {
        return provenanceHistory[_serialHash];
    }

    // -------------------------------------------------------------------------
    // ADMIN CONFIGURATION (HOT-SWAP ADAPTER WITHOUT MIGRATING REGISTRY)
    // -------------------------------------------------------------------------
    function setRelayer(address _newRelayer) external onlyOwner {
        require(_newRelayer != address(0), "ETCH_ZERO_RELAYER");
        emit RelayerUpdated(relayer, _newRelayer);
        relayer = _newRelayer;
    }

    function setCircuitAdapter(address _newAdapter, uint256 _circuitId) external onlyOwner {
        require(_newAdapter != address(0), "ETCH_ZERO_ADAPTER");
        circuitAdapter = IEtchCircuitAdapter(_newAdapter);
        verifyCircuitId = _circuitId;
        emit CircuitAdapterUpdated(_newAdapter, circuitAdapter.processorAddress(), _circuitId);
    }

    function setIssuanceFee(uint256 _newFeeWei) external onlyOwner {
        issuanceFeeWei = _newFeeWei;
        emit IssuanceFeeUpdated(_newFeeWei);
    }

    function withdrawFees(address payable _to) external onlyOwner {
        require(_to != address(0), "ETCH_ZERO_RECIPIENT");
        uint256 bal = address(this).balance;
        (bool ok, ) = _to.call{value: bal}("");
        require(ok, "ETCH_WITHDRAW_FAILED");
    }
}
