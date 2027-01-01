import { describe, expect, it } from 'vitest';
import calendar from '../data/holidays.json';
import { festivalOn } from './festivals';

const on = (year, month, day) => festivalOn(new Date(year, month - 1, day));

describe('festivalOn', () => {
  it('celebrates every 1 January, classes or not', () => {
    for (const year of [2027, 2028, 2035]) {
      expect(on(year, 1, 1)).toMatchObject({ greeting: `Happy New Year ${year}!`, effect: 'fireworks' });
    }
  });

  it('greets festivals and the winter break', () => {
    expect(on(2027, 10, 29).greeting).toBe('Happy Diwali!');
    expect(on(2027, 3, 22).effect).toBe('splashes');
    expect(on(2027, 12, 25).greeting).toBe('Merry Christmas!');
    expect(on(2027, 12, 28).greeting).toBe('Enjoy your winter break!');
  });

  it('stays quiet on ordinary and solemn days', () => {
    expect(on(2027, 2, 3)).toBeNull();
    expect(on(2027, 3, 26)).toBeNull(); // Good Friday
    expect(on(2027, 6, 16)).toBeNull(); // Muharram
    expect(on(2027, 10, 2).effect).toBeNull();
  });

  it('has a greeting for every other holiday in the calendar', () => {
    const quiet = ['Good Friday', 'Muharram'];
    const missing = Object.entries(calendar.dated)
      .filter(([key, name]) => !quiet.includes(name) && !festivalOn(new Date(`${key}T12:00:00`)))
      .map(([, name]) => name);
    expect(missing).toEqual([]);
  });
});
