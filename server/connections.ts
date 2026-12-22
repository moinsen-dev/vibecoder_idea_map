import { randomUUID } from 'node:crypto';
import { AppError } from './errors.js';
import { NEED_KINDS, type IdeaDatabase, type NeedKind, type SourceRelation, type PublicIdea, type SimilarIdea } from './database.js';

const DAY = 24 * 60 * 60 * 1000;
export const NEED_TTL_DAYS = 90;
const REQUEST_TTL_DAYS = 30;
const REQUESTS_PER_DAY = 5;
const OPEN_REQUESTS = 20;
const NOTICES_PER_RECIPIENT_AND_DAY = 3;
/** Wait before each further attempt at a mail notice; after the last one it is given up. */
const NOTICE_RETRY_MS = [0, 5, 30, 120, 720].map((minutes) => minutes * 60 * 1000);

export const CONNECTION_INTENTS = [
  'general', 'testing', 'collaboration', 'design_partner', 'first_customer', 'integration',
  'feedback', 'distribution', 'technical_help',
] as const;
export type ConnectionIntent = typeof CONNECTION_INTENTS[number];
export type ConnectionStatus = 'pending' | 'accepted' | 'declined' | 'blocked' | 'expired' | 'withdrawn' | 'revoked';

/** A need on one side that an offer on the other side answers, and the intent a request for it carries. */
const COMPLEMENTS: Array<{ need: NeedKind; offer: NeedKind; intent: ConnectionIntent; label: string }> = [
  { need: 'looking_for_testers', offer: 'offering_testing', intent: 'testing', label: 'testing' },
  { need: 'looking_for_integration', offer: 'offering_integration', intent: 'integration', label: 'an integration' },
  { need: 'looking_for_design_partner', offer: 'offering_feedback', intent: 'design_partner', label: 'product feedback' },
  { need: 'looking_for_collaborator', offer: 'offering_technical_help', intent: 'collaboration', label: 'technical help' },
  { need: 'looking_for_first_customer', offer: 'offering_distribution', intent: 'distribution', label: 'distribution' },
];

export type MatchSuggestion = {
  forIdea: { id: string; title: string };
  idea: PublicIdea;
  reasons: string[];
  suggestedIntent: ConnectionIntent;
};

export type ConnectionView = {
  id: string;
  direction: 'incoming' | 'outgoing';
  status: ConnectionStatus;
  intent: ConnectionIntent;
  message: string | null;
  recipientIdea: { id: string; title: string } | null;
  requesterIdea: { id: string; title: string } | null;
  createdAt: string;
  expiresAt: string;
  /** Only after the recipient accepted: the verified email of the other person. */
  contact: { email: string } | null;
};

type RequestRow = {
  id: string;
  requester_actor_id: string | null;
  requester_idea_id: string | null;
  recipient_actor_id: string | null;
  recipient_idea_id: string | null;
  intent: ConnectionIntent;
  message: string | null;
  status: ConnectionStatus;
  created_at: number;
  expires_at: number;
};

/**
 * Explicit needs and offers, suggestions with their reasons, and double-opt-in introductions. Contact details stay
 * private until the recipient accepts; declined and blocked relationships are not suggested again.
 */
export class ConnectionService {
  constructor(
    private readonly database: IdeaDatabase,
    private readonly mailAvailable = false,
  ) {}

  private get raw() {
    return this.database.raw;
  }

  /**
   * The person who made an idea: its verified personal claimant, otherwise the submitter if they declared the
   * project their own. Submitting a link alone never makes someone its maker.
   */
  ideaOwner(ideaId: string): string | null {
    const claim = this.raw.prepare(`
      SELECT c.claimant_actor_id AS actor, a.actor_type FROM project_claims_v2 c
      JOIN actors a ON a.id = c.claimant_actor_id
      WHERE c.idea_id = ? AND c.status = 'verified'
    `).get(ideaId) as { actor: string; actor_type: string } | undefined;
    if (claim) return claim.actor_type === 'person' ? claim.actor : null;
    const submitter = this.raw.prepare(`
      SELECT sa.actor_id AS actor FROM ideas i
      JOIN submissions s ON s.id = i.submission_id AND s.source_relation = 'own'
      JOIN submission_actors sa ON sa.submission_id = i.submission_id
      WHERE i.id = ?
    `).get(ideaId) as { actor: string } | undefined;
    return submitter?.actor ?? null;
  }

  actorMatchingEnabled(actorId: string): boolean {
    const row = this.raw.prepare('SELECT matching_enabled FROM matching_preferences WHERE actor_id = ?')
      .get(actorId) as { matching_enabled: number } | undefined;
    return row ? row.matching_enabled === 1 : true;
  }

  setActorMatching(actorId: string, enabled: boolean, now = Date.now()): void {
    this.raw.prepare(`
      INSERT INTO matching_preferences (actor_id, matching_enabled, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(actor_id) DO UPDATE SET matching_enabled = excluded.matching_enabled, updated_at = excluded.updated_at
    `).run(actorId, enabled ? 1 : 0, now);
  }

  contactEmailEnabled(actorId: string): boolean {
    const row = this.raw.prepare('SELECT contact_email_enabled FROM matching_preferences WHERE actor_id = ?')
      .get(actorId) as { contact_email_enabled: number } | undefined;
    return row ? row.contact_email_enabled === 1 : true;
  }

  setContactEmail(actorId: string, enabled: boolean, now = Date.now()): void {
    this.raw.prepare(`
      INSERT INTO matching_preferences (actor_id, matching_enabled, contact_email_enabled, updated_at) VALUES (?, 1, ?, ?)
      ON CONFLICT(actor_id) DO UPDATE SET contact_email_enabled = excluded.contact_email_enabled, updated_at = excluded.updated_at
    `).run(actorId, enabled ? 1 : 0, now);
  }

  /** Whether mails exist at all on this server, and whether this member wants them. */
  contactEmail(actorId: string): { available: boolean; enabled: boolean } {
    return { available: this.mailAvailable, enabled: this.contactEmailEnabled(actorId) };
  }

  /**
   * The submitter says whether the linked project is their own or something they found. Changing it to "found"
   * takes back what only a maker may do: declared needs, open requests to them, and naming it as their own idea.
   */
  setSourceRelation(submissionId: string, actorId: string, relation: SourceRelation, now = Date.now()): SourceRelation {
    return this.raw.transaction(() => {
      if (!this.database.setSourceRelation(submissionId, actorId, relation)) {
        throw new AppError('NOT_FOUND', 'Submission not found.', 404);
      }
      if (relation === 'found') {
        const ideas = (this.raw.prepare('SELECT id FROM ideas WHERE submission_id = ?').all(submissionId) as Array<{ id: string }>)
          .map((row) => row.id)
          .filter((id) => this.ideaOwner(id) !== actorId);
        for (const id of ideas) {
          this.raw.prepare('DELETE FROM idea_needs WHERE idea_id = ? AND actor_id = ?').run(id, actorId);
          this.raw.prepare(`
            UPDATE connection_requests SET status = 'expired', updated_at = ?
            WHERE recipient_idea_id = ? AND recipient_actor_id = ? AND status = 'pending'
          `).run(now, id, actorId);
          this.raw.prepare(`
            UPDATE connection_requests SET requester_idea_id = NULL, updated_at = ?
            WHERE requester_idea_id = ? AND requester_actor_id = ? AND status = 'pending'
          `).run(now, id, actorId);
        }
      }
      return relation;
    })();
  }

  private requireManager(ideaId: string, actorId: string): void {
    if (!this.database.canManageIdea(ideaId, actorId)) {
      throw new AppError('IDEA_ACTION_NOT_ALLOWED', 'Only the person who submitted this idea, or its verified creator, can change it.', 403);
    }
  }

  setIdeaNeeds(ideaId: string, actorId: string, kinds: NeedKind[], now = Date.now()): NeedKind[] {
    this.requireManager(ideaId, actorId);
    if (kinds.length && !this.database.answersForIdea(ideaId, actorId)) {
      throw new AppError('IDEA_ACTION_NOT_ALLOWED', 'Only its maker can say what an idea looks for. Mark the link as your own project first.', 409);
    }
    const unique = [...new Set(kinds)].filter((kind) => (NEED_KINDS as readonly string[]).includes(kind));
    this.raw.transaction(() => {
      this.raw.prepare('DELETE FROM idea_needs WHERE idea_id = ?').run(ideaId);
      const insert = this.raw.prepare(`
        INSERT INTO idea_needs (id, idea_id, actor_id, kind, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)
      `);
      for (const kind of unique) insert.run(randomUUID(), ideaId, actorId, kind, now, now + NEED_TTL_DAYS * DAY);
    })();
    return this.database.activeNeeds(ideaId, now);
  }

  setIdeaMatching(ideaId: string, actorId: string, enabled: boolean): void {
    this.requireManager(ideaId, actorId);
    this.raw.prepare('UPDATE ideas SET matching_disabled = ? WHERE id = ?').run(enabled ? 0 : 1, ideaId);
  }

  ideaMatchingEnabled(ideaId: string): boolean {
    const row = this.raw.prepare('SELECT matching_disabled FROM ideas WHERE id = ?').get(ideaId) as { matching_disabled: number } | undefined;
    return row?.matching_disabled === 0;
  }

  /** Published ideas this member made: declared as their own when submitted, or verifiably created. */
  ownIdeaIds(actorId: string): string[] {
    const rows = this.raw.prepare(`
      SELECT i.id FROM ideas i
      LEFT JOIN submissions s ON s.id = i.submission_id
      LEFT JOIN submission_actors sa ON sa.submission_id = i.submission_id
      LEFT JOIN project_claims_v2 c ON c.idea_id = i.id AND c.status = 'verified'
      WHERE i.record_kind = 'live' AND i.visibility_status = 'published'
        AND ((sa.actor_id = ? AND s.source_relation = 'own') OR c.claimant_actor_id = ?)
      ORDER BY i.published_at DESC
    `).all(actorId, actorId) as Array<{ id: string }>;
    return [...new Set(rows.map((row) => row.id))].filter((id) => this.database.canManageIdea(id, actorId));
  }

  private blockedBetween(a: string, b: string): boolean {
    return Boolean(this.raw.prepare(`
      SELECT 1 FROM actor_blocks
      WHERE (blocker_actor_id = ? AND blocked_actor_id = ?) OR (blocker_actor_id = ? AND blocked_actor_id = ?)
    `).get(a, b, b, a));
  }

  private priorRequest(requesterId: string, recipientIdeaId: string): RequestRow | undefined {
    return this.raw.prepare(`
      SELECT * FROM connection_requests WHERE requester_actor_id = ? AND recipient_idea_id = ?
      ORDER BY created_at DESC LIMIT 1
    `).get(requesterId, recipientIdeaId) as RequestRow | undefined;
  }

  /** Whether the idea's maker proved control of the source, or only says the project is theirs. */
  makerVerified(ideaId: string): boolean {
    return Boolean(this.raw.prepare(`
      SELECT 1 FROM project_claims_v2 WHERE idea_id = ? AND status = 'verified'
    `).get(ideaId));
  }

  /** Why this viewer cannot ask for an introduction to the idea's maker, or null when they can. */
  contactBlocker(ideaId: string, viewerId: string | null): string | null {
    if (!this.database.getPublicIdea(ideaId)) return 'not_published';
    const owner = this.ideaOwner(ideaId);
    if (!owner) return 'no_known_maker';
    if (!this.ideaMatchingEnabled(ideaId) || !this.actorMatchingEnabled(owner)) return 'maker_not_open';
    if (this.database.getMemberAccount(owner)?.status !== 'active') return 'maker_not_open';
    if (!viewerId) return null;
    if (owner === viewerId) return 'own_idea';
    if (this.blockedBetween(owner, viewerId)) return 'not_available';
    const reverse = this.raw.prepare(`
      SELECT status FROM connection_requests
      WHERE requester_actor_id = ? AND recipient_actor_id = ? AND status IN ('pending', 'accepted') LIMIT 1
    `).get(owner, viewerId) as { status: 'pending' | 'accepted' } | undefined;
    if (reverse) return reverse.status === 'pending' ? 'asked_you' : 'already_accepted';
    const prior = this.priorRequest(viewerId, ideaId);
    if (prior && ['pending', 'accepted'].includes(prior.status)) return `already_${prior.status}`;
    if (prior && ['declined', 'blocked'].includes(prior.status)) return 'not_available';
    return null;
  }

  /** Suggestions for every idea this member made: alike ideas and complementary needs, each with its reasons. */
  matchesFor(actorId: string, limit = 12): MatchSuggestion[] {
    if (!this.actorMatchingEnabled(actorId)) return [];
    const own = this.ownIdeaIds(actorId).filter((id) => this.ideaMatchingEnabled(id));
    const vectors = this.database.matchableVectors();
    const all = this.database.allPublicIdeas();
    const best = new Map<string, MatchSuggestion & { score: number }>();
    const consider = (forIdea: PublicIdea, idea: PublicIdea, reasons: string[], intent: ConnectionIntent, score: number) => {
      if (this.contactBlocker(idea.id, actorId) !== null) return;
      const existing = best.get(idea.id);
      if (existing) {
        existing.reasons = [...new Set([...existing.reasons, ...reasons])];
        existing.score += score;
        if (intent !== 'general') existing.suggestedIntent = intent;
        return;
      }
      best.set(idea.id, { forIdea: { id: forIdea.id, title: forIdea.title }, idea, reasons, suggestedIntent: intent, score });
    };
    for (const id of own) {
      const mine = this.database.getPublicIdea(id);
      if (!mine) continue;
      this.database.similarIdeas(id, 8, vectors).forEach((similar: SimilarIdea, rank) => {
        const { reasons, ...idea } = similar;
        consider(mine, idea, reasons, 'general', 8 - rank);
      });
      for (const other of all) {
        if (other.id === id) continue;
        for (const pair of COMPLEMENTS) {
          if (mine.needs.includes(pair.need) && other.needs.includes(pair.offer)) {
            consider(mine, other, [`offers ${pair.label}, which you are looking for`], pair.intent, 10);
          }
          if (mine.needs.includes(pair.offer) && other.needs.includes(pair.need)) {
            consider(mine, other, [`is looking for ${pair.label}, which you offer`], pair.intent, 10);
          }
        }
      }
    }
    return [...best.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ score: _score, ...suggestion }) => suggestion);
  }

  request(input: {
    requesterId: string;
    recipientIdeaId: string;
    requesterIdeaId: string | null;
    intent: ConnectionIntent;
    message: string | null;
  }, now = Date.now()): ConnectionView {
    const blocker = this.contactBlocker(input.recipientIdeaId, input.requesterId);
    if (blocker === 'own_idea') throw new AppError('CONNECTION_NOT_ALLOWED', 'This is your own idea.', 409);
    if (blocker?.startsWith('already_')) throw new AppError('CONNECTION_NOT_ALLOWED', 'You already asked the maker of this idea.', 409);
    if (blocker === 'asked_you') throw new AppError('CONNECTION_NOT_ALLOWED', 'This maker already asked you. Answer their request under My ideas.', 409);
    if (blocker) throw new AppError('CONNECTION_NOT_ALLOWED', 'The maker of this idea cannot be contacted through Idea Map.', 409);
    if (input.requesterIdeaId && !this.ownIdeaIds(input.requesterId).includes(input.requesterIdeaId)) {
      throw new AppError('INVALID_INPUT', 'Choose one of your own published ideas, or none.', 400);
    }
    const recent = this.raw.prepare(`
      SELECT COUNT(*) AS count FROM connection_requests WHERE requester_actor_id = ? AND created_at >= ?
    `).get(input.requesterId, now - DAY) as { count: number };
    if (recent.count >= REQUESTS_PER_DAY) {
      throw new AppError('MEMBER_RATE_LIMITED', `You can send ${REQUESTS_PER_DAY} contact requests per day.`, 429, 3600);
    }
    const open = this.raw.prepare(`
      SELECT COUNT(*) AS count FROM connection_requests WHERE requester_actor_id = ? AND status = 'pending'
    `).get(input.requesterId) as { count: number };
    if (open.count >= OPEN_REQUESTS) {
      throw new AppError('MEMBER_RATE_LIMITED', 'Wait until some of your open requests are answered.', 429, 3600);
    }
    const id = randomUUID();
    this.raw.prepare(`
      INSERT INTO connection_requests
        (id, requester_actor_id, requester_idea_id, recipient_actor_id, recipient_idea_id, intent, message,
         status, created_at, expires_at, updated_at, notice_state, notice_updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)
    `).run(id, input.requesterId, input.requesterIdeaId, this.ideaOwner(input.recipientIdeaId), input.recipientIdeaId,
      input.intent, input.message, now, now + REQUEST_TTL_DAYS * DAY, now, this.mailAvailable ? 'pending' : 'none', now);
    return this.view(this.row(id)!, input.requesterId);
  }

  private row(id: string): RequestRow | undefined {
    return this.raw.prepare('SELECT * FROM connection_requests WHERE id = ?').get(id) as RequestRow | undefined;
  }

  private email(actorId: string | null): string | null {
    if (!actorId) return null;
    const row = this.raw.prepare(`
      SELECT verified_email FROM auth_identities WHERE actor_id = ? AND verified_email IS NOT NULL
      ORDER BY last_seen_at DESC LIMIT 1
    `).get(actorId) as { verified_email: string } | undefined;
    return row?.verified_email ?? null;
  }

  /** Requests waiting for this member's answer. */
  openRequests(actorId: string): number {
    return (this.raw.prepare(`
      SELECT COUNT(*) AS count FROM connection_requests WHERE recipient_actor_id = ? AND status = 'pending'
    `).get(actorId) as { count: number }).count;
  }

  /**
   * Mail notices to send now. Everything that no longer needs one is settled as skipped here: answered or expired
   * requests, members who turned mails off or are not active, and more than three mails per person and day.
   */
  dueNotices(now = Date.now()): Array<{ id: string; to: string; ideaTitle: string; expiresAt: number }> {
    const rows = this.raw.prepare(`
      SELECT id, recipient_actor_id, recipient_idea_id, status, expires_at, notice_attempts, notice_updated_at
      FROM connection_requests WHERE notice_state = 'pending' ORDER BY created_at LIMIT 100
    `).all() as Array<{
      id: string; recipient_actor_id: string | null; recipient_idea_id: string | null; status: ConnectionStatus;
      expires_at: number; notice_attempts: number; notice_updated_at: number;
    }>;
    const planned = new Map<string, number>();
    const due: Array<{ id: string; to: string; ideaTitle: string; expiresAt: number }> = [];
    for (const row of rows) {
      const actorId = row.recipient_actor_id;
      const to = this.email(actorId);
      const idea = this.ideaRef(row.recipient_idea_id);
      const wanted = actorId && to && idea && row.status === 'pending' && row.expires_at > now
        && this.contactEmailEnabled(actorId) && this.database.getMemberAccount(actorId)?.status === 'active';
      if (!wanted) {
        this.settleNotice(row.id, 'skipped', now);
        continue;
      }
      if (row.notice_updated_at + (NOTICE_RETRY_MS[row.notice_attempts] ?? 0) > now) continue;
      const sentToday = (this.raw.prepare(`
        SELECT COUNT(*) AS count FROM connection_requests
        WHERE recipient_actor_id = ? AND notice_state = 'sent' AND notice_updated_at > ?
      `).get(actorId, now - DAY) as { count: number }).count + (planned.get(actorId) ?? 0);
      if (sentToday >= NOTICES_PER_RECIPIENT_AND_DAY) {
        this.settleNotice(row.id, 'skipped', now);
        continue;
      }
      planned.set(actorId, (planned.get(actorId) ?? 0) + 1);
      due.push({ id: row.id, to, ideaTitle: idea.title, expiresAt: row.expires_at });
    }
    return due;
  }

  settleNotice(id: string, outcome: 'sent' | 'retry' | 'failed' | 'skipped', now = Date.now()): void {
    if (outcome === 'retry') {
      this.raw.prepare(`
        UPDATE connection_requests SET notice_attempts = notice_attempts + 1, notice_updated_at = ?,
          notice_state = CASE WHEN notice_attempts + 1 >= ? THEN 'failed' ELSE 'pending' END
        WHERE id = ? AND notice_state = 'pending'
      `).run(now, NOTICE_RETRY_MS.length, id);
      return;
    }
    this.raw.prepare(`
      UPDATE connection_requests SET notice_state = ?, notice_updated_at = ? WHERE id = ? AND notice_state = 'pending'
    `).run(outcome, now, id);
  }

  private ideaRef(id: string | null): { id: string; title: string } | null {
    if (!id) return null;
    const row = this.raw.prepare('SELECT id, title FROM ideas WHERE id = ?').get(id) as { id: string; title: string } | undefined;
    return row ?? null;
  }

  private view(row: RequestRow, actorId: string): ConnectionView {
    const incoming = row.recipient_actor_id === actorId;
    const other = incoming ? row.requester_actor_id : row.recipient_actor_id;
    const email = row.status === 'accepted' ? this.email(other) : null;
    return {
      id: row.id,
      direction: incoming ? 'incoming' : 'outgoing',
      status: row.status,
      intent: row.intent,
      message: row.message,
      recipientIdea: this.ideaRef(row.recipient_idea_id),
      requesterIdea: this.ideaRef(row.requester_idea_id),
      createdAt: new Date(row.created_at).toISOString(),
      expiresAt: new Date(row.expires_at).toISOString(),
      contact: email ? { email } : null,
    };
  }

  list(actorId: string): ConnectionView[] {
    const rows = this.raw.prepare(`
      SELECT * FROM connection_requests
      WHERE (recipient_actor_id = ? AND status IN ('pending', 'accepted'))
         OR requester_actor_id = ?
      ORDER BY created_at DESC LIMIT 100
    `).all(actorId, actorId) as RequestRow[];
    return rows.map((row) => this.view(row, actorId));
  }

  respond(actorId: string, requestId: string, action: 'accept' | 'decline' | 'block' | 'report' | 'withdraw' | 'revoke', now = Date.now()): ConnectionView {
    const row = this.row(requestId);
    const isRecipient = row?.recipient_actor_id === actorId;
    const isRequester = row?.requester_actor_id === actorId;
    if (!row || (!isRecipient && !isRequester)) throw new AppError('NOT_FOUND', 'Contact request not found.', 404);
    const update = (status: ConnectionStatus, extra = '') => {
      this.raw.prepare(`UPDATE connection_requests SET status = ?, responded_at = ?, updated_at = ?${extra} WHERE id = ?`)
        .run(status, now, now, requestId);
    };
    const refuse = () => {
      throw new AppError('CONNECTION_ACTION_NOT_ALLOWED', 'This request cannot change that way any more.', 409);
    };
    this.raw.transaction(() => {
      if (action === 'withdraw') {
        if (!isRequester || row.status !== 'pending') refuse();
        update('withdrawn');
      } else if (action === 'revoke') {
        if (row.status !== 'accepted') refuse();
        update('revoked');
      } else {
        if (!isRecipient || row.status !== 'pending') {
          if (!(isRecipient && row.status === 'accepted' && (action === 'block' || action === 'report'))) refuse();
        }
        if (action === 'accept') update('accepted');
        if (action === 'decline') update('declined');
        if (action === 'block' || action === 'report') {
          update('blocked', action === 'report' ? ', reported = 1' : '');
          if (row.requester_actor_id) {
            this.raw.prepare(`
              INSERT INTO actor_blocks (blocker_actor_id, blocked_actor_id, created_at) VALUES (?, ?, ?)
              ON CONFLICT DO NOTHING
            `).run(actorId, row.requester_actor_id, now);
          }
        }
      }
    })();
    return this.view(this.row(requestId)!, actorId);
  }

  /**
   * Pending requests expire after 30 days; declined, expired and withdrawn ones are removed 30 days later, revoked
   * ones after 90 days. Reported requests stay until an operator resolves them.
   */
  applyRetention(now = Date.now()): { expired: number; removed: number } {
    return this.raw.transaction(() => {
      const expired = this.raw.prepare(`
        UPDATE connection_requests SET status = 'expired', updated_at = ? WHERE status = 'pending' AND expires_at < ?
      `).run(now, now).changes;
      const removed = this.raw.prepare(`
        DELETE FROM connection_requests
        WHERE reported = 0 AND (
          (status IN ('declined', 'expired', 'withdrawn') AND updated_at < ?)
          OR (status = 'revoked' AND updated_at < ?)
          OR (status = 'blocked' AND updated_at < ?)
        )
      `).run(now - 30 * DAY, now - 90 * DAY, now - 180 * DAY).changes;
      this.raw.prepare('DELETE FROM idea_needs WHERE expires_at < ?').run(now - 30 * DAY);
      return { expired, removed };
    })();
  }

  /** Operator view of reported requests, without email addresses. */
  reported(): Array<{ id: string; intent: ConnectionIntent; message: string | null; recipientIdeaId: string | null; requesterActorId: string | null; updatedAt: string }> {
    return (this.raw.prepare(`
      SELECT id, intent, message, recipient_idea_id, requester_actor_id, updated_at FROM connection_requests
      WHERE reported = 1 ORDER BY updated_at DESC
    `).all() as Array<{ id: string; intent: ConnectionIntent; message: string | null; recipient_idea_id: string | null; requester_actor_id: string | null; updated_at: number }>)
      .map((row) => ({
        id: row.id,
        intent: row.intent,
        message: row.message,
        recipientIdeaId: row.recipient_idea_id,
        requesterActorId: row.requester_actor_id,
        updatedAt: new Date(row.updated_at).toISOString(),
      }));
  }
}
