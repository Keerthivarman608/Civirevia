import { AlertTriangle, CheckCircle2, ChevronDown, Link2, MapPin, ShieldCheck } from 'lucide-react';
import { at, pct, restoration, type Analysis, type Match } from '../api';
import { Badge, Panel, Progress, Warning } from './Common';
const help: Record<string, string> = {
  NEEDS_LOCATION_CHECK:
    'Confirm the site before linking. If several sites are possible, verify the asset ID.',
  NEW_OR_UNCERTAIN: 'No earlier case has enough evidence for a link.',
  NEEDS_RESTORATION_CHECK:
    'The earlier case is closed. Ask the reporter what happened after the repair.',
  OPEN_CASE_REPEAT: 'Check whether the new report belongs to the active incident.',
  SUSPECTED_UNRESOLVED: 'Review the earlier closure. The reporter says the issue continued.',
  POSSIBLE_RECURRENCE:
    'The reporter says the repair worked temporarily. Keep the new report linked to the earlier repair.',
  UNCERTAIN_RELATION: 'Seek more details or keep the reports separate.',
  POSSIBLE_CROSS_DEPARTMENT_LINK:
    'Different services reported problems at this site within seven days. The cause is unknown.',
};
function Candidate({ m }: { m: Match }) {
  return (
    <div className="candidate">
      <div className="spread">
        <strong>
          {m.case_id} <span className="subtle">· {m.state === 'CLOSED' ? 'Closed' : 'Open'}</span>
        </strong>
        <strong className="teal">{pct(m.score)} match</strong>
      </div>
      <p>{m.text}</p>
      <small>
        {m.department} · {m.place_reason} · {m.days.toFixed(1)} days earlier
      </small>
      <details>
        <summary>
          Scoring and history <ChevronDown />
        </summary>
        <Progress label="TF-IDF similarity" value={m.lexical} />
        <Progress label="Paired projection" value={m.paired} />
        <Progress label="Location" value={m.location} />
        <Progress label="Recency" value={m.recency} />
        <p className="subtle">
          The match score weights combined text at 55%, location at 35% and recency at 10%.
        </p>
        {m.events.map((e) => (
          <p key={e.event_at}>
            {at(e.event_at)} IST · {e.event_type}
          </p>
        ))}
      </details>
    </div>
  );
}
export function AnalysisCard({
  data: a,
  answer,
  busy = false,
}: {
  data: Analysis;
  answer?: (value: string) => void;
  busy?: boolean;
}) {
  const alternatives = [...a.candidates, ...a.related].filter((m) => m.case_id !== a.best?.case_id);
  const stable = a.stress.filter((s) => s.supported).length;
  return (
    <Panel extra="analysis">
      <div className="spread">
        <div className="eyebrow">Suggested route</div>
        <Badge value={a.urgency} />
      </div>
      <h2>{a.routes[0].name}</h2>
      <small>
        Model score {pct(a.routes[0].score)} · Next {a.routes[1].name} {pct(a.routes[1].score)}
      </small>
      {a.uncertain && (
        <Warning text="Check the department. The wording is unfamiliar or the model score is low." />
      )}
      <div className="summary">
        <b>Summary</b>
        <p>{a.summary}</p>
        <b>Priority evidence</b>
        <p>
          {a.reason}{' '}
          {a.urgency !== 'NORMAL' || a.reason.startsWith('Possible') ? (
            <mark>{a.evidence}</mark>
          ) : null}
        </p>
      </div>
      {a.best && (
        <>
          <h3 className="with-icon">
            <Link2 /> Earlier report
          </h3>
          <Candidate m={a.best} />
        </>
      )}
      {alternatives.length > 0 && (
        <details>
          <summary>
            Other candidates ({alternatives.length})<ChevronDown />
          </summary>
          {alternatives.map((m) => (
            <Candidate key={m.case_id} m={m} />
          ))}
        </details>
      )}
      {a.stress.length > 0 && (
        <details open={a.fragile}>
          <summary>
            <span className="with-icon">
              <ShieldCheck />
              Location checks · {stable}/{a.stress.length} stable
            </span>
            <ChevronDown />
          </summary>
          <p>Remove each detail and repeat the search. Does the same case still qualify?</p>
          {a.stress.map((s) => (
            <div className="spread stress" key={s.field}>
              <span>Without {s.field.toLowerCase()}</span>
              <b className={s.supported ? 'teal' : 'orange'}>
                {s.supported ? <CheckCircle2 /> : <AlertTriangle />}
                {s.supported ? 'Same case' : 'Verify site'}
              </b>
            </div>
          ))}
          {a.fragile && (
            <Warning text="This match depends on a location detail. Verify the site and record a note before linking." />
          )}
        </details>
      )}
      {a.clarify && (
        <div className="callout">
          <h3 className="with-icon">
            <MapPin />
            Ask for the {a.clarify.label.toLowerCase()}
          </h3>
          <p>
            {a.clarify.cases} cases fit the supplied details. Verify the site with the reporter
            before choosing.
          </p>
          <small>Possible values · {a.clarify.choices.join(', ')}</small>
        </div>
      )}
      {a.question && answer && (
        <div className="question">
          <h3>Did the issue stop after the repair?</h3>
          <div className="actions">
            {Object.entries(restoration).map(([key, v]) => (
              <button
                type="button"
                key={key}
                disabled={busy}
                aria-pressed={key === a.answer}
                className={key === a.answer ? 'chosen' : ''}
                onClick={() => answer(key)}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="callout">
        <h3>{a.title}</h3>
        <p>{help[a.relation]}</p>
      </div>
    </Panel>
  );
}
