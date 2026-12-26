import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export default function Login() {
  const [form, setForm] = useState({ email: '', password: '' });
  const { login, loading, error, isLoggedIn } = useAuth();
  const navigate = useNavigate();

  const handleChange = e => setForm(f => ({
    ...f,
    [e.target.name]: e.target.value,
  }));

  const handleSubmit = async e => {
    e.preventDefault();
    await login(form.email, form.password);
    // Do NOT navigate here -- instead, useEffect below handles navigation after login is complete!
  };

  // Redirect after successful login
  useEffect(() => {
    if (isLoggedIn) {
      navigate('/'); // Or your preferred route (e.g., '/')
    }
  }, [isLoggedIn, navigate]);

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <h1 className="text-2xl font-bold text-gray-700 mb-6">Sign In</h1>
      {import.meta.env.MODE === 'demo' && <section className="panel">
        <p>Choose a demo reader to fill the sign-in form.</p>
        <div className="actions mt-4">{['Mira', 'Ravi'].map(name =>
          <button key={name} className="btn outline" onClick={() => setForm({
            email: name.toLowerCase() + '@example.com', password: 'Books-Demo-42'
          })}>{name}</button>)}</div>
      </section>}
      <form className="bg-white p-8 rounded-xl shadow-lg space-y-4" onSubmit={handleSubmit}>
        <input
          name="email"
          value={form.email}
          onChange={handleChange}
          className="w-full border px-3 py-2 rounded"
          type="email"
          placeholder="Email"
          required
        />
        <input
          name="password"
          value={form.password}
          onChange={handleChange}
          className="w-full border px-3 py-2 rounded"
          type="password"
          placeholder="Password"
          required
        />
        <button
          type="submit"
          className="w-full bg-blue-600 text-white font-bold py-2 rounded hover:bg-blue-700 mt-2"
          disabled={loading}
        >
          {loading ? 'Signing In...' : 'Sign In'}
        </button>
        {error && <div className="text-red-600 mt-2 text-center">{error}</div>}
      </form>
      <Link to="/forgot" className="block mt-4 text-blue-700 text-center">Forgot password?</Link>
      <p className="mt-6 text-center text-sm text-gray-500">
        Don't have an account? 
        <Link to="/register" className="underline text-blue-600">Register</Link>
      </p>
    </div>
  );
}
