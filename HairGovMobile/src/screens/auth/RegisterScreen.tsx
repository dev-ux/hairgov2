import { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, StatusBar, Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { useAuth } from '../../contexts/AuthContext';
import { ui, type } from '../../theme/ui';
import { Screen, ScreenHeader, Button, TextLink, TextField, ErrorBox } from '../../components/kit';

const CGU_URL = 'https://kobinatech.com/cgu';

const EyeToggle = ({ visible, onPress }: { visible: boolean; onPress: () => void }) => (
  <TouchableOpacity onPress={onPress} hitSlop={8}>
    <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={22} color={ui.muted} />
  </TouchableOpacity>
);

export const RegisterScreen = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { registerClient, isLoading, error: authError, clearError } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [acceptCGU, setAcceptCGU] = useState(false);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (authError) { setLocalError(authError); clearError(); }
  }, [authError, clearError]);

  const handleRegister = async () => {
    if (!fullName || !phone || !password || !confirmPassword) {
      setLocalError('Veuillez remplir tous les champs obligatoires.'); return;
    }
    if (password !== confirmPassword) {
      setLocalError('Les mots de passe ne correspondent pas.'); return;
    }
    if (!acceptCGU) {
      setLocalError('Veuillez accepter les conditions générales d’utilisation.'); return;
    }
    setLocalError('');
    try {
      await registerClient({ full_name: fullName, email: email || undefined, phone, password }, navigation);
    } catch {
      setLocalError('La création du compte a échoué. Veuillez réessayer.');
    }
  };

  const canSubmit = !isLoading && !!fullName && !!phone && !!password && !!confirmPassword && acceptCGU;

  return (
    <Screen edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScreenHeader onBack={() => navigation.goBack()} />

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={type.display}>Créer un compte</Text>
          <Text style={[type.secondary, styles.subtitle]}>Les champs marqués d’un * sont obligatoires.</Text>

          <TextField label="Nom complet *" icon="person-outline" placeholder="Votre nom complet"
            value={fullName} onChangeText={setFullName} autoCapitalize="words" />
          <TextField label="E-mail (facultatif)" icon="mail-outline" placeholder="adresse@mail.com"
            value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          <TextField label="Téléphone *" icon="call-outline" placeholder="+225 07 00 00 00 00"
            value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <TextField label="Mot de passe *" icon="lock-closed-outline" placeholder="8 caractères minimum"
            value={password} onChangeText={setPassword} autoCapitalize="none" secureTextEntry={!showPassword}
            right={<EyeToggle visible={showPassword} onPress={() => setShowPassword(!showPassword)} />} />
          <TextField label="Confirmez le mot de passe *" icon="lock-closed-outline" placeholder="Mot de passe"
            value={confirmPassword} onChangeText={setConfirmPassword} autoCapitalize="none" secureTextEntry={!showConfirm}
            right={<EyeToggle visible={showConfirm} onPress={() => setShowConfirm(!showConfirm)} />} />

          <TouchableOpacity style={styles.cguRow} onPress={() => setAcceptCGU(!acceptCGU)} activeOpacity={0.8}>
            <View style={[styles.checkbox, acceptCGU && styles.checkboxActive]}>
              {acceptCGU && <Ionicons name="checkmark" size={16} color={ui.white} />}
            </View>
            <Text style={styles.cguText}>
              J’accepte les{' '}
              <Text style={styles.cguLink} onPress={() => Linking.openURL(CGU_URL)}>conditions générales d’utilisation</Text>
              {' '}de Scizz.
            </Text>
          </TouchableOpacity>

          {localError ? <View style={{ marginTop: 18 }}><ErrorBox message={localError} /></View> : null}
        </ScrollView>

        <View style={styles.footer}>
          <Button label="Créer mon compte" onPress={handleRegister} loading={isLoading} disabled={!canSubmit && !isLoading} />
          <TextLink prefix="Déjà un compte ?" label="Se connecter" onPress={() => navigation.navigate('Login')} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  subtitle: { marginTop: 8, marginBottom: 26, fontSize: 16 },
  cguRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 4 },
  checkbox: {
    width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: ui.border,
    backgroundColor: ui.surface, justifyContent: 'center', alignItems: 'center', marginTop: 1,
  },
  checkboxActive: { backgroundColor: ui.primary, borderColor: ui.primary },
  cguText: { flex: 1, fontSize: 15, lineHeight: 23, color: ui.muted },
  cguLink: { color: ui.primary, fontWeight: '700', backgroundColor: ui.primarySoft },
  footer: { paddingHorizontal: 20, paddingBottom: 10 },
});

export default RegisterScreen;
