import { describe, expect, it } from 'bun:test';
import { largeName } from '../native-name';

describe('largeName', () => {
  it.each([
    ['モンキー・D・ルフィ', 'ルフィ'],
    ['アディオ゠スエルテ', 'スエルテ'],
    ['ナミ', 'ナミ'],
    ['麦わらの一味 (仮)', '麦わらの一味'],
  ])('draws the last part of %s', (ja, large) => {
    expect(largeName(ja)).toBe(large);
  });

  it('draws nothing when there is no name, no Japanese in it, or no room', () => {
    expect(largeName(null)).toBeNull();
    expect(largeName('A・O')).toBeNull();
    expect(largeName('アルティメットバトルシップ')).toBeNull();
  });
});
