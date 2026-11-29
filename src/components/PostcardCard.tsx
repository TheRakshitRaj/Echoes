import React, { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert, Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { BlurView } from 'expo-blur';
import { supabase } from '../lib/supabase';
import { NearbyPostcard, UserLocation } from '../types';

interface PostcardCardProps {
  postcard: NearbyPostcard;
  userLocation: UserLocation | null;
  onClose: () => void;
  onPostcardUpdated?: () => void;
}

/**
 * Apple-grade Glassmorphic Postcard Preview Card
 * Features authentic background blur, clean typography, balanced margins, and minimalist monochrome controls.
 */
export function PostcardCard({ postcard, userLocation, onClose, onPostcardUpdated }: PostcardCardProps) {
  const router = useRouter();
  const [likesCount, setLikesCount] = useState(postcard.likes_count);
  const [liked, setLiked] = useState(postcard.liked_by_me);
  const [isLiking, setIsLiking] = useState(false);

  const [unlocking, setUnlocking] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [lockMessage, setLockMessage] = useState<string | null>(null);

  const playerRef = useRef<any>(null);

  useEffect(() => {
    setLikesCount(postcard.likes_count);
    setLiked(postcard.liked_by_me);
    setAudioUrl(null);
    setIsPlaying(false);
    setIsFinished(false);
    setLockMessage(null);
    if (playerRef.current) {
      playerRef.current.pause();
      playerRef.current = null;
    }
  }, [postcard.id]);

  useEffect(() => {
    return () => {
      if (playerRef.current) {
        playerRef.current.pause();
      }
    };
  }, []);

  const handleToggleLike = async () => {
    if (isLiking) return;
    setIsLiking(true);
    const nextLiked = !liked;
    setLiked(nextLiked);
    setLikesCount((prev) => (nextLiked ? prev + 1 : Math.max(0, prev - 1)));

    try {
      const { error } = await supabase.rpc('toggle_like', { postcard_id: postcard.id });
      if (error) throw error;
      onPostcardUpdated?.();
    } catch (err: any) {
      setLiked(!nextLiked);
      setLikesCount((prev) => (!nextLiked ? prev + 1 : Math.max(0, prev - 1)));
      Alert.alert('Error', err.message || 'Could not update like');
    } finally {
      setIsLiking(false);
    }
  };

  const handleReport = () => {
    Alert.alert(
      'Report Postcard',
      'Report this voice note as inappropriate?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Report',
          style: 'destructive',
          onPress: async () => {
            try {
              const { data: hidden, error } = await supabase.rpc('report_postcard', {
                postcard_id: postcard.id,
                reason: 'Inappropriate content',
              });
              if (error) throw error;
              if (hidden) {
                Alert.alert('Reported', 'This postcard received 3 reports and has been hidden.');
                onClose();
              } else {
                Alert.alert('Thank you', 'Your report has been submitted.');
              }
              onPostcardUpdated?.();
            } catch (err: any) {
              Alert.alert('Error', err.message || 'Failed to submit report');
            }
          },
        },
      ]
    );
  };

  const handlePlayOrUnlock = async () => {
    if (!userLocation) {
      Alert.alert('Location Needed', 'Please allow location to listen to postcards.');
      return;
    }

    try {
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
      });
    } catch (e) {
      console.warn('AudioMode warning:', e);
    }

    if (playerRef.current && audioUrl) {
      if (isPlaying) {
        playerRef.current.pause();
        setIsPlaying(false);
      } else {
        if (isFinished) {
          try {
            await playerRef.current.seekTo(0);
          } catch { }
          setIsFinished(false);
        }
        playerRef.current.play();
        setIsPlaying(true);
      }
      return;
    }

    try {
      setUnlocking(true);
      setLockMessage(null);

      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        Alert.alert('Sign in required', 'Please log in to listen to postcards.');
        return;
      }

      const { data, error } = await supabase.functions.invoke('unlock-postcard', {
        body: {
          postcard_id: postcard.id,
          lat: userLocation.latitude,
          lng: userLocation.longitude,
        },
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (error || !data) {
        const distanceRemaining = Math.max(1, Math.round(postcard.distance_m - 50));
        setLockMessage(`Walk about ${distanceRemaining}m closer to unlock.`);
        return;
      }

      if (data.url) {
        setAudioUrl(data.url);
        setIsFinished(false);

        const player = createAudioPlayer({ uri: data.url }, { downloadFirst: true });
        playerRef.current = player;
        setIsPlaying(true);
        player.play();

        player.addListener('playbackStatusUpdate', (status: any) => {
          if (status.didJustFinish) {
            setIsPlaying(false);
            setIsFinished(true);
          }
        });
      }
    } catch (err: any) {
      setLockMessage(err.message || 'Could not unlock');
    } finally {
      setUnlocking(false);
    }
  };

  const isNearby = postcard.distance_m <= 50;

  const getPlayButtonLabel = () => {
    if (isPlaying) return 'Pause';
    if (audioUrl) return isFinished ? 'Replay' : 'Resume';
    return isNearby ? 'Unlock & Listen' : 'Too far to listen';
  };

  const getPlayButtonIcon = () => {
    if (isPlaying) return 'pause';
    if (audioUrl) return isFinished ? 'refresh' : 'play';
    return isNearby ? 'play' : 'lock-closed';
  };

  return (
    <View style={styles.cardContainer}>
      <BlurView intensity={Platform.OS === 'ios' ? 70 : 100} tint="dark" style={styles.blurWrapper}>
        <View style={styles.cardInner}>
          {/* Header Row */}
          <View style={styles.headerRow}>
            <View style={styles.titleArea}>
              <Text style={styles.title} numberOfLines={1}>{postcard.title}</Text>
              <Text style={styles.subtitle}>@{postcard.username} • {postcard.duration_sec}s audio</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="close" size={18} color="rgba(255, 255, 255, 0.6)" />
            </TouchableOpacity>
          </View>

          {/* Distance Indicator */}
          <View style={styles.distanceRow}>
            <View style={[styles.statusDot, { backgroundColor: isNearby ? '#FFFFFF' : 'rgba(255, 255, 255, 0.4)' }]} />
            <Text style={[styles.distanceText, { color: isNearby ? '#FFFFFF' : 'rgba(255, 255, 255, 0.6)' }]}>
              {postcard.distance_m}m away {isNearby ? '• Within unlock range' : '• Physical lock active'}
            </Text>
            {postcard.echoes_count > 0 && (
              <View style={styles.echoesPill}>
                <Ionicons name="chatbubbles-outline" size={11} color="#FFFFFF" />
                <Text style={styles.echoesPillText}>{postcard.echoes_count} {postcard.echoes_count === 1 ? 'echo' : 'echoes'}</Text>
              </View>
            )}
          </View>

          {lockMessage && (
            <View style={styles.lockBanner}>
              <Ionicons name="footsteps-outline" size={14} color="#FFFFFF" />
              <Text style={styles.lockText}>{lockMessage}</Text>
            </View>
          )}

          {/* Action Row */}
          <View style={styles.actionsRow}>
            {/* Primary Action Button (Play or Unlock) */}
            <TouchableOpacity
              style={[styles.primaryActionBtn, !isNearby && !audioUrl && styles.primaryActionBtnDisabled]}
              onPress={handlePlayOrUnlock}
              disabled={unlocking}
              activeOpacity={0.85}
            >
              {unlocking ? (
                <ActivityIndicator color={isNearby || audioUrl ? "#000000" : "#FFFFFF"} size="small" />
              ) : (
                <>
                  <Ionicons
                    name={getPlayButtonIcon() as any}
                    size={16}
                    color={isNearby || audioUrl ? "#000000" : "rgba(255, 255, 255, 0.6)"}
                  />
                  <Text style={[styles.primaryActionText, !isNearby && !audioUrl && styles.primaryActionTextDisabled]}>
                    {getPlayButtonLabel()}
                  </Text>
                </>
              )}
            </TouchableOpacity>

            {/* Full Preview Icon Button */}
            <TouchableOpacity
              style={styles.iconButton}
              activeOpacity={0.8}
              onPress={() => {
                if (playerRef.current) {
                  playerRef.current.pause();
                }
                router.push({
                  pathname: '/postcard/[id]',
                  params: {
                    id: postcard.id,
                    title: postcard.title,
                    username: postcard.username,
                    duration_sec: String(postcard.duration_sec),
                    distance_m: String(postcard.distance_m),
                    lat: String(postcard.lat),
                    lng: String(postcard.lng),
                    likes_count: String(likesCount),
                    echoes_count: String(postcard.echoes_count || 0),
                  },
                });
              }}
            >
              <Ionicons name="expand-outline" size={18} color="#FFFFFF" />
            </TouchableOpacity>

            {/* Like Button */}
            <TouchableOpacity style={styles.iconButton} onPress={handleToggleLike} activeOpacity={0.8}>
              <Ionicons name={liked ? 'heart' : 'heart-outline'} size={18} color="#FFFFFF" />
              {likesCount > 0 && <Text style={styles.iconCount}>{likesCount}</Text>}
            </TouchableOpacity>

            {/* Report Button */}
            <TouchableOpacity style={styles.iconButton} onPress={handleReport} activeOpacity={0.8}>
              <Ionicons name="flag-outline" size={16} color="rgba(255, 255, 255, 0.5)" />
            </TouchableOpacity>
          </View>
        </View>
      </BlurView>
    </View>
  );
}

const styles = StyleSheet.create({
  cardContainer: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.45,
    shadowRadius: 24,
    elevation: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  blurWrapper: {
    backgroundColor: 'rgba(252, 249, 249, 0.2)',
  },
  cardInner: {
    padding: 20,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  titleArea: {
    flex: 1,
    marginRight: 12,
  },
  title: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    color: '#FFFFFF',
    fontSize: 18,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontFamily: 'PlusJakartaSans_400Regular',
    color: 'rgba(255, 255, 255, 0.65)',
    fontSize: 13,
    marginTop: 3,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  distanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 12,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  distanceText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 12,
    letterSpacing: 0.1,
  },
  echoesPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    gap: 4,
    marginLeft: 4,
  },
  echoesPillText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    color: '#FFFFFF',
    fontSize: 10,
  },
  lockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  lockText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    color: '#FFFFFF',
    fontSize: 12,
    flex: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    gap: 10,
  },
  primaryActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
    gap: 8,
  },
  primaryActionBtnDisabled: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  primaryActionText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    color: '#000000',
    fontSize: 13,
    letterSpacing: -0.1,
  },
  primaryActionTextDisabled: {
    color: 'rgba(255, 255, 255, 0.6)',
  },
  iconButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    gap: 4,
  },
  iconCount: {
    fontFamily: 'PlusJakartaSans_700Bold',
    color: '#FFFFFF',
    fontSize: 11,
  },
});
