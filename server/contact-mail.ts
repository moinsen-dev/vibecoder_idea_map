import type { AppConfig } from './config.js';
import type { ConnectionService } from './connections.js';

export type ContactMail = { id: string; to: string; subject: string; text: string };
/** `retry` keeps the notice for a later attempt, `failed` gives up on it. */
export type MailOutcome = 'sent' | 'retry' | 'failed';
export interface MailSender {
  send(mail: ContactMail): Promise<MailOutcome>;
}

const RESEND_URL = 'https://api.resend.com/emails';

/** Transactional mail over the Resend HTTPS API; plain text only, so no tracking pixels or rewritten links. */
export class ResendMailSender implements MailSender {
  constructor(
    private readonly options: { apiKey: string; from: string },
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async send(mail: ContactMail): Promise<MailOutcome> {
    try {
      const response = await this.fetcher(RESEND_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.options.apiKey}`,
          'Content-Type': 'application/json',
          'User-Agent': 'idea-map/1',
          // A retry after a lost answer must not reach the person twice.
          'Idempotency-Key': `contact-request/${mail.id}`,
        },
        body: JSON.stringify({ from: this.options.from, to: [mail.to], subject: mail.subject, text: mail.text }),
        signal: AbortSignal.timeout(10_000),
      });
      await response.body?.cancel();
      if (response.ok) return 'sent';
      // Never log the answer: it can repeat the recipient's address.
      console.error(`Contact mail refused with HTTP ${response.status}`);
      return response.status === 400 || response.status === 422 ? 'failed' : 'retry';
    } catch {
      console.error('Contact mail could not reach the mail service');
      return 'retry';
    }
  }
}

/** Test and local fixture mode: keeps mails in memory and never sends anything. */
export class FixtureMailSender implements MailSender {
  readonly sent: ContactMail[] = [];

  async send(mail: ContactMail): Promise<MailOutcome> {
    this.sent.push(mail);
    return 'sent';
  }
}

export function createMailSender(config: Pick<AppConfig, 'fixtureMode' | 'contactMail'>): MailSender | null {
  if (config.fixtureMode) return new FixtureMailSender();
  return config.contactMail ? new ResendMailSender(config.contactMail) : null;
}

/** Says that a request waits and where to answer it; neither the sender nor their note is in the mail. */
export function contactMail(
  notice: { id: string; to: string; ideaTitle: string; expiresAt: number },
  publicOrigin: string,
): ContactMail {
  const title = notice.ideaTitle.replace(/\s+/g, ' ').trim();
  const until = new Date(notice.expiresAt).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });
  return {
    id: notice.id,
    to: notice.to,
    subject: `Someone wants to connect about “${title}”`,
    text: [
      'Hello,',
      '',
      `someone on Idea Map would like to get in touch about your idea “${title}”.`,
      '',
      'Read the request and accept or decline it here:',
      `${publicOrigin}/mine`,
      '',
      `They do not see your email address. Both addresses are exchanged only if you accept. If you do nothing, the request expires on ${until}.`,
      '',
      'You get this mail because you said on Idea Map that this project is yours. You can turn these mails off on the same page.',
      '',
      `Idea Map · Imprint: ${publicOrigin}/impressum · Privacy: ${publicOrigin}/datenschutz`,
      '',
    ].join('\n'),
  };
}

/** Works through the notices stored with the contact requests; a mail problem never affects the request itself. */
export class ContactNotifier {
  private running: Promise<void> | null = null;
  private again = false;

  constructor(
    private readonly connections: ConnectionService,
    private readonly sender: MailSender | null,
    private readonly publicOrigin: string,
  ) {}

  wake(): void {
    if (!this.sender) return;
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = this.flush()
      .catch((error: unknown) => console.error('Contact notices failed', error instanceof Error ? error.message : 'unknown'))
      .finally(() => {
        this.running = null;
        if (this.again) {
          this.again = false;
          this.wake();
        }
      });
  }

  async flush(now = Date.now()): Promise<void> {
    if (!this.sender) return;
    for (const notice of this.connections.dueNotices(now)) {
      const outcome = await this.sender.send(contactMail(notice, this.publicOrigin));
      this.connections.settleNotice(notice.id, outcome, now);
    }
  }

  async idle(): Promise<void> {
    while (this.running) await this.running;
  }
}
