import { useState, useEffect, useRef, ComponentRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, Alert, StatusBar,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { ui, radius, type } from '../../theme/ui';
import { Screen, ScreenHeader, Button, ErrorBox } from '../../components/kit';

type VerifyOtpRouteProp = RouteProp<RootStackParamList, 'VerifyOtp'>;

const CODE_LENGTH = 6;

// Formate le numéro pour l’affichage : +225 07 74 79 94 26
const formatPhoneNumber = (phone: string) => {
  if (!phone) return '';
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.length > 0) {
    if (phone.startsWith('+')) {
      const countryCode = cleaned.substring(0, 3);
      const rest = cleaned.substring(3);
      return `+${countryCode} ${rest.substring(0, 2)} ${rest.substring(2, 4)} ${rest.substring(4, 6)} ${rest.substring(6, 8)} ${rest.substring(8)}`.trim();
    }
    return cleaned.replace(/(\d{2})(?=(\d{2})+(?!\d))/g, '$1 ');
  }
  return phone;
};

export const VerifyOtpScreen = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<VerifyOtpRouteProp>();

  const [otp, setOtp] = useState<string[]>(Array(CODE_LENGTH).fill(''));
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendDisabled, setResendDisabled] = useState(false);
  const [countdown, setCountdown] = useState(30);
  const inputRefs = useRef<Array<ComponentRef<typeof TextInput> | null>>([]);

  const { email, phone } = route.params;

  // Compte à rebours avant de pouvoir renvoyer le code
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (resendDisabled && countdown > 0) {
      timer = setTimeout(() => setCountdown(countdown - 1), 1000);
    } else if (countdown === 0) {
      setResendDisabled(false);
    }
    return () => clearTimeout(timer);
  }, [countdown, resendDisabled]);

  const handleVerifyOtp = async (code: string = otp.join('')) => {
    if (code.length !== CODE_LENGTH) {
      setError('Veuillez saisir le code à 6 chiffres.');
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      // TODO : appeler l’API de vérification (POST /auth/verify-phone). Vérification simulée pour l’instant.
      await new Promise((resolve) => setTimeout(resolve, 1000));
      Alert.alert('Compte vérifié', 'Votre compte a bien été vérifié.', [
        { text: 'OK', onPress: () => navigation.navigate('Login') },
      ]);
    } catch {
      setError('Code invalide. Veuillez réessayer.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    try {
      setResendDisabled(true);
      setCountdown(30);
      setError('');
      // TODO : appeler l’API de renvoi (POST /auth/resend-otp). Renvoi simulé pour l’instant.
      await new Promise((resolve) => setTimeout(resolve, 1000));
      Alert.alert('Code renvoyé', 'Un nouveau code vous a été envoyé par SMS.');
    } catch {
      setError('Le code n’a pas pu être renvoyé. Veuillez réessayer.');
    }
  };

  const handleOtpChange = (value: string, index: number) => {
    if (isNaN(Number(value))) return;
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    if (value && index < CODE_LENGTH - 1) inputRefs.current[index + 1]?.focus();
    // Dernier chiffre saisi : vérification automatique
    if (value && index === CODE_LENGTH - 1) handleVerifyOtp(newOtp.join(''));
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScreenHeader onBack={() => navigation.goBack()} />

        <View style={styles.body}>
          <Text style={type.display}>Vérification</Text>
          <Text style={[type.body, styles.subtitle]}>
            Saisissez le code à 6 chiffres envoyé au{' '}
            <Text style={styles.target}>{phone ? formatPhoneNumber(phone) : email}</Text>.
          </Text>

          <View style={styles.otpRow}>
            {otp.map((digit, index) => (
              <TextInput
                key={index}
                ref={(ref) => { inputRefs.current[index] = ref; }}
                style={[styles.otpInput, digit ? styles.otpInputFilled : null]}
                value={digit}
                onChangeText={(value) => handleOtpChange(value, index)}
                onKeyPress={(e) => handleKeyPress(e, index)}
                keyboardType="number-pad"
                maxLength={1}
                selectTextOnFocus
                autoFocus={index === 0}
              />
            ))}
          </View>

          {error ? <ErrorBox message={error} /> : null}

          <View style={styles.resendRow}>
            <Text style={styles.resendText}>Vous n’avez pas reçu de code ? </Text>
            <TouchableOpacity onPress={handleResendOtp} disabled={resendDisabled} hitSlop={8}>
              <Text style={[styles.resendLink, resendDisabled && styles.resendLinkDisabled]}>
                {resendDisabled ? `Renvoyer (${countdown} s)` : 'Renvoyer'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.footer}>
          <Button label="Vérifier" onPress={() => handleVerifyOtp()} loading={isLoading} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  body: { flex: 1, paddingHorizontal: 20, paddingTop: 8 },
  subtitle: { marginTop: 10, color: ui.muted },
  target: { color: ui.ink, fontWeight: '700' },
  otpRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 32, marginBottom: 24 },
  otpInput: {
    flex: 1,
    height: 60,
    borderRadius: radius.md,
    backgroundColor: ui.surface,
    borderWidth: 1,
    borderColor: ui.surface,
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '800',
    color: ui.ink,
  },
  otpInputFilled: { borderColor: ui.primary, backgroundColor: ui.primarySoft },
  resendRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 20 },
  resendText: { fontSize: 15, color: ui.ink },
  resendLink: { fontSize: 15, fontWeight: '700', color: ui.primary },
  resendLinkDisabled: { color: ui.muted },
  footer: { paddingHorizontal: 20, paddingBottom: 10 },
});

export default VerifyOtpScreen;
