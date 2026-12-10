import { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, StatusBar, Linking, TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { useAuth } from '../../contexts/AuthContext';
import { ui } from '../../theme/ui';
import { Screen, Button, TextLink, ErrorBox } from '../../components/kit';

// E-mail tel quel ; téléphone 07 00 00 00 00 -> +2250700000000 (format attendu par l'API)
const normalizeIdentifier = (raw: string) => {
  if (raw.includes('@')) return raw.trim().toLowerCase();
  const t = raw.replace(/[\s.-]/g, '');
  if (t.startsWith('+')) return t;
  if (t.startsWith('00')) return `+${t.slice(2)}`;
  return `+225${t}`;
};

const LoginScreen = () => {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const route = useRoute<RouteProp<RootStackParamList, 'Login'>>();
  // Le type de compte est déterminé par le serveur ; le paramètre ne sert qu'au lien d'inscription
  const userType = route.params?.userType ?? 'client';
  const [localError, setLocalError] = useState('');
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { login, isLoading, error: authError, clearError } = useAuth();

  useEffect(() => {
    if (authError) { setLocalError(authError); clearError(); }
  }, [authError, clearError]);

  const handleLogin = async () => {
    if (!phone || !password) {
      setLocalError(!phone ? 'Veuillez saisir votre e-mail ou votre téléphone.' : 'Veuillez saisir votre mot de passe.');
      return;
    }
    setLocalError('');
    try {
      const success = await login(normalizeIdentifier(phone), password);
      if (success) {
        const userData = await AsyncStorage.getItem('userData');
        const parsed = userData ? JSON.parse(userData) : null;
        setTimeout(() => {
          navigation.replace(parsed?.user_type === 'hairdresser' ? 'BarberHome' : 'Main');
        }, 100);
      } else {
        setLocalError('Identifiant ou mot de passe incorrect.');
      }
    } catch {
      setLocalError('La connexion a échoué. Veuillez réessayer.');
    }
  };

  const goToSignup = () => {
    if (userType === 'coiffeur') navigation.navigate('ProIntro');
    else navigation.navigate('Register', { userType: 'client' });
  };

  const canSubmit = (phone.includes('@') ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(phone.trim()) : phone.replace(/\D/g, '').length >= 8) && password.length > 0;

  return (
    <Screen edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] }))}
            hitSlop={12}
            style={styles.back}
          >
            <Ionicons name="arrow-back" size={28} color={ui.ink} />
          </TouchableOpacity>
          <Text style={styles.title}>Content de vous revoir !</Text>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={styles.label}>Adresse e-mail ou téléphone</Text>
          <TextInput
            style={styles.input}
            placeholder="adresse@mail.fr"
            placeholderTextColor={ui.placeholder}
            value={phone}
            onChangeText={(t) => { setPhone(t); setLocalError(''); }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
          />

          <Text style={[styles.label, { marginTop: 28 }]}>Mot de passe</Text>
          <View style={styles.passwordRow}>
            <TextInput
              style={[styles.input, { flex: 1, paddingRight: 60 }]}
              placeholder="Mot de passe"
              placeholderTextColor={ui.placeholder}
              value={password}
              onChangeText={(t) => { setPassword(t); setLocalError(''); }}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete="password"
              textContentType="password"
              onSubmitEditing={() => canSubmit && handleLogin()}
            />
            <TouchableOpacity style={styles.eye} onPress={() => setShowPassword(!showPassword)} hitSlop={8}>
              <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={26} color={ui.ink} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.forgot}
            hitSlop={8}
            onPress={() => Linking.openURL(`mailto:contact@scizz.ci?subject=${encodeURIComponent('Mot de passe oublié')}&body=${encodeURIComponent(`Mon identifiant : ${phone}`)}`)}
          >
            <Text style={styles.forgotText}>Mot de passe oublié ?</Text>
          </TouchableOpacity>

          {localError ? <View style={{ marginTop: 24 }}><ErrorBox message={localError} /></View> : null}
        </ScrollView>

        <View style={styles.footer}>
          <Button label="Se connecter" onPress={handleLogin} loading={isLoading} disabled={!canSubmit} />
          <TextLink prefix="Pas encore de compte ?" label="Créer un compte" onPress={goToSignup} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  header: { height: 56, justifyContent: 'center', paddingHorizontal: 20, marginTop: 8 },
  back: { position: 'absolute', left: 20, zIndex: 1 },
  title: { textAlign: 'center', fontSize: 24, fontWeight: '700', color: ui.ink, paddingHorizontal: 44 },
  body: { paddingHorizontal: 20, paddingTop: 36, paddingBottom: 24 },
  label: { fontSize: 18, fontWeight: '500', color: ui.ink, marginBottom: 12 },
  input: { height: 60, borderRadius: 30, backgroundColor: ui.surface, paddingHorizontal: 24, fontSize: 18, color: ui.ink },
  passwordRow: { flexDirection: 'row', alignItems: 'center' },
  eye: { position: 'absolute', right: 22 },
  forgot: {
    alignSelf: 'flex-end', marginTop: 26, backgroundColor: ui.primarySoft,
    paddingHorizontal: 10, paddingVertical: 4, transform: [{ rotate: '-1.5deg' }],
  },
  forgotText: { fontSize: 17, fontWeight: '600', color: ui.primary },
  footer: { paddingHorizontal: 20, paddingBottom: 10 },
});

export default LoginScreen;
