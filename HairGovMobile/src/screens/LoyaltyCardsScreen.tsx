// Mes cartes de fidélité : une carte par coiffeur, la plus avancée d'abord
import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { LoyaltyStampCard } from '../components/LoyaltyStampCard';
import { LoyaltyCardData, loyaltyService } from '../services/loyalty';
import { EmptyState, ErrorBox, Loading } from '../components/kit';
import { ui, type } from '../theme/ui';

export default function LoyaltyCardsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [cards, setCards] = useState<LoyaltyCardData[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      setCards(await loyaltyService.myCards());
    } catch (e: any) {
      const status = e?.status ?? e?.response?.status;
      setError(status === 401 ? 'Connectez-vous pour voir vos cartes de fidélité.' : 'Impossible de charger vos cartes de fidélité.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!cards && !error) return <Loading full />;

  return (
    <FlatList
      style={styles.root}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      data={cards ?? []}
      keyExtractor={(c) => c.hairdresser_id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={ui.primary} />}
      ListHeaderComponent={
        <>
          {error ? <ErrorBox message={error} onRetry={load} /> : null}
          {cards && cards.length > 0 ? (
            <Text style={[type.secondary, { marginBottom: 16 }]}>
              Chaque coupe terminée vous rapporte un tampon. Au 10e, votre coupe suivante chez ce coiffeur est offerte.
            </Text>
          ) : null}
        </>
      }
      ListEmptyComponent={
        !error ? (
          <EmptyState
            icon="gift-outline"
            title="Pas encore de carte"
            text="Réservez une coupe : dès qu’elle est terminée, votre premier tampon arrive. Au 10e, la coupe suivante est offerte."
          />
        ) : undefined
      }
      ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
      renderItem={({ item }) => (
        <LoyaltyStampCard
          card={item}
          title={item.hairdresser?.full_name || 'Mon coiffeur'}
          onPress={() => navigation.navigate('BarberDetail', { barberId: item.hairdresser_id })}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ui.white },
  content: { padding: 20, paddingBottom: 40 },
});
