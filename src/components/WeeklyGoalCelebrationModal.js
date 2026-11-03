import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { buildWeeklyGoalCelebrationData } from '../utils/weeklyGoalCelebrationData';
import { weeklyGoalCelebrationTheme as theme } from '../theme/weeklyGoalCelebrationTheme';

const PERIOD_OPTIONS = [
  { key: 'days', label: 'Dias' },
  { key: 'weeks', label: 'Semanas' },
  { key: 'months', label: 'Meses' },
  { key: 'years', label: 'Anos' },
];

const METRIC_OPTIONS = [
  { key: 'time', label: 'Minutos', unit: 'min' },
  { key: 'distance', label: 'Distância', unit: 'km' },
  { key: 'calories', label: 'Calorias', unit: 'kcal' },
];

const GOAL_METRICS = [
  {
    key: 'time',
    label: 'Tempo ativo',
    icon: 'time-outline',
    statKey: 'totalTime',
    goalKey: 'time',
    unit: 'min',
  },
  {
    key: 'calories',
    label: 'Calorias',
    icon: 'flame-outline',
    statKey: 'totalCalories',
    goalKey: 'calories',
    unit: 'kcal',
  },
  {
    key: 'distance',
    label: 'Distância',
    icon: 'map-outline',
    statKey: 'totalDistance',
    goalKey: 'distance',
    unit: 'km',
  },
  {
    key: 'steps',
    label: 'Passos',
    icon: 'footsteps-outline',
    statKey: 'totalSteps',
    goalKey: 'steps',
    unit: 'passos',
    activityType: 'walk',
  },
  {
    key: 'runningTime',
    label: 'Tempo de corrida',
    icon: 'walk-outline',
    statKey: 'totalRunningTime',
    goalKey: 'runningTime',
    unit: 'min',
    activityType: 'walk',
  },
  {
    key: 'averageSpeed',
    label: 'Velocidade média',
    icon: 'speedometer-outline',
    statKey: 'averageSpeed',
    unit: 'km/h',
  },
];

const ACTIVITY_OPTIONS = [
  { key: 'indoor', label: 'Bic. Ergométrica', icon: 'bicycle-outline' },
  { key: 'walk', label: 'Caminhada', icon: 'walk-outline' },
];

const parseNumber = (value) => {
  if (value === null || value === undefined || value === '') return 0;
  const parsed = typeof value === 'number'
    ? value
    : parseFloat(String(value).trim().replace(',', '.').replace(/[^\d.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatNumber = (value, fractionDigits = 0) =>
  Number(value || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });

const formatLongDate = (date) => {
  const value = date.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
};

function SegmentedControl({ options, value, onChange, compact = false }) {
  return (
    <View style={[styles.segmentedControl, compact && styles.metricControl]}>
      {options.map((option, index) => {
        const selected = value === option.key;
        return (
          <React.Fragment key={option.key}>
            {index > 0 && <View style={styles.segmentDivider} />}
            <TouchableOpacity
              style={[styles.segmentButton, selected && styles.segmentButtonActive]}
              onPress={() => onChange(option.key)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityState={{ selected }}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.segmentLabel,
                  compact && styles.metricLabel,
                  selected && styles.segmentLabelActive,
                ]}
              >
                {option.label}
              </Text>
            </TouchableOpacity>
          </React.Fragment>
        );
      })}
    </View>
  );
}

function StatBlock({ value, label, compact }) {
  return (
    <View style={[styles.statBlock, compact && styles.statBlockCompact]}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.statValue}>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function BarChart({ points, metric, selectedIndex, onSelect, animatedBars, highlightAnimations }) {
  const maxBarHeight = 104;
  const highlightedIndex = selectedIndex ?? points.reduce(
    (bestIndex, point, index) => point.value > points[bestIndex].value ? index : bestIndex,
    0
  );

  return (
    <View style={styles.chartPlot}>
      {points.map((point, index) => {
        const highlighted = index === highlightedIndex;
        const amount = `${formatNumber(point.value, metric.key === 'distance' ? 1 : 0)} ${metric.unit}`;
        return (
          <TouchableOpacity
            key={`${point.label}-${index}`}
            style={styles.chartColumn}
            onPress={() => onSelect(index)}
            activeOpacity={0.82}
            accessibilityRole="button"
            accessibilityLabel={`${point.label}, ${amount}`}
            accessibilityState={{ selected: selectedIndex === index }}
          >
            <View style={styles.chartTooltipSlot}>
              {selectedIndex === index && (
                <View style={styles.chartTooltip}>
                  <Text numberOfLines={1} style={styles.chartTooltipText}>{amount}</Text>
                </View>
              )}
            </View>
            <View style={styles.chartBarTrack}>
              <Animated.View
                style={[
                  styles.chartBar,
                  {
                    height: animatedBars[index].interpolate({
                      inputRange: [0, maxBarHeight],
                      outputRange: [0, maxBarHeight],
                      extrapolate: 'clamp',
                    }),
                    opacity: highlightAnimations[index].interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.72, 1],
                    }),
                  },
                ]}
              >
                <LinearGradient
                  colors={highlighted
                    ? [theme.orangeLight, theme.orange]
                    : [theme.blueLight, theme.orange]}
                  start={{ x: 0.5, y: 0 }}
                  end={{ x: 0.5, y: 1 }}
                  style={styles.chartBarGradient}
                />
              </Animated.View>
            </View>
            <Text numberOfLines={1} style={styles.chartDayLabel}>{point.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function ActivityRow({ activity, percentage, count, selected, onPress, isLast }) {
  return (
    <TouchableOpacity
      style={[styles.activityRow, isLast && styles.activityRowLast]}
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={`${activity.label}, ${percentage} por cento, ${count} exercícios`}
      accessibilityState={{ selected }}
    >
      <Text style={[styles.activityPercentage, selected && styles.activitySelected]}>
        {percentage}%
      </Text>
      <View style={[styles.activityIcon, selected && styles.activityIconSelected]}>
        <Ionicons
          name={activity.icon}
          size={17}
          color={selected ? theme.blueLight : theme.textSecondary}
        />
      </View>
      <Text numberOfLines={1} style={styles.activityName}>{activity.label}</Text>
      <Ionicons name="chevron-forward" size={17} color={theme.textQuiet} />
    </TouchableOpacity>
  );
}

function GoalCard({ metric, stats, goals, compact }) {
  const value = parseNumber(stats?.[metric.statKey]);
  const goal = metric.goalKey ? parseNumber(goals?.[metric.goalKey]) : 0;
  const fractionDigits = metric.key === 'distance' || metric.key === 'averageSpeed' ? 1 : 0;
  const progress = goal > 0 ? Math.min(Math.round((value / goal) * 100), 100) : 0;
  const valueText = `${formatNumber(value, fractionDigits)} ${metric.unit}`;
  const targetText = metric.goalKey
    ? (goal > 0 ? `Meta: ${formatNumber(goal, fractionDigits)} ${metric.unit}` : 'Sem meta definida')
    : 'Média da semana';

  return (
    <View style={[styles.goalCard, compact && styles.goalCardCompact]}>
      <View style={styles.goalCardHeader}>
        <Ionicons name={metric.icon} size={17} color={theme.orange} />
        <Text numberOfLines={1} style={styles.goalCardLabel}>{metric.label}</Text>
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.goalCardValue}>{valueText}</Text>
      <Text numberOfLines={1} style={styles.goalCardTarget}>{targetText}</Text>
      {metric.goalKey && goal > 0 ? (
        <View style={styles.goalProgressTrack}>
          <View style={[styles.goalProgressFill, { width: `${progress}%` }]} />
        </View>
      ) : (
        <Text style={styles.goalAverageLabel}>Resumo da semana</Text>
      )}
      {metric.goalKey && goal > 0 && (
        <Text style={styles.goalProgressLabel}>{progress}% da meta</Text>
      )}
    </View>
  );
}

export default function WeeklyGoalCelebrationModal({
  visible,
  onDismiss,
  activityType,
  weekStart,
  weekEnd,
  records,
  stats,
  goals,
}) {
  const { width } = useWindowDimensions();
  const [period, setPeriod] = useState('days');
  const [metricKey, setMetricKey] = useState('time');
  const [activityFilter, setActivityFilter] = useState(activityType);
  const [selectedBarIndex, setSelectedBarIndex] = useState(null);
  const animatedBars = useRef(Array.from({ length: 7 }, () => new Animated.Value(0))).current;
  const highlightAnimations = useRef(Array.from({ length: 7 }, () => new Animated.Value(0))).current;
  const compact = width < 360;
  const weekStartTime = weekStart?.getTime() ?? new Date().getTime();
  const periodAnchor = useMemo(() => new Date(weekStartTime), [weekStartTime]);
  const selectedMetric = METRIC_OPTIONS.find((option) => option.key === metricKey) || METRIC_OPTIONS[0];
  const chartData = useMemo(
    () => buildWeeklyGoalCelebrationData(
      records,
      period,
      metricKey,
      activityFilter,
      periodAnchor
    ),
    [records, period, metricKey, activityFilter, periodAnchor]
  );
  const highlightedIndex = selectedBarIndex ?? chartData.points.reduce(
    (bestIndex, point, index) => point.value > chartData.points[bestIndex].value ? index : bestIndex,
    0
  );
  const goalMetrics = useMemo(
    () => GOAL_METRICS.filter((item) => !item.activityType || item.activityType === activityType),
    [activityType]
  );
  const totalCount = chartData.totalActivityCount;

  useEffect(() => {
    if (!visible) return undefined;
    setActivityFilter(activityType);
    setSelectedBarIndex(null);
  }, [visible, activityType]);

  useEffect(() => {
    if (!visible) return undefined;
    const largestValue = Math.max(0, ...chartData.points.map((point) => point.value));
    const animations = chartData.points.map((point, index) => {
      animatedBars[index].setValue(0);
      const targetHeight = largestValue > 0
        ? Math.max(point.value > 0 ? 3 : 0, (point.value / largestValue) * 104)
        : 0;
      return Animated.timing(animatedBars[index], {
        toValue: targetHeight,
        duration: 240,
        delay: index * 8,
        useNativeDriver: false,
      });
    });
    const animation = Animated.parallel(animations);
    animation.start();
    return () => animation.stop();
  }, [visible, chartData, animatedBars]);

  useEffect(() => {
    const animations = highlightAnimations.map((animation, index) =>
      Animated.timing(animation, {
        toValue: index === highlightedIndex ? 1 : 0,
        duration: 180,
        useNativeDriver: false,
      })
    );
    const animation = Animated.parallel(animations);
    animation.start();
    return () => animation.stop();
  }, [highlightedIndex, highlightAnimations]);

  const handlePeriodChange = (nextPeriod) => {
    setPeriod(nextPeriod);
    setSelectedBarIndex(null);
  };

  const handleMetricChange = (nextMetric) => {
    setMetricKey(nextMetric);
    setSelectedBarIndex(null);
  };

  const handleActivitySelect = (nextActivity) => {
    setActivityFilter((current) => current === nextActivity ? null : nextActivity);
    setSelectedBarIndex(null);
  };

  const getActivityPercentage = (count) =>
    totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
  const startLabel = formatLongDate(weekStart);
  const endLabel = formatLongDate(weekEnd);
  const celebrationLabel = activityType === 'walk' ? 'Caminhada' : 'Bic. Ergométrica';
  const distanceValue = `${formatNumber(chartData.totals.distance, 1)} km`;
  const timeValue = `${formatNumber(chartData.totals.time)} min`;
  const horizontalPadding = compact ? 16 : 20;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onDismiss}
    >
      <View style={styles.modalRoot}>
        <View style={styles.modalBackdrop} />
        <View style={styles.modalSurface}>
          <LinearGradient
            pointerEvents="none"
            colors={theme.orangeGlow}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.orangeGlow}
          />
          <LinearGradient
            pointerEvents="none"
            colors={theme.blueGlow}
            start={{ x: 1, y: 1 }}
            end={{ x: 0, y: 0 }}
            style={styles.blueGlow}
          />
          <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
            <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
              <TouchableOpacity
                style={styles.backButton}
                onPress={onDismiss}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Fechar resumo semanal"
              >
                <Ionicons name="chevron-back" size={23} color={theme.text} />
              </TouchableOpacity>
              <Text style={styles.screenTitle}>Estatísticas</Text>
              <View style={styles.headerSpacer} />
            </View>

            <ScrollView
              style={styles.scroll}
              contentContainerStyle={[styles.scrollContent, { paddingHorizontal: horizontalPadding }]}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.completionLine}>
                <View style={styles.completionIcon}>
                  <Ionicons name="checkmark" size={16} color={theme.background} />
                </View>
                <View style={styles.completionCopy}>
                  <Text style={styles.completionTitle}>Meta semanal alcançada!</Text>
                  <Text style={styles.completionSubtitle}>{celebrationLabel}</Text>
                </View>
              </View>

              <View style={styles.weekSummary}>
                <Text style={styles.weekDate}>{startLabel} — {endLabel}</Text>
                <Text style={styles.exerciseCount}>
                  {stats?.sessionsCount || 0}{' '}
                  {(stats?.sessionsCount || 0) === 1 ? 'exercício registrado' : 'exercícios registrados'}
                </Text>
              </View>

              <View style={styles.chartHeading}>
                <Text style={styles.sectionTitle}>Seu ritmo</Text>
                <Text style={styles.chartMetricName}>{selectedMetric.label}</Text>
              </View>
              <SegmentedControl options={PERIOD_OPTIONS} value={period} onChange={handlePeriodChange} />
              <View style={styles.metricControlWrap}>
                <SegmentedControl
                  options={METRIC_OPTIONS}
                  value={metricKey}
                  onChange={handleMetricChange}
                  compact
                />
              </View>
              <BarChart
                points={chartData.points}
                metric={selectedMetric}
                selectedIndex={selectedBarIndex}
                onSelect={(index) => setSelectedBarIndex(index)}
                animatedBars={animatedBars}
                highlightAnimations={highlightAnimations}
              />

              <View style={styles.statsRow}>
                <StatBlock value={distanceValue} label="Distância total" compact={compact} />
                <View style={styles.statDivider} />
                <StatBlock value={timeValue} label="Tempo ativo" compact={compact} />
              </View>

              <View style={styles.sectionHeader}>
                <Text style={styles.sectionEyebrow}>TIPOS DE ATIVIDADE</Text>
                <Text style={styles.sectionHint}>Toque para filtrar</Text>
              </View>
              <View style={styles.activityList}>
                {ACTIVITY_OPTIONS.map((activity, index) => {
                  const count = chartData.activityCounts[activity.key];
                  const selected = activityFilter === activity.key;
                  return (
                    <ActivityRow
                      key={activity.key}
                      activity={activity}
                      count={count}
                      percentage={getActivityPercentage(count)}
                      selected={selected}
                      isLast={index === ACTIVITY_OPTIONS.length - 1}
                      onPress={() => handleActivitySelect(activity.key)}
                    />
                  );
                })}
              </View>

              <View style={styles.goalsSection}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionEyebrow}>METAS DA SEMANA</Text>
                  <Ionicons name="sparkles-outline" size={16} color={theme.orange} />
                </View>
                <View style={styles.goalsGrid}>
                  {goalMetrics.map((goalMetric) => (
                    <GoalCard
                      key={goalMetric.key}
                      metric={goalMetric}
                      stats={stats}
                      goals={goals}
                      compact={compact}
                    />
                  ))}
                </View>
              </View>
            </ScrollView>

            <View style={[styles.footer, { paddingHorizontal: horizontalPadding }]}>
              <TouchableOpacity
                style={styles.continueButton}
                onPress={onDismiss}
                activeOpacity={0.86}
                accessibilityRole="button"
              >
                <Text style={styles.continueButtonText}>Continuar</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 95,
    backgroundColor: theme.backdrop,
  },
  modalSurface: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 95,
    overflow: 'hidden',
    backgroundColor: theme.background,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    borderWidth: 1,
    borderColor: theme.border,
  },
  safeArea: {
    flex: 1,
  },
  orangeGlow: {
    position: 'absolute',
    top: -118,
    left: -104,
    width: 260,
    height: 260,
    borderRadius: 130,
    opacity: 0.9,
  },
  blueGlow: {
    position: 'absolute',
    right: -118,
    bottom: -132,
    width: 300,
    height: 300,
    borderRadius: 150,
    opacity: 0.85,
  },
  header: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 2,
    paddingBottom: 8,
  },
  backButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19,
    backgroundColor: theme.surfaceButton,
    borderWidth: 1,
    borderColor: theme.border,
  },
  screenTitle: {
    flex: 1,
    color: theme.text,
    fontSize: 29,
    fontWeight: '800',
    letterSpacing: -0.7,
  },
  headerSpacer: {
    width: 38,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 5,
    paddingBottom: 24,
  },
  completionLine: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderRadius: 16,
    backgroundColor: theme.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.border,
  },
  completionIcon: {
    width: 30,
    height: 30,
    marginRight: 10,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.success,
  },
  completionCopy: {
    flex: 1,
  },
  completionTitle: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '800',
  },
  completionSubtitle: {
    marginTop: 2,
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  weekSummary: {
    paddingTop: 12,
    paddingBottom: 17,
  },
  weekDate: {
    color: theme.textSecondary,
    fontSize: 12,
    lineHeight: 18,
    textTransform: 'capitalize',
  },
  exerciseCount: {
    marginTop: 4,
    color: theme.success,
    fontSize: 12,
    fontWeight: '700',
  },
  chartHeading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    color: theme.text,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  chartMetricName: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  segmentedControl: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
    borderRadius: 15,
    backgroundColor: theme.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.border,
  },
  metricControl: {
    minHeight: 34,
    padding: 3,
    borderRadius: 12,
    backgroundColor: 'transparent',
    borderColor: theme.borderSubtle,
  },
  segmentButton: {
    flex: 1,
    minWidth: 0,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderRadius: 11,
  },
  segmentButtonActive: {
    backgroundColor: theme.surfaceSelected,
    borderWidth: 1,
    borderColor: theme.borderStrong,
    shadowColor: theme.blue,
    shadowOpacity: 0.16,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  segmentLabel: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  metricLabel: {
    fontSize: 11,
  },
  segmentLabelActive: {
    color: theme.text,
    fontWeight: '800',
  },
  segmentDivider: {
    width: StyleSheet.hairlineWidth,
    height: 18,
    backgroundColor: theme.surfaceLine,
  },
  metricControlWrap: {
    width: '100%',
    maxWidth: '100%',
    marginTop: 8,
  },
  chartPlot: {
    height: 154,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    marginBottom: 5,
  },
  chartColumn: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  chartTooltipSlot: {
    height: 26,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartTooltip: {
    maxWidth: '100%',
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: theme.surfaceRaised,
    borderWidth: 1,
    borderColor: theme.border,
  },
  chartTooltipText: {
    color: theme.text,
    fontSize: 9,
    fontWeight: '700',
  },
  chartBarTrack: {
    width: '100%',
    height: 106,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  chartBar: {
    width: 20,
    maxWidth: '62%',
    overflow: 'hidden',
    borderTopLeftRadius: 9,
    borderTopRightRadius: 9,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  chartBarGradient: {
    flex: 1,
  },
  chartDayLabel: {
    width: '100%',
    marginTop: 8,
    color: theme.textSecondary,
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
    textTransform: 'capitalize',
  },
  statsRow: {
    minHeight: 82,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 7,
    marginBottom: 22,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: theme.divider,
  },
  statBlock: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 8,
  },
  statBlockCompact: {
    paddingHorizontal: 3,
  },
  statValue: {
    color: theme.text,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  statLabel: {
    marginTop: 3,
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  statDivider: {
    width: 1,
    height: 42,
    backgroundColor: theme.divider,
  },
  sectionHeader: {
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  sectionEyebrow: {
    color: theme.textSecondary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.35,
  },
  sectionHint: {
    color: theme.textQuiet,
    fontSize: 10,
    fontWeight: '600',
  },
  activityList: {
    marginBottom: 22,
  },
  activityRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderColor: theme.divider,
  },
  activityRowLast: {
    borderBottomWidth: 0,
  },
  activityPercentage: {
    width: 42,
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  activitySelected: {
    color: theme.blueLight,
  },
  activityIcon: {
    width: 30,
    height: 30,
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: theme.surfaceIcon,
  },
  activityIconSelected: {
    backgroundColor: theme.blueTint,
  },
  activityName: {
    flex: 1,
    color: theme.text,
    fontSize: 14,
    fontWeight: '600',
  },
  goalsSection: {
    marginBottom: 4,
  },
  goalsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    marginTop: 7,
  },
  goalCard: {
    width: '48.5%',
    minHeight: 124,
    padding: 11,
    borderRadius: 16,
    backgroundColor: theme.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.border,
  },
  goalCardCompact: {
    padding: 9,
  },
  goalCardHeader: {
    minHeight: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  goalCardLabel: {
    flex: 1,
    color: theme.text,
    fontSize: 11,
    fontWeight: '700',
  },
  goalCardValue: {
    marginTop: 9,
    color: theme.orange,
    fontSize: 17,
    fontWeight: '800',
  },
  goalCardTarget: {
    marginTop: 3,
    color: theme.textSecondary,
    fontSize: 10,
  },
  goalProgressTrack: {
    height: 5,
    marginTop: 8,
    overflow: 'hidden',
    borderRadius: 99,
    backgroundColor: theme.surfaceTrack,
  },
  goalProgressFill: {
    height: '100%',
    borderRadius: 99,
    backgroundColor: theme.orange,
  },
  goalProgressLabel: {
    marginTop: 5,
    color: theme.orangeLight,
    fontSize: 10,
    fontWeight: '700',
  },
  goalAverageLabel: {
    marginTop: 10,
    color: theme.textQuiet,
    fontSize: 10,
  },
  footer: {
    paddingTop: 9,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderColor: theme.divider,
    backgroundColor: theme.footerSurface,
  },
  continueButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    backgroundColor: theme.blue,
    shadowColor: theme.blueLight,
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  continueButtonText: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
});
