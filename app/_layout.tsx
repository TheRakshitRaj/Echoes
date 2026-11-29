import React, { useEffect, useState, useRef } from 'react';
import { Stack } from 'expo-router';
import {
  View,
  StyleSheet,
  Animated,
  Easing,
  Image,
  Text,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { supabase } from '../src/lib/supabase';

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [showSplash, setShowSplash] = useState(true);

  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  // Animated values for Splash Screen
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.85)).current;
  const splashOpacity = useRef(new Animated.Value(1)).current;
  const ripple1 = useRef(new Animated.Value(0)).current;
  const ripple2 = useRef(new Animated.Value(0)).current;
  const rippleLoopRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    // 1. Start Logo Entrance Animation
    Animated.parallel([
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 700,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 6,
        tension: 40,
        useNativeDriver: true,
      }),
    ]).start();

    // 2. Start Sonar/Echo Wave Ripples
    const createRipple = (val: Animated.Value) =>
      Animated.sequence([
        Animated.timing(val, {
          toValue: 1,
          duration: 1800,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(val, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]);

    rippleLoopRef.current = Animated.loop(
      Animated.stagger(600, [
        createRipple(ripple1),
        createRipple(ripple2),
      ])
    );
    rippleLoopRef.current.start();

    // 3. Initialize Session
    async function initSession() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          await supabase.auth.signInWithPassword({
            email: 'explorer@soundpostcards.internal',
            password: 'Password123!',
          });
        }
      } catch (e) {
        console.warn('Auto-session initialization notice:', e);
      } finally {
        setReady(true);
      }
    }

    initSession();

    return () => {
      if (rippleLoopRef.current) {
        rippleLoopRef.current.stop();
        rippleLoopRef.current = null;
      }
    };
  }, []);

  // Exit transition when both fonts and session are initialized
  useEffect(() => {
    if (ready && fontsLoaded) {
      const timer = setTimeout(() => {
        Animated.parallel([
          Animated.timing(splashOpacity, {
            toValue: 0,
            duration: 450,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(logoScale, {
            toValue: 1.08,
            duration: 450,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
        ]).start(() => {
          if (rippleLoopRef.current) {
            rippleLoopRef.current.stop();
            rippleLoopRef.current = null;
          }
          setShowSplash(false);
        });
      }, 1200);

      return () => clearTimeout(timer);
    }
  }, [ready, fontsLoaded]);

  return (
    <View style={styles.rootContainer}>
      <StatusBar style="dark" />

      {/* Main App Screens */}
      {(ready && fontsLoaded) && (
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: '#000000' },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          <Stack.Screen name="postcard/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="echo-record" options={{ headerShown: false }} />
        </Stack>
      )}

      {/* High-End Animated Splash Screen with Transitions */}
      {showSplash && (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.splashContainer,
            { opacity: splashOpacity },
          ]}
          pointerEvents={ready && fontsLoaded ? 'none' : 'auto'}
        >
          {/* Subtle Ambient Background Gradient */}
          <View style={styles.ambientBackdrop} />

          {/* Concentric Echo Wave 1 */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.splashRipple,
              {
                transform: [
                  {
                    scale: ripple1.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.7, 1.8],
                    }),
                  },
                ],
                opacity: ripple1.interpolate({
                  inputRange: [0, 0.4, 1],
                  outputRange: [0.35, 0.2, 0],
                }),
              },
            ]}
          />

          {/* Concentric Echo Wave 2 */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.splashRipple,
              {
                transform: [
                  {
                    scale: ripple2.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.7, 1.8],
                    }),
                  },
                ],
                opacity: ripple2.interpolate({
                  inputRange: [0, 0.4, 1],
                  outputRange: [0.35, 0.2, 0],
                }),
              },
            ]}
          />

          {/* Logo with Smooth Spring & Scale Transition */}
          <Animated.View
            style={[
              styles.logoWrapper,
              {
                opacity: logoOpacity,
                transform: [{ scale: logoScale }],
              },
            ]}
          >
            <Image
              source={require('../assets/logo.png')}
              style={styles.logoImage}
              resizeMode="contain"
            />
            <Text style={styles.tagline}>Sound pinned to earth</Text>
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  splashContainer: {
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
  },
  ambientBackdrop: {
    position: 'absolute',
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: 'rgba(0, 0, 0, 0.02)',
  },
  splashRipple: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    borderWidth: 1.5,
    borderColor: 'rgba(0, 0, 0, 0.12)',
    backgroundColor: 'rgba(0, 0, 0, 0.015)',
  },
  logoWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImage: {
    width: 220,
    height: 72,
  },
  tagline: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 13,
    color: 'rgba(0, 0, 0, 0.4)',
    letterSpacing: 1.2,
    marginTop: 14,
    textTransform: 'uppercase',
  },
});
