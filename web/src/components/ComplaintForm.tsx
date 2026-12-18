import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { type Complaint } from '../api';

interface LocalSpeech {
  processLocally: boolean;
  lang: string;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onerror: () => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type Recognition = {
  new (): LocalSpeech;
  available?: (o: { langs: string[]; processLocally: boolean }) => Promise<string>;
};
function Dictation({ onText }: { onText: (text: string) => void }) {
  const mic = useRef<LocalSpeech | null>(null),
    alive = useRef(true);
  const [lang, setLang] = useState('en-IN'),
    [active, setActive] = useState(false),
    [hint, setHint] = useState('');
  useEffect(
    () => () => {
      alive.current = false;
      mic.current?.abort();
    },
    [],
  );
  const fallback =
    'On-device speech is unavailable. Check microphone access and the installed language pack, or type the complaint.';
  async function record() {
    if (mic.current) {
      mic.current.stop();
      return;
    }
    const w = window as unknown as Record<string, Recognition | undefined>;
    const Engine = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Engine || !('processLocally' in Engine.prototype)) return setHint(fallback);
    try {
      if (
        Engine.available &&
        (await Engine.available({ langs: [lang], processLocally: true })) !== 'available'
      )
        return setHint(fallback);
      if (!alive.current || mic.current) return;
      const r = new Engine();
      r.lang = lang;
      r.processLocally = true;
      r.onresult = (e) => {
        if (alive.current) {
          onText(e.results[0][0].transcript);
          setHint('Check the transcript before continuing.');
        }
      };
      r.onerror = () => setHint(fallback);
      r.onend = () => {
        mic.current = null;
        setActive(false);
      };
      r.start();
      mic.current = r;
      setActive(true);
      setHint('');
    } catch {
      setHint(fallback);
    }
  }
  return (
    <>
      <div className="actions speech">
        <button className="plain" type="button" onClick={record}>
          {active ? <Square /> : <Mic />}
          {active ? 'Stop recording' : 'Dictate'}
        </button>
        <select
          disabled={active}
          aria-label="Dictation language"
          value={lang}
          onChange={(e) => setLang(e.target.value)}
        >
          {[
            ['en-IN', 'English (India)'],
            ['en-US', 'English (US)'],
            ['ta-IN', 'தமிழ்'],
            ['hi-IN', 'हिन्दी'],
            ['te-IN', 'తెలుగు'],
          ].map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {hint && (
        <p role="status" className="subtle">
          {hint}
        </p>
      )}
    </>
  );
}
export function ComplaintForm({
  value: q,
  onChange,
}: {
  value: Complaint;
  onChange: (q: Complaint) => void;
}) {
  const latest = useRef(q);
  latest.current = q;
  const change = (key: keyof Complaint, value: string) =>
    onChange({ ...latest.current, [key]: value });
  return (
    <>
      <label>
        Complaint
        <textarea
          rows={4}
          required
          maxLength={2000}
          placeholder="Describe what happened and who is affected"
          value={q.text}
          onChange={(e) => change('text', e.target.value)}
        />
      </label>
      <div className="spread">
        <Dictation
          onText={(t) => change('text', (latest.current.text + ' ' + t).trim().slice(0, 2000))}
        />
        <small>{q.text.length} / 2000</small>
      </div>
      <div className="pair">
        <label>
          Ward
          <input
            value={q.ward}
            onChange={(e) => change('ward', e.target.value)}
            maxLength={8}
            placeholder="W07"
          />
        </label>
        <label>
          Asset ID <small>Optional</small>
          <input
            value={q.asset_id}
            onChange={(e) => change('asset_id', e.target.value)}
            maxLength={32}
            placeholder="PIPE-W07-014"
          />
        </label>
      </div>
      <label>
        Landmark
        <input
          value={q.landmark}
          onChange={(e) => change('landmark', e.target.value)}
          maxLength={80}
          placeholder="Lotus School Gate A"
        />
      </label>
      <p className="subtle">
        Use fictional details only. Omit personal names and contact information.
      </p>
    </>
  );
}
