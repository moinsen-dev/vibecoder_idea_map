import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Header } from './components/Header';
import { AccountPanel } from './components/AccountPanel';
import { SubmissionForm } from './components/SubmissionForm';
import { IdeaGlobe, type IdeaArrival } from './components/IdeaGlobe';
import { IdeaFeed } from './components/IdeaFeed';
import { Metrics } from './components/Metrics';
import { IdeaDetail } from './components/IdeaDetail';
import { FindView } from './components/FindView';
import { ExploreView, filterFromSearch, filterToSearch } from './components/ExploreView';
import { GlobeLegend } from './components/GlobeLegend';
import { MyIdeas } from './components/MyIdeas';
import { DeviceApproval } from './components/DeviceApproval';
import { StatsView } from './components/StatsView';
import { CorpusReview } from './components/CorpusReview';
import { TrustCenter } from './components/TrustCenter';
import { LegalPage } from './components/LegalPage';
import { SiteFooter, type LegalPageId } from './components/SiteFooter';
import { accountPanelRequested, pathWithoutAccountRequest } from './account-navigation';
import { extractAccountSession, extractIdeas, extractMetrics, extractStats, idFrom, messageFrom, normalizeIdea, readJson, statusFrom } from './api';
import type { AccountSession, AccountState, AppView, ExploreFilter, Idea, IdeaType, Metrics as MetricsType, SourceRelation, StatsDetail, SubmissionState } from './types';

const finalStatuses = new Set(['published', 'publish', 'rejected', 'reject', 'unreadable', 'insufficient_content', 'failed', 'error']);

const FEED_LIMIT = 200;
/** Ideas published before the page opened are history, not arrivals; the grace absorbs server/client clock skew. */
const ARRIVAL_CLOCK_GRACE_MS = 120_000;

/** The product views own a path each, so every screen and every filtered list can be linked and shared. */
function viewFromPath(pathname: string): AppView {
  const value = pathname.replace(/\/+$/, '') || '/';
  if (value === '/live') return 'live';
  if (value === '/explore') return 'explore';
  if (value === '/stats') return 'stats';
  if (value === '/mine') return 'mine';
  if (value === '/connect') return 'connect';
  return 'find';
}

function ideaIdFromPath(pathname: string): string | null {
  const match = /^\/i\/([^/]+)\/?$/.exec(pathname);
  return match ? decodeURIComponent(match[1]) : null;
}

function pathForView(view: AppView, filter: ExploreFilter): string {
  if (view === 'explore') {
    const search = filterToSearch(filter);
    return `/explore${search ? `?${search}` : ''}`;
  }
  if (view === 'live') return '/live';
  if (view === 'stats') return '/stats';
  if (view === 'mine') return '/mine';
  if (view === 'connect') return `/connect${window.location.pathname === '/connect' ? window.location.search : ''}`;
  return '/';
}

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
  const [active, setActive] = useState<AppView>(() => viewFromPath(window.location.pathname));
  const [exploreFilter, setExploreFilter] = useState<ExploreFilter>(() => filterFromSearch(window.location.search));
  const [stats, setStats] = useState<StatsDetail | null>(null);
  const [hiddenTypes, setHiddenTypes] = useState<Set<IdeaType>>(() => new Set());
  const [legalPage, setLegalPage] = useState<LegalPageId | null>(() => legalPageFromPath(window.location.pathname));
  const [url, setUrl] = useState('');
  const [relation, setRelation] = useState<SourceRelation | null>(null);
  const [openRequests, setOpenRequests] = useState(0);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [metrics, setMetrics] = useState<MetricsType>({
    totalIdeas: 0,
    representedCountries: 0,
    ideasToday: 0,
  });
  const [latestId, setLatestId] = useState<string | null>(null);
  const [arrival, setArrival] = useState<IdeaArrival | null>(null);
  // Ids already on the map; only ideas outside this set count as a live arrival (no star for re-sent or reloaded ones).
  const knownIdeaIds = useRef(new Set<string>());
  // The event stream replays its backlog on connect; nothing counts as an arrival until the first list has loaded.
  const arrivalsOpen = useRef(false);
  const pageOpenedAt = useRef(Date.now());
  const [submission, setSubmission] = useState<SubmissionState>({ kind: 'idle', message: '' });
  const [selectedIdea, setSelectedIdea] = useState<Idea | null>(null);
  const [account, setAccount] = useState<AccountState>({ kind: 'loading' });
  const [accountOpen, setAccountOpen] = useState(() => accountPanelRequested(window.location.search));
  const pollTimer = useRef<number | null>(null);
  const isProductPage = legalPage === null;

  const applyPayload = useCallback((payload: unknown) => {
    const incoming = extractIdeas(payload);
    if (incoming.length) {
      const fresh = incoming
        .filter((idea) => arrivalsOpen.current
          && !knownIdeaIds.current.has(idea.id)
          && !(Date.parse(idea.publishedAt) < pageOpenedAt.current - ARRIVAL_CLOCK_GRACE_MS))
        .map((idea) => idea.id);
      incoming.forEach((idea) => knownIdeaIds.current.add(idea.id));
      setIdeas((current) => mergeIdeas(current, incoming));
      setLatestId(incoming[0].id);
      if (fresh.length) setArrival((previous) => ({ ids: fresh, seq: (previous?.seq ?? 0) + 1 }));
    }
    const nextMetrics = extractMetrics(payload);
    if (nextMetrics) setMetrics(nextMetrics);
    return incoming;
  }, []);

  useEffect(() => {
    ideas.forEach((idea) => knownIdeaIds.current.add(idea.id));
  }, [ideas]);

  const visibleIdeas = useMemo(
    () => (hiddenTypes.size ? ideas.filter((idea) => !hiddenTypes.has(idea.type)) : ideas),
    [hiddenTypes, ideas],
  );

  const refreshMetrics = useCallback(async () => {
    const response = await fetch('/api/stats');
    const value = await readJson(response);
    const next = extractMetrics(value);
    if (next) setMetrics(next);
    const detail = extractStats(value);
    if (detail) setStats(detail);
  }, []);

  const refreshIdeas = useCallback(async () => {
    const value = await fetch(`/api/ideas?limit=${FEED_LIMIT}`).then(readJson);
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
      setOpenRequests(session?.openContactRequests ?? 0);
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
    const ideasRequest = fetch(`/api/ideas?limit=${FEED_LIMIT}`)
      .then(readJson)
      .then((value) => {
        extractIdeas(value).forEach((idea) => knownIdeaIds.current.add(idea.id));
        return value;
      })
      .finally(() => { arrivalsOpen.current = true; });
    Promise.allSettled([ideasRequest, fetch('/api/stats').then(readJson)])
      .then(([ideasResult, metricsResult]) => {
        if (cancelled) return;
        if (ideasResult.status === 'fulfilled') {
          const loaded = extractIdeas(ideasResult.value);
          // Keep ideas that arrived live while this first request was still in flight.
          setIdeas((current) => mergeIdeas(current, loaded));
          setLatestId((current) => current ?? loaded[0]?.id ?? null);
        }
        if (metricsResult.status === 'fulfilled') {
          const loaded = extractMetrics(metricsResult.value);
          if (loaded) setMetrics(loaded);
          const detail = extractStats(metricsResult.value);
          if (detail) setStats(detail);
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
    const onPopState = () => {
      setLegalPage(legalPageFromPath(window.location.pathname));
      setActive(viewFromPath(window.location.pathname));
      setExploreFilter(filterFromSearch(window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // /i/<id> opens that idea over the map; the server already rendered it for agents and link previews.
  useEffect(() => {
    const id = ideaIdFromPath(window.location.pathname);
    if (!id) return;
    let cancelled = false;
    fetch(`/api/ideas/${encodeURIComponent(id)}`).then(readJson).then((value) => {
      const body = value && typeof value === 'object' ? value as Record<string, unknown> : {};
      const idea = normalizeIdea(body.idea);
      if (!cancelled && idea) setSelectedIdea(idea);
    }).catch(() => {
      if (!cancelled) window.history.replaceState({}, '', '/');
    });
    return () => { cancelled = true; };
  }, []);

  const selectIdea = useCallback((idea: Idea | null) => {
    setSelectedIdea(idea);
    const onIdeaPath = ideaIdFromPath(window.location.pathname) !== null;
    if (idea) {
      const target = `/i/${encodeURIComponent(idea.id)}`;
      if (onIdeaPath) window.history.replaceState({ returnTo: window.history.state?.returnTo ?? '/' }, '', target);
      else window.history.pushState({ returnTo: `${window.location.pathname}${window.location.search}` }, '', target);
    } else if (onIdeaPath) {
      const returnTo = typeof window.history.state?.returnTo === 'string' ? window.history.state.returnTo : '/';
      window.history.replaceState({}, '', returnTo);
    }
  }, []);

  const selectIdeaById = useCallback((id: string) => {
    const idea = ideas.find((candidate) => candidate.id === id);
    if (idea) {
      selectIdea(idea);
      return;
    }
    void fetch(`/api/ideas/${encodeURIComponent(id)}`).then(readJson).then((value) => {
      const loaded = normalizeIdea((value as { idea?: unknown } | null)?.idea);
      if (loaded) selectIdea(loaded);
    }).catch(() => undefined);
  }, [ideas, selectIdea]);

  const showExplore = useCallback((filter: ExploreFilter) => {
    setExploreFilter(filter);
    setActive('explore');
    setSelectedIdea(null);
    window.history.pushState({}, '', pathForView('explore', filter));
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const changeExploreFilter = useCallback((filter: ExploreFilter) => {
    setExploreFilter(filter);
    window.history.replaceState({}, '', pathForView('explore', filter));
  }, []);

  const toggleType = useCallback((type: IdeaType) => {
    setHiddenTypes((current) => {
      const next = new Set(current);
      if (next.has(type)) next.delete(type); else next.add(type);
      return next.size === 5 ? new Set() : next;
    });
  }, []);

  const showOnlyType = useCallback((type: IdeaType) => {
    setHiddenTypes(new Set((['app', 'tool', 'automation', 'experiment', 'other'] as IdeaType[]).filter((value) => value !== type)));
  }, []);

  useEffect(() => {
    document.title = legalPage === 'impressum'
      ? 'Impressum · Idea Map'
      : legalPage === 'datenschutz'
        ? 'Datenschutz · Idea Map'
        : legalPage === 'nutzungsbedingungen'
          ? 'Nutzungsbedingungen · Idea Map'
          : active === 'mine'
            ? 'My ideas · Idea Map'
            : active === 'connect'
              ? 'Connect a program · Idea Map'
            : active === 'explore'
              ? 'Explore · Idea Map'
              : active === 'stats'
                ? 'Stats · Idea Map'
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

  const suggest = async (link: URL) => {
    setSubmission({ kind: 'processing', message: 'Sending your suggestion…' });
    try {
      await fetch('/api/suggestions', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: link.toString() }),
      }).then(readJson);
      setUrl('');
      setSubmission({
        kind: 'published',
        message: 'Thanks. The local AI is reading it now; if it finds a concrete idea, it appears on the map in a few minutes.',
      });
    } catch (error) {
      const details = error as Error & { status?: number; body?: unknown };
      const status = details.status ?? 0;
      if (status === 429) setSubmission({ kind: 'limited', message: messageFrom(details.body, details.message) });
      else if (status === 503) setSubmission({ kind: 'unavailable', message: messageFrom(details.body, 'The processing queue is full. Try again later.') });
      else setSubmission({ kind: 'error', message: details.message || 'The link could not be suggested.' });
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const visitor = account.kind === 'signed-out' || account.kind === 'unavailable';
    if (!visitor && (account.kind !== 'member' || !account.session.canPublish)) {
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
    if (visitor) {
      await suggest(parsed);
      return;
    }
    if (account.kind !== 'member') return;
    if (!relation) {
      setSubmission({ kind: 'error', message: 'Say whether this is your own project or something you found.' });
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
        body: JSON.stringify({ url: parsed.toString(), relation }),
      }).then(readJson);
      setRelation(null);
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
    }
  };

  const receiveAccountSession = useCallback((session: AccountSession) => {
    setAccount({ kind: 'member', session });
  }, []);

  const accountDeleted = useCallback(() => {
    setAccount({ kind: 'signed-out' });
    setOpenRequests(0);
    setAccountOpen(false);
    window.history.replaceState({}, '', '/live');
    setActive('live');
    setSubmission({ kind: 'idle', message: 'Account data deleted. Browsing remains public.' });
  }, []);

  const openAccount = useCallback(() => {
    selectIdea(null);
    setAccountOpen(true);
  }, []);
  const closeAccount = useCallback(() => setAccountOpen(false), []);

  const navigate = (target: AppView) => {
    if ((target === 'portfolio' || target === 'trust' || target === 'mine')
      && (account.kind !== 'member' || account.session.account.status === 'pending')) {
      setAccountOpen(true);
      return;
    }
    if (legalPage) setLegalPage(null);
    const path = pathForView(target, exploreFilter);
    if (`${window.location.pathname}${window.location.search}` !== path) window.history.pushState({}, '', path);
    setSelectedIdea(null);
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
      <Header active={active} onNavigate={navigate} account={account} onAccount={openAccount} openRequests={openRequests} />
      <main className={`app-view-${active}`}>
        {legalPage ? <LegalPage page={legalPage} onBack={() => navigate('find')} /> : null}
        {!legalPage && active === 'find' ? <FindView onOpen={selectIdeaById} onExplore={() => navigate('explore')} /> : null}
        {!legalPage && active === 'live' ? (
          <>
            <SubmissionForm
              state={submission}
              url={url}
              onUrlChange={setUrl}
              relation={relation}
              onRelationChange={setRelation}
              onSubmit={submit}
              account={account}
              onAccount={openAccount}
            >
              {/* Inside the form's block so a status message pushes it down instead of overlapping it. */}
              <p className="live-intro">
                <strong>What people are building with AI, worldwide.</strong>
                <span> Every point is a real app, tool or automation read from a public link. Click one, filter with the legend, or add your own.</span>
              </p>
            </SubmissionForm>
            <div className="live-grid">
              <IdeaGlobe ideas={visibleIdeas} latestId={latestId} arrival={arrival} onSelectIdea={selectIdeaById}>
                <GlobeLegend
                  stats={stats}
                  hidden={hiddenTypes}
                  onToggle={toggleType}
                  onShowOnly={showOnlyType}
                  onStats={() => navigate('stats')}
                />
              </IdeaGlobe>
              <div className="desktop-feed-status" aria-live="polite">
                {submission.kind === 'published' ? <CheckCircle2 aria-hidden="true" /> : null}
                <span>{submission.message || 'Watching for new ideas around the world.'}</span>
              </div>
              <IdeaFeed ideas={visibleIdeas} latestId={latestId} onSelect={selectIdea} />
            </div>
            <Metrics metrics={metrics} />
          </>
        ) : null}
        {!legalPage && active === 'explore'
          ? <ExploreView filter={exploreFilter} stats={stats} onFilter={changeExploreFilter} onSelect={selectIdea} />
          : null}
        {!legalPage && active === 'stats' ? <StatsView stats={stats} onExplore={showExplore} /> : null}
        {!legalPage && active === 'mine' && account.kind === 'member' && account.session.account.status !== 'pending'
          ? <MyIdeas
            session={account.session}
            onOpenIdea={selectIdea}
            onChanged={() => {
              void refreshIdeas();
              void refreshMetrics().catch(() => undefined);
            }}
            onSubmitNew={() => navigate('live')}
            openRequests={openRequests}
            onOpenRequests={setOpenRequests}
          />
          : null}
        {!legalPage && active === 'connect'
          ? <DeviceApproval account={account} onAccount={openAccount} onDone={() => navigate('mine')} />
          : null}
        {!legalPage && active === 'mine' && account.kind !== 'member' ? (
          <section className="my-ideas"><div className="my-ideas-empty">
            <strong>{account.kind === 'loading' ? 'Checking your account…' : 'Sign in to see your ideas.'}</strong>
            {account.kind !== 'loading' ? <button type="button" onClick={openAccount}>Sign in</button> : null}
          </div></section>
        ) : null}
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
        onClose={() => selectIdea(null)}
        onSelect={selectIdea}
        onAccount={openAccount}
        onTrust={() => {
          selectIdea(null);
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
