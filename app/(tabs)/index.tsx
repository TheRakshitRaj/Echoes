import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Dimensions,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
const HOMEPAGE_BG = require('../../assets/homepage_bg.png');

/**
 * Aesthetic Home Screen featuring 3D Iridescent Liquid Glass Collage Background
 * Layered with Apple-grade frosted glass panels and high-contrast typography
 */
export default function HomeScreen() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      {/* 3D Iridescent Glass Collage Background with Decreased Zoom */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Image
          source={HOMEPAGE_BG}
          style={styles.bgImage}
          resizeMode="contain"
        />
      </View>

      {/* Luminous Ambient Contrast Veil */}
      <LinearGradient
        colors={[
          'rgba(249, 238, 240, 0.65)',
          'rgba(249, 238, 240, 0.0)',
          'rgba(249, 238, 240, 0.35)',
        ]}
        locations={[0, 0.36, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          bounces={true}
        >
          {/* Top Header */}
          <View style={styles.header}>
            <Image
              source={require('../../assets/logo.png')}
              style={styles.logo}
              resizeMode="contain"
            />

            {/* Profile / Auth Shortcut Pill */}
            <TouchableOpacity
              style={styles.profilePill}
              onPress={() => router.push('/(tabs)/profile')}
              activeOpacity={0.8}
            >
              <Ionicons name="person-outline" size={17} color="#000000" />
            </TouchableOpacity>
          </View>

          {/* Hero Section */}
          <View style={styles.heroSection}>
            <Text style={styles.heroTitle}>Sound pinned{'\n'}to earth.</Text>
            <Text style={styles.heroSubtitle}>
              Voice notes anchored to real coordinates. Walk within 50 meters to listen.
            </Text>
          </View>

          {/* Generous Space Showcasing the 3D Glass Artwork */}
          <View style={styles.artworkStage} />

          {/* Frosted Glass Floating Action Deck */}
          <BlurView intensity={75} tint="light" style={styles.actionGlassCard}>
            {/* Gloss Highlight Arc */}
            <LinearGradient
              colors={['rgba(255, 255, 255, 0.8)', 'rgba(255, 255, 255, 0.0)']}
              style={styles.glossArc}
            />

            {/* Primary Black Button */}
            <TouchableOpacity
              activeOpacity={0.86}
              style={styles.primaryBtn}
              onPress={() => router.push('/(tabs)/map')}
            >
              <View style={styles.btnRow}>
                <Ionicons name="map" size={19} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Explore Sound Map</Text>
              </View>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </TouchableOpacity>

            {/* Secondary White Glass Button */}
            <TouchableOpacity
              activeOpacity={0.86}
              style={styles.secondaryBtn}
              onPress={() => router.push('/(tabs)/record')}
            >
              <View style={styles.btnRow}>
                <Ionicons name="mic" size={19} color="#000000" />
                <Text style={styles.secondaryBtnText}>Record Postcard</Text>
              </View>
              <Ionicons name="arrow-forward" size={18} color="#000000" />
            </TouchableOpacity>
          </BlurView>

          {/* Aesthetic Frosted Principles Container */}
          <BlurView intensity={65} tint="light" style={styles.principlesGlassCard}>
            <View style={styles.principleItem}>
              <Text style={styles.principleIndex}>01</Text>
              <View style={styles.principleContent}>
                <Text style={styles.principleHeading}>Physical presence</Text>
                <Text style={styles.principleText}>Enforced strictly by server distance verification.</Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.principleItem}>
              <Text style={styles.principleIndex}>02</Text>
              <View style={styles.principleContent}>
                <Text style={styles.principleHeading}>Layered echoes</Text>
                <Text style={styles.principleText}>Leave voice replies directly where you stand.</Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.principleItem}>
              <Text style={styles.principleIndex}>03</Text>
              <View style={styles.principleContent}>
                <Text style={styles.principleHeading}>Visual scenes</Text>
                <Text style={styles.principleText}>Pair every audio note with a captured moment.</Text>
              </View>
            </View>
          </BlurView>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9EEF0',
  },
  bgImage: {
    width: '100%',
    height: '100%',
    transform: [{ scale: 0.5 }],
  },
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  logo: {
    width: 130,
    height: 38,
  },
  profilePill: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  heroSection: {
    marginTop: 24,
    marginBottom: 20,
  },
  heroTitle: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 42,
    color: '#000000',
    lineHeight: 46,
    letterSpacing: -1.2,
  },
  heroSubtitle: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 15,
    color: 'rgba(0, 0, 0, 0.65)',
    lineHeight: 22,
    marginTop: 10,
    maxWidth: '92%',
  },
  artworkStage: {
    height: Math.min(220, SCREEN_H * 0.22),
  },
  actionGlassCard: {
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.65)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    padding: 16,
    gap: 12,
    marginBottom: 20,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  },
  glossArc: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 40,
  },
  primaryBtn: {
    backgroundColor: '#000000',
    borderRadius: 15,
    paddingVertical: 17,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 3,
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  primaryBtnText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    color: '#FFFFFF',
    fontSize: 15,
    letterSpacing: -0.2,
  },
  secondaryBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 15,
    paddingVertical: 17,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderColor: 'rgba(0, 0, 0, 0.08)',
  },
  secondaryBtnText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    color: '#000000',
    fontSize: 15,
    letterSpacing: -0.2,
  },
  principlesGlassCard: {
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.6)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    paddingHorizontal: 20,
    paddingVertical: 12,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
  },
  principleItem: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 16,
    paddingVertical: 10,
  },
  principleIndex: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 13,
    color: '#000000',
    width: 22,
  },
  principleContent: {
    flex: 1,
  },
  principleHeading: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 14,
    color: '#000000',
    letterSpacing: -0.2,
  },
  principleText: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 12,
    color: 'rgba(0, 0, 0, 0.55)',
    marginTop: 2,
    lineHeight: 17,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.06)',
  },
});
