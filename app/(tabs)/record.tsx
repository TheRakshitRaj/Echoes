import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
  Image,
  Animated,
  Easing,
} from 'react-native';
import * as Location from 'expo-location';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useRecorder } from '../../src/hooks/useRecorder';
import { supabase } from '../../src/lib/supabase';

/**
 * Liquid Glass Monochrome Record Screen
 * Features:
 * - Liquid glass floating capsule for microphone
 * - High-contrast black & white palette (no colored accents)
 * - Layered depth, gloss reflections, playful geometric elements
 */
export default function RecordScreen() {
  const [title, setTitle] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [isPosting, setIsPosting] = useState(false);
  const router = useRouter();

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

  // Concentric Echo Wave Ripple Animations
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

      animLoopRef.current = Animated.loop(
        Animated.stagger(550, [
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

  const handleToggleRecord = async () => {
    if (isRecording) {
      try {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {}
      await stopRecording();
    } else {
      // Echo sensation: sequential echo haptic pulses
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

  const handlePickImage = async () => {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        Alert.alert('Permission Needed', 'Photo gallery access is required.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.7,
      });

      if (!result.canceled && result.assets?.[0]?.uri) {
        setImageUri(result.assets[0].uri);
      }
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Could not pick image');
    }
  };

  const handleTakePhoto = async () => {
    try {
      const camPermission = await ImagePicker.requestCameraPermissionsAsync();
      if (!camPermission.granted) {
        Alert.alert('Permission Needed', 'Camera access is required.');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.7,
      });

      if (!result.canceled && result.assets?.[0]?.uri) {
        setImageUri(result.assets[0].uri);
      }
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Could not take photo');
    }
  };

  const handlePostHere = async () => {
    if (!audioUri) {
      Alert.alert('Audio Needed', 'Please record a voice note first.');
      return;
    }

    if (!title.trim()) {
      Alert.alert('Title Needed', 'Please add a postcard title.');
      return;
    }

    try {
      setIsPosting(true);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert('Authentication', 'Please log in to post.');
        return;
      }

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Location Required', 'Location access is required to pin your postcard.');
        return;
      }

      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const { latitude, longitude } = currentLocation.coords;

      const fileUri = audioUri.startsWith('file://') ? audioUri : `file://${audioUri}`;
      const fileInfo = await FileSystem.getInfoAsync(fileUri);

      if (!fileInfo.exists || (fileInfo.size !== undefined && fileInfo.size < 50)) {
        Alert.alert('Recording Empty', 'Please record again.');
        return;
      }

      const base64 = await FileSystem.readAsStringAsync(fileUri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const binaryStr = atob(base64);
      const len = binaryStr.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }

      const fileId = Math.random().toString(36).substring(2, 12) + Date.now().toString(36);
      const filePath = `${user.id}/${fileId}.m4a`;

      const { error: uploadError } = await supabase.storage
        .from('postcards')
        .upload(filePath, bytes.buffer, {
          contentType: 'audio/m4a',
          upsert: false,
        });

      if (uploadError) throw uploadError;

      let imageStoragePath: string | null = null;
      if (imageUri) {
        const imgFileUri = imageUri.startsWith('file://') ? imageUri : `file://${imageUri}`;
        const imgBase64 = await FileSystem.readAsStringAsync(imgFileUri, {
          encoding: FileSystem.EncodingType.Base64,
        });

        const imgBinary = atob(imgBase64);
        const imgBytes = new Uint8Array(imgBinary.length);
        for (let i = 0; i < imgBinary.length; i++) {
          imgBytes[i] = imgBinary.charCodeAt(i);
        }

        const imgFileId = Math.random().toString(36).substring(2, 12) + Date.now().toString(36);
        imageStoragePath = `${user.id}/${imgFileId}.jpg`;

        const { error: imgUploadError } = await supabase.storage
          .from('postcards')
          .upload(imageStoragePath, imgBytes.buffer, {
            contentType: 'image/jpeg',
            upsert: false,
          });

        if (imgUploadError) {
          imageStoragePath = null;
        }
      }

      const finalDuration = Math.max(1, durationSec);
      const { error: rpcError } = await supabase.rpc('create_postcard', {
        title: title.trim(),
        audio_path: filePath,
        duration_sec: finalDuration,
        lat: latitude,
        lng: longitude,
        image_path: imageStoragePath,
      });

      if (rpcError) throw rpcError;

      Alert.alert('Pinned!', 'Postcard anchored to your coordinates.', [
        {
          text: 'View on Radar',
          onPress: () => {
            reset();
            setTitle('');
            setImageUri(null);
            router.push('/(tabs)/map');
          },
        },
      ]);
    } catch (err: any) {
      Alert.alert('Posting Failed', err.message || 'Could not post');
    } finally {
      setIsPosting(false);
    }
  };

  const formattedTime = `00:${durationSec < 10 ? '0' : ''}${durationSec}`;

  return (
    <View style={styles.container}>
      {/* Background Soft Lighting Geometry */}
      <View style={[styles.glowOrb, { top: -80, left: -40, backgroundColor: 'rgba(255, 255, 255, 0.06)' }]} />
      <View style={[styles.glowOrb, { bottom: 120, right: -60, backgroundColor: 'rgba(255, 255, 255, 0.04)' }]} />

      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.keyboardContainer}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 25}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              {/* Header */}
              <View style={styles.header}>
                <Text style={styles.headerTitle}>Pin Postcard</Text>
                <Text style={styles.headerSubtitle}>Up to 30s • Locked to physical location</Text>
              </View>

              {/* Liquid Glass Floating Orb for Mic with Echo Waves */}
              <View style={styles.micChamberWrapper}>
                {/* Echo Wave Ripples when recording */}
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
                  {/* Gloss Highlight Arc */}
                  <LinearGradient
                    colors={['rgba(255, 255, 255, 0.35)', 'rgba(255, 255, 255, 0.0)']}
                    style={styles.glossArc}
                  />

                  {/* Concentric Playful Geometric Circle */}
                  <View style={[styles.innerCircleGeo, isRecording && styles.innerCircleRecording]} />

                  {/* Core Microphone Button */}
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
                      size={42}
                      color={audioUri && !isRecording ? '#000000' : '#FFFFFF'}
                    />
                  </TouchableOpacity>

                  {/* In-Glass Timer Readout */}
                  <View style={styles.inGlassTimer}>
                    <Text style={styles.timerDigits}>{formattedTime}</Text>
                    <Text style={styles.timerMax}>/ 00:30</Text>
                  </View>
                </BlurView>

                <Text style={styles.micCaption}>
                  {isRecording
                    ? 'Recording echo • Tap to stop'
                    : audioUri
                    ? 'Tap to re-record voice note'
                    : 'Tap microphone to start recording'}
                </Text>
              </View>

              {/* Audio Preview Frosted Glass Card */}
              {audioUri && (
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
                      {isPlayingPreview ? 'Pause preview' : 'Listen to preview'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.previewTrashBtn} onPress={reset}>
                    <Ionicons name="trash-outline" size={18} color="rgba(255, 255, 255, 0.5)" />
                  </TouchableOpacity>
                </BlurView>
              )}

              {/* Visual Scene Camera/Gallery */}
              <View style={styles.formGroup}>
                <Text style={styles.fieldLabel}>Visual Scene (Optional)</Text>
                {imageUri ? (
                  <View style={styles.imageCard}>
                    <Image source={{ uri: imageUri }} style={styles.imagePreview} resizeMode="cover" />
                    <TouchableOpacity
                      style={styles.removeImageBtn}
                      onPress={() => setImageUri(null)}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="close-circle" size={26} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.cameraRow}>
                    <TouchableOpacity
                      style={[styles.cameraActionBtn, styles.cameraActionPrimary]}
                      onPress={handleTakePhoto}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="camera" size={18} color="#000000" />
                      <Text style={styles.cameraActionTextDark}>Snap Camera</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.cameraActionBtn}
                      onPress={handlePickImage}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="images-outline" size={18} color="#FFFFFF" />
                      <Text style={styles.cameraActionTextLight}>Gallery</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {/* Postcard Title */}
              <View style={styles.formGroup}>
                <Text style={styles.fieldLabel}>Postcard Title</Text>
                <BlurView intensity={50} tint="dark" style={styles.inputGlassWrapper}>
                  <TextInput
                    style={styles.titleInput}
                    placeholder="e.g., Late night city murmur"
                    placeholderTextColor="rgba(255, 255, 255, 0.35)"
                    value={title}
                    onChangeText={setTitle}
                    maxLength={60}
                    returnKeyType="done"
                    onSubmitEditing={Keyboard.dismiss}
                  />
                </BlurView>
              </View>

              {/* Simple White Button for Pin to Location */}
              <TouchableOpacity
                style={[
                  styles.pinMasterBtn,
                  (!audioUri || !title.trim() || isPosting) && styles.pinMasterBtnDisabled,
                ]}
                onPress={handlePostHere}
                disabled={!audioUri || !title.trim() || isPosting}
                activeOpacity={0.85}
              >
                {isPosting ? (
                  <ActivityIndicator color="#000000" />
                ) : (
                  <>
                    <Ionicons
                      name="location"
                      size={18}
                      color={(!audioUri || !title.trim() || isPosting) ? 'rgba(255, 255, 255, 0.35)' : '#000000'}
                    />
                    <Text
                      style={[
                        styles.pinMasterBtnText,
                        (!audioUri || !title.trim() || isPosting) && styles.pinMasterBtnTextDisabled,
                      ]}
                    >
                      Pin to Location
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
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
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 110,
  },
  glowOrb: {
    position: 'absolute',
    width: 300,
    height: 300,
    borderRadius: 150,
    filter: 'blur(60px)',
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
    marginTop: 6,
  },
  headerTitle: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 26,
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  headerSubtitle: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 4,
  },
  // Liquid Glass Mic Chamber
  micChamberWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 26,
  },
  echoRippleRing: {
    position: 'absolute',
    top: 0,
    width: 210,
    height: 210,
    borderRadius: 105,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  micGlassOrb: {
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.6,
    shadowRadius: 28,
    elevation: 10,
  },
  glossArc: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 80,
    borderTopLeftRadius: 105,
    borderTopRightRadius: 105,
  },
  innerCircleGeo: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  innerCircleRecording: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  micCoreBtn: {
    width: 84,
    height: 84,
    borderRadius: 42,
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
    marginTop: 12,
  },
  timerDigits: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 18,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  timerMax: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.45)',
    marginLeft: 4,
  },
  micCaption: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 14,
  },
  // Audio Preview Glass
  previewGlassCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    overflow: 'hidden',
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
  // Groups
  formGroup: {
    marginBottom: 20,
  },
  fieldLabel: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.7)',
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  cameraRow: {
    flexDirection: 'row',
    gap: 10,
  },
  cameraActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 16,
    paddingVertical: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  cameraActionPrimary: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
    shadowColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 4,
  },
  cameraActionTextDark: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 13,
    color: '#000000',
  },
  cameraActionTextLight: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 13,
    color: '#FFFFFF',
  },
  imageCard: {
    position: 'relative',
    width: '100%',
    height: 150,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#121212',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  imagePreview: {
    width: '100%',
    height: '100%',
  },
  removeImageBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: 14,
  },
  inputGlassWrapper: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    overflow: 'hidden',
  },
  titleInput: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: '#FFFFFF',
    fontSize: 15,
  },
  pinMasterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 16,
    marginTop: 8,
  },
  pinMasterBtnDisabled: {
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
  },
  pinMasterBtnText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 15,
    color: '#000000',
    letterSpacing: -0.2,
  },
  pinMasterBtnTextDisabled: {
    color: 'rgba(255, 255, 255, 0.35)',
  },
});
