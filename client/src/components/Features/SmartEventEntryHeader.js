import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import './CalendarWorkspace.css';
import { isIOS } from '../../Services/mobilePlatform';

function SmartEventEntryHeader({ user, logoutUser, membership, currentFeature, onFeatureChange, isAdmin }) {
  const navigate = useNavigate();
  const handleLogout = async () => {
    try { await logoutUser(); navigate('/'); }
    catch { window.alert('Could not sign out. Please try again.'); }
  };
  const features = [
    { id:'calendar', name:'Calendar' },
    { id:'journal', name:'Daily Journal' },
    { id:'today', name:'Today Plan', premium:true },
  ];
  const name=[user?.firstName,user?.lastName].filter(Boolean).join(' ') || user?.email || 'Account';
  return <header className="pwc-header">
    <Link to="/" className="pwc-brand" aria-label="PlanWise home"><span className="pwc-brand-mark" aria-hidden="true">P</span><span>PlanWise</span></Link>
    <nav className="pwc-header-nav" aria-label="PlanWise sections">{features.map(feature=>{
      const locked=feature.premium&&membership==='basic';
      return <button type="button" key={feature.id} className={currentFeature===feature.id?'active':''}
        aria-current={currentFeature===feature.id?'page':undefined} onClick={()=>onFeatureChange(feature.id)} disabled={locked} title={locked?'Premium or Lifetime membership required':undefined}>
        {feature.name}{locked&&<span aria-label="Locked"> 🔒</span>}
      </button>;
    })}<a className="pwc-header-nav-link" href="/changelog" target="_blank" rel="noopener noreferrer" title="Open changelog in a new tab">Changelog</a></nav>
    <div className="pwc-header-actions">
      {!isIOS()&&membership==='basic'&&<button type="button" onClick={()=>navigate('/membership')} className="pwc-head-action upgrade">Upgrade</button>}
      <span className="pwc-member">{membership}</span>
      <div className="pwc-profile" title={name}><span className="pwc-profile-avatar">{name.charAt(0).toUpperCase()}</span><span className="pwc-profile-name">{name}</span></div>
      {isAdmin&&<button type="button" onClick={()=>navigate('/admin')} className="pwc-head-action upgrade">Admin</button>}
      <button type="button" className="pwc-head-action" onClick={handleLogout}>Log out</button>
    </div>
  </header>;
}
export default SmartEventEntryHeader;
