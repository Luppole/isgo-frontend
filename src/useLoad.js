import { useCallback, useEffect, useState } from 'react';
import { call, useEvents } from './api.js';

/** Loads the answer of an action, and loads it again when one of the events arrives. */
export function useLoad(action, args, events = []) {
  const [state, setState] = useState({ value: null, problem: '' });
  const key = JSON.stringify(args ?? {});

  const load = useCallback(
    () =>
      call(action, JSON.parse(key)).then(
        (value) => setState({ value, problem: '' }),
        (error) => setState((old) => ({ ...old, problem: error.message })),
      ),
    [action, key],
  );
  useEffect(() => {
    load();
  }, [load]);
  useEvents((event) => {
    if (event.type === 'reconnected' || events.includes(event.type)) load();
  });
  return { ...state, load };
}
