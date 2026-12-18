import { useEffect, useState, type ReactNode } from 'react';
import { ArrowUpRight, Check, Clipboard, Landmark, TriangleAlert } from 'lucide-react';
import { at, type Entry, type Saved } from '../api';
export function Brand() {
  return (
    <div className="brand">
      <span>
        <Landmark size={22} strokeWidth={2} />
      </span>
      Civirevia
    </div>
  );
}
export function Badge({ value }: { value: string }) {
  return (
    <span className={'badge ' + value.replaceAll(' ', '-').toLowerCase()}>
      {value === value.toUpperCase() ? value[0] + value.slice(1).toLowerCase() : value}
    </span>
  );
}
export function Warning({ text }: { text: string }) {
  return text ? (
    <div className="warning" role="alert">
      <TriangleAlert size={17} />
      <span>{text}</span>
    </div>
  ) : null;
}
export function Panel({ children, extra = '' }: { children: ReactNode; extra?: string }) {
  return <section className={'panel ' + extra}>{children}</section>;
}
export function Progress({
  label,
  value,
  count,
}: {
  label: string;
  value: number;
  count?: string;
}) {
  return (
    <div className="meter">
      <div className="spread">
        <span>{label}</span>
        <b>{count ?? Math.round(value * 100) + '%'}</b>
      </div>
      <progress aria-label={label} value={value} max={1} />
    </div>
  );
}
export function Ticket({
  saved,
  reset,
  follow,
}: {
  saved: Saved;
  reset: () => void;
  follow: (s: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <Panel extra="ticket">
      <div className="success">
        <Check />
      </div>
      <h2>Petition received</h2>
      <p>
        Reference <strong>{saved.id}</strong> is waiting for review. Keep this private receipt to
        check progress and confirm the repair.
      </p>
      <code>{saved.receipt}</code>
      <div className="actions">
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(saved.receipt!);
              setCopied(true);
            } catch {
              window.prompt('Copy the receipt', saved.receipt);
            }
          }}
        >
          <Clipboard />
          {copied ? 'Copied' : 'Copy receipt'}
        </button>
        <button className="primary" onClick={() => follow(saved.receipt!)}>
          Track status <ArrowUpRight />
        </button>
      </div>
      <button className="link" onClick={reset}>
        Enter another petition
      </button>
    </Panel>
  );
}
export function ReportTable({ rows, paginate = true }: { rows: Entry[]; paginate?: boolean }) {
  const [page, setPage] = useState(0);
  const count = paginate ? 10 : Math.max(1, rows.length),
    pages = Math.ceil(rows.length / count);
  const index = Math.max(0, Math.min(page, pages - 1));
  useEffect(() => setPage(0), [rows.length]);
  if (!rows.length) return <p className="empty">No reports match this view.</p>;
  return (
    <>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Petition</th>
              <th>Department</th>
              <th>Ward</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Updated · IST</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(index * count, index * count + count).map((r) => (
              <tr key={r.id}>
                <td>
                  <a href={'#case/' + r.id} className="id">
                    {r.id}
                    <ArrowUpRight />
                  </a>
                  <span className="subject" title={r.text}>
                    {r.text}
                  </span>
                </td>
                <td>{r.department}</td>
                <td>{r.ward || '—'}</td>
                <td>
                  <Badge value={r.priority} />
                </td>
                <td>
                  <Badge value={r.status} />
                </td>
                <td>{at(r.updated)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="spread pagination">
          <small>
            {rows.length} petitions · Page {index + 1} of {pages}
          </small>
          <div className="actions">
            <button disabled={!index} onClick={() => setPage(index - 1)}>
              Previous
            </button>
            <button disabled={index + 1 === pages} onClick={() => setPage(index + 1)}>
              Next
            </button>
          </div>
        </div>
      )}
    </>
  );
}
