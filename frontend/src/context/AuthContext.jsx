import React, { createContext, useContext, useEffect, useState } from 'react';
import api, { authAPI } from '../services/api';

export const AuthContext = createContext();
export const useAuthContext = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    localStorage.removeItem('token');
    const clear = () => setUser(null);
    window.addEventListener('session-ended', clear);
    authAPI.getProfile()
      .then(({ data }) => { if (active) setUser(data.user); })
      .catch(() => { if (active) clear(); })
      .finally(() => { if (active) setLoading(false); });
    return () => {
      active = false;
      window.removeEventListener('session-ended', clear);
    };
  }, []);

  async function signIn(action, fields) {
    setLoading(true);
    setError('');
    try {
      const { data } = await action(fields);
      setUser(data.user);
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to connect. Please retry.');
    } finally { setLoading(false); }
  }
  async function logout(all = false) {
    await api.post(all ? '/auth/logout-all' : '/auth/logout');
    setUser(null);
    if (sessionStorage.getItem('practiceReader')) {
      sessionStorage.removeItem('practiceReader');
      location.assign('/login');
    }
  }
  async function editProfile(fields) {
    const { data } = await api.patch('/auth/me', fields);
    setUser(data.user);
  }
  return (
    <AuthContext.Provider value={{
      user, async saveBook(id, saved) {
        const { data } = await api.put('/books/' + id + '/save', { saved });
        setUser(current => current && ({ ...current, wishlist: data.wishlist }));
      }, isLoggedIn: !!user, loading, error, logout, editProfile,
      login: (email, password) => signIn(authAPI.login, { email, password }),
      register: fields => signIn(authAPI.register, fields)
    }}>
      {children}
    </AuthContext.Provider>
  );
}
