// Inscription en plusieurs étapes, commune au client et au coiffeur :
// e-mail -> code reçu par e-mail -> mot de passe -> (activité, coiffeur) -> informations personnelles.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, KeyboardAvoidingView,
  Platform, Switch, Linking, StatusBar, Alert,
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
import { Button, ErrorBox, TextLink } from '../../components/kit';

type Role = 'client' | 'pro';
type StepKey = 'email' | 'code' | 'password' | 'activity' | 'identity';

const STEP_TITLES: Record<StepKey, string> = {
  email: 'Création de votre compte',
  code: 'Vérification de votre e-mail',
  password: 'Création du mot de passe',
  activity: 'Votre activité',
  identity: 'Informations personnelles',
};

const PROFESSIONS = ['Barbier', 'Coiffeur', 'Coiffeuse', 'Tresseuse', 'Spécialiste locks', 'Coloriste'];
const CGU_URL = 'https://kobinatech.com/cgu';
const PRIVACY_URL = 'https://kobinatech.com/politique-de-confidentialite';
const RESEND_SECONDS = 60;
const CODE_LENGTH = 6;

const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const normalizePhone = (raw: string) => {
  const t = raw.replace(/[\s.-]/g, '');
  if (t.startsWith('+')) return t;
  if (t.startsWith('00')) return `+${t.slice(2)}`;
  return `+225${t}`;
};
const maskEmail = (email: string) => {
  const [user, domain] = email.split('@');
  return `${user.slice(0, 1)}${'*'.repeat(Math.max(3, user.length - 1))}@${domain}`;
};
const toIsoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const PASSWORD_RULES = [
  { label: 'Au moins 8 caractères', test: (p: string) => p.length >= 8 },
  { label: 'Au minimum une majuscule et une minuscule', test: (p: string) => /[a-z]/.test(p) && /[A-Z]/.test(p) },
  { label: 'Au moins un chiffre', test: (p: string) => /\d/.test(p) },
];

/* ---------- Petits éléments de formulaire ---------- */

const Label = ({ children }: { children: string }) => <Text style={styles.label}>{children}</Text>;

const Input = (props: React.ComponentProps<typeof TextInput>) => (
  <TextInput placeholderTextColor={ui.placeholder} {...props} style={[styles.input, props.style]} />
);

const PasswordInput = ({ value, onChangeText, visible, onToggle, autoFocus }: {
  value: string; onChangeText: (t: string) => void; visible: boolean; onToggle: () => void; autoFocus?: boolean;
}) => (
  <View style={styles.passwordRow}>
    <Input
      style={{ flex: 1, paddingRight: 60 }}
      placeholder="Mot de passe"
      value={value}
      onChangeText={onChangeText}
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoComplete="new-password"
      textContentType="newPassword"
      autoFocus={autoFocus}
    />
    <TouchableOpacity style={styles.eye} onPress={onToggle} hitSlop={8}>
      <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={26} color={ui.ink} />
    </TouchableOpacity>
  </View>
);

/* ---------- Écran ---------- */

export default function SignupFlow({ role }: { role: Role }) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { login } = useAuth();

  const steps: StepKey[] = role === 'pro'
    ? ['email', 'code', 'password', 'activity', 'identity']
    : ['email', 'code', 'password', 'identity'];
  const [index, setIndex] = useState(0);
  const step = steps[index];

  const [email, setEmail] = useState('');
  const [verificationId, setVerificationId] = useState('');
  const [verifiedEmail, setVerifiedEmail] = useState('');
  const [emailToken, setEmailToken] = useState('');
  const [code, setCode] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [profession, setProfession] = useState('');
  const [address, setAddress] = useState('');
  const [hasSalon, setHasSalon] = useState(false);
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [phone, setPhone] = useState('');
  const [birthDate, setBirthDate] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const codeInput = useRef<React.ComponentRef<typeof TextInput>>(null);

  // Compte à rebours « Renvoyer un code »
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const trimmedEmail = email.trim().toLowerCase();
  const canContinue = useMemo(() => {
    switch (step) {
      case 'email': return isEmail(trimmedEmail);
      case 'code': return code.length === CODE_LENGTH;
      case 'password': return PASSWORD_RULES.every((r) => r.test(password)) && password === confirm;
      case 'activity': return profession.trim().length >= 2 && address.trim().length >= 5;
      case 'identity': return lastName.trim().length > 0 && firstName.trim().length > 0 && phone.replace(/\D/g, '').length >= 8;
    }
  }, [step, trimmedEmail, code, password, confirm, profession, address, lastName, firstName, phone]);

  const goTo = (i: number) => { setError(null); setIndex(i); };

  const goBack = () => {
    if (index > 0) goTo(index - 1);
    else if (navigation.canGoBack()) navigation.goBack();
    // Écran ouvert sans écran précédent (lien, rechargement) : retour à l'accueil
    else navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] });
  };

  const sendCode = async () => {
    const res = await AuthService.sendEmailCode(trimmedEmail);
    setVerificationId(res.verification_id);
    setCode('');
    setResendIn(RESEND_SECONDS);
    if (__DEV__ && res.dev_code) console.log(`[DEV] Code e-mail : ${res.dev_code}`);
  };

  const verify = async (value: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await AuthService.verifyEmailCode(verificationId, value);
      setEmailToken(res.email_token);
      setVerifiedEmail(res.email);
      goTo(index + 1);
    } catch (e: any) {
      setError(e?.message ?? 'Code incorrect.');
      setCode('');
      codeInput.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (resendIn > 0 || busy) return;
    setError(null);
    try {
      await sendCode();
    } catch (e: any) {
      setError(e?.message ?? 'Impossible d’envoyer le code.');
    }
  };

  const createAccount = async () => {
    const fullName = `${firstName.trim()} ${lastName.trim()}`;
    const payload = {
      full_name: fullName,
      phone: normalizePhone(phone),
      email: verifiedEmail,
      email_token: emailToken,
      password,
    };
    if (role === 'pro') {
      await AuthService.registerHairdresser({
        ...payload,
        profession: profession.trim(),
        residential_address: address.trim(),
        has_salon: hasSalon,
        date_of_birth: birthDate ? toIsoDate(birthDate) : undefined,
      });
    } else {
      await AuthService.registerClient(payload);
    }
  };

  const next = async () => {
    if (!canContinue || busy) return;
    setError(null);

    if (step === 'email') {
      // Code déjà envoyé à cette adresse et encore valable : on ne renvoie pas
      if (verificationId && resendIn > 0) {
        goTo(index + 1);
        return;
      }
      setBusy(true);
      try {
        await sendCode();
        goTo(index + 1);
      } catch (e: any) {
        setError(e?.message ?? 'Impossible d’envoyer le code.');
      } finally {
        setBusy(false);
      }
      return;
    }
    if (step === 'code') { verify(code); return; }
    if (step !== 'identity') { goTo(index + 1); return; }

    setBusy(true);
    try {
      await createAccount();
    } catch (e: any) {
      setError(e?.message ?? 'L’inscription a échoué. Réessayez.');
      setBusy(false);
      return;
    }
    try {
      await login(verifiedEmail, password);
      navigation.reset({ index: 0, routes: [{ name: role === 'pro' ? 'BarberHome' : 'Main' }] });
    } catch {
      Alert.alert('Compte créé', 'Votre compte a bien été créé. Connectez-vous pour continuer.');
      navigation.replace('Login', { userType: role === 'pro' ? 'coiffeur' : 'client' });
    } finally {
      setBusy(false);
    }
  };

  const buttonLabel = step === 'identity' ? 'Créer mon compte' : step === 'code' || step === 'password' ? 'Confirmer' : 'Continuer';

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <TouchableOpacity onPress={goBack} hitSlop={12} style={styles.back}>
            <Ionicons name="arrow-back" size={28} color={ui.ink} />
          </TouchableOpacity>
          <View style={styles.titleRow}>
            <Text style={styles.title}>{STEP_TITLES[step]}</Text>
            <Text style={styles.counter}>{index + 1}/{steps.length}</Text>
          </View>
          <View style={styles.progress}>
            {steps.map((s, i) => <View key={s} style={[styles.bar, i <= index && styles.barActive]} />)}
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {step === 'email' && (
            <>
              <Label>Quel est votre e-mail ?</Label>
              <Input
                placeholder="adresse@mail.fr"
                value={email}
                onChangeText={(t) => { setEmail(t); setVerificationId(''); setError(null); }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                autoFocus
                onSubmitEditing={next}
                returnKeyType="next"
              />
              <Text style={styles.hint}>Vous recevrez un code pour confirmer cette adresse.</Text>
            </>
          )}

          {step === 'code' && (
            <View style={styles.codeWrap}>
              <Text style={styles.codeText}>
                Saisissez le code à 6 chiffres envoyé à{'\n'}
                <Text style={{ fontWeight: '700' }}>{maskEmail(trimmedEmail)}</Text>
              </Text>
              <TouchableOpacity activeOpacity={1} onPress={() => codeInput.current?.focus()} style={styles.codeBoxes}>
                {Array.from({ length: CODE_LENGTH }).map((_, i) => {
                  const active = i === code.length;
                  return (
                    <View key={i} style={[styles.codeBox, active && styles.codeBoxActive, !!code[i] && styles.codeBoxFilled]}>
                      <Text style={styles.codeDigit}>{code[i] ?? ''}</Text>
                    </View>
                  );
                })}
              </TouchableOpacity>
              <TextInput
                ref={codeInput}
                value={code}
                onChangeText={(t) => {
                  const digits = t.replace(/\D/g, '').slice(0, CODE_LENGTH);
                  setCode(digits);
                  setError(null);
                  if (digits.length === CODE_LENGTH) verify(digits);
                }}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                maxLength={CODE_LENGTH}
                autoFocus
                style={styles.hiddenInput}
              />
              <Text style={styles.resendQuestion}>Vous n’avez pas reçu de code ?</Text>
              <TouchableOpacity onPress={resend} disabled={resendIn > 0} style={[styles.resend, resendIn > 0 && styles.resendDisabled]}>
                <Text style={[styles.resendText, resendIn > 0 && { color: ui.muted }]}>
                  {resendIn > 0 ? `Renvoyer un code (${resendIn} s)` : 'Renvoyer un code'}
                </Text>
              </TouchableOpacity>
              <Text style={styles.spam}>Pensez à vérifier vos courriers indésirables.</Text>
            </View>
          )}

          {step === 'password' && (
            <>
              <Label>Mot de passe</Label>
              <PasswordInput value={password} onChangeText={setPassword} visible={showPassword} onToggle={() => setShowPassword(!showPassword)} autoFocus />
              <View style={styles.rules}>
                {PASSWORD_RULES.map((r) => {
                  const ok = r.test(password);
                  return (
                    <View key={r.label} style={styles.rule}>
                      <Ionicons name={ok ? 'checkmark-circle' : 'alert-circle-outline'} size={22} color={ok ? ui.success : ui.muted} />
                      <Text style={[styles.ruleText, ok && { color: ui.success }]}>{r.label}</Text>
                    </View>
                  );
                })}
              </View>
              <Label>Confirmer le mot de passe</Label>
              <PasswordInput value={confirm} onChangeText={setConfirm} visible={showConfirm} onToggle={() => setShowConfirm(!showConfirm)} />
              {confirm.length > 0 && confirm !== password ? (
                <Text style={[styles.hint, { color: ui.danger }]}>Les mots de passe ne correspondent pas.</Text>
              ) : null}
            </>
          )}

          {step === 'activity' && (
            <>
              <Label>Quel est votre métier ?</Label>
              <View style={styles.chips}>
                {PROFESSIONS.map((p) => (
                  <TouchableOpacity key={p} style={[styles.chip, profession === p && styles.chipActive]} onPress={() => setProfession(p)}>
                    <Text style={[styles.chipText, profession === p && styles.chipTextActive]}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Label>Où exercez-vous ?</Label>
              <Input placeholder="Quartier, commune (ex. Riviera 2, Cocody)" value={address} onChangeText={setAddress} />
              <View style={[styles.switchCard, { marginTop: 24 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>J’ai un salon</Text>
                  <Text style={styles.switchHint}>Vous pourrez l’ajouter depuis votre profil.</Text>
                </View>
                <Switch value={hasSalon} onValueChange={setHasSalon} trackColor={{ true: ui.primary, false: ui.track }} />
              </View>
            </>
          )}

          {step === 'identity' && (
            <>
              <Label>Nom*</Label>
              <Input placeholder="Nom" value={lastName} onChangeText={setLastName} autoComplete="family-name" textContentType="familyName" autoFocus />
              <View style={{ height: 22 }} />
              <Label>Prénom*</Label>
              <Input placeholder="Prénom" value={firstName} onChangeText={setFirstName} autoComplete="given-name" textContentType="givenName" />
              <View style={{ height: 22 }} />
              <Label>Numéro de téléphone*</Label>
              <Input placeholder="07 00 00 00 00" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
              <Text style={styles.hint}>Indicatif +225 ajouté automatiquement.</Text>
              {role === 'pro' && (
                <>
                  <View style={{ height: 22 }} />
                  <Label>Date de naissance (facultatif)</Label>
                  <TouchableOpacity style={[styles.input, styles.dateInput]} onPress={() => setShowDatePicker(!showDatePicker)}>
                    <Text style={{ fontSize: 18, color: birthDate ? ui.ink : ui.placeholder }}>
                      {birthDate ? birthDate.toLocaleDateString('fr-FR') : 'JJ/MM/AAAA'}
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
                </>
              )}
            </>
          )}

          {error ? <View style={{ marginTop: 24 }}><ErrorBox message={error} /></View> : null}
        </ScrollView>

        <View style={styles.footer}>
          {step === 'email' && (
            <Text style={styles.legal}>
              En créant un compte, j’accepte les{' '}
              <Text style={styles.legalLink} onPress={() => Linking.openURL(CGU_URL)}>Conditions générales d’utilisation</Text>
              {' '}de Scizz et je reconnais avoir pris connaissance de la{' '}
              <Text style={styles.legalLink} onPress={() => Linking.openURL(PRIVACY_URL)}>Politique de confidentialité</Text>.
            </Text>
          )}
          <Button label={buttonLabel} onPress={next} disabled={!canContinue} loading={busy} />
          {step === 'email' && (
            <TextLink
              prefix="Déjà un compte ?"
              label="Se connecter"
              onPress={() => navigation.navigate('Login', { userType: role === 'pro' ? 'coiffeur' : 'client' })}
            />
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ui.white },
  header: { paddingHorizontal: 20 },
  back: { paddingVertical: 8, alignSelf: 'flex-start', marginTop: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18 },
  title: { flex: 1, fontSize: 26, fontWeight: '700', color: ui.ink, letterSpacing: -0.3 },
  counter: { fontSize: 18, fontWeight: '500', color: ui.ink, marginLeft: 12 },
  progress: { flexDirection: 'row', gap: 12, marginTop: 18 },
  bar: { flex: 1, height: 7, borderRadius: 4, backgroundColor: ui.surface },
  barActive: { backgroundColor: ui.primary },

  body: { paddingHorizontal: 20, paddingTop: 40, paddingBottom: 24 },
  label: { fontSize: 18, fontWeight: '500', color: ui.ink, marginBottom: 12 },
  input: { height: 60, borderRadius: 30, backgroundColor: ui.surface, paddingHorizontal: 24, fontSize: 18, color: ui.ink },
  hint: { fontSize: 16, color: ui.muted, marginTop: 14, lineHeight: 22 },
  passwordRow: { flexDirection: 'row', alignItems: 'center' },
  eye: { position: 'absolute', right: 22 },
  dateInput: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },

  rules: { marginTop: 16, marginBottom: 28, gap: 12 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ruleText: { fontSize: 16, color: ui.muted, flex: 1 },

  codeWrap: { alignItems: 'center', paddingTop: 40 },
  codeText: { fontSize: 18, lineHeight: 26, color: ui.ink, textAlign: 'center' },
  codeBoxes: { flexDirection: 'row', gap: 10, marginTop: 32 },
  codeBox: { width: 48, height: 58, borderRadius: 12, backgroundColor: ui.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  codeBoxActive: { borderColor: ui.primary },
  codeBoxFilled: { backgroundColor: ui.primarySoft },
  codeDigit: { fontSize: 24, fontWeight: '700', color: ui.ink },
  hiddenInput: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  resendQuestion: { fontSize: 16, color: ui.muted, marginTop: 28 },
  resend: { marginTop: 10, backgroundColor: ui.primarySoft, paddingHorizontal: 10, paddingVertical: 4, transform: [{ rotate: '-1.5deg' }] },
  resendDisabled: { backgroundColor: ui.surface },
  resendText: { fontSize: 17, fontWeight: '600', color: ui.primary },
  spam: { fontSize: 14, color: ui.muted, marginTop: 18 },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 28 },
  chip: { paddingHorizontal: 18, height: 44, borderRadius: 22, backgroundColor: ui.surface, justifyContent: 'center' },
  chipActive: { backgroundColor: ui.primary },
  chipText: { fontSize: 15, fontWeight: '600', color: ui.ink },
  chipTextActive: { color: ui.white },
  switchCard: { flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: ui.surface, borderRadius: 20, padding: 20 },
  switchTitle: { fontSize: 17, fontWeight: '500', color: ui.ink },
  switchHint: { fontSize: 14, color: ui.muted, marginTop: 4 },

  footer: { paddingHorizontal: 20, paddingBottom: 10 },
  legal: { fontSize: 16, lineHeight: 26, color: ui.muted, marginBottom: 22 },
  legalLink: { color: ui.primary, fontWeight: '600', backgroundColor: ui.primarySoft },
});
