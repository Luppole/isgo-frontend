import { Link } from 'react-router-dom';
import { useApp } from '../api.js';
import { ClassCard } from '../components/ClassCard.jsx';
import { Lessons } from '../components/Lessons.jsx';
import { useLoad } from '../useLoad.js';

export function Home() {
  const { me } = useApp();
  const lessons = useLoad('lessons', {}, ['lessons', 'class']);
  const classes = useLoad('classes', {}, ['class', 'lessons']);
  const own = classes.value?.filter((c) => c.joined) ?? [];

  return (
    <main>
      <h1>Hello, {me.name}</h1>
      <section>
        <h2>Next lessons</h2>
        {lessons.value?.length > 0 && <Lessons lessons={lessons.value} showClass />}
        {lessons.value?.length === 0 && <p>No lessons are planned. You can plan one inside a class.</p>}
      </section>
      <section>
        <h2>Your classes</h2>
        <ul className="classes">
          {own.map((item) => (
            <ClassCard key={item.id} item={item} />
          ))}
        </ul>
        {classes.value && own.length === 0 && (
          <p>
            You aren’t in a class yet. <Link to="/classes">Find one or make your own</Link>
          </p>
        )}
      </section>
      {(lessons.problem || classes.problem) && (
        <p className="problem" role="alert">
          {lessons.problem || classes.problem}
        </p>
      )}
    </main>
  );
}
