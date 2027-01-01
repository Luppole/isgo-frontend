import { useState } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import { call, useApp } from '../api.js';
import { Messages } from '../components/Messages.jsx';
import { near } from '../time.js';
import { useLoad } from '../useLoad.js';

export function Inbox() {
  const { to } = useParams();
  const [query, setQuery] = useState('');
  const chats = useLoad('chats', {}, ['direct']);
  const people = useLoad('findPeople', { query });

  return (
    <main className={`inbox ${to ? 'open' : ''}`}>
      <aside>
        <h1>Messages</h1>
        <input
          type="search"
          value={query}
          aria-label="Find people"
          placeholder="Find people by name or subject"
          onChange={(e) => setQuery(e.target.value)}
        />
        {query.trim() ? (
          <ul>
            {people.value?.map((person) => (
              <li key={person.id}>
                <Link to={`/messages/${person.id}`} onClick={() => setQuery('')}>
                  <b>{person.name}</b>
                  <span>{person.subjects.join(', ')}</span>
                </Link>
              </li>
            ))}
            {people.value?.length === 0 && <li className="empty">Nobody matches.</li>}
          </ul>
        ) : (
          <ul>
            {chats.value?.map((chat) => (
              <li key={chat.with.id}>
                <NavLink to={`/messages/${chat.with.id}`}>
                  <b>{chat.with.name}</b>
                  <small>{near(chat.at)}</small>
                  <span dir="auto">{chat.last}</span>
                </NavLink>
              </li>
            ))}
            {chats.value?.length === 0 && <li className="empty">No conversations yet.</li>}
          </ul>
        )}
      </aside>
      {to ? <Chat key={to} to={to} /> : <p className="empty">Choose a conversation, or find somebody to write to.</p>}
    </main>
  );
}

function Chat({ to }) {
  const { me } = useApp();
  const { value, problem } = useLoad('chat', { to }, ['direct']);
  if (problem && !value) return <p className="problem">{problem}</p>;
  if (!value) return null;
  return (
    <section className="chat">
      <h2>
        <Link to="/messages" className="back">
          Messages
        </Link>
        <Link to={`/people/${value.with.id}`}>{value.with.name}</Link>
      </h2>
      <Messages
        messages={value.messages}
        me={me.id}
        label={`Conversation with ${value.with.name}`}
        onSend={(body) => call('write', { to, body })}
      />
    </section>
  );
}
