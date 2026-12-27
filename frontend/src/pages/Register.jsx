import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export default function Register() {
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '', city: '' });
  const { register, loading, error, isLoggedIn } = useAuth();
  const navigate = useNavigate();

  const handleChange = e => setForm(f => ({
    ...f,
    [e.target.name]: e.target.value,
  }));

  const handleSubmit = async e => {
    e.preventDefault();
    await register(form); // calls backend!
  };

  // Redirect to settings after successful registration
  useEffect(() => {
    if (isLoggedIn) {
      navigate('/settings');
    }
  }, [isLoggedIn, navigate]);

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <h1 className="text-2xl font-bold text-gray-700 mb-6">Register</h1>
      {location.hostname === 'booklink-70w9.onrender.com' && <p className="mb-4">Preview registration · Only the Resend account owner’s email can receive verification links. Other readers can browse without registering.</p>}
      <form className="bg-white p-8 rounded-xl shadow-lg space-y-4" onSubmit={handleSubmit}>
        <input name="name" value={form.name} onChange={handleChange}
          className="w-full border px-3 py-2 rounded" placeholder="Name" required />
        <input name="email" value={form.email} onChange={handleChange}
          className="w-full border px-3 py-2 rounded" type="email"
          placeholder="Email" required />
        <input name="password" value={form.password} onChange={handleChange}
          className="w-full border px-3 py-2 rounded" type="password"
          placeholder="Password (10+ characters)" minLength={10} required />
        <input name="confirmPassword" value={form.confirmPassword} onChange={handleChange}
          className="w-full border px-3 py-2 rounded" type="password" placeholder="Confirm password" required />
        <input name="city" value={form.city} onChange={handleChange}
          className="w-full border px-3 py-2 rounded" placeholder="City" required />
        <button type="submit" className="w-full bg-blue-600 text-white font-bold py-2 rounded hover:bg-blue-700 mt-2" disabled={loading}>
          {loading ? 'Registering...' : 'Register'}
        </button>
        {error && <div className="text-red-600 mt-2 text-center">{error}</div>}
      </form>
      <p className="mt-6 text-center text-sm text-gray-500">
        Already have an account? <Link to="/login" className="underline text-blue-600">Sign In</Link>
      </p>
    </div>
  );
}
