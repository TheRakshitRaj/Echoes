import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
  Image,
  Dimensions,
  Platform,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Location from 'expo-location';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { supabase } from '../../src/lib/supabase';
import { EchoItem } from '../../src/types';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

/**
 * Editorial-Grade Monochrome Full Preview Page
 * Clean, structured, spacious, Apple-style frosted layers.
 */
export default function PostcardDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    id: string;
    title: string;
    username: string;
    duration_sec: string;
    distance_m: string;
    lat: string;
    lng: string;
    likes_count: string;
    echoes_count: string;
  }>();

  const postcard = {
    id: params.id,
    title: params.title,
    username: params.username,
    duration_sec: Number(params.duration_sec),
    distance_m: Number(params.distance_m),
    lat: Number(params.lat),
    lng: Number(params.lng),
    likes_count: Number(params.likes_count),
    echoes_count: Number(params.echoes_count),
  };

  const [loading, setLoading] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [echoes, setEchoes] = useState<EchoItem[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [lockMessage, setLockMessage] = useState<string | null>(null);
  const [displayDistance, setDisplayDistance] = useState(postcard.distance_m);

  const playerRef = useRef<any>(null);
  const [echoPlaying, setEchoPlaying] = useState<string | null>(null);
  const echoPlayerRef = useRef<any>(null);

  const isNearby = displayDistance <= 50;

  useEffect(() => {
    return () => {
      playerRef.current?.pause();
      echoPlayerRef.current?.pause();
    };
  }, []);

  const handleUnlock = async () => {
    if (loading) return;
    try {
      setLoading(true);
      setLockMessage(null);

      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, interruptionMode: 'doNotMix' });

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Location Required', 'Location access is needed to verify proximity.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude: userLat, longitude: userLng } = loc.coords;

      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) { Alert.alert('Sign in required'); return; }

      const { data, error } = await supabase.functions.invoke('unlock-postcard', {
        body: { postcard_id: postcard.id, lat: userLat, lng: userLng },
        headers: { Authorization: `Bearer ${token}` },
      });

      if (error || !data?.url) {
        const serverMsg = data?.error || (error as any)?.message || '';
        if (serverMsg.includes('Too far') || serverMsg.includes('far away')) {
          const serverDist = data?.distance_m ?? displayDistance;
          const remaining = Math.max(1, Math.round(serverDist - 50));
          setLockMessage(`You're ${Math.round(serverDist)}m away. Move ~${remaining}m closer to unlock.`);
        } else {
          setLockMessage(serverMsg || 'Could not unlock.');
        }
        return;
      }

      setAudioUrl(data.url);
      setImageUrl(data.image_url ?? null);
      setEchoes(data.echoes ?? []);
      setDisplayDistance(Math.round(data.distance_m ?? displayDistance));
      setUnlocked(true);

      const player = createAudioPlayer({ uri: data.url }, { downloadFirst: true });
      playerRef.current = player;
      player.play();
      setIsPlaying(true);
      player.addListener('playbackStatusUpdate', (s: any) => {
        if (s.didJustFinish) { setIsPlaying(false); setIsFinished(true); }
      });
    } catch (err: any) {
      setLockMessage(err.message || 'Could not unlock.');
    } finally {
      setLoading(false);
    }
  };

  const handleMainPlay = async () => {
    if (!playerRef.current || !audioUrl) return;
    if (isPlaying) {
      playerRef.current.pause();
      setIsPlaying(false);
    } else {
      if (isFinished) { try { await playerRef.current.seekTo(0); } catch {} setIsFinished(false); }
      playerRef.current.play();
      setIsPlaying(true);
    }
  };

  const handleEchoPlay = async (echo: EchoItem) => {
    if (!echo.url) {
      Alert.alert('Notice', 'Echo audio not ready yet.');
      return;
    }
    if (playerRef.current && isPlaying) { playerRef.current.pause(); setIsPlaying(false); }

    if (echoPlaying === echo.id) {
      echoPlayerRef.current?.pause();
      setEchoPlaying(null);
      return;
    }

    echoPlayerRef.current?.pause();
    echoPlayerRef.current = null;

    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, interruptionMode: 'doNotMix' });

    const p = createAudioPlayer({ uri: echo.url }, { downloadFirst: true });
    echoPlayerRef.current = p;
    setEchoPlaying(echo.id);
    p.play();
    p.addListener('playbackStatusUpdate', (s: any) => {
      if (s.didJustFinish) setEchoPlaying(null);
    });
  };

  const handleDeleteEcho = (echo: EchoItem) => {
    Alert.alert('Delete Echo', 'Remove your echo from this postcard?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            const { error } = await supabase.rpc('delete_echo', { p_echo_id: echo.id });
            if (error) throw error;
            setEchoes(prev => prev.filter(e => e.id !== echo.id));
          } catch (err: any) {
            Alert.alert('Error', err.message);
          }
        },
      },
    ]);
  };

  const handleReportEcho = (echo: EchoItem) => {
    Alert.alert('Report Echo', 'Report this echo as inappropriate?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Report', style: 'destructive',
        onPress: async () => {
          try {
            await supabase.rpc('report_echo', { p_echo_id: echo.id, p_reason: 'Inappropriate content' });
            Alert.alert('Reported', 'Thank you for the report.');
          } catch (err: any) {
            Alert.alert('Error', err.message);
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      {/* Background Ambience Layer */}
      {unlocked && imageUrl && (
        <Image
          source={{ uri: imageUrl }}
          style={[StyleSheet.absoluteFill, { opacity: 0.18 }]}
          blurRadius={40}
        />
      )}

      {/* Navigation Top Bar */}
      <SafeAreaView style={styles.navBarSafe} edges={['top', 'left', 'right']}>
        <View style={styles.navBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.navBackBtn} activeOpacity={0.8}>
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.logoBadge}>
            <Image
              source={require('../../assets/logo.png')}
              style={styles.logoImg}
              resizeMode="contain"
            />
          </View>
          <View style={{ width: 42 }} />
        </View>
      </SafeAreaView>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Visual Scene Presentation */}
        <View style={styles.heroVisualContainer}>
          {unlocked && imageUrl ? (
            <View style={styles.imageCardWrapper}>
              <Image source={{ uri: imageUrl }} style={styles.coverImage} resizeMode="cover" />
            </View>
          ) : (
            <View style={styles.placeholderCard}>
              <View style={styles.placeholderIconPill}>
                <Ionicons name={unlocked ? "image-outline" : "lock-closed"} size={28} color="#FFFFFF" />
              </View>
              <Text style={styles.placeholderHeading}>
                {unlocked ? "No photo attached" : "Physical Lock"}
              </Text>
              <Text style={styles.placeholderSub}>
                {unlocked ? "Shared as pure voice" : "Audio & visual unlock when you reach location"}
              </Text>
            </View>
          )}
        </View>

        {/* Postcard Details Section */}
        <View style={styles.metadataSection}>
          <Text style={styles.postcardTitle}>{postcard.title}</Text>
          <Text style={styles.postcardAuthor}>by @{postcard.username}</Text>

          {/* Distance and Duration Badges */}
          <View style={styles.badgeRow}>
            <View style={[styles.badgePill, { backgroundColor: isNearby ? '#FFFFFF' : 'rgba(255, 255, 255, 0.1)' }]}>
              <View style={[styles.statusDot, { backgroundColor: isNearby ? '#000000' : 'rgba(255, 255, 255, 0.4)' }]} />
              <Text style={[styles.badgeText, { color: isNearby ? '#000000' : '#FFFFFF' }]}>
                {displayDistance}m away {isNearby ? '• In unlock range' : '• Locked'}
              </Text>
            </View>
            <View style={styles.secondaryPill}>
              <Ionicons name="time-outline" size={13} color="rgba(255, 255, 255, 0.7)" />
              <Text style={styles.secondaryPillText}>{postcard.duration_sec}s audio</Text>
            </View>
          </View>

          {lockMessage && (
            <View style={styles.warningBanner}>
              <Ionicons name="footsteps-outline" size={15} color="#FFFFFF" />
              <Text style={styles.warningText}>{lockMessage}</Text>
            </View>
          )}

          {/* Primary Unlock / Play Button */}
          <TouchableOpacity
            style={[styles.mainPlayBtn, !isNearby && !audioUrl && styles.mainPlayBtnLocked]}
            onPress={unlocked ? handleMainPlay : handleUnlock}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color={isNearby || audioUrl ? "#000000" : "#FFFFFF"} />
            ) : (
              <>
                <Ionicons
                  name={isPlaying ? 'pause' : isFinished ? 'refresh' : (isNearby ? 'play' : 'lock-closed')}
                  size={20}
                  color={isNearby || audioUrl ? "#000000" : "rgba(255, 255, 255, 0.6)"}
                />
                <Text style={[styles.mainPlayText, !isNearby && !audioUrl && styles.mainPlayTextLocked]}>
                  {isPlaying ? 'Pause voice note' : audioUrl ? (isFinished ? 'Replay voice note' : 'Resume voice note') : (isNearby ? 'Unlock & Listen' : 'Walk closer to unlock')}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Echoes Conversation Stream */}
        {unlocked && (
          <View style={styles.echoesContainer}>
            <View style={styles.echoesHeader}>
              <Text style={styles.echoesTitle}>Echoes ({echoes.length})</Text>
              <Text style={styles.echoesSub}>Layered voice notes left here</Text>
            </View>

            {echoes.length === 0 ? (
              <View style={styles.emptyEchoCard}>
                <Ionicons name="mic-circle-outline" size={36} color="rgba(255, 255, 255, 0.3)" />
                <Text style={styles.emptyEchoTitle}>No echoes yet</Text>
                <Text style={styles.emptyEchoDesc}>Be the first to record an audio reply at this location.</Text>
              </View>
            ) : (
              echoes.map((echo) => (
                <View key={echo.id} style={styles.echoRow}>
                  <TouchableOpacity
                    style={styles.echoPlayBtn}
                    onPress={() => handleEchoPlay(echo)}
                    disabled={!echo.url}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name={echoPlaying === echo.id ? 'pause' : 'play'}
                      size={16}
                      color="#000000"
                    />
                  </TouchableOpacity>
                  <View style={styles.echoInfo}>
                    <Text style={styles.echoAuthor}>@{echo.username}</Text>
                    <Text style={styles.echoMeta}>{echo.duration_sec}s reply</Text>
                  </View>
                  {echo.is_mine ? (
                    <TouchableOpacity onPress={() => handleDeleteEcho(echo)} style={styles.echoActionBtn}>
                      <Ionicons name="trash-outline" size={16} color="rgba(255, 255, 255, 0.4)" />
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity onPress={() => handleReportEcho(echo)} style={styles.echoActionBtn}>
                      <Ionicons name="flag-outline" size={15} color="rgba(255, 255, 255, 0.3)" />
                    </TouchableOpacity>
                  )}
                </View>
              ))
            )}

            {/* Reply Button */}
            <TouchableOpacity
              style={styles.replyButton}
              activeOpacity={0.85}
              onPress={() => router.push({
                pathname: '/echo-record',
                params: { postcard_id: postcard.id, lat: params.lat, lng: params.lng },
              })}
            >
              <Ionicons name="mic-outline" size={18} color="#000000" />
              <Text style={styles.replyButtonText}>Reply with an Echo (15s)</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  navBarSafe: {
    backgroundColor: '#000000',
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  navBackBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  logoBadge: {
    width: 130,
    height: 38,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  scroll: {
    paddingBottom: 60,
  },
  heroVisualContainer: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  imageCardWrapper: {
    width: '100%',
    height: 280,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#121212',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 8,
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  placeholderCard: {
    width: '100%',
    height: 240,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  placeholderIconPill: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  placeholderHeading: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 16,
    color: '#FFFFFF',
  },
  placeholderSub: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 4,
    textAlign: 'center',
  },
  metadataSection: {
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  postcardTitle: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 28,
    color: '#FFFFFF',
    letterSpacing: -0.6,
  },
  postcardAuthor: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 15,
    color: 'rgba(255, 255, 255, 0.6)',
    marginTop: 4,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 18,
    flexWrap: 'wrap',
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 12,
  },
  secondaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  secondaryPillText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 12,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 14,
    padding: 12,
    marginTop: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  warningText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    color: '#FFFFFF',
    fontSize: 13,
    flex: 1,
  },
  mainPlayBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
    marginTop: 22,
    shadowColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 4,
  },
  mainPlayBtnLocked: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    shadowOpacity: 0,
  },
  mainPlayText: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 16,
    color: '#000000',
    letterSpacing: -0.2,
  },
  mainPlayTextLocked: {
    color: 'rgba(255, 255, 255, 0.6)',
  },
  echoesContainer: {
    paddingHorizontal: 24,
    paddingTop: 36,
  },
  echoesHeader: {
    marginBottom: 16,
  },
  echoesTitle: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 20,
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  echoesSub: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 2,
  },
  emptyEchoCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    marginBottom: 16,
  },
  emptyEchoTitle: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 15,
    color: '#FFFFFF',
    marginTop: 8,
  },
  emptyEchoDesc: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 3,
    textAlign: 'center',
  },
  echoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  echoPlayBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  echoInfo: {
    flex: 1,
  },
  echoAuthor: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 14,
    color: '#FFFFFF',
  },
  echoMeta: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 2,
  },
  echoActionBtn: {
    padding: 8,
  },
  replyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 16,
    marginTop: 10,
  },
  replyButtonText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 14,
    color: '#000000',
    letterSpacing: -0.2,
  },
});
