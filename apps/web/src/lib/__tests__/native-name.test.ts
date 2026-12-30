import { describe, expect, it } from 'bun:test';
import { bareName, largeName } from '../native-name';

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

describe('bareName', () => {
  it('keeps the first form, without its note, and nothing that is not Japanese', () => {
    expect(bareName('珍獣島 (manga) 伝説の宝島 (anime)')).toBe('珍獣島');
    expect(bareName('N/A')).toBeNull();
    expect(bareName(null)).toBeNull();
  });
});
