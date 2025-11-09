import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { FiSearch, FiMenu, FiX, FiLogOut } from 'react-icons/fi';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState('');

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  // Handle search bar submit
  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (search.trim()) {
      navigate(`/books?search=${encodeURIComponent(search.trim())}`);
      setSearch('');
      setMenu(false); // close mobile menu if open
    }
  };

  return (
    <nav className="bg-white shadow-md sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
        <Link to="/" className="text-2xl font-bold text-blue-600">
          📚 BookLink
        </Link>

        {/* Desktop Search */}
        <form onSubmit={handleSearchSubmit} className="hidden md:flex flex-1 mx-8">
          <div className="flex w-full max-w-md bg-gray-100 rounded-lg px-4 py-2">
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search books..."
              className="bg-transparent flex-1 outline-none"
            />
            <button type="submit">
              <FiSearch className="text-gray-500" />
            </button>
          </div>
        </form>

        {/* Desktop Menu */}
        <div className="hidden md:flex gap-4 items-center">
          {user ? (
            <>
              <Link to="/books" className="text-gray-700 hover:text-blue-600">Browse</Link>
              <Link to="/add-book" className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700">
                List Book
              </Link>
              <Link to="/dashboard" className="text-gray-700 hover:text-blue-600">Dashboard</Link>
              <button
                onClick={handleLogout}
                className="flex items-center gap-2 text-gray-700 hover:text-red-600"
              >
                <FiLogOut /> Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="text-gray-700">Login</Link>
              <Link to="/register" className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700">
                Sign Up
              </Link>
            </>
          )}
        </div>

        {/* Mobile Menu Button */}
        <button
          onClick={() => setMenu(!menu)}
          className="md:hidden text-2xl"
        >
          {menu ? <FiX /> : <FiMenu />}
        </button>
      </div>

      {/* Mobile Menu Dropdown */}
      {menu && (
        <div className="md:hidden bg-gray-50 p-4 space-y-3">
          {/* Mobile Search */}
          <form onSubmit={handleSearchSubmit} className="flex mb-2">
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search books..."
              className="bg-gray-100 px-3 py-2 flex-1 rounded-l outline-none"
            />
            <button type="submit" className="bg-blue-600 px-4 py-2 text-white rounded-r">
              <FiSearch />
            </button>
          </form>
          {user ? (
            <>
              <Link to="/books" className="block text-gray-700">Browse Books</Link>
              <Link to="/add-book" className="block bg-blue-600 text-white px-3 py-2 rounded">List Book</Link>
              <Link to="/dashboard" className="block text-gray-700">Dashboard</Link>
              <button onClick={handleLogout} className="block w-full text-left text-red-600">Logout</button>
            </>
          ) : (
            <>
              <Link to="/login" className="block text-gray-700">Login</Link>
              <Link to="/register" className="block text-blue-600">Sign Up</Link>
            </>
          )}
        </div>
      )}
    </nav>
  );
}
