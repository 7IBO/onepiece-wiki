import { describe, expect, test } from 'bun:test';
import { type FicheTab, tabFallback } from '../fiche-tabs';

const tab = (id: string): FicheTab => ({ id, label: id, count: null });
const segments = new Set(['chapters', 'arcs']);

describe('the address of a tab the page does not show', () => {
  test('a renamed tab answers under its new name, for good', () => {
    expect(tabFallback([tab(''), tab('members')], 'former-members', segments)).toEqual({
      to: 'members',
      permanent: true,
    });
  });

  test('a renamed tab whose new one is absent goes to the overview', () => {
    expect(tabFallback([tab('')], 'former-users', segments)).toEqual({ to: '', permanent: true });
  });

  test('a tab that comes with the position goes to the overview for now', () => {
    expect(tabFallback([tab('')], 'relations', segments)).toEqual({ to: '', permanent: false });
    expect(tabFallback([tab('')], 'gallery', segments)).toEqual({ to: '', permanent: false });
    expect(tabFallback([tab('')], 'chapters', segments)).toEqual({ to: '', permanent: false });
  });

  test('anything else is a 404', () => {
    expect(tabFallback([tab('')], 'anything', segments)).toBeNull();
  });
});
