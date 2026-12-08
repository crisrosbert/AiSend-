import { describe, it, expect } from 'vitest';
import { buildAudience } from './broadcast-audience';

describe('buildAudience', () => {
  it('handles a headerless "name, number" sheet (numbers in column 2)', () => {
    const r = buildAudience({
      headers: ['shubham shah', '8884355757'],
      rows: [['Amit shah', '8707879485'], ['Nitu', '8303664736']],
    });
    expect(r.contacts).toEqual([
      { phone: '918884355757', name: 'shubham shah' },
      { phone: '918707879485', name: 'Amit shah' },
      { phone: '918303664736', name: 'Nitu' },
    ]);
    expect(r.skipped).toHaveLength(0);
  });

  it('uses a named phone column and name column', () => {
    const r = buildAudience({
      headers: ['Name', 'Mobile'],
      rows: [['Rahul', '+91 98765 43210'], ['Bad', 'abc']],
    });
    expect(r.contacts).toEqual([{ phone: '919876543210', name: 'Rahul' }]);
    expect(r.skipped).toEqual([{ rowNumber: 3, reason: '"abc" is not a valid mobile number' }]);
  });

  it('finds the phone column even when it is not first and has no header', () => {
    const r = buildAudience({
      headers: ['Column 1', 'Column 2'],
      rows: [['x', '9876543210']],
    });
    expect(r.contacts[0].phone).toBe('919876543210');
  });

  it('reports every row as skipped when no column has numbers', () => {
    const r = buildAudience({ headers: ['Name', 'City'], rows: [['A', 'Delhi']] });
    expect(r.contacts).toHaveLength(0);
    expect(r.skipped).toHaveLength(1);
  });

  it('counts duplicates separately from skipped', () => {
    const r = buildAudience({
      headers: ['Phone'],
      rows: [['9876543210'], ['919876543210']],
    });
    expect(r.contacts).toHaveLength(1);
    expect(r.duplicates).toBe(1);
  });
});
