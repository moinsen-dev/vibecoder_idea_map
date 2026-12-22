import { createHash } from 'node:crypto';
import type Database from 'better-sqlite3';

type Migration = { version: number; name: string; sql: string };

const migrations: Migration[] = [
  {
    version: 1,
    name: 'baseline',
    sql: `
      CREATE TABLE IF NOT EXISTS submissions (
        id TEXT PRIMARY KEY,
        canonical_url TEXT NOT NULL UNIQUE,
        source_domain TEXT NOT NULL,
        client_key TEXT NOT NULL,
        status TEXT NOT NULL,
        decision TEXT,
        reason_code TEXT,
        error_code TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS submissions_status_created
        ON submissions(status, created_at);
      CREATE INDEX IF NOT EXISTS submissions_client_created
        ON submissions(client_key, created_at);

      CREATE TABLE IF NOT EXISTS ideas (
        id TEXT PRIMARY KEY,
        submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        summary TEXT NOT NULL,
        category TEXT NOT NULL,
        type TEXT NOT NULL,
        tags_json TEXT NOT NULL,
        country TEXT,
        location_confidence REAL NOT NULL,
        confidence REAL NOT NULL,
        source_url TEXT NOT NULL,
        source_domain TEXT NOT NULL,
        published_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS ideas_published ON ideas(published_at DESC);
      CREATE INDEX IF NOT EXISTS ideas_country ON ideas(country);

      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS client_limits (
        client_key TEXT PRIMARY KEY,
        hour_started_at INTEGER NOT NULL,
        hour_count INTEGER NOT NULL DEFAULT 0,
        day_started_at INTEGER NOT NULL,
        day_count INTEGER NOT NULL DEFAULT 0,
        abuse_score INTEGER NOT NULL DEFAULT 0,
        block_level INTEGER NOT NULL DEFAULT 0,
        blocked_until INTEGER,
        expires_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS inference_days (
        day TEXT PRIMARY KEY,
        count INTEGER NOT NULL DEFAULT 0
      );
    `,
  },
  {
    version: 2,
    name: 'durable-identity-and-revisions',
    sql: `
      ALTER TABLE ideas ADD COLUMN record_kind TEXT NOT NULL DEFAULT 'live'
        CHECK (record_kind IN ('live', 'demo'));
      ALTER TABLE ideas ADD COLUMN visibility_status TEXT NOT NULL DEFAULT 'published'
        CHECK (visibility_status IN ('published', 'archived'));
      ALTER TABLE ideas ADD COLUMN archived_at INTEGER;
      ALTER TABLE ideas ADD COLUMN current_revision INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE ideas ADD COLUMN model_name TEXT;
      ALTER TABLE ideas ADD COLUMN prompt_version TEXT;
      ALTER TABLE ideas ADD COLUMN extractor_version TEXT;
      ALTER TABLE ideas ADD COLUMN source_fingerprint TEXT;

      UPDATE ideas SET record_kind = 'demo'
      WHERE id LIKE 'seed-idea-%' OR submission_id LIKE 'seed-submission-%';

      CREATE INDEX ideas_public_feed
        ON ideas(record_kind, visibility_status, published_at DESC);

      CREATE TABLE idea_revisions (
        idea_id TEXT NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
        revision INTEGER NOT NULL,
        title TEXT NOT NULL,
        summary TEXT NOT NULL,
        category TEXT NOT NULL,
        type TEXT NOT NULL,
        tags_json TEXT NOT NULL,
        country TEXT,
        location_confidence REAL NOT NULL,
        confidence REAL NOT NULL,
        model_name TEXT,
        prompt_version TEXT,
        extractor_version TEXT,
        source_fingerprint TEXT,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (idea_id, revision)
      );

      INSERT INTO idea_revisions (
        idea_id, revision, title, summary, category, type, tags_json, country,
        location_confidence, confidence, model_name, prompt_version,
        extractor_version, source_fingerprint, created_at
      )
      SELECT id, 1, title, summary, category, type, tags_json, country,
        location_confidence, confidence, model_name, prompt_version,
        extractor_version, source_fingerprint, published_at
      FROM ideas;

      CREATE TABLE actors (
        id TEXT PRIMARY KEY,
        display_name TEXT,
        actor_type TEXT NOT NULL DEFAULT 'person'
          CHECK (actor_type IN ('person', 'organization')),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE auth_identities (
        id TEXT PRIMARY KEY,
        actor_id TEXT NOT NULL REFERENCES actors(id) ON DELETE CASCADE,
        provider TEXT NOT NULL,
        issuer TEXT NOT NULL,
        subject TEXT NOT NULL,
        verified_email TEXT,
        created_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL,
        UNIQUE(provider, issuer, subject)
      );
      CREATE INDEX auth_identities_actor ON auth_identities(actor_id);

      CREATE TABLE idea_claims (
        id TEXT PRIMARY KEY,
        idea_id TEXT NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
        actor_id TEXT NOT NULL REFERENCES actors(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('creator')),
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'verified', 'rejected', 'revoked')),
        evidence_json TEXT NOT NULL DEFAULT '{}',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        verified_at INTEGER,
        UNIQUE(idea_id, actor_id, role)
      );
      CREATE INDEX idea_claims_idea_status ON idea_claims(idea_id, status);

      CREATE TABLE connection_intents (
        id TEXT PRIMARY KEY,
        idea_id TEXT NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
        actor_id TEXT NOT NULL REFERENCES actors(id) ON DELETE CASCADE,
        intent TEXT NOT NULL CHECK (intent IN ('test')),
        consent_status TEXT NOT NULL DEFAULT 'granted'
          CHECK (consent_status IN ('granted', 'revoked')),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        UNIQUE(idea_id, actor_id, intent)
      );
      CREATE INDEX connection_intents_idea
        ON connection_intents(idea_id, intent, consent_status);
    `,
  },
  {
    version: 3,
    name: 'privacy-reports-and-retention',
    sql: `
      CREATE TABLE idea_reports (
        id TEXT PRIMARY KEY,
        idea_id TEXT NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
        reporter_client_key TEXT NOT NULL,
        kind TEXT NOT NULL
          CHECK (kind IN ('personal_data', 'incorrect', 'rights', 'illegal', 'other')),
        details TEXT,
        reporter_email TEXT,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'resolved', 'dismissed')),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        resolved_at INTEGER
      );
      CREATE INDEX idea_reports_status_created
        ON idea_reports(status, created_at);
      CREATE INDEX idea_reports_client_created
        ON idea_reports(reporter_client_key, created_at);
      CREATE INDEX idea_reports_idea_created
        ON idea_reports(idea_id, created_at);
    `,
  },
  {
    version: 4,
    name: 'verified-members-and-submission-attribution',
    sql: `
      CREATE TABLE member_accounts (
        actor_id TEXT PRIMARY KEY REFERENCES actors(id) ON DELETE CASCADE,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'active', 'suspended', 'deleted')),
        limit_tier TEXT NOT NULL DEFAULT 'new'
          CHECK (limit_tier IN ('new', 'standard', 'restricted')),
        suspension_reason_code TEXT,
        suspended_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX member_accounts_status
        ON member_accounts(status, updated_at);

      INSERT INTO member_accounts (actor_id, status, limit_tier, created_at, updated_at)
      SELECT id, 'pending', 'new', created_at, updated_at
      FROM actors WHERE actor_type = 'person';

      CREATE TABLE account_policy_events (
        id TEXT PRIMARY KEY,
        actor_id TEXT NOT NULL REFERENCES actors(id) ON DELETE CASCADE,
        event_type TEXT NOT NULL
          CHECK (event_type IN (
            'terms_accepted', 'privacy_acknowledged', 'adult_declared',
            'marketing_consented', 'marketing_withdrawn'
        )),
        policy_version TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX account_policy_events_actor_created
        ON account_policy_events(actor_id, created_at DESC);
      CREATE UNIQUE INDEX account_policy_events_version_once
        ON account_policy_events(actor_id, event_type, policy_version)
        WHERE event_type IN ('terms_accepted', 'privacy_acknowledged', 'adult_declared');

      CREATE TABLE submission_actors (
        submission_id TEXT PRIMARY KEY REFERENCES submissions(id) ON DELETE CASCADE,
        actor_id TEXT NOT NULL REFERENCES actors(id) ON DELETE CASCADE,
        relationship TEXT NOT NULL DEFAULT 'submitter'
          CHECK (relationship = 'submitter'),
        created_at INTEGER NOT NULL
      );
      CREATE INDEX submission_actors_actor_created
        ON submission_actors(actor_id, created_at DESC);

      CREATE TABLE member_limits (
        actor_id TEXT PRIMARY KEY REFERENCES actors(id) ON DELETE CASCADE,
        hour_started_at INTEGER NOT NULL,
        hour_count INTEGER NOT NULL DEFAULT 0,
        day_started_at INTEGER NOT NULL,
        day_count INTEGER NOT NULL DEFAULT 0,
        abuse_score INTEGER NOT NULL DEFAULT 0,
        block_level INTEGER NOT NULL DEFAULT 0,
        blocked_until INTEGER,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX member_limits_expiry
        ON member_limits(expires_at, blocked_until);

      CREATE TABLE account_actions (
        id TEXT PRIMARY KEY,
        actor_id TEXT NOT NULL REFERENCES actors(id) ON DELETE CASCADE,
        action TEXT NOT NULL
          CHECK (action IN (
            'activated', 'suspended', 'reinstated', 'deletion_requested',
            'deleted', 'limit_tier_changed'
          )),
        source TEXT NOT NULL CHECK (source IN ('member', 'operator', 'system')),
        reason_code TEXT NOT NULL,
        review_at INTEGER,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX account_actions_actor_created
        ON account_actions(actor_id, created_at DESC);
    `,
  },
  {
    version: 5,
    name: 'verifiable-project-and-organization-control',
    sql: `
      CREATE TABLE organization_memberships (
        organization_actor_id TEXT NOT NULL REFERENCES actors(id) ON DELETE CASCADE,
        member_actor_id TEXT NOT NULL REFERENCES actors(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('owner', 'admin')),
        status TEXT NOT NULL DEFAULT 'active'
          CHECK (status IN ('active', 'revoked')),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        revoked_at INTEGER,
        PRIMARY KEY (organization_actor_id, member_actor_id)
      );
      CREATE INDEX organization_memberships_member
        ON organization_memberships(member_actor_id, status);

      CREATE TABLE organization_verifications (
        id TEXT PRIMARY KEY,
        organization_actor_id TEXT NOT NULL REFERENCES actors(id) ON DELETE CASCADE,
        domain TEXT NOT NULL,
        method TEXT NOT NULL
          CHECK (method IN ('well_known_https', 'manual_official_url')),
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'verified', 'rejected', 'revoked')),
        proof_digest TEXT,
        decision_code TEXT,
        evidence_delete_after INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        verified_at INTEGER,
        revoked_at INTEGER
      );
      CREATE INDEX organization_verifications_actor_status
        ON organization_verifications(organization_actor_id, status);
      CREATE UNIQUE INDEX organization_verifications_one_active
        ON organization_verifications(organization_actor_id, lower(domain))
        WHERE status IN ('pending', 'verified');
      CREATE UNIQUE INDEX organization_verifications_verified_domain
        ON organization_verifications(lower(domain)) WHERE status = 'verified';

      CREATE TABLE project_claims_v2 (
        id TEXT PRIMARY KEY,
        idea_id TEXT NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
        claimant_actor_id TEXT REFERENCES actors(id) ON DELETE SET NULL,
        claimant_kind TEXT NOT NULL CHECK (claimant_kind IN ('person', 'organization')),
        claim_kind TEXT NOT NULL CHECK (claim_kind IN ('creator', 'organization')),
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN (
            'pending', 'needs_reverification', 'verified', 'rejected',
            'revoked', 'withdrawn'
          )),
        method TEXT,
        decision_code TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        verified_at INTEGER,
        revoked_at INTEGER
      );
      CREATE INDEX project_claims_v2_idea_status
        ON project_claims_v2(idea_id, status);
      CREATE INDEX project_claims_v2_claimant_status
        ON project_claims_v2(claimant_actor_id, status);
      CREATE UNIQUE INDEX project_claims_v2_one_verified_controller
        ON project_claims_v2(idea_id) WHERE status = 'verified';
      CREATE UNIQUE INDEX project_claims_v2_one_active_per_claimant
        ON project_claims_v2(idea_id, claimant_actor_id, claim_kind)
        WHERE claimant_actor_id IS NOT NULL
          AND status IN ('pending', 'needs_reverification', 'verified');

      CREATE TABLE claim_challenges (
        id TEXT PRIMARY KEY,
        claim_id TEXT NOT NULL REFERENCES project_claims_v2(id) ON DELETE CASCADE,
        method TEXT NOT NULL
          CHECK (method IN ('well_known_https', 'organization_well_known_https')),
        token_digest TEXT NOT NULL,
        proof_url TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'consumed', 'expired', 'failed')),
        expires_at INTEGER NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        consumed_at INTEGER,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX claim_challenges_expiry
        ON claim_challenges(status, expires_at);
      CREATE UNIQUE INDEX claim_challenges_one_pending
        ON claim_challenges(claim_id) WHERE status = 'pending';

      CREATE TABLE claim_evidence (
        id TEXT PRIMARY KEY,
        claim_id TEXT NOT NULL REFERENCES project_claims_v2(id) ON DELETE CASCADE,
        method TEXT NOT NULL,
        evidence_url TEXT,
        evidence_digest TEXT NOT NULL,
        decision_code TEXT NOT NULL,
        resolved_at INTEGER NOT NULL,
        delete_after INTEGER NOT NULL,
        deleted_at INTEGER,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX claim_evidence_retention
        ON claim_evidence(delete_after, deleted_at);

      CREATE TABLE claim_transfers (
        id TEXT PRIMARY KEY,
        source_claim_id TEXT NOT NULL REFERENCES project_claims_v2(id) ON DELETE CASCADE,
        target_actor_id TEXT REFERENCES actors(id) ON DELETE SET NULL,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'accepted', 'declined', 'expired', 'cancelled')),
        expires_at INTEGER NOT NULL,
        accepted_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX claim_transfers_target_status
        ON claim_transfers(target_actor_id, status, expires_at);
      CREATE UNIQUE INDEX claim_transfers_one_pending
        ON claim_transfers(source_claim_id) WHERE status = 'pending';

      CREATE TABLE claim_events (
        id TEXT PRIMARY KEY,
        claim_id TEXT NOT NULL REFERENCES project_claims_v2(id) ON DELETE CASCADE,
        actor_id TEXT REFERENCES actors(id) ON DELETE SET NULL,
        source TEXT NOT NULL CHECK (source IN ('member', 'operator', 'system')),
        from_status TEXT,
        to_status TEXT NOT NULL,
        reason_code TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX claim_events_claim_created
        ON claim_events(claim_id, created_at);

      INSERT INTO project_claims_v2 (
        id, idea_id, claimant_actor_id, claimant_kind, claim_kind, status,
        method, decision_code, created_at, updated_at, verified_at, revoked_at
      )
      SELECT c.id, c.idea_id, c.actor_id,
        CASE WHEN a.actor_type = 'organization' THEN 'organization' ELSE 'person' END,
        CASE WHEN a.actor_type = 'organization' THEN 'organization' ELSE 'creator' END,
        CASE WHEN c.status = 'verified' THEN 'needs_reverification' ELSE c.status END,
        'legacy_import', 'legacy_' || c.status, c.created_at, c.updated_at,
        c.verified_at, CASE WHEN c.status = 'revoked' THEN c.updated_at ELSE NULL END
      FROM idea_claims c
      JOIN actors a ON a.id = c.actor_id;

      INSERT INTO claim_events (
        id, claim_id, actor_id, source, from_status, to_status, reason_code, created_at
      )
      SELECT lower(hex(randomblob(16))), id, claimant_actor_id, 'system', NULL,
        status, 'legacy_import', updated_at
      FROM project_claims_v2;
    `,
  },
  {
    version: 6,
    name: 'trust-appeals-holds-and-retention',
    sql: `
      CREATE TABLE moderation_appeals (
        id TEXT PRIMARY KEY,
        target_kind TEXT NOT NULL CHECK (target_kind IN ('account', 'claim', 'content')),
        target_id TEXT NOT NULL,
        appellant_actor_id TEXT REFERENCES actors(id) ON DELETE SET NULL,
        reason_code TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'resolved', 'rejected', 'withdrawn')),
        decision_code TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        resolved_at INTEGER
      );
      CREATE INDEX moderation_appeals_target_status
        ON moderation_appeals(target_kind, target_id, status);
      CREATE INDEX moderation_appeals_retention
        ON moderation_appeals(status, resolved_at, updated_at);
      CREATE UNIQUE INDEX moderation_appeals_one_pending
        ON moderation_appeals(target_kind, target_id, appellant_actor_id)
        WHERE status = 'pending' AND appellant_actor_id IS NOT NULL;

      CREATE TABLE privacy_holds (
        id TEXT PRIMARY KEY,
        target_kind TEXT NOT NULL CHECK (target_kind IN ('actor', 'claim', 'appeal')),
        target_id TEXT NOT NULL,
        reason_code TEXT NOT NULL,
        review_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        released_at INTEGER,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX privacy_holds_active_target
        ON privacy_holds(target_kind, target_id, expires_at, released_at);
    `,
  },
  {
    version: 7,
    name: 'durable-submission-accountability',
    sql: `
      CREATE TABLE submission_accountability (
        submission_id TEXT PRIMARY KEY REFERENCES submissions(id) ON DELETE CASCADE,
        trust_gate TEXT NOT NULL
          CHECK (trust_gate = 'verified_member'),
        recorded_at INTEGER NOT NULL
      );

      INSERT INTO submission_accountability (submission_id, trust_gate, recorded_at)
      SELECT submission_id, 'verified_member', created_at
      FROM submission_actors;
    `,
  },
  {
    version: 8,
    name: 'operator-curated-display-coordinates',
    // City-level display position. The AI may only name a city; coordinates come from the offline gazetteer
    // (server/places.ts) or from the operator, never from the model.
    sql: `
      ALTER TABLE ideas ADD COLUMN latitude REAL
        CHECK (latitude IS NULL OR (latitude BETWEEN -90 AND 90));
      ALTER TABLE ideas ADD COLUMN longitude REAL
        CHECK (longitude IS NULL OR (longitude BETWEEN -180 AND 180));
      ALTER TABLE ideas ADD COLUMN city TEXT
        CHECK (city IS NULL OR length(city) BETWEEN 1 AND 80);
    `,
  },
  {
    version: 9,
    name: 'submitter-managed-ideas',
    // The member who submitted a source may edit, refresh or withdraw its ideas while nobody else holds a
    // verified claim. Every change is a new immutable revision; the public only learns that the current text was
    // edited by the submitter, never by whom.
    sql: `
      ALTER TABLE idea_revisions ADD COLUMN revision_source TEXT NOT NULL DEFAULT 'ai'
        CHECK (revision_source IN ('ai', 'submitter', 'operator'));
      ALTER TABLE idea_revisions ADD COLUMN city TEXT;
      ALTER TABLE idea_revisions ADD COLUMN actor_id TEXT REFERENCES actors(id) ON DELETE SET NULL;
      ALTER TABLE ideas ADD COLUMN interpretation TEXT NOT NULL DEFAULT 'ai_generated'
        CHECK (interpretation IN ('ai_generated', 'submitter_edited'));
      ALTER TABLE ideas ADD COLUMN updated_at INTEGER;
      ALTER TABLE ideas ADD COLUMN archived_by TEXT
        CHECK (archived_by IS NULL OR archived_by IN ('operator', 'submitter'));
      UPDATE ideas SET archived_by = 'operator' WHERE visibility_status = 'archived';

      CREATE TABLE idea_refresh_requests (
        id TEXT PRIMARY KEY,
        submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
        actor_id TEXT REFERENCES actors(id) ON DELETE SET NULL,
        status TEXT NOT NULL DEFAULT 'queued'
          CHECK (status IN ('queued', 'processing', 'updated', 'unchanged', 'failed')),
        result_code TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX idea_refresh_requests_status_created
        ON idea_refresh_requests(status, created_at);
      CREATE UNIQUE INDEX idea_refresh_requests_one_active
        ON idea_refresh_requests(submission_id) WHERE status IN ('queued', 'processing');
    `,
  },
  {
    version: 10,
    name: 'matching-connections-agent-access',
    // Package 4 of docs/21: local embeddings of public idea fields, explicit needs and offers, double-opt-in
    // connection requests, blocks, and personal access tokens obtained through a browser-approved device login.
    // Raw tokens and device codes are never stored, only their keyed hashes.
    sql: `
      CREATE TABLE idea_embeddings (
        idea_id TEXT PRIMARY KEY REFERENCES ideas(id) ON DELETE CASCADE,
        model TEXT NOT NULL,
        dimensions INTEGER NOT NULL CHECK (dimensions > 0),
        vector BLOB NOT NULL,
        source_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE idea_needs (
        id TEXT PRIMARY KEY,
        idea_id TEXT NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
        actor_id TEXT REFERENCES actors(id) ON DELETE SET NULL,
        kind TEXT NOT NULL CHECK (kind IN (
          'looking_for_testers', 'looking_for_collaborator', 'looking_for_design_partner',
          'looking_for_first_customer', 'looking_for_integration',
          'offering_testing', 'offering_feedback', 'offering_distribution',
          'offering_technical_help', 'offering_integration'
        )),
        note TEXT CHECK (note IS NULL OR length(note) <= 140),
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        UNIQUE(idea_id, kind)
      );
      CREATE INDEX idea_needs_kind_expiry ON idea_needs(kind, expires_at);

      ALTER TABLE ideas ADD COLUMN matching_disabled INTEGER NOT NULL DEFAULT 0
        CHECK (matching_disabled IN (0, 1));

      CREATE TABLE matching_preferences (
        actor_id TEXT PRIMARY KEY REFERENCES actors(id) ON DELETE CASCADE,
        matching_enabled INTEGER NOT NULL DEFAULT 1 CHECK (matching_enabled IN (0, 1)),
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE connection_requests (
        id TEXT PRIMARY KEY,
        requester_actor_id TEXT REFERENCES actors(id) ON DELETE CASCADE,
        requester_idea_id TEXT REFERENCES ideas(id) ON DELETE SET NULL,
        recipient_actor_id TEXT REFERENCES actors(id) ON DELETE CASCADE,
        recipient_idea_id TEXT REFERENCES ideas(id) ON DELETE CASCADE,
        intent TEXT NOT NULL CHECK (intent IN (
          'general', 'testing', 'collaboration', 'design_partner', 'first_customer', 'integration',
          'feedback', 'distribution', 'technical_help'
        )),
        message TEXT CHECK (message IS NULL OR length(message) <= 500),
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
          'pending', 'accepted', 'declined', 'blocked', 'expired', 'withdrawn', 'revoked'
        )),
        reported INTEGER NOT NULL DEFAULT 0 CHECK (reported IN (0, 1)),
        created_at INTEGER NOT NULL,
        responded_at INTEGER,
        expires_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE UNIQUE INDEX connection_requests_one_open
        ON connection_requests(requester_actor_id, recipient_idea_id) WHERE status IN ('pending', 'accepted');
      CREATE INDEX connection_requests_recipient ON connection_requests(recipient_actor_id, status);
      CREATE INDEX connection_requests_requester ON connection_requests(requester_actor_id, created_at);

      CREATE TABLE actor_blocks (
        blocker_actor_id TEXT NOT NULL REFERENCES actors(id) ON DELETE CASCADE,
        blocked_actor_id TEXT NOT NULL REFERENCES actors(id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (blocker_actor_id, blocked_actor_id)
      );

      CREATE TABLE api_tokens (
        id TEXT PRIMARY KEY,
        actor_id TEXT NOT NULL REFERENCES actors(id) ON DELETE CASCADE,
        identity_id TEXT NOT NULL REFERENCES auth_identities(id) ON DELETE CASCADE,
        label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
        token_hash TEXT NOT NULL UNIQUE,
        created_at INTEGER NOT NULL,
        last_used_at INTEGER,
        expires_at INTEGER NOT NULL,
        revoked_at INTEGER
      );
      CREATE INDEX api_tokens_actor ON api_tokens(actor_id);

      CREATE TABLE device_authorizations (
        id TEXT PRIMARY KEY,
        device_code_hash TEXT NOT NULL UNIQUE,
        user_code TEXT NOT NULL UNIQUE,
        client_label TEXT NOT NULL CHECK (length(client_label) BETWEEN 1 AND 60),
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'approved', 'denied', 'consumed')),
        actor_id TEXT REFERENCES actors(id) ON DELETE CASCADE,
        identity_id TEXT REFERENCES auth_identities(id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        last_polled_at INTEGER
      );
    `,
  },
  {
    version: 11,
    name: 'anonymous-suggestions',
    // A visitor without an account may suggest a public link. The suggestion holds only the URL and the keyed,
    // pseudonymous network key; nothing is fetched or read by the AI until the operator approves it. Approval
    // creates an ordinary submission, so the published idea keeps the normal provenance and revision history.
    sql: `
      CREATE TABLE anonymous_suggestions (
        id TEXT PRIMARY KEY,
        canonical_url TEXT NOT NULL,
        source_domain TEXT NOT NULL,
        client_key TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'approved', 'rejected')),
        submission_id TEXT REFERENCES submissions(id) ON DELETE SET NULL,
        created_at INTEGER NOT NULL,
        reviewed_at INTEGER
      );
      CREATE UNIQUE INDEX anonymous_suggestions_one_pending
        ON anonymous_suggestions(canonical_url) WHERE status = 'pending';
      CREATE INDEX anonymous_suggestions_client ON anonymous_suggestions(client_key, created_at);
      CREATE INDEX anonymous_suggestions_status ON anonymous_suggestions(status, created_at);
      CREATE INDEX anonymous_suggestions_submission ON anonymous_suggestions(submission_id);
    `,
  },
  {
    version: 12,
    name: 'maker-declaration-and-contact-notices',
    sql: `
      ALTER TABLE submissions ADD COLUMN source_relation TEXT
        CHECK (source_relation IS NULL OR source_relation IN ('own', 'found'));
      ALTER TABLE matching_preferences ADD COLUMN contact_email_enabled INTEGER NOT NULL DEFAULT 1
        CHECK (contact_email_enabled IN (0, 1));
      ALTER TABLE connection_requests ADD COLUMN notice_state TEXT NOT NULL DEFAULT 'none'
        CHECK (notice_state IN ('none', 'pending', 'sent', 'failed', 'skipped'));
      ALTER TABLE connection_requests ADD COLUMN notice_attempts INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE connection_requests ADD COLUMN notice_updated_at INTEGER;
      CREATE INDEX connection_requests_notice_pending
        ON connection_requests(notice_updated_at) WHERE notice_state = 'pending';
    `,
  },
];

export const latestSchemaVersion = migrations.at(-1)?.version ?? 0;

function checksum(sql: string): string {
  return createHash('sha256').update(sql).digest('hex');
}

export function runMigrations(
  database: Database.Database,
  now = Date.now(),
  targetVersion = latestSchemaVersion,
): void {
  if (!Number.isInteger(targetVersion) || targetVersion < 1 || targetVersion > latestSchemaVersion) {
    throw new Error(`Invalid migration target ${targetVersion}`);
  }
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      checksum TEXT NOT NULL,
      applied_at INTEGER NOT NULL
    );
  `);

  const currentUserVersion = database.pragma('user_version', { simple: true }) as number;
  if (currentUserVersion > targetVersion) {
    throw new Error(`Database schema ${currentUserVersion} is newer than requested schema ${targetVersion}`);
  }

  const applied = new Map((database.prepare(
    'SELECT version, name, checksum FROM schema_migrations ORDER BY version',
  ).all() as Array<{ version: number; name: string; checksum: string }>).map((row) => [row.version, row]));

  for (const row of applied.values()) {
    const known = migrations.find((migration) => migration.version === row.version);
    if (!known) throw new Error(`Database contains unknown migration ${row.version}`);
    if (row.name !== known.name || row.checksum !== checksum(known.sql)) {
      throw new Error(`Migration ${row.version} does not match the application checksum`);
    }
  }

  for (const migration of migrations) {
    if (migration.version > targetVersion) break;
    if (applied.has(migration.version)) continue;
    database.transaction(() => {
      database.exec(migration.sql);
      database.prepare(
        'INSERT INTO schema_migrations (version, name, checksum, applied_at) VALUES (?, ?, ?, ?)',
      ).run(migration.version, migration.name, checksum(migration.sql), now);
      database.pragma(`user_version = ${migration.version}`);
    })();
  }
}
