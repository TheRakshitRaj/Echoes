# Sound Postcards - Testing & Verification Guide

This guide details how to verify the Sound Postcards MVP both manually on a mobile device/emulator and using the automated backend verification suite.

---

## 1. Automated Backend Test Suite

A complete verification script runs against the live Supabase instance and validates all requirements:
1. **Profiles Trigger**: Verifies `handle_new_user` creates profile rows from signup metadata.
2. **PostGIS Queries**: Tests `nearby_postcards` with distance calculations and confirms it excludes faraway postcards (> 300m) and never returns `audio_path`.
3. **Row-Level Security (RLS)**: Tests that anonymous and unauthorized users cannot select from `postcards` directly.
4. **Likes & Toggle**: Verifies that likes increment/decrement correctly and users cannot like more than once.
5. **Content Moderation & Auto-Hide**: Verifies that 3 reports set `is_hidden = true`, which immediately removes the postcard from `nearby_postcards`.
6. **Server-Side Distance Enforcement (Edge Function)**:
   - When calling `unlock-postcard` from 2km away: returns HTTP `403 Forbidden` (`{"error": "Too far away", "distance_m": 3238}`).
   - When calling `unlock-postcard` within 10m: returns HTTP `200 OK` with a valid 5-minute signed URL.

To run the automated tests at any time:
```bash
node scripts/test_sound_postcards.js
```

---

## 2. Mocking GPS Location in Mobile Testing

Because Sound Postcards relies on physical proximity (~50 meters) to unlock audio, you can test location changes using the following methods:

### Option A: iOS Simulator
1. Open iOS Simulator.
2. In the top menu bar, select **Features** > **Location** > **Custom Location...**
3. To test the pre-seeded Central Park Fountain postcard, set:
   - **Latitude**: `40.785091`
   - **Longitude**: `-73.968285`
   - Result: You are within 10m! The pin turns bright green and the bottom card displays **"Unlock & Listen"**.
4. Change location to Times Square:
   - **Latitude**: `40.758896`
   - **Longitude**: `-73.985130`
   - Result: Distance is ~3.2km! The pin turns grey and tapping Play shows: *"Locked! Walk about 3188m closer to hear this postcard"*.

### Option B: Android Emulator
1. Click the **"..." (Extended Controls)** button on the emulator sidebar.
2. Navigate to the **Location** tab.
3. In the search box, enter coordinates or a place name:
   - Close: `40.785091, -73.968285` (Central Park)
   - Far: `40.758896, -73.985130` (Times Square)
4. Click **"Send"** to update GPS coordinates on the emulator.

### Option C: Physical Device (Expo Go with Mock GPS)
- **Android**: Install any free GPS Mocking app (such as *Fake GPS location*) and enable "Select mock location app" in Android Developer Options.
- **iOS**: Connect device to Xcode and simulate a GPX location track under Debug > Simulate Location.

---

## 3. Manual Testing Checklist

| # | Step | Expected Result |
|---|------|-----------------|
| 1 | Launch `npx expo start` and open in Expo Go | App loads into the Auth/Login screen. |
| 2 | Register a new account (`username`, `email`, `password`) | Automatically logs in and navigates to the Map tab; Profile row is created. |
| 3 | Allow foreground location permission | Map centers on your GPS location with a blue 50m radius indicator. |
| 4 | View nearby markers | Markers within 50m appear green; markers >50m appear grey. |
| 5 | Tap a distant marker (> 50m) and press "Play" | Server Edge Function rejects with HTTP 403; banner shows *"Locked! Walk about Xm closer..."*. |
| 6 | Tap a close marker (<= 50m) and press "Unlock & Listen" | Server Edge Function validates distance, returns signed URL, and audio plays. |
| 7 | Tap the Heart icon on a postcard | Heart fills red, like count increments by 1. Tap again to unlike. |
| 8 | Navigate to the "Record" tab | Microphone permission requested; live 00:30 timer shown. |
| 9 | Tap Big Record button | Records audio; timer counts up; auto-stops at 30 seconds. |
| 10 | Preview audio | "Listen to Preview" plays back the local recording. |
| 11 | Enter title & tap "Pin to Current Location" | Audio uploads to private `{user_id}/{uuid}.m4a` path; postcard saved in PostGIS. |
| 12 | Navigate to "My Profile" tab | Shows username, total pinned count, and list of your postcards. |
| 13 | Delete a postcard | Prompts confirmation; removes database record and audio file from storage. |
| 14 | Sign Out and close app | Session cleared; next app open prompts login. |

