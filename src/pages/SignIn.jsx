import { useState } from 'react';
import { signIn, useApp } from '../api.js';
import { Field, Form } from '../components/Form.jsx';

export function SignIn() {
  const { demo } = useApp();
  const [isNew, setNew] = useState(false);

  return (
    <div className="welcome">
      <section>
        <img src="/icon.svg" alt="" width="56" />
        <h1>
          Study <mark>together</mark>, even when you’re not in the same room.
        </h1>
        <p>Make a class, plan lessons, and explain things to each other on a shared whiteboard.</p>
      </section>
      {demo ? (
        <Form key="demo" button="Try the demo" onSend={({ name }) => signIn('signIn', { name })}>
          <Field label="Your name" name="name" required minLength={2} maxLength={24} autoFocus hint="Everything stays in this browser." />
        </Form>
      ) : (
        <Form
          key={isNew}
          button={isNew ? 'Create account' : 'Sign in'}
          onSend={(values) => signIn(isNew ? 'signUp' : 'signIn', values)}
        >
          <Field label="Name" name="name" required maxLength={24} autoComplete="username" autoFocus />
          <Field
            label="Password"
            name="password"
            type="password"
            required
            minLength={isNew ? 8 : undefined}
            autoComplete={isNew ? 'new-password' : 'current-password'}
            hint={isNew ? 'At least 8 characters.' : undefined}
          />
          <button type="button" className="link" onClick={() => setNew(!isNew)}>
            {isNew ? 'I already have an account' : 'Create a new account'}
          </button>
        </Form>
      )}
    </div>
  );
}
