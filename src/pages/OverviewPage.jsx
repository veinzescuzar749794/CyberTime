import { useEffect, useState } from 'react';
import { getRecentTransactions } from '../api/profile.js';

export default function OverviewPage({ user, isStaff, openView, refreshMembers }) {
  const [transactions, setTransactions] = useState([]);
  const [activityError, setActivityError] = useState('');
  const [activityLoading, setActivityLoading] = useState(user.role === 'PATRON');

  async function loadActivity() {
    setActivityError('');
    setActivityLoading(true);
    try {
      setTransactions(await getRecentTransactions());
    } catch (error) {
      setActivityError(error.message);
    } finally {
      setActivityLoading(false);
    }
  }

  useEffect(() => {
    if (user.role === 'PATRON') loadActivity();
  }, [user.id, user.role]);

  return <>
    <div className="welcome"><div>
      <div className="eyebrow light">{isStaff ? 'CYBERTIME OPERATIONS' : 'YOUR CYBERTIME ACCOUNT'}</div>
      <h2>{isStaff ? 'Everything running smoothly.' : 'Your time, your game.'}</h2>
      <p>{isStaff ? 'Manage patron accounts and record in-person cash top-ups.' : 'Keep track of your prepaid balance and ask staff about adding more time.'}</p>
    </div><div className="spark">{'\u2736'}</div></div>
    <div className="cards">
      <article className="card"><div className="cardtop"><span>ACCOUNT ROLE</span><b>01</b></div><strong className="roletext">{user.role==='PATRON'?'Cafe Patron':user.role==='CASHIER'?'Shop Cashier':'Cafe Admin'}</strong><p>Access follows your assigned account role.</p></article>
      <article className="card balance"><div className="cardtop"><span>PREPAID BALANCE</span><b>PHP</b></div><strong>{'\u20b1'}{Number(user.balance).toLocaleString('en-PH',{minimumFractionDigits:2})}</strong><p>Available credit on your member account</p></article>
      <article className="card"><div className="cardtop"><span>ACCOUNT ID</span><b>CT</b></div><strong>CT-{String(user.id).padStart(5,'0')}</strong><p>{user.studentId?`Student ID · ${user.studentId}`:'CyberTime member'}</p></article>
    </div>
    <section className="panel"><div className="panelhead"><div><h3>Account overview</h3><p>Your secure CyberTime member profile</p></div><span className="tag">{'\u25cf'} Active</span></div>
      <div className="details"><div><span>USERNAME</span><b>{user.username}</b></div><div><span>STUDENT ID</span><b>{user.studentId||'Not linked'}</b></div><div><span>ACCOUNT TYPE</span><b>{user.role}</b></div></div>
    </section>
    {!isStaff&&<section className="panel activity-panel">
      <div className="panelhead"><div><h3>Recent balance activity</h3><p>Your latest recorded cash top-ups</p></div><span className="tag">LAST 10</span></div>
      {activityError?<div className="activity-state"><span>{activityError}</span><button className="smallbutton" onClick={loadActivity}>Try again</button></div>:activityLoading?<div className="activity-state">Loading your activity...</div>:transactions.length===0?<div className="activity-state">No balance activity yet. Cash top-ups recorded by staff will appear here.</div>:<div className="tablewrap"><table><thead><tr><th>DATE</th><th>METHOD</th><th className="amount-cell">AMOUNT</th></tr></thead><tbody>{transactions.map((transaction)=><tr key={transaction.id}><td>{new Date(transaction.createdAt).toLocaleString('en-PH',{dateStyle:'medium',timeStyle:'short'})}</td><td>{transaction.paymentMethod}</td><td className="amount-cell transaction-amount">+{'\u20b1'}{transaction.amount.toLocaleString('en-PH',{minimumFractionDigits:2})}</td></tr>)}</tbody></table></div>}
    </section>}
    {isStaff&&<section className="panel"><div className="panelhead"><div><h3>Staff tools</h3><p>Cashier and admin account operations</p></div></div><div className="tools">
      <button onClick={()=>openView('register')}>+ Register a member <span>with initial cash deposit {'\u2192'}</span></button>
      <button onClick={()=>{openView('accounts');refreshMembers()}}>{'\u2659'} Browse accounts <span>record manual top-ups {'\u2192'}</span></button>
    </div></section>}
  </>;
}
