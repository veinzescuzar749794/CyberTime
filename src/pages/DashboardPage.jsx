import Brand from '../components/Brand.jsx';
import { ErrorMessage, SuccessMessage } from '../components/Feedback.jsx';
import OverviewPage from './OverviewPage.jsx';
import MemberRegistrationPage from './MemberRegistrationPage.jsx';
import MemberAccountsPage from './MemberAccountsPage.jsx';
import ProfileSecurityPage from './ProfileSecurityPage.jsx';
import OperationsPage from './OperationsPage.jsx';

export default function DashboardPage({ user, users, view, setView, error, setError, notice, setNotice, onCreateMember, onRefresh, onTopUp, onLogout, onSaveProfile, onChangePassword, onBalanceChange }) {
  const isStaff=['CASHIER','ADMIN'].includes(user.role);
  const title=view==='operations'?'Workstation operations':view==='register'?'Register a member':view==='accounts'?'Member accounts':view==='profile'?'Profile & Security':`Good day, ${user.username}`;
  return <div className="app"><aside className="sidebar"><Brand subtitle="CAFE MANAGEMENT"/><div className="sectionlabel">YOUR WORKSPACE</div><nav className="sidebar-nav" aria-label="Workspace">
    <button aria-current={view==='overview'?'page':undefined} className={view==='overview'?'nav active':'nav'} onClick={()=>setView('overview')}><span className="nav-index">01</span><span>Overview</span></button>
    <button aria-current={view==='profile'?'page':undefined} className={view==='profile'?'nav active':'nav'} onClick={()=>setView('profile')}><span className="nav-index">02</span><span>Profile & Security</span></button>
    {isStaff&&<><button aria-current={view==='operations'?'page':undefined} className={view==='operations'?'nav active':'nav'} onClick={()=>setView('operations')}><span className="nav-index">03</span><span>Workstations</span></button><button aria-current={view==='accounts'?'page':undefined} className={view==='accounts'?'nav active':'nav'} onClick={()=>setView('accounts')}><span className="nav-index">04</span><span>Member accounts</span></button><button aria-current={view==='register'?'page':undefined} className={view==='register'?'nav active':'nav'} onClick={()=>setView('register')}><span className="nav-index">05</span><span>Register member</span></button></>}
    </nav>
    <div className="sidebottom"><div className="avatar">{user.username[0].toUpperCase()}</div><div className="who"><b>{user.username}</b><span>{user.role}</span></div><button className="logout" onClick={onLogout} title="Sign out">{'\u21aa'}</button></div>
  </aside><main className="content"><header><div><div className="eyebrow">{user.role==='PATRON'?'MEMBER PORTAL':'STAFF CONSOLE'}</div><h1>{title}</h1></div><div className="pill"><i/> {user.role}</div></header>
    <ErrorMessage onClose={()=>setError('')}>{error}</ErrorMessage><SuccessMessage onClose={()=>setNotice('')}>{notice}</SuccessMessage>
    {view==='overview'&&<OverviewPage user={user} isStaff={isStaff} openView={setView} refreshMembers={onRefresh} onBalanceChange={onBalanceChange}/>}
    {view==='operations'&&isStaff&&<OperationsPage user={user} users={users} onRefreshMembers={onRefresh}/>}
    {view==='register'&&isStaff&&<MemberRegistrationPage onCreate={onCreateMember}/>}
    {view==='accounts'&&isStaff&&<MemberAccountsPage users={users} onRefresh={onRefresh} onTopUp={onTopUp}/>}
    {view==='profile'&&<ProfileSecurityPage user={user} onSaveProfile={onSaveProfile} onChangePassword={onChangePassword}/>}
  </main></div>;
}
