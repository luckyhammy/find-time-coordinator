/**
 * Safe wrapper around AsyncStorage so the app doesn't crash when the native
 * module is null (e.g. "Native module is null, cannot access legacy storage").
 * Returns empty data and no-ops on write when storage is unavailable.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export async function safeGetItem(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function safeSetItem(key: string, value: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key, value);
  } catch {
    // no-op when native module unavailable
  }
}

export async function safeRemoveItem(key: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    // no-op
  }
}
