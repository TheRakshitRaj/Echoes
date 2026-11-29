import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons'; 
import * as Location from 'expo-location';
import * as FileSystem from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useRecorder } from '../src/hooks/useRecorder';
import { supabase } from '../src/lib/supabase';

// Echo recording screen — max 15s. Reuses the same useRecorder hook.
// Uploads audio to storage then calls create_echo RPC which enforces distance server-side.

const MAX_ECHO_SECS = 15;

export default function EchoRecordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ postcard_id: string; lat: string; lng: string }>();
  const [isPosting, setIsPosting] = useState(false);

  const {
    isRecording,
    durationSec,
    audioUri,
    isPlayingPreview,
    startRecording,
    stopRecording,
    playPreview,
    reset,
  } = useRecorder();

  // Echo wave ripples animation
  const ripple1 = useRef(new Animated.Value(0)).current;
  const ripple2 = useRef(new Animated.Value(0)).current;
  const ripple3 = useRef(new Animated.Value(0)).current;
  const animLoopRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    if (isRecording) {
      ripple1.setValue(0);
      ripple2.setValue(0);
      ripple3.setValue(0);

      const createPulse = (val: Animated.Value) =>
        Animated.sequence([
          Animated.timing(val, {
            toValue: 1,
            duration: 1600,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ]);

      animLoopRef.current = Animated.loop(
        Animated.stagger(500, [
          createPulse(ripple1),
          createPulse(ripple2),
          createPulse(ripple3),
        ])
      );
      animLoopRef.current.start();
    } else {
      ripple1.setValue(0);
      ripple2.setValue(0);
      ripple3.setValue(0);
      if (animLoopRef.current) {
        animLoopRef.current.stop();
        animLoopRef.current = null;
      }
    }

    return () => {
      if (animLoopRef.current) {
        animLoopRef.current.stop();
        animLoopRef.current = null;
      }
    };
  }, [isRecording]);

  // Auto-stop at 15s (echo limit)
  if (isRecording && durationSec >= MAX_ECHO_SECS && !isPosting) {
    stopRecording();
  }

  const handleToggleRecord = async () => {
    if (isRecording) {
      try {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {}
      await stopRecording();
    } else {
      try {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        setTimeout(() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }, 110);
        setTimeout(() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }, 220);
      } catch {}
      await startRecording();
    }
  };

  const handlePost = async () => {
    if (!audioUri) {
      Alert.alert('No audio', 'Record your echo first.');
      return;
    }

    try {
      setIsPosting(true);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert('Sign in required');
        return;
      }

      // Get current GPS location for the server-side distance check
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Location required');
        return;
      }

      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });

      // Read audio as binary
      const fileUri = audioUri.startsWith('file://') ? audioUri : `file://${audioUri}`;
      const info = await FileSystem.getInfoAsync(fileUri);
      if (!info.exists || (info.size !== undefined && info.size < 50)) {
        Alert.alert('Recording empty', 'Please record again.');
        return;
      }

      const base64 = await FileSystem.readAsStringAsync(fileUri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const binaryStr = atob(base64);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);

      // Upload to storage at same path pattern as postcards
      const fileId = Math.random().toString(36).substring(2, 12) + Date.now().toString(36);
      const filePath = `${user.id}/${fileId}.m4a`;

      const { error: uploadError } = await supabase.storage
        .from('postcards')
        .upload(filePath, bytes.buffer, { contentType: 'audio/m4a', upsert: false });
      if (uploadError) throw uploadError;

      // create_echo does the server-side distance check
      const { error: rpcError } = await supabase.rpc('create_echo', {
        p_postcard_id: params.postcard_id,
        p_audio_path: filePath,
        p_duration_sec: Math.max(1, durationSec),
        user_lat: loc.coords.latitude,
        user_lng: loc.coords.longitude,
      });

      if (rpcError) {
        if (rpcError.message?.includes('Too far')) {
          Alert.alert('Too far away', 'You need to be within 50m of the postcard to leave an echo.');
        } else if (rpcError.message?.includes('unique')) {
          Alert.alert('Already echoed', 'You can only leave one echo per postcard.');
        } else {
          throw rpcError;
        }
        return;
      }

      Alert.alert('Echo posted!', 'Your echo is now attached to this postcard.', [
        { text: 'Done', onPress: () => { reset(); router.back(); } },
      ]);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not post echo');
    } finally {
      setIsPosting(false);
    }
  };

  const formattedTime = `00:${durationSec < 10 ? '0' : ''}${durationSec}`;
  const remaining = MAX_ECHO_SECS - durationSec;
  const isPostDisabled = !audioUri || isPosting || isRecording;

  return (
    <View style={styles.container}>
      {/* Background Ambience Orbs */}
      <View style={[styles.ambientOrb, { top: -60, left: -40, backgroundColor: 'rgba(255, 255, 255, 0.05)' }]} />
      <View style={[styles.ambientOrb, { bottom: 100, right: -60, backgroundColor: 'rgba(255, 255, 255, 0.03)' }]} />

      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => { reset(); router.back(); }} style={styles.backBtn} activeOpacity={0.8}>
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Reply with an Echo</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.body}>
          <Text style={styles.subtitle}>Max {MAX_ECHO_SECS}s • Layered voice note</Text>

          {/* Liquid Glass Mic Chamber with Echo Wave Ripples */}
          <View style={styles.micChamberWrapper}>
            {isRecording && (
              <>
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.echoRippleRing,
                    {
                      transform: [
                        {
                          scale: ripple1.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1, 1.8],
                          }),
                        },
                      ],
                      opacity: ripple1.interpolate({
                        inputRange: [0, 0.35, 1],
                        outputRange: [0.65, 0.4, 0],
                      }),
                    },
                  ]}
                />
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.echoRippleRing,
                    {
                      transform: [
                        {
                          scale: ripple2.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1, 1.8],
                          }),
                        },
                      ],
                      opacity: ripple2.interpolate({
                        inputRange: [0, 0.35, 1],
                        outputRange: [0.65, 0.4, 0],
                      }),
                    },
                  ]}
                />
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.echoRippleRing,
                    {
                      transform: [
                        {
                          scale: ripple3.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1, 1.8],
                          }),
                        },
                      ],
                      opacity: ripple3.interpolate({
                        inputRange: [0, 0.35, 1],
                        outputRange: [0.65, 0.4, 0],
                      }),
                    },
                  ]}
                />
              </>
            )}

            <BlurView intensity={75} tint="dark" style={styles.micGlassOrb}>
              <LinearGradient
                colors={['rgba(255, 255, 255, 0.35)', 'rgba(255, 255, 255, 0.0)']}
                style={styles.glossArc}
              />
              <View style={[styles.innerCircleGeo, isRecording && styles.innerCircleRecording]} />

              <TouchableOpacity
                style={[
                  styles.micCoreBtn,
                  isRecording && styles.micCoreBtnRecording,
                  audioUri && !isRecording && styles.micCoreBtnReady,
                ]}
                onPress={handleToggleRecord}
                activeOpacity={0.85}
              >
                <Ionicons
                  name={isRecording ? 'stop' : audioUri ? 'mic-outline' : 'mic'}
                  size={40}
                  color={audioUri && !isRecording ? '#000000' : '#FFFFFF'}
                />
              </TouchableOpacity>

              <View style={styles.inGlassTimer}>
                <Text style={styles.timerDigits}>{formattedTime}</Text>
                <Text style={styles.timerMax}>/ 00:15</Text>
              </View>
            </BlurView>

            <Text style={styles.hint}>
              {isRecording
                ? `${remaining}s remaining • Tap to stop`
                : audioUri
                ? 'Tap to re-record echo'
                : 'Tap to start recording'}
            </Text>
          </View>

          {/* Audio Preview Card */}
          {audioUri && !isRecording && (
            <BlurView intensity={60} tint="dark" style={styles.previewGlassCard}>
              <TouchableOpacity style={styles.previewPlayBtn} onPress={playPreview} activeOpacity={0.8}>
                <View style={styles.previewPlayPill}>
                  <Ionicons
                    name={isPlayingPreview ? 'pause' : 'play'}
                    size={16}
                    color="#000000"
                  />
                </View>
                <Text style={styles.previewPlayText}>
                  {isPlayingPreview ? 'Pause echo' : 'Listen to preview'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.previewTrashBtn} onPress={reset}>
                <Ionicons name="trash-outline" size={18} color="rgba(255, 255, 255, 0.5)" />
              </TouchableOpacity>
            </BlurView>
          )}

          {/* Simple White Button for Post Echo */}
          <TouchableOpacity
            style={[styles.postBtn, isPostDisabled && styles.postBtnDisabled]}
            onPress={handlePost}
            disabled={isPostDisabled}
            activeOpacity={0.85}
          >
            {isPosting ? (
              <ActivityIndicator color="#000000" />
            ) : (
              <>
                <Ionicons
                  name="send"
                  size={17}
                  color={isPostDisabled ? 'rgba(255, 255, 255, 0.35)' : '#000000'}
                />
                <Text
                  style={[
                    styles.postBtnText,
                    isPostDisabled && styles.postBtnTextDisabled,
                  ]}
                >
                  Post Echo
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  safeArea: {
    flex: 1,
  },
  ambientOrb: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    filter: 'blur(50px)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  headerTitle: {
    fontFamily: 'PlusJakartaSans_700Bold',
    color: '#FFFFFF',
    fontSize: 16,
    letterSpacing: -0.2,
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  subtitle: {
    fontFamily: 'PlusJakartaSans_400Regular',
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 13,
    marginBottom: 36,
  },
  micChamberWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 30,
  },
  echoRippleRing: {
    position: 'absolute',
    top: 0,
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  micGlassOrb: {
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  glossArc: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 75,
    borderTopLeftRadius: 100,
    borderTopRightRadius: 100,
  },
  innerCircleGeo: {
    position: 'absolute',
    width: 134,
    height: 134,
    borderRadius: 67,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  innerCircleRecording: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  micCoreBtn: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  micCoreBtnRecording: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderColor: '#FFFFFF',
  },
  micCoreBtnReady: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  inGlassTimer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 10,
  },
  timerDigits: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 17,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  timerMax: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.45)',
    marginLeft: 4,
  },
  hint: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 13,
    marginTop: 14,
  },
  previewGlassCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    overflow: 'hidden',
    width: '100%',
  },
  previewPlayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  previewPlayPill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewPlayText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 13,
    color: '#FFFFFF',
  },
  previewTrashBtn: {
    padding: 6,
  },
  postBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 16,
    width: '100%',
  },
  postBtnDisabled: {
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
  },
  postBtnText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 15,
    color: '#000000',
    letterSpacing: -0.2,
  },
  postBtnTextDisabled: {
    color: 'rgba(255, 255, 255, 0.35)',
  },
});
