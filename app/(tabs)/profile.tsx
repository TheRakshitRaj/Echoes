import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../../src/lib/supabase';
import { MyPostcard } from '../../src/types';

/**
 * Liquid Glass Monochrome Profile Screen
 * Bold black & white contrast, high-gloss rims, frosted cards, playful geometry.
 */
export default function ProfileScreen() {
  const [username, setUsername] = useState<string>('');
  const [postcards, setPostcards] = useState<MyPostcard[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const router = useRouter();

  const loadProfileAndPostcards = useCallback(async () => {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace('/(auth)/login');
        return;
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('username')
        .eq('id', user.id)
        .single();

      if (profile) {
        setUsername(profile.username);
      } else {
        setUsername(user.user_metadata?.username || user.email?.split('@')[0] || 'User');
      }

      const { data, error } = await supabase
        .from('postcards')
        .select('id, title, duration_sec, likes_count, echoes_count, reports_count, is_hidden, created_at, audio_path, image_path')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setPostcards(data || []);
    } catch (err: any) {
      console.error('Error loading profile:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    loadProfileAndPostcards();
  }, [loadProfileAndPostcards]);

  const handleDeletePostcard = (postcard: MyPostcard) => {
    Alert.alert(
      'Delete Postcard',
      `Delete "${postcard.title}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              if (postcard.audio_path) {
                await supabase.storage.from('postcards').remove([postcard.audio_path]);
              }
              if (postcard.image_path) {
                await supabase.storage.from('postcards').remove([postcard.image_path]);
              }

              const { error } = await supabase
                .from('postcards')
                .delete()
                .eq('id', postcard.id);

              if (error) throw error;

              setPostcards((prev) => prev.filter((p) => p.id !== postcard.id));
              Alert.alert('Deleted', 'Postcard removed.');
            } catch (err: any) {
              Alert.alert('Error', err.message || 'Failed to delete');
            }
          },
        },
      ]
    );
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await supabase.auth.signOut();
          router.replace('/(auth)/login');
        },
      },
    ]);
  };

  const renderPostcardItem = ({ item }: { item: MyPostcard }) => {
    const formattedDate = new Date(item.created_at).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    return (
      <BlurView intensity={50} tint="dark" style={styles.cardItem}>
        <View style={styles.cardInfo}>
          <Text style={styles.cardTitle}>{item.title}</Text>
          <Text style={styles.cardMeta}>
            {item.duration_sec}s audio • {formattedDate}
          </Text>

          <View style={styles.badgeRow}>
            <View style={styles.likesBadge}>
              <Ionicons name="heart" size={12} color="#FFFFFF" />
              <Text style={styles.likesText}>{item.likes_count}</Text>
            </View>

            {item.echoes_count > 0 && (
              <View style={styles.echoBadge}>
                <Ionicons name="chatbubbles" size={11} color="#FFFFFF" />
                <Text style={styles.echoText}>{item.echoes_count} {item.echoes_count === 1 ? 'echo' : 'echoes'}</Text>
              </View>
            )}

            {item.image_path && (
              <View style={styles.photoBadge}>
                <Ionicons name="camera" size={11} color="rgba(255, 255, 255, 0.7)" />
                <Text style={styles.photoText}>Photo</Text>
              </View>
            )}

            {item.is_hidden && (
              <View style={styles.hiddenBadge}>
                <Ionicons name="eye-off" size={11} color="rgba(255, 255, 255, 0.5)" />
                <Text style={styles.hiddenText}>Reported</Text>
              </View>
            )}
          </View>
        </View>

        <TouchableOpacity
          style={styles.deleteButton}
          onPress={() => handleDeletePostcard(item)}
          activeOpacity={0.8}
        >
          <Ionicons name="trash-outline" size={16} color="rgba(255, 255, 255, 0.4)" />
        </TouchableOpacity>
      </BlurView>
    );
  };

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        {/* User Profile Liquid Glass Capsule */}
        <View style={styles.headerWrapper}>
          <BlurView intensity={70} tint="dark" style={styles.profileGlassCard}>
            <LinearGradient
              colors={['rgba(255, 255, 255, 0.22)', 'rgba(255, 255, 255, 0.0)']}
              style={styles.cardGlossRim}
            />

            <View style={styles.avatarGlassRing}>
              <Ionicons name="person" size={26} color="#FFFFFF" />
            </View>

            <Text style={styles.username}>@{username}</Text>
            <View style={styles.pinnedPill}>
              <View style={styles.pulseDot} />
              <Text style={styles.pinnedText}>{postcards.length} Sound Postcards</Text>
            </View>

            <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} activeOpacity={0.8}>
              <Ionicons name="log-out-outline" size={14} color="rgba(255, 255, 255, 0.6)" />
              <Text style={styles.logoutText}>Sign Out</Text>
            </TouchableOpacity>
          </BlurView>
        </View>

        {/* List Section */}
        <View style={styles.listSection}>
          <Text style={styles.sectionHeader}>MY SOUND PINS</Text>

          {loading ? (
            <View style={styles.centerLoading}>
              <ActivityIndicator color="#FFFFFF" size="small" />
            </View>
          ) : (
            <FlatList
              data={postcards}
              keyExtractor={(item) => item.id}
              renderItem={renderPostcardItem}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => {
                    setRefreshing(true);
                    loadProfileAndPostcards();
                  }}
                  tintColor="#FFFFFF"
                />
              }
              ListEmptyComponent={
                <View style={styles.emptyState}>
                  <Ionicons name="mic-circle-outline" size={52} color="rgba(255, 255, 255, 0.2)" />
                  <Text style={styles.emptyTitle}>No postcards yet</Text>
                  <Text style={styles.emptySubtitle}>
                    Go to the Record tab to pin your first audio postcard.
                  </Text>
                </View>
              }
            />
          )}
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
  headerWrapper: {
    paddingHorizontal: 20,
    marginTop: 8,
  },
  profileGlassCard: {
    borderRadius: 26,
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 8,
  },
  cardGlossRim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 60,
  },
  avatarGlassRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    marginBottom: 12,
  },
  username: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 22,
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  pinnedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  pulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
  pinnedText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.8)',
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 16,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  logoutText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.65)',
  },
  listSection: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  sectionHeader: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.45)',
    letterSpacing: 1.2,
    marginBottom: 14,
  },
  centerLoading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingBottom: 24,
  },
  cardItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 18,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    overflow: 'hidden',
  },
  cardInfo: {
    flex: 1,
  },
  cardTitle: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 16,
    color: '#FFFFFF',
  },
  cardMeta: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 3,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    flexWrap: 'wrap',
  },
  likesBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  likesText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 11,
    color: '#FFFFFF',
  },
  echoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  echoText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 11,
    color: '#FFFFFF',
  },
  photoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  photoText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.7)',
  },
  hiddenBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  hiddenText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.5)',
  },
  deleteButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    fontFamily: 'PlusJakartaSans_700Bold',
    color: '#FFFFFF',
    fontSize: 16,
    marginTop: 12,
  },
  emptySubtitle: {
    fontFamily: 'PlusJakartaSans_400Regular',
    color: 'rgba(255, 255, 255, 0.45)',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 32,
  },
});
