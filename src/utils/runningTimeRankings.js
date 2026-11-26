const parseRunningTime = (value) => {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const normalized = String(value).trim().replace(',', '.').replace(/[^\d.-]/g, '');
  const parsed = parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const getTopRunningTimeRankings = (records, limit = 10) =>
  records
    .filter((record) => (record.activityType || 'indoor') === 'walk')
    .map((record) => ({
      id: record.id,
      value: parseRunningTime(record.runningTime),
      date: new Date(record.date),
    }))
    .filter(({ value, date }) => value > 0 && !Number.isNaN(date.getTime()))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit)
    .map(({ value, date }) => ({
      value,
      label: date.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
      }),
    }));
