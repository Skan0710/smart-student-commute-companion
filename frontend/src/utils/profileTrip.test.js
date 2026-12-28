import { afterEach, describe, expect, it, vi } from 'vitest';
import { tripFromProfile } from './profileTrip';

const stubStorage = (extras) => vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(extras) });

afterEach(() => vi.unstubAllGlobals());

describe('tripFromProfile', () => {
  it('goes from the home station to the college', () => {
    stubStorage({ home_station: ' Vikhroli ' });
    expect(tripFromProfile({ id: 'a', college_name: 'DJ Sanghvi College of Engineering' }))
      .toEqual({ origin: 'Vikhroli', destination: 'DJ Sanghvi College of Engineering' });
  });

  it('keeps the guest example for whatever is missing', () => {
    stubStorage({});
    expect(tripFromProfile(null)).toEqual({ origin: 'Andheri East', destination: 'IIT Bombay Powai' });
    expect(tripFromProfile({ id: 'a', college_name: 'Not specified' }).destination).toBe('IIT Bombay Powai');
  });
});
