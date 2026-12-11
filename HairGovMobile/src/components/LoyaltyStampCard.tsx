// Carte de fidélité à tampons : 10 cases, la dernière est la coupe offerte
import { View, Text, StyleSheet, Switch, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ui, radius } from '../theme/ui';
import { LoyaltyCardData, loyaltyCaption } from '../services/loyalty';

type Props = {
  card: LoyaltyCardData;
  /** Titre au-dessus des tampons, ex. le nom du coiffeur */
  title?: string;
  compact?: boolean;
  onPress?: () => void;
};

export const LoyaltyStampCard = ({ card, title, compact, onPress }: Props) => {
  const reward = card.rewards_available > 0;
  const size = compact ? 26 : 34;
  const Wrapper: any = onPress ? TouchableOpacity : View;
  return (
    <Wrapper style={[styles.card, compact && styles.cardCompact]} onPress={onPress} activeOpacity={0.85}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>Carte de fidélité</Text>
          {title ? <Text style={styles.title} numberOfLines={1}>{title}</Text> : null}
        </View>
        <Text style={styles.count}>{reward ? '🎁' : `${card.stamps}/${card.goal}`}</Text>
      </View>

      <View style={styles.grid}>
        {Array.from({ length: card.goal }).map((_, i) => {
          const last = i === card.goal - 1;
          const filled = reward || i < card.stamps;
          return (
            <View
              key={i}
              style={[
                styles.stamp,
                { width: size, height: size, borderRadius: size / 2 },
                filled && styles.stampFilled,
                last && !filled && styles.stampGift,
              ]}
            >
              <Ionicons
                name={last ? 'gift' : filled ? 'cut' : 'ellipse-outline'}
                size={compact ? 13 : 16}
                color={filled ? ui.primary : last ? ui.white : 'rgba(255,255,255,0.35)'}
              />
            </View>
          );
        })}
      </View>

      <Text style={styles.caption}>{card.enabled || reward ? loyaltyCaption(card) : 'Ce coiffeur a mis sa carte de fidélité en pause.'}</Text>
    </Wrapper>
  );
};

/** Choix d'utiliser la coupe offerte pendant la réservation */
export const RewardToggle = ({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) => (
  <View style={styles.toggle}>
    <View style={styles.toggleIcon}>
      <Ionicons name="gift" size={20} color={ui.primary} />
    </View>
    <View style={{ flex: 1 }}>
      <Text style={styles.toggleTitle}>Utiliser ma coupe offerte</Text>
      <Text style={styles.toggleText}>
        {value ? 'La prestation est offerte, seul le déplacement reste à régler.' : 'Gardez-la pour une prochaine fois.'}
      </Text>
    </View>
    <Switch value={value} onValueChange={onChange} trackColor={{ true: ui.primary, false: ui.track }} />
  </View>
);

const styles = StyleSheet.create({
  card: { backgroundColor: ui.primary, borderRadius: radius.lg, padding: 18 },
  cardCompact: { padding: 14 },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  kicker: { fontSize: 12, fontWeight: '700', color: ui.primaryOnDark, textTransform: 'uppercase', letterSpacing: 0.8 },
  title: { fontSize: 17, fontWeight: '800', color: ui.white, marginTop: 2 },
  count: { fontSize: 18, fontWeight: '800', color: ui.white },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' },
  stamp: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
    borderStyle: 'dashed',
    flexBasis: '17%',
  },
  stampFilled: { backgroundColor: ui.white, borderColor: ui.white, borderStyle: 'solid' },
  stampGift: { borderColor: ui.white, borderStyle: 'solid', backgroundColor: 'rgba(255,255,255,0.15)' },
  caption: { fontSize: 14, fontWeight: '600', color: ui.white, marginTop: 14, lineHeight: 20 },

  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.md,
    backgroundColor: ui.primarySoft,
    marginTop: 12,
  },
  toggleIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: ui.white, alignItems: 'center', justifyContent: 'center' },
  toggleTitle: { fontSize: 16, fontWeight: '700', color: ui.ink },
  toggleText: { fontSize: 13, color: ui.inkSoft, marginTop: 2, lineHeight: 18 },
});
