// src/hooks/useUser.js
import { useState, useEffect } from "react";

// Demo user for mock; use API later
const MOCK_USER = {
  id: "u1",
  name: 'Alice Johnson',
  email: 'alice@example.com',
  city: 'New York',
  role: 'user'
};

export function useUser(userId) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Later: fetch user from backend GET `/api/users/:userId`
    setLoading(true);
    setTimeout(() => {
      setUser(MOCK_USER); // Demo
      setLoading(false);
    }, 300);
  }, [userId]);

  return { user, loading };
}
