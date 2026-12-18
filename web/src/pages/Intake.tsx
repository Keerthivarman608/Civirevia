import { useRef, useState, type FormEvent } from 'react';
import { ArrowRight, RotateCcw, ScanSearch, Send, MapPin } from 'lucide-react';
import { call, blank, message, samples, type Analysis, type Saved, type Complaint } from '../api';
import { ComplaintForm } from '../components/ComplaintForm';
import { AnalysisCard } from '../components/AnalysisCard';
import { Panel, Warning, Ticket } from '../components/Common';
export function Intake({ changed, follow }: { changed: () => void; follow: (r: string) => void }) {
  const [report, update] = useState(blank),
    [sample, setSample] = useState(''),
    [saved, setSaved] = useState<Saved | null>(null);
  const [busy, setBusy] = useState(false),
    [note, setNote] = useState(''),
    [error, setError] = useState(''),
    [analysis, setAnalysis] = useState<Analysis | null>(null);
  const request = useRef(crypto.randomUUID()),
    sequence = useRef(0);
  function edit(q: Complaint, choice = '') {
    sequence.current++;
    update(q);
    setSample(choice);
    setAnalysis(null);
    setError('');
    setBusy(false);
    request.current = crypto.randomUUID();
  }
  function reset() {
    edit(blank);
    setNote('');
    setSaved(null);
  }
  async function inspect(answer = '', q = report) {
    const run = ++sequence.current;
    setBusy(true);
    setError('');
    try {
      const a = await call<Analysis>('/analysis', { report: q, answer });
      if (run !== sequence.current) return;
      setAnalysis(a);
      if (innerWidth < 850 && !answer)
        requestAnimationFrame(() => document.querySelector('.analysis')?.scrollIntoView());
    } catch (e) {
      if (run === sequence.current) setError(message(e));
    } finally {
      if (run === sequence.current) setBusy(false);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!analysis || busy) return;
    setBusy(true);
    setError('');
    try {
      setSaved(
        await call<Saved>('/petitions', {
          request: request.current,
          report,
          answer: analysis.answer,
          note,
        }),
      );
      changed();
      window.scrollTo(0, 0);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  if (saved) return <Ticket saved={saved} reset={reset} follow={follow} />;
  return (
    <div className="columns">
      <div className="stack">
        <Panel>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void inspect();
            }}
          >
            <fieldset disabled={busy}>
              <div className="spread">
                <h2>Petition details</h2>
                <button type="button" className="link" onClick={reset}>
                  <RotateCcw />
                  Clear
                </button>
              </div>
              <label>
                Load an example
                <select
                  value={sample}
                  onChange={(e) => {
                    const key = e.target.value;
                    setNote('');
                    edit(key ? samples[Number(key)][1] : blank, key);
                  }}
                >
                  <option value="">Enter a new complaint</option>
                  {samples.map(([label], i) => (
                    <option key={label} value={i}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <ComplaintForm value={report} onChange={(q) => edit(q)} />
              <button className="primary wide">
                <ScanSearch />
                Analyse petition
              </button>
            </fieldset>
            {!analysis && <Warning text={error} />}
          </form>
        </Panel>
        {analysis && (
          <Panel>
            <form onSubmit={submit}>
              <h2>Send to supervisor</h2>
              <label>
                Internal note <small>Optional</small>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={400}
                  placeholder="What should the reviewer know?"
                />
              </label>
              <Warning text={error} />
              <button className="primary wide" disabled={busy}>
                <Send />
                Send to review
              </button>
            </form>
          </Panel>
        )}
      </div>
      {analysis ? (
        <AnalysisCard data={analysis} busy={busy} answer={(v) => inspect(v)} />
      ) : (
        <div className="stack">
          <Panel extra="scenario">
            <div className="eyebrow">
              <MapPin /> Sample case · W-041
            </div>
            <h2>Did the leak ever stop?</h2>
            <p>
              Two wards have a Lotus School. Find the right repair and check whether the same fault
              returned.
            </p>
            <button
              disabled={busy}
              onClick={() => {
                edit(samples[0][1], '0');
                setNote('');
                void inspect('', samples[0][1]);
              }}
            >
              Try the school gate case <ArrowRight />
            </button>
          </Panel>
          <Panel>
            <h2>What the desk checks</h2>
            {[
              'Department and priority',
              'Earlier reports at the same site',
              'Repair history and recurrence',
            ].map((text, i) => (
              <div className="step" key={text}>
                <b>0{i + 1}</b>
                {text}
              </div>
            ))}
          </Panel>
        </div>
      )}
    </div>
  );
}
