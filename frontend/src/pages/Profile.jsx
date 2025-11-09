import React, { useState } from 'react';

// Mock user data
const mockUser = {
  name: 'Alice Johnson',
  email: 'alice@example.com',
  city: 'New York',
  role: 'user'
};

export default function Profile() {
  const [user, setUser] = useState(mockUser);

  const handleChange = e => setUser(u => ({
    ...u,
    [e.target.name]: e.target.value,
  }));

  const handleSubmit = e => {
    e.preventDefault();
    // TODO: Submit to backend (save changes) later!
    alert('Profile updated (mock)!');
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <h1 className="text-2xl font-bold text-gray-700 mb-6">Your Profile</h1>
      <form className="bg-white p-8 rounded-xl shadow-lg space-y-4" onSubmit={handleSubmit}>
        <input name="name" value={user.name} onChange={handleChange}
          className="w-full border px-3 py-2 rounded" placeholder="Name" required />
        <input name="email" value={user.email} onChange={handleChange}
          className="w-full border px-3 py-2 rounded" type="email" disabled />
        <input name="city" value={user.city} onChange={handleChange}
          className="w-full border px-3 py-2 rounded" placeholder="City" />
        <button type="submit" className="w-full bg-blue-600 text-white font-bold py-2 rounded hover:bg-blue-700 mt-2">
          Save Changes
        </button>
      </form>
      <div className="text-right mt-4 text-xs text-gray-400">
        Role: <span className="font-bold">{user.role}</span>
      </div>
    </div>
  );
}
