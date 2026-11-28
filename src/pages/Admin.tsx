import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { listMembers, loadUsage, MAX_ADMINS, postNotice, removeMember, setAdmin, useAccount, type Member, type UsageStats } from '../lib/account';
import { getNotice, onNoticeChange, refreshNotice } from '../api/notice';
import { ago, freshness, NOTICE_LENGTHS, NOTICE_MAX, noticeEnd, type Freshness, type NoticeLength, type NoticeTone } from '../lib/adminTools';
import { Footer } from '../components/Shell';

const ROLE_NAME = { super_admin: 'Super admin', admin: 'Admin', user: 'User' } as const;

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : 'Never');
const when = (iso: string) => new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const DEPLOY_RUNS = 'https://github.com/Sarthak125/Pit-wall/actions/workflows/deploy.yml';

/**
 * Admin page (#/admin): the site notice, a usage overview, the health of Pit Wall's own data copies, and everyone
 * with an account. Admins can use all of it except changing roles and removing accounts, which only the super admin
 * can do. The database checks every one of these rules, so this page only decides what to show.
 */
export function Admin() {
  const a = useAccount();
  const isAdmin = a.status === 'signed-in' && a.role !== 'user';
  const isSuper = a.role === 'super_admin';

  if (!isAdmin) {
    return (
      <>
        <section className="card">
          <h1 className="h2" style={{ marginBottom: 8 }}>Admin</h1>
          <p className="muted" style={{ margin: 0 }}>
            {a.status === 'starting' ? 'Checking your account…' : 'This page is for Pit Wall admins. Sign in from Settings with an admin account to use it.'}
          </p>
        </section>
        <Footer />
      </>
    );
  }

  return (
    <>
      <section className="card" aria-labelledby="admin-h">
        <h1 id="admin-h" className="h2" style={{ marginBottom: 8 }}>Admin</h1>
        <p className="muted" style={{ margin: 0 }}>
          {isSuper
            ? `You are the super admin. You can post the site notice, make up to ${MAX_ADMINS} people admins and remove accounts.`
            : 'You are an admin. You can post the site notice and see usage and data health; only the super admin can change admins or remove accounts.'}{' '}
          Email addresses here are personal data: use them only to run Pit Wall.
        </p>
      </section>
      <NoticeCard />
      <UsageCard />
      <DataHealthCard />
      <MembersCard isSuper={isSuper} myEmail={a.email} />
      <Footer />
    </>
  );
}

/* ---------- Site notice ---------- */

function NoticeCard() {
  const live = useSyncExternalStore(onNoticeChange, getNotice);
  const [message, setMessage] = useState('');
  const [tone, setTone] = useState<NoticeTone>('info');
  const [length, setLength] = useState<NoticeLength>('1d');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; err?: boolean } | null>(null);

  useEffect(() => {
    void refreshNotice();
  }, []);

  const send = async (text: string) => {
    setBusy(true);
    setNote(null);
    try {
      await postNotice(text, tone, text ? noticeEnd(length, Date.now()) : null);
      await refreshNotice();
      setNote({ text: text ? 'Posted. Everyone sees it at the top of every page within about ten minutes.' : 'Notice removed.' });
      if (text) setMessage('');
    } catch (e) {
      setNote({ text: `Could not save the notice: ${(e as Error).message}`, err: true });
    } finally {
      setBusy(false);
    }
  };

  const left = NOTICE_MAX - message.length;
  return (
    <section className="card" aria-labelledby="notice-h">
      <h2 id="notice-h" className="h2 sm" style={{ marginBottom: 8 }}>Site notice</h2>
      <p className="muted admin-sub">A short message shown to everyone at the top of every page, for example when live timing is delayed. People can hide it; a new notice shows again.</p>
      {live ? (
        <div className="form" style={{ marginBottom: 14 }}>
          <div>
            <div className="hint" style={{ marginBottom: 4 }}>
              Showing now ({live.tone === 'warning' ? 'warning' : 'information'}, posted {when(live.updated_at)}
              {live.expires_at ? `, ends ${when(live.expires_at)}` : ', until removed'})
            </div>
            <div className={`site-notice ${live.tone} notice-preview`}>
              <span className="site-notice-label">{live.tone === 'warning' ? 'Notice' : 'From Pit Wall'}</span>
              <span className="site-notice-text">{live.message}</span>
            </div>
          </div>
          <div>
            <button className="btn" type="button" disabled={busy} onClick={() => void send('')}>Remove notice</button>
          </div>
        </div>
      ) : (
        <p style={{ margin: '0 0 14px' }}>No notice is showing.</p>
      )}
      <form
        className="form notice-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (message.trim()) void send(message.trim());
        }}
      >
        <label>
          {live ? 'Replace it with' : 'New notice'}
          <textarea className="input" maxLength={NOTICE_MAX} value={message} onChange={(e) => setMessage(e.target.value)} aria-describedby="notice-left" />
        </label>
        <span id="notice-left" className="hint">{left} character{left === 1 ? '' : 's'} left</span>
        <div className="row">
          <label>
            Type
            <select className="input" value={tone} onChange={(e) => setTone(e.target.value as NoticeTone)}>
              <option value="info">Information</option>
              <option value="warning">Warning</option>
            </select>
          </label>
          <label>
            Show for
            <select className="input" value={length} onChange={(e) => setLength(e.target.value as NoticeLength)}>
              {NOTICE_LENGTHS.map((l) => (
                <option key={l.id} value={l.id}>{l.label}</option>
              ))}
            </select>
          </label>
          <button className="btn primary" type="submit" disabled={busy || !message.trim()}>{live ? 'Replace notice' : 'Post notice'}</button>
        </div>
      </form>
      {note && <p className={note.err ? 'acct-msg err' : 'acct-msg'} role={note.err ? 'alert' : 'status'}>{note.text}</p>}
    </section>
  );
}

/* ---------- Usage ---------- */

function UsageCard() {
  const [stats, setStats] = useState<UsageStats | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    loadUsage().then(setStats, (e: Error) => setError(e.message));
  }, []);

  return (
    <section className="card" aria-labelledby="usage-h">
      <h2 id="usage-h" className="h2 sm" style={{ marginBottom: 8 }}>Usage</h2>
      <p className="muted admin-sub">Totals only, from accounts. People who use Pit Wall without signing in are not counted.</p>
      {error && <p className="acct-msg err" role="alert">Could not load usage: {error}</p>}
      {!stats && !error && <p className="muted" role="status">Loading usage…</p>}
      {stats && (
        <>
          <div className="admin-grid">
            <Stat label="Accounts" value={stats.accounts} />
            <Stat label="New in the last 7 days" value={stats.new_7d} />
            <Stat label="Signed in, last 7 days" value={stats.active_7d} />
            <Stat label="With saved settings" value={stats.synced} />
          </div>
          <div className="admin-lists">
            <TopList title="Most-followed drivers" items={stats.drivers} />
            <TopList title="Most-followed teams" items={stats.teams} />
          </div>
        </>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="stat">
      <div className="l">{label}</div>
      <div className="v">{value}</div>
    </div>
  );
}

function TopList({ title, items }: { title: string; items: { name: string; count: number }[] }) {
  return (
    <div>
      <h3>{title}</h3>
      {items.length ? (
        <ol>
          {items.map((i) => (
            <li key={i.name}>
              {i.name}
              <span>{i.count} account{i.count === 1 ? '' : 's'}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted" style={{ margin: 0 }}>No favourites saved yet.</p>
      )}
    </div>
  );
}

/* ---------- Data health ---------- */

interface Copy {
  name: string;
  what: string;
  at: string | null;
  error?: boolean;
}

const COPIES = [
  { name: 'Jolpica copy', what: 'Results, standings and the calendar', path: 'data/jolpica/manifest.json', field: (m: Record<string, unknown>) => m.dataFrom ?? m.generatedAt },
  { name: 'OpenF1 backup', what: 'Session data for rounds OpenF1 cannot serve', path: 'data/openf1/manifest.json', field: (m: Record<string, unknown>) => m.generatedAt },
  { name: 'Driver photos', what: 'Photos from Wikimedia Commons', path: 'data/photos/manifest.json', field: (m: Record<string, unknown>) => m.generatedAt },
];

const STATUS: Record<Freshness, { label: string; tone: string }> = {
  fresh: { label: 'Up to date', tone: 'tone-green' },
  late: { label: 'Behind', tone: 'tone-amber' },
  stale: { label: 'Out of date', tone: 'tone-red' },
  missing: { label: 'Not found', tone: 'tone-red' },
};

function readCopies(): Promise<Copy[]> {
  const stamp = Date.now();
  return Promise.all(
    COPIES.map(async (c): Promise<Copy> => {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}${c.path}?check=${stamp}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
        if (!res.ok) return { name: c.name, what: c.what, at: null, error: true };
        const at = c.field((await res.json()) as Record<string, unknown>);
        return { name: c.name, what: c.what, at: typeof at === 'string' ? at : null };
      } catch {
        return { name: c.name, what: c.what, at: null, error: true };
      }
    }),
  );
}

function DataHealthCard() {
  const [copies, setCopies] = useState<Copy[] | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const show = useCallback((list: Copy[]) => {
    setNow(Date.now());
    setCopies(list);
  }, []);
  useEffect(() => {
    void readCopies().then(show);
  }, [show]);
  const load = () => {
    setCopies(null);
    void readCopies().then(show);
  };

  return (
    <section className="card" aria-labelledby="health-h">
      <h2 id="health-h" className="h2 sm" style={{ marginBottom: 8 }}>Data health</h2>
      <p className="muted admin-sub">
        Pit Wall keeps its own copies of some data, refreshed by the deploy job every 3 hours. If a copy is out of date, the app falls back to the original
        sources, so pages still work but may be slower. After 12 hours the job opens an issue on GitHub by itself.
      </p>
      {!copies && <p className="muted" role="status">Checking…</p>}
      {copies && (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Data copies">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Copy</th>
                <th scope="col">Status</th>
                <th scope="col">Last updated</th>
              </tr>
            </thead>
            <tbody>
              {copies.map((c) => {
                const f = freshness(c.at, now);
                return (
                  <tr key={c.name}>
                    <td style={{ whiteSpace: 'normal', minWidth: 190 }}>
                      {c.name}
                      <div className="hint">{c.what}</div>
                    </td>
                    <td><span className={`pill ${STATUS[f].tone}`}>{STATUS[f].label}</span></td>
                    <td>{c.at ? <>{ago(c.at, now)} <span className="faint">({when(c.at)})</span></> : c.error ? 'Could not be read' : 'Unknown'}</td>
                  </tr>
                );
              })}
              <tr>
                <td style={{ whiteSpace: 'normal', minWidth: 190 }}>
                  This app
                  <div className="hint">Version {__APP_VERSION__}, build <span className="mono">{__APP_BUILD__}</span></div>
                </td>
                <td><span className="pill tone-grey">Built</span></td>
                <td>{ago(__APP_BUILT_AT__, now)} <span className="faint">({when(__APP_BUILT_AT__)})</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
        <button className="btn" type="button" onClick={load} disabled={!copies}>Check again</button>
        <a className="btn" href={DEPLOY_RUNS} target="_blank" rel="noopener noreferrer">Refresh the copies on GitHub</a>
      </div>
      <p className="hint" style={{ margin: '8px 0 0' }}>
        Refreshing opens the deploy job on GitHub; choose <b>Run workflow</b> there. It needs write access to the repository and takes about 10 minutes.
      </p>
    </section>
  );
}

/* ---------- Accounts ---------- */

function MembersCard({ isSuper, myEmail }: { isSuper: boolean; myEmail: string | null }) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [confirm, setConfirm] = useState('');

  const load = useCallback(() => listMembers().then((list) => { setError(''); setMembers(list); }, (e: Error) => setError(`Could not load accounts: ${e.message}`)), []);
  useEffect(() => {
    void load();
  }, [load]);

  const admins = members?.filter((m) => m.role === 'admin').length ?? 0;
  const run = async (m: Member, action: () => Promise<void>, done: string) => {
    setBusy(m.user_id);
    setNote('');
    try {
      await action();
      setNote(done);
      setConfirm('');
      void load();
    } catch (e) {
      setNote(`Could not change ${m.email}: ${(e as Error).message}`);
    } finally {
      setBusy('');
    }
  };

  return (
    <section className="card" aria-labelledby="members-h">
      <h2 id="members-h" className="h2 sm" style={{ marginBottom: 8 }}>Accounts</h2>
      {members && (
        <p style={{ margin: '0 0 12px' }} role="status">
          {members.length} account{members.length === 1 ? '' : 's'} · {admins} of {MAX_ADMINS} admins
        </p>
      )}
      {error && <p className="acct-msg err" role="alert">{error}</p>}
      {note && <p className="acct-msg" role="status" style={{ marginBottom: 12 }}>{note}</p>}
      {!members && !error && <p className="muted" role="status">Loading accounts…</p>}
      {members && (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Accounts">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Email</th>
                <th scope="col">Role</th>
                <th scope="col">Joined</th>
                <th scope="col">Last sign-in</th>
                {isSuper && <th scope="col"><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.user_id}>
                  <td className="admin-email">{m.email}</td>
                  <td>{m.role === 'user' ? ROLE_NAME.user : <span className="role-badge">{ROLE_NAME[m.role]}</span>}</td>
                  <td>{day(m.created_at)}</td>
                  <td>{day(m.last_sign_in_at)}</td>
                  {isSuper && (
                    <td>
                      {m.role === 'admin' && (
                        <button className="btn sm" type="button" disabled={!!busy} onClick={() => void run(m, () => setAdmin(m.user_id, false), `${m.email} is now a normal user.`)} aria-label={`Remove admin: ${m.email}`}>
                          Remove admin
                        </button>
                      )}
                      {m.role === 'user' && confirm !== m.user_id && (
                        <div className="admin-confirm">
                          <button className="btn sm" type="button" disabled={!!busy || admins >= MAX_ADMINS} onClick={() => void run(m, () => setAdmin(m.user_id, true), `${m.email} is now an admin.`)} aria-label={`Make admin: ${m.email}`}>
                            Make admin
                          </button>
                          {m.email !== myEmail && (
                            <button className="btn sm" type="button" disabled={!!busy} onClick={() => setConfirm(m.user_id)} aria-label={`Remove account: ${m.email}`}>
                              Remove account
                            </button>
                          )}
                        </div>
                      )}
                      {m.role === 'user' && confirm === m.user_id && (
                        <div className="admin-confirm" role="group" aria-label={`Remove account: ${m.email}`}>
                          <span>Remove {m.email} and their saved settings? This cannot be undone.</span>
                          <button className="btn sm danger" type="button" disabled={!!busy} onClick={() => void run(m, () => removeMember(m.user_id), `${m.email} was removed.`)}>
                            Remove
                          </button>
                          <button className="btn sm" type="button" disabled={!!busy} onClick={() => setConfirm('')}>Cancel</button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {isSuper && (
        <p className="hint" style={{ margin: '12px 0 0' }}>
          {admins >= MAX_ADMINS ? `All ${MAX_ADMINS} admin places are taken. Remove an admin to add another. ` : ''}
          Removing an account deletes that person's sign-in and saved settings. They can sign up again later. To remove an admin, make them a normal user first.
        </p>
      )}
    </section>
  );
}
