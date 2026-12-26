import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css' // ✅ Must match the Tailwind CSS file

class AppBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="wrap empty" role="alert">
      <h1 className="heading">This page couldn’t be displayed</h1>
      <p>Check your dashboard before resubmitting an offer.</p>
      <div className="actions justify-center">
        <button className="btn" onClick={() => window.location.reload()}>Reload page</button>
        <a href="/">Back to BookLink</a>
      </div>
    </main>;
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AppBoundary><App /></AppBoundary>
  </React.StrictMode>,
)
