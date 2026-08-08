import { describe, expect, it } from 'vitest';
import { IdeaDatabase } from './database.js';

const DAY = 24 * 60 * 60 * 1000;

describe('privacy retention', () => {
  it('removes expired operational data without deleting published ideas or revisions', () => {
    const now = Date.UTC(2026, 7, 7, 12);
    const old = now - 100 * DAY;
    const database = new IdeaDatabase(':memory:', false);

    const rejected = database.createSubmission('https://example.org/rejected', 'example.org', 'old-rejected-key', old);
    database.setSubmissionStatus(rejected.id, 'rejected', { decision: 'reject', reasonCode: 'no_concrete_idea' }, old);

    const accepted = database.createSubmission('https://example.org/accepted', 'example.org', 'old-published-key', old);
    database.publish(accepted.id, {
      decision: 'publish',
      reason_code: 'concrete_idea',
      is_spam: false,
      ideas: [{
        title: 'Durable public idea', summary: 'The public record must survive operational cleanup.',
        category: 'Infrastructure', type: 'tool', tags: ['retention'], country: 'DE',
        location_confidence: 0.9, confidence: 0.95,
      }],
    }, old);
    const ideaId = database.listIdeas()[0].id;
    const report = database.createIdeaReport(ideaId, 'old-report-key', { kind: 'incorrect', email: 'person@example.org' }, old);
    expect(report).not.toBeNull();
    database.raw.prepare("UPDATE idea_reports SET status = 'resolved', resolved_at = ?, updated_at = ? WHERE id = ?")
      .run(old, old, report!.id);
    database.raw.prepare(`
      INSERT INTO client_limits
        (client_key, hour_started_at, day_started_at, expires_at)
      VALUES ('expired-limit-key', ?, ?, ?)
    `).run(old, old, old);
    database.raw.prepare("INSERT INTO inference_days (day, count) VALUES ('2026-01-01', 4)").run();

    const result = database.applyRetention({ rejectedSubmissionDays: 30, eventDays: 30, reportDays: 90 }, now);

    expect(result).toEqual({
      deletedSubmissions: 1,
      anonymizedPublishedSubmissions: 1,
      deletedEvents: 1,
      deletedInferenceDays: 1,
      deletedReports: 1,
      deletedClientLimits: 1,
    });
    expect(database.listIdeas()).toHaveLength(1);
    expect(database.raw.prepare('SELECT COUNT(*) count FROM idea_revisions').get()).toEqual({ count: 1 });
    expect(database.getSubmissionRow(accepted.id)?.client_key).toBe(`expired:${accepted.id}`);
    expect(database.getSubmissionRow(rejected.id)).toBeUndefined();
    database.close();
  });
});
