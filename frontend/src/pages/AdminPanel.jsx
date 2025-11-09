import React from 'react';

// Mock data
const users = [
  { id: 1, name: 'User A', email: 'usera@example.com', role: 'user' },
  { id: 2, name: 'Admin B', email: 'adminb@example.com', role: 'admin' },
];
const books = [
  { id: '1', title: 'Clean Code', isbn: '9780132350884', owner: 'User A', status: 'Listed' }
  // Add more books
];
const exchanges = [
  { id: 'x1', bookTitle: 'Atomic Habits', ISBN: '9780735211292', requester: 'User A', status: 'Requested' }
  // Add more exchanges
];

export default function AdminPanel() {
  return (
    <div className="max-w-5xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold text-gray-800 mb-6">Admin Panel</h1>
      <div className="grid md:grid-cols-3 gap-8">
        <section>
          <h2 className="text-lg font-semibold mb-2">Users</h2>
          <ul className="bg-white rounded shadow p-2">
            {users.map(user => (
              <li key={user.id} className="border-b py-2 flex justify-between items-center">
                <span>{user.name}</span>
                <span className="text-xs text-gray-500">{user.email}</span>
                <span className={`text-xs px-2 py-1 rounded ${user.role === 'admin' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'}`}>{user.role}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="text-lg font-semibold mb-2">Books</h2>
          <ul className="bg-white rounded shadow p-2">
            {books.map(book => (
              <li key={book.id} className="border-b py-2 flex flex-col items-start">
                <span className="font-semibold">{book.title}</span>
                <span className="text-xs text-gray-400">ISBN: {book.isbn}</span>
                <span className="text-xs text-gray-400">Owner: {book.owner}</span>
                <span className="text-xs bg-gray-100 px-2 py-1 rounded">{book.status}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="text-lg font-semibold mb-2">Exchanges</h2>
          <ul className="bg-white rounded shadow p-2">
            {exchanges.map(ex => (
              <li key={ex.id} className="border-b py-2 flex flex-col items-start">
                <span className="font-semibold">{ex.bookTitle}</span>
                <span className="text-xs text-gray-400">ISBN: {ex.ISBN}</span>
                <span className="text-xs text-gray-400">Requester: {ex.requester}</span>
                <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded">{ex.status}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="mt-8">
        <button disabled className="bg-red-200 text-red-600 font-bold px-6 py-2 rounded opacity-50 cursor-not-allowed">
          (Demo) Manage Users & Books
        </button>
      </div>
    </div>
  );
}
