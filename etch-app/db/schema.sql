-- ============================================================================
-- Etch PostgreSQL Schema (Brand Ops Layer & Anti-Counterfeit Radar)
-- Target: Supabase / Neon PostgreSQL 15+
-- Note: Authenticity source-of-truth lives permanently on X Layer & TapeOut.
-- ============================================================================

CREATE TABLE IF NOT EXISTS brands (
    wallet_address     VARCHAR(42) PRIMARY KEY,
    name               VARCHAR(120) NOT NULL,
    origin_location    VARCHAR(160) NOT NULL DEFAULT '',
    container_address  VARCHAR(42),
    is_active          BOOLEAN NOT NULL DEFAULT TRUE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS passports_index (
    serial_hash         VARCHAR(66) PRIMARY KEY,
    serial_display      VARCHAR(64) NOT NULL,
    brand_wallet        VARCHAR(42) NOT NULL REFERENCES brands(wallet_address) ON DELETE CASCADE,
    product_name        VARCHAR(180) NOT NULL,
    material_spec       VARCHAR(240),
    tape_relay_manifest TEXT NOT NULL,
    deweb_url           TEXT NOT NULL,
    status_code         SMALLINT NOT NULL DEFAULT 1, -- 0..7 EtchVerifyGate verdict
    owner_display_label VARCHAR(80),
    failed_attempts     SMALLINT NOT NULL DEFAULT 0,
    transfer_count      INT NOT NULL DEFAULT 0,
    tx_hash_issue       VARCHAR(66) NOT NULL,
    warranty_expires_at TIMESTAMPTZ,
    issued_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    claimed_at          TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS radar_events (
    id                  BIGSERIAL PRIMARY KEY,
    serial_hash         VARCHAR(66) NOT NULL REFERENCES passports_index(serial_hash) ON DELETE CASCADE,
    brand_wallet        VARCHAR(42) NOT NULL,
    event_type          VARCHAR(32) NOT NULL CHECK (
        event_type IN (
            'SCAN_VIEW',
            'CLAIM_SUCCESS',
            'WRONG_PIN',
            'DUPLICATE_CLAIM',
            'BRUTEFORCE_LOCKED',
            'OWNERSHIP_TRANSFER',
            'PASSPORT_REVOKED'
        )
    ),
    severity            VARCHAR(16) NOT NULL CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
    country_code        VARCHAR(8),
    city_approx         VARCHAR(64),
    ip_hash             VARCHAR(64), -- SHA-256(ip + rotating_daily_salt), never store raw IP
    user_agent_short    VARCHAR(120),
    tx_hash             VARCHAR(66),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS relayer_rate_limits (
    key_hash            VARCHAR(64) PRIMARY KEY, -- SHA-256(ip + ':' + serial_hash)
    attempt_count       INT NOT NULL DEFAULT 0,
    window_start        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    blocked_until       TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS auth_nonces (
    nonce               VARCHAR(64) PRIMARY KEY,
    wallet_address      VARCHAR(42),
    expires_at          TIMESTAMPTZ NOT NULL,
    used_at             TIMESTAMPTZ
);

-- Indexes for fast Brand Radar queries
CREATE INDEX IF NOT EXISTS idx_passports_brand_issued ON passports_index (brand_wallet, issued_at DESC);
CREATE INDEX IF NOT EXISTS idx_radar_brand_time ON radar_events (brand_wallet, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_radar_brand_severity ON radar_events (brand_wallet, severity, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_radar_serial ON radar_events (serial_hash, created_at DESC);

-- Aggregated KPI view for Brand Anti-Counterfeit Radar header
CREATE OR REPLACE VIEW v_brand_radar_summary AS
SELECT
    p.brand_wallet,
    COUNT(p.serial_hash) AS total_issued,
    COUNT(p.serial_hash) FILTER (WHERE p.claimed_at IS NOT NULL) AS total_claimed,
    COUNT(p.serial_hash) FILTER (WHERE p.status_code IN (4, 5)) AS flagged_passports,
    COALESCE((
        SELECT COUNT(*) FROM radar_events r
        WHERE r.brand_wallet = p.brand_wallet
          AND r.created_at >= NOW() - INTERVAL '24 hours'
    ), 0) AS events_last_24h,
    COALESCE((
        SELECT COUNT(*) FROM radar_events r
        WHERE r.brand_wallet = p.brand_wallet
          AND r.severity = 'CRITICAL'
    ), 0) AS total_critical_alerts,
    (
        SELECT MAX(r.created_at) FROM radar_events r
        WHERE r.brand_wallet = p.brand_wallet
          AND r.severity = 'CRITICAL'
    ) AS last_critical_alert_at
FROM passports_index p
GROUP BY p.brand_wallet;

-- ============================================================================
-- Additions for the running app (not in the original package schema)
-- ============================================================================

-- Content-addressed media/manifest objects (<= 1 MiB each), served at
-- GET /v1/objects/<sha256> — the same read path TapeRelay nodes expose.
CREATE TABLE IF NOT EXISTS relay_objects (
    sha256              VARCHAR(64) PRIMARY KEY,
    bytes               BYTEA NOT NULL,
    uploaded_by         VARCHAR(42) NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- X-Idempotency-Key replay store for the gasless relayer endpoints.
CREATE TABLE IF NOT EXISTS idempotency_keys (
    key                 VARCHAR(64) PRIMARY KEY,
    status              SMALLINT,
    body                TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Circuit verdict observed/returned for each radar event (Radar "Circuit Verdict" column).
ALTER TABLE radar_events ADD COLUMN IF NOT EXISTS verdict_code SMALLINT;
