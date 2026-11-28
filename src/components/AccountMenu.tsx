import { useEffect, useId, useRef, useState } from 'react';
import { signOut, useAccount } from '../lib/account';
import { href } from '../lib/router';

const ROLE_NAME = { super_admin: 'Super admin', admin: 'Admin', user: '' } as const;

/** The first letter of the address, for the round badge (no photo, so nothing loads from another site). */
const initial = (email: string) => (email.trim()[0] ?? '?').toUpperCase();

/**
 * Top-right account button, like most sites: "Sign in" when signed out, and a round badge with your initial when
 * signed in, which opens a small panel with who you are signed in as, your role, Settings, the Admin page (admins)
 * and Sign out. Hidden entirely when the site has no sign-in service.
 */
export function AccountMenu() {
  const a = useAccount();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    const nav = () => setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    window.addEventListener('hashchange', nav);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
      window.removeEventListener('hashchange', nav);
    };
  }, [open]);

  if (a.status === 'off') return null;
  if (a.status !== 'signed-in') {
    return (
      <a className="btn sm account-signin" href={href('settings')} aria-busy={a.status === 'starting' || undefined}>
        {a.status === 'starting' ? 'Signing in…' : 'Sign in'}
      </a>
    );
  }

  const admin = a.role !== 'user';
  return (
    <div className="account-menu" ref={box}>
      <button
        ref={button}
        className="account-badge"
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Account: signed in as ${a.email}${admin ? `, ${ROLE_NAME[a.role]}` : ''}`}
        title={a.email}
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden="true">{initial(a.email)}</span>
      </button>
      {open && (
        <div className="account-panel" id={panelId}>
          <div className="account-who">
            <span className="muted">Signed in as</span>
            <b className="account-email">{a.email}</b>
            {admin && <span className="role-badge">{ROLE_NAME[a.role]}</span>}
          </div>
          <ul>
            <li><a href={href('settings')}>Settings and account</a></li>
            {admin && <li><a href={href('admin')}>Admin page</a></li>}
            <li>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  void signOut();
                }}
              >
                Sign out
              </button>
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}
