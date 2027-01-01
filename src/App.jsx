import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { signOut, useApp, useEvents } from './api.js';
import { Classes } from './pages/Classes.jsx';
import { Classroom } from './pages/Classroom.jsx';
import { Home } from './pages/Home.jsx';
import { Inbox } from './pages/Inbox.jsx';
import { Profile } from './pages/Profile.jsx';
import { SignIn } from './pages/SignIn.jsx';

const TITLES = { '': 'Home', classes: 'Classes', class: 'Classroom', messages: 'Messages', people: 'Profile' };

export function App() {
  const { ready, me, demo, online } = useApp();
  const { pathname } = useLocation();
  const [unread, setUnread] = useState(false);
  const inMessages = pathname.startsWith('/messages');

  useEvents((event) => {
    if (event.type === 'direct' && event.from.id !== me?.id && !inMessages) setUnread(true);
  });
  useEffect(() => {
    if (inMessages) setUnread(false);
  }, [inMessages]);
  useEffect(() => {
    const title = TITLES[pathname.split('/')[1]];
    document.title = me && title ? `${title} · ISGO` : 'ISGO';
  }, [pathname, me]);

  if (!ready) return <p className="loading">{online ? 'Loading…' : 'The server doesn’t answer. Trying again…'}</p>;
  if (!me) return <SignIn />;

  return (
    <>
      <header className="top">
        <Link to="/" className="brand">
          <img src="/icon.svg" alt="" />
          ISGO
        </Link>
        <nav>
          <NavLink to="/" end>
            Home
          </NavLink>
          <NavLink to="/classes">Classes</NavLink>
          <NavLink to="/messages">
            Messages
            {unread && <span className="dot" role="img" aria-label="New" />}
          </NavLink>
        </nav>
        <NavLink to={`/people/${me.id}`}>{me.name}</NavLink>
        <button onClick={signOut}>Sign out</button>
      </header>
      {!online && (
        <p className="banner" role="status">
          The connection is gone. Trying again…
        </p>
      )}
      {demo && (
        <p className="banner">
          This is a demo that stays in your browser. Open a second tab with another name to see both sides.
        </p>
      )}
      <Routes>
        <Route index element={<Home />} />
        <Route path="classes" element={<Classes />} />
        <Route path="class/:id" element={<Classroom />} />
        <Route path="messages/:to?" element={<Inbox />} />
        <Route path="people/:id" element={<Profile />} />
        <Route
          path="*"
          element={
            <main>
              <h1>There is nothing at this address.</h1>
              <Link to="/">Go home</Link>
            </main>
          }
        />
      </Routes>
    </>
  );
}
