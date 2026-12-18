export type Role = 'Officer' | 'Supervisor';
export type Complaint = { text: string; ward: string; landmark: string; asset_id: string };
export type Notice = { at: string; status: string; message: string };
export type PublicHistory = {
  id: string;
  rev: number;
  department: string;
  status: string;
  updates: Notice[];
};
export type Saved = { id: string; status: string; receipt?: string };
export type Entry = Complaint & {
  id: string;
  priority: string;
  status: string;
  link: string | null;
  department: string;
  reported_at: string;
  updated: string;
  relation: string;
  rev: number;
  feedback: string | null;
  source: string;
};
export type Register = { rows: Entry[]; audit: { head: string; count: number } };
export type Match = {
  case_id: string;
  state: string;
  text: string;
  department: string;
  days: number;
  place_reason: string;
  score: number;
  lexical: number;
  paired: number;
  recency: number;
  location: number;
  events: { event_type: string; event_at: string }[];
};
export type Analysis = {
  best: Match | null;
  candidates: Match[];
  related: Match[];
  routes: { name: string; score: number }[];
  evidence: string;
  reason: string;
  summary: string;
  urgency: string;
  uncertain: boolean;
  issue: string;
  question: string;
  answer: string;
  title: string;
  relation: string;
  fingerprint: string;
  can_approve: boolean;
  version: string;
  fragile: boolean;
  stress: { field: string; case: string | null; supported: boolean }[];
  clarify: null | {
    field: keyof Complaint;
    label: string;
    cases: number;
    choices: string[];
    bits: number;
  };
};
export type Detail = {
  row: Entry & {
    analysis?: Analysis;
    answer: string;
    decision?: string;
    timeline: { role: string; status: string; at: string; note: string; public: string }[];
  };
  transitions: string[];
};
type Score = {
  total: number;
  routing: number;
  priority: number;
  macro_f1: number;
  languages: Record<string, [number, number]>;
  critical: number;
  critical_found: number;
  labels: string[];
  matrix: number[][];
  errors: { text: string; expected: string; predicted: string; check: boolean }[];
};
export type Metrics = {
  version: string;
  fresh: Score;
  template: Score;
  development: Score;
  split: { train: number; validation: number; test: number };
  matching: {
    ranked: number;
    pairs: number;
    lexical: number;
    projection: number;
    before: number;
    after: number;
    false_match: number;
    relationships: Record<string, { count: number; before: number; after: number }>;
    first: number;
    errors: string[][];
  };
};
export const base = '/api/v1';
export async function call<T>(path: string, payload?: object): Promise<T> {
  const response = await fetch(
    base + path,
    payload === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
  );
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event('session-expired'));
    throw new Error(data.error || data.detail || 'Service unavailable');
  }
  return data;
}
export const message = (err: unknown) =>
  err instanceof Error ? err.message : 'Something went wrong. Please retry.';
export const pct = (v: number) => (v * 100).toFixed(1) + '%';
export const at = (v: string) =>
  new Date(v).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
export const isOpen = (r: Entry) => !['Confirmed', 'Resolved'].includes(r.status);
export const inQueue = (r: Entry) => ['Pending', 'Disputed'].includes(r.status);
export const prioritySort = (a: Entry, b: Entry) =>
  a.priority.localeCompare(b.priority) || a.reported_at.localeCompare(b.reported_at);
export const blank: Complaint = { text: '', ward: '', landmark: '', asset_id: '' };
export const go = (path: string) => {
  window.location.hash = path;
};
export const restoration: Record<string, string> = {
  NEVER_STOPPED: 'Never stopped',
  STOPPED_THEN_RETURNED: 'Stopped, then returned',
  UNSURE: 'Unsure',
};
export const samples: [string, Complaint][] = [
  [
    'School gate leak',
    {
      text: 'School gate pakkathula pipe leak aagudhu.',
      ward: 'W07',
      landmark: 'Lotus School Gate A',
      asset_id: 'PIPE-W07-014',
    },
  ],
  [
    'Ambiguous location',
    {
      ...blank,
      text: 'There is a leak in the pipe near the school.',
      landmark: 'Lotus School Gate A',
    },
  ],
  [
    'Live wire',
    {
      text: 'The pipe is leaking again. A live wire is exposed.',
      ward: 'W07',
      landmark: 'Lotus School Gate A',
      asset_id: 'PIPE-W07-014',
    },
  ],
  [
    'Road damage',
    {
      ...blank,
      text: 'The road has a crack at the gate.',
      ward: 'W07',
      landmark: 'Lotus School Gate A',
    },
  ],
  [
    'Tamil',
    {
      text: 'குப்பை தொட்டி நிரம்பியுள்ளது. குப்பை அகற்றப்படவில்லை.',
      ward: 'W03',
      landmark: 'Jade Park',
      asset_id: 'BIN-W03-006',
    },
  ],
  [
    'Hindi',
    {
      text: 'पाइप से पानी टपक रहा है।',
      ward: 'W07',
      landmark: 'Lotus School Gate A',
      asset_id: 'PIPE-W07-014',
    },
  ],
  ['Telugu', { ...blank, text: 'మా వీధిలో కరెంట్ పోయింది.', ward: 'W02', landmark: 'Stone Bridge' }],
  ['Single clue', { ...blank, text: 'Water is leaking from the valve.', asset_id: 'PIPE-W07-014' }],
];
