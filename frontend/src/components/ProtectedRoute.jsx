import React from 'react';
import { useAuth } from "../hooks/useAuth";
import { Navigate } from "react-router-dom";

export default function ProtectedRoute({ children, adminOnly = false, verified = false }) {
  const { isLoggedIn, user, loading } = useAuth();
  if (loading) return <p className="p-6">Loading account…</p>;
  if (!isLoggedIn) return <Navigate to="/login" />;
  if (adminOnly && user?.role !== "admin") return <Navigate to="/" />;
  if (verified && !user.accountVerified) return <Navigate to="/settings" replace />;
  return children;
}
