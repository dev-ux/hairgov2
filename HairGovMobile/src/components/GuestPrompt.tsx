import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { ui } from '../theme/ui';

interface Props {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  message: string;
}

/** true = invité, false = connecté, null = vérification en cours */
export const useIsGuest = () => {
  const [isGuest, setIsGuest] = useState<boolean | null>(null);
  useFocusEffect(
    useCallback(() => {
      AsyncStorage.getItem('userToken')
        .then((t) => setIsGuest(!t))
        .catch(() => setIsGuest(true));
    }, [])
  );
  return isGuest;
};

// Affiché à la place d'un écran qui nécessite un compte, quand l'utilisateur navigue sans être connecté.
export const GuestPrompt = ({ icon, title, message }: Props) => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.content}>
        <View style={styles.iconCircle}>
          <Ionicons name={icon} size={40} color={ui.primary} />
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.message}>{message}</Text>
        <TouchableOpacity
          style={[styles.button, styles.primary]}
          activeOpacity={0.85}
          onPress={() => navigation.navigate('Login', { userType: 'client' })}
        >
          <Text style={styles.primaryText}>Se connecter</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.button, styles.dark]}
          activeOpacity={0.85}
          onPress={() => navigation.navigate('Register', { userType: 'client' })}
        >
          <Text style={styles.darkText}>Créer un compte</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ui.white },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  iconCircle: {
    width: 96, height: 96, borderRadius: 48, backgroundColor: ui.primarySoft,
    alignItems: 'center', justifyContent: 'center', marginBottom: 24,
  },
  title: { fontSize: 24, fontWeight: '800', color: ui.ink, textAlign: 'center' },
  message: { fontSize: 16, lineHeight: 23, color: ui.muted, textAlign: 'center', marginTop: 10, marginBottom: 32 },
  button: { alignSelf: 'stretch', height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  primary: { backgroundColor: ui.primary },
  primaryText: { color: ui.white, fontSize: 17, fontWeight: '700' },
  dark: { backgroundColor: ui.ink },
  darkText: { color: ui.white, fontSize: 17, fontWeight: '700' },
});
