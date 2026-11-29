import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://kyvjmkvuexhqnqbnjegf.supabase.co';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt5dmpta3Z1ZXhocW5xYm5qZWdmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQzODkxMDgsImV4cCI6MjEwOTk2NTEwOH0.Krrt1vWVBZbiR18fIQ-vPfSI5YJ4_Ms0AjFvCEqID7M';

// Single Supabase client with AsyncStorage session persistence
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

