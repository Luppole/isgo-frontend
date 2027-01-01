import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { call, refreshMe, useApp } from '../api.js';
import { Field, Form } from '../components/Form.jsx';
import { useLoad } from '../useLoad.js';

const STATS = [
  ['classes', 'Classes'],
  ['taught', 'Started by them'],
  ['messages', 'Messages'],
  ['marks', 'Drawings'],
];

export function Profile() {
  const { id } = useParams();
  const { me } = useApp();
  const { value: person, problem, load } = useLoad('profile', { id });
  const [editing, setEditing] = useState(false);
  const own = id === me.id;

  if (problem)
    return (
      <main>
        <p className="problem">{problem}</p>
      </main>
    );
  if (!person) return <main />;

  return (
    <main className="narrow">
      <div className="heading">
        <h1>{person.name}</h1>
        {own && !editing && <button onClick={() => setEditing(true)}>Edit profile</button>}
        {!own && (
          <Link className="button primary" to={`/messages/${person.id}`}>
            Write a message
          </Link>
        )}
      </div>
      {editing ? (
        <Form
          button="Save"
          onSend={async (values) => {
            refreshMe(await call('saveProfile', values));
            await load();
            setEditing(false);
          }}
        >
          <Field label="About you" name="about" big maxLength={500} defaultValue={person.about} />
          <Field label="School or university" name="school" maxLength={100} defaultValue={person.school} />
          <Field
            label="Subjects"
            name="subjects"
            defaultValue={person.subjects.join(', ')}
            hint="With commas between them. Others can find you by these."
          />
        </Form>
      ) : (
        <>
          {person.about && <p dir="auto">{person.about}</p>}
          <p className="facts">{[person.school, person.subjects.join(', ')].filter(Boolean).join(' · ')}</p>
        </>
      )}
      <dl className="stats">
        {STATS.map(([key, name]) => (
          <div key={key}>
            <dt>{key === 'taught' && own ? 'Started by you' : name}</dt>
            <dd>{person.stats[key]}</dd>
          </div>
        ))}
      </dl>
      {person.classes.length > 0 && (
        <section>
          <h2>Classes</h2>
          <ul>
            {person.classes.map((c) => (
              <li key={c.id}>
                {c.name} <small>{c.subject}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
