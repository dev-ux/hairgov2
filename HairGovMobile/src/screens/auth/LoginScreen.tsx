import { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, StatusBar, Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { useAuth } from '../../contexts/AuthContext';
import { ui, type } from '../../theme/ui';
import { Screen, ScreenHeader, Button, TextLink, TextField, ErrorBox, Chip } from '../../components/kit';

const LoginScreen = () => {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const route = useRoute<RouteProp<RootStackParamList, 'Login'>>();
  const [userType, setUserType] = useState<'client' | 'coiffeur'>(route.params?.userType ?? 'client');
  const [localError, setLocalError] = useState('');
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { login, isLoading, error: authError, clearError } = useAuth();

  useEffect(() => {
    if (authError) { setLocalError(authError); clearError(); }
  }, [authError, clearError]);

  const handleLogin = async () => {
    if (!phone || !password) {
      setLocalError(!phone ? 'Veuillez saisir votre numéro de téléphone.' : 'Veuillez saisir votre mot de passe.');
      return;
    }
    setLocalError('');
    try {
      const success = await login(phone, password);
      if (success) {
        const userData = await AsyncStorage.getItem('userData');
        const parsed = userData ? JSON.parse(userData) : null;
        setTimeout(() => {
          navigation.replace(parsed?.user_type === 'hairdresser' ? 'BarberHome' : 'Main');
        }, 100);
      } else {
        setLocalError('Numéro ou mot de passe incorrect.');
      }
    } catch {
      setLocalError('La connexion a échoué. Veuillez réessayer.');
    }
  };

  const goToSignup = () => {
    if (userType === 'coiffeur') navigation.navigate('ProIntro');
    else navigation.navigate('Register', { userType: 'client' });
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScreenHeader onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined} />

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={type.display}>Se connecter</Text>
          <Text style={[type.secondary, styles.subtitle]}>
            {userType === 'coiffeur' ? 'Accédez à votre espace coiffeur.' : 'Accédez à votre espace client.'}
          </Text>

          <View style={styles.toggle}>
            <Chip label="Client" icon="person-outline" active={userType === 'client'} onPress={() => setUserType('client')} />
            <Chip label="Coiffeur" icon="cut-outline" active={userType === 'coiffeur'} onPress={() => setUserType('coiffeur')} />
          </View>

          <TextField
            label="Numéro de téléphone"
            icon="call-outline"
            placeholder="07 00 00 00 00"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            autoCapitalize="none"
          />
          <TextField
            label="Mot de passe"
            icon="lock-closed-outline"
            placeholder="Mot de passe"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            right={(
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} hitSlop={8}>
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={22} color={ui.muted} />
              </TouchableOpacity>
            )}
          />

          <TouchableOpacity
            style={styles.forgot}
            hitSlop={8}
            onPress={() => Linking.openURL(`mailto:contact@scizz.ci?subject=${encodeURIComponent('Mot de passe oublié')}&body=${encodeURIComponent(`Mon numéro : ${phone}`)}`)}
          >
            <Text style={styles.forgotText}>Mot de passe oublié ?</Text>
          </TouchableOpacity>

          {localError ? <View style={{ marginTop: 18 }}><ErrorBox message={localError} /></View> : null}
        </ScrollView>

        <View style={styles.footer}>
          <Button label="Se connecter" onPress={handleLogin} loading={isLoading} />
          <TextLink prefix="Pas encore de compte ?" label="Créer un compte" onPress={goToSignup} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  subtitle: { marginTop: 8, fontSize: 16 },
  toggle: { flexDirection: 'row', gap: 10, marginTop: 24, marginBottom: 26 },
  forgot: { alignSelf: 'flex-end', marginTop: -4 },
  forgotText: { fontSize: 14, fontWeight: '700', color: ui.primary },
  footer: { paddingHorizontal: 20, paddingBottom: 10 },
});

export default LoginScreen;
