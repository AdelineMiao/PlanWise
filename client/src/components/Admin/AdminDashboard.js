import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../../Services/openAIservice';
import './AdminDashboard.css';

const num = value => Number(value || 0).toLocaleString();
const stamp = value => value ? new Date(value).toLocaleString() : '—';
const day = value => value ? String(value).slice(0, 10) : '—';
const money = (minor, currency) => {
  if (minor === null || minor === undefined || !currency) return '—';
  try {
    const fmt = new Intl.NumberFormat(undefined, { style: 'currency', currency: currency.toUpperCase() });
    return fmt.format(Number(minor) / Math.pow(10, fmt.resolvedOptions().maximumFractionDigits));
  } catch { return String(minor) + ' ' + String(currency).toUpperCase() + ' (minor units)'; }
};
const formatError = error => error?.response?.data?.error || error?.message || 'Could not fetch data.';
const PLAN_LABELS = { basic: 'Basic', premium: 'Premium', lifetime: 'Lifetime' };
const NAV = [
  { id:'overview', label:'Overview' },
  { id:'users', label:'Users' },
  { id:'payments', label:'Payments' },
  { id:'ai', label:'AI Usage' },
];

function Badge({ value }) {
  const normalized = String(value || 'unknown').toLowerCase();
  const tone = ['paid','succeeded','active','verified','lifetime'].includes(normalized) ? 'success'
    : ['premium','partially_refunded','open','processing','draft'].includes(normalized) ? 'warning'
    : ['refunded','disputed','failed','canceled','uncollectible','void','requires_payment_method','unverified'].includes(normalized) ? 'muted' : 'neutral';
  return <span className={'pw-admin-badge '+tone}>{PLAN_LABELS[normalized] || normalized.replaceAll('_',' ')}</span>;
}
function Metric({ title, value, note }) {
  return <article className="pw-admin-metric">
    <div className="pw-admin-metric-title">{title}</div>
    <div className="pw-admin-metric-value">{num(value)}</div>
    <div className="pw-admin-metric-note">{note}</div>
  </article>;
}
function BarChart({ daily, metric, label, color }) {
  const data = daily || [];
  const max = Math.max(1, ...data.map(item => Number(item[metric] || 0)));
  const total = data.reduce((sum, item) => sum + Number(item[metric] || 0), 0);
  return <section className="pw-admin-panel">
    <div className="pw-admin-panel-heading">
      <div><h3>{label}</h3><p>Daily totals · UTC</p></div>
      <span className="pw-admin-chart-total">{num(total)} <small>{metric==='active_users'?'user-days':metric==='ai_requests'?'requests':'signups'}</small></span>
    </div>
    <div className="pw-admin-chart" role="img" aria-label={label + ': ' + data.map(d => day(d.day)+' '+num(d[metric])).join(', ')}>
      {data.map((item, i) => <div className="pw-admin-bar-column" key={item.day}>
        <div className="pw-admin-bar-slot">
          <div className={'pw-admin-bar '+color} style={{height:Math.max(0.5,Number(item[metric]||0)/max*100)+'%'}} title={day(item.day)+': '+num(item[metric])}>
          </div>
        </div>
        <div className="pw-admin-bar-label">{data.length<=7 || i%5===0 || i===data.length-1 ? day(item.day).slice(5) : ' '}</div>
      </div>)}
    </div>
    <details className="pw-admin-chart-detail"><summary>View daily values</summary>
      <div className="pw-admin-mini-values">{data.map(d=><span key={d.day}>{day(d.day)} <strong>{num(d[metric])}</strong></span>)}</div>
    </details>
  </section>;
}
function Empty({ text }) { return <div className="pw-admin-empty">{text}</div>; }
function Loading({ text='Loading data…' }) { return <div className="pw-admin-empty" role="status">{text}</div>; }
function ErrorBanner({ message }) { return message ? <div className="pw-admin-error" role="alert">{message}</div> : null; }
function Pagination({ page, size, total, onChange }) {
  const pages=Math.max(1,Math.ceil(Number(total || 0)/Number(size || 1)));
  return <div className="pw-admin-pagination">
    <span>{num(total)} records · Page {page} of {pages}</span>
    <div><button disabled={page<=1} onClick={()=>onChange(page-1)}>Previous</button>
      <button disabled={page>=pages} onClick={()=>onChange(page+1)}>Next</button></div>
  </div>;
}
function Overview({ data, range, setRange }) {
  const u=data.users||{}, a=data.activity||{}, ai=data.ai||{};
  const total=Number(u.total_users||0), paid=Number(u.premium||0)+Number(u.lifetime||0);
  const daily=(data.daily||[]).slice(-range);
  return <>
    <div className="pw-admin-section-intro">
      <div><h2>Overview</h2><p>Account growth, product activity and verified membership.</p></div>
      <div className="pw-admin-segment"><button className={range===7?'selected':''} onClick={()=>setRange(7)}>7 days</button><button className={range===30?'selected':''} onClick={()=>setRange(30)}>30 days</button></div>
    </div>
    <div className="pw-admin-metrics">
      <Metric title="Registered users" value={total} note={num(u.verified_users)+' email verified'}/>
      <Metric title="Daily active users" value={a.dau} note="Distinct active accounts today"/>
      <Metric title="7-day active users" value={a.wau} note="Distinct accounts · last 7 days"/>
      <Metric title="30-day active users" value={a.mau} note="Distinct accounts · last 30 days"/>
      <Metric title="Active paid members" value={paid} note={(total?((paid/total)*100).toFixed(1):'0.0')+'% of registered accounts'}/>
      <Metric title="AI requests today" value={ai.ai_today} note={num(ai.ai_7d)+' in the last 7 days'}/>
    </div>
    <div className="pw-admin-charts">
      <BarChart daily={daily} metric="active_users" label="Active users" color="purple"/>
      <BarChart daily={daily} metric="ai_requests" label="AI requests" color="teal"/>
      <BarChart daily={daily} metric="signups" label="New registrations" color="blue"/>
      <section className="pw-admin-panel">
        <div className="pw-admin-panel-heading"><div><h3>Membership distribution</h3><p>Verified entitlements · current billing mode</p></div></div>
        <div className="pw-admin-plan-track">
          {['basic','premium','lifetime'].map(plan=><div key={plan} className={'pw-admin-plan-'+plan} style={{width:(total?Number(u[plan]||0)/total*100:0)+'%'}}/>)}
        </div>
        <div className="pw-admin-plan-list">{['basic','premium','lifetime'].map(plan=><div key={plan}><span className={'pw-admin-plan-dot pw-admin-plan-'+plan}/><span>{PLAN_LABELS[plan]}</span><strong>{num(u[plan])}</strong><span>{total?Math.round(Number(u[plan]||0)/total*100):0}%</span></div>)}</div>
        <p className="pw-admin-note">New users today: {num(u.new_today)} · Last 7 days: {num(u.new_7d)}.</p>
      </section>
    </div>
    <p className="pw-admin-note">Active user = distinct account opening the authenticated app, or consuming an AI-request quota on that UTC date. App-open tracking begins {data.activity_tracking_since ? day(data.activity_tracking_since) : 'when the activity migration is first used'}; earlier AI request history is included.</p>
  </>;
}
function UsersPanel({ aiMode=false, refreshKey }) {
  const [input,setInput]=useState('');
  const [query,setQuery]=useState('');
  const [plan,setPlan]=useState('all');
  const [sort,setSort]=useState(aiMode?'ai':'newest');
  const [page,setPage]=useState(1);
  const [data,setData]=useState(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  useEffect(()=>{
    let active=true; setLoading(true); setError('');
    api.adminUsers({q:query,plan,sort,page,page_size:25})
      .then(result=>{if(active)setData(result);})
      .catch(err=>{if(active){setError(formatError(err));setData(null);}})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[query,plan,sort,page,refreshKey]);
  const doSearch=e=>{e.preventDefault();setPage(1);setQuery(input.trim());};
  return <section className="pw-admin-panel">
    <div className="pw-admin-panel-heading"><div><h3>{aiMode?'AI usage by user':'User directory'}</h3><p>{aiMode?'AI quota counted by account and UTC date':'Read-only identity, membership and activity metadata'}</p></div></div>
    <form className="pw-admin-toolbar" onSubmit={doSearch}>
      <label className="pw-admin-search">Search
        <input placeholder="Email, name or user ID" value={input} onChange={e=>setInput(e.target.value)} maxLength={120}/>
      </label>
      <button type="submit" className="pw-admin-button">Search</button>
      <label>Membership<select value={plan} onChange={e=>{setPlan(e.target.value);setPage(1);}}>
        <option value="all">All plans</option><option value="basic">Basic</option><option value="premium">Premium</option><option value="lifetime">Lifetime</option>
      </select></label>
      <label>Sort by<select value={sort} onChange={e=>{setSort(e.target.value);setPage(1);}}>
        <option value="newest">Newest registration</option><option value="active">Last active</option><option value="ai">AI use · 30 days</option>
      </select></label>
    </form>
    <ErrorBanner message={error}/>
    {loading?<Loading/>:!data?null:data.users?.length===0?<Empty text="No matching users."/>:<div className="pw-admin-table-wrap"><table className="pw-admin-table">
      <thead><tr><th>User</th><th>User ID</th><th>Membership</th>{!aiMode&&<><th>Verified</th><th>Registered</th><th>Last login</th></>}<th>Last active (UTC)</th><th>AI today</th><th>AI 7d</th><th>AI 30d</th>{aiMode&&<th>Total AI</th>}</tr></thead>
      <tbody>{data.users.map(user=><tr key={user.user_id}>
        <td><strong>{user.email||'No email'}</strong><small>{[user.first_name,user.last_name].filter(Boolean).join(' ')||'—'}</small></td>
        <td className="pw-admin-uid"><code>{user.user_id}</code><button type="button" title="Copy user ID" onClick={()=>navigator.clipboard?.writeText(user.user_id).catch(()=>{})}>Copy</button></td>
        <td><Badge value={user.membership}/></td>
        {!aiMode&&<><td><Badge value={user.email_verified?'verified':'unverified'}/></td><td>{stamp(user.created_at)}</td><td>{stamp(user.last_sign_in_at)}</td></>}
        <td>{day(user.last_active_day)}</td><td>{num(user.ai_today)}</td><td>{num(user.ai_7d)}</td><td>{num(user.ai_30d)}</td>{aiMode&&<td>{num(user.ai_total)}</td>}
      </tr>)}</tbody>
    </table></div>}
    {data&&!loading&&<Pagination page={data.page} size={data.page_size} total={data.total} onChange={setPage}/>}
  </section>;
}
function PaymentsPanel({ refreshKey }) {
  const [page,setPage]=useState(1);
  const [data,setData]=useState(null);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState('');
  useEffect(()=>{
    let active=true;setBusy(true);setError('');
    api.adminPayments(page)
      .then(result=>{if(active)setData(result);})
      .catch(err=>{if(active){setError(formatError(err));setData(null);}})
      .finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[page,refreshKey]);
  return <section className="pw-admin-panel">
    <div className="pw-admin-panel-heading"><div><h3>Payment records</h3><p>Stripe payments and subscription invoices linked to PlanWise cloud accounts.</p></div>
      {data&&<a className="pw-admin-button secondary" href={'https://dashboard.stripe.com/'+(data.test_mode?'test/':'')+'payments'} target="_blank" rel="noreferrer">Stripe ↗</a>}
    </div>
    <ErrorBanner message={error}/>
    {busy?<Loading text="Retrieving payment records from Stripe…"/>:data&&<>
      {data.test_mode&&<div className="pw-admin-callout">Test mode — these transactions do not represent real revenue.</div>}
      {data.unavailable_sources>0&&<div className="pw-admin-callout">{data.unavailable_sources} billing source(s) could not be read from Stripe. No values were fabricated.</div>}
      {data.older_invoice_sources>0&&<div className="pw-admin-callout">Some subscriptions have more than 20 invoices. Open Stripe for their full invoice history.</div>}
      {data.rows.length===0?<Empty text="No payment records found on this page."/>:<div className="pw-admin-table-wrap"><table className="pw-admin-table"><thead><tr>
        <th>Customer</th><th>Created</th><th>Plan</th><th>Amount paid</th><th>Refunded</th><th>Status</th><th>Stripe record</th>
      </tr></thead><tbody>{data.rows.map(row=><tr key={row.id}>
        <td><strong>{row.email||'No email'}</strong><small title={row.user_id}>{row.user_id}</small></td>
        <td>{stamp(row.created_at)}</td><td><Badge value={row.plan}/></td>
        <td><strong>{money(row.amount_paid,row.currency)}</strong>{row.amount_due!==row.amount_paid&&<small>Amount due: {money(row.amount_due,row.currency)}</small>}</td>
        <td>{money(row.amount_refunded,row.currency)}</td><td><Badge value={row.status}/></td>
        <td><a className="pw-admin-stripe-link" target="_blank" rel="noreferrer" href={'https://dashboard.stripe.com/'+(data.test_mode?'test/':'')+(row.record_type==='invoice'?'invoices/':'payments/')+encodeURIComponent(row.id)}>{row.id} ↗</a></td>
      </tr>)}</tbody></table></div>}
      <Pagination page={data.page} size={data.page_size} total={data.total_sources} onChange={setPage}/>
      <p className="pw-admin-note">Pagination is by billing source (one-time payment or subscription), not invoice count. Only cloud-linked billing sources are included; abandoned checkouts and older browser-demo purchases are not imported. Subscription refund details and complete billing history are available directly in Stripe.</p>
    </>}
  </section>;
}

export default function AdminDashboard({ user, logoutUser }) {
  const [tab,setTab]=useState('overview');
  const [range,setRange]=useState(30);
  const [data,setData]=useState(null);
  const [error,setError]=useState('');
  const [denied,setDenied]=useState(false);
  const [busy,setBusy]=useState(true);
  const [refreshKey,setRefreshKey]=useState(0);
  const [lastFetched,setLastFetched]=useState('');
  const navigate=useNavigate();
  const reload=useCallback(()=>{
    setRefreshKey(value=>value+1);
  },[]);
  useEffect(()=>{
    let active=true;setBusy(true);setError('');
    api.adminOverview()
      .then(result=>{if(active){setData(result);setDenied(false);setLastFetched(new Date().toISOString());}})
      .catch(err=>{if(active){
        setData(null);setDenied(err?.response?.status===403);setError(formatError(err));
      }})
      .finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[refreshKey,user.id]);
  const logout=async()=>{try{await logoutUser();navigate('/');}catch{setError('Could not sign out. Please try again.');}};
  return <div className="pw-admin">
    <header className="pw-admin-top">
      <Link to="/" className="pw-admin-brand" aria-label="PlanWise home"><span className="pw-admin-logo">P</span><div><strong>PlanWise</strong><small>Owner console</small></div></Link>
      <div className="pw-admin-top-actions">{data&&<span className={'pw-admin-mode '+(data.test_mode?'test':'live')}>{data.test_mode?'TEST MODE':'LIVE MODE'}</span>}
        <span className="pw-admin-owner">{user.email}</span><Link to="/smart-event-entry">Back to PlanWise</Link><button onClick={logout}>Sign out</button></div>
    </header>
    <main className="pw-admin-main">
      <div className="pw-admin-titlebar"><div><p>PlanWise administration</p><h1>Admin Dashboard</h1></div><div className="pw-admin-refresh">
        {lastFetched&&<span>Updated {stamp(lastFetched)}</span>}<button className="pw-admin-button" onClick={reload} disabled={busy}>{busy?'Refreshing…':'Refresh data'}</button>
      </div></div>
      {denied?<section className="pw-admin-panel"><h2>Access restricted</h2><p>This account is not authorized to open the owner dashboard.</p><Link to="/smart-event-entry">Return to PlanWise</Link></section>
        :!data?<><ErrorBanner message={error}/>{busy&&<Loading text="Verifying owner access and loading data…"/>}</>
        :<>
          <nav className="pw-admin-nav" aria-label="Admin navigation">{NAV.map(n=><button type="button" key={n.id} className={tab===n.id?'active':''} onClick={()=>setTab(n.id)}>{n.label}</button>)}</nav>
          <ErrorBanner message={error}/>
          {tab==='overview'&&<Overview data={data} range={range} setRange={setRange}/>}
          {tab==='users'&&<UsersPanel key="users" refreshKey={refreshKey}/>}
          {tab==='payments'&&<PaymentsPanel refreshKey={refreshKey}/>}
          {tab==='ai'&&<><div className="pw-admin-metrics ai">
            <Metric title="Requests today" value={data.ai?.ai_today} note="UTC · quota-counted requests"/>
            <Metric title="Last 7 days" value={data.ai?.ai_7d} note="UTC · inclusive of today"/>
            <Metric title="Last 30 days" value={data.ai?.ai_30d} note="UTC · inclusive of today"/>
            <Metric title="Lifetime requests" value={data.ai?.ai_all} note="All usage records"/>
          </div><BarChart daily={data.daily} metric="ai_requests" label="AI request volume" color="teal"/><div className="pw-admin-spacer"/><UsersPanel key="ai" aiMode refreshKey={refreshKey}/><p className="pw-admin-note">Requests are counted when the server grants an AI quota, including fallback or failed model responses. This is not a token or cost report.</p></>}
        </>}
    </main>
  </div>;
}
