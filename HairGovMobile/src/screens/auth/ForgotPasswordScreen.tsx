// Mot de passe oublié : identifiant -> code reçu par e-mail -> nouveau mot de passe.
// Même présentation que l'inscription (SignupFlow).
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, KeyboardAvoidingView, Platform, StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { AuthService } from '../../services/auth.service';
import { ui } from '../../theme/ui';
import { Button, ErrorBox } from '../../components/kit';

type StepKey = 'identifier' | 'code' | 'password' | 'done';
const STEPS: StepKey[] = ['identifier', 'code', 'password'];
const STEP_TITLES: Record<StepKey, string> = {
  identifier: 'Mot de passe oublié',
  code: 'Vérification',
  password: 'Nouveau mot de passe',
  done: 'Mot de passe modifié',
};

const RESEND_SECONDS = 60;
const CODE_LENGTH = 6;

const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const PASSWORD_RULES = [
  { label: 'Au moins 8 caractères', test: (p: string) => p.length >= 8 },
  { label: 'Au minimum une majuscule et une minuscule', test: (p: string) => /[a-z]/.test(p) && /[A-Z]/.test(p) },
  { label: 'Au moins un chiffre', test: (p: string) => /\d/.test(p) },
];

const PasswordInput = ({ value, onChangeText, visible, onToggle, autoFocus, placeholder }: {
  value: string; onChangeText: (t: string) => void; visible: boolean; onToggle: () => void; autoFocus?: boolean; placeholder: string;
}) => (
  <View style={styles.passwordRow}>
    <TextInput
      style={[styles.input, { flex: 1, paddingRight: 60 }]}
      placeholder={placeholder}
      placeholderTextColor={ui.placeholder}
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

export default function ForgotPasswordScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'ForgotPassword'>>();

  const [step, setStep] = useState<StepKey>('identifier');
  const [identifier, setIdentifier] = useState(route.params?.identifier ?? '');
  const [resetId, setResetId] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [code, setCode] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const codeInput = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const trimmed = identifier.trim();
  const index = STEPS.indexOf(step);

  const canContinue = useMemo(() => {
    switch (step) {
      case 'identifier': return isEmail(trimmed) || trimmed.replace(/\D/g, '').length >= 8;
      case 'code': return code.length === CODE_LENGTH;
      case 'password': return PASSWORD_RULES.every((r) => r.test(password)) && password === confirm;
      default: return true;
    }
  }, [step, trimmed, code, password, confirm]);

  const goTo = (s: StepKey) => { setError(null); setStep(s); };

  const goBack = () => {
    if (step === 'code') goTo('identifier');
    else if (step === 'password') goTo('code');
    else if (navigation.canGoBack()) navigation.goBack();
    else navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
  };

  const sendCode = async () => {
    const res = await AuthService.requestPasswordReset(trimmed);
    setResetId(res.reset_id);
    setCode('');
    setResendIn(RESEND_SECONDS);
    if (__DEV__ && res.dev_code) console.log(`[DEV] Code de réinitialisation : ${res.dev_code}`);
  };

  const verify = async (value: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await AuthService.verifyPasswordResetCode(resetId, value);
      setResetToken(res.reset_token);
      goTo('password');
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

  const next = async () => {
    if (!canContinue || busy) return;
    setError(null);

    if (step === 'identifier') {
      if (resetId && resendIn > 0) { goTo('code'); return; }
      setBusy(true);
      try {
        await sendCode();
        goTo('code');
      } catch (e: any) {
        setError(e?.message ?? 'Impossible d’envoyer le code.');
      } finally {
        setBusy(false);
      }
      return;
    }
    if (step === 'code') { verify(code); return; }
    if (step === 'password') {
      setBusy(true);
      try {
        await AuthService.resetPassword(resetToken, password);
        goTo('done');
      } catch (e: any) {
        setError(e?.message ?? 'Impossible de modifier le mot de passe.');
      } finally {
        setBusy(false);
      }
      return;
    }
    navigation.reset({ index: 0, routes: [{ name: 'Welcome' }, { name: 'Login' }] });
  };

  const buttonLabel =
    step === 'identifier' ? 'Recevoir un code'
      : step === 'code' ? 'Confirmer'
        : step === 'password' ? 'Enregistrer'
          : 'Se connecter';

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          {step !== 'done' && (
            <TouchableOpacity onPress={goBack} hitSlop={12} style={styles.back}>
              <Ionicons name="arrow-back" size={28} color={ui.ink} />
            </TouchableOpacity>
          )}
          <View style={styles.titleRow}>
            <Text style={styles.title}>{STEP_TITLES[step]}</Text>
            {step !== 'done' && <Text style={styles.counter}>{index + 1}/{STEPS.length}</Text>}
          </View>
          {step !== 'done' && (
            <View style={styles.progress}>
              {STEPS.map((s, i) => <View key={s} style={[styles.bar, i <= index && styles.barActive]} />)}
            </View>
          )}
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {step === 'identifier' && (
            <>
              <Text style={styles.label}>Adresse e-mail ou téléphone</Text>
              <TextInput
                style={styles.input}
                placeholder="adresse@mail.fr"
                placeholderTextColor={ui.placeholder}
                value={identifier}
                onChangeText={(t) => { setIdentifier(t); setResetId(''); setError(null); }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username"
                textContentType="username"
                autoFocus={!identifier}
                onSubmitEditing={next}
                returnKeyType="next"
              />
              <Text style={styles.hint}>
                Nous vous enverrons un code à l’adresse e-mail de votre compte pour choisir un nouveau mot de passe.
              </Text>
            </>
          )}

          {step === 'code' && (
            <View style={styles.codeWrap}>
              <Text style={styles.codeText}>
                Si un compte correspond à{'\n'}
                <Text style={{ fontWeight: '700' }}>{trimmed}</Text>
                {'\n'}vous allez recevoir un code à 6 chiffres par e-mail.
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
              <Text style={styles.label}>Nouveau mot de passe</Text>
              <PasswordInput
                placeholder="Nouveau mot de passe"
                value={password}
                onChangeText={setPassword}
                visible={showPassword}
                onToggle={() => setShowPassword(!showPassword)}
                autoFocus
              />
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
              <Text style={styles.label}>Confirmer le mot de passe</Text>
              <PasswordInput
                placeholder="Confirmer le mot de passe"
                value={confirm}
                onChangeText={setConfirm}
                visible={showConfirm}
                onToggle={() => setShowConfirm(!showConfirm)}
              />
              {confirm.length > 0 && confirm !== password ? (
                <Text style={[styles.hint, { color: ui.danger }]}>Les mots de passe ne correspondent pas.</Text>
              ) : null}
            </>
          )}

          {step === 'done' && (
            <View style={styles.done}>
              <View style={styles.doneIcon}>
                <Ionicons name="checkmark" size={44} color={ui.success} />
              </View>
              <Text style={styles.doneText}>
                Votre mot de passe a bien été modifié. Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.
              </Text>
            </View>
          )}

          {error ? <View style={{ marginTop: 24 }}><ErrorBox message={error} /></View> : null}
        </ScrollView>

        <View style={styles.footer}>
          <Button label={buttonLabel} onPress={next} disabled={!canContinue} loading={busy} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ui.white },
  header: { paddingHorizontal: 20, minHeight: 44 },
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

  rules: { marginTop: 16, marginBottom: 28, gap: 12 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ruleText: { fontSize: 16, color: ui.muted, flex: 1 },

  codeWrap: { alignItems: 'center', paddingTop: 24 },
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

  done: { alignItems: 'center', paddingTop: 24, gap: 24 },
  doneIcon: { width: 88, height: 88, borderRadius: 44, backgroundColor: ui.successSoft, alignItems: 'center', justifyContent: 'center' },
  doneText: { fontSize: 18, lineHeight: 26, color: ui.ink, textAlign: 'center' },

  footer: { paddingHorizontal: 20, paddingBottom: 10 },
});
