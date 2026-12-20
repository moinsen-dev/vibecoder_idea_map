import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Header } from './components/Header';
import { AccountPanel } from './components/AccountPanel';
import { SubmissionForm } from './components/SubmissionForm';
import { IdeaGlobe } from './components/IdeaGlobe';
import { IdeaFeed } from './components/IdeaFeed';
import { Metrics } from './components/Metrics';
import { IdeaDetail } from './components/IdeaDetail';
import { ExploreView } from './components/ExploreView';
import { StatsView } from './components/StatsView';
import { CorpusReview } from './components/CorpusReview';
import { TrustCenter } from './components/TrustCenter';
import { LegalPage } from './components/LegalPage';
import { SiteFooter, type LegalPageId } from './components/SiteFooter';
import { accountPanelRequested, pathWithoutAccountRequest } from './account-navigation';
import { extractAccountSession, extractIdeas, extractMetrics, idFrom, messageFrom, readJson, statusFrom } from './api';
import type { AccountSession, AccountState, AppView, Idea, Metrics as MetricsType, SubmissionState } from './types';

const finalStatuses = new Set(['published', 'publish', 'rejected', 'reject', 'unreadable', 'insufficient_content', 'failed', 'error']);

function legalPageFromPath(pathname: string): LegalPageId | null {
  const value = pathname.replace(/\/+$/, '') || '/';
  if (value === '/impressum') return 'impressum';
  if (value === '/datenschutz') return 'datenschutz';
  if (value === '/nutzungsbedingungen') return 'nutzungsbedingungen';
  return null;
}

const publicReasons: Record<string, string> = {
  no_concrete_idea: 'No concrete app or tool idea was found in this source.',
  insufficient_content: 'The source did not contain enough readable content.',
  unreadable: 'The source could not be read safely.',
  spam: 'The submission was rejected as spam.',
  unsafe_source: 'The source could not be processed safely.',
};

function publicMessage(value: unknown, fallback: string): string {
  const message = messageFrom(value, fallback);
  return publicReasons[message] ?? message;
}

function mergeIdeas(current: Idea[], incoming: Idea[]): Idea[] {
  const ids = new Set(incoming.map((idea) => idea.id));
  return [...incoming, ...current.filter((idea) => !ids.has(idea.id))]
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
}

function stateForResponse(value: unknown): SubmissionState {
  const status = statusFrom(value);
  const message = publicMessage(value, 'The source could not be processed.');
  if (status === 'published' || status === 'publish') return { kind: 'published', message: 'Link processed. Idea discovered.' };
  if (status === 'rejected' || status === 'reject') return { kind: 'rejected', message };
  if (status === 'unreadable' || status === 'insufficient_content') return { kind: 'unreadable', message };
  if (status === 'unavailable' || status === 'ai_unavailable') return { kind: 'unavailable', message };
  if (status === 'blocked' || status === 'rate_limited') return { kind: 'limited', message };
  if (status === 'queued' || status === 'processing' || status === 'pending') return { kind: 'processing', message: 'Reading the source and looking for concrete ideas…' };
  return { kind: 'error', message };
}

function App() {
  const [active, setActive] = useState<AppView>('live');
  const [legalPage, setLegalPage] = useState<LegalPageId | null>(() => legalPageFromPath(window.location.pathname));
  const [url, setUrl] = useState('');
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [metrics, setMetrics] = useState<MetricsType>({
    totalIdeas: 0,
    representedCountries: 0,
    ideasToday: 0,
  });
  const [latestId, setLatestId] = useState<string | null>(null);
  const [submission, setSubmission] = useState<SubmissionState>({ kind: 'idle', message: '' });
  const [selectedIdea, setSelectedIdea] = useState<Idea | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [account, setAccount] = useState<AccountState>({ kind: 'loading' });
  const [accountOpen, setAccountOpen] = useState(() => accountPanelRequested(window.location.search));
  const pollTimer = useRef<number | null>(null);
  const isProductPage = legalPage === null;

  const applyPayload = useCallback((payload: unknown) => {
    const incoming = extractIdeas(payload);
    if (incoming.length) {
      setIdeas((current) => mergeIdeas(current, incoming));
      setLatestId(incoming[0].id);
    }
    const nextMetrics = extractMetrics(payload);
    if (nextMetrics) setMetrics(nextMetrics);
    return incoming;
  }, []);

  const refreshMetrics = useCallback(async () => {
    const response = await fetch('/api/stats');
    const value = await readJson(response);
    const next = extractMetrics(value);
    if (next) setMetrics(next);
  }, []);

  const refreshIdeas = useCallback(async () => {
    const value = await fetch('/api/ideas?limit=30').then(readJson);
    const loaded = extractIdeas(value);
    setIdeas(loaded);
    setSelectedIdea((current) => current
      ? loaded.find((idea) => idea.id === current.id) ?? current
      : null);
  }, []);

  const refreshAccount = useCallback(async () => {
    try {
      // Behind Cloudflare Access an anonymous probe is answered with a cross-origin login redirect that the
      // page's connect-src would block; read it as "signed out" instead of following it.
      const response = await fetch('/api/account/session', {
        credentials: 'same-origin',
        headers: { accept: 'application/json' },
        redirect: 'manual',
      });
      if (response.type === 'opaqueredirect') {
        setAccount({ kind: 'signed-out' });
        return;
      }
      const contentType = response.headers.get('content-type') ?? '';
      if (response.ok && !contentType.includes('application/json')) {
        setAccount({ kind: 'signed-out' });
        return;
      }
      const payload = await readJson(response);
      const session = extractAccountSession(payload);
      setAccount(session
        ? { kind: 'member', session }
        : { kind: 'unavailable', message: 'Account access returned an invalid session.' });
    } catch (error) {
      const details = error as Error & { status?: number; body?: unknown };
      if (details.status === 401 || details.status === 403) {
        setAccount({ kind: 'signed-out' });
      } else {
        setAccount({
          kind: 'unavailable',
          message: messageFrom(details.body, 'Account actions are temporarily unavailable.'),
        });
      }
    }
  }, []);

  useEffect(() => {
    void refreshAccount();
  }, [refreshAccount]);

  useEffect(() => {
    const nextPath = pathWithoutAccountRequest(window.location.href);
    if (nextPath) window.history.replaceState({}, '', nextPath);
  }, []);

  useEffect(() => {
    if (!isProductPage) return;
    let cancelled = false;
    Promise.allSettled([fetch('/api/ideas?limit=30').then(readJson), fetch('/api/stats').then(readJson)])
      .then(([ideasResult, metricsResult]) => {
        if (cancelled) return;
        if (ideasResult.status === 'fulfilled') {
          const loaded = extractIdeas(ideasResult.value);
          setIdeas(loaded);
          setLatestId(loaded[0]?.id ?? null);
        }
        if (metricsResult.status === 'fulfilled') {
          const loaded = extractMetrics(metricsResult.value);
          if (loaded) setMetrics(loaded);
        }
      });
    return () => { cancelled = true; };
  }, [isProductPage]);

  useEffect(() => {
    if (!isProductPage) return;
    if (!('EventSource' in window)) return;
    const events = new EventSource('/api/events');
    const receive = (event: MessageEvent<string>) => {
      try {
        const payload = JSON.parse(event.data) as unknown;
        const incoming = applyPayload(payload);
        if (incoming.length) {
          setSubmission({ kind: 'published', message: 'Link processed. Idea discovered.' });
          void refreshMetrics().catch(() => undefined);
        }
      } catch { /* keep stream alive after an invalid event */ }
    };
    events.onmessage = receive;
    events.addEventListener('publication', receive as EventListener);
    events.addEventListener('ideas.published', receive as EventListener);
    events.addEventListener('idea.published', receive as EventListener);
    return () => events.close();
  }, [applyPayload, isProductPage, refreshMetrics]);

  useEffect(() => {
    const onPopState = () => setLegalPage(legalPageFromPath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    document.title = legalPage === 'impressum'
      ? 'Impressum · Idea Map'
      : legalPage === 'datenschutz'
        ? 'Datenschutz · Idea Map'
        : legalPage === 'nutzungsbedingungen'
          ? 'Nutzungsbedingungen · Idea Map'
          : active === 'portfolio'
            ? 'Portfolio · Idea Map'
            : active === 'trust'
              ? 'Projekt-Vertrauen · Idea Map'
              : 'Idea Map';
  }, [active, legalPage]);

  useEffect(() => () => {
    if (pollTimer.current) window.clearTimeout(pollTimer.current);
  }, []);

  const pollSubmission = useCallback(async (id: string, attempt = 0): Promise<void> => {
    if (attempt >= 90) {
      setSubmission({ kind: 'unavailable', message: 'Analysis is taking longer than expected. Please try again later.' });
      return;
    }
    try {
      const payload = await fetch(`/api/account/submissions/${encodeURIComponent(id)}`, {
        credentials: 'same-origin',
      }).then(readJson);
      applyPayload(payload);
      const status = statusFrom(payload);
      if (finalStatuses.has(status)) {
        setSubmission(stateForResponse(payload));
        if (status === 'published' || status === 'publish') {
          setUrl('');
          await refreshMetrics().catch(() => undefined);
        }
        return;
      }
    } catch (error) {
      const status = (error as Error & { status?: number }).status;
      if (status && status >= 400 && status < 500) {
        setSubmission({ kind: 'error', message: (error as Error).message });
        return;
      }
    }
    pollTimer.current = window.setTimeout(() => void pollSubmission(id, attempt + 1), 1000);
  }, [applyPayload, refreshMetrics]);

  const submit = async (event: FormEvent<HTMLFormElement>, turnstileToken?: string) => {
    event.preventDefault();
    if (account.kind !== 'member' || !account.session.canPublish) {
      setAccountOpen(true);
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('scheme');
    } catch {
      setSubmission({ kind: 'error', message: 'Paste a complete public http or https link.' });
      return;
    }
    setSubmission({ kind: 'processing', message: 'Reading the source and looking for concrete ideas…' });
    try {
      const payload = await fetch('/api/account/submissions', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          'x-idea-map-csrf': account.session.csrfToken,
        },
        body: JSON.stringify({ url: parsed.toString(), ...(turnstileToken ? { turnstileToken } : {}) }),
      }).then(readJson);
      const incoming = applyPayload(payload);
      const state = stateForResponse(payload);
      setSubmission(state.kind === 'error' && idFrom(payload) ? { kind: 'processing', message: 'Reading the source and looking for concrete ideas…' } : state);
      if (incoming.length || state.kind === 'published') {
        setUrl('');
        await refreshMetrics().catch(() => undefined);
        return;
      }
      const id = idFrom(payload);
      if (id && state.kind === 'processing') void pollSubmission(id);
    } catch (error) {
      const details = error as Error & { status?: number; body?: unknown };
      const status = details.status ?? 0;
      if (status === 401 || status === 403) {
        setSubmission({ kind: 'error', message: messageFrom(details.body, 'Account verification is required.') });
        void refreshAccount();
        setAccountOpen(true);
      } else if (status === 429) setSubmission({ kind: 'limited', message: messageFrom(details.body, details.message) });
      else if (status === 422) setSubmission(stateForResponse(details.body));
      else if (status === 503) setSubmission({ kind: 'unavailable', message: messageFrom(details.body, 'The local AI is unavailable. Nothing was published.') });
      else setSubmission({ kind: 'error', message: details.message || 'The link could not be submitted.' });
    } finally {
      setTurnstileResetKey((value) => value + 1);
    }
  };

  const receiveAccountSession = useCallback((session: AccountSession) => {
    setAccount({ kind: 'member', session });
  }, []);

  const accountDeleted = useCallback(() => {
    setAccount({ kind: 'signed-out' });
    setAccountOpen(false);
    setActive('live');
    setSubmission({ kind: 'idle', message: 'Account data deleted. Browsing remains public.' });
  }, []);

  const openAccount = useCallback(() => {
    setSelectedIdea(null);
    setAccountOpen(true);
  }, []);
  const closeAccount = useCallback(() => setAccountOpen(false), []);

  const navigate = (target: AppView) => {
    if ((target === 'portfolio' || target === 'trust')
      && (account.kind !== 'member' || account.session.account.status !== 'active')) {
      setAccountOpen(true);
      return;
    }
    if (legalPage) {
      window.history.pushState({}, '', '/');
      setLegalPage(null);
    }
    setAccountOpen(false);
    setActive(target);
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  const navigateLegal = (target: LegalPageId) => {
    setSelectedIdea(null);
    window.history.pushState({}, '', `/${target}`);
    setLegalPage(target);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <div className={`app-shell${legalPage ? ' legal-active' : ''}${!legalPage && (active === 'portfolio' || active === 'trust') ? ' workspace-active' : ''}`}>
      <Header active={active} onNavigate={navigate} account={account} onAccount={openAccount} />
      <main className={`app-view-${active}`}>
        {legalPage ? <LegalPage page={legalPage} onBack={() => navigate('live')} /> : null}
        {!legalPage && active === 'live' ? (
          <>
            <SubmissionForm
              state={submission}
              url={url}
              onUrlChange={setUrl}
              onSubmit={submit}
              turnstileResetKey={turnstileResetKey}
              account={account}
              onAccount={openAccount}
            />
            <div className="live-grid">
              <IdeaGlobe ideas={ideas} latestId={latestId} />
              <div className="desktop-feed-status" aria-live="polite">
                {submission.kind === 'published' ? <CheckCircle2 aria-hidden="true" /> : null}
                <span>{submission.message || 'Watching for new ideas around the world.'}</span>
              </div>
              <IdeaFeed ideas={ideas} latestId={latestId} onSelect={setSelectedIdea} />
            </div>
            <Metrics metrics={metrics} />
          </>
        ) : null}
        {!legalPage && active === 'explore' ? <ExploreView ideas={ideas} onSelect={setSelectedIdea} /> : null}
        {!legalPage && active === 'stats' ? <StatsView ideas={ideas} metrics={metrics} /> : null}
        {!legalPage && active === 'portfolio' && account.kind === 'member' && account.session.account.status === 'active'
          ? <CorpusReview />
          : null}
        {!legalPage && active === 'trust' && account.kind === 'member' && account.session.account.status === 'active'
          ? <TrustCenter
            session={account.session}
            ideas={ideas}
            onBack={() => setAccountOpen(true)}
            onTrustChanged={() => void refreshIdeas()}
          />
          : null}
      </main>
      <IdeaDetail
        idea={selectedIdea}
        account={account}
        onClose={() => setSelectedIdea(null)}
        onAccount={openAccount}
        onTrust={() => {
          setSelectedIdea(null);
          navigate('trust');
        }}
        onTrustChanged={() => void refreshIdeas()}
      />
      <AccountPanel
        account={account}
        open={accountOpen}
        onClose={closeAccount}
        onSession={receiveAccountSession}
        onDeleted={accountDeleted}
        onOpenPortfolio={() => navigate('portfolio')}
        onOpenTrust={() => navigate('trust')}
      />
      {!legalPage && (active === 'portfolio' || active === 'trust') ? null : <SiteFooter onLegalNavigate={navigateLegal} />}
    </div>
  );
}

export default App;
