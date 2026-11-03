import { describe, expect, it } from '@jest/globals';
import { areWeeklyGoalsComplete, getRecordsForCurrentWeek } from '../weeklyGoals';

describe('getRecordsForCurrentWeek', () => {
  it('keeps saved exercises in the current week when recalculated on a later day', () => {
    const wednesday = new Date(2026, 10, 4, 12);
    const records = [
      { id: 'monday', date: new Date(2026, 10, 2, 9).toISOString() },
      { id: 'wednesday', date: new Date(2026, 10, 4, 8).toISOString() },
      { id: 'sunday', date: new Date(2026, 10, 8, 18).toISOString() },
      { id: 'previous-week', date: new Date(2026, 10, 1, 23).toISOString() },
    ];

    expect(getRecordsForCurrentWeek(records, wednesday).map((record) => record.id)).toEqual([
      'monday',
      'wednesday',
      'sunday',
    ]);
  });

  it('starts a new weekly range on Monday without carrying over the previous week', () => {
    const monday = new Date(2026, 10, 9, 0);
    const records = [
      { id: 'sunday', date: new Date(2026, 10, 8, 23, 59).toISOString() },
      { id: 'monday', date: new Date(2026, 10, 9, 0).toISOString() },
    ];

    expect(getRecordsForCurrentWeek(records, monday).map((record) => record.id)).toEqual(['monday']);
  });
});

describe('areWeeklyGoalsComplete', () => {
  it('requires all indoor weekly goals to be met', () => {
    const goals = { distance: 80, time: 300, calories: 1125 };
    const stats = { totalDistance: 80, totalTime: 300, totalCalories: 1124 };

    expect(areWeeklyGoalsComplete('indoor', stats, goals)).toBe(false);
    expect(areWeeklyGoalsComplete('indoor', { ...stats, totalCalories: 1125 }, goals)).toBe(true);
    expect(areWeeklyGoalsComplete('indoor', {}, { distance: 0, time: 0, calories: 0 })).toBe(false);
  });

  it('requires configured walking goals while ignoring disabled optional goals', () => {
    const goals = { distance: 20, time: 240, calories: 800, steps: 45000, runningTime: 30 };
    const stats = {
      totalDistance: 20,
      totalTime: 240,
      totalCalories: 800,
      totalSteps: 45000,
      totalRunningTime: 29,
    };

    expect(areWeeklyGoalsComplete('walk', stats, goals)).toBe(false);
    expect(areWeeklyGoalsComplete('walk', { ...stats, totalRunningTime: 30 }, goals)).toBe(true);
    expect(areWeeklyGoalsComplete('walk', {
      totalDistance: 20,
      totalTime: 240,
      totalCalories: 800,
      totalSteps: 0,
      totalRunningTime: 0,
    }, { ...goals, steps: 0, runningTime: 0 })).toBe(true);
  });
});
