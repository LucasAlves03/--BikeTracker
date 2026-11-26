import React, { useState, useEffect, useContext, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Dimensions,
  Image,
  TouchableOpacity,
  Animated,
  Easing,
} from 'react-native';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetView,
} from '@gorhom/bottom-sheet';
import { useFocusEffect, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ProgressChart } from 'react-native-chart-kit';
import Svg, { Circle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BikeContext } from '../context/BikeContext';
import NotificationBell from './NotificationBell';
import { NotificationService } from '../utils/NotificationService';
import WeeklyGoalCelebrationModal from './WeeklyGoalCelebrationModal';
import WeeklyGoalsSetupModal from './WeeklyGoalsSetupModal';
import { listExerciseRecords } from '../utils/exerciseStorage';
import {
  DEFAULT_WEEKLY_GOALS,
  COMPLETED_WEEKLY_GOALS_KEY,
  WEEKLY_GOALS_KEY,
  WEEKLY_CALORIES_GOAL_KEY,
  DEFAULT_WEEKLY_CALORIES_GOAL,
  getMondayOfWeek,
  getNextMondayOfWeek,
  getRecordsForCurrentWeek,
  getCombinedCaloriesForLastSevenDays,
  getWalkingStepsForLastSevenDays,
  areWeeklyGoalsComplete,
  normalizeWeeklyGoals,
  normalizeStepsGoal,
} from '../utils/weeklyGoals';



const { width } = Dimensions.get('window');
const PROFILE_STORAGE_KEY = 'userProfile';
const parseDecimalValue = (value) => {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const normalized = String(value).trim().replace(',', '.');
  const parsed = parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};
const parseStepsValue = normalizeStepsGoal;

const formatIntegerPtBr = (value) => new Intl.NumberFormat('pt-BR').format(Math.round(value || 0));
const formatDecimalPtBr = (value) =>
  new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
const formatWorkoutMinutes = (value) => {
  const minutes = Math.max(0, Math.round(parseDecimalValue(value)));
  if (minutes >= 60) return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  return `${minutes} min`;
};
const STEP_RING_SIZE = 100;
const STEP_RING_CENTER = STEP_RING_SIZE / 2;
const STEP_RING_RADIUS = 41;
const STEP_RING_CIRCUMFERENCE = 2 * Math.PI * STEP_RING_RADIUS;

function StepsGoalRing({ current, goal }) {
  const progress = goal > 0 ? Math.min(current / goal, 1) : 0;
  const accessibilityLabel = goal > 0
    ? `Meta de ${formatIntegerPtBr(goal)} passos; ${formatIntegerPtBr(current)} realizados`
    : `Meta de passos não definida; ${formatIntegerPtBr(current)} realizados`;

  return (
    <View style={styles.stepsGoalRing} accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      <Svg width={STEP_RING_SIZE} height={STEP_RING_SIZE}>
        <Circle
          cx={STEP_RING_CENTER}
          cy={STEP_RING_CENTER}
          r={STEP_RING_RADIUS}
          fill="none"
          stroke="#E4ECF8"
          strokeWidth={8}
        />
        <Circle
          cx={STEP_RING_CENTER}
          cy={STEP_RING_CENTER}
          r={STEP_RING_RADIUS}
          fill="none"
          stroke="#3478F6"
          strokeWidth={8}
          strokeDasharray={`${STEP_RING_CIRCUMFERENCE} ${STEP_RING_CIRCUMFERENCE}`}
          strokeDashoffset={STEP_RING_CIRCUMFERENCE * (1 - progress)}
          strokeLinecap="round"
          rotation={-90}
          origin={`${STEP_RING_CENTER},${STEP_RING_CENTER}`}
        />
      </Svg>
      <View style={styles.stepsRingCenter}>
        <Text style={styles.stepsRingGoal}>
          {goal > 0 ? formatIntegerPtBr(goal) : '—'}
        </Text>
        <Text style={styles.stepsRingCaption}>{goal > 0 ? 'meta' : 'sem meta'}</Text>
      </View>
    </View>
  );
}
const getLocalDateKey = (date) =>
  `${date.getFullYear()}-${`${date.getMonth() + 1}`.padStart(2, '0')}-${`${date.getDate()}`.padStart(2, '0')}`;
const getLongestExerciseStreak = (exerciseRecords) => {
  const dayNumbers = Array.from(
    new Set(
      exerciseRecords
        .map((record) => new Date(record.date))
        .filter((date) => Number.isFinite(date.getTime()))
        .map((date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000)
    )
  ).sort((a, b) => a - b);

  let longestStreak = 0;
  let currentStreak = 0;
  let previousDay;
  dayNumbers.forEach((day) => {
    currentStreak = day === previousDay + 1 ? currentStreak + 1 : 1;
    longestStreak = Math.max(longestStreak, currentStreak);
    previousDay = day;
  });
  return longestStreak;
};

export default function HomeScreen() {
  const router = useRouter();
  const [records, setRecords] = useState([]);
  const [recordsLoaded, setRecordsLoaded] = useState(false);
  const [weeklyGoalsLoaded, setWeeklyGoalsLoaded] = useState(false);
  const [weekStateLoaded, setWeekStateLoaded] = useState(false);
  const [profile, setProfile] = useState(null);
  const [activeTracker, setActiveTracker] = useState('indoor');
  const [greeting, setGreeting] = useState('Painel');
  const [headerHeight, setHeaderHeight] = useState(0);
  const [showGoalsSetup, setShowGoalsSetup] = useState(false);
  const [weeklyCaloriesGoal, setWeeklyCaloriesGoal] = useState(DEFAULT_WEEKLY_CALORIES_GOAL);
  const [caloriesProgressTrackWidth, setCaloriesProgressTrackWidth] = useState(0);
  const latestActivitySheetRef = useRef(null);
  const openHistoryAfterSheetDismissRef = useRef(false);
  const activitySheetSnapPoints = React.useMemo(() => ['45%', '62%'], []);
  const [weeklyStatsByType, setWeeklyStatsByType] = useState({
    indoor: {
      totalDistance: 0,
      totalTime: 0,
      totalCalories: 0,
      totalSteps: 0,
      totalRunningTime: 0,
      averageSpeed: 0,
      sessionsCount: 0,
    },
    walk: {
      totalDistance: 0,
      totalTime: 0,
      totalCalories: 0,
      totalSteps: 0,
      totalRunningTime: 0,
      averageSpeed: 0,
      sessionsCount: 0,
    },
  });
  const [weeklyGoalsByType, setWeeklyGoalsByType] = useState(DEFAULT_WEEKLY_GOALS);
  const [showCelebration, setShowCelebration] = useState(false);
  const [celebrationType, setCelebrationType] = useState('indoor');
  const [celebrationSnapshot, setCelebrationSnapshot] = useState(null);
  const goalsCompletedByTypeRef = useRef({ indoor: false, walk: false });
  const goalsCelebrationDismissedByTypeRef = useRef({ indoor: false, walk: false });
  const activityCardPress = useRef(new Animated.Value(0)).current;
  const caloriesProgressAnimation = useRef(new Animated.Value(0)).current;
  const { refreshTrigger, triggerRefresh } = useContext(BikeContext);
  const renderActivitySheetBackdrop = React.useCallback(
    (props) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior="close"
      />
    ),
    []
  );
  const openLatestActivityHistory = () => {
    if (!latestRecord) return;
    openHistoryAfterSheetDismissRef.current = true;
    latestActivitySheetRef.current?.dismiss();
  };
  const handleLatestActivitySheetDismiss = () => {
    if (!openHistoryAfterSheetDismissRef.current) return;
    openHistoryAfterSheetDismissRef.current = false;
    if (!latestRecord) return;
    router.push({
      pathname: '/(tabs)/history',
      params: { recordId: String(latestRecord.id) },
    });
  };
  const activityCardBackground = activityCardPress.interpolate({
    inputRange: [0, 1],
    outputRange: ['#212529', '#2B3035'],
  });
  const caloriesProgressWidth = caloriesProgressAnimation.interpolate({
    inputRange: [0, 100],
    outputRange: [0, caloriesProgressTrackWidth],
    extrapolate: 'clamp',
  });
  useFocusEffect(
    React.useCallback(() => {
      let isFocused = true;
      let resetTimeout;
      const refreshHome = async () => {
        const weekStateReady = await checkWeekReset();
        setWeekStateLoaded(weekStateReady);
        await Promise.all([loadData(), loadProfile()]);
      };

      const scheduleNextWeekReset = () => {
        const nextMonday = getNextMondayOfWeek();
        const delay = Math.max(nextMonday.getTime() - Date.now() + 100, 1);
        resetTimeout = setTimeout(async () => {
          await refreshHome();
          if (isFocused) scheduleNextWeekReset();
        }, delay);
      };

      refreshHome();
      scheduleNextWeekReset();

      return () => {
        isFocused = false;
        clearTimeout(resetTimeout);
      };
    }, [refreshTrigger])
  );

  useEffect(() => {
    loadWeeklyGoals();
  }, []);

  useEffect(() => {
    if (!recordsLoaded || !weeklyGoalsLoaded || !weekStateLoaded) return;
    calculateWeeklyStats(records).catch((error) => {
      console.error('Error calculating weekly stats:', error);
    });
  }, [records, recordsLoaded, weeklyGoalsLoaded, weekStateLoaded, weeklyGoalsByType]);

  const getGreetingForHour = (hour) => {
    if (hour >= 5 && hour < 12) return 'Bom dia';
    if (hour >= 12 && hour < 18) return 'Boa tarde';
    return 'Boa noite';
  };

  const loadWeeklyGoals = async () => {
    try {
      const [savedGoals, savedCaloriesGoal] = await Promise.all([
        AsyncStorage.getItem(WEEKLY_GOALS_KEY),
        AsyncStorage.getItem(WEEKLY_CALORIES_GOAL_KEY),
      ]);
      const normalizedGoals = normalizeWeeklyGoals(savedGoals ? JSON.parse(savedGoals) : null);
      setWeeklyGoalsByType(normalizedGoals);
      const defaultCaloriesGoal = (
        parseDecimalValue(normalizedGoals.indoor.calories)
        + parseDecimalValue(normalizedGoals.walk.calories)
      );
      setWeeklyCaloriesGoal(defaultCaloriesGoal);

      if (savedCaloriesGoal !== null) {
        const parsedCaloriesGoal = parseDecimalValue(savedCaloriesGoal);
        if (parsedCaloriesGoal > 0) {
          setWeeklyCaloriesGoal(parsedCaloriesGoal);
        } else {
          console.error('Invalid saved weekly calorie goal:', savedCaloriesGoal);
        }
      }
    } catch (error) {
      console.error('Error loading weekly goals:', error);
    } finally {
      setWeeklyGoalsLoaded(true);
    }
  };

  const saveWeeklyGoals = async (nextGoals) => {
    try {
      const normalizedGoals = normalizeWeeklyGoals(nextGoals);
      setWeeklyGoalsByType(normalizedGoals);
      await AsyncStorage.setItem(WEEKLY_GOALS_KEY, JSON.stringify(normalizedGoals));
      setShowGoalsSetup(false);
      triggerRefresh();
    } catch (error) {
      console.error('Error saving weekly goals:', error);
    }
  };

  useEffect(() => {
    const updateGreeting = () => {
      const now = new Date();
      setGreeting(getGreetingForHour(now.getHours()));
    };

    updateGreeting();
    const intervalId = setInterval(updateGreeting, 60 * 1000);
    return () => clearInterval(intervalId);
  }, []);

  const checkWeekReset = async () => {
    try {
      const lastResetDate = await AsyncStorage.getItem('lastWeekReset');
      const monday = getMondayOfWeek();
      const currentWeekStart = monday.toISOString();
      
      if (!lastResetDate || new Date(lastResetDate) < monday) {
        if (lastResetDate) {
          const completedIndoor = await AsyncStorage.getItem('goalsCompletedThisWeek:indoor');
          const completedWalk = await AsyncStorage.getItem('goalsCompletedThisWeek:walk');

          if (completedIndoor !== 'true') {
            await NotificationService.addGoalMissedNotification('indoor');
          }
          if (completedWalk !== 'true') {
            await NotificationService.addGoalMissedNotification('walk');
          }
        }

        await AsyncStorage.setItem('lastWeekReset', monday.toISOString());
        await AsyncStorage.setItem('goalsCompletedThisWeek:indoor', 'false');
        await AsyncStorage.setItem('goalsCompletedThisWeek:walk', 'false');
        await AsyncStorage.removeItem('weeklyGoalCelebrationDismissed:indoor');
        await AsyncStorage.removeItem('weeklyGoalCelebrationDismissed:walk');
        const resetCompletionState = { indoor: false, walk: false };
        goalsCompletedByTypeRef.current = resetCompletionState;
        goalsCelebrationDismissedByTypeRef.current = resetCompletionState;
      } else {
        const [
          completedIndoor,
          completedWalk,
          dismissedIndoor,
          dismissedWalk,
        ] = await Promise.all([
          AsyncStorage.getItem('goalsCompletedThisWeek:indoor'),
          AsyncStorage.getItem('goalsCompletedThisWeek:walk'),
          AsyncStorage.getItem('weeklyGoalCelebrationDismissed:indoor'),
          AsyncStorage.getItem('weeklyGoalCelebrationDismissed:walk'),
        ]);
        const completionState = {
          indoor: completedIndoor === 'true',
          walk: completedWalk === 'true',
        };
        goalsCompletedByTypeRef.current = completionState;
        goalsCelebrationDismissedByTypeRef.current = {
          indoor: dismissedIndoor === currentWeekStart,
          walk: dismissedWalk === currentWeekStart,
        };
      }
      return true;
    } catch (error) {
      console.error('Error checking week reset:', error);
      return false;
    }
  };

  const loadData = async () => {
    try {
      const savedRecords = await listExerciseRecords();
      setRecords(savedRecords);
      setRecordsLoaded(true);
      const latestActivityType = savedRecords[0]?.activityType;
      setActiveTracker(latestActivityType === 'walk' ? 'walk' : 'indoor');
    } catch (error) {
      console.error('Error loading data:', error);
    }
  };

  const loadProfile = async () => {
    try {
      const savedProfile = await AsyncStorage.getItem(PROFILE_STORAGE_KEY);
      setProfile(savedProfile ? JSON.parse(savedProfile) : null);
    } catch (error) {
      console.error('Error loading profile:', error);
    }
  };

  const profileInitials = `${profile?.firstName?.trim()?.[0] || ''}${profile?.lastName?.trim()?.[0] || ''}`.toUpperCase() || 'BT';

  const syncGoalCompletionState = async (
    type,
    isCompletedNow,
    stats,
    goalsByType,
    options = { allowCelebration: true }
  ) => {
    const wasCompleted = goalsCompletedByTypeRef.current[type];
    if (isCompletedNow !== wasCompleted) {
      goalsCompletedByTypeRef.current = {
        ...goalsCompletedByTypeRef.current,
        [type]: isCompletedNow,
      };
      try {
        await AsyncStorage.setItem(`goalsCompletedThisWeek:${type}`, isCompletedNow ? 'true' : 'false');
      } catch (error) {
        console.error(`Error saving ${type} weekly goal completion state:`, error);
      }
    }

    if (!isCompletedNow || !options.allowCelebration) return;

    if (!goalsCelebrationDismissedByTypeRef.current[type]) {
      setCelebrationType(type);
      setCelebrationSnapshot({ type, stats, goals: goalsByType[type] });
      setShowCelebration(true);
    }

    const weekStart = getMondayOfWeek();
    const weekEnd = getNextMondayOfWeek();
    try {
      const savedCompletions = await AsyncStorage.getItem(COMPLETED_WEEKLY_GOALS_KEY);
      const completions = savedCompletions ? JSON.parse(savedCompletions) : [];
      const alreadyRecorded = completions.some(
        (completion) => completion.weekStart === weekStart.toISOString() && completion.type === type
      );

      if (!alreadyRecorded) {
        const completion = {
          id: `${weekStart.toISOString()}-${type}`,
          type,
          weekStart: weekStart.toISOString(),
          weekEnd: weekEnd.toISOString(),
          stats,
          goals: goalsByType[type],
          completedAt: new Date().toISOString(),
        };
        await AsyncStorage.setItem(
          COMPLETED_WEEKLY_GOALS_KEY,
          JSON.stringify([completion, ...completions].slice(0, 52))
        );
      }
    } catch (error) {
      console.error(`Error saving ${type} weekly goal summary:`, error);
    }

    if (!wasCompleted) {
      try {
        await NotificationService.addGoalCompletedNotification();
      } catch (error) {
        console.error('Error creating weekly goal completion notification:', error);
      }
    }
  };

  const dismissCelebration = async () => {
    const type = celebrationType;
    const weekStart = getMondayOfWeek().toISOString();
    goalsCelebrationDismissedByTypeRef.current = {
      ...goalsCelebrationDismissedByTypeRef.current,
      [type]: true,
    };
    setShowCelebration(false);

    try {
      await AsyncStorage.setItem(`weeklyGoalCelebrationDismissed:${type}`, weekStart);
    } catch (error) {
      console.error('Error saving weekly goal popup dismissal:', error);
    }
  };

  const calculateWeeklyStats = async (
    allRecords,
    goalsByType = weeklyGoalsByType,
    options = { allowCelebration: true }
  ) => {
    const weeklyRecords = getRecordsForCurrentWeek(allRecords);

    const byType = {
      indoor: weeklyRecords.filter(r => r.activityType === 'indoor'),
      walk: weeklyRecords.filter(r => r.activityType === 'walk'),
    };

    const buildStats = (typeRecords) => {
      const totalDistance = typeRecords.reduce((sum, r) => sum + parseDecimalValue(r.distance), 0);
      const totalTime = typeRecords.reduce((sum, r) => sum + parseDecimalValue(r.time), 0);
      const totalCalories = typeRecords.reduce((sum, r) => sum + parseDecimalValue(r.calories), 0);
      const totalSteps = typeRecords.reduce((sum, r) => sum + parseStepsValue(r.steps), 0);
      const totalRunningTime = typeRecords.reduce((sum, r) => sum + parseDecimalValue(r.runningTime), 0);
      const totalSpeed = typeRecords.reduce((sum, r) => sum + parseDecimalValue(r.speed), 0);

      return {
        totalDistance: totalDistance.toFixed(1),
        totalTime: Math.round(totalTime),
        totalCalories: Math.round(totalCalories),
        totalSteps: Math.round(totalSteps),
        totalRunningTime: Math.round(totalRunningTime),
        averageSpeed: typeRecords.length > 0 ? (totalSpeed / typeRecords.length).toFixed(1) : 0,
        sessionsCount: typeRecords.length,
      };
    };

    const nextWeeklyStatsByType = {
      indoor: buildStats(byType.indoor),
      walk: buildStats(byType.walk),
    };

    setWeeklyStatsByType(nextWeeklyStatsByType);

    const indoorCompletedNow = areWeeklyGoalsComplete(
      'indoor',
      nextWeeklyStatsByType.indoor,
      goalsByType.indoor
    );
    const walkCompletedNow = areWeeklyGoalsComplete(
      'walk',
      nextWeeklyStatsByType.walk,
      goalsByType.walk
    );

    await syncGoalCompletionState('indoor', indoorCompletedNow, nextWeeklyStatsByType.indoor, goalsByType, options);
    await syncGoalCompletionState('walk', walkCompletedNow, nextWeeklyStatsByType.walk, goalsByType, options);
  };




  const getProgressData = () => {
    const stats = weeklyStatsByType[activeTracker];
    const goals = weeklyGoalsByType[activeTracker];
    const safeProgress = (current, goal) => {
      const goalNumber = parseDecimalValue(goal);
      if (goalNumber <= 0) return 0;
      return Math.min(parseDecimalValue(current) / goalNumber, 1);
    };
    const labels = ['Distancia', 'Tempo', 'Calorias'];
    const data = [
      safeProgress(stats.totalDistance, goals.distance),
      safeProgress(stats.totalTime, goals.time),
      safeProgress(stats.totalCalories, goals.calories),
    ];

    return { labels, data };
  };

  const getProgressPercentage = (current, goal) => {
    const currentValue = parseDecimalValue(current);
    const goalValue = parseDecimalValue(goal);
    if (!goalValue || goalValue <= 0) return 0;
    return Math.min(Math.round((currentValue / goalValue) * 100), 100);
  };

  const formatDate = (date) => {
    const options = { weekday: 'long', day: 'numeric', month: 'long' };
    return new Date(date).toLocaleDateString('pt-BR', options);
  };

  const getTrackerLabel = (type) => (type === 'walk' ? 'Caminhada' : 'Bic. Ergométrica');

  const activeWeeklyStats = weeklyStatsByType[activeTracker];
  const activeWeeklyGoals = weeklyGoalsByType[activeTracker];
  const latestRecord = records[0];
  const latestActivityIsWalk = latestRecord?.activityType === 'walk';
  const latestActivityColor = latestActivityIsWalk ? '#38BDF8' : '#C6F432';
  const latestActivityLabel = latestActivityIsWalk ? 'Caminhada' : 'Bicicleta ergométrica';
  const latestRecordLabel = latestRecord
    ? `${latestActivityLabel} · ${new Date(latestRecord.date).toLocaleDateString('pt-BR', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    })}`
    : 'Nenhuma atividade registrada ainda';
  const longestStreak = getLongestExerciseStreak(records);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const date = getMondayOfWeek();
    date.setDate(date.getDate() + index);
    return {
      date,
      key: getLocalDateKey(date),
      label: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'][index],
      accessibilityLabel: [
        'segunda-feira',
        'terça-feira',
        'quarta-feira',
        'quinta-feira',
        'sexta-feira',
        'sábado',
        'domingo',
      ][index],
    };
  });
  const completedWeekDays = new Set(
    records
      .map((record) => new Date(record.date))
      .filter((date) => Number.isFinite(date.getTime()))
      .map(getLocalDateKey)
  );
  const caloriesLastSevenDays = getCombinedCaloriesForLastSevenDays(records);
  const stepsLastSevenDays = getWalkingStepsForLastSevenDays(records);
  const walkingStepsGoal = parseStepsValue(weeklyGoalsByType.walk.steps);
  const stepsRemaining = Math.max(walkingStepsGoal - stepsLastSevenDays, 0);
  const stepsSupportingText = walkingStepsGoal === 0
    ? 'Defina uma meta semanal de passos.'
    : stepsLastSevenDays >= walkingStepsGoal
      ? 'Meta alcançada nos últimos 7 dias.'
      : `Faltam ${formatIntegerPtBr(stepsRemaining)} passos para a meta.`;
  const caloriesProgressPercent = weeklyCaloriesGoal > 0
    ? Math.min((caloriesLastSevenDays / weeklyCaloriesGoal) * 100, 100)
    : 0;
  const caloriesProgressTarget = caloriesProgressPercent > 0
    ? Math.max(caloriesProgressPercent, 2)
    : 0;
  const caloriesRemaining = Math.max(weeklyCaloriesGoal - caloriesLastSevenDays, 0);
  const caloriesSupportingText = caloriesLastSevenDays >= weeklyCaloriesGoal
    ? 'Meta alcançada nos últimos 7 dias.'
    : caloriesLastSevenDays > 0
      ? `Faltam ${formatIntegerPtBr(caloriesRemaining)} kcal para alcançar a meta.`
      : 'Registre uma atividade para começar a contagem.';

  useEffect(() => {
    Animated.timing(caloriesProgressAnimation, {
      toValue: caloriesProgressTarget,
      duration: 600,
      easing: Easing.out(Easing.ease),
      useNativeDriver: false,
    }).start();
  }, [caloriesProgressTarget, caloriesProgressAnimation]);

  const animateActivityCardPress = (toValue) => {
    Animated.timing(activityCardPress, {
      toValue,
      duration: 120,
      useNativeDriver: false,
    }).start();
  };
  const celebrationStats =
    celebrationSnapshot?.type === celebrationType
      ? celebrationSnapshot.stats
      : weeklyStatsByType[celebrationType];
  const celebrationGoals =
    celebrationSnapshot?.type === celebrationType
      ? celebrationSnapshot.goals
      : weeklyGoalsByType[celebrationType];
  const celebrationWeekStart = getMondayOfWeek();
  const celebrationWeekEnd = getNextMondayOfWeek();
  celebrationWeekEnd.setDate(celebrationWeekEnd.getDate() - 1);

  return (
    <View style={styles.container}>
      <View
        style={styles.header}
        onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}
      >
        <View>
          <Text style={styles.headerTitle}>{greeting}</Text>
          <Text style={styles.headerSubtitle}>{formatDate(new Date())}</Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.profileButton}
            onPress={() => router.push('/(tabs)/profile')}
            accessibilityRole="button"
            accessibilityLabel="Abrir perfil"
          >
            {profile?.pictureUri ? (
              <Image source={{ uri: profile.pictureUri }} style={styles.profileImage} />
            ) : (
              <Text style={styles.profileInitials}>{profileInitials}</Text>
            )}
          </TouchableOpacity>
          <NotificationBell />
        </View>
      </View>

    <ScrollView
      style={styles.scrollView}
      contentContainerStyle={[
        styles.scrollContent,
        { paddingTop: headerHeight + 24 },
      ]}
      showsVerticalScrollIndicator={false}
    >

      <WeeklyGoalCelebrationModal
        visible={showCelebration}
        onDismiss={dismissCelebration}
        activityType={celebrationType}
        weekStart={celebrationWeekStart}
        weekEnd={celebrationWeekEnd}
        records={records}
        stats={celebrationStats}
        goals={celebrationGoals}
      />

      <WeeklyGoalsSetupModal
        visible={showGoalsSetup}
        onClose={() => setShowGoalsSetup(false)}
        onSave={saveWeeklyGoals}
        goalsByType={weeklyGoalsByType}
        statsByType={weeklyStatsByType}
      />

      <View style={styles.trackerToggle}>
        {['indoor', 'walk'].map((type) => {
          const isActive = activeTracker === type;
          return (
            <TouchableOpacity
              key={type}
              style={[styles.trackerTab, isActive && styles.trackerTabActive]}
              onPress={() => setActiveTracker(type)}
            >
              <Text style={[styles.trackerTabText, isActive && styles.trackerTabTextActive]}>
                {getTrackerLabel(type)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.progressSection}>
        <View style={styles.sectionTitleRow}>
          
          <Text style={styles.sectionTitleCompact}>Metas Semanais</Text>
          <TouchableOpacity
            style={styles.editGoalsButton}
            onPress={() => setShowGoalsSetup(true)}
          >
            <Ionicons name="options-outline" size={14} color="#E2E8F0" />
            <Text style={styles.editGoalsButtonText}>Ajustar</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.glassCard}>
          <LinearGradient
            colors={['rgba(39, 43, 47, 0.6)', 'rgba(23, 25, 27, 0.6)']}
            style={styles.glassGradient}
          >
            <View style={styles.glassContent}>
              <View style={styles.progressChartContainer}>
                <ProgressChart
                  data={getProgressData()}
                  width={width - 96}
                  height={305}
                  strokeWidth={30}
                  radius={50}
                  chartConfig={{
                     backgroundColor: 'transparent',
                     backgroundGradientFromOpacity: 1,
                     backgroundGradientToOpacity: 0,
                    color: (opacity = 1, index) => {
                      const colors = [
                        `rgba(0, 238, 255, ${opacity})`,
                        `rgba(102, 255, 0, ${opacity})`,
                        `rgba(250, 0, 58, ${opacity})`,

                      ];
                      return colors[index];
                    },
                    labelColor: () => 'transparent',
                  }}
                  hideLegend={true}
                  style={styles.progressChart}
                />
                <View style={styles.progressCenter}>
                  <Text style={styles.progressCenterValue}>
                    {Math.round((getProgressData().data.reduce((a, b) => a + b, 0) / getProgressData().data.length) * 100)}%
                  </Text>
                  <Text style={styles.progressCenterLabel}>Concluído</Text>
                </View>
              </View>
              
              <View style={styles.progressLegend}>
                <View style={styles.legendRow}>
                  <View style={styles.legendItemHeader}>
                    <Text style={styles.legendLabel}>Distância</Text>
                    <Text style={styles.legendPercent}>
                      {getProgressPercentage(activeWeeklyStats.totalDistance, activeWeeklyGoals.distance)}%
                    </Text>
                  </View>
                  <Text style={styles.legendValue}>
                    {activeWeeklyStats.totalDistance}/{activeWeeklyGoals.distance} km
                  </Text>
                  <View style={styles.progressBarContainer}>
                    <View style={[styles.progressBarBackground, { backgroundColor: 'rgba(239, 68, 68, 0.2)' }]}>
                      <View
                        style={[
                          styles.progressBarFill,
                          {
                            width: `${Math.min(getProgressPercentage(activeWeeklyStats.totalDistance, activeWeeklyGoals.distance), 100)}%`,
                            backgroundColor: '#63dae6',
                          },
                        ]}
                      />
                    </View>
                  </View>
                </View>

                {/* Time */}
                <View style={styles.legendRow}>
                  <View style={styles.legendItemHeader}>
                    <Text style={styles.legendLabel}>Tempo</Text>
                    <Text style={styles.legendPercent}>
                      {getProgressPercentage(activeWeeklyStats.totalTime, activeWeeklyGoals.time)}%
                    </Text>
                  </View>
                  <Text style={styles.legendValue}>
                    {activeWeeklyStats.totalTime}/{activeWeeklyGoals.time} min
                  </Text>
                  <View style={styles.progressBarContainer}>
                    <View style={[styles.progressBarBackground, { backgroundColor: 'rgba(59, 130, 246, 0.2)' }]}>
                      <View
                        style={[
                          styles.progressBarFill,
                          {
                            width: `${Math.min(getProgressPercentage(activeWeeklyStats.totalTime, activeWeeklyGoals.time), 100)}%`,
                            backgroundColor: '#98f84a',
                          },
                        ]}
                      />
                    </View>
                  </View>
                </View>

                <View style={styles.legendRow}>
                  <View style={styles.legendItemHeader}>
                    <Text style={styles.legendLabel}>Calorias</Text>
                    <Text style={styles.legendPercent}>
                      {getProgressPercentage(activeWeeklyStats.totalCalories, activeWeeklyGoals.calories)}%
                    </Text>
                  </View>
                  <Text style={styles.legendValue}>
                    {activeWeeklyStats.totalCalories}/{activeWeeklyGoals.calories}
                  </Text>
                  <View style={styles.progressBarContainer}>
                    <View style={[styles.progressBarBackground, { backgroundColor: 'rgba(34, 197, 94, 0.2)' }]}>
                      <View
                        style={[
                          styles.progressBarFill,
                          {
                            width: `${Math.min(getProgressPercentage(activeWeeklyStats.totalCalories, activeWeeklyGoals.calories), 100)}%`,
                            backgroundColor: '#db374f',
                          },
                        ]}
                      />
                    </View>
                  </View>
                </View>

                {activeTracker === 'walk' && parseStepsValue(activeWeeklyGoals.steps || 0) > 0 && (
                  <View style={styles.legendRow}>
                    <View style={styles.legendItemHeader}>
                      <Text style={styles.legendLabel}>Passos</Text>
                      <Text style={styles.legendPercent}>
                        {getProgressPercentage(parseStepsValue(activeWeeklyStats.totalSteps), parseStepsValue(activeWeeklyGoals.steps))}%
                      </Text>
                    </View>
                    <Text style={styles.legendValue}>
                      {formatIntegerPtBr(parseStepsValue(activeWeeklyStats.totalSteps))}/{formatIntegerPtBr(parseStepsValue(activeWeeklyGoals.steps))}
                    </Text>
                    <View style={styles.progressBarContainer}>
                      <View style={[styles.progressBarBackground, { backgroundColor: 'rgba(148, 163, 184, 0.2)' }]}>
                        <View
                          style={[
                            styles.progressBarFill,
                            {
                              width: `${Math.min(getProgressPercentage(parseStepsValue(activeWeeklyStats.totalSteps), parseStepsValue(activeWeeklyGoals.steps)), 100)}%`,
                              backgroundColor: '#38BDF8',
                            },
                          ]}
                        />
                      </View>
                    </View>
                  </View>
                )}

                {activeTracker === 'walk' && (
                  <View style={styles.legendRow}>
                    <View style={styles.legendItemHeader}>
                      <Text style={styles.legendLabel}>Tempo de corrida</Text>
                      {parseDecimalValue(activeWeeklyGoals.runningTime) > 0 && (
                        <Text style={styles.legendPercent}>
                          {getProgressPercentage(activeWeeklyStats.totalRunningTime, activeWeeklyGoals.runningTime)}%
                        </Text>
                      )}
                    </View>
                    <Text style={styles.legendValue}>
                      {parseDecimalValue(activeWeeklyGoals.runningTime) > 0
                        ? `${activeWeeklyStats.totalRunningTime}/${activeWeeklyGoals.runningTime} min`
                        : `${activeWeeklyStats.totalRunningTime} min acumulados`}
                    </Text>
                    {parseDecimalValue(activeWeeklyGoals.runningTime) > 0 ? (
                      <View style={styles.progressBarContainer}>
                        <View style={[styles.progressBarBackground, { backgroundColor: 'rgba(34, 211, 238, 0.2)' }]}>
                          <View
                            style={[
                              styles.progressBarFill,
                              {
                                width: `${Math.min(getProgressPercentage(activeWeeklyStats.totalRunningTime, activeWeeklyGoals.runningTime), 100)}%`,
                                backgroundColor: '#22D3EE',
                              },
                            ]}
                          />
                        </View>
                      </View>
                    ) : (
                      <Text style={styles.legendValue}>Defina uma meta semanal em Ajustar</Text>
                    )}
                  </View>
                )}
              </View>
            </View>
          </LinearGradient>
        </View>
      </View>

      <View style={styles.homeSummaryList}>
        <TouchableOpacity
          disabled={!latestRecord}
          activeOpacity={1}
          accessibilityRole="button"
          accessibilityLabel={latestRecord ? `Ver detalhes de ${latestRecordLabel}` : undefined}
          onPress={() => latestRecord && latestActivitySheetRef.current?.present()}
          onPressIn={() => animateActivityCardPress(1)}
          onPressOut={() => animateActivityCardPress(0)}
        >
          <Animated.View style={[styles.homeCard, { backgroundColor: activityCardBackground }]}>
            <View style={styles.activityHeader}>
              <View style={styles.homeCardIcon}>
                <Ionicons
                  name={latestActivityIsWalk ? 'walk-outline' : 'bicycle-outline'}
                  size={22}
                  color={latestActivityColor}
                />
              </View>
              <View style={styles.activityHeaderCopy}>
                <Text style={styles.homeCardCaption}>Última atividade</Text>
                <Text style={styles.activityTitle} numberOfLines={1} ellipsizeMode="tail">
                  {latestRecordLabel}
                </Text>
              </View>
              <Ionicons name="chevron-up" size={20} color="#94A3B8" />
            </View>
            <View style={styles.homeCardDivider} />
            <View style={styles.activityStatsRow}>
              <View style={styles.activityStat}>
                <Text style={styles.activityStatValue} numberOfLines={1}>
                  {formatWorkoutMinutes(latestRecord?.time)}
                </Text>
                <Text style={styles.activityStatLabel}>Tempo</Text>
              </View>
              <View style={styles.activityStatDivider} />
              <View style={[styles.activityStat, styles.activityStatSeparated]}>
                <View style={styles.activityStatValueRow}>
                  <Text style={styles.activityStatValue} numberOfLines={1}>
                    {formatDecimalPtBr(parseDecimalValue(latestRecord?.distance))}
                  </Text>
                  <Text style={styles.activityStatUnit}>km</Text>
                </View>
                <Text style={styles.activityStatLabel}>Distância</Text>
              </View>
              <View style={styles.activityStatDivider} />
              <View style={[styles.activityStat, styles.activityStatSeparated]}>
                <View style={styles.activityStatValueRow}>
                  <Text style={styles.activityStatValue} numberOfLines={1}>
                    {formatIntegerPtBr(parseDecimalValue(latestRecord?.runningTime))}
                  </Text>
                  <Text style={styles.activityStatUnit}>min</Text>
                </View>
                <Text style={styles.activityStatLabel}>Corrida</Text>
              </View>
            </View>
          </Animated.View>
        </TouchableOpacity>

        <View style={[styles.homeCard, styles.streakCard]}>
          <Text style={styles.streakTitle} accessibilityRole="header">
            Sequência semanal
          </Text>
          <View style={styles.streakOverviewRow}>
            <View style={styles.streakRecordTile}>
              <View style={styles.streakIconWrap}>
                <Ionicons name="pulse-outline" size={25} color="#FFFFFF" />
              </View>
              <View style={styles.streakRecordValueRow}>
                <Text style={styles.streakRecordValue} numberOfLines={1} adjustsFontSizeToFit>
                  {formatIntegerPtBr(longestStreak)}
                </Text>
                <Text style={styles.streakRecordUnit}>
                  {longestStreak === 1 ? 'dia' : 'dias'}
                </Text>
              </View>
              <Text style={styles.streakRecordCaption}>maior sequência</Text>
            </View>
            <View style={styles.streakDetails}>
              <View style={styles.streakLifetime}>
                <Text style={styles.streakLifetimeValue} numberOfLines={1} adjustsFontSizeToFit>
                  {formatIntegerPtBr(records.length)}
                </Text>
                <Text style={styles.streakLifetimeLabel}>exercícios no total</Text>
              </View>
              <View style={styles.streakDaysRow}>
                {weekDays.map(({ date, key, label, accessibilityLabel }) => {
                  const hasWorkout = completedWeekDays.has(key);
                  const isToday = date.getTime() === today.getTime();
                  return (
                    <View
                      key={key}
                      style={styles.streakDay}
                      accessible
                      accessibilityLabel={`${accessibilityLabel}: ${hasWorkout ? 'atividade registrada' : 'sem atividade'}`}
                    >
                      <View
                        style={[
                          styles.streakDayCircle,
                          hasWorkout
                            ? styles.streakDayCompleted
                            : isToday
                              ? styles.streakDayToday
                              : styles.streakDayInactive,
                        ]}
                      >
                        {hasWorkout && (
                          <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                        )}
                      </View>
                      <Text
                        style={[
                          styles.streakDayLabel,
                          hasWorkout
                            ? styles.streakDayLabelCompleted
                            : isToday
                              ? styles.streakTodayText
                              : styles.streakDayLabelInactive,
                        ]}
                      >
                        {label}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          </View>
        </View>

        <View style={styles.caloriesCard}>
          <View style={styles.caloriesCardHeader}>
            <View style={styles.caloriesIdentity}>
              <View style={styles.caloriesIcon}>
                <Ionicons name="flame" size={25} color="#C6F432" />
              </View>
              <View style={styles.caloriesCardCopy}>
                <Text style={styles.caloriesTitle}>Calorias</Text>
                <Text style={styles.caloriesSubtitle} numberOfLines={1}>
                  Indoor + caminhada · últimos 7 dias
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.caloriesValueRow}>
            <Text style={styles.caloriesCurrentValue}>
              {formatIntegerPtBr(caloriesLastSevenDays)}
            </Text>
            <Text style={styles.caloriesUnit}>kcal</Text>
            <View style={styles.caloriesGoalPill}>
              <Text style={styles.caloriesGoalValue}>
                de {formatIntegerPtBr(weeklyCaloriesGoal)} kcal
              </Text>
            </View>
          </View>

          <Text style={styles.caloriesSupportingText}>{caloriesSupportingText}</Text>

          <View style={styles.caloriesProgressHeader}>
            <Text style={styles.caloriesProgressLabel}>Progresso da meta</Text>
            <Text style={styles.caloriesProgressValue}>
              {formatIntegerPtBr(caloriesLastSevenDays)} / {formatIntegerPtBr(weeklyCaloriesGoal)} kcal
            </Text>
          </View>
          <View
            style={styles.caloriesProgressTrack}
            onLayout={(event) => setCaloriesProgressTrackWidth(event.nativeEvent.layout.width)}
          >
            <Animated.View style={[styles.caloriesProgressFill, { width: caloriesProgressWidth }]} />
          </View>
        </View>

        <View style={styles.caloriesCard}>
          <View style={styles.caloriesCardHeader}>
            <View style={styles.caloriesIdentity}>
              <View style={styles.caloriesIcon}>
                <Ionicons name="footsteps" size={25} color="#3478F6" />
              </View>
              <View style={styles.caloriesCardCopy}>
                <Text style={styles.caloriesTitle}>Total de passos</Text>
                <Text style={styles.caloriesSubtitle} numberOfLines={1}>
                  Caminhada · últimos 7 dias
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.stepsMetricsRow}>
            <View style={styles.stepsNumberCopy}>
              <View style={styles.stepsValueRow}>
                <Text style={styles.stepsCurrentValue}>
                  {formatIntegerPtBr(stepsLastSevenDays)}
                </Text>
                <Text style={styles.stepsUnit}>passos</Text>
              </View>
              <Text style={styles.stepsSupportingText}>{stepsSupportingText}</Text>
            </View>
            <StepsGoalRing current={stepsLastSevenDays} goal={walkingStepsGoal} />
          </View>
        </View>
      </View>
      <View style={{ height: 40 }} />
    </ScrollView>
    <BottomSheetModal
      ref={latestActivitySheetRef}
      index={0}
      snapPoints={activitySheetSnapPoints}
      enablePanDownToClose
      backdropComponent={renderActivitySheetBackdrop}
      backgroundStyle={styles.activitySheetBackground}
      handleIndicatorStyle={styles.activitySheetHandle}
      onDismiss={handleLatestActivitySheetDismiss}
    >
      <BottomSheetView style={styles.activitySheetContent}>
        <View style={styles.activitySheetHeader}>
          <View style={styles.activitySheetHeading}>
            <Text style={styles.activitySheetEyebrow}>RESUMO DA ATIVIDADE</Text>
            <Text style={styles.activitySheetTitle}>{latestRecordLabel}</Text>
          </View>
          <TouchableOpacity
            style={styles.activitySheetCloseButton}
            onPress={() => latestActivitySheetRef.current?.dismiss()}
            accessibilityRole="button"
            accessibilityLabel="Fechar resumo da atividade"
          >
            <Ionicons name="close" size={20} color="#E2E8F0" />
          </TouchableOpacity>
        </View>

        <View style={styles.activitySheetStatsRow}>
          <View style={styles.activitySheetStat}>
            <Text style={styles.activitySheetStatLabel}>Tempo</Text>
            <Text style={styles.activitySheetStatValue}>
              {formatWorkoutMinutes(latestRecord?.time)}
            </Text>
          </View>
          <View style={styles.activitySheetStat}>
            <Text style={styles.activitySheetStatLabel}>Distância</Text>
            <Text style={styles.activitySheetStatValue}>
              {formatDecimalPtBr(parseDecimalValue(latestRecord?.distance))} km
            </Text>
          </View>
        </View>
        <View style={styles.activitySheetStatsRow}>
          <View style={styles.activitySheetStat}>
            <Text style={styles.activitySheetStatLabel}>Velocidade</Text>
            <Text style={styles.activitySheetStatValue}>
              {formatDecimalPtBr(parseDecimalValue(latestRecord?.speed))} km/h
            </Text>
          </View>
          <View style={styles.activitySheetStat}>
            <Text style={styles.activitySheetStatLabel}>Calorias</Text>
            <Text style={styles.activitySheetStatValue}>
              {formatIntegerPtBr(parseDecimalValue(latestRecord?.calories))} kcal
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.activitySheetHistoryButton}
          onPress={openLatestActivityHistory}
          accessibilityRole="button"
        >
          <Text style={styles.activitySheetHistoryButtonText}>Ver no histórico</Text>
          <Ionicons name="arrow-forward" size={18} color="#17191B" />
        </TouchableOpacity>
      </BottomSheetView>
    </BottomSheetModal>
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
    paddingTop: 140,
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    backgroundColor: '#17191B',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 60,
    paddingHorizontal: 24,
    paddingBottom: 10,
  },
  trackerToggle: {
    flexDirection: 'row',
    marginHorizontal: 24,
    marginBottom: 16,
    backgroundColor: '#000',
    borderRadius: 15,
    padding: 6
  },
  trackerTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  trackerTabActive: {
    backgroundColor: '#fff',
  },
  trackerTabText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },
  trackerTabTextActive: {
    color: 'black',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 16, 
    color: '#94A3B8',
    textTransform: 'capitalize',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  profileButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#272B2F',
    borderWidth: 1,
    borderColor: '#17191B',
    overflow: 'hidden',
  },
  profileImage: {
    width: '100%',
    height: '100%',
  },
  profileInitials: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  glassCard: {
    marginHorizontal: 24,
    marginBottom: 24,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
  glassGradient: {
    borderRadius: 20,
  },
  glassContent: {
    padding: 20,
  },
  progressSection: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 16,
    paddingHorizontal: 24,
  },
  sectionTitleRow: {
    position: 'relative',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingRight: 24,
    paddingBottom: 10,
    minHeight: 36,
  },
  sectionTitleCompact: {
    fontSize: 20,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  editGoalsButton: {
    position: 'absolute',
    right: 24,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#000',
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  editGoalsButtonText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '700',
  },
  progressChartContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  progressChart: {
    borderRadius: 20,
  },
  progressCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressCenterValue: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#FFFFFF',

  },
  progressCenterLabel: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 4,
  },
  progressLegend: {
    marginTop: 20,
  },
  legendRow: {
    marginBottom: 16,
  },
  legendItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  legendLabel: {
    fontSize: 12,
    color: '#FFFFFF',
    opacity: 0.9,
    fontWeight: '500',
  },
  legendValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#E2E8F0',
    marginBottom: 8,
  },
  legendPercent: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  progressBarContainer: {
    overflow: 'hidden',
  },
  progressBarBackground: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 24,
    marginBottom: 24,
    justifyContent: 'space-between',
    
  },
  homeSummaryList: {
    paddingHorizontal: 24,
    marginBottom: 24,
    gap: 12,
  },
  homeCard: {
    backgroundColor: '#212529',
    borderRadius: 20,
    padding: 16,
  },
  streakCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F3D1D4',
    shadowColor: '#7F1D1D',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  activitySheetBackground: {
    backgroundColor: '#17191B',
    borderRadius: 26,
  },
  activitySheetHandle: {
    width: 42,
    backgroundColor: '#64748B',
  },
  activitySheetContent: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 6,
    paddingBottom: 24,
    gap: 12,
  },
  activitySheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  activitySheetHeading: {
    flex: 1,
  },
  activitySheetEyebrow: {
    color: '#C6F432',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 4,
  },
  activitySheetTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '600',
  },
  activitySheetCloseButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: '#272B2F',
    marginLeft: 12,
  },
  activitySheetStatsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  activitySheetStat: {
    flex: 1,
    minHeight: 76,
    justifyContent: 'center',
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#212529',
  },
  activitySheetStatLabel: {
    color: '#94A3B8',
    fontSize: 12,
    marginBottom: 6,
  },
  activitySheetStatValue: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
  activitySheetHistoryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
    paddingVertical: 15,
    borderRadius: 16,
    backgroundColor: '#C6F432',
  },
  activitySheetHistoryButtonText: {
    color: '#17191B',
    fontSize: 15,
    fontWeight: '700',
  },
  activityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  homeCardIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  activityHeaderCopy: {
    flex: 1,
  },
  homeCardCaption: {
    color: '#94A3B8',
    fontSize: 12,
    lineHeight: 16,
  },
  activityTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '500',
  },
  homeCardDivider: {
    height: 1,
    backgroundColor: '#363B40',
    marginTop: 14,
    marginBottom: 14,
  },
  activityStatsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  activityStat: {
    flex: 1,
    justifyContent: 'center',
    minWidth: 0,
  },
  activityStatSeparated: {
    paddingLeft: 14,
  },
  activityStatDivider: {
    width: 1,
    backgroundColor: '#363B40',
  },
  activityStatValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  activityStatValue: {
    color: '#FFFFFF',
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    flexShrink: 1,
  },
  activityStatUnit: {
    color: '#94A3B8',
    fontSize: 12,
    marginLeft: 4,
  },
  activityStatLabel: {
    color: '#94A3B8',
    fontSize: 12,
    lineHeight: 16,
    marginTop: 3,
  },
  streakTitle: {
    color: '#17191B',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 12,
  },
  streakOverviewRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
  },
  streakRecordTile: {
    width: 104,
    aspectRatio: 1,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 6,
    borderRadius: 17,
    backgroundColor: '#D9434D',
  },
  streakIconWrap: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: '#17191B',
    marginBottom: 5,
  },
  streakRecordValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 4,
  },
  streakRecordValue: {
    color: '#FFFFFF',
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '900',
  },
  streakRecordUnit: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  streakRecordCaption: {
    color: '#FFE7E8',
    fontSize: 9,
    lineHeight: 11,
    textAlign: 'center',
    marginTop: 3,
  },
  streakDetails: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  streakLifetime: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  streakLifetimeValue: {
    color: '#17191B',
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '800',
    textAlign: 'center',
  },
  streakLifetimeLabel: {
    color: '#6B7280',
    fontSize: 11,
    lineHeight: 15,
    marginTop: 1,
    textAlign: 'center',
  },
  streakDaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 2,
  },
  streakDay: {
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  streakDayCircle: {
    width: 23,
    height: 23,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakDayCompleted: {
    backgroundColor: '#D9434D',
  },
  streakDayToday: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D9434D',
  },
  streakDayInactive: {
    backgroundColor: '#FCE8E9',
  },
  streakDayLabel: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '700',
    marginTop: 5,
  },
  streakDayLabelCompleted: {
    color: '#B4232D',
  },
  streakDayLabelInactive: {
    color: '#6B7280',
  },
  streakTodayText: {
    color: '#B4232D',
  },
  caloriesCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E5E7EB',
    borderWidth: 1,
    borderRadius: 24,
    padding: 20,
    minHeight: 230,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 2,
  },
  caloriesIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#111315',
  },
  caloriesCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  caloriesIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  caloriesCardCopy: {
    flex: 1,
    marginLeft: 12,
  },
  caloriesTitle: {
    color: '#111315',
    fontSize: 16,
    fontWeight: '700',
  },
  caloriesSubtitle: {
    color: '#62676D',
    fontSize: 12,
    marginTop: 2,
  },
  caloriesValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: 8,
  },
  caloriesCurrentValue: {
    color: '#111315',
    fontSize: 44,
    fontWeight: '800',
    letterSpacing: -1,
    lineHeight: 52,
  },
  caloriesUnit: {
    color: '#4B5055',
    fontSize: 19,
    fontWeight: '500',
    marginLeft: -3,
  },
  caloriesGoalPill: {
    borderRadius: 999,
    backgroundColor: '#F1F3F4',
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginLeft: 2,
  },
  caloriesGoalValue: {
    color: '#30343A',
    fontSize: 12,
    fontWeight: '600',
  },
  caloriesSupportingText: {
    color: '#62676D',
    fontSize: 13,
    lineHeight: 18,
    marginTop: 6,
  },
  caloriesProgressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 20,
    marginBottom: 8,
  },
  caloriesProgressLabel: {
    flexShrink: 1,
    color: '#62676D',
    fontSize: 12,
  },
  caloriesProgressValue: {
    flexShrink: 1,
    color: '#111315',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'right',
  },
  caloriesProgressTrack: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: '#E6E9EB',
  },
  caloriesProgressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#C6F432',
  },
  stepsMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepsNumberCopy: {
    flex: 1,
    marginRight: 12,
  },
  stepsValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: 6,
  },
  stepsCurrentValue: {
    color: '#111315',
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: -0.5,
    lineHeight: 44,
  },
  stepsUnit: {
    color: '#62676D',
    fontSize: 12,
  },
  stepsSupportingText: {
    color: '#62676D',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
  },
  stepsGoalRing: {
    width: STEP_RING_SIZE,
    height: STEP_RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepsRingCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepsRingGoal: {
    color: '#20252B',
    fontSize: 13,
    fontWeight: '700',
  },
  stepsRingCaption: {
    color: '#7A848F',
    fontSize: 10,
    marginTop: 2,
  },
  glassStatCard: {
    backgroundColor: '#040404',
    width: (width - 64) / 2,
    marginBottom: 16,
    borderRadius: 16,
  },
  statGradient: {
    padding: 16,
  },
  statValue: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#ffff',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 2,
  },
  statSubtitle: {
    fontSize: 12,
    color: '#0078d4',
  },
  motivationText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    textAlign: 'center',
  },
});
