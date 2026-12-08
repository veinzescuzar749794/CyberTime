import { useEffect, useRef, useState } from 'react';
import {
  createRatePackage,
  createStation,
  endStationSession,
  getOperationsFloor,
  getOperationsRates,
  getOperationsSessionHistory,
  startStationSession,
  topUpStation,
  updateRatePackage,
} from '../api/operations.js';

function formatTime(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const remainder = safe % 60;
  return [hours, minutes, remainder].map((part) => String(part).padStart(2, '0')).join(':');
}

function manilaDateInputValue(date, offsetDays = 0) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const manilaDate = new Date(`${values.year}-${values.month}-${values.day}T00:00:00.000Z`);
  manilaDate.setUTCDate(manilaDate.getUTCDate() + offsetDays);
  return manilaDate.toISOString().slice(0, 10);
}

function formatSessionDateTime(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Manila',
  }).format(new Date(value));
}

export default function OperationsPage({ user, users, onRefreshMembers }) {
  const isAdmin = user.role === 'ADMIN';
  const patrons = users.filter((item) => item.role === 'PATRON');
  const [floor, setFloor] = useState({ stations: [], revenue: { cashTopups: 0, sessionCharges: 0 } });
  const [rates, setRates] = useState([]);
  const [now, setNow] = useState(Date.now());
  const [serverClockOffset, setServerClockOffset] = useState(0);
  const [error, setError] = useState('');
  const [refreshError, setRefreshError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [historyFrom, setHistoryFrom] = useState(() => manilaDateInputValue(new Date(), -6));
  const [historyTo, setHistoryTo] = useState(() => manilaDateInputValue(new Date()));
  const [history, setHistory] = useState({ sessions: [], total: 0, page: 1, pageSize: 50 });
  const [historyError, setHistoryError] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  async function refresh() {
    try {
      const [nextFloor, nextRates] = await Promise.all([getOperationsFloor(), getOperationsRates()]);
      setFloor(nextFloor);
      setRates(nextRates);
      setRefreshError('');
      if (nextFloor.serverNow) setServerClockOffset(new Date(nextFloor.serverNow).getTime() - Date.now());
    } catch (requestError) {
      setRefreshError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function refreshHistory(page = 1) {
    setHistoryLoading(true);
    setHistoryError('');
    try {
      setHistory(await getOperationsSessionHistory({ from: historyFrom, to: historyTo, page }));
    } catch (requestError) {
      setHistoryError(requestError.message);
    } finally {
      setHistoryLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    refreshHistory();
    const pollId = window.setInterval(refresh, 5000);
    const clockId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearInterval(pollId);
      window.clearInterval(clockId);
    };
  }, []);

  async function perform(action, message, onSuccess) {
    if (submittingRef.current) return null;
    submittingRef.current = true;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      const result = await action();
      if (onSuccess) onSuccess(result);
      setNotice(message);
      await refresh();
      await refreshHistory();
      await onRefreshMembers();
      return result;
    } catch (requestError) {
      setError(requestError.message);
      return null;
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  async function submitStation(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(event.currentTarget);
    const result = await perform(
      () => createStation({ pcName: values.get('pcName'), ipAddress: values.get('ipAddress') }),
      'Workstation added.',
    );
    if (result) form.reset();
  }

  async function submitPackage(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const result = await perform(() => createRatePackage({
      name: values.get('name'),
      durationMinutes: Number(values.get('durationMinutes')),
      price: values.get('price'),
    }), 'Rate package created.');
    if (result) form.reset();
  }

  async function submitStart(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const result = await perform(
      () => startStationSession(values.get('stationId'), values.get('userId'), values.get('packageId')),
      'Session started and the package charge was recorded.',
    );
    if (result) form.reset();
  }

  async function submitTopUp(event, stationId) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const result = await perform(() => topUpStation(stationId, values.get('amount')), 'Cash top-up recorded for the active patron.');
    if (result) form.reset();
  }

  return <>
    <div className="operations-intro"><div><div className="eyebrow">LIVE FLOOR</div><h2>Workstation operations</h2><p>Station status and timers refresh every five seconds.</p></div><button className="smallbutton" onClick={() => { setError(''); refresh(); }}>Refresh floor</button></div>
    {refreshError && <div className="alert formmessage" role="alert">{refreshError}</div>}
    {error && <div className="alert formmessage" role="alert">{error}</div>}
    {notice && <div className="success formmessage" role="status">{notice}</div>}
    <div className="cards operations-metrics">
      <article className="card"><div className="cardtop"><span>WORKSTATIONS</span><b>LIVE</b></div><strong>{floor.stations.length}</strong><p>{floor.stations.filter((station) => station.status === 'IN_USE').length} currently in use</p></article>
      <article className="card balance"><div className="cardtop"><span>CASH TOP-UPS TODAY</span><b>PHP</b></div><strong>{'\u20b1'}{Number(floor.revenue.cashTopups).toLocaleString('en-PH', { minimumFractionDigits: 2 })}</strong><p>Manual cash credits recorded today</p></article>
      <article className="card"><div className="cardtop"><span>SESSION CHARGES TODAY</span><b>PHP</b></div><strong>{'\u20b1'}{Number(floor.revenue.sessionCharges).toLocaleString('en-PH', { minimumFractionDigits: 2 })}</strong><p>Prepaid credit applied to sessions today</p></article>
    </div>

    {isAdmin && <div className="operations-admin-grid">
      <section className="panel formpanel"><div className="panelhead"><div><h3>Add workstation</h3><p>Register a physical PC on the cafe floor.</p></div></div>
        <form className="operations-form" onSubmit={submitStation}>
          <label>Station name<input required minLength="2" maxLength="80" name="pcName" placeholder="PC-01"/></label>
          <label>IPv4 address <span className="optional">(optional)</span><input name="ipAddress" inputMode="decimal" placeholder="192.168.1.101"/></label>
          <button className="primary" disabled={submitting}>{submitting ? 'Saving…' : 'Add workstation'}</button>
        </form>
      </section>
      <section className="panel formpanel"><div className="panelhead"><div><h3>Configure time package</h3><p>Set the duration and PHP price before assigning sessions.</p></div></div>
        <form className="operations-form" onSubmit={submitPackage}>
          <label>Package name<input required minLength="2" maxLength="40" name="name" placeholder="1 Hour"/></label>
          <label>Duration in minutes<input required type="number" min="1" max="1440" name="durationMinutes" placeholder="60"/></label>
          <label>Price (PHP)<input required type="number" min="0.01" step="0.01" name="price" placeholder="25.00"/></label>
          <button className="primary" disabled={submitting}>{submitting ? 'Saving…' : 'Add rate package'}</button>
        </form>
        {rates.length > 0 && <div className="rate-list">{rates.map((rate) => <div className="rate-row" key={rate.id}><div><b>{rate.name}</b><span>{rate.durationMinutes} min · {'\u20b1'}{Number(rate.price).toFixed(2)} · {rate.enabled ? 'Enabled' : 'Disabled'}</span></div><button className="smallbutton" onClick={() => perform(
          () => updateRatePackage(rate.id, { name: rate.name, durationMinutes: rate.durationMinutes, price: rate.price, enabled: !rate.enabled }),
          `Rate package ${rate.enabled ? 'disabled' : 'enabled'}.`,
        )}>{rate.enabled ? 'Disable' : 'Enable'}</button></div>)}</div>}
      </section>
    </div>}
    <section className="panel"><div className="panelhead"><div><h3>Start a paid session</h3><p>Choose an available station, patron, and package. Credit is charged atomically.</p></div></div>
      <form className="session-start-form" onSubmit={submitStart}>
        <label>Workstation<select name="stationId" required defaultValue=""><option value="" disabled>Select available</option>{floor.stations.filter((station) => station.status === 'AVAILABLE').map((station) => <option key={station.id} value={station.id}>{station.pcName}</option>)}</select></label>
        <label>Patron<select name="userId" required defaultValue=""><option value="" disabled>Select patron</option>{patrons.map((patron) => <option key={patron.id} value={patron.id}>{patron.username} · {'\u20b1'}{Number(patron.balance).toFixed(2)}</option>)}</select></label>
        <label>Time package<select name="packageId" required defaultValue=""><option value="" disabled>Select package</option>{rates.filter((rate) => rate.enabled).map((rate) => <option key={rate.id} value={rate.id}>{rate.name} · {rate.durationMinutes} min · {'\u20b1'}{Number(rate.price).toFixed(2)}</option>)}</select></label>
        <button className="primary" disabled={submitting || !floor.stations.some((station) => station.status === 'AVAILABLE') || !patrons.length || !rates.some((rate) => rate.enabled)}>{submitting ? 'Starting…' : 'Start session'}</button>
      </form>
    </section>

    <section className="panel"><div className="panelhead"><div><h3>Station floor</h3><p>Timers are tracked in CyberTime. Staff must end expired sessions; this website does not lock the PC.</p></div><span className="tag">{loading ? 'LOADING' : `${floor.stations.length} STATIONS`}</span></div>
      {loading && !floor.stations.length ? <div className="activity-state">Loading station status...</div> : floor.stations.length === 0 ? <div className="activity-state">No workstations registered yet.{!isAdmin && ' Ask an admin to add the cafe PCs.'}</div> : <div className="station-grid">
        {floor.stations.map((station) => {
          const remaining = station.endsAt ? Math.max(0, Math.ceil((new Date(station.endsAt).getTime() - (now + serverClockOffset)) / 1000)) : 0;
          return <article className={`station-card station-${station.status.toLowerCase()}`} key={station.id}>
            <div className="station-heading"><div><span className="eyebrow">{station.ipAddress || 'NO IP REGISTERED'}</span><h4>{station.pcName}</h4></div><span className="rolebadge">{station.status.replace('_', ' ')}</span></div>
            {station.sessionId ? <>
              <div className="station-session"><span>ACTIVE PATRON</span><b>{station.username}</b></div>
              <div className="station-details"><div><span>RATE</span><b>{station.rateName}</b></div><div><span>TIME LEFT</span><b className={remaining <= 120 ? 'time-low' : ''}>{formatTime(remaining)}</b></div><div><span>CREDIT</span><b>{'\u20b1'}{Number(station.balance).toFixed(2)}</b></div></div>
              <form className="station-topup" onSubmit={(event) => submitTopUp(event, station.id)}>
                <label>Cash top-up (PHP)<input required type="number" min="0.01" step="0.01" name="amount" placeholder="Amount"/></label>
                <button className="smallbutton">Add cash credit</button>
              </form>
              <button className="end-session" onClick={() => {
                if (window.confirm(`End ${station.username}'s session on ${station.pcName}? Unused prepaid time is not automatically refunded.`)) {
                  perform(() => endStationSession(station.id), `Session ended on ${station.pcName}.`);
                }
              }}>End session</button>
            </> : <div className="activity-state station-empty">{station.status === 'AVAILABLE' ? 'Available for a patron session.' : 'Station is under maintenance.'}</div>}
          </article>;
        })}
      </div>}
    </section>

    <section className="panel session-history">
        <div className="panelhead"><div><h3>Session history</h3><p>Review completed and active sessions, charges, and staff actions. Dates use Manila time.</p></div><span className="tag">{history.total} RECORDS</span></div>
        <form className="session-history-filters" onSubmit={(event) => { event.preventDefault(); refreshHistory(1); }}>
          <label>From<input type="date" value={historyFrom} onChange={(event) => setHistoryFrom(event.target.value)} required /></label>
          <label>To<input type="date" value={historyTo} onChange={(event) => setHistoryTo(event.target.value)} required /></label>
          <button className="smallbutton" disabled={historyLoading}>{historyLoading ? 'Loading…' : 'Apply dates'}</button>
        </form>
        {historyError && <div className="alert formmessage" role="alert">{historyError}</div>}
        {historyLoading && !history.sessions.length ? <div className="activity-state">Loading session history…</div>
          : history.sessions.length === 0 ? <div className="activity-state">No sessions were found in this date range.</div>
            : <div className="tablewrap">
              <table>
                <thead><tr><th>STARTED</th><th>PATRON</th><th>STATION</th><th>PACKAGE</th><th>STATUS</th><th>ENDED BY</th><th>CHARGED (PHP)</th></tr></thead>
                <tbody>{history.sessions.map((session) => <tr key={session.id}>
                  <td>{formatSessionDateTime(session.startedAt)}</td>
                  <td>{session.patronUsername}</td>
                  <td>{session.stationName}</td>
                  <td>{session.rateName}</td>
                  <td><span className={`session-status session-status-${session.status.toLowerCase()}`}>{session.status}</span></td>
                  <td>{session.endedBy || (session.status === 'ACTIVE' ? '—' : session.endReason || '—')}</td>
                  <td className="transaction-amount">{'\u20b1'}{Number(session.amountCharged).toFixed(2)}</td>
                </tr>)}</tbody>
              </table>
            </div>}
        <div className="session-history-pagination">
          <span>Page {history.page} · {history.total} sessions</span>
          <div>
            <button className="smallbutton" disabled={historyLoading || history.page <= 1} onClick={() => refreshHistory(history.page - 1)}>Previous</button>
            <button className="smallbutton" disabled={historyLoading || history.page * history.pageSize >= history.total} onClick={() => refreshHistory(history.page + 1)}>Next</button>
          </div>
        </div>
    </section>
  </>;
}
