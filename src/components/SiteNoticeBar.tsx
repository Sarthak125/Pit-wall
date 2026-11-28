import { useEffect, useState, useSyncExternalStore } from 'react';
import { checkNotice, getNotice, onNoticeChange } from '../api/notice';
import { checkSwitches } from '../api/switches';

const DISMISSED = 'pitwall:notice-dismissed';

function readDismissed(): string {
  try {
    return localStorage.getItem(DISMISSED) ?? '';
  } catch {
    return '';
  }
}

/** The admins' notice at the top of every page. Hiding it lasts until a new or changed notice is posted. */
export function SiteNoticeBar() {
  const notice = useSyncExternalStore(onNoticeChange, getNotice);
  const [dismissed, setDismissed] = useState(readDismissed);

  // The admins' feature switches are checked on the same schedule as the notice.
  useEffect(() => {
    void checkNotice(true);
    void checkSwitches(true);
    const again = () => {
      if (document.visibilityState === 'visible') {
        void checkNotice();
        void checkSwitches();
      }
    };
    const timer = window.setInterval(again, 60_000);
    document.addEventListener('visibilitychange', again);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', again);
    };
  }, []);

  if (!notice || dismissed === notice.updated_at) return null;
  const hide = () => {
    setDismissed(notice.updated_at);
    try {
      localStorage.setItem(DISMISSED, notice.updated_at);
    } catch {
      // Storage blocked: hidden for this visit only.
    }
  };
  return (
    <div className={`site-notice ${notice.tone}`} role={notice.tone === 'warning' ? 'alert' : 'status'}>
      <span className="site-notice-label">{notice.tone === 'warning' ? 'Notice' : 'From Pit Wall'}</span>
      <span className="site-notice-text">{notice.message}</span>
      <button className="site-notice-close" type="button" onClick={hide} aria-label="Hide this notice">
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
      </button>
    </div>
  );
}
