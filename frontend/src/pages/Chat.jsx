import React, { useState } from 'react';

// Mock message data
const mockMessages = [
  { id: 1, sender: "You", message: "Hi, is the book still available?" },
  { id: 2, sender: "Alice", message: "Yes, it's available!" },
];

export default function Chat() {
  const [messages, setMessages] = useState(mockMessages);
  const [input, setInput] = useState('');

  const sendMessage = e => {
    e.preventDefault();
    if (input.trim() === '') return;
    setMessages([...messages, { id: Date.now(), sender: "You", message: input }]);
    setInput('');
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-10 flex flex-col h-[70vh]">
      <h1 className="text-2xl font-bold text-gray-800 mb-6">Chat</h1>
      <div className="flex-1 bg-white rounded-lg shadow p-4 overflow-y-auto mb-4">
        {messages.map(msg => (
          <div key={msg.id} className={`mb-3 flex ${msg.sender === "You" ? 'justify-end' : 'justify-start'}`}>
            <span className={`inline-block px-3 py-1 rounded ${msg.sender === "You" ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}>
              <span className="font-medium mr-1">{msg.sender}:</span> {msg.message}
            </span>
          </div>
        ))}
      </div>
      <form onSubmit={sendMessage} className="flex gap-2">
        <input value={input} onChange={e => setInput(e.target.value)}
          className="flex-1 border px-3 py-2 rounded"
          placeholder="Type a message…" autoFocus />
        <button type="submit"
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 font-bold">Send</button>
      </form>
    </div>
  );
}
