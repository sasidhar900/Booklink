import React, { createContext, useState, useContext, useEffect } from "react";
import { authAPI } from "../services/api";

export const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // On mount: fetch user profile if JWT exists
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      setLoading(true);
      authAPI.getProfile()
        .then(res => {
          // Always create user._id for compatibility with backend and dashboard
          const u = res.data.user;
          if (u && !u._id && u.id) u._id = u.id;
          setUser(u);
          setIsLoggedIn(true);
        })
        .catch(() => {
          setUser(null);
          setIsLoggedIn(false);
        })
        .finally(() => setLoading(false));
    }
  }, []);

  async function register(formData) {
    setLoading(true);
    setError(null);
    try {
      const res = await authAPI.register(formData);
      const u = res.data.user;
      // Make sure to set _id for compatibility
      if (u && !u._id && u.id) u._id = u.id;
      setUser(u);
      setIsLoggedIn(true);
      localStorage.setItem('token', res.data.token);
    } catch (err) {
      setError(err.response?.data?.error || "Registration failed");
    }
    setLoading(false);
  }

  async function login(email, password) {
    setLoading(true);
    setError(null);
    try {
      const res = await authAPI.login({ email, password });
      const u = res.data.user;
      if (u && !u._id && u.id) u._id = u.id;
      setUser(u);
      setIsLoggedIn(true);
      localStorage.setItem('token', res.data.token);
    } catch (err) {
      setError(err.response?.data?.error || "Login failed");
    }
    setLoading(false);
  }

  function logout() {
    setUser(null);
    setIsLoggedIn(false);
    localStorage.removeItem('token');
  }

  async function editProfile(newData) {
    setUser((user) => ({ ...user, ...newData }));
    // You can add a PATCH API call for persistent storage here
  }

  return (
    <AuthContext.Provider value={{
      user,
      isLoggedIn,
      loading,
      error,
      login,
      logout,
      register,
      editProfile
    }}>
      {children}
    </AuthContext.Provider>
  );
}

// Custom hook for easy access
export function useAuthContext() {
  return useContext(AuthContext);
}
