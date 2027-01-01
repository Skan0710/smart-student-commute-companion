import { describe, expect, it } from 'vitest';
import { placeLabel, splitPin, withPin } from './pinnedPlace';

describe('pinned trip ends', () => {
  const home = withPin('Sai Darshan CHS', 19.22912, 72.8567);

  it('keeps the spot with the name and shows only the name', () => {
    expect(splitPin(home)).toEqual({ label: 'Sai Darshan CHS', lat: 19.22912, lon: 72.8567 });
    expect(placeLabel(home)).toBe('Sai Darshan CHS');
    expect(placeLabel('Andheri East')).toBe('Andheri East');
  });
});
