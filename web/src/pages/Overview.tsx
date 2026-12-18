import { useState } from 'react';
import {
  ArrowUpRight,
  ArrowRight,
  Inbox,
  Clock3,
  CircleAlert,
  CircleCheck,
  MapPin,
  MapPinned,
  ShieldCheck,
  Download,
  Droplet,
  Route,
  Zap,
  Trash2,
  HeartPulse,
  Shield,
  Link2,
} from 'lucide-react';
import { type Register, type Entry, type Role, inQueue, isOpen, prioritySort, go } from '../api';
import { Panel, ReportTable } from '../components/Common';

const districts: [string, number, number][] = [
  ['10,10 118,10 126,64 97,92 0,75', 57, 41],
  ['118,10 261,0 244,70 176,90 126,64', 186, 39],
  ['261,0 359,13 382,91 307,108 244,70', 310, 50],
  ['359,13 503,3 520,74 459,114 382,91', 433, 51],
  ['0,75 97,92 130,160 75,190 10,161', 61, 130],
  ['97,92 126,64 176,90 244,70 259,145 176,178 130,160', 178, 122],
  ['244,70 307,108 382,91 412,144 338,188 259,145', 321, 139],
  ['382,91 459,114 520,74 512,184 426,196 412,144', 461, 147],
  ['10,161 75,190 130,160 149,244 21,258', 76, 219],
  ['130,160 176,178 259,145 270,257 149,244', 201, 208],
  ['259,145 338,188 412,144 426,196 370,251 270,257', 330, 215],
  ['426,196 512,184 500,264 370,251', 451, 224],
];
const wardName = (i: number) => 'W' + String(i + 1).padStart(2, '0');
const fill = ['#e6eeed', '#cbebe1', '#8bd5c0', '#46b498', '#0f8674', '#096055'];

function WardMap({
  rows,
  selected,
  pick,
}: {
  rows: Entry[];
  selected: string;
  pick: (w: string) => void;
}) {
  const counts = districts.map((_, i) => rows.filter((r) => r.ward === wardName(i)).length);
  const rest = rows.length - counts.reduce((n, m) => n + m, 0);
  return (
    <Panel extra="map-panel">
      <div className="spread">
        <h2>Ward hotspots</h2>
        <select aria-label="Ward" value={selected} onChange={(e) => pick(e.target.value)}>
          <option value="">All wards</option>
          {[
            ...new Set([
              ...districts.map((_, i) => wardName(i)),
              ...rows.map((x) => x.ward).filter(Boolean),
            ]),
          ]
            .sort()
            .map((w) => (
              <option key={w}>{w}</option>
            ))}
        </select>
      </div>
      <p className="subtle">Open petitions · Fictional district map</p>
      <svg className="map" viewBox="-4 -5 530 275" aria-label="Active petition counts by ward">
        {districts.map(([points, x, y], i) => {
          const w = wardName(i),
            n = counts[i],
            on = selected === w;
          const activate = () => pick(on ? '' : w);
          return (
            <g
              key={w}
              role="button"
              tabIndex={0}
              aria-label={w + ' · ' + n + ' active'}
              aria-pressed={on}
              onClick={activate}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  activate();
                }
              }}
            >
              <polygon
                points={points}
                fill={fill[Math.min(n, 5)]}
                stroke={on ? '#182f37' : '#fff'}
                strokeWidth={on ? 5 : 3}
                strokeLinejoin="round"
              />
              <g textAnchor="middle" fill={n >= 4 ? '#fff' : '#124341'}>
                <text x={x} y={y - 4} fontWeight="600" fontSize="13">
                  {w}
                </text>
                <text x={x} y={y + 17} fontSize="20" fontWeight="750">
                  {n}
                </text>
              </g>
            </g>
          );
        })}
      </svg>
      <div className="legend">
        <span>0</span>
        {fill.map((color) => (
          <i key={color} style={{ background: color }} />
        ))}
        <span>5+</span>
        <span className="right">{rest} outside grid</span>
      </div>
    </Panel>
  );
}
const icons = [Droplet, Route, Zap, Trash2, HeartPulse, Shield];
export function Overview({
  register,
  departments,
  role,
}: {
  register: Register;
  departments: string[];
  role: Role;
}) {
  const [ward, setWard] = useState('');
  const { rows, audit } = register;
  const active = rows.filter(isOpen),
    queue = rows.filter(inQueue);
  const scoped = active.filter((r) => !ward || ward === r.ward);
  const urgent = active.filter((r) => r.priority === 'CRITICAL');
  const items = [
    {
      title: 'Open petitions',
      value: active.length,
      icon: Inbox,
      className: 'mint',
      target: 'register/open',
      label: rows.length + ' records in total',
    },
    {
      title: 'Awaiting review',
      value: queue.length,
      icon: Clock3,
      className: 'sand',
      target: 'queue',
      label: queue.filter((r) => r.status === 'Disputed').length + ' disputed closures',
    },
    {
      title: 'Critical priority',
      value: urgent.length,
      icon: CircleAlert,
      className: 'rose',
      target: 'register/critical',
      label: 'Active reports',
    },
    {
      title: 'Resolved',
      value: rows.length - active.length,
      icon: CircleCheck,
      className: 'blue',
      target: 'register/resolved',
      label: rows.filter((r) => r.status === 'Confirmed').length + ' confirmed by residents',
    },
  ];
  function download() {
    const summary = rows.map(({ id, priority, department, status, ward, link, reported_at }) => ({
      id,
      priority,
      department,
      status,
      ward,
      link,
      reported_at,
    }));
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ audit, summary }, null, 2)], { type: 'application/json' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'civirevia-register.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="stack">
      <div className="kpis">
        {items.map((item) => (
          <a key={item.title} href={'#' + item.target} className="kpi">
            <div className="spread">
              <b>{item.title}</b>
              <span className={'tile ' + item.className}>
                <item.icon />
              </span>
            </div>
            <strong>{item.value}</strong>
            <small>{item.label}</small>
          </a>
        ))}
      </div>
      <div className="columns overview">
        <WardMap rows={active} selected={ward} pick={setWard} />
        <Panel>
          <div className="spread">
            <h2>Department workload</h2>
            <span className="tag">
              <MapPin />
              {ward || 'All wards'}
            </span>
          </div>
          <p className="subtle">{scoped.length} open petitions · Select a department to filter</p>
          <div className="workload">
            {departments.map((dept, i) => {
              const Icon = icons[i],
                n = scoped.filter((r) => r.department === dept).length;
              return (
                <button
                  key={dept}
                  className="work-row"
                  onClick={() => go('register/open/' + encodeURIComponent(dept) + '/' + ward)}
                >
                  <span className="with-icon">
                    <Icon />
                    {dept}
                  </span>
                  <progress
                    aria-label={dept}
                    value={n}
                    max={Math.max(
                      1,
                      ...departments.map((d) => scoped.filter((r) => r.department === d).length),
                    )}
                  />
                  <b>{n}</b>
                </button>
              );
            })}
          </div>
          <div className="spread mini-foot">
            <span className="with-icon">
              <Link2 />
              {rows.filter((r) => r.link).length} approved links
            </span>
            <a href="#register/linked">
              View links <ArrowUpRight />
            </a>
          </div>
        </Panel>
      </div>
      <Panel>
        <div className="spread">
          <h2>{ward ? ward + ' · Open petitions' : 'Review queue'}</h2>
          <a href={ward ? '#register/open//' + ward : '#queue'}>
            View all <ArrowRight />
          </a>
        </div>
        <ReportTable
          rows={(ward ? scoped : queue).sort(prioritySort).slice(0, 5)}
          paginate={false}
        />
      </Panel>
      <details className="panel integrity">
        <summary>
          <span className="with-icon">
            <ShieldCheck />
            {audit.count} journal events verified
          </span>
          <span>Details</span>
        </summary>
        <p>The desk verifies the event chain when loading the register. Current HMAC-SHA256 head</p>
        <code>{audit.head}</code>
        {role === 'Supervisor' && (
          <button onClick={download}>
            <Download />
            Export register summary
          </button>
        )}
      </details>
    </div>
  );
}
export function Cases({
  rows,
  departments,
  path,
}: {
  rows: Entry[];
  departments: string[];
  path: string[];
}) {
  const [search, setSearch] = useState(''),
    [service, setService] = useState(
      departments.find((name) => encodeURIComponent(name) === path[2]) || '',
    ),
    [ward, setWard] = useState(path[3] || '');
  const [mode, setMode] = useState(path[1] || '');
  const queue = path[0] === 'queue';
  const filters: Record<string, (r: Entry) => boolean> = {
    open: isOpen,
    critical: (r) => isOpen(r) && r.priority === 'CRITICAL',
    resolved: (r) => !isOpen(r),
    linked: (r) => !!r.link,
  };
  const filtered = rows.filter(
    (r) =>
      (!queue || inQueue(r)) &&
      (!mode || (Object.hasOwn(filters, mode) ? filters[mode](r) : r.status === mode)) &&
      (!service || r.department === service) &&
      (!ward || r.ward === ward) &&
      [r.text, r.id, r.landmark, r.asset_id, r.link]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase().trim()),
  );
  if (queue) filtered.sort(prioritySort);
  return (
    <Panel>
      <div className="filters">
        <input
          type="search"
          aria-label="Search"
          placeholder="Find a report, case ID or asset…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          value={service}
          aria-label="Department"
          onChange={(e) => setService(e.target.value)}
        >
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <select value={ward} aria-label="Ward" onChange={(e) => setWard(e.target.value)}>
          <option value="">All wards</option>
          {[...new Set([...rows.map((r) => r.ward), ward])]
            .filter(Boolean)
            .sort()
            .map((w) => (
              <option key={w}>{w}</option>
            ))}
        </select>
        <select value={mode} aria-label="Status" onChange={(e) => setMode(e.target.value)}>
          <option value="">All statuses</option>
          {!queue && (
            <>
              <option value="open">Open petitions</option>
              <option value="critical">Active critical</option>
              <option value="resolved">All resolved</option>
              <option value="linked">Linked cases</option>
            </>
          )}
          {(queue
            ? ['Pending', 'Disputed']
            : [
                'Pending',
                'Assigned',
                'In progress',
                'Resolved',
                'Confirmed',
                'Disputed',
                'Reopened',
              ]
          ).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button
          className="link"
          onClick={() => {
            setSearch('');
            setMode('');
            setService('');
            setWard('');
          }}
        >
          Reset
        </button>
      </div>
      <div className="with-icon subtle">
        <MapPinned />
        {filtered.length} petitions ·{' '}
        {queue ? 'Critical first, then oldest' : 'Latest update first'}
      </div>
      <ReportTable rows={filtered} />
    </Panel>
  );
}
