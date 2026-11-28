import { useState } from 'react';
import { sendTest, savePrefs, turnOff, turnOn, usePush, type PushPrefs, type ReminderChoice } from '../lib/push';

const REMINDERS: { id: ReminderChoice; label: string }[] = [
  { id: 'off', label: 'No reminders' },
  { id: 'race', label: 'Races and sprints' },
  { id: 'quali_race', label: 'Qualifying, sprints and races' },
  { id: 'all', label: 'Every session, practice too' },
];

/**
 * Settings: phone notifications that arrive even when Pit Wall is closed (session reminders, results, messages from
 * Pit Wall). Hidden when the site has no sign-in service, which also runs the sending.
 */
export function PushCard() {
  const p = usePush();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  if (p.status === 'unavailable') return null;

  const act = async (fn: () => Promise<void>, ok?: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      if (ok) setMsg({ text: ok });
    } catch (e) {
      setMsg({ text: `Could not do that: ${(e as Error).message}.`, err: true });
    } finally {
      setBusy(false);
    }
  };
  const change = (patch: Partial<PushPrefs>) => {
    const next = { ...p.prefs, ...patch };
    if (p.status === 'on') void act(() => savePrefs(next), 'Saved.');
    else void savePrefs(next);
  };

  return (
    <section className="card" aria-labelledby="push-h">
      <h2 id="push-h" className="h2 sm" style={{ marginBottom: 8 }}>Phone notifications</h2>
      <p className="hint" style={{ margin: '0 0 12px' }}>
        Reminders before sessions, results when they are in, and the odd message from Pit Wall, on this device&apos;s lock screen, even when Pit Wall is
        closed. No account needed. Live race alerts (pit stops, positions) still need Pit Wall open.
      </p>

      {p.status === 'needs-install' && (
        <p style={{ margin: 0 }}>
          On iPhone and iPad, add Pit Wall to your Home Screen first (Share, then <b>Add to Home Screen</b>), open it from there, and come back here.
        </p>
      )}
      {p.status === 'blocked' && <p style={{ margin: 0 }}>Notifications are blocked for this site. Allow them in your browser&apos;s site settings, then reload Pit Wall.</p>}

      {(p.status === 'on' || p.status === 'off') && (
        <div className="form">
          <div className="row" style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <label>
              Session reminders
              <select className="input" value={p.prefs.reminders} disabled={busy} onChange={(e) => change({ reminders: e.target.value as ReminderChoice })}>
                {REMINDERS.map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
              </select>
            </label>
            <label>
              How early
              <select className="input" value={p.prefs.lead} disabled={busy || p.prefs.reminders === 'off'} onChange={(e) => change({ lead: Number(e.target.value) as PushPrefs['lead'] })}>
                <option value={15}>15 minutes before</option>
                <option value={30}>30 minutes before</option>
                <option value={60}>1 hour before</option>
              </select>
            </label>
          </div>
          <label style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <input type="checkbox" checked={p.prefs.results} disabled={busy} onChange={(e) => change({ results: e.target.checked })} style={{ width: 22, height: 22, marginTop: 2 }} />
            <span>
              Results when they are in
              <span className="hint" style={{ display: 'block' }}>Qualifying, sprint and race. With spoiler-free mode on, they say only that results are ready.</span>
            </span>
          </label>
          <label style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <input type="checkbox" checked={p.prefs.news} disabled={busy} onChange={(e) => change({ news: e.target.checked })} style={{ width: 22, height: 22, marginTop: 2 }} />
            <span>
              Messages from Pit Wall
              <span className="hint" style={{ display: 'block' }}>Rare: for example when a session start is delayed or live timing has a problem.</span>
            </span>
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            {p.status === 'off' ? (
              <button className="btn primary" type="button" disabled={busy} onClick={() => void act(() => turnOn(p.prefs), 'Notifications are on for this device.')}>
                Turn on phone notifications
              </button>
            ) : (
              <>
                <span className="pill tone-green" role="status">On for this device</span>
                <button className="btn" type="button" disabled={busy} onClick={() => void act(sendTest, 'Test sent. It should arrive in a few seconds.')}>Send a test</button>
                <button className="btn" type="button" disabled={busy} onClick={() => void act(turnOff, 'Notifications are off for this device.')}>Turn off</button>
              </>
            )}
          </div>
          <span className="hint">
            This device&apos;s push address and the choices above are stored with Supabase so Pit Wall can send to it. Nothing else about you is stored, and
            turning this off deletes it.
          </span>
        </div>
      )}
      {msg && <p className={msg.err ? 'acct-msg err' : 'acct-msg'} role={msg.err ? 'alert' : 'status'}>{msg.text}</p>}
    </section>
  );
}
