import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Unlink, Send, ArrowRight } from 'lucide-react';
import {
  call,
  message,
  at,
  restoration,
  type Role,
  type Analysis,
  type Detail,
  type Entry,
} from '../api';
import { Badge, Panel, Warning } from '../components/Common';
import { AnalysisCard } from '../components/AnalysisCard';

export function CasePage({
  id,
  role,
  departments,
  changed,
  rows,
}: {
  id: string;
  role: Role;
  departments: string[];
  changed: () => void;
  rows: Entry[];
}) {
  const [data, setData] = useState<Detail | null>(null),
    [a, setAnalysis] = useState<Analysis | null>(null);
  const [error, setError] = useState(''),
    [note, setNote] = useState(''),
    [update, setUpdate] = useState('');
  const [dept, setDept] = useState(''),
    [priority, setPriority] = useState(''),
    [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState('');
  const request = useRef(crypto.randomUUID());
  const supervisor = role === 'Supervisor';
  const inspect = useCallback(
    (answer: string) => call<Analysis>('/petitions/' + id + '/analysis', { answer }),
    [id],
  );
  const load = useCallback(async () => {
    setError('');
    setBusy(true);
    try {
      const d = await call<Detail>('/petitions/' + id);
      const model =
        d.row.status === 'Pending' && supervisor
          ? await inspect(d.row.answer || '')
          : d.row.analysis;
      setData(d);
      setAnalysis(model ?? null);
      setDept(d.row.department);
      setPriority(d.row.priority);
      setStatus(d.transitions[0] || '');
      setNote('');
      setUpdate('');
      request.current = crypto.randomUUID();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }, [id, inspect, supervisor]);
  useEffect(() => {
    void load();
  }, [load]);
  async function answer(value: string) {
    setError('');
    setBusy(true);
    try {
      setAnalysis(await inspect(value));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function save(choice?: string) {
    if (!data || busy) return;
    setBusy(true);
    setDone('');
    setError('');
    const action = choice ? 'decision' : 'status';
    const payload = choice
      ? { choice, department: dept, priority, answer: a?.answer, fingerprint: a?.fingerprint }
      : { status, message: update };
    try {
      await call('/petitions/' + id + '/' + action, {
        ...payload,
        note,
        rev: data.row.rev,
        request: request.current,
      });
      changed();
      await load();
      setDone(choice ? 'Review saved.' : 'Update posted to the receipt.');
      window.scrollTo(0, 0);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  if (!data)
    return (
      <>
        <Warning text={error} />
        {!error && <p>Loading case…</p>}
        <button onClick={load}>Reload</button>
      </>
    );
  const r = data.row,
    review = supervisor && r.status === 'Pending' && a;
  const stale = rows.some((x) => x.id === id && x.rev > r.rev);
  const related = rows.filter(
    (x) => x.id !== id && (x.link === id || x.id === r.link || (r.link && x.link === r.link)),
  );
  return (
    <>
      <div className="spread back">
        <a href="#register">
          <ArrowLeft />
          Case register
        </a>
        <button className="link" onClick={load}>
          Reload case
        </button>
      </div>
      {done && (
        <div role="status" className="callout">
          {done}
        </div>
      )}
      {stale && (
        <Warning text="The report has changed. Reload the case before making a decision." />
      )}
      <div className="columns">
        <div className="stack">
          <Panel>
            <div className="spread">
              <h2>{r.department}</h2>
              <div className="actions">
                <Badge value={r.priority} />
                <Badge value={r.status} />
              </div>
            </div>
            <p className="quote">{r.text}</p>
            <p>
              {[r.ward, r.landmark, r.asset_id].filter(Boolean).join(' · ') ||
                'No site information'}
            </p>
            <small>
              Reported {at(r.reported_at)} IST · Revision {r.rev}
            </small>
            <div className="split-top">
              <b>
                {r.decision || 'Assessment'} · {r.relation}
              </b>
              {r.link && (
                <a className="id" href={'#case/' + r.link}>
                  {' '}
                  {r.link} <ArrowRight />
                </a>
              )}
              {r.answer && <p>Repair response · {restoration[r.answer]}</p>}
              {r.feedback && <p>Resident feedback · {r.feedback}</p>}
            </div>
          </Panel>
          {supervisor && (review || data.transitions.length > 0) && (
            <Panel>
              <h2>{review ? 'Review decision' : 'Update work status'}</h2>
              <fieldset disabled={busy || stale}>
                {review ? (
                  <div className="pair">
                    <label>
                      Route to
                      <select value={dept} onChange={(e) => setDept(e.target.value)}>
                        {departments.map((d) => (
                          <option key={d}>{d}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Priority
                      <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                        <option value="NORMAL">Normal</option>
                        <option value="HIGH">High</option>
                        <option value="CRITICAL">Critical</option>
                      </select>
                    </label>
                  </div>
                ) : (
                  <>
                    <label>
                      Next status
                      <select value={status} onChange={(e) => setStatus(e.target.value)}>
                        {data.transitions.map((d) => (
                          <option key={d}>{d}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Public update
                      <textarea
                        rows={2}
                        maxLength={200}
                        value={update}
                        placeholder="Visible to the receipt holder"
                        onChange={(e) => setUpdate(e.target.value)}
                      />
                    </label>
                  </>
                )}
                <label>
                  Internal note
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Record the reason for your decision"
                  />
                </label>
                {review && (
                  <p className="subtle">
                    Explain rejections, changes to the route or priority, critical cases, uncertain
                    routing and links that rely on a single clue.
                  </p>
                )}
                <Warning text={error} />
                {review ? (
                  <div className="actions">
                    {review.can_approve && (
                      <button className="primary" onClick={() => save('Link')}>
                        <Check />
                        Approve link
                      </button>
                    )}
                    <button
                      className={review.can_approve ? '' : 'primary'}
                      onClick={() => save('Separate')}
                    >
                      Save separately
                    </button>
                    {review.best && (
                      <button onClick={() => save('Reject')}>
                        <Unlink />
                        Reject link
                      </button>
                    )}
                  </div>
                ) : (
                  <button className="primary wide" onClick={() => save()}>
                    <Send />
                    Post update
                  </button>
                )}
              </fieldset>
            </Panel>
          )}
          <Panel>
            <h2>Case history</h2>
            <ol className="timeline">
              {[...r.timeline].reverse().map((t) => (
                <li key={t.at}>
                  <b>
                    {t.status} · {t.role}
                  </b>
                  <p>{t.public}</p>
                  {t.note && <p className="subtle">Staff note · {t.note}</p>}
                  <small>{at(t.at)} IST</small>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
        <div className="stack">
          {a ? (
            <AnalysisCard data={a} busy={busy} answer={review ? answer : undefined} />
          ) : (
            <Panel>
              <h2>Historical report</h2>
              <p>This sample predates the live service desk.</p>
            </Panel>
          )}
          {related.length > 0 && (
            <Panel>
              <h2>Related petitions</h2>
              {related.map((x) => (
                <a key={x.id} className="step" href={'#case/' + x.id}>
                  {x.id} · {x.status} <ArrowRight />
                </a>
              ))}
            </Panel>
          )}
          {a && (
            <details className="panel">
              <summary>Evidence fingerprint</summary>
              <code>{a.fingerprint}</code>
              <small>{a.version}</small>
            </details>
          )}
        </div>
      </div>
    </>
  );
}
