import { CalendarPlus, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { calendarFile, clock, near } from '../time.js';

export function Lessons({ lessons, showClass, onCancel, canCancel }) {
  const save = (lesson) => {
    const url = URL.createObjectURL(new Blob([calendarFile(lesson)], { type: 'text/calendar' }));
    Object.assign(document.createElement('a'), { href: url, download: 'lesson.ics' }).click();
    URL.revokeObjectURL(url);
  };

  return (
    <ul className="lessons">
      {lessons.map((lesson) => {
        const on = lesson.at <= Date.now();
        return (
          <li key={lesson.id}>
            <div className="when">
              <b>{on ? <mark>Now</mark> : near(lesson.at)}</b>
              <span>
                {clock(lesson.at)} to {clock(lesson.at + lesson.minutes * 60_000)}
              </span>
            </div>
            <div className="what">
              <b dir="auto">{lesson.title}</b>
              {showClass && <Link to={`/class/${lesson.class}`}>{lesson.className}</Link>}
            </div>
            <button className="icon" aria-label={`Save ${lesson.title} to your calendar`} title="Save to your calendar" onClick={() => save(lesson)}>
              <CalendarPlus />
            </button>
            {canCancel?.(lesson) && (
              <button className="icon" aria-label={`Cancel ${lesson.title}`} title="Cancel the lesson" onClick={() => onCancel(lesson)}>
                <X />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
