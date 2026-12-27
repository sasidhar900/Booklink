import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { API_URL, chatAPI, practiceReader } from '../services/api';

export const Inbox = createContext(null);
export const useInbox = () => useContext(Inbox);

export function useSocket(userId) {
  const [data, set] = useState(null);
  const [revision, change] = useState(0);
  const [error, fail] = useState(false);
  useEffect(() => {
    if (!userId) return;
    let serial = 0;
    async function refresh() {
      const ticket = ++serial;
      try {
        const response = await chatAPI.list();
        if (ticket === serial) {
          set({ ...response.data, userId });
          fail(false);
        }
      } catch { if (ticket === serial) fail(true); }
    }
    const socket = io(new URL(API_URL, location.href).origin, { withCredentials: true, auth: { demo: practiceReader } });
    socket.on('connect', refresh);
    socket.on('chat:update', refresh);
    window.addEventListener('focus', refresh);
    const timer = setInterval(() => {
      if (!socket.connected) socket.connect();
      refresh();
    }, 30000);
    refresh();
    return () => {
      ++serial;
      socket.disconnect();
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [userId, revision]);
  return { ...(data?.userId === userId ? data : {}), error, retry: () => change(n => n + 1) };
}
