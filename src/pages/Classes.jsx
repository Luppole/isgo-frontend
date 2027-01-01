import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { call } from '../api.js';
import { ClassCard } from '../components/ClassCard.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { Field, Form } from '../components/Form.jsx';
import { useLoad } from '../useLoad.js';

export function Classes() {
  const { value: classes, problem } = useLoad('classes', {}, ['class']);
  const [query, setQuery] = useState('');
  const [making, setMaking] = useState(false);
  const navigate = useNavigate();
  const wanted = query.trim().toLowerCase().replace(/^#/, '');
  const found = classes?.filter((c) =>
    [c.name, c.subject, c.about, c.owner.name, ...c.tags].some((text) => text.toLowerCase().includes(wanted)),
  );

  return (
    <main>
      <div className="heading">
        <h1>Classes</h1>
        <button className="primary" onClick={() => setMaking(true)}>
          <Plus /> New class
        </button>
      </div>
      <input
        type="search"
        className="search"
        value={query}
        aria-label="Search classes"
        placeholder="Search by name, subject, teacher or tag"
        onChange={(e) => setQuery(e.target.value)}
      />
      <ul className="classes">
        {found?.map((item) => (
          <ClassCard key={item.id} item={item} />
        ))}
      </ul>
      {found?.length === 0 && <p>{wanted ? 'No class matches.' : 'There are no classes yet. Make the first one.'}</p>}
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      {making && (
        <Dialog title="New class" onClose={() => setMaking(false)}>
          <Form
            button="Make class"
            onSend={async (values) => {
              const made = await call('createClass', values);
              navigate(`/class/${made.id}`);
            }}
          >
            <Field label="Name" name="name" required maxLength={80} autoFocus />
            <Field label="Subject" name="subject" required maxLength={40} list="subjects" />
            <datalist id="subjects">
              {['Math', 'Physics', 'Chemistry', 'Biology', 'Computer science', 'History', 'Literature', 'English', 'Geography', 'Art', 'Music'].map(
                (subject) => (
                  <option key={subject} value={subject} />
                ),
              )}
            </datalist>
            <Field label="What is it about?" name="about" big maxLength={500} />
            <Field label="Tags" name="tags" hint="With commas between them, such as exam, grade 11" />
          </Form>
        </Dialog>
      )}
    </main>
  );
}
