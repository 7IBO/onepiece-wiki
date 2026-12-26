import { describe, expect, test } from 'bun:test';
import { tabFallback } from '../fiche-tabs';

const segments = new Set(['chapters', 'arcs']);

describe('the address of a tab the page does not show', () => {
  test('a renamed tab answers under its new name, for good, whatever the position', () => {
    expect(tabFallback('former-members', segments)).toEqual({ to: 'members', permanent: true });
    expect(tabFallback('former-users', segments)).toEqual({ to: 'users', permanent: true });
  });

  test('a tab that comes with the position goes to the overview for now', () => {
    expect(tabFallback('members', segments)).toEqual({ to: '', permanent: false });
    expect(tabFallback('relations', segments)).toEqual({ to: '', permanent: false });
    expect(tabFallback('gallery', segments)).toEqual({ to: '', permanent: false });
    expect(tabFallback('chapters', segments)).toEqual({ to: '', permanent: false });
  });

  test('anything else is a 404', () => {
    expect(tabFallback('anything', segments)).toBeNull();
  });
});
