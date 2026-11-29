# Sound Postcards 🎙️📍

Sound Postcards is a location-anchored voice message mobile app built with **React Native (Expo)**, **Expo Router**, and **Supabase** (PostGIS + Storage + Edge Functions).

Users record a short voice note (up to 30s) and pin it to their current GPS location. Other users see nearby postcards on a map, but can **only listen to a postcard when physically within ~50 meters of it**.

---

## 🔒 The "Server-Side Unlock" Architecture

Most mobile apps fail at geofencing security by downloading the secret file and simply hiding the "Play" button if the device is far away. Any user with a network inspector could grab the audio URL.

**In Sound Postcards, the distance check is enforced on the server:**
1. **Private Audio Bucket**: The Supabase Storage bucket `postcards` is 100% private. Clients have **no SELECT permission**. There are no public URLs.
2. **Postcard Metadata Only**: When querying `nearby_postcards(lat, lng)`, the database returns the title, creator, distance, and coordinates, but **never returns the audio path**.
3. **The Edge Function Gatekeeper**:
   - To hear a postcard, the mobile app sends `{ postcard_id, lat, lng }` alongside the user's JWT to the `unlock-postcard` Edge Function.
   - The Edge Function calculates the exact distance using PostGIS (`ST_Distance`) on the server.
   - If distance **> 50m**: The server responds with `HTTP 403 Forbidden` (`{"error": "Too far away", "distance_m": ...}`).
   - If distance **<= 50m**: The Edge Function uses its privileged `service_role` credentials to mint a **short-lived 5-minute signed URL** (`createSignedUrl(audio_path, 300)`) and sends it back for immediate playback.

---

## 📱 Features

- **Map Discovery**: Interactive map displaying pins of sound postcards within 500 meters. Visual cues distinguish unlockable pins (<=50m in green) from locked pins (>50m in grey).
- **Audio Recorder**: Low-bitrate mono recording (~32 kbps AAC/m4a) with a live 30-second timer, automatic stop, and local preview playback.
- **Pinning Flow**: Reads the recorded file into memory, uploads to `{user_id}/{filename}.m4a` with Storage RLS, and anchors to GPS coordinates using PostGIS Point geography.
- **Likes & Moderation**: Toggle likes with optimistic updates; community report action that automatically hides offensive postcards upon receiving 3 reports.
- **My Profile**: View all postcards created by your account with like counts and deletion support (removes both the DB row and storage file).
- **Session Persistence**: Stored via `@react-native-async-storage/async-storage` for seamless login across app reloads.

---

## 🛠️ Tech Stack

- **Frontend**: React Native 0.88, Expo SDK 58 (`~58.0.23`), Expo Router v58 (`~58.0.30`), TypeScript 5.8, React 19.3
- **Maps**: `react-native-maps`
- **Location**: `expo-location` (foreground permission only)
- **Audio**: `expo-audio`
- **Backend**: Supabase
  - PostgreSQL with **PostGIS** extension
  - Row Level Security (RLS) on all tables & storage objects
  - Stored Procedures / RPCs (`nearby_postcards`, `create_postcard`, `toggle_like`, `report_postcard`)
  - Supabase Edge Functions (`unlock-postcard` in Deno/TypeScript)

---

## 🚀 Getting Started

### 1. Prerequisites
- Node.js (v18+)
- Mobile device with the **Expo Go** app (iOS or Android), or an iOS Simulator / Android Emulator

### 2. Environment Configuration
The `.env` file is already pre-configured with the live project credentials:
```env
EXPO_PUBLIC_SUPABASE_URL=https://kyvjmkvuexhqnqbnjegf.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### 3. Run the App
```bash
# Start the Expo development server
npx expo start
```
Scan the QR code with **Expo Go** on Android or the Camera app on iOS to run the app.

### 4. Run Automated Backend Verification
```bash
node scripts/test_sound_postcards.js
```
See [`TESTING.md`](./TESTING.md) for detailed GPS mocking instructions and the manual testing checklist.

