// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Decentralized Healthcare Data Exchange
/// @notice Stores only metadata, cryptographic hashes and consent state on-chain.
///         Actual clinical payloads should remain encrypted off-chain.
contract HealthcareDataExchange {
    address public owner;

    struct Provider {
        string organizationHash;
        bool verified;
        uint64 registeredAt;
    }

    struct HealthRecord {
        uint256 id;
        address patient;
        string recordHash;
        string encryptedUri;
        string recordType;
        uint64 createdAt;
        bool active;
    }

    struct Consent {
        address patient;
        address provider;
        uint256 recordId;
        string purpose;
        uint64 grantedAt;
        uint64 expiresAt;
        bool canView;
        bool canShare;
        bool active;
    }

    struct AccessLog {
        address actor;
        address patient;
        uint256 recordId;
        string action;
        uint64 timestamp;
    }

    mapping(address => Provider) public providers;
    mapping(address => uint256[]) private patientRecordIds;
    mapping(uint256 => HealthRecord) private records;
    mapping(bytes32 => Consent) public consents;
    AccessLog[] private accessLogs;

    uint256 public nextRecordId = 1;
    uint256 public nextConsentNonce = 1;

    event ProviderRegistered(address indexed provider, string organizationHash);
    event ProviderVerificationChanged(address indexed provider, bool verified);
    event RecordAdded(uint256 indexed recordId, address indexed patient, string recordHash, string recordType);
    event RecordDeactivated(uint256 indexed recordId, address indexed patient);
    event ConsentGranted(bytes32 indexed consentId, address indexed patient, address indexed provider, uint256 recordId, uint64 expiresAt);
    event ConsentRevoked(bytes32 indexed consentId, address indexed patient, address indexed provider, uint256 recordId);
    event DataAccessed(address indexed actor, address indexed patient, uint256 indexed recordId, string action);
    event EmergencyAccess(address indexed actor, address indexed patient, uint256 indexed recordId, string reason);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    modifier onlyPatient(uint256 recordId) {
        require(records[recordId].patient == msg.sender, "patient only");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    function registerProvider(string calldata organizationHash) external {
        providers[msg.sender] = Provider(organizationHash, false, uint64(block.timestamp));
        emit ProviderRegistered(msg.sender, organizationHash);
    }

    function setProviderVerification(address provider, bool verified) external onlyOwner {
        require(providers[provider].registeredAt != 0, "provider not registered");
        providers[provider].verified = verified;
        emit ProviderVerificationChanged(provider, verified);
    }

    function addRecord(
        string calldata recordHash,
        string calldata encryptedUri,
        string calldata recordType
    ) external returns (uint256 recordId) {
        recordId = nextRecordId++;
        records[recordId] = HealthRecord(
            recordId,
            msg.sender,
            recordHash,
            encryptedUri,
            recordType,
            uint64(block.timestamp),
            true
        );
        patientRecordIds[msg.sender].push(recordId);
        emit RecordAdded(recordId, msg.sender, recordHash, recordType);
    }

    function deactivateRecord(uint256 recordId) external onlyPatient(recordId) {
        records[recordId].active = false;
        emit RecordDeactivated(recordId, msg.sender);
    }

    function grantConsent(
        address provider,
        uint256 recordId,
        string calldata purpose,
        uint64 expiresAt,
        bool canView,
        bool canShare
    ) external onlyPatient(recordId) returns (bytes32 consentId) {
        require(providers[provider].verified, "provider not verified");
        require(records[recordId].active, "record inactive");
        require(expiresAt > block.timestamp, "expiry must be future");
        require(canView || canShare, "permission required");

        consentId = keccak256(abi.encodePacked(msg.sender, provider, recordId, nextConsentNonce++));
        consents[consentId] = Consent(
            msg.sender,
            provider,
            recordId,
            purpose,
            uint64(block.timestamp),
            expiresAt,
            canView,
            canShare,
            true
        );
        emit ConsentGranted(consentId, msg.sender, provider, recordId, expiresAt);
    }

    function revokeConsent(bytes32 consentId) external {
        Consent storage c = consents[consentId];
        require(c.patient == msg.sender, "patient only");
        require(c.active, "consent inactive");
        c.active = false;
        emit ConsentRevoked(consentId, c.patient, c.provider, c.recordId);
    }

    function hasAccess(bytes32 consentId, address actor, uint256 recordId, bool shareAction) public view returns (bool) {
        Consent memory c = consents[consentId];
        if (!c.active || c.recordId != recordId || c.provider != actor || c.expiresAt <= block.timestamp) return false;
        return shareAction ? c.canShare : c.canView;
    }

    function logAccess(bytes32 consentId, uint256 recordId, string calldata action) external {
        require(hasAccess(consentId, msg.sender, recordId, false), "no active view consent");
        address patient = records[recordId].patient;
        accessLogs.push(AccessLog(msg.sender, patient, recordId, action, uint64(block.timestamp)));
        emit DataAccessed(msg.sender, patient, recordId, action);
    }

    function emergencyAccess(uint256 recordId, string calldata reason) external {
        require(records[recordId].active, "record inactive");
        require(bytes(reason).length >= 8, "reason required");
        address patient = records[recordId].patient;
        accessLogs.push(AccessLog(msg.sender, patient, recordId, "EMERGENCY_BREAK_GLASS", uint64(block.timestamp)));
        emit EmergencyAccess(msg.sender, patient, recordId, reason);
    }

    function getRecord(uint256 recordId) external view returns (HealthRecord memory) {
        return records[recordId];
    }

    function getPatientRecords(address patient) external view returns (uint256[] memory) {
        return patientRecordIds[patient];
    }

    function getAccessLogs(uint256 offset, uint256 limit) external view returns (AccessLog[] memory page) {
        uint256 length = accessLogs.length;
        if (offset >= length) return new AccessLog[](0);
        uint256 end = offset + limit;
        if (end > length) end = length;
        page = new AccessLog[](end - offset);
        for (uint256 i = offset; i < end; i++) page[i - offset] = accessLogs[i];
    }

    function accessLogCount() external view returns (uint256) {
        return accessLogs.length;
    }

    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "zero owner");
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }
}
