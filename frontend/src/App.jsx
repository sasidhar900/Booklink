import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import BrowseBooks from './pages/BrowseBooks';
import BookDetails from './pages/BookDetails';
import AddBook from './pages/AddBook';
import EditBook from './pages/EditBook';
import ExchangeRequest from './pages/ExchangeRequest';
import Dashboard from './pages/Dashboard';
import ProtectedRoute from './components/ProtectedRoute';
import AccountLink from './pages/AccountLink';
import Profile from './pages/Profile';
import AdminPanel from './pages/AdminPanel';

import { practiceReader } from './services/api';
import Chat from './pages/Chat';
import { useAuth } from './hooks/useAuth';
import { Inbox, useSocket } from './hooks/useSocket';

function Messages({ children }) {
  const { user } = useAuth();
  const inbox = useSocket(user?.accountVerified ? user.id : null);
  return <Inbox.Provider value={inbox}>{children}</Inbox.Provider>;
}

function App() {
  return (
    <AuthProvider>
      <Messages><BrowserRouter>
        {import.meta.env.MODE === 'demo' && <div className="text-center bg-amber-100 p-2">Local demo · Fictional listings and readers · Changes reset on restart</div>}
        {practiceReader && <div className="text-center bg-amber-100 p-2">Ravi · Private demo reader · <button className="underline" onClick={() => {
          sessionStorage.removeItem('practiceReader');
          location.assign('/dashboard');
        }}>Return to my profile</button></div>}
        <Navbar />
        <Routes>
          <Route path="/" element={<Home />} />
          {['verify', 'forgot', 'reset'].map(action =>
            <Route key={action} path={'/' + action} element={<AccountLink key={action} action={action} />} />)}
          <Route path="/settings" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/books" element={<BrowseBooks />} />
          <Route path="/books/:id" element={<BookDetails />} />
          <Route path="/books/:id/edit" element={<ProtectedRoute verified><EditBook key="edit"/></ProtectedRoute>} />
          <Route path="/exchange/:id" element={<ProtectedRoute verified><ExchangeRequest /></ProtectedRoute>} />
          <Route path="/add-book" element={<ProtectedRoute verified><AddBook key="new"/></ProtectedRoute>} />
          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/chat/:id?" element={<ProtectedRoute verified><Chat /></ProtectedRoute>} />
          <Route path="/profile/:userId" element={<Navigate to="/settings" replace />} />
          <Route path="/admin" element={<ProtectedRoute adminOnly verified><AdminPanel /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </BrowserRouter></Messages>
    </AuthProvider>
  );
}

export default App;
