const PERIOD_COUNT = 7;
const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

const parseMetric = (value) => {
  if (value === null || value === undefined || value === '') return 0;
  const parsed = typeof value === 'number'
    ? value
    : parseFloat(String(value).trim().replace(',', '.').replace(/[^\d.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};

const startOfDay = (date) => {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
};

const startOfWeek = (date) => {
  const result = startOfDay(date);
  const daysFromMonday = result.getDay() === 0 ? 6 : result.getDay() - 1;
  result.setDate(result.getDate() - daysFromMonday);
  return result;
};

const formatDayLabel = (date) =>
  date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');

const getPeriodBuckets = (period, referenceDate) => {
  const anchor = startOfDay(referenceDate);

  if (period === 'days') {
    const weekStart = startOfWeek(anchor);
    return Array.from({ length: PERIOD_COUNT }, (_, index) => {
      const start = new Date(weekStart);
      start.setDate(start.getDate() + index);
      return {
        start,
        end: new Date(start.getTime() + DAY_IN_MILLISECONDS),
        label: formatDayLabel(start),
      };
    });
  }

  if (period === 'weeks') {
    const currentWeekStart = startOfWeek(anchor);
    const firstWeekStart = new Date(currentWeekStart);
    firstWeekStart.setDate(firstWeekStart.getDate() - (PERIOD_COUNT - 1) * 7);
    return Array.from({ length: PERIOD_COUNT }, (_, index) => {
      const start = new Date(firstWeekStart);
      start.setDate(start.getDate() + index * 7);
      const label = start.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      const end = new Date(start);
      end.setDate(end.getDate() + 7);
      return { start, end, label };
    });
  }

  if (period === 'months') {
    const firstMonth = new Date(anchor.getFullYear(), anchor.getMonth() - PERIOD_COUNT + 1, 1);
    return Array.from({ length: PERIOD_COUNT }, (_, index) => {
      const start = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + index, 1);
      const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
      const label = start.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
      return { start, end, label };
    });
  }

  const firstYear = anchor.getFullYear() - PERIOD_COUNT + 1;
  return Array.from({ length: PERIOD_COUNT }, (_, index) => {
    const year = firstYear + index;
    return {
      start: new Date(year, 0, 1),
      end: new Date(year + 1, 0, 1),
      label: String(year).slice(-2),
    };
  });
};

export const buildWeeklyGoalCelebrationData = (
  records,
  period,
  metric,
  activityFilter,
  referenceDate
) => {
  const buckets = getPeriodBuckets(period, referenceDate);
  const firstBucket = buckets[0];
  const lastBucket = buckets[buckets.length - 1];
  const recordsInRange = (Array.isArray(records) ? records : []).filter((record) => {
    const recordTime = new Date(record.date).getTime();
    return Number.isFinite(recordTime) &&
      recordTime >= firstBucket.start.getTime() &&
      recordTime < lastBucket.end.getTime();
  });

  const activityCounts = { indoor: 0, walk: 0 };
  recordsInRange.forEach((record) => {
    const type = record.activityType === 'walk' ? 'walk' : 'indoor';
    activityCounts[type] += 1;
  });

  const selectedRecords = activityFilter
    ? recordsInRange.filter((record) =>
      (record.activityType === 'walk' ? 'walk' : 'indoor') === activityFilter
    )
    : recordsInRange;
  const points = buckets.map((bucket) => {
    const value = selectedRecords.reduce((sum, record) => {
      const recordTime = new Date(record.date).getTime();
      return recordTime >= bucket.start.getTime() && recordTime < bucket.end.getTime()
        ? sum + parseMetric(record[metric])
        : sum;
    }, 0);
    return { label: bucket.label, value };
  });

  return {
    points,
    totals: selectedRecords.reduce(
      (totals, record) => ({
        distance: totals.distance + parseMetric(record.distance),
        time: totals.time + parseMetric(record.time),
        calories: totals.calories + parseMetric(record.calories),
      }),
      { distance: 0, time: 0, calories: 0 }
    ),
    sessionsCount: selectedRecords.length,
    activityCounts,
    totalActivityCount: recordsInRange.length,
  };
};
