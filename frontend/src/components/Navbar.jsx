import { useInbox } from '../hooks/useSocket';
import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { FiBookOpen, FiPlus, FiHeart, FiMenu, FiX, FiLogOut } from 'react-icons/fi';
import { useAuth } from '../hooks/useAuth';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { threads } = useInbox();
  const count = threads?.reduce((n, t) => n + t.unread + Number(t.status === 'pending' && t.recipient?._id === user?.id), 0);
  const [open, toggle] = useState(false);
  const navigate = useNavigate();
  async function leave() {
    try { await logout(); navigate('/'); }
    catch { alert('Could not sign out. Try again.'); }
  }
  return <header className="mast">
    <nav className="wrap">
      <Link className="brand" to="/" onClick={() => toggle(false)}><FiBookOpen/>BookLink</Link>
      <div className={'links ' + (open ? 'expanded' : '')} onClick={() => toggle(false)}>
        <NavLink to="/books">Browse books</NavLink>
        {user ? <>
          <Link to="/books?saved=true"><FiHeart/> Saved</Link>
          <NavLink to="/dashboard">Dashboard</NavLink>
          {user.accountVerified && <NavLink to="/chat" aria-live="polite">Messages{count > 0 ? " (" + count + ")" : ""}</NavLink>}
          <NavLink to="/settings">Settings</NavLink>
          <button onClick={leave}><FiLogOut/> Sign out</button>
        </> : <Link to="/login">Sign in</Link>}
      </div>
      <Link to="/add-book" className="btn" onClick={() => toggle(false)}><FiPlus/> List a book</Link>
      <button className="menu" aria-expanded={open} aria-label="Menu" onClick={() => toggle(!open)}>{open ? <FiX/> : <FiMenu/>}</button>
    </nav>
  </header>;
}
