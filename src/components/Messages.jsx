import { Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { clock, near } from '../time.js';

export function Messages({ messages, me, onSend, label }) {
  const [body, setBody] = useState('');
  const [problem, setProblem] = useState('');
  const list = useRef(null);

  useEffect(() => {
    list.current.scrollTop = list.current.scrollHeight;
  }, [messages]);

  const send = async (event) => {
    event.preventDefault();
    if (!body.trim()) return;
    try {
      await onSend(body);
      setBody('');
      setProblem('');
    } catch (error) {
      setProblem(error.message);
    }
  };

  return (
    <div className="messages">
      <ol ref={list} aria-label={label} aria-live="polite" tabIndex={0}>
        {messages.map((message, i) => {
          const before = messages[i - 1];
          const newDay = !before || near(before.at) !== near(message.at);
          const follows = !newDay && before.from.id === message.from.id && message.at - before.at < 300_000;
          return (
            <li key={message.id} className={message.from.id === me ? 'own' : ''}>
              {newDay && <div className="day">{near(message.at)}</div>}
              {!follows && (
                <small>
                  <b>{message.from.name}</b> {clock(message.at)}
                </small>
              )}
              <p dir="auto">{message.body}</p>
            </li>
          );
        })}
        {messages.length === 0 && <li className="empty">No messages yet.</li>}
      </ol>
      <form onSubmit={send}>
        <input value={body} maxLength={2000} aria-label="Message" placeholder="Write a message" onChange={(e) => setBody(e.target.value)} />
        <button className="primary icon" aria-label="Send">
          <Send />
        </button>
      </form>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
