import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { calculateDistanceMeters } from '../lib/haversine';
import { NearbyPostcard, UserLocation } from '../types';

export function useNearby(location: UserLocation | null) {
  const [postcards, setPostcards] = useState<NearbyPostcard[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const lastFetchedLocation = useRef<UserLocation | null>(null);

  const fetchNearby = useCallback(async (force = false) => {
    if (!location) return;

    // Only refetch if moved > 30m or forced by pull/button refresh
    if (!force && lastFetchedLocation.current) {
      const movedDistance = calculateDistanceMeters(
        lastFetchedLocation.current.latitude,
        lastFetchedLocation.current.longitude,
        location.latitude,
        location.longitude
      );
      if (movedDistance < 30) {
        return; // Don't refetch unnecessarily
      }
    }

    try {
      setLoading(true);
      setError(null);

      const { data, error: rpcError } = await supabase.rpc('nearby_postcards', {
        user_lat: location.latitude,
        user_lng: location.longitude,
        radius_m: 500, // Look within 500m
      });

      if (rpcError) throw rpcError;

      setPostcards(data || []);
      lastFetchedLocation.current = location;
    } catch (err: any) {
      setError(err.message || 'Failed to load nearby postcards');
    } finally {
      setLoading(false);
    }
  }, [location]);

  useEffect(() => {
    fetchNearby();
  }, [fetchNearby]);

  return { postcards, loading, error, refresh: () => fetchNearby(true) };
}

