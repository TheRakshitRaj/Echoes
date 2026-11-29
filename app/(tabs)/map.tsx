import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  Modal,
  FlatList,
  Platform,
} from 'react-native';
import MapView, { Marker, Circle } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { useLocation } from '../../src/hooks/useLocation';
import { useNearby } from '../../src/hooks/useNearby';
import { PostcardCard } from '../../src/components/PostcardCard';
import { NearbyPostcard } from '../../src/types';
import { calculateDistanceMeters } from '../../src/lib/haversine';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

/**
 * Minimalist Monochrome Sound Radar Map
 * Clean black & white markers, Apple-style frosted blur controls,
 * and spiderfier jitter so overlapping pins never obstruct one another.
 */
export default function MapScreen() {
  const router = useRouter();
  const { location, loading: locationLoading, errorMsg, refreshLocation } = useLocation();
  const { postcards, loading: nearbyLoading, refresh: refreshNearby } = useNearby(location);
  const [selectedPostcard, setSelectedPostcard] = useState<NearbyPostcard | null>(null);
  const [listModalVisible, setListModalVisible] = useState(false);

  const handleRefresh = () => {
    refreshLocation();
    refreshNearby();
  };

  if (locationLoading && !location) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="small" color="#FFFFFF" />
        <Text style={styles.loadingTitle}>Connecting to Sound Radar</Text>
      </View>
    );
  }

  if (errorMsg && !location) {
    return (
      <View style={styles.centerContainer}>
        <Ionicons name="location-outline" size={36} color="#FFFFFF" />
        <Text style={styles.errorTitle}>Location Permission Needed</Text>
        <Text style={styles.errorSubtitle}>{errorMsg}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={handleRefresh}>
          <Text style={styles.retryButtonText}>Grant Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const initialRegion = location
    ? {
        latitude: location.latitude,
        longitude: location.longitude,
        latitudeDelta: 0.008,
        longitudeDelta: 0.008,
      }
    : {
        latitude: 37.7749,
        longitude: -122.4194,
        latitudeDelta: 0.05,
        longitudeDelta: 0.05,
      };

  const renderedPostcards = postcards.map((postcard, index) => {
    const duplicateCount = postcards
      .slice(0, index)
      .filter(
        (p) =>
          Math.abs(p.lat - postcard.lat) < 0.00008 &&
          Math.abs(p.lng - postcard.lng) < 0.00008
      ).length;

    let adjustedLat = postcard.lat;
    let adjustedLng = postcard.lng;

    if (duplicateCount > 0) {
      const angle = duplicateCount * 1.25;
      const offsetRadius = 0.00012 * Math.ceil(duplicateCount / 4);
      adjustedLat += Math.sin(angle) * offsetRadius;
      adjustedLng += Math.cos(angle) * offsetRadius;
    }

    const distance = location
      ? calculateDistanceMeters(location.latitude, location.longitude, postcard.lat, postcard.lng)
      : postcard.distance_m;

    return {
      ...postcard,
      displayLat: adjustedLat,
      displayLng: adjustedLng,
      computedDist: Math.round(distance),
      isUnlocked: distance <= 50,
      hasOverlap: duplicateCount > 0,
    };
  });

  return (
    <View style={styles.container}>
      <MapView
        style={styles.map}
        initialRegion={initialRegion}
        showsUserLocation
        showsMyLocationButton={false}
        userInterfaceStyle="dark"
      >
        {/* 50m unlock zone circle */}
        {location && (
          <Circle
            center={{
              latitude: location.latitude,
              longitude: location.longitude,
            }}
            radius={50}
            strokeWidth={1.5}
            strokeColor="rgba(255, 255, 255, 0.7)"
            fillColor="rgba(255, 255, 255, 0.08)"
          />
        )}

        {/* Minimalist Monochrome Marker Pins */}
        {renderedPostcards.map((item) => (
          <Marker
            key={item.id}
            coordinate={{
              latitude: item.displayLat,
              longitude: item.displayLng,
            }}
            onPress={() => setSelectedPostcard({ ...item, distance_m: item.computedDist })}
          >
            <View style={styles.markerContainer}>
              <View
                style={[
                  styles.markerBubble,
                  item.isUnlocked ? styles.markerBubbleActive : styles.markerBubbleLocked,
                ]}
              >
                <Ionicons
                  name={item.isUnlocked ? 'volume-high' : 'lock-closed'}
                  size={13}
                  color={item.isUnlocked ? '#000000' : '#FFFFFF'}
                />
                <Text
                  style={[
                    styles.markerText,
                    item.isUnlocked ? styles.markerTextActive : styles.markerTextLocked,
                  ]}
                  numberOfLines={1}
                >
                  {item.title}
                </Text>
              </View>
              <View
                style={[
                  styles.markerArrow,
                  item.isUnlocked ? styles.markerArrowActive : styles.markerArrowLocked,
                ]}
              />
            </View>
          </Marker>
        ))}
      </MapView>

      {/* Top Floating Glassmorphic Bar */}
      <SafeAreaView style={styles.topBarWrapper} edges={['top', 'left', 'right']}>
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.statsBadge}
            activeOpacity={0.8}
            onPress={() => setListModalVisible(true)}
          >
            <View style={styles.statusDot} />
            <Text style={styles.statsText}>
              {postcards.length} {postcards.length === 1 ? 'postcard' : 'postcards'} nearby
            </Text>
            <Ionicons name="chevron-down" size={13} color="rgba(255, 255, 255, 0.7)" />
          </TouchableOpacity>

          <TouchableOpacity style={styles.refreshButton} onPress={handleRefresh}>
            {nearbyLoading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="refresh" size={16} color="#FFFFFF" />
            )}
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* Empty State Banner */}
      {postcards.length === 0 && !nearbyLoading && (
        <View style={styles.emptyBanner}>
          <Ionicons name="radio-outline" size={16} color="#FFFFFF" />
          <Text style={styles.emptyText}>No postcards pinned in this area yet.</Text>
        </View>
      )}

      {/* Bottom Selected Postcard Card */}
      {selectedPostcard && (
        <PostcardCard
          postcard={selectedPostcard}
          userLocation={location}
          onClose={() => setSelectedPostcard(null)}
          onPostcardUpdated={refreshNearby}
        />
      )}

      {/* Interactive Modal: All Nearby Postcards List */}
      <Modal
        visible={listModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setListModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setListModalVisible(false)}
          />
          <BlurView intensity={80} tint="dark" style={styles.modalContent}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Nearby Postcards</Text>
                <Text style={styles.modalSubtitle}>
                  {postcards.length} sonic pins found in your radar
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setListModalVisible(false)}
              >
                <Ionicons name="close" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <FlatList
              data={renderedPostcards}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContainer}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.listItem}
                  activeOpacity={0.8}
                  onPress={() => {
                    setListModalVisible(false);
                    router.push({
                      pathname: '/postcard/[id]',
                      params: {
                        id: item.id,
                        title: item.title,
                        username: item.username,
                        duration_sec: String(item.duration_sec),
                        distance_m: String(item.computedDist),
                        lat: String(item.lat),
                        lng: String(item.lng),
                        likes_count: String(item.likes_count),
                        echoes_count: String(item.echoes_count || 0),
                      },
                    });
                  }}
                >
                  <View
                    style={[
                      styles.itemStatusIndicator,
                      { backgroundColor: item.isUnlocked ? '#FFFFFF' : 'rgba(255, 255, 255, 0.3)' },
                    ]}
                  />
                  <View style={styles.itemBody}>
                    <Text style={styles.itemTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.itemMeta}>
                      @{item.username} • {item.duration_sec}s
                    </Text>
                  </View>
                  <View style={styles.itemRight}>
                    <Text
                      style={[
                        styles.itemDistance,
                        { color: item.isUnlocked ? '#FFFFFF' : 'rgba(255, 255, 255, 0.5)' },
                      ]}
                    >
                      {item.computedDist}m
                    </Text>
                    <Ionicons name="chevron-forward" size={15} color="rgba(255, 255, 255, 0.4)" />
                  </View>
                </TouchableOpacity>
              )}
            />
          </BlurView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  map: {
    width: SCREEN_W,
    height: SCREEN_H,
  },
  centerContainer: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingTitle: {
    fontFamily: 'PlusJakartaSans_700Bold',
    color: '#FFFFFF',
    fontSize: 15,
    marginTop: 14,
  },
  errorTitle: {
    fontFamily: 'PlusJakartaSans_700Bold',
    color: '#FFFFFF',
    fontSize: 17,
    marginTop: 12,
  },
  errorSubtitle: {
    fontFamily: 'PlusJakartaSans_400Regular',
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
    paddingHorizontal: 24,
  },
  retryButton: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 14,
  },
  retryButtonText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    color: '#000000',
    fontSize: 13,
  },
  topBarWrapper: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Platform.OS === 'android' ? 12 : 4,
  },
  statsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(15, 15, 15, 0.75)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
  statsText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    color: '#FFFFFF',
    fontSize: 13,
  },
  refreshButton: {
    backgroundColor: 'rgba(15, 15, 15, 0.75)',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  emptyBanner: {
    position: 'absolute',
    top: 110,
    left: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 15, 15, 0.85)',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    gap: 10,
  },
  emptyText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    color: '#FFFFFF',
    fontSize: 13,
    flex: 1,
  },
  markerContainer: {
    alignItems: 'center',
  },
  markerBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 5,
    maxWidth: 140,
  },
  markerBubbleActive: {
    backgroundColor: '#FFFFFF',
  },
  markerBubbleLocked: {
    backgroundColor: '#1C1C1E',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  markerText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 11,
  },
  markerTextActive: {
    color: '#000000',
  },
  markerTextLocked: {
    color: '#FFFFFF',
  },
  markerArrow: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderTopWidth: 5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  markerArrowActive: {
    borderTopColor: '#FFFFFF',
  },
  markerArrowLocked: {
    borderTopColor: '#1C1C1E',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  modalBackdrop: {
    flex: 1,
  },
  modalContent: {
    backgroundColor: 'rgba(18, 18, 18, 0.88)',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: SCREEN_H * 0.72,
    paddingTop: 12,
    paddingBottom: 36,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    overflow: 'hidden',
  },
  modalHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignSelf: 'center',
    marginBottom: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 22,
    marginBottom: 16,
  },
  modalTitle: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    color: '#FFFFFF',
    fontSize: 18,
    letterSpacing: -0.3,
  },
  modalSubtitle: {
    fontFamily: 'PlusJakartaSans_400Regular',
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 12,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContainer: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  itemStatusIndicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 12,
  },
  itemBody: {
    flex: 1,
  },
  itemTitle: {
    fontFamily: 'PlusJakartaSans_700Bold',
    color: '#FFFFFF',
    fontSize: 15,
  },
  itemMeta: {
    fontFamily: 'PlusJakartaSans_400Regular',
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 12,
    marginTop: 2,
  },
  itemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  itemDistance: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 12,
  },
});
