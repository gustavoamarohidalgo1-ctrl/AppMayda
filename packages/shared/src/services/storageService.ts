import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseJsonValue } from '../utils/storageJson';

export const readJsonStorage = async <Value>(key: string, fallbackValue: Value) => {
  const storedValue = await AsyncStorage.getItem(key);
  const parsedValue = parseJsonValue(storedValue, fallbackValue);

  if (!parsedValue.ok) {
    await AsyncStorage.removeItem(key).catch(() => undefined);
  }

  return parsedValue.value;
};

export const writeJsonStorage = async <Value>(key: string, value: Value) => {
  await AsyncStorage.setItem(key, JSON.stringify(value));
};

export const removeStorage = async (key: string) => {
  await AsyncStorage.removeItem(key);
};
