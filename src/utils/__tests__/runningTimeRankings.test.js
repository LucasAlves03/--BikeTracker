import { describe, expect, it } from '@jest/globals';
import { getTopRunningTimeRankings } from '../runningTimeRankings';

describe('getTopRunningTimeRankings', () => {
  it('returns the ten longest walk running times in descending order', () => {
    const times = [45, 43, 21, 35, 21, 45, 38, 34, 20, 41, 46];
    const records = times.map((runningTime, index) => ({
      id: `walk-${index}`,
      activityType: 'walk',
      runningTime,
      date: new Date(2026, 10, index + 1).toISOString(),
    }));

    const rankings = getTopRunningTimeRankings(records);

    expect(rankings).toHaveLength(10);
    expect(rankings.map(({ value }) => value)).toEqual([
      46, 45, 45, 43, 41, 38, 35, 34, 21, 21,
    ]);
  });

  it('excludes non-walk activities and missing running times', () => {
    const records = [
      { activityType: 'indoor', runningTime: 50, date: '2026-11-01' },
      { activityType: 'walk', runningTime: 0, date: '2026-11-02' },
      { activityType: 'walk', runningTime: '42,5', date: '2026-11-03' },
    ];

    expect(getTopRunningTimeRankings(records).map(({ value }) => value)).toEqual([42.5]);
  });
});
