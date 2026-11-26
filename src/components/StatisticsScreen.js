import React, { useState, useContext, useMemo, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Modal,
  TouchableOpacity,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { BikeContext } from '../context/BikeContext';
import { listExerciseRecords } from '../utils/exerciseStorage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COMPLETED_WEEKLY_GOALS_KEY } from '../utils/weeklyGoals';
import { getTopRunningTimeRankings } from '../utils/runningTimeRankings';
import Ionicons from '@expo/vector-icons/Ionicons';


const ACTIVITY_COLORS = {
  indoor: '#F97316',
  walk: '#7DD3FC',
};
const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const hexToRgba = (hex, alpha) => {
  const normalized = hex.replace('#', '');
  const r = parseInt(normalized.substring(0, 2), 16);
  const g = parseInt(normalized.substring(2, 4), 16);
  const b = parseInt(normalized.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const WEEKLY_TREND_METRICS = [
  { key: 'distance', label: 'Distância', unit: 'km', color: '#668DC4' },
  { key: 'time', label: 'Tempo', unit: 'min', color: '#62A77C' },
  { key: 'runningTime', label: 'Corrida', unit: 'min', color: '#22D3EE' },
  { key: 'calories', label: 'Calorias', unit: 'kcal', color: '#C95C5C' },
  { key: 'speed', label: 'Velocidade', unit: 'km/h', color: '#624E8C' },
];
const MONTHLY_CHART_SERIES = [
  { key: 'walk', label: 'Caminhada', color: ACTIVITY_COLORS.walk },
  { key: 'indoor', label: 'Bicicleta', color: ACTIVITY_COLORS.indoor },
];
const PERSONAL_BEST_CHART_SERIES = [
  { key: 'value', label: 'Tempo de corrida', color: '#22D3EE' },
];

const formatCompactNumber = (value) => {
  const numeric = Math.max(0, Number(value) || 0);
  if (numeric < 10000) return `${Math.round(numeric).toLocaleString('pt-BR')}`;

  const compact = numeric / 1000;
  return `${compact.toFixed(1).replace('.0', '')}k`;
};

const formatTotalDistance = (value) =>
  `${Math.round(Number(value) || 0).toLocaleString('pt-BR')}km`;

const formatMonthlyCalories = (value) => {
  const calories = Math.max(0, Math.round(Number(value) || 0));
  if (calories >= 1000) return `${(calories / 1000).toFixed(1).replace('.0', '')}Kg`;
  return calories.toLocaleString('pt-BR');
};

const LightweightBarChart = React.memo(function LightweightBarChart({ points, series, onSelect }) {
  const maximum = Math.max(
    1,
    ...points.flatMap((point) => series.map(({ key }) => Number(point[key]) || 0))
  );

  return (
    <View style={styles.lightweightChart}>
      <View style={styles.lightweightChartPlot}>
        {points.map((point, index) => (
          <TouchableOpacity
            key={`${point.label}-${index}`}
            style={styles.lightweightChartColumn}
            onPress={() => onSelect?.(point, index)}
            activeOpacity={0.75}
            accessibilityRole={onSelect ? 'button' : undefined}
            accessibilityLabel={`${point.label}: ${series
              .map(({ key, label }) => `${label || key} ${point[key] || 0}`)
              .join(', ')}`}
          >
            <View style={styles.lightweightChartBars}>
              {series.map(({ key, color }) => {
                const value = Number(point[key]) || 0;
                const height = value > 0 ? Math.max(3, (value / maximum) * 124) : 2;
                return (
                  <View
                    key={key}
                    style={[
                      styles.lightweightChartBar,
                      { height, backgroundColor: color },
                    ]}
                  />
                );
              })}
            </View>
            <Text numberOfLines={1} style={styles.lightweightChartLabel}>
              {point.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      {series.length > 1 && (
        <View style={styles.lightweightChartLegend}>
          {series.map(({ key, label, color }) => (
            <View key={key} style={styles.lightweightChartLegendItem}>
              <View style={[styles.lightweightChartLegendDot, { backgroundColor: color }]} />
              <Text style={styles.lightweightChartLegendText}>{label}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
});

function CompletedWeeklyGoalsSection({
  entries,
  weekCount,
  formatWeekRange,
  formatTotalMinutes,
  onShowHistory,
}) {
  const parseValue = (value) => {
    if (value === null || value === undefined || value === '') return 0;
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    const parsed = parseFloat(String(value).trim().replace(',', '.').replace(/[^\d.-]/g, ''));
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const formatDistance = (value) =>
    `${parseValue(value).toLocaleString('pt-BR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })} km`;
  const formatCalories = (value) =>
    `${Math.round(parseValue(value)).toLocaleString('pt-BR')} kcal`;
  const formatGoalMetric = (key, value) => {
    if (key === 'distance') return formatDistance(value);
    if (key === 'time') return formatTotalMinutes(parseValue(value));
    return formatCalories(value);
  };

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeadingRow}>
        <View>
          <Text style={styles.sectionEyebrow}>SEMANAS CONCLUÍDAS</Text>
          <Text style={styles.dashboardSectionTitle}>Metas semanais concluídas</Text>
        </View>
      </View>

      {entries.length === 0 ? (
        <View style={styles.completedGoalsEmpty}>
          <Ionicons name="ribbon-outline" size={26} color="#C6F432" />
          <Text style={styles.completedGoalsEmptyText}>
            Suas metas concluídas vão ficar registradas aqui.
          </Text>
        </View>
      ) : (
        entries.slice(0, 3).map((entry) => {
          const metrics = [
            { key: 'distance', label: 'Distância' },
            { key: 'time', label: 'Tempo ativo' },
            { key: 'calories', label: 'Calorias' },
          ].filter(({ key }) => parseValue(entry.goals?.[key]) > 0);
          const activityLabel = entry.type === 'walk' ? 'Caminhada' : 'Bicicleta ergométrica';

          return (
            <View
              key={entry.id || `${entry.weekStart}-${entry.type}`}
              style={styles.completedGoalEntry}
            >
              <View style={styles.completedGoalEntryHeader}>
                <View style={styles.completedGoalIcon}>
                  <Ionicons name="trophy-outline" size={21} color="#17191B" />
                </View>
                <View style={styles.completedGoalEntryCopy}>
                  <Text style={styles.completedGoalActivity}>{activityLabel}</Text>
                  <Text style={styles.completedGoalWeek}>
                    {formatWeekRange(entry.weekStart, entry.weekEnd)}
                  </Text>
                </View>
                <Ionicons name="checkmark-circle" size={23} color="#C6F432" />
              </View>

              <View style={styles.completedGoalMetrics}>
                {metrics.map(({ key, label }, index) => (
                  <View
                    key={key}
                    style={[
                      styles.completedGoalMetric,
                      index < metrics.length - 1 && styles.completedGoalMetricDivider,
                    ]}
                  >
                    <Text style={styles.completedGoalMetricLabel}>{label}</Text>
                    <Text style={styles.completedGoalMetricValue}>
                      {formatGoalMetric(key, entry.stats?.[`total${key[0].toUpperCase()}${key.slice(1)}`])}
                    </Text>
                    <Text style={styles.completedGoalMetricTarget}>
                      meta {formatGoalMetric(key, entry.goals?.[key])}
                    </Text>
                  </View>
                ))}
              </View>

              <View style={styles.completedGoalFooter}>
                <Ionicons name="fitness-outline" size={15} color="#94A3B8" />
                <Text style={styles.completedGoalSessions}>
                  {Number(entry.stats?.sessionsCount) || 0} exercícios na semana
                </Text>
                <Text style={styles.completedGoalStatus}>Meta concluída</Text>
              </View>
            </View>
          );
        })
      )}

      {weekCount > 0 && (
        <TouchableOpacity
          style={styles.completedGoalsMoreButton}
          onPress={onShowHistory}
          accessibilityRole="button"
        >
          <Text style={styles.completedGoalsMoreText}>
            Ver histórico de {weekCount} {weekCount === 1 ? 'semana' : 'semanas'}
          </Text>
          <Ionicons name="arrow-forward" size={16} color="#C6F432" />
        </TouchableOpacity>
      )}
    </View>
  );
}

function CompletedWeekDetail({ week, formatTotalMinutes }) {
  const formatNumber = (value, fractionDigits = 0) =>
    Number(value || 0).toLocaleString('pt-BR', {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    });
  const activityLabels = (week.activityTypes || []).map((type) =>
    type === 'walk' ? 'Caminhada' : 'Bicicleta ergométrica'
  );
  const activityLabel = activityLabels.length > 1
    ? `${activityLabels.slice(0, -1).join(', ')} e ${activityLabels[activityLabels.length - 1]}`
    : activityLabels[0] || 'Atividades';
  const metrics = [
    {
      key: 'time',
      label: 'Tempo ativo',
      value: formatTotalMinutes(week.time),
      icon: 'time-outline',
      color: '#62A77C',
    },
    {
      key: 'runningTime',
      label: 'Tempo de corrida',
      value: formatTotalMinutes(week.runningTime),
      icon: 'walk-outline',
      color: '#7DD3FC',
    },
    {
      key: 'distance',
      label: 'Distância',
      value: `${formatNumber(week.distance, 1)} km`,
      icon: 'map-outline',
      color: '#668DC4',
    },
    {
      key: 'calories',
      label: 'Calorias',
      value: `${formatNumber(week.calories)} kcal`,
      icon: 'flame-outline',
      color: '#F87171',
    },
    {
      key: 'steps',
      label: 'Passos',
      value: formatNumber(week.steps),
      icon: 'footsteps-outline',
      color: '#C6F432',
    },
    {
      key: 'averageSpeed',
      label: 'Velocidade média',
      value: `${formatNumber(week.averageSpeed, 1)} km/h`,
      icon: 'speedometer-outline',
      color: '#C4B5FD',
    },
  ];

  return (
    <ScrollView
      contentContainerStyle={styles.completedWeekDetailContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.completedWeekHero}>
        <View style={styles.completedWeekHeroHeading}>
          <View style={styles.completedWeekHeroIcon}>
            <Ionicons name="trophy" size={25} color="#17191B" />
          </View>
          <View style={styles.completedWeekHeroCopy}>
            <Text style={styles.completedWeekHeroTitle}>Semana concluída</Text>
            <Text style={styles.completedWeekHeroActivity}>{activityLabel}</Text>
          </View>
          <Ionicons name="checkmark-circle" size={24} color="#C6F432" />
        </View>
        <View style={styles.completedWeekHeroSessions}>
          <Text style={styles.completedWeekHeroSessionCount}>
            {formatNumber(week.sessions)}
          </Text>
          <Text style={styles.completedWeekHeroSessionLabel}>
            {week.sessions === 1 ? 'exercício registrado' : 'exercícios registrados'}
          </Text>
        </View>
      </View>

      <Text style={styles.completedWeekDetailHeading}>Seu resumo da semana</Text>
      <View style={styles.completedWeekDetailGrid}>
        {metrics.map((metric) => (
          <View
            key={metric.key}
            style={[
              styles.completedWeekDetailMetric,
              { borderLeftColor: metric.color },
            ]}
          >
            <View style={[styles.completedWeekDetailMetricIcon, { backgroundColor: `${metric.color}22` }]}>
              <Ionicons name={metric.icon} size={19} color={metric.color} />
            </View>
            <Text style={styles.completedWeekDetailMetricLabel}>{metric.label}</Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={styles.completedWeekDetailMetricValue}
            >
              {metric.value}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

export default function StatisticsScreen() {
  const router = useRouter();
  const [records, setRecords] = useState([]);
  const [filterType, setFilterType] = useState('all');
  const [compareMetric, setCompareMetric] = useState('distance');
  const [frequencyType, setFrequencyType] = useState('indoor');
  const [selectedMonths, setSelectedMonths] = useState({});
  const [completedWeeks, setCompletedWeeks] = useState([]);
  const [showCompletedWeeks, setShowCompletedWeeks] = useState(false);
  const [selectedCompletedWeek, setSelectedCompletedWeek] = useState(null);
  const [selectedMonthlyYear, setSelectedMonthlyYear] = useState(null);
  const [selectedMonthlyPoint, setSelectedMonthlyPoint] = useState(null);
  const [selectedWeeklyPoint, setSelectedWeeklyPoint] = useState(null);
  const [selectedPersonalBest, setSelectedPersonalBest] = useState(null);
  const [headerHeight, setHeaderHeight] = useState(0);
  const { refreshTrigger } = useContext(BikeContext);
  const loadedRefreshTriggerRef = useRef(null);

  useFocusEffect(
    React.useCallback(() => {
      if (loadedRefreshTriggerRef.current === refreshTrigger) return;

      Promise.all([loadRecords(), loadCompletedWeeks()]).then((results) => {
        if (results.every(Boolean)) loadedRefreshTriggerRef.current = refreshTrigger;
      });
    }, [refreshTrigger])
  );

  const loadRecords = async () => {
    try {
      const savedRecords = await listExerciseRecords();
      setRecords(savedRecords);
      return true;
    } catch (error) {
      console.error('Error loading records:', error);
      return false;
    }
  };

  const loadCompletedWeeks = async () => {
    try {
      const savedWeeks = await AsyncStorage.getItem(COMPLETED_WEEKLY_GOALS_KEY);
      const parsedWeeks = savedWeeks ? JSON.parse(savedWeeks) : [];
      setCompletedWeeks(Array.isArray(parsedWeeks) ? parsedWeeks : []);
      return true;
    } catch (error) {
      console.error('Error loading completed weeks:', error);
      return false;
    }
  };

  const parseMetricNumber = (value) => {
    if (value === null || value === undefined || value === '') return 0;
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    const normalized = String(value).trim().replace(',', '.').replace(/[^\d.-]/g, '');
    const parsed = parseFloat(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const getRecordType = (record) => record.activityType || 'indoor';
  const getDayKey = (dateValue) => {
    const date = new Date(dateValue);
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const day = `${date.getDate()}`.padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
  const getMonthKey = (dateValue) => {
    const date = new Date(dateValue);
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    return `${year}-${month}`;
  };
  const getDateFromMonthKey = (monthKey) => {
    const [year, month] = monthKey.split('-').map(Number);
    return new Date(year, month - 1, 1);
  };
  const formatMonthLabel = (monthKey) =>
    getDateFromMonthKey(monthKey).toLocaleDateString('pt-BR', {
      month: 'short',
      year: 'numeric',
    });

  const selectedTrendMetric = WEEKLY_TREND_METRICS.find((metric) => metric.key === compareMetric)
    || WEEKLY_TREND_METRICS[0];

  const weeklyTrendData = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(today);
    start.setDate(today.getDate() - 6);
    const sourceRecords = filterType === 'all'
      ? records
      : records.filter((record) => getRecordType(record) === filterType);
    const recordsByDay = new Map();

    sourceRecords.forEach((record) => {
      const recordDate = new Date(record.date);
      if (Number.isNaN(recordDate.getTime())) return;

      const dayKey = getDayKey(recordDate);
      const dayRecords = recordsByDay.get(dayKey) || [];
      dayRecords.push(record);
      recordsByDay.set(dayKey, dayRecords);
    });

    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      const dayKey = getDayKey(date);
      const dayRecords = recordsByDay.get(dayKey) || [];
      const total = dayRecords.reduce(
        (sum, record) => sum + parseMetricNumber(record[selectedTrendMetric.key]),
        0
      );
      const value = selectedTrendMetric.key === 'speed' && dayRecords.length > 0
        ? total / dayRecords.length
        : total;

      return {
        value: selectedTrendMetric.key === 'speed' ? value : Number(value.toFixed(1)),
        exerciseCount: dayRecords.length,
        label: date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '').slice(0, 3),
      };
    });
  }, [records, filterType, selectedTrendMetric.key]);

  const runningTimePersonalBests = useMemo(() => {
    return getTopRunningTimeRankings(records);
  }, [records]);

  const weeklyTrendAverage = useMemo(() => {
    const exerciseCount = weeklyTrendData.reduce((sum, point) => sum + point.exerciseCount, 0);
    const total = weeklyTrendData.reduce(
      (sum, point) => sum + point.value * (selectedTrendMetric.key === 'speed' ? point.exerciseCount : 1),
      0
    );
    return exerciseCount > 0 ? total / exerciseCount : 0;
  }, [weeklyTrendData, selectedTrendMetric.key]);
  const activeWeeklyPoint = weeklyTrendData.find(
    (point) => point.label === selectedWeeklyPoint
  );

  const weeklyTrendDescription = `Média de ${selectedTrendMetric.label.toLowerCase()} por exercício`;
  const formatRunningTime = (minutes) =>
    `${Number(minutes).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} min`;

  const monthlySummary = useMemo(() => {
    const now = new Date();
    const month = now.getMonth();
    const year = now.getFullYear();
    const sourceRecords = (filterType === 'all'
      ? records
      : records.filter((record) => getRecordType(record) === filterType)
    ).filter((record) => {
      const recordDate = new Date(record.date);
      return recordDate.getMonth() === month && recordDate.getFullYear() === year;
    });

    return {
      sessions: sourceRecords.length,
      runningTime: sourceRecords.reduce((sum, record) => sum + parseMetricNumber(record.runningTime), 0),
      calories: sourceRecords.reduce((sum, record) => sum + parseMetricNumber(record.calories), 0),
      steps: sourceRecords.reduce((sum, record) => {
        const value = typeof record.steps === 'number'
          ? record.steps
          : parseInt(String(record.steps || '').replace(/[^\d]/g, ''), 10) || 0;
        return sum + value;
      }, 0),
    };
  }, [records, filterType]);

  const monthlyExerciseYears = useMemo(() => {
    const years = new Set([new Date().getFullYear()]);
    records.forEach((record) => {
      const date = new Date(record.date);
      if (!Number.isNaN(date.getTime())) years.add(date.getFullYear());
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [records]);

  const activeMonthlyYear = monthlyExerciseYears.includes(selectedMonthlyYear)
    ? selectedMonthlyYear
    : monthlyExerciseYears[0];

  const monthlyExerciseChartData = useMemo(() => {
    const totalsByMonth = Array.from({ length: 12 }, () => ({ indoor: 0, walk: 0 }));

    records.forEach((record) => {
      const date = new Date(record.date);
      const type = getRecordType(record);
      if (date.getFullYear() === activeMonthlyYear && (type === 'indoor' || type === 'walk')) {
        totalsByMonth[date.getMonth()][type] += 1;
      }
    });

    return {
      labels: Array.from({ length: 12 }, (_, monthIndex) =>
        new Date(activeMonthlyYear, monthIndex, 1)
          .toLocaleDateString('pt-BR', { month: 'short' })
          .replace('.', '')
      ),
      datasets: [
        {
          data: totalsByMonth.map((month) => month.walk),
          color: () => ACTIVITY_COLORS.walk,
          strokeWidth: 3,
        },
        {
          data: totalsByMonth.map((month) => month.indoor),
          color: () => ACTIVITY_COLORS.indoor,
          strokeWidth: 3,
        },
      ],
      legend: ['Caminhada', 'Bic. Ergométrica'],
    };
  }, [records, activeMonthlyYear]);
  const monthlyExerciseChartPoints = useMemo(
    () =>
      monthlyExerciseChartData.labels.map((label, index) => ({
        label,
        walk: monthlyExerciseChartData.datasets[0].data[index],
        indoor: monthlyExerciseChartData.datasets[1].data[index],
      })),
    [monthlyExerciseChartData]
  );
  const weeklyChartSeries = useMemo(
    () => [{ key: 'value', color: selectedTrendMetric.color, label: selectedTrendMetric.label }],
    [selectedTrendMetric]
  );
  const handleWeeklyPointSelect = React.useCallback((point) => {
    setSelectedWeeklyPoint(point.label);
  }, []);
  const handleMonthlyPointSelect = React.useCallback((point, index) => {
    const selectedMonth = new Date(activeMonthlyYear, index, 1);
    setSelectedMonthlyPoint({
      label: selectedMonth.toLocaleDateString('pt-BR', {
        month: 'long',
        year: 'numeric',
      }),
      walk: point.walk,
      indoor: point.indoor,
    });
  }, [activeMonthlyYear]);
  const handlePersonalBestSelect = React.useCallback((point) => {
    setSelectedPersonalBest(point);
  }, []);

  const formatWeeklyTrendValue = (value, metric) => {
    const numeric = parseMetricNumber(value);
    if (metric.key === 'calories' && numeric > 1000) {
      return `${(numeric / 1000).toFixed(1).replace('.0', '')}kg`;
    }
    return `${numeric.toFixed(1)} ${metric.unit}`;
  };

  const getAvailableMonths = (type) => {
    const monthSet = new Set();
    monthSet.add(getMonthKey(new Date()));

    const typeRecords = records.filter((record) => getRecordType(record) === type);
    typeRecords.forEach((record) => monthSet.add(getMonthKey(record.date)));

    return Array.from(monthSet).sort((a, b) => b.localeCompare(a));
  };

  const buildMonthHeatmap = (type, monthKey) => {
    const dayCount = {};

    records
      .filter((record) => getRecordType(record) === type)
      .forEach((record) => {
        const key = getDayKey(record.date);
        dayCount[key] = (dayCount[key] || 0) + 1;
      });

    const targetMonth = getDateFromMonthKey(monthKey);
    const monthStart = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), 1);
    const monthEnd = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0);
    const gridStart = new Date(monthStart);
    gridStart.setDate(monthStart.getDate() - monthStart.getDay());
    const gridEnd = new Date(monthEnd);
    gridEnd.setDate(monthEnd.getDate() + (6 - monthEnd.getDay()));
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const cells = [];
    const cursor = new Date(gridStart);
    while (cursor.getTime() <= gridEnd.getTime()) {
      const key = getDayKey(cursor);
      cells.push({
        key: `${type}-${key}`,
        dayKey: key,
        day: cursor.getDate(),
        count: dayCount[key] || 0,
        isCurrentMonth: cursor.getMonth() === targetMonth.getMonth(),
        isFuture: cursor.getTime() > today.getTime(),
      });
      cursor.setDate(cursor.getDate() + 1);
    }

    const maxCount = Math.max(
      ...cells.filter((cell) => cell.isCurrentMonth).map((cell) => cell.count),
      0
    );
    const rows = [];
    for (let i = 0; i < cells.length; i += 7) {
      rows.push(cells.slice(i, i + 7));
    }

    return { rows, maxCount };
  };

  const getHeatColor = (count, maxCount, baseColor, isCurrentMonth, isFuture) => {
    if (!isCurrentMonth) return '#F8FAFC';
    if (isFuture) return '#F1F5F9';
    if (count === 0 || maxCount === 0) return '#E2E8F0';
    return hexToRgba(baseColor, 1);
  };
  const navigateToHistoryDate = (dayKey, type) => {
    router.navigate({
      pathname: '/(tabs)/history',
      params: {
        highlightDate: dayKey,
        highlightType: type,
        highlightRequestId: Date.now(),
      },
    });
  };
  const lifetimeStats = useMemo(
    () =>
      records.reduce(
        (totals, record) => ({
          exercises: totals.exercises + 1,
          time: totals.time + parseMetricNumber(record.time),
          runningTime: totals.runningTime + parseMetricNumber(record.runningTime),
          calories: totals.calories + parseMetricNumber(record.calories),
          distance: totals.distance + parseMetricNumber(record.distance),
        }),
        { exercises: 0, time: 0, runningTime: 0, calories: 0, distance: 0 }
      ),
    [records]
  );

  const firstSessionDate = useMemo(() => {
    let oldestDate = null;

    records.forEach((record) => {
      const currentDate = new Date(record.date);
      if (Number.isNaN(currentDate.getTime())) return;
      if (!oldestDate || currentDate.getTime() < oldestDate.getTime()) {
        oldestDate = currentDate;
      }
    });

    return oldestDate;
  }, [records]);

  const sinceLabel = firstSessionDate
    ? `Desde ${firstSessionDate.toLocaleDateString('pt-BR')}`
    : 'Desde --';
  const formatTotalMinutes = (totalMinutes) => {
    const minutes = Math.max(0, Math.round(totalMinutes));
    if (minutes < 60) return `${minutes}m`;

    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;

    if (remainingMinutes === 0) return `${hours}h`;
    return `${hours}h ${remainingMinutes}m`;
  };
  const formatTotalCalories = (totalCalories) => {
    const calories = Math.max(0, Math.round(totalCalories));
    if (calories >= 1000) {
      const caloriesInKg = calories / 1000;
      return `${caloriesInKg.toLocaleString('pt-BR', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })}kg`;
    }
    return `${calories.toLocaleString('pt-BR')} kcal`;
  };

  const completedWeekSummaries = useMemo(() => {
    const summaries = new Map();
    completedWeeks.forEach((completion) => {
      const current = summaries.get(completion.weekStart) || {
        weekStart: completion.weekStart,
        weekEnd: completion.weekEnd,
        sessions: 0,
        time: 0,
        runningTime: 0,
        distance: 0,
        calories: 0,
        steps: 0,
        averageSpeedTotal: 0,
        averageSpeedSessions: 0,
        activityTypes: [],
      };
      current.weekEnd = completion.weekEnd;
      const sessionCount = Number(completion.stats?.sessionsCount) || 0;
      current.sessions += sessionCount;
      current.time += parseMetricNumber(completion.stats?.totalTime);
      current.runningTime += parseMetricNumber(completion.stats?.totalRunningTime);
      current.distance += parseMetricNumber(completion.stats?.totalDistance);
      current.calories += parseMetricNumber(completion.stats?.totalCalories);
      current.steps += parseMetricNumber(completion.stats?.totalSteps);
      current.averageSpeedTotal += parseMetricNumber(completion.stats?.averageSpeed) * sessionCount;
      current.averageSpeedSessions += sessionCount;
      if (completion.type && !current.activityTypes.includes(completion.type)) {
        current.activityTypes.push(completion.type);
      }
      summaries.set(completion.weekStart, current);
    });
    return Array.from(summaries.values())
      .map((week) => ({
        ...week,
        averageSpeed: week.averageSpeedSessions > 0
          ? week.averageSpeedTotal / week.averageSpeedSessions
          : 0,
      }))
      .sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  }, [completedWeeks]);

  const completedGoalEntries = useMemo(
    () => [...completedWeeks].sort((a, b) => b.weekStart.localeCompare(a.weekStart)),
    [completedWeeks]
  );

  const formatCompletedWeekRange = (weekStart, weekEnd) => {
    const formatDate = (value) => new Date(value).toLocaleDateString('pt-BR', {
      day: 'numeric',
      month: 'short',
    }).replace('.', '');
    const lastDay = new Date(weekEnd);
    lastDay.setDate(lastDay.getDate() - 1);
    return `${formatDate(weekStart)} - ${formatDate(lastDay)}`;
  };

  const yourStatsCards = [
    {
      key: 'exercises',
      label: 'Total de exercícios',
      value: `${lifetimeStats.exercises}`,
      icon: 'fitness-outline',
      color: '#624E8C',
      progress: Math.min(lifetimeStats.exercises / 30, 1),
    },
    {
      key: 'time',
      label: 'Tempo gasto em exercícios',
      value: formatTotalMinutes(lifetimeStats.time),
      icon: 'time-outline',
      color: '#62A77C',
      progress: Math.min(lifetimeStats.time / 1200, 1),
    },
    {
      key: 'runningTime',
      label: 'Tempo de corrida',
      value: formatTotalMinutes(lifetimeStats.runningTime),
      icon: 'walk-outline',
      color: '#0E7490',
      progress: Math.min(lifetimeStats.runningTime / 600, 1),
    },
    {
      key: 'calories',
      label: 'Calorias queimadas',
      value: formatTotalCalories(lifetimeStats.calories),
      icon: 'flame-outline',
      color: '#C95C5C',
      progress: Math.min(lifetimeStats.calories / 10000, 1),
    },
    {
      key: 'distance',
      label: 'Distância total percorrida',
      value: formatTotalDistance(lifetimeStats.distance),
      icon: 'map-outline',
      color: '#668DC4',
      progress: Math.min(lifetimeStats.distance / 500, 1),
    },
  ];
  return (
    <View style={styles.container}>
      <Modal
        visible={showCompletedWeeks}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => {
          if (selectedCompletedWeek) {
            setSelectedCompletedWeek(null);
          } else {
            setShowCompletedWeeks(false);
          }
        }}
      >
        <View style={styles.completedWeekModal}>
          <View style={styles.completedWeekModalHeader}>
            <View style={styles.completedWeekModalHeading}>
              {selectedCompletedWeek && (
                <TouchableOpacity
                  style={styles.completedWeekBackButton}
                  onPress={() => setSelectedCompletedWeek(null)}
                >
                  <Ionicons name="arrow-back" size={20} color="#E2E8F0" />
                </TouchableOpacity>
              )}
              <View>
                <Text style={styles.completedWeekModalEyebrow}>
                  {selectedCompletedWeek ? 'META SEMANAL CONCLUÍDA' : 'HISTÓRICO'}
                </Text>
                <Text style={styles.completedWeekModalTitle}>
                  {selectedCompletedWeek
                    ? formatCompletedWeekRange(selectedCompletedWeek.weekStart, selectedCompletedWeek.weekEnd)
                    : 'Semanas concluídas'}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.completedWeekCloseButton}
              onPress={() => {
                setSelectedCompletedWeek(null);
                setShowCompletedWeeks(false);
              }}
            >
              <Ionicons name="close" size={22} color="#E2E8F0" />
            </TouchableOpacity>
          </View>
          {selectedCompletedWeek ? (
            <CompletedWeekDetail
              week={selectedCompletedWeek}
              formatTotalMinutes={formatTotalMinutes}
            />
          ) : (
            <ScrollView
              contentContainerStyle={styles.completedWeekList}
              showsVerticalScrollIndicator={false}
            >
              {completedWeekSummaries.map((week) => (
                <TouchableOpacity
                  key={week.weekStart}
                  style={styles.completedWeekListItem}
                  onPress={() => setSelectedCompletedWeek(week)}
                >
                  <View style={styles.completedWeekListIcon}>
                    <Ionicons name="checkmark-circle-outline" size={27} color="#FFFFFF" />
                  </View>
                  <View style={styles.completedWeekListCopy}>
                    <Text style={styles.completedWeekListDate}>
                      {formatCompletedWeekRange(week.weekStart, week.weekEnd)}
                    </Text>
                    <Text style={styles.completedWeekListSessions}>
                      {week.sessions} exercícios concluídos
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>
      </Modal>
      <View
        style={styles.header}
        onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}
      >
        <Text style={styles.headerTitle}>Estatísticas</Text>
        <Text style={styles.headerSubtitle}>Insights das suas sessões</Text>
      </View>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: headerHeight + 24,
            paddingBottom: 111,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.section}>
          <View style={styles.yourStatsHeaderRow}>
            <Text style={styles.sectionTitle}>Seu Histórico</Text>
            <Text style={styles.yourStatsSince}>{sinceLabel}</Text>
          </View>
          <View style={styles.yourStatsRow}>
            {yourStatsCards.map((card) => (
              <View style={[styles.yourStatsCard, { backgroundColor: card.color }]} key={card.key}>
                <View style={styles.yourStatsContent}>
                  <View style={styles.yourStatsHeader}>
                    <Text style={styles.yourStatsLabel} numberOfLines={2}>{card.label}</Text>
                    <View style={styles.yourStatsIcon}>
                      <Ionicons name={card.icon} size={31} color="#FFFFFF" />
                    </View>
                  </View>
                  <Text style={styles.yourStatsValue}>{card.value}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.filterSection}>
          {['all', 'indoor', 'walk'].map((type) => (
            <TouchableOpacity
              key={type}
              style={[styles.filterButton, filterType === type && styles.filterButtonActive]}
              onPress={() => setFilterType(type)}
            >
              <Text numberOfLines={1} style={[styles.filterText, filterType === type && styles.filterTextActive]}>
                {type === 'all' ? 'Todos' : type === 'indoor' ? 'Bic. Ergométrica' : 'Caminhada'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeadingRow}>
            <View>
              <Text style={styles.sectionEyebrow}>ÚLTIMOS 7 DIAS</Text>
              <Text style={styles.dashboardSectionTitle}>Ritmo da semana</Text>
            </View>
            <Text style={styles.sectionMeta}>{selectedTrendMetric.unit}</Text>
          </View>
          <View style={styles.metricTabs}>
            {WEEKLY_TREND_METRICS.map((metric) => (
              <TouchableOpacity
                key={metric.key}
                style={[styles.metricTab, compareMetric === metric.key && styles.metricTabActive]}
                onPress={() => setCompareMetric(metric.key)}
              >
                <Text style={[styles.metricTabText, compareMetric === metric.key && styles.metricTabTextActive]}>
                  {metric.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.trendCard}>
            <Text style={styles.trendSummary}>
              {formatWeeklyTrendValue(
                selectedTrendMetric.key === 'speed'
                  ? weeklyTrendAverage
                  : weeklyTrendData.reduce((sum, point) => sum + point.value, 0),
                selectedTrendMetric
              )}{selectedTrendMetric.key === 'speed' ? ' de média' : ''} nos últimos 7 dias
            </Text>
            {activeWeeklyPoint && (
              <Text style={styles.chartSelectedValue}>
                {activeWeeklyPoint.label}: {formatWeeklyTrendValue(activeWeeklyPoint.value, selectedTrendMetric)}
              </Text>
            )}
            <LightweightBarChart
              points={weeklyTrendData}
              series={weeklyChartSeries}
              onSelect={handleWeeklyPointSelect}
            />
            <Text style={styles.trendCaption}>
              {weeklyTrendDescription}: {formatWeeklyTrendValue(weeklyTrendAverage, selectedTrendMetric)}
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeadingRow}>
            <View>
              <Text style={styles.sectionEyebrow}>ESTE MÊS</Text>
              <Text style={styles.dashboardSectionTitle}>Resumo mensal</Text>
            </View>
          </View>
          <View style={styles.monthlySummaryGrid}>
            <View style={[styles.monthlySummaryCard, styles.monthlySummaryCardTall, styles.monthlySessionsCard]}>
              <Ionicons name="fitness-outline" size={31} color="#FFFFFF" />
              <Text style={styles.monthlySummaryValue}>{formatCompactNumber(monthlySummary.sessions)}</Text>
              <Text style={styles.monthlySummaryLabel}>Sessões no mês</Text>
              <Text style={styles.monthlySummaryValueSmall}>
                {formatCompactNumber(monthlySummary.runningTime)} min
              </Text>
              <Text style={styles.monthlySummaryLabel}>Tempo de corrida</Text>
            </View>
            <View style={styles.monthlySummarySide}>
              <View style={[styles.monthlySummaryCard, styles.monthlyCaloriesCard]}>
                <Ionicons name="flame-outline" size={31} color="#FFFFFF" />
                <View style={styles.monthlySummaryCopy}>
                  <Text style={styles.monthlySummaryValueSmall}>{formatMonthlyCalories(monthlySummary.calories)}</Text>
                  <Text style={styles.monthlySummaryLabel}>Calorias queimadas</Text>
                </View>
              </View>
              <View style={[styles.monthlySummaryCard, styles.monthlyStepsCard]}>
                <Ionicons name="footsteps-outline" size={31} color="#FFFFFF" />
                <View style={styles.monthlySummaryCopy}>
                  <Text style={styles.monthlySummaryValueSmall}>{formatCompactNumber(monthlySummary.steps)}</Text>
                  <Text style={styles.monthlySummaryLabel}>Passos realizados</Text>
                </View>
              </View>
            </View>
          </View>
        </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Frequência de Exercícios</Text>
              <View style={styles.frequencyToggle}>
                {['indoor', 'walk'].map((type) => {
                  const isActive = frequencyType === type;
                  return (
                    <TouchableOpacity
                      key={type}
                      style={[styles.frequencyTab, isActive && styles.frequencyTabActive]}
                      onPress={() => setFrequencyType(type)}
                    >
                      <Text style={[styles.frequencyTabText, isActive && styles.frequencyTabTextActive]}>
                        {type === 'walk' ? 'Caminhada' : 'Bic. Ergométrica'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {(() => {
                const type = frequencyType;
                const label = type === 'walk' ? 'Caminhada' : 'Bic. Ergométrica';
                const color = ACTIVITY_COLORS[type];
                const months = getAvailableMonths(type);
                const selectedMonth = months.includes(selectedMonths[type])
                  ? selectedMonths[type]
                  : months[0];
                const heatmap = buildMonthHeatmap(type, selectedMonth);

                return (
                  <View style={styles.heatmapCard}>
                    <View style={styles.heatmapHeaderRow}>
                      <Text style={styles.heatmapTypeTitle}>{label}</Text>
                      <Text style={styles.heatmapHint}>Toque em um mês</Text>
                    </View>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.monthTabsRow}
                    >
                      {months.map((monthKey) => {
                        const isActive = selectedMonth === monthKey;
                        return (
                          <TouchableOpacity
                            key={`${type}-${monthKey}`}
                            style={[styles.monthTab, isActive && styles.monthTabActive]}
                            onPress={() =>
                              setSelectedMonths((prev) => ({ ...prev, [type]: monthKey }))
                            }
                          >
                            <Text style={[styles.monthTabText, isActive && styles.monthTabTextActive]}>
                              {formatMonthLabel(monthKey)}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                    <View style={styles.heatmapWeekHeader}>
                      {WEEKDAY_LABELS.map((day, dayIndex) => (
                        <Text style={styles.heatmapWeekdayLabel} key={`${type}-${day}-${dayIndex}`}>
                          {day}
                        </Text>
                      ))}
                    </View>
                    <View style={styles.heatmapGridContainer}>
                      {heatmap.rows.map((row, rowIndex) => (
                        <View style={styles.heatmapRow} key={`${type}-row-${rowIndex}`}>
                          {row.map((cell) => {
                            const cellColor = getHeatColor(
                              cell.count,
                              heatmap.maxCount,
                              color,
                              cell.isCurrentMonth,
                              cell.isFuture
                            );
                            const highIntensity =
                              cell.isCurrentMonth
                              && heatmap.maxCount > 0
                              && cell.count / heatmap.maxCount >= 0.55;

                            return (
                              <TouchableOpacity
                                key={cell.key}
                                disabled={!cell.isCurrentMonth || cell.isFuture || cell.count === 0}
                                onPress={() => navigateToHistoryDate(cell.dayKey, type)}
                                style={[
                                  styles.heatmapSquare,
                                  cell.count > 0
                                  && cell.isCurrentMonth
                                  && !cell.isFuture
                                  && styles.heatmapSquarePressable,
                                  { backgroundColor: cellColor },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.heatmapDayText,
                                    !cell.isCurrentMonth && styles.heatmapDayTextMuted,
                                    highIntensity && styles.heatmapDayTextStrong,
                                  ]}
                                >
                                  {cell.day}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      ))}
                    </View>
                  </View>
                );
              })()}
              <View style={styles.monthlyChartCard}>
                <View style={styles.monthlyChartHeader}>
                  <View>
                    <Text style={styles.monthlyChartEyebrow}>EVOLUÇÃO MENSAL</Text>
                    <Text style={styles.monthlyChartTitle}>Exercícios adicionados</Text>
                  </View>
                  <Text style={styles.monthlyChartUnit}>sessões</Text>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.monthlyYearTabsRow}
                >
                  {monthlyExerciseYears.map((year) => {
                    const isActive = year === activeMonthlyYear;
                    return (
                      <TouchableOpacity
                        key={year}
                        style={[styles.monthlyYearTab, isActive && styles.monthlyYearTabActive]}
                        onPress={() => {
                          setSelectedMonthlyYear(year);
                          setSelectedMonthlyPoint(null);
                        }}
                      >
                        <Text style={[styles.monthlyYearTabText, isActive && styles.monthlyYearTabTextActive]}>
                          {year}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                {selectedMonthlyPoint && (
                  <View style={styles.monthlyChartTooltip}>
                    <Text style={styles.monthlyChartTooltipTitle}>
                      {selectedMonthlyPoint.label}
                    </Text>
                    <View style={styles.monthlyChartTooltipValues}>
                      <View style={styles.monthlyChartTooltipValue}>
                        <View style={[styles.monthlyChartTooltipDot, { backgroundColor: ACTIVITY_COLORS.walk }]} />
                        <Text style={styles.monthlyChartTooltipText}>
                          Caminhada: {selectedMonthlyPoint.walk}
                        </Text>
                      </View>
                      <View style={styles.monthlyChartTooltipValue}>
                        <View style={[styles.monthlyChartTooltipDot, { backgroundColor: ACTIVITY_COLORS.indoor }]} />
                        <Text style={styles.monthlyChartTooltipText}>
                          Bicicleta: {selectedMonthlyPoint.indoor}
                        </Text>
                      </View>
                    </View>
                  </View>
                )}
                <LightweightBarChart
                  points={monthlyExerciseChartPoints}
                  series={MONTHLY_CHART_SERIES}
                  onSelect={handleMonthlyPointSelect}
                />
              </View>
            </View>

            <View style={styles.section}>
              <View style={styles.sectionHeadingRow}>
                <View>
                  <Text style={styles.sectionEyebrow}>RECORDES PESSOAIS</Text>
                  <Text style={styles.dashboardSectionTitle}>Tempo de corrida</Text>
                </View>
              </View>
              <View style={styles.trendCard}>
                {runningTimePersonalBests.length === 0 ? (
                  <View style={styles.emptyChart}>
                    <Text style={styles.emptyChartText}>
                      Adicione um tempo de corrida em uma caminhada para acompanhar seus recordes.
                    </Text>
                  </View>
                ) : (
                  <>
                    <Text style={styles.trendSummary}>
                      Maior tempo: {formatRunningTime(
                        runningTimePersonalBests[0].value
                      )}
                    </Text>
                    {selectedPersonalBest && (
                      <Text style={styles.chartSelectedValue}>
                        {selectedPersonalBest.label}: {formatRunningTime(selectedPersonalBest.value)}
                      </Text>
                    )}
                    <LightweightBarChart
                      points={runningTimePersonalBests}
                      series={PERSONAL_BEST_CHART_SERIES}
                      onSelect={handlePersonalBestSelect}
                    />
                    <Text style={styles.trendCaption}>
                      Top 10 tempos de corrida, do maior ao menor
                    </Text>
                  </>
                )}
              </View>
            </View>

            <CompletedWeeklyGoalsSection
              entries={completedGoalEntries}
              weekCount={completedWeekSummaries.length}
              formatWeekRange={formatCompletedWeekRange}
              formatTotalMinutes={formatTotalMinutes}
              onShowHistory={() => setShowCompletedWeeks(true)}
            />

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#17191B',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 120,
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    backgroundColor: '#17191B',
    paddingTop: 60,
    paddingHorizontal: 24,
    paddingBottom: 5,
  },
  headerTitle: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 16,
    color: '#94A3B8',
  },
  filterSection: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginTop: 15,
    marginBottom: 24,
    gap: 8,
  },
  filterButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#272B2F',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  filterButtonActive: {
    backgroundColor: '#fff',
    borderColor: '#111827',
  },
  filterText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
  },
  filterTextActive: {
    color: '#000',
  },
  section: {
    marginBottom: 28,
  },
  yourStatsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 33,
  },
  yourStatsSince: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  yourStatsRow: {
    paddingHorizontal: 24,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  yourStatsCard: {
    width: '48%',
    minHeight: 132,
    borderRadius: 18,
    overflow: 'hidden',
    position: 'relative',
    padding: 16,
    justifyContent: 'flex-start',
  },
  yourStatsContent: {
    flex: 1,
    zIndex: 1,
  },
  yourStatsHeader: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  yourStatsIcon: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  yourStatsValue: {
    textAlign: 'center',
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '900',
    marginTop: 20,
  },
  yourStatsLabel: {
    flex: 1,
    textAlign: 'left',
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  compareTabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 24,
    gap: 10,
    marginBottom: 16,
  },
  compareTab: {
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'gray',
    backgroundColor: '#17191B',
  },
  compareTabActive: {
    backgroundColor: '#fff',
    borderColor: '#111827',
  },
  compareTabText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
  },
  compareTabTextActive: {
    color: '#000',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 80,
  },
  emptyText: {
    fontSize: 18,
    color: '#64748B',
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#475569',
  },
  emptyChart: {
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyChartText: {
    fontSize: 14,
    color: '#64748B',
  },
  sectionTitle:{
    color: '#fff',
    paddingHorizontal: 22,
    paddingVertical: 10,
    fontSize: 18,
    fontWeight: '700',
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    marginBottom: 14,
  },
  sectionEyebrow: {
    color: '#38BDF8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
    marginBottom: 4,
  },
  dashboardSectionTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
  },
  monthlySummaryGrid: {
    flexDirection: 'row',
    minHeight: 188,
    marginHorizontal: 24,
    gap: 12,
  },
  monthlySummaryCard: {
    borderRadius: 18,
    padding: 15,
    overflow: 'hidden',
  },
  monthlySummaryCardTall: {
    flex: 1,
    justifyContent: 'space-between',
  },
  monthlySummarySide: {
    flex: 1,
    gap: 12,
  },
  monthlySessionsCard: {
    backgroundColor: '#624E8C',
  },
  monthlyCaloriesCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#C95C5C',
  },
  monthlyStepsCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#668DC4',
  },
  monthlySummaryCopy: {
    flex: 1,
  },
  monthlySummaryValue: {
    color: '#FFFFFF',
    fontSize: 38,
    lineHeight: 42,
    fontWeight: '900',
  },
  monthlySummaryValueSmall: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '900',
    marginBottom: 3,
  },
  monthlySummaryLabel: {
    color: '#FFFFFF',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  frequencyToggle: {
    flexDirection: 'row',
    marginHorizontal: 24,
    marginBottom: 12,
    padding: 4,
    borderRadius: 13,
    backgroundColor: '#000000',
    gap: 4,
  },
  frequencyTab: {
    flex: 1,
    minHeight: 42,
    paddingHorizontal: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frequencyTabActive: {
    backgroundColor: '#FFFFFF',
  },
  frequencyTabText: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  frequencyTabTextActive: {
    color: '#000000',
  },
  monthlyChartCard: {
    marginTop: 14,
    marginHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 10,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  monthlyChartHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 4,
  },
  monthlyChartEyebrow: {
    color: '#38BDF8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  monthlyChartTitle: {
    color: '#0F172A',
    fontSize: 18,
    fontWeight: '800',
  },
  monthlyChartUnit: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  monthlyYearTabsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  monthlyYearTab: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  monthlyYearTabActive: {
    backgroundColor: '#17191B',
  },
  monthlyYearTabText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700',
  },
  monthlyYearTabTextActive: {
    color: '#FFFFFF',
  },
  monthlyChartTooltip: {
    marginHorizontal: 16,
    marginBottom: 4,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  monthlyChartTooltipTitle: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '800',
    textTransform: 'capitalize',
    marginBottom: 6,
  },
  monthlyChartTooltipValues: {
    flexDirection: 'row',
    gap: 14,
    flexWrap: 'wrap',
  },
  monthlyChartTooltipValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  monthlyChartTooltipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  monthlyChartTooltipText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700',
  },
  lightweightChart: {
    paddingHorizontal: 10,
    paddingTop: 12,
    paddingBottom: 6,
  },
  lightweightChartPlot: {
    height: 160,
    flexDirection: 'row',
    alignItems: 'stretch',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  lightweightChartColumn: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  lightweightChartBars: {
    width: '100%',
    height: 136,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 2,
  },
  lightweightChartBar: {
    width: '36%',
    maxWidth: 14,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  lightweightChartLabel: {
    width: '100%',
    height: 18,
    marginTop: 5,
    color: '#64748B',
    fontSize: 9,
    fontWeight: '600',
    textAlign: 'center',
    textTransform: 'capitalize',
  },
  lightweightChartLegend: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 14,
    paddingTop: 11,
  },
  lightweightChartLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  lightweightChartLegendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  lightweightChartLegendText: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '700',
  },
  chartSelectedValue: {
    marginHorizontal: 8,
    marginTop: 7,
    color: '#334155',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  completedGoalEntry: {
    marginHorizontal: 24,
    marginBottom: 12,
    paddingHorizontal: 15,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: '#22272B',
    borderWidth: 1,
    borderColor: '#3A4248',
    borderLeftWidth: 3,
    borderLeftColor: '#C6F432',
  },
  completedGoalEntryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  completedGoalIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#C6F432',
  },
  completedGoalEntryCopy: {
    flex: 1,
  },
  completedGoalActivity: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '800',
  },
  completedGoalWeek: {
    color: '#A8B1B8',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 3,
    textTransform: 'capitalize',
  },
  completedGoalMetrics: {
    flexDirection: 'row',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#394147',
  },
  completedGoalMetric: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 7,
  },
  completedGoalMetricDivider: {
    borderRightWidth: 1,
    borderRightColor: '#394147',
  },
  completedGoalMetricLabel: {
    color: '#A8B1B8',
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 5,
  },
  completedGoalMetricValue: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '800',
  },
  completedGoalMetricTarget: {
    color: '#78848D',
    fontSize: 10,
    fontWeight: '600',
    marginTop: 3,
  },
  completedGoalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#394147',
    gap: 6,
  },
  completedGoalSessions: {
    color: '#A8B1B8',
    fontSize: 11,
    fontWeight: '600',
    flex: 1,
  },
  completedGoalStatus: {
    color: '#C6F432',
    fontSize: 11,
    fontWeight: '800',
  },
  completedGoalsMoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 42,
    marginHorizontal: 24,
    borderRadius: 12,
    backgroundColor: '#272B2F',
  },
  completedGoalsMoreText: {
    color: '#C6F432',
    fontSize: 12,
    fontWeight: '800',
  },
  completedGoalsEmpty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 76,
    marginHorizontal: 24,
    paddingHorizontal: 15,
    borderRadius: 16,
    backgroundColor: '#22272B',
    borderWidth: 1,
    borderColor: '#3A4248',
  },
  completedGoalsEmptyText: {
    flex: 1,
    color: '#A8B1B8',
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  completedWeekModal: {
    flex: 1,
    backgroundColor: '#17191B',
    paddingTop: 64,
    paddingHorizontal: 24,
  },
  completedWeekModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 32,
  },
  completedWeekModalHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  completedWeekBackButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#272B2F',
  },
  completedWeekModalEyebrow: {
    color: '#38BDF8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.3,
    marginBottom: 8,
  },
  completedWeekModalTitle: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '900',
    textTransform: 'capitalize',
  },
  completedWeekCloseButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#272B2F',
  },
  completedWeekList: {
    gap: 12,
    paddingBottom: 24,
  },
  completedWeekListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#272B2F',
    borderWidth: 1,
    borderColor: '#334155',
  },
  completedWeekListIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
    backgroundColor: '#624E8C',
  },
  completedWeekListCopy: {
    flex: 1,
  },
  completedWeekListDate: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '800',
    textTransform: 'capitalize',
  },
  completedWeekListSessions: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 5,
  },
  completedWeekDetailContent: {
    gap: 16,
    paddingBottom: 28,
  },
  completedWeekHero: {
    padding: 18,
    borderRadius: 20,
    backgroundColor: '#22272B',
    borderWidth: 1,
    borderColor: '#3A4248',
  },
  completedWeekHeroHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  completedWeekHeroIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#C6F432',
  },
  completedWeekHeroCopy: {
    flex: 1,
  },
  completedWeekHeroTitle: {
    color: '#F8FAFC',
    fontSize: 17,
    fontWeight: '800',
  },
  completedWeekHeroActivity: {
    color: '#A8B1B8',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  completedWeekHeroSessions: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 9,
    marginTop: 18,
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: '#394147',
  },
  completedWeekHeroSessionCount: {
    color: '#C6F432',
    fontSize: 38,
    lineHeight: 42,
    fontWeight: '900',
  },
  completedWeekHeroSessionLabel: {
    color: '#D5DADD',
    fontSize: 13,
    fontWeight: '700',
  },
  completedWeekDetailHeading: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 2,
  },
  completedWeekDetailGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  completedWeekDetailMetric: {
    width: '48%',
    minHeight: 116,
    padding: 13,
    borderRadius: 16,
    backgroundColor: '#22272B',
    borderWidth: 1,
    borderColor: '#394147',
    borderLeftWidth: 3,
  },
  completedWeekDetailMetricIcon: {
    width: 33,
    height: 33,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 9,
  },
  completedWeekDetailMetricLabel: {
    color: '#A8B1B8',
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 4,
  },
  completedWeekDetailMetricValue: {
    color: '#F8FAFC',
    fontSize: 17,
    fontWeight: '900',
  },
  sectionMeta: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  metricTabs: {
    flexDirection: 'row',
    marginHorizontal: 24,
    marginBottom: 12,
    padding: 4,
    borderRadius: 13,
    backgroundColor: '#272B2F',
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 4,
  },
  metricTab: {
    flex: 1,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    paddingHorizontal: 4,
  },
  metricTabActive: {
    backgroundColor: '#FFFFFF',
  },
  metricTabText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
  },
  metricTabTextActive: {
    color: '#0F172A',
  },
  trendCard: {
    marginHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 8,
    paddingHorizontal: 10,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  trendSummary: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '800',
    paddingHorizontal: 8,
    marginBottom: 4,
  },
  trendCaption: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingTop: 7,
    paddingBottom: 4,
    textAlign: 'center',
  },
  recordsList: {
    marginHorizontal: 24,
    borderRadius: 18,
    backgroundColor: '#272B2F',
    borderWidth: 1,
    borderColor: '#1E293B',
    overflow: 'hidden',
  },
  recordRow: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  recordIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordCopy: {
    flex: 1,
    marginLeft: 11,
  },
  recordLabel: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 4,
  },
  recordDate: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
  },
  recordValue: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '900',
    marginLeft: 8,
  },
  comparisonCard: {
    marginHorizontal: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#202428',
    padding: 14,
    marginBottom: 12,
  },
  comparisonTitle: {
    color: '#E2E8F0',
    fontSize: 16,
    fontWeight: '700',
  },
  comparisonSubtitle: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 2,
  },
  comparisonEmptyText: {
    color: '#94A3B8',
    fontSize: 13,
  },
  comparisonHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  comparisonHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  comparisonDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  comparisonToggleText: {
    fontSize: 12,
    color: '#CBD5E1',
    fontWeight: '700',
  },
  comparisonMetricsWrap: {
    marginTop: 12,
    gap: 10,
  },
  comparisonMetricCard: {
    backgroundColor: '#202428',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderTopWidth: 1,
    borderColor: '#1E293B',
  },
  comparisonMetricTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  comparisonMetricLabel: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '600',
  },
  comparisonDeltaBadge: {
    fontSize: 12,
    fontWeight: '700',
  },
  comparisonBarLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  comparisonBarLabel: {
    width: 54,
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
  },
  comparisonBarTrack: {
    flex: 1,
    height: 8,
    backgroundColor: '#272B2F',
    borderRadius: 999,
    overflow: 'hidden',
  },
  comparisonBarFill: {
    height: '100%',
    borderRadius: 999,
  },
  comparisonBarFillLatest: {
    backgroundColor: '#38BDF8',
  },
  comparisonBarFillPrevious: {
    backgroundColor: '#94A3B8',
  },
  comparisonBarValue: {
    minWidth: 74,
    fontSize: 11,
    color: '#E2E8F0',
    fontWeight: '700',
    textAlign: 'right',
  },
  changeUp: {
    color: '#22C55E',
  },
  changeDown: {
    color: '#F87171',
  },
  changeNeutral: {
    color: '#94A3B8',
  },
  bestToggle: {
    flexDirection: 'row',
    width: '90%',
    alignSelf: 'center',
    marginBottom: 12,
    marginLeft: 15,
    backgroundColor: '#000000',
    borderRadius: 12,
    padding:3,
  },
  bestTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  bestTabActive: {
    backgroundColor: '#FFFFFF',
  },
  bestTabText: {
    color: '#94A3B8',
    fontSize: 16,
    fontWeight: '600',
  },
  bestTabTextActive: {
    color: '#000000',
  },
  bestLegendRow: {
    flexDirection: 'row',
    paddingHorizontal: 24,
    marginTop: 10,
  },
  bestLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bestLegendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  bestLegendText: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '600',
  },
  heatmapCard: {
    marginHorizontal: 24,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    backgroundColor: '#FFFFFF',
  },
  heatmapHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  heatmapTypeTitle: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '700',
  },
  heatmapHint: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '600',
  },
  monthTabsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 10,
  },
  monthTab: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  monthTabActive: {
    backgroundColor: '#17191B',
  },
  monthTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  monthTabTextActive: {
    color: '#FFFFFF',
  },
  heatmapWeekHeader: {
    flexDirection: 'row',
    marginBottom: 6,
    gap: 6,
  },
  heatmapWeekdayLabel: {
    flex: 1,
    textAlign: 'center',
    color: '#64748B',
    fontSize: 10,
    fontWeight: '600',
  },
  heatmapGridContainer: {
    width: '100%',
    gap: 6,
  },
  heatmapRow: {
    flexDirection: 'row',
    gap: 6,
  },
  heatmapSquare: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 30,
  },
  heatmapSquarePressable: {
    opacity: 1,
  },
  heatmapDayText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  heatmapDayTextMuted: {
    color: '#94A3B8',
  },
  heatmapDayTextStrong: {
    color: '#FFFFFF',
  },
});
