export interface NearbyPostcard {
  id: string;
  title: string;
  duration_sec: number;
  likes_count: number;
  echoes_count: number;
  lat: number;
  lng: number;
  distance_m: number;
  liked_by_me: boolean;
  username: string;
  image_path: string | null;
}

export interface EchoItem {
  id: string;
  username: string;
  duration_sec: number;
  created_at: string;
  url: string;         // signed URL returned by edge function
  is_mine: boolean;   // whether the current user owns this echo
}

export interface MyPostcard {
  id: string;
  title: string;
  duration_sec: number;
  likes_count: number;
  echoes_count: number;
  reports_count: number;
  is_hidden: boolean;
  created_at: string;
  audio_path: string;
  image_path: string | null;
}

export interface UserLocation {
  latitude: number;
  longitude: number;
}

