import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, Alert, Linking, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { ui } from '../../theme/ui';
import { useAuth } from '../../contexts/AuthContext';
import { proService, ProUser, toNumber } from '../../services/pro.service';
import { ProfileBanner, missingProfileItems } from './proUi';
import { testNotifications } from '../../services/push';

const CGU_URL = 'https://kobinatech.com/cgu';
const PRIVACY_URL = 'https://kobinatech.com/politique-de-confidentialite';
const SUPPORT_EMAIL = 'contact@scizz.ci';

type Row = { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; danger?: boolean };

const Section = ({ title, rows }: { title: string; rows: Row[] }) => (
  <View style={styles.section}>
    <Text style={styles.sectionTitle}>{title}</Text>
    <View style={styles.sectionCard}>
      {rows.map((r, i) => (
        <TouchableOpacity key={r.label} style={[styles.row, i > 0 && styles.rowBorder]} onPress={r.onPress} activeOpacity={0.7}>
          <Ionicons name={r.icon} size={22} color={r.danger ? ui.danger : ui.ink} />
          <Text style={[styles.rowLabel, r.danger && { color: ui.danger }]}>{r.label}</Text>
          {!r.danger && <Ionicons name="chevron-forward" size={20} color={ui.chevron} />}
        </TouchableOpacity>
      ))}
    </View>
  </View>
);

export default function ProProfileScreen() {
  const navigation = useNavigation<any>();
  const { logout } = useAuth();
  const [user, setUser] = useState<ProUser | null>(null);
  const [ratingCount, setRatingCount] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const runPushTest = async () => {
    if (testingPush) return;
    setTestingPush(true);
    try {
      await testNotifications();
    } finally {
      setTestingPush(false);
    }
  };

  useFocusEffect(useCallback(() => {
    proService.me().then(setUser).catch(() => {});
    proService.ratings(1).then((r) => setRatingCount(r.total)).catch(() => {});
  }, []));

  const profile = user?.hairdresserProfile;
  const rating = toNumber(profile?.average_rating);
  const initials = (user?.full_name || '?').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  const signOut = async () => {
    try { await logout(); } catch { /* on quitte quand même */ }
    await AsyncStorage.multiRemove(['userToken', 'refreshToken', 'userData']).catch(() => {});
    navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] });
  };

  const confirmSignOut = () =>
    Alert.alert('Se déconnecter', 'Voulez-vous vous déconnecter ?', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Se déconnecter', style: 'destructive', onPress: signOut },
    ]);

  const confirmDelete = () =>
    Alert.alert(
      'Supprimer mon compte',
      'Vos informations personnelles seront effacées et vous ne pourrez plus vous connecter. Cette action est définitive.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await proService.deleteAccount();
              await signOut();
            } catch (e: any) {
              Alert.alert('Suppression impossible', e?.message ?? 'Réessayez plus tard.');
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );

  const status = profile?.registration_status === 'approved'
    ? { label: 'Profil validé', color: ui.success, bg: ui.successSoft, icon: 'checkmark-circle' as const }
    : { label: 'En attente de validation', color: ui.warning, bg: ui.warningSoft, icon: 'hourglass-outline' as const };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          {user?.profile_photo ? (
            <Image source={{ uri: user.profile_photo }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Text style={styles.initials}>{initials}</Text>
            </View>
          )}
          <Text style={styles.name}>{user?.full_name ?? ' '}</Text>
          {profile?.profession ? <Text style={styles.profession}>{profile.profession}</Text> : null}
          <View style={styles.metaRow}>
            <Ionicons name="star" size={16} color={ui.star} />
            <Text style={styles.metaText}>
              {rating ? rating.toFixed(1) : '–'} · {ratingCount} avis
            </Text>
          </View>
          {profile && (
            <View style={[styles.status, { backgroundColor: status.bg }]}>
              <Ionicons name={status.icon} size={15} color={status.color} />
              <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
            </View>
          )}
        </View>

        <ProfileBanner
          profile={profile?.registration_status === 'pending' ? undefined : profile}
          missing={missingProfileItems(user)}
          onPress={() => navigation.navigate(user?.profile_photo && user?.email ? 'ProActivity' : 'ProInfo')}
        />

        <Section title="Informations de compte" rows={[
          { icon: 'person-outline', label: 'Informations personnelles', onPress: () => navigation.navigate('ProInfo') },
          { icon: 'pricetags-outline', label: 'Mes prestations et tarifs', onPress: () => navigation.navigate('ProServices') },
          { icon: 'briefcase-outline', label: 'Mon activité', onPress: () => navigation.navigate('ProActivity') },
          { icon: 'wallet-outline', label: 'Ma comptabilité', onPress: () => navigation.navigate('ProAccounting') },
        ]} />

        <Section title="Ma page coiffeur" rows={[
          { icon: 'storefront-outline', label: 'Mon salon', onPress: () => navigation.navigate('ProSalon') },
          { icon: 'time-outline', label: 'Historique des rendez-vous', onPress: () => navigation.navigate('ProHistory', { kind: 'history' }) },
          { icon: 'star-outline', label: 'Mes avis', onPress: () => navigation.navigate('ProHistory', { kind: 'reviews' }) },
        ]} />

        <Section title="Notifications" rows={[
          { icon: 'notifications-outline', label: testingPush ? 'Envoi en cours…' : 'Tester les notifications', onPress: runPushTest },
        ]} />

        <Section title="Aide" rows={[
          { icon: 'chatbubble-ellipses-outline', label: 'Contacter Scizz', onPress: () => Linking.openURL(`mailto:${SUPPORT_EMAIL}`) },
          { icon: 'document-text-outline', label: 'Conditions générales d’utilisation', onPress: () => Linking.openURL(CGU_URL) },
          { icon: 'shield-checkmark-outline', label: 'Politique de confidentialité', onPress: () => Linking.openURL(PRIVACY_URL) },
        ]} />

        <Section title="Compte" rows={[
          { icon: 'log-out-outline', label: 'Se déconnecter', onPress: confirmSignOut },
          { icon: 'trash-outline', label: 'Supprimer mon compte', onPress: confirmDelete, danger: true },
        ]} />

        {deleting && <ActivityIndicator color={ui.primary} style={{ marginTop: 12 }} />}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ui.white },
  content: { padding: 20, paddingBottom: 48 },
  header: { alignItems: 'center', marginBottom: 24 },
  avatar: { width: 96, height: 96, borderRadius: 48 },
  avatarFallback: { backgroundColor: ui.primarySoft, alignItems: 'center', justifyContent: 'center' },
  initials: { fontSize: 32, fontWeight: '800', color: ui.primary },
  name: { fontSize: 24, fontWeight: '800', color: ui.ink, marginTop: 14 },
  profession: { fontSize: 15, color: ui.muted, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  metaText: { fontSize: 14, fontWeight: '600', color: ui.ink },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, marginTop: 12 },
  statusText: { fontSize: 13, fontWeight: '700' },

  section: { marginTop: 10, marginBottom: 14 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: ui.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 },
  sectionCard: { backgroundColor: ui.surface, borderRadius: 20, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 },
  rowBorder: { borderTopWidth: 1, borderTopColor: ui.border },
  rowLabel: { flex: 1, fontSize: 16, fontWeight: '600', color: ui.ink },
});
