import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, NavigationProp } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/AppNavigator';
import { ui, type } from '../theme/ui';
import { Screen, ScreenHeader, Button, Card, SectionTitle, EmptyState, Badge } from '../components/kit';

type PaymentsScreenNavigationProp = NavigationProp<RootStackParamList, 'Payments'>;

type Payment = {
  id: string;
  date: string;
  amount: string;
  status: 'payé' | 'en attente' | 'échoué';
  service: string;
  method: string;
};

const STATUS: Record<Payment['status'], { label: string; tone: 'success' | 'warning' | 'danger' }> = {
  'payé': { label: 'Payé', tone: 'success' },
  'en attente': { label: 'En attente', tone: 'warning' },
  'échoué': { label: 'Échoué', tone: 'danger' },
};

export const PaymentsScreen = () => {
  // TODO: données factices, aucun endpoint de paiement n’existe encore côté API
  const payments: Payment[] = [
    {
      id: '1',
      date: '05 Nov 2023',
      amount: '35,00 €',
      status: 'payé',
      service: 'Coupe homme',
      method: 'Carte bancaire'
    },
    {
      id: '2',
      date: '01 Nov 2023',
      amount: '65,00 €',
      status: 'payé',
      service: 'Coloration + Soin',
      method: 'PayPal'
    },
  ];

  const navigation = useNavigation<PaymentsScreenNavigationProp>();

  const renderItem = ({ item }: { item: Payment }) => (
    <Card style={styles.paymentCard}>
      <View style={styles.paymentHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.amount}>{item.amount}</Text>
          <Text style={type.secondary}>{item.service}</Text>
        </View>
        <Badge label={STATUS[item.status].label} tone={STATUS[item.status].tone} />
      </View>

      <View style={styles.paymentDetails}>
        <View style={styles.detailRow}>
          <Ionicons name="calendar-outline" size={16} color={ui.muted} />
          <Text style={styles.detailText}>{item.date}</Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="card-outline" size={16} color={ui.muted} />
          <Text style={styles.detailText}>{item.method}</Text>
        </View>
      </View>

      <TouchableOpacity style={styles.receiptButton} hitSlop={8}>
        <Ionicons name="receipt-outline" size={18} color={ui.primary} />
        <Text style={styles.receiptButtonText}>Voir le reçu</Text>
      </TouchableOpacity>
    </Card>
  );

  const ListHeader = (
    <>
      <Card style={styles.balanceCard}>
        <Text style={type.secondary}>Solde disponible</Text>
        <Text style={styles.balanceAmount}>120,50 €</Text>
        <View style={styles.balanceActions}>
          <Button label="Ajouter des fonds" icon="add" small style={{ flex: 1 }} />
          <Button label="Retirer" icon="arrow-up" variant="ghost" small style={{ flex: 1 }} />
        </View>
      </Card>
      <SectionTitle title="Historique des transactions" />
    </>
  );

  return (
    <Screen>
      <ScreenHeader title="Paiements" onBack={() => navigation.goBack()} />
      <FlatList
        data={payments}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={<EmptyState icon="card-outline" title="Aucun paiement récent" />}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />
    </Screen>
  );
};

const styles = StyleSheet.create({
  listContent: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 40 },
  balanceCard: { padding: 20 },
  balanceAmount: { ...type.display, marginTop: 4, marginBottom: 18 },
  balanceActions: { flexDirection: 'row', gap: 10 },
  paymentCard: { marginBottom: 12 },
  paymentHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 },
  amount: { fontSize: 18, fontWeight: '800', color: ui.ink, marginBottom: 2 },
  paymentDetails: { borderTopWidth: 1, borderTopColor: ui.border, paddingTop: 12, marginBottom: 8, gap: 8 },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detailText: { fontSize: 14, color: ui.muted },
  receiptButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8 },
  receiptButtonText: { color: ui.primary, fontWeight: '700', fontSize: 15 },
});

export default PaymentsScreen;
