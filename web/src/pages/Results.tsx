import { useEffect, useState } from 'react';
import { call, message, type Metrics } from '../api';
import { Panel, Warning, Progress } from '../components/Common';

export function Results() {
  const [data, setData] = useState<Metrics | null>(null),
    [error, setError] = useState('');
  useEffect(() => {
    call<Metrics>('/metrics')
      .then(setData)
      .catch((e) => setError(message(e)));
  }, []);
  if (!data) return error ? <Warning text={error} /> : <p>Loading measurements…</p>;
  const { fresh: f, matching: r, split, template } = data;
  return (
    <div className="stack">
      <div className="kpis">
        {[
          ['Department', f.routing + '/' + f.total],
          ['Macro-F1', f.macro_f1],
          ['Priority', f.priority + '/' + f.total],
          ['First match', r.ranked + '/' + r.pairs],
        ].map(([k, v]) => (
          <div className="kpi" key={k}>
            <b>{k}</b>
            <strong>{v}</strong>
            <small>{k === 'First match' ? 'Paired reports' : 'New wording'}</small>
          </div>
        ))}
      </div>
      <div className="columns">
        <Panel>
          <h2>Routing by language</h2>
          <p>Held-out synthetic examples · {data.version}</p>
          {Object.entries(f.languages).map(([k, [n, m]]) => (
            <Progress key={k} label={k} value={n / m} count={n + ' / ' + m} />
          ))}
          <p className="subtle">
            Priority rules flagged {f.critical_found} of {f.critical} critical examples. This small
            sample cannot establish field accuracy.
          </p>
        </Panel>
        <Panel>
          <h2>Finding the earlier case</h2>
          <p>Same {r.pairs} follow-ups and eligible historical reports in every comparison.</p>
          <Progress
            label="TF-IDF alone"
            value={r.lexical / r.pairs}
            count={r.lexical + ' / ' + r.pairs}
          />
          <Progress
            label="With paired text projection"
            value={r.projection / r.pairs}
            count={r.projection + ' / ' + r.pairs}
          />
          <Progress
            label="With issue, place and time"
            value={r.ranked / r.pairs}
            count={r.ranked + ' / ' + r.pairs}
          />
          <p className="subtle">
            On {r.first} first reports the desk proposed {r.false_match} false matches.
          </p>
          <div className="callout">
            <h3>The repair question</h3>
            <p>
              The correct case and relationship matched {r.before} times before a scripted repair
              answer and {r.after} afterwards. The answer supplies information the model cannot
              infer.
            </p>
          </div>
          <details>
            <summary>Breakdown by relationship</summary>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Expected relationship</th>
                    <th>Before</th>
                    <th>After</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(r.relationships).map(([label, score]) => (
                    <tr key={label}>
                      <td>{label.replaceAll('_', ' ').toLowerCase()}</td>
                      <td>
                        {score.before} / {score.count}
                      </td>
                      <td>
                        {score.after} / {score.count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="subtle">
              An unsure answer is correct when the case is identified and the relationship remains
              uncertain.
            </p>
          </details>
        </Panel>
      </div>
      <Panel>
        <h2>Where the model failed</h2>
        {f.errors.map((e) => (
          <div className="split-top" key={e.text}>
            <p className="quote">{e.text}</p>
            <b>
              Expected {e.expected} · Suggested {e.predicted}
            </b>
            <p>
              {e.check
                ? 'The desk flagged this report for a department check.'
                : 'The desk missed the routing error.'}{' '}
              Indirect descriptions can omit the issue terms the model recognises.
            </p>
          </div>
        ))}
        {r.errors.map(([id, want, got]) => (
          <p key={id}>
            {id} · {want.replaceAll('_', ' ')} → {got.replaceAll('_', ' ')}. The ward alone could
            not identify a site.
          </p>
        ))}
        <details>
          <summary>Confusion matrix and split</summary>
          <p>Rows are expected departments and columns are predictions.</p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Department</th>
                  {f.labels.map((l) => (
                    <th key={l}>{l}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {f.labels.map((label, i) => (
                  <tr key={label}>
                    <th>{label}</th>
                    {f.matrix[i].map((n, j) => (
                      <td key={j}>{n}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Training used {split.train} reports. Validation reserved {split.validation} and testing
            replayed {split.test}. Templates recur across groups, so the {template.routing}/
            {template.total} template result is optimistic. The separate {f.total}-report check uses
            new wording.
          </p>
        </details>
      </Panel>
    </div>
  );
}
