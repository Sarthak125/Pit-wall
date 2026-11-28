import { useState } from 'react';
import { sendFeedback, type FeedbackKind } from '../lib/account';

const MAX = 2000;
const SENT_KEY = 'pitwall:feedback-sent';

/** How many messages this device sent in the last hour (a polite limit before the server's own). */
function sentLastHour(): number[] {
  try {
    const list = JSON.parse(localStorage.getItem(SENT_KEY) ?? '[]') as number[];
    return Array.isArray(list) ? list.filter((t) => typeof t === 'number' && Date.now() - t < 3_600_000) : [];
  } catch {
    return [];
  }
}

/**
 * Send feedback (How to use page): a bug, an idea or anything else, to Pit Wall's admins. Works signed in or not; an
 * email address is optional and only for a reply.
 */
export function FeedbackForm() {
  const [kind, setKind] = useState<FeedbackKind>('bug');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const send = async () => {
    const recent = sentLastHour();
    if (recent.length >= 5) {
      setResult({ ok: false, text: 'You have sent 5 messages in the last hour. Please try again a little later.' });
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      await sendFeedback(kind, message, contact, window.location.hash || '#/');
      try {
        localStorage.setItem(SENT_KEY, JSON.stringify([...recent, Date.now()]));
      } catch {
        // Storage blocked: the server's limit still applies.
      }
      setMessage('');
      setResult({ ok: true, text: 'Thank you. Your message has been sent to Pit Wall’s admins.' });
    } catch (e) {
      setResult({ ok: false, text: `Could not send it: ${(e as Error).message}` });
    } finally {
      setBusy(false);
    }
  };

  const left = MAX - message.length;
  return (
    <form
      className="form feedback-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (message.trim().length >= 3) void send();
      }}
    >
      <label>
        What is it about?
        <select className="input" value={kind} onChange={(e) => setKind(e.target.value as FeedbackKind)} style={{ maxWidth: 260 }}>
          <option value="bug">Something is wrong (a bug)</option>
          <option value="idea">An idea or a wish</option>
          <option value="other">Something else</option>
        </select>
      </label>
      <label>
        Your message
        <textarea className="input" required minLength={3} maxLength={MAX} value={message} onChange={(e) => setMessage(e.target.value)} aria-describedby="fb-left" />
      </label>
      <span id="fb-left" className="hint">
        {left} character{left === 1 ? '' : 's'} left. For a bug, say which page and what you expected to see.
      </span>
      <label>
        Email for a reply (optional)
        <input className="input" type="email" autoComplete="email" maxLength={200} value={contact} onChange={(e) => setContact(e.target.value)} style={{ maxWidth: 360 }} />
      </label>
      <div>
        <button className="btn primary" type="submit" disabled={busy || message.trim().length < 3}>{busy ? 'Sending…' : 'Send feedback'}</button>
      </div>
      <span className="hint">
        Your message, the page you were on and the app version are stored with Supabase and read only by Pit Wall’s admins. Add an email only if
        you would like a reply.
      </span>
      {result && <p className={result.ok ? 'acct-msg' : 'acct-msg err'} role={result.ok ? 'status' : 'alert'}>{result.text}</p>}
    </form>
  );
}
