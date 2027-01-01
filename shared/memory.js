/** Keeps records in memory. The tests use it, and the demo saves it in the browser. */
export class MemoryStore {
  constructor(records = []) {
    this.load(records);
  }

  load(records) {
    this.records = new Map(records.map((r) => [`${r.kind}/${r.id}`, r]));
  }

  // Copies, so nobody changes a record without saving it. A database works like that too.
  get(kind, id) {
    const record = this.records.get(`${kind}/${id}`);
    return record ? structuredClone(record.value) : null;
  }

  put(kind, id, parent, value) {
    this.records.set(`${kind}/${id}`, { kind, id, parent, value: structuredClone(value) });
  }

  remove(kind, id) {
    this.records.delete(`${kind}/${id}`);
  }

  list(kind, parent = '') {
    return [...this.records.values()]
      .filter((r) => r.kind === kind && r.parent === parent)
      .map((r) => structuredClone(r.value));
  }

  counts(user) {
    const all = [...this.records.values()];
    return {
      messages: all.filter((r) => r.kind === 'message' && r.value.from.id === user).length,
      marks: all.filter((r) => r.kind === 'mark' && r.value.by === user).length,
    };
  }
}
