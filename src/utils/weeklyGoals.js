export const WEEKLY_GOALS_KEY = 'weeklyGoalsByType';
export const WEEKLY_CALORIES_GOAL_KEY = 'weeklyCaloriesGoal';
export const COMPLETED_WEEKLY_GOALS_KEY = 'completedWeeklyGoals';

export const DEFAULT_WEEKLY_GOALS = {
  indoor: {
    distance: 80,
    time: 300,
    calories: 1125,
    steps: 0,
    runningTime: 0,
  },
  walk: {
    distance: 20,
    time: 240,
    calories: 800,
    steps: 45000,
    runningTime: 0,
  },
};
export const DEFAULT_WEEKLY_CALORIES_GOAL =
  DEFAULT_WEEKLY_GOALS.indoor.calories + DEFAULT_WEEKLY_GOALS.walk.calories;

export const normalizeStepsGoal = (value) => {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value) : 0;
  const digits = String(value).replace(/[^\d]/g, '');
  return digits ? parseInt(digits, 10) : 0;
};

export const normalizeWeeklyGoals = (savedGoals) => ({
  indoor: {
    ...DEFAULT_WEEKLY_GOALS.indoor,
    ...(savedGoals?.indoor || {}),
    steps: 0,
    runningTime: 0,
  },
  walk: {
    ...DEFAULT_WEEKLY_GOALS.walk,
    ...(savedGoals?.walk || {}),
    steps: normalizeStepsGoal(savedGoals?.walk?.steps ?? DEFAULT_WEEKLY_GOALS.walk.steps),
    runningTime: Number.isFinite(Number(savedGoals?.walk?.runningTime))
      ? Math.max(0, Number(savedGoals.walk.runningTime))
      : DEFAULT_WEEKLY_GOALS.walk.runningTime,
  },
});

export const getMondayOfWeek = (dateValue = new Date()) => {
  const date = new Date(dateValue);
  const daysFromMonday = date.getDay() === 0 ? 6 : date.getDay() - 1;
  const monday = new Date(date);
  monday.setDate(date.getDate() - daysFromMonday);
  monday.setHours(0, 0, 0, 0);
  return monday;
};

export const getNextMondayOfWeek = (dateValue = new Date()) => {
  const nextMonday = getMondayOfWeek(dateValue);
  nextMonday.setDate(nextMonday.getDate() + 7);
  return nextMonday;
};

export const getRecordsForCurrentWeek = (records, dateValue = new Date()) => {
  const weekStart = getMondayOfWeek(dateValue).getTime();
  const weekEnd = getNextMondayOfWeek(dateValue).getTime();

  return records.filter((record) => {
    const recordTime = new Date(record.date).getTime();
    return Number.isFinite(recordTime) && recordTime >= weekStart && recordTime < weekEnd;
  });
};

export const getRecordsForLastSevenDays = (records, dateValue = new Date()) => {
  const start = new Date(dateValue);
  if (!Number.isFinite(start.getTime())) return [];

  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 6);

  const end = new Date(dateValue);
  end.setHours(23, 59, 59, 999);

  return records.filter((record) => {
    const recordTime = new Date(record.date).getTime();
    return Number.isFinite(recordTime) && recordTime >= start.getTime() && recordTime <= end.getTime();
  });
};

export const getCombinedCaloriesForLastSevenDays = (records, dateValue = new Date()) =>
  getRecordsForLastSevenDays(records, dateValue).reduce((total, record) => {
    const activityType = record.activityType || 'indoor';
    if (activityType !== 'indoor' && activityType !== 'walk') return total;

    const calories = Number.parseFloat(String(record.calories ?? 0).trim().replace(',', '.'));
    return total + (Number.isFinite(calories) ? calories : 0);
  }, 0);

export const getWalkingStepsForLastSevenDays = (records, dateValue = new Date()) =>
  getRecordsForLastSevenDays(records, dateValue).reduce((total, record) => {
    if (record.activityType !== 'walk') return total;
    return total + normalizeStepsGoal(record.steps);
  }, 0);

const getGoalNumber = (value) => {
  const parsed = Number(String(value ?? 0).trim().replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
};

export const areWeeklyGoalsComplete = (_type, stats, goals) => {
  const requiredMetrics = [
    ['totalDistance', 'distance'],
    ['totalTime', 'time'],
    ['totalCalories', 'calories'],
  ];

  const activeGoals = requiredMetrics.filter(([, goalKey]) => getGoalNumber(goals[goalKey]) > 0);
  return activeGoals.length > 0 && activeGoals.every(([statKey, goalKey]) =>
    getGoalNumber(stats[statKey]) >= getGoalNumber(goals[goalKey])
  );
};
