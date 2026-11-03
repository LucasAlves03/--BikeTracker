import { describe, expect, it } from '@jest/globals';
import { buildWeeklyGoalCelebrationData } from '../weeklyGoalCelebrationData';

describe('buildWeeklyGoalCelebrationData', () => {
  const weekStart = new Date(2026, 10, 2, 12);
  const records = [
    {
      id: 'monday-indoor',
      date: new Date(2026, 10, 2, 8).toISOString(),
      activityType: 'indoor',
      time: 60,
      distance: '12,5',
      calories: 400,
    },
    {
      id: 'tuesday-walk',
      date: new Date(2026, 10, 3, 8).toISOString(),
      activityType: 'walk',
      time: 30,
      distance: 3,
      calories: 200,
    },
    {
      id: 'last-week',
      date: new Date(2026, 9, 31, 8).toISOString(),
      activityType: 'indoor',
      time: 120,
      distance: 25,
      calories: 600,
    },
  ];

  it('builds seven weekday buckets and excludes records outside the displayed week', () => {
    const result = buildWeeklyGoalCelebrationData(
      records,
      'days',
      'time',
      'indoor',
      weekStart
    );

    expect(result.points).toHaveLength(7);
    expect(result.points.map((point) => point.value)).toEqual([60, 0, 0, 0, 0, 0, 0]);
    expect(result.totals).toEqual({ distance: 12.5, time: 60, calories: 400 });
    expect(result.sessionsCount).toBe(1);
    expect(result.activityCounts).toEqual({ indoor: 1, walk: 1 });
  });

  it('updates chart and totals for a selected metric, period, and all activities', () => {
    const result = buildWeeklyGoalCelebrationData(
      records,
      'weeks',
      'calories',
      null,
      weekStart
    );

    expect(result.points).toHaveLength(7);
    expect(result.points[6].value).toBe(600);
    expect(result.totals).toEqual({ distance: 40.5, time: 210, calories: 1200 });
    expect(result.sessionsCount).toBe(3);
  });
});
