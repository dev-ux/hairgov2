import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, ActivityIndicator, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { ui } from '../theme/ui';

const LOGO = require('../../assets/logo.png');

// Premier écran : l'utilisateur indique s'il est client ou coiffeur.
export default function WelcomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [checking, setChecking] = useState(true);

  // Déjà connecté : on saute directement dans l'app
  useEffect(() => {
    (async () => {
      try {
        const [token, raw, role] = await AsyncStorage.multiGet(['userToken', 'userData', 'welcomeRole']);
        if (token[1] && raw[1]) {
          const user = JSON.parse(raw[1]);
          navigation.replace(user?.user_type === 'hairdresser' ? 'BarberHome' : 'Main');
          return;
        }
        // Client qui a déjà choisi « Je cherche un coiffeur » : on ne repose pas la question
        if (role[1] === 'client') {
          navigation.replace('Main');
          return;
        }
      } catch { /* on affiche l'écran */ }
      setChecking(false);
    })();
  }, [navigation]);

  if (checking) {
    return (
      <View style={[styles.root, styles.center]}>
        <ActivityIndicator color={ui.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.hero}>
        <View style={styles.illustration}>
          <Ionicons name="sparkles" size={34} color={ui.primary} style={styles.sparkleTopLeft} />
          <Ionicons name="star" size={18} color={ui.secondary} style={styles.sparkleTopRight} />
          <Ionicons name="sparkles-outline" size={26} color={ui.primary} style={styles.sparkleBottomRight} />
          <View style={styles.logoCircle}>
            <Image source={LOGO} style={styles.logo} resizeMode="contain" />
          </View>
        </View>

        <Text style={styles.title}>
          Bienvenue{'\n'}sur <Text style={styles.brand}>Scizz</Text> !
        </Text>
        <Text style={styles.subtitle}>
          Avant de continuer, dites-nous si vous êtes{'\n'}client ou coiffeur
        </Text>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.button, styles.buttonPrimary]}
          activeOpacity={0.85}
          onPress={async () => {
            await AsyncStorage.setItem('welcomeRole', 'client').catch(() => {});
            navigation.replace('Main');
          }}
        >
          <Text style={styles.buttonPrimaryText}>Je cherche un coiffeur</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, styles.buttonDark]}
          activeOpacity={0.85}
          onPress={() => navigation.navigate('Login', { userType: 'coiffeur' })}
        >
          <Text style={styles.buttonDarkText}>Je suis coiffeur</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.loginRow} onPress={() => navigation.navigate('Login', { userType: 'client' })}>
          <Text style={styles.loginText}>Déjà un compte ? </Text>
          <View style={styles.highlight}>
            <Text style={styles.loginLink}>Se connecter</Text>
          </View>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff' },
  center: { alignItems: 'center', justifyContent: 'center' },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  illustration: { width: 240, height: 240, alignItems: 'center', justifyContent: 'center', marginBottom: 36 },
  logoCircle: {
    width: 180, height: 180, borderRadius: 90, backgroundColor: ui.primarySoft,
    alignItems: 'center', justifyContent: 'center',
  },
  logo: { width: 165, height: 165 },
  sparkleTopLeft: { position: 'absolute', top: 6, left: 6 },
  sparkleTopRight: { position: 'absolute', top: 24, right: 18 },
  sparkleBottomRight: { position: 'absolute', bottom: 14, right: 4 },
  title: { fontSize: 40, lineHeight: 46, fontWeight: '800', color: ui.ink, textAlign: 'center', letterSpacing: -0.5 },
  brand: { color: ui.primary, fontWeight: '900' },
  subtitle: { marginTop: 16, fontSize: 16, lineHeight: 23, color: ui.muted, textAlign: 'center' },
  actions: { paddingHorizontal: 20, paddingBottom: 12, gap: 12 },
  button: { height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  buttonPrimary: { backgroundColor: ui.primary },
  buttonPrimaryText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  buttonDark: { backgroundColor: ui.ink },
  buttonDarkText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  loginRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 18, marginBottom: 4 },
  loginText: { fontSize: 15, color: ui.ink },
  highlight: { backgroundColor: ui.primarySoft, paddingHorizontal: 6, paddingVertical: 2, transform: [{ rotate: '-1deg' }] },
  loginLink: { fontSize: 15, fontWeight: '700', color: ui.primary },
});
