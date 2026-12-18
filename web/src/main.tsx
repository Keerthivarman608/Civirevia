import { useEffect, useState, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import {
  LayoutDashboard,
  SquarePen,
  ClipboardCheck,
  FolderOpen,
  ChartNoAxesCombined,
  TicketCheck,
  LogOut,
  RefreshCw,
  Plus,
  Menu,
  X,
  ShieldCheck,
} from 'lucide-react';
import './styles.css';
import { base, call, go, inQueue, message, type Role, type Register } from './api';
import { Brand, Warning } from './components/Common';
import { Portal, StatusPage } from './pages/Portal';
import { Intake } from './pages/Intake';
import { Overview, Cases } from './pages/Overview';
import { CasePage } from './pages/Case';
import { Results } from './pages/Results';

const nav = [
  { key: 'overview', title: 'Overview', icon: LayoutDashboard },
  { key: 'intake', title: 'New petition', icon: SquarePen },
  { key: 'queue', title: 'Review queue', icon: ClipboardCheck },
  { key: 'register', title: 'Case register', icon: FolderOpen },
  { key: 'results', title: 'Model results', icon: ChartNoAxesCombined },
  { key: 'track', title: 'Track receipt', icon: TicketCheck },
];
type Session = { role: Role | null; departments: string[] };

function App() {
  const [user, setUser] = useState<Session | null>(null),
    [error, setError] = useState('');
  const [route, setRoute] = useState(location.hash.slice(1));
  useEffect(() => {
    const move = () => {
      setRoute(location.hash.slice(1));
      window.scrollTo(0, 0);
    };
    const expire = () => {
      setUser((u) => (u ? { ...u, role: null } : null));
      go('staff');
    };
    window.addEventListener('hashchange', move);
    window.addEventListener('session-expired', expire);
    call<Session>('/session')
      .then(setUser)
      .catch((e) => setError(message(e)));
    return () => {
      window.removeEventListener('hashchange', move);
      window.removeEventListener('session-expired', expire);
    };
  }, []);
  if (!user)
    return (
      <div className="loading">
        {error || 'Opening Civirevia…'}
        {error && <button onClick={() => location.reload()}>Retry</button>}
      </div>
    );
  if (!user.role)
    return (
      <Portal
        page={route}
        onLogin={(role) => {
          go('overview');
          setUser({ ...user, role });
        }}
      />
    );
  return (
    <Workspace
      role={user.role}
      departments={user.departments}
      route={route}
      logout={() => {
        setUser({ ...user, role: null });
        go('staff');
      }}
    />
  );
}

function Workspace({
  role,
  departments,
  route,
  logout,
}: {
  role: Role;
  departments: string[];
  route: string;
  logout: () => void;
}) {
  const [register, setRegister] = useState<Register | null>(null),
    [error, setError] = useState(''),
    [menu, setMenu] = useState(false);
  const [receipt, setReceipt] = useState(''),
    [live, setLive] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const data = await call<Register>('/petitions');
      setRegister((old) => (old && old.audit.count > data.audit.count ? old : data));
      setError('');
    } catch (e) {
      setError(message(e));
    }
  }, []);
  useEffect(() => {
    const source = new EventSource(base + '/events');
    source.onmessage = () => {
      setLive(true);
      void refresh();
    };
    source.onerror = () => {
      setLive(false);
      void call<Session>('/session')
        .then((s) => {
          if (!s.role) logout();
        })
        .catch(() => {});
    };
    source.addEventListener('expired', () => {
      source.close();
      logout();
    });
    void refresh();
    const sync = () => void refresh();
    window.addEventListener('focus', sync);
    return () => {
      source.close();
      window.removeEventListener('focus', sync);
    };
  }, [refresh]);
  useEffect(() => {
    setMenu(false);
    if (route !== 'track') setReceipt('');
  }, [route]);
  const path = route.split('/');
  const links = nav.filter((x) => x.key !== 'intake' || role === 'Officer');
  const item = links.find((n) => n.key === path[0]) || nav[0];
  const page =
    path[0] === 'case' && /^[A-Za-z0-9_-]{1,32}$/.test(path[1] || '') ? 'case' : item.key;
  const follow = (r: string) => {
    setReceipt(r);
    go('track');
  };
  const pending = register?.rows.filter(inQueue).length || 0;
  return (
    <div className="workspace">
      {menu && (
        <button className="shade" aria-label="Close navigation" onClick={() => setMenu(false)} />
      )}
      <aside className={menu ? 'expanded' : ''}>
        <div className="spread">
          <Brand />
          <button className="mobile" aria-label="Close menu" onClick={() => setMenu(false)}>
            <X />
          </button>
        </div>
        <div className="eyebrow">Workspace</div>
        <nav>
          {links.map((n) => (
            <a
              href={'#' + n.key}
              key={n.key}
              onClick={() => setMenu(false)}
              className={(page === 'case' ? 'register' : page) === n.key ? 'active' : ''}
            >
              <n.icon />
              {n.title}
              {n.key === 'queue' && pending > 0 && <span>{pending}</span>}
            </a>
          ))}
        </nav>
        <div className="account">
          <div className="user">
            <span className="avatar">{role[0]}</span>
            <div>
              <b>{role}</b>
              <small>Local session</small>
            </div>
            <button
              className="exit"
              title="Sign out"
              aria-label="Sign out"
              onClick={async () => {
                try {
                  await call('/logout', {});
                  logout();
                } catch (e) {
                  setError(message(e));
                }
              }}
            >
              <LogOut />
            </button>
          </div>
        </div>
      </aside>
      <main className="desk">
        <header>
          <div className="with-icon">
            <button className="mobile" aria-label="Open menu" onClick={() => setMenu(true)}>
              <Menu />
            </button>
            <ShieldCheck /> Municipal service desk
          </div>
          <div className="actions">
            <span className={'signal ' + (live ? 'connected' : '')}>
              {live ? 'Live updates' : 'Reconnecting'}
            </span>
            <button className="refresh" aria-label="Refresh register" onClick={refresh}>
              <RefreshCw />
            </button>
          </div>
        </header>
        <div className="body">
          <div className="spread heading">
            <div>
              <div className="eyebrow">Civirevia / {role} desk</div>
              <h1>
                {page === 'case'
                  ? 'Petition ' + path[1]
                  : page === 'overview'
                    ? 'Service overview'
                    : item.title}
              </h1>
            </div>
            {role === 'Officer' && page !== 'intake' ? (
              <button className="primary" onClick={() => go('intake')}>
                <Plus />
                New petition
              </button>
            ) : role === 'Supervisor' && page === 'overview' ? (
              <button className="primary" onClick={() => go('queue')}>
                <ClipboardCheck />
                Review queue
              </button>
            ) : null}
          </div>
          <Warning text={error} />
          {register && (
            <>
              {page === 'overview' && (
                <Overview register={register} departments={departments} role={role} />
              )}
              {page === 'intake' && <Intake changed={refresh} follow={follow} />}
              {(page === 'queue' || page === 'register') && (
                <Cases key={route} path={path} rows={register.rows} departments={departments} />
              )}
              {page === 'results' && <Results />}
              {page === 'track' && <StatusPage initial={receipt} />}
              {page === 'case' && (
                <CasePage
                  id={path[1]}
                  key={path[1]}
                  rows={register.rows}
                  changed={refresh}
                  departments={departments}
                  role={role}
                />
              )}
            </>
          )}
          <footer>Galaxy Warriors · HackNorth PS 1.3 · Fictional data only · Times in IST</footer>
        </div>
      </main>
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
