const format = (options) => new Intl.DateTimeFormat('en-GB', options);
const CLOCK = format({ hour: '2-digit', minute: '2-digit' });
const DATE = format({ weekday: 'short', day: 'numeric', month: 'short' });
const WEEKDAY = format({ weekday: 'long' });

export const clock = (at) => CLOCK.format(at);

const dayNumber = (at) => {
  const date = new Date(at);
  return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
};

export function near(at) {
  const days = dayNumber(at) - dayNumber(Date.now());
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return days > 1 && days < 7 ? WEEKDAY.format(at) : DATE.format(at);
}

/** A file that calendar apps can open. */
export function calendarFile(lesson) {
  const stamp = (at) => new Date(at).toISOString().replace(/[-:]|\.\d+/g, '');
  const safe = (text) => text.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ISGO//EN',
    'BEGIN:VEVENT',
    `UID:${lesson.id}@isgo`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(lesson.at)}`,
    `DTEND:${stamp(lesson.at + lesson.minutes * 60_000)}`,
    `SUMMARY:${safe(`${lesson.title} (${lesson.className})`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}
