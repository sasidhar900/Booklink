import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { bookAPI, exchangeAPI, transactionAPI } from '../services/api';

const idEq = (a, b) => String(a) === String(b);

export default function Dashboard() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [myBooks, setMyBooks] = useState([]);
  const [soldBooks, setSoldBooks] = useState([]);
  const [boughtBooks, setBoughtBooks] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [outgoing, setOutgoing] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [incomingStatus, setIncomingStatus] = useState({});
  const [fetchToggle, setFetchToggle] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !user._id) {
      setLoading(false);
      setError('Please log in to view your dashboard.');
      return;
    }

    async function fetchAll() {
      setLoading(true);
      setError(null);
      try {
        // Fetch books, requests, transactions
        const [booksRes, incRes, outRes, txRes] = await Promise.all([
          bookAPI.getUserBooks(user._id),
          exchangeAPI.getIncoming(user._id),
          exchangeAPI.getOutgoing(user._id),
          transactionAPI.getByUser(user._id)
        ]);
        const books = booksRes.data.books || [];
        setMyBooks(books.filter(b => b.isActive !== false && b.forSale !== false));
        setSoldBooks(books.filter(b => b.isActive === false || b.forSale === false));

        // Transactions logic for bought books
        const transactions = txRes.data.transactions || [];
        setHistory(transactions);

        // Collect unique bought book IDs from transactions for this user
        const boughtBookIds = new Set(transactions
          .filter(t => idEq(t.buyerId?._id || t.buyerId, user._id))
          .map(t => String(t.bookId?._id || t.bookId)));
        // Fetch book details for bought books (may not be in user's listed books)
        let boughtBookObjs = [];
        if (boughtBookIds.size > 0) {
          boughtBookObjs = await Promise.all(
            [...boughtBookIds].map(id => bookAPI.getById(id).then(resp => resp.data).catch(() => null))
          );
        }
        setBoughtBooks(boughtBookObjs.filter(b => !!b));

        // Incoming requests: filter only for user's books and correct status
        setIncoming(
          (incRes.data.requests || []).filter(r =>
            !idEq(user._id, r.buyerId) &&
            ['requested', 'countered'].includes(r.status)
          )
        );
        // Outgoing requests: do NOT filter out requests for sold books!
        setOutgoing(
          (outRes.data.requests || []).filter(r =>
            !idEq(user._id, r.sellerId) &&
            ['requested', 'countered'].includes(r.status)
          )
        );
      } catch (err) {
        setError('Failed to load your dashboard.');
      }
      setLoading(false);
    }
    fetchAll();
    // eslint-disable-next-line
  }, [user, authLoading, fetchToggle]);

  // Incoming actions (for OWNER of the book)
  const handleAccept = async (reqId) => {
    setIncomingStatus(s => ({ ...s, [reqId]: 'Accepting...' }));
    try {
      await exchangeAPI.accept(reqId);
      setIncomingStatus(s => ({ ...s, [reqId]: 'Accepted!' }));
      setTimeout(() => {
        setFetchToggle(x => !x);
      }, 800);
    } catch {
      setIncomingStatus(s => ({ ...s, [reqId]: 'Failed to accept.' }));
    }
  };
  const handleCounter = async (reqId) => {
    const amt = prompt('Enter counter offer amount (₹):');
    if (!amt || isNaN(amt)) return;
    setIncomingStatus(s => ({ ...s, [reqId]: 'Sending counter...' }));
    try {
      await exchangeAPI.counter(reqId, { extraAmount: Number(amt) });
      setIncomingStatus(s => ({ ...s, [reqId]: `Counter sent: ₹${amt}` }));
      setTimeout(() => {
        setFetchToggle(x => !x);
      }, 800);
    } catch {
      setIncomingStatus(s => ({ ...s, [reqId]: 'Failed to send counter.' }));
    }
  };
  const handleDecline = async (reqId) => {
    setIncomingStatus(s => ({ ...s, [reqId]: 'Declining...' }));
    try {
      await exchangeAPI.decline(reqId);
      setIncomingStatus(s => ({ ...s, [reqId]: 'Declined.' }));
      setTimeout(() => {
        setFetchToggle(x => !x);
      }, 800);
    } catch {
      setIncomingStatus(s => ({ ...s, [reqId]: 'Failed to decline.' }));
    }
  };
  // Buyer accepts/declines seller's counter offer
  const handleAcceptCounter = async (reqId) => {
    try {
      await exchangeAPI.acceptCounter(reqId);
      setTimeout(() => {
        setFetchToggle(x => !x);
      }, 800);
    } catch {
      alert("Failed to accept counter offer.");
    }
  };
  const handleDeclineCounter = async (reqId) => {
    try {
      await exchangeAPI.declineCounter(reqId);
      setTimeout(() => {
        setFetchToggle(x => !x);
      }, 800);
    } catch {
      alert("Failed to decline counter offer.");
    }
  };

  const handleChat = () => alert('Chat coming soon!');

  function outgoingStatusLabel(r) {
    if (r.status === 'countered') return (
      <span className="bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded text-xs">
        Countered: Seller offered ₹{r.offerMoney || r.extraAmount}
      </span>
    );
    if (r.status === 'accepted')
      return <span className="bg-green-100 text-green-800 px-2 py-0.5 rounded text-xs">Accepted</span>;
    if (r.status === 'declined')
      return <span className="bg-gray-200 text-gray-700 px-2 py-0.5 rounded text-xs">Declined</span>;
    if (r.status === 'requested')
      return <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded text-xs">Pending</span>;
    return <span className="px-2 py-0.5 rounded text-xs bg-gray-100">{r.status}</span>;
  }

  if (authLoading || loading)
    return <div className="max-w-4xl mx-auto py-14 text-blue-700 text-center">Loading dashboard...</div>;
  if (error)
    return (
      <div className="max-w-4xl mx-auto py-14 text-red-700 text-center">
        {error}
        <br />
        <Link to="/login" className="text-blue-600 underline mt-4 inline-block">Login</Link>
      </div>
    );

  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <h1 className="text-2xl font-bold text-gray-800 mb-4">Dashboard</h1>
      <div className="bg-white rounded-lg shadow p-6 flex flex-col md:flex-row md:items-center md:justify-between mb-6">
        <div>
          <p className="font-bold">{user.name}</p>
          <p className="text-gray-500">{user.email}</p>
        </div>
        <Link to="/profile" className="bg-blue-50 text-blue-700 px-4 py-2 rounded font-medium border border-blue-600 hover:bg-blue-100 mt-4 md:mt-0">
          Edit Profile
        </Link>
      </div>

      {/* Listed Books */}
      <h2 className="text-lg font-semibold mt-8 mb-4">Your Listed Books</h2>
      <div className="overflow-auto mb-6 rounded-lg shadow">
        <table className="min-w-full bg-white">
          <thead>
            <tr className="bg-gray-50 border-b">
              <th className="px-4 py-2 text-left text-xs font-bold text-gray-600">Title</th>
              <th className="px-4 py-2 text-left text-xs font-bold text-gray-600">ISBN</th>
              <th className="px-4 py-2 text-left text-xs font-bold text-gray-600">Price</th>
              <th className="px-4 py-2 text-left text-xs font-bold text-gray-600">Status</th>
              <th className="px-4 py-2 text-left text-xs font-bold text-gray-600">Edit</th>
            </tr>
          </thead>
          <tbody>
            {myBooks.length === 0 && (
              <tr>
                <td className="px-4 py-3 text-gray-500" colSpan={5}>No books listed yet.</td>
              </tr>
            )}
            {myBooks.map((b) => (
              <tr key={b._id} className="border-b hover:bg-gray-50">
                <td className="px-4 py-2 font-medium text-blue-900">
                  <Link to={`/books/${b._id}`} className="hover:underline">{b.title}</Link>
                </td>
                <td className="px-4 py-2 text-xs text-gray-600">{b.isbn}</td>
                <td className="px-4 py-2 text-blue-600 font-bold">₹{b.price}</td>
                <td className="px-4 py-2">
                  <span className="inline-block text-xs bg-gray-100 px-2 rounded">{b.status || 'Listed'}</span>
                </td>
                <td className="px-4 py-2">
                  <Link to={`/books/${b._id}/edit`} className="text-xs text-blue-600 hover:underline">Edit</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Sold Books */}
      <h2 className="text-lg font-semibold mb-4">Sold Books</h2>
      <div className="overflow-auto mb-6 rounded-lg shadow">
        <table className="min-w-full bg-white">
          <thead>
            <tr className="bg-gray-50 border-b">
              <th className="px-4 py-2 text-left text-xs font-bold text-gray-600">Title</th>
              <th className="px-4 py-2 text-left text-xs font-bold text-gray-600">ISBN</th>
              <th className="px-4 py-2 text-left text-xs font-bold text-gray-600">Price</th>
              <th className="px-4 py-2 text-left text-xs font-bold text-gray-600">Status</th>
            </tr>
          </thead>
          <tbody>
            {soldBooks.length === 0 && (
              <tr>
                <td className="px-4 py-3 text-gray-500" colSpan={4}>No sold books yet.</td>
              </tr>
            )}
            {soldBooks.map((b) => (
              <tr key={b._id} className="border-b hover:bg-gray-50">
                <td className="px-4 py-2 font-medium text-blue-900">
                  <Link to={`/books/${b._id}`} className="hover:underline">{b.title}</Link>
                </td>
                <td className="px-4 py-2 text-xs text-gray-600">{b.isbn}</td>
                <td className="px-4 py-2 text-blue-600 font-bold">₹{b.price}</td>
                <td className="px-4 py-2">
                  <span className="inline-block text-xs bg-gray-200 px-2 rounded">Sold</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* INCOMING Requests */}
      <h2 className="text-lg font-semibold mb-4">Incoming Requests <span className="text-xs text-blue-600">(Requests on your books)</span></h2>
      <ul className="mb-6">
        {incoming.length === 0 && (
          <li className="py-3 text-gray-500">No requests for your books yet.</li>
        )}
        {incoming.map((r) => (
          <li key={r._id} className="border-b py-3 flex flex-col md:flex-row md:items-center md:justify-between">
            <div>
              <span className="font-semibold">{r.targetBookTitle}</span>{" "}
              <span className="text-xs text-gray-500">(Book ID: {r.targetBookId})</span>
              <div className="text-xs text-gray-600">From: {r.buyerName} ({r.buyerEmail})</div>
              {r.offerBookTitle && (
                <div className="text-xs">Offered book: <span className="font-semibold">{r.offerBookTitle}</span></div>
              )}
              {r.offerMoney && (
                <div className="text-xs">Offered money: <span className="font-semibold">₹{r.offerMoney}</span></div>
              )}
              {r.notes && <div className="text-xs italic">"{r.notes}"</div>}
              {incomingStatus[r._id] && (
                <div className="text-xs mt-1 text-blue-600">{incomingStatus[r._id]}</div>
              )}
            </div>
            <div className="flex gap-2 mt-2 md:mt-0">
              <button onClick={() => handleAccept(r._id)} className="bg-green-600 text-white px-2 py-1 text-xs rounded hover:bg-green-700">Accept</button>
              <button onClick={() => handleCounter(r._id)} className="bg-yellow-500 text-white px-2 py-1 text-xs rounded hover:bg-yellow-600">Counter</button>
              <button onClick={() => handleDecline(r._id)} className="bg-gray-400 text-white px-2 py-1 text-xs rounded hover:bg-gray-500">Decline</button>
              <button onClick={handleChat} className="bg-blue-200 text-blue-950 px-2 py-1 text-xs rounded hover:bg-blue-400">Chat</button>
            </div>
          </li>
        ))}
      </ul>

      {/* OUTGOING Requests */}
      <h2 className="text-lg font-semibold mb-4">Outgoing (Requests You've Sent)</h2>
      <ul className="mb-6">
        {outgoing.length === 0 && (
          <li className="py-3 text-gray-500">You haven’t requested any exchanges/buys yet.</li>
        )}
        {outgoing.map((r) => (
          <li key={r._id} className="border-b py-3 flex flex-col md:flex-row md:items-center md:justify-between">
            <div>
              <span className="font-semibold">{r.targetBookTitle}</span>{" "}
              <span className="text-xs text-gray-500">(Book ID: {r.targetBookId})</span>
              <div className="text-xs text-gray-600">To: {r.sellerName} ({r.sellerEmail})</div>
              {r.offerBookTitle && (
                <div className="text-xs">Your book: <span className="font-semibold">{r.offerBookTitle}</span></div>
              )}
              {r.offerMoney && (
                <div className="text-xs">Your offer: <span className="font-semibold">₹{r.offerMoney}</span></div>
              )}
              {r.notes && <div className="text-xs italic">"{r.notes}"</div>}
              <div className="mt-1">{outgoingStatusLabel(r)}</div>
              {r.status === 'countered' && (
                <div className="flex gap-2 mt-2">
                  <button
                    className="bg-green-500 text-white px-2 py-1 rounded"
                    onClick={() => handleAcceptCounter(r._id)}>
                    Accept Counter (₹{r.offerMoney || r.extraAmount})
                  </button>
                  <button
                    className="bg-red-500 text-white px-2 py-1 rounded"
                    onClick={() => handleDeclineCounter(r._id)}>
                    Decline Counter
                  </button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>

      {/* Bought Books (Purchased/Exchanged) */}
      <h2 className="text-lg font-semibold mb-4">Bought Books (or Exchanged)</h2>
      <div className="overflow-auto mb-6 rounded-lg shadow">
        <table className="min-w-full bg-white">
          <thead>
            <tr className="bg-gray-50 border-b">
              <th className="px-4 py-2 text-left text-xs font-bold text-gray-600">Title</th>
              <th className="px-4 py-2 text-left text-xs font-bold text-gray-600">ISBN</th>
              <th className="px-4 py-2 text-left text-xs font-bold text-gray-600">Price</th>
              <th className="px-4 py-2 text-left text-xs font-bold text-gray-600">Status</th>
            </tr>
          </thead>
          <tbody>
            {boughtBooks.length === 0 && (
              <tr>
                <td className="px-4 py-3 text-gray-500" colSpan={4}>No bought/exchanged books yet.</td>
              </tr>
            )}
            {boughtBooks.map((b) => (
              <tr key={b._id} className="border-b hover:bg-gray-50">
                <td className="px-4 py-2 font-medium text-blue-900">
                  <Link to={`/books/${b._id}`} className="hover:underline">{b.title}</Link>
                </td>
                <td className="px-4 py-2 text-xs text-gray-600">{b.isbn}</td>
                <td className="px-4 py-2 text-blue-600 font-bold">₹{b.price}</td>
                <td className="px-4 py-2">
                  <span className="inline-block text-xs bg-green-200 px-2 rounded">Purchased</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
