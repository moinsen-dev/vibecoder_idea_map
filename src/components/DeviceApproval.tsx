import { Check, KeyRound, LoaderCircle, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { messageFrom, readJson } from '../api';
import type { AccountState } from '../types';

type Device = { userCode: string; clientLabel: string; status: 'pending' | 'approved' | 'denied' | 'consumed'; expiresAt: string };

/**
 * The browser half of the device login: a program (for example the Idea Map MCP server) showed the member a code,
 * and here the signed-in member checks the program's name and lets it act for them, or refuses.
 */
export function DeviceApproval({ account, onAccount, onDone }: { account: AccountState; onAccount: () => void; onDone: () => void }) {
  const initial = new URLSearchParams(window.location.search).get('code') ?? '';
  const [code, setCode] = useState(initial);
  const [device, setDevice] = useState<Device | null>(null);
  const [state, setState] = useState<{ kind: 'idle' | 'loading' | 'error' | 'done'; message: string }>({ kind: 'idle', message: '' });
  const signedIn = account.kind === 'member';
  const ready = signedIn && account.session.canPublish;

  const look = async (value: string) => {
    if (!value.trim()) return;
    setState({ kind: 'loading', message: '' });
    try {
      const body = await fetch(`/api/account/device/${encodeURIComponent(value.trim())}`, { credentials: 'same-origin' }).then(readJson) as { device: Device };
      setDevice(body.device);
      setState({ kind: 'idle', message: '' });
    } catch (failure) {
      const details = failure as Error & { body?: unknown };
      setDevice(null);
      setState({ kind: 'error', message: messageFrom(details.body, 'This code is unknown or expired.') });
    }
  };

  useEffect(() => {
    if (signedIn && initial) void look(initial);
    // Look the code up once the account is known; later lookups come from the form.
  }, [signedIn]);

  const decide = async (decision: 'approve' | 'deny') => {
    if (!device || account.kind !== 'member') return;
    setState({ kind: 'loading', message: '' });
    try {
      await fetch(`/api/account/device/${encodeURIComponent(device.userCode)}/${decision}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-idea-map-csrf': account.session.csrfToken },
        body: '{}',
      }).then(readJson);
      setState({
        kind: 'done',
        message: decision === 'approve'
          ? `${device.clientLabel} is connected. Go back to it; it continues on its own. You can disconnect it any time under My ideas.`
          : `${device.clientLabel} was refused. It cannot act for you.`,
      });
    } catch (failure) {
      const details = failure as Error & { body?: unknown };
      setState({ kind: 'error', message: messageFrom(details.body, 'That did not work.') });
    }
  };

  const returnTo = `/connect${initial ? `?code=${encodeURIComponent(initial)}` : ''}`;

  return (
    <section className="device-approval" aria-labelledby="device-title">
      <header className="view-heading">
        <div>
          <span>Connect a program</span>
          <h1 id="device-title">Let a program manage your ideas</h1>
          <p>An AI assistant or tool asked to act for you on Idea Map. It can list, submit, correct and withdraw your ideas and say what they look for. It never sees your login and cannot contact other people.</p>
        </div>
      </header>
      {account.kind === 'loading' ? <p className="my-ideas-empty"><LoaderCircle className="spinner" aria-hidden="true" />Checking your account…</p> : null}
      {account.kind !== 'loading' && !signedIn ? (
        <div className="my-ideas-empty">
          <strong>Sign in first.</strong>
          <p>You confirm your email with a one-time code, then come back here.</p>
          <a className="device-sign-in" href={`/api/account/session?returnTo=${encodeURIComponent(returnTo)}`}>Sign in with email</a>
        </div>
      ) : null}
      {signedIn && !ready ? (
        <div className="my-ideas-empty">
          <strong>Finish your account setup first.</strong>
          <button type="button" onClick={onAccount}>Complete setup</button>
        </div>
      ) : null}
      {ready ? (
        <div className="device-card">
          {state.kind !== 'done' ? (
            <form onSubmit={(event) => { event.preventDefault(); void look(code); }}>
              <label>
                <span>Code shown by the program</span>
                <input value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="ABCD-EFGH" maxLength={9} autoComplete="off" />
              </label>
              <button type="submit">Check code</button>
            </form>
          ) : null}
          {device && state.kind !== 'done' ? (
            device.status === 'pending' ? (
              <div className="device-decision">
                <p><KeyRound aria-hidden="true" /><b>{device.clientLabel}</b> wants to act for <b>{account.kind === 'member' ? account.session.actor.email : ''}</b>. Only continue if you just started this yourself.</p>
                <div className="my-idea-actions">
                  <button type="button" onClick={() => void decide('approve')}><Check aria-hidden="true" />Allow</button>
                  <button type="button" className="danger" onClick={() => void decide('deny')}><X aria-hidden="true" />Refuse</button>
                </div>
              </div>
            ) : <p className="my-ideas-empty">This code was already answered.</p>
          ) : null}
          {state.kind === 'loading' ? <p><LoaderCircle className="spinner" aria-hidden="true" />One moment…</p> : null}
          {state.kind === 'error' ? <p className="contact-error" role="alert">{state.message}</p> : null}
          {state.kind === 'done' ? (
            <div className="device-done" role="status">
              <p>{state.message}</p>
              <button type="button" onClick={onDone}>Open My ideas</button>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
