import { useState, useRef, useEffect, useCallback } from 'react';
import {
  useAudioRecorder,
  createAudioPlayer,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  RecordingPresets,
} from 'expo-audio';

// Optimized AAC mono configuration: ~32kbps mono AAC on both iOS and Android
const AUDIO_RECORDING_PRESET = {
  extension: '.m4a',
  sampleRate: 44100,
  numberOfChannels: 1,
  bitRate: 32000,
  android: {
    extension: '.m4a',
    outputFormat: 'mpeg4' as const,
    audioEncoder: 'aac' as const,
  },
  ios: {
    extension: '.m4a',
    outputFormat: 'aac ' as const,
    audioQuality: 32,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  web: {
    mimeType: 'audio/webm',
    bitsPerSecond: 32000,
  },
};

export function useRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const soundRef = useRef<any>(null);

  // Configure clear mono AAC preset
  const recorder = useAudioRecorder(AUDIO_RECORDING_PRESET as any);

  // Request mic permission on mount and set audio mode for playback in silent mode
  useEffect(() => {
    (async () => {
      try {
        const status = await requestRecordingPermissionsAsync();
        if (!status.granted) {
          console.warn('Microphone permission not granted');
        }
        await setAudioModeAsync({
          playsInSilentMode: true,
          interruptionMode: 'doNotMix',
        });
      } catch (e) {
        console.warn('Audio init notice:', e);
      }
    })();

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (soundRef.current) {
        soundRef.current.pause();
      }
    };
  }, []);

  // Auto-stop at 30 seconds
  useEffect(() => {
    if (isRecording && durationSec >= 30) {
      stopRecording();
    }
  }, [durationSec, isRecording]);

  const startRecording = useCallback(async () => {
    try {
      if (soundRef.current) {
        soundRef.current.pause();
        soundRef.current = null;
      }
      setIsPlayingPreview(false);
      setAudioUri(null);
      setDurationSec(0);

      // Enable recording in audio session
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
      });

      await recorder.prepareToRecordAsync();
      recorder.record();
      setIsRecording(true);

      timerRef.current = setInterval(() => {
        setDurationSec((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      console.error('Error starting record:', err);
    }
  }, [recorder]);

  const stopRecording = useCallback(async () => {
    try {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      await recorder.stop();
      setIsRecording(false);
      setAudioUri(recorder.uri);

      // Restore playback mode and disable recording state so loud speaker is used
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
      });
    } catch (err) {
      console.error('Error stopping record:', err);
      setIsRecording(false);
    }
  }, [recorder]);

  const playPreview = useCallback(async () => {
    if (!audioUri) return;
    try {
      if (soundRef.current && isPlayingPreview) {
        soundRef.current.pause();
        setIsPlayingPreview(false);
        return;
      }

      await setAudioModeAsync({
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
      });

      // If player already created, rewind to beginning and play
      if (soundRef.current) {
        try {
          await soundRef.current.seekTo(0);
        } catch {}
        soundRef.current.play();
        setIsPlayingPreview(true);
        return;
      }

      // Create new player for the recorded audio file
      const player = createAudioPlayer(audioUri);
      soundRef.current = player;
      setIsPlayingPreview(true);
      player.play();

      player.addListener('playbackStatusUpdate', (status: any) => {
        if (status.didJustFinish) {
          setIsPlayingPreview(false);
        }
      });
    } catch (err) {
      console.error('Error playing preview:', err);
      setIsPlayingPreview(false);
    }
  }, [audioUri, isPlayingPreview]);

  const reset = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (soundRef.current) soundRef.current.pause();
    setIsRecording(false);
    setDurationSec(0);
    setAudioUri(null);
    setIsPlayingPreview(false);
  }, []);

  return {
    isRecording,
    durationSec,
    audioUri,
    isPlayingPreview,
    startRecording,
    stopRecording,
    playPreview,
    reset,
  };
}
