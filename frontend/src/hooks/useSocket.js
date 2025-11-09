// src/hooks/useSocket.js
import { useEffect, useRef } from "react";
// Uncomment this when backend integration begins:
// import { io } from "socket.io-client";

// Example: Replace with your real backend later!
// const SOCKET_URL = "http://localhost:4000";

export function useSocket(onMessage) {
  // Use a ref to hold socket instance
  const socketRef = useRef(null);

  useEffect(() => {
    // MOCK: Replace below with actual socket connection when backend is ready!
    // socketRef.current = io(SOCKET_URL);

    // For demo/mock: set up a polling interval instead
    const interval = setInterval(() => {
      // Simulate receiving a message
      onMessage && onMessage({ sender: "Alice", message: "This is a demo chat message." });
    }, 7000); // Every 7 seconds

    // Uncomment for real socket.io setup!
    /*
    socketRef.current.on("message", (data) => {
      if (onMessage) onMessage(data);
    });
    */

    return () => {
      clearInterval(interval);
      // Uncomment when using socket.io:
      // socketRef.current?.disconnect();
    };
  }, [onMessage]);

  // Sending a message
  function sendMessage(message) {
    // For mock/demo, do nothing or pass to callback
    // For backend: socketRef.current.emit("message", { message });
  }

  // Return sendMessage function for components to use
  return { sendMessage };
}
