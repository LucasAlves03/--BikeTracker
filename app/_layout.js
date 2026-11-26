  import React, { useState } from 'react';
  import { View, StyleSheet } from 'react-native';
  import { Stack } from 'expo-router';
  import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
  import { GestureHandlerRootView } from 'react-native-gesture-handler';
  import { BikeProvider } from '../src/context/BikeContext';
  import AnimatedSplash from '../src/components/AnimatedSplash';
 

  export default function Layout() {
    const [splashVisible, setSplashVisible] = useState(true);


    return (
      <GestureHandlerRootView style={styles.root}>
        <BottomSheetModalProvider>
          <View style={styles.root}>
            <BikeProvider>
              {splashVisible ? (
                <AnimatedSplash onFinish={() => setSplashVisible(false)} />
              ) : (
                <Stack
                  screenOptions={{
                    headerShown: false,
                    contentStyle: { backgroundColor: '#17191B' },
                    animation: 'fade',
                  }}
                />
              )}
            </BikeProvider>
          </View>
        </BottomSheetModalProvider>
      </GestureHandlerRootView>
    );
  }

  const styles = StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: '#17191B',
    },
  });
