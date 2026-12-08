import { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, KeyboardAvoidingView,
  Platform, Switch, ActivityIndicator, Linking, StatusBar, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { useAuth } from '../../contexts/AuthContext';
import { AuthService } from '../../services/auth.service';
import { ui } from '../../theme/ui';

const STEPS = ['Création de votre compte', 'Sécurisez votre compte', 'Votre activité', 'Informations personnelles'];
const PROFESSIONS = ['Barbier', 'Coiffeur', 'Coiffeuse', 'Tresseuse', 'Spécialiste locks', 'Coloriste'];
const CGU_URL = 'https://kobinatech.com/cgu';
const PRIVACY_URL = 'https://kobinatech.com/politique-de-confidentialite';

// Numéro saisi localement (07 00 00 00 00) ou au format international -> +2250700000000
const normalizePhone = (raw: string) => {
  const trimmed = raw.replace(/[\s.-]/g, '');
  if (trimmed.startsWith('+')) return trimmed;
  if (trimmed.startsWith('00')) return `+${trimmed.slice(2)}`;
  return `+225${trimmed}`;
};

const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const strongPassword = (s: string) => s.length >= 8 && /[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s);

const Field = (props: React.ComponentProps<typeof TextInput> & { label: string; hint?: string }) => {
  const { label, hint, style, ...input } = props;
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor={ui.placeholder} style={[styles.input, style]} {...input} />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
};

export default function ProRegisterScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { login } = useAuth();

  const [step, setStep] = useState(0);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [profession, setProfession] = useState('');
  const [address, setAddress] = useState('');
  const [hasSalon, setHasSalon] = useState(false);
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [birthDate, setBirthDate] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const phoneDigits = phone.replace(/\D/g, '');
  const canContinue = useMemo(() => {
    switch (step) {
      case 0: return phoneDigits.length >= 8 && (email.trim() === '' || isEmail(email.trim()));
      case 1: return strongPassword(password) && password === confirm;
      case 2: return profession.trim().length >= 2 && address.trim().length >= 5;
      case 3: return lastName.trim().length >= 1 && firstName.trim().length >= 1;
      default: return false;
    }
  }, [step, phoneDigits, email, password, confirm, profession, address, lastName, firstName]);

  const goBack = () => {
    setError(null);
    if (step === 0) navigation.goBack();
    else setStep(step - 1);
  };

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    const normalizedPhone = normalizePhone(phone);
    try {
      await AuthService.registerHairdresser({
        full_name: `${firstName.trim()} ${lastName.trim()}`,
        phone: normalizedPhone,
        email: email.trim() || undefined,
        password,
        profession: profession.trim(),
        residential_address: address.trim(),
        has_salon: hasSalon,
        date_of_birth: birthDate
          ? `${birthDate.getFullYear()}-${String(birthDate.getMonth() + 1).padStart(2, '0')}-${String(birthDate.getDate()).padStart(2, '0')}`
          : undefined,
      });
    } catch (e: any) {
      setError(e?.message || 'Une erreur est survenue.');
      setSubmitting(false);
      return;
    }
    // Compte créé : connexion pour récupérer un jeton et le profil complet
    try {
      await login(normalizedPhone, password);
      navigation.reset({ index: 0, routes: [{ name: 'BarberHome' }] });
    } catch (e: any) {
      Alert.alert('Compte créé', `Votre compte a bien été créé, mais la connexion a échoué : ${e?.message ?? 'réessayez'}.`);
      navigation.replace('Login', { userType: 'coiffeur' });
    } finally {
      setSubmitting(false);
    }
  };

  const next = () => {
    if (!canContinue || submitting) return;
    if (step < STEPS.length - 1) setStep(step + 1);
    else submit();
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <TouchableOpacity onPress={goBack} hitSlop={12} style={styles.back}>
            <Ionicons name="arrow-back" size={28} color={ui.ink} />
          </TouchableOpacity>
          <View style={styles.titleRow}>
            <Text style={styles.title}>{STEPS[step]}</Text>
            <Text style={styles.counter}>{step + 1}/{STEPS.length}</Text>
          </View>
          <View style={styles.progress}>
            {STEPS.map((s, i) => (
              <View key={s} style={[styles.progressBar, i <= step && styles.progressBarActive]} />
            ))}
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {step === 0 && (
            <>
              <Field
                label="Quel est votre numéro de téléphone ?"
                placeholder="07 00 00 00 00"
                keyboardType="phone-pad"
                value={phone}
                onChangeText={setPhone}
                hint="Il vous servira à vous connecter. Indicatif +225 ajouté automatiquement."
                autoFocus
              />
              <Field
                label="Votre e-mail (facultatif)"
                placeholder="adresse@mail.com"
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
              />
            </>
          )}

          {step === 1 && (
            <>
              <View style={styles.field}>
                <Text style={styles.label}>Choisissez un mot de passe</Text>
                <View style={styles.passwordRow}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="Mot de passe"
                    placeholderTextColor={ui.placeholder}
                    secureTextEntry={!showPassword}
                    value={password}
                    onChangeText={setPassword}
                    autoCapitalize="none"
                    autoFocus
                  />
                  <TouchableOpacity style={styles.eye} onPress={() => setShowPassword(!showPassword)}>
                    <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={22} color={ui.muted} />
                  </TouchableOpacity>
                </View>
                <Text style={[styles.hint, strongPassword(password) && { color: ui.success }]}>
                  Au moins 8 caractères, avec une majuscule, une minuscule et un chiffre.
                </Text>
              </View>
              <Field
                label="Confirmez le mot de passe"
                placeholder="Mot de passe"
                secureTextEntry={!showPassword}
                value={confirm}
                onChangeText={setConfirm}
                autoCapitalize="none"
                hint={confirm && confirm !== password ? 'Les mots de passe ne correspondent pas.' : undefined}
              />
            </>
          )}

          {step === 2 && (
            <>
              <Text style={styles.label}>Quel est votre métier ?</Text>
              <View style={styles.chips}>
                {PROFESSIONS.map((p) => (
                  <TouchableOpacity
                    key={p}
                    style={[styles.chip, profession === p && styles.chipActive]}
                    onPress={() => setProfession(p)}
                  >
                    <Text style={[styles.chipText, profession === p && styles.chipTextActive]}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Field
                label="Où exercez-vous ?"
                placeholder="Quartier, commune (ex. Riviera 2, Cocody)"
                value={address}
                onChangeText={setAddress}
              />
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>J’ai un salon</Text>
                  <Text style={styles.hint}>Vous pourrez ajouter votre salon depuis votre profil.</Text>
                </View>
                <Switch value={hasSalon} onValueChange={setHasSalon} trackColor={{ true: ui.primary, false: ui.track }} />
              </View>
            </>
          )}

          {step === 3 && (
            <>
              <Field label="Nom" placeholder="Nom" value={lastName} onChangeText={setLastName} autoFocus />
              <Field label="Prénom" placeholder="Prénom" value={firstName} onChangeText={setFirstName} />
              <View style={styles.field}>
                <Text style={styles.label}>Date de naissance (facultatif)</Text>
                <TouchableOpacity style={[styles.input, styles.dateInput]} onPress={() => setShowDatePicker(!showDatePicker)}>
                  <Text style={{ fontSize: 17, color: birthDate ? ui.ink : ui.placeholder }}>
                    {birthDate ? birthDate.toLocaleDateString('fr-FR') : 'Date de naissance'}
                  </Text>
                  <Ionicons name="calendar-outline" size={22} color={ui.ink} />
                </TouchableOpacity>
                {showDatePicker && (
                  <DateTimePicker
                    value={birthDate ?? new Date(1995, 0, 1)}
                    mode="date"
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    maximumDate={new Date()}
                    locale="fr-FR"
                    onChange={(_, d) => {
                      if (Platform.OS !== 'ios') setShowDatePicker(false);
                      if (d) setBirthDate(d);
                    }}
                  />
                )}
              </View>
              <Text style={styles.legal}>
                En créant un compte, j’accepte les{' '}
                <Text style={styles.legalLink} onPress={() => Linking.openURL(CGU_URL)}>Conditions générales d’utilisation</Text>
                {' '}de Scizz et je reconnais avoir pris connaissance de la{' '}
                <Text style={styles.legalLink} onPress={() => Linking.openURL(PRIVACY_URL)}>Politique de confidentialité</Text>.
              </Text>
            </>
          )}

          {error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={20} color={ui.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.button, (!canContinue || submitting) && styles.buttonDisabled]}
            onPress={next}
            disabled={!canContinue || submitting}
            activeOpacity={0.85}
          >
            {submitting ? (
              <ActivityIndicator color={ui.white} />
            ) : (
              <Text style={[styles.buttonText, !canContinue && styles.buttonTextDisabled]}>
                {step === STEPS.length - 1 ? 'Créer mon compte' : 'Continuer'}
              </Text>
            )}
          </TouchableOpacity>
          {step === 0 && (
            <TouchableOpacity style={styles.loginRow} onPress={() => navigation.navigate('Login', { userType: 'coiffeur' })}>
              <Text style={styles.loginText}>Déjà un compte ? </Text>
              <View style={styles.highlight}><Text style={styles.loginLink}>Se connecter</Text></View>
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ui.white },
  header: { paddingHorizontal: 20 },
  back: { paddingVertical: 8, alignSelf: 'flex-start' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  title: { flex: 1, fontSize: 26, fontWeight: '800', color: ui.ink, letterSpacing: -0.3 },
  counter: { fontSize: 17, fontWeight: '600', color: ui.ink, marginLeft: 12 },
  progress: { flexDirection: 'row', gap: 10, marginTop: 16 },
  progressBar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: ui.border },
  progressBarActive: { backgroundColor: ui.primary },

  body: { paddingHorizontal: 20, paddingTop: 30, paddingBottom: 24 },
  field: { marginBottom: 22 },
  label: { fontSize: 17, fontWeight: '600', color: ui.ink, marginBottom: 10 },
  input: { height: 56, borderRadius: 28, backgroundColor: ui.surface, paddingHorizontal: 22, fontSize: 17, color: ui.ink },
  hint: { fontSize: 14, color: ui.muted, marginTop: 8, lineHeight: 20 },
  passwordRow: { flexDirection: 'row', alignItems: 'center' },
  eye: { position: 'absolute', right: 18 },
  dateInput: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 26 },
  chip: { paddingHorizontal: 18, height: 44, borderRadius: 22, backgroundColor: ui.surface, justifyContent: 'center' },
  chipActive: { backgroundColor: ui.primary },
  chipText: { fontSize: 15, fontWeight: '600', color: ui.ink },
  chipTextActive: { color: ui.white },

  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: ui.surface, borderRadius: 20, padding: 18 },
  switchTitle: { fontSize: 16, fontWeight: '700', color: ui.ink },

  legal: { fontSize: 15, lineHeight: 23, color: ui.muted, marginTop: 8 },
  legalLink: { color: ui.primary, fontWeight: '700', backgroundColor: ui.primarySoft },

  errorBox: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: ui.dangerSoft, padding: 14, borderRadius: 16, marginTop: 8 },
  errorText: { flex: 1, color: ui.danger, fontSize: 14 },

  footer: { paddingHorizontal: 20, paddingBottom: 10 },
  button: { height: 58, borderRadius: 29, backgroundColor: ui.primary, alignItems: 'center', justifyContent: 'center' },
  buttonDisabled: { backgroundColor: ui.disabled },
  buttonText: { color: ui.white, fontSize: 17, fontWeight: '700' },
  buttonTextDisabled: { color: ui.disabledText },
  loginRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  loginText: { fontSize: 15, color: ui.ink },
  highlight: { backgroundColor: ui.primarySoft, paddingHorizontal: 6, paddingVertical: 2, transform: [{ rotate: '-1deg' }] },
  loginLink: { fontSize: 15, fontWeight: '700', color: ui.primary },
});
