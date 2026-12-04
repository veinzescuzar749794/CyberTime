import { useEffect, useState } from 'react';
import { extendMySession, getMySession, getSessionPackages } from '../api/sessions.js';

function timeLabel(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return [hours, minutes, remainder].map((part) => String(part).padStart(2, '0')).join(':');
}

export default function SessionHud({ user, onBalanceChange }) {
  const [session, setSession] = useState(null);
  const [packages, setPackages] = useState([]);
  const [selectedPackage, setSelectedPackage] = useState('');
  const [now, setNow] = useState(Date.now());
  const [serverClockOffset, setServerClockOffset] = useState(0);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const [currentSession, availablePackages] = await Promise.all([getMySession(), getSessionPackages()]);
        if (!active) return;
        setSession(currentSession);
        setPackages(availablePackages);
        if (currentSession?.serverNow) setServerClockOffset(new Date(currentSession.serverNow).getTime() - Date.now());
        setSelectedPackage((current) => availablePackages.some((item) => String(item.id) === current)
          ? current
          : String(availablePackages[0]?.id || ''));
        if (currentSession) onBalanceChange(currentSession.balance);
        setError('');
        setOffline(false);
      } catch (requestError) {
        if (!active) return;
        setError(requestError.message);
        setOffline(true);
      }
    }
    refresh();
    const pollId = window.setInterval(refresh, 5000);
    const clockId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      active = false;
      window.clearInterval(pollId);
      window.clearInterval(clockId);
    };
  }, [user.id, onBalanceChange]);

  async function extendSession(event) {
    event.preventDefault();
    if (!selectedPackage) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const result = await extendMySession(selectedPackage);
      setSession((current) => current ? { ...current, ...result.session, balance: result.balance } : current);
      if (result.session.serverNow) setServerClockOffset(new Date(result.session.serverNow).getTime() - Date.now());
      onBalanceChange(result.balance);
      setNotice('Time added to your active session.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  const remaining = session ? Math.max(0, Math.ceil((new Date(session.endsAt).getTime() - (now + serverClockOffset)) / 1000)) : 0;
  const lowTime = remaining > 0 && remaining <= 120;
  const expired = Boolean(session) && remaining === 0;
  const balance = session?.balance ?? user.balance;

  return <section className={`panel session-hud${lowTime ? ' session-warning' : ''}${expired ? ' session-expired' : ''}`}>
    <div className="panelhead"><div><h3>Live session</h3><p>Session countdown updates locally and resynchronizes with the server.</p></div><span className={`tag ${expired ? 'tag-danger' : ''}`}>{session ? (expired ? 'TIME EXPIRED' : 'SESSION ACTIVE') : 'NO ACTIVE SESSION'}</span></div>
    {error && <div className="formmessage alert">{error}</div>}
    {offline && <div className="offline-note">Connection unavailable. The displayed countdown continues locally and will resync when connectivity returns.</div>}
    {!session ? <div className="activity-state">No workstation session is assigned to your account. Ask a cashier to start a session.</div> : <>
      <div className="session-summary">
        <div><span>STATION</span><b>{session.computerName || 'Workstation'}</b></div>
        <div><span>RATE TIER</span><b>{session.rateName}</b></div>
        <div><span>REMAINING</span><b className="session-clock">{timeLabel(remaining)}</b></div>
        <div><span>ACCOUNT CREDIT</span><b>{'\u20b1'}{Number(balance).toLocaleString('en-PH', { minimumFractionDigits: 2 })}</b></div>
      </div>
      {lowTime && <div className="low-time-notice" role="status"><b>Two-minute warning</b><span>Extend your session now to avoid interruption.</span></div>}
      {expired && <div className="low-time-notice expired-notice" role="status"><b>Session time has expired</b><span>Ask a cashier to end the session. This website does not lock the workstation.</span></div>}
      {packages.length > 0 ? <form className="extend-form" onSubmit={extendSession}>
        <label>Choose a time package
          <select value={selectedPackage} onChange={(event) => setSelectedPackage(event.target.value)}>
            {packages.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.durationMinutes} min · {'\u20b1'}{Number(item.price).toFixed(2)}</option>)}
          </select>
        </label>
        <button className="primary" disabled={saving || !selectedPackage}>{saving ? 'Adding time...' : 'Extend with account credit'}</button>
      </form> : <div className="activity-state">No time packages are configured yet. Ask the cafe admin to set rates.</div>}
      {notice && <div className="formmessage success">{notice}</div>}
    </>}
  </section>;
}
