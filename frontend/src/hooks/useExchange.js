// src/hooks/useExchanges.js
import { useState, useEffect } from "react";
import { exchangeAPI } from "../services/api";

// usage: useExchanges(userId, 'incoming') or useExchanges(userId, 'outgoing')
export function useExchanges(userId, mode = 'incoming') {
  const [exchanges, setExchanges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!userId) return;
    let mounted = true;
    setLoading(true);
    setError(null);

    async function fetchExchanges() {
      try {
        let res;
        if (mode === 'incoming') {
          res = await exchangeAPI.getIncoming(userId);
        } else {
          res = await exchangeAPI.getOutgoing(userId);
        }
        if (mounted) {
          setExchanges(res.data.requests || []);
        }
      } catch (err) {
        if (mounted) setError('Failed to load exchanges');
      }
      if (mounted) setLoading(false);
    }

    fetchExchanges();
    return () => { mounted = false; };
  }, [userId, mode]);

  return { exchanges, loading, error };
}
