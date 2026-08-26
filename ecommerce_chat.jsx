/*
 * Independent second chatbot: e-commerce analytics.
 * Talks to /ecommerce/chat instead of /chat, and renders a results TABLE
 * + a collapsible SQL block instead of citation pills — otherwise reuses
 * the same visual language (message-row / bubble / chat-form classes)
 * from App.css so it looks like one product, not two bolted together.
 *
 * Wiring into App.jsx:
 *   1. import EcommerceChat from './EcommerceChat';
 *   2. add a rail button:
 *        <button className={`rail-btn ${view === 'ecommerce' ? 'rail-btn-active' : ''}`}
 *                onClick={() => setView('ecommerce')} title="Sales Analytics">
 *          <AnalyticsRailIcon />
 *        </button>
 *   3. add a render branch:
 *        {view === 'ecommerce' && <EcommerceChat apiBase={API_BASE} authHeader={authHeader} />}
 *   4. add the two small CSS blocks noted at the bottom of this file to App.css.
 */
import axios from 'axios';
import { useState, useRef, useEffect } from 'react';

export default function EcommerceChat({ apiBase, authHeader }) {
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expandedSql, setExpandedSql] = useState({});
  const endRef = useRef(null);
  const [ecomEngine, setEcomEngine] = useState('local');
  const [localEngine, setLocalEngine] = useState('local');

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const loadConversations = async () => {
    try {
      const res = await axios.get(`${apiBase}/ecommerce/conversations`, authHeader());
      setConversations(res.data);
    } catch (e) {
      console.error('Failed to load ecommerce conversations', e);
    }
  };

  const openConversation = async (id) => {
    setActiveId(id);
    try {
      const res = await axios.get(`${apiBase}/ecommerce/history`, {
        ...authHeader(),
        params: { conversation_id: id },
      });
      setMessages(res.data);
    } catch (e) {
      console.error('Failed to load conversation history', e);
    }
  };

  const newConversation = () => {
    setActiveId(null);
    setMessages([]);
    setError('');
  };

  const toggleSql = (id) => setExpandedSql((prev) => ({ ...prev, [id]: !prev[id] }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    const question = query.trim();
    if (!question) return;

    setQuery('');
    setError('');
    setLoading(true);
    setMessages((prev) => [...prev, { id: `temp-${Date.now()}`, sender: 'user', text: question }]);

    try {
      const res = await axios.post(
        `${apiBase}/ecommerce/chat`,
        { question, conversation_id: activeId },
        authHeader()
      );
      const { answer, sql, columns, rows, conversation_id } = res.data;

      setMessages((prev) => [
        ...prev,
        { id: `bot-${Date.now()}`, sender: 'bot', text: answer, sql, columns, rows },
      ]);

      if (!activeId) {
        setActiveId(conversation_id);
        loadConversations();
      }
    } catch (err) {
      const detail = err.response?.data?.detail || 'Something went wrong generating that query.';
      setError(detail);
      setMessages((prev) => prev.slice(0, -1)); // drop the optimistic user bubble on failure
      setQuery(question);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <aside className="convo-sidebar">
        <div className="convo-sidebar-header">
          <button className="new-convo-btn" onClick={newConversation}>+ New analysis</button>
        </div>
        <div className="convo-list">
          {conversations.length === 0 && <p className="convo-empty">No analyses yet.</p>}
          {conversations.map((c) => (
            <div
              key={c.id}
              className={`convo-item ${activeId === c.id ? 'convo-item-active' : ''}`}
              onClick={() => openConversation(c.id)}
            >
              <span className="convo-item-title">{c.title}</span>
            </div>
          ))}
        </div>
      </aside>

      <main className="app-main">
        <header className="view-header">
          <div>
            <h1>Sales Analytics Assistant</h1>
            <p className="view-subtitle">Ask about revenue, products, customers, or orders — in plain English</p>
          </div>
        </header>

        {error && <div className="inline-error-banner">{error}</div>}

        <div className="chat-window">
          {messages.length === 0 && (
            <div className="empty-state">
              <h3>Ask your first question</h3>
              <p>Try "What was our revenue last month?" or "Top 5 products by units sold"</p>
            </div>
          )}

          {messages.map((msg, i) => (
            <div key={msg.id ?? i} className={`message-row ${msg.sender === 'bot' ? 'row-bot' : 'row-user'}`}>
              <div className="message-col">
                <div className={`message-bubble ${msg.sender === 'bot' ? 'bot-bubble' : 'user-bubble'}`}>
                  <div className="message-content"><p>{msg.text}</p></div>

                  {msg.sender === 'bot' && msg.rows && msg.rows.length > 0 && (
                    <div className="ecom-result-table-wrap">
                      <table className="ecom-result-table">
                        <thead>
                          <tr>{msg.columns.map((c) => <th key={c}>{c}</th>)}</tr>
                        </thead>
                        <tbody>
                          {msg.rows.slice(0, 20).map((row, ri) => (
                            <tr key={ri}>
                              {msg.columns.map((c) => <td key={c}>{String(row[c])}</td>)}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {msg.sender === 'bot' && msg.sql && (
                    <div className="ecom-sql-block">
                      <button type="button" className="meta-btn" onClick={() => toggleSql(msg.id)}>
                        {expandedSql[msg.id] ? 'Hide SQL' : 'Show generated SQL'}
                      </button>
                      {expandedSql[msg.id] && <pre className="ecom-sql-pre">{msg.sql}</pre>}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}

          {loading && (
            <div className="message-row row-bot">
              <div className="message-col">
                <div className="message-bubble bot-bubble">
                  <div className="typing-dots"><span></span><span></span><span></span></div>
                </div>
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>

        <form onSubmit={handleSubmit} className="chat-form">
          <input
            type="text"
            placeholder="Ask about sales, products, or customers..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" disabled={!query.trim() || loading}>Send</button>
        </form>
      </main>
    </>
  );
}

/* Add to App.css:

.ecom-result-table-wrap { margin-top: 10px; overflow-x: auto; }
.ecom-result-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
.ecom-result-table th, .ecom-result-table td {
  padding: 6px 10px; border-bottom: 1px solid var(--border-subtle); text-align: left; white-space: nowrap;
}
.ecom-result-table th { color: var(--text-muted); text-transform: uppercase; font-size: 0.68rem; letter-spacing: 0.03em; }
.ecom-sql-block { margin-top: 8px; }
.ecom-sql-pre {
  margin-top: 6px; padding: 10px 12px; background: rgba(9,13,22,0.6);
  border: 1px solid var(--border-subtle); border-radius: var(--radius-sm);
  font-family: var(--font-mono); font-size: 0.76rem; color: #9cdcfe; overflow-x: auto; white-space: pre;
}
*/