import { useState, useEffect, useRef, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  KeyRound,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { call, message, at, blank, type Role, type Saved, type PublicHistory } from '../api';
import { Brand, Panel, Warning, Badge, Ticket } from '../components/Common';
import { Skyline } from '../components/Skyline';
import { ComplaintForm } from '../components/ComplaintForm';

export function Tracker({ initial = '' }: { initial?: string }) {
  const [code, setCode] = useState(initial),
    [record, setRecord] = useState<PublicHistory | null>(null);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const check = async (input: string) => {
    setError('');
    setBusy(true);
    try {
      setRecord(await call<PublicHistory>('/public/status', { receipt: input.trim() }));
    } catch (e) {
      setRecord(null);
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (initial) void check(initial);
  }, [initial]);
  async function confirm(response: string) {
    if (!record) return;
    setBusy(true);
    try {
      await call('/public/feedback', {
        receipt: code.trim(),
        rev: record.rev,
        response,
        request: crypto.randomUUID(),
      });
      await check(code);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <h2>Track a petition</h2>
      <p>Use the private receipt issued when the report was filed.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void check(code);
        }}
      >
        <label>
          Receipt code
          <input
            placeholder="CV-…"
            required
            autoComplete="off"
            value={code}
            disabled={busy}
            onChange={(e) => {
              setCode(e.target.value);
              setRecord(null);
            }}
          />
        </label>
        <button className="primary wide" disabled={busy}>
          <Search /> {record ? 'Refresh status' : 'Check status'}
        </button>
      </form>
      <Warning text={error} />
      {record && (
        <div className="split-top">
          <div className="spread">
            <b>{record.id}</b>
            <Badge value={record.status} />
          </div>
          <p>{record.department}</p>
          {record.status === 'Resolved' && (
            <div className="callout">
              <h3>Did the repair work?</h3>
              <p>Your response goes to the review desk.</p>
              <div className="actions">
                {['Fixed', 'Never stopped', 'Returned'].map((s) => (
                  <button key={s} disabled={busy} onClick={() => confirm(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          <ol className="timeline">
            {[...record.updates].reverse().map((e) => (
              <li key={e.at}>
                <b>{e.status}</b>
                <p>{e.message}</p>
                <small>{at(e.at)} IST</small>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function Citizen({ follow }: { follow: (code: string) => void }) {
  const [report, setReport] = useState(blank),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [saved, setSaved] = useState<Saved | null>(null);
  const request = useRef(crypto.randomUUID());
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      setSaved(await call<Saved>('/public/petitions', { report, request: request.current }));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  if (saved)
    return (
      <Ticket
        saved={saved}
        follow={follow}
        reset={() => {
          request.current = crypto.randomUUID();
          setSaved(null);
          setReport(blank);
        }}
      />
    );
  return (
    <form onSubmit={submit}>
      <h2>Report an issue</h2>
      <p>Submit a fictional petition to the local review queue.</p>
      <ComplaintForm value={report} onChange={setReport} />
      <Warning text={error} />
      <button className="wide primary" disabled={busy}>
        <Send />
        Submit petition
      </button>
    </form>
  );
}

export function Portal({ onLogin, page }: { onLogin: (r: Role) => void; page: string }) {
  const [role, setRole] = useState<Role>('Officer'),
    [code, setCode] = useState(''),
    [receipt, setReceipt] = useState('');
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const active = ['report', 'track'].includes(page) ? page : 'staff';
  async function login(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await call('/login', { role, code });
      onLogin(role);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="portal">
      <section className="cover">
        <Brand />
        <div className="intro">
          <span className="eyebrow">Municipal service desk</span>
          <h1>
            Every report has
            <br />a history.
          </h1>
          <p>
            Route a petition, revisit an earlier repair and follow the work through to confirmation.
          </p>
        </div>
        <Skyline />
      </section>
      <section className="access">
        <div className="auth">
          <div className="role-tabs">
            {[
              ['staff', 'Staff sign in'],
              ['report', 'Report issue'],
              ['track', 'Track status'],
            ].map(([to, label]) => (
              <a
                key={to}
                href={'#' + to}
                className={to === active ? 'selected' : ''}
                onClick={() => setReceipt('')}
              >
                {label}
              </a>
            ))}
          </div>
          {active === 'staff' ? (
            <form onSubmit={login}>
              <div className="symbol">
                <ShieldCheck />
              </div>
              <h2>Welcome back</h2>
              <p>Choose your desk and enter its local access code.</p>
              <div className="pair roles">
                {(['Officer', 'Supervisor'] as Role[]).map((r, i) => (
                  <button
                    type="button"
                    key={r}
                    aria-pressed={role === r}
                    className={role === r ? 'chosen' : ''}
                    onClick={() => {
                      setRole(r);
                      setError('');
                      setCode('');
                    }}
                  >
                    {i ? <CheckCircle2 /> : <ClipboardList />}
                    <strong>{r}</strong>
                    <small>{i ? 'Review & resolve' : 'Intake & triage'}</small>
                  </button>
                ))}
              </div>
              <label>
                Access code
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder={'Enter ' + role.toLowerCase() + ' code'}
                />
              </label>
              <div className="helper">
                <KeyRound size={15} />
                Use the code printed in the server terminal.
              </div>
              <Warning text={error} />
              <button className="primary wide" disabled={busy}>
                Sign in to {role.toLowerCase()} desk <ArrowRight />
              </button>
            </form>
          ) : active === 'report' ? (
            <Citizen
              follow={(r) => {
                setReceipt(r);
                location.hash = 'track';
              }}
            />
          ) : (
            <Tracker initial={receipt} />
          )}
          <footer>Local demonstration · Fictional data only · No emergency dispatch</footer>
        </div>
      </section>
    </main>
  );
}
export function StatusPage({ initial }: { initial: string }) {
  return (
    <Panel extra="narrow">
      <Tracker initial={initial} />
    </Panel>
  );
}
