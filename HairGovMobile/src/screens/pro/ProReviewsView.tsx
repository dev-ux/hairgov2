// « Mes avis » du coiffeur, racontés comme une histoire : la note phare et ce qu'elle dit,
// la parole d'un client, la répartition des étoiles, les temps forts, puis tous les avis.
import { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { ui, radius, type } from '../../theme/ui';
import { proService, ProRating } from '../../services/pro.service';
import { EmptyState, Loading } from './proUi';

const FETCH_LIMIT = 200;

const shortName = (full?: string | null) => {
  const parts = String(full || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Un client';
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
};

const initials = (full?: string | null) =>
  String(full || 'C').trim().split(/\s+/).map((p) => p[0]).join('').toUpperCase().slice(0, 2) || 'C';

const relativeDate = (iso: string) => {
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (days <= 0) return 'Aujourd’hui';
  if (days === 1) return 'Hier';
  if (days < 7) return `Il y a ${days} jours`;
  if (days < 30) return `Il y a ${Math.floor(days / 7)} semaine${days >= 14 ? 's' : ''}`;
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
};

const formatAverage = (n: number) => n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** La phrase qui raconte la note */
const storyFor = (average: number) => {
  if (average >= 4.7) return { title: 'Vos clients vous adorent', text: 'Une réputation en or : continuez comme ça, chaque avis attire de nouveaux clients.' };
  if (average >= 4.2) return { title: 'Vos clients sont conquis', text: 'Ils repartent satisfaits et le disent. Encore quelques avis et vous serez incontournable.' };
  if (average >= 3.5) return { title: 'De beaux retours', text: 'La plupart de vos clients sont contents. Les commentaires ci-dessous montrent où gagner encore une étoile.' };
  if (average >= 2.5) return { title: 'Des avis partagés', text: 'Lisez ce que vos clients ont à dire : ponctualité, accueil et résultat font souvent la différence.' };
  return { title: 'Vos clients attendent mieux', text: 'Chaque prestation est une occasion de reconquérir leur confiance. Leurs commentaires vous disent par où commencer.' };
};

const Stars = ({ value, size = 14, color = ui.star }: { value: number; size?: number; color?: string }) => (
  <View style={{ flexDirection: 'row', gap: 2 }}>
    {[1, 2, 3, 4, 5].map((i) => (
      <Ionicons
        key={i}
        name={value >= i ? 'star' : value >= i - 0.5 ? 'star-half' : 'star-outline'}
        size={size}
        color={color}
      />
    ))}
  </View>
);

export default function ProReviewsView() {
  const [ratings, setRatings] = useState<ProRating[] | null>(null);
  const [total, setTotal] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(false);
      const r = await proService.ratings(FETCH_LIMIT);
      setRatings(r.ratings);
      setTotal(Math.max(r.total, r.ratings.length));
    } catch {
      setError(true);
      setRatings((prev) => prev ?? []);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const story = useMemo(() => {
    const list = ratings ?? [];
    if (!list.length) return null;
    const average = list.reduce((sum, r) => sum + Number(r.rating || 0), 0) / list.length;
    const counts = [5, 4, 3, 2, 1].map((star) => ({ star, count: list.filter((r) => Math.round(r.rating) === star).length }));
    const featured = list.find((r) => r.rating >= 4 && (r.comment || '').trim().length >= 12) ?? list.find((r) => (r.comment || '').trim());
    const monthAgo = Date.now() - 30 * 86400000;
    const thisMonth = list.filter((r) => new Date(r.created_at).getTime() >= monthAgo).length;
    const byStyle = new Map<string, { count: number; sum: number }>();
    list.forEach((r) => {
      const name = r.booking?.hairstyle?.name;
      if (!name) return;
      const e = byStyle.get(name) ?? { count: 0, sum: 0 };
      byStyle.set(name, { count: e.count + 1, sum: e.sum + r.rating });
    });
    const topStyle = [...byStyle.entries()].sort((a, b) => b[1].count - a[1].count || b[1].sum / b[1].count - a[1].sum / a[1].count)[0];
    const fiveStarShare = Math.round((counts[0].count / list.length) * 100);
    return { average, counts, featured, thisMonth, topStyle, fiveStarShare, ...storyFor(average) };
  }, [ratings]);

  if (ratings === null) return <Loading />;

  return (
    <ScrollView
      style={styles.root}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={ui.primary} />}
    >
      {error && (
        <Text style={[type.secondary, { color: ui.danger, marginBottom: 12 }]}>
          Impossible de charger vos avis. Tirez vers le bas pour réessayer.
        </Text>
      )}

      {!story ? (
        <View style={{ marginTop: 40 }}>
          <EmptyState
            icon="star-outline"
            title="Votre histoire commence ici"
            text="Après chaque prestation terminée, vos clients peuvent vous noter. Leurs avis apparaîtront ici et sur votre fiche."
          />
        </View>
      ) : (
        <>
          {/* 1. La note phare */}
          <View style={styles.hero}>
            <Text style={styles.heroKicker}>Votre réputation</Text>
            <View style={styles.heroRow}>
              <Text style={styles.heroScore}>{formatAverage(story.average)}</Text>
              <View style={{ gap: 6 }}>
                <Stars value={story.average} size={20} color={ui.white} />
                <Text style={styles.heroMeta}>{total} avis client{total > 1 ? 's' : ''}</Text>
              </View>
            </View>
            <Text style={styles.heroTitle}>{story.title}</Text>
            <Text style={styles.heroText}>{story.text}</Text>
          </View>

          {/* 2. La parole d'un client */}
          {story.featured?.comment ? (
            <View style={styles.quote}>
              <Ionicons name="chatbubble-ellipses" size={22} color={ui.primary} />
              <Text style={styles.quoteText}>« {story.featured.comment.trim()} »</Text>
              <View style={styles.quoteFoot}>
                <Text style={type.headline}>{shortName(story.featured.client?.full_name)}</Text>
                <Stars value={story.featured.rating} size={13} />
              </View>
              {story.featured.booking?.hairstyle?.name ? (
                <Text style={type.caption}>{story.featured.booking.hairstyle.name}</Text>
              ) : null}
            </View>
          ) : null}

          {/* 3. Répartition des étoiles */}
          <Text style={styles.sectionTitle}>Comment ils vous notent</Text>
          <View style={styles.card}>
            {story.counts.map(({ star, count }) => {
              const share = ratings.length ? count / ratings.length : 0;
              return (
                <View key={star} style={styles.barRow}>
                  <Text style={styles.barLabel}>{star}</Text>
                  <Ionicons name="star" size={13} color={ui.star} />
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${Math.round(share * 100)}%` }]} />
                  </View>
                  <Text style={styles.barCount}>{count}</Text>
                </View>
              );
            })}
            {total > ratings.length && (
              <Text style={[type.caption, { marginTop: 8 }]}>Sur vos {ratings.length} avis les plus récents.</Text>
            )}
          </View>

          {/* 4. Temps forts */}
          <View style={styles.highlights}>
            <View style={styles.highlight}>
              <Ionicons name="sparkles-outline" size={20} color={ui.primary} />
              <Text style={styles.highlightValue}>{story.fiveStarShare} %</Text>
              <Text style={type.caption}>d’avis 5 étoiles</Text>
            </View>
            <View style={styles.highlight}>
              <Ionicons name="calendar-outline" size={20} color={ui.primary} />
              <Text style={styles.highlightValue}>{story.thisMonth}</Text>
              <Text style={type.caption}>avis ces 30 derniers jours</Text>
            </View>
          </View>
          {story.topStyle ? (
            <View style={[styles.card, styles.topStyle]}>
              <View style={styles.topIcon}><Ionicons name="cut-outline" size={20} color={ui.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={type.caption}>Votre prestation la plus commentée</Text>
                <Text style={type.headline}>{story.topStyle[0]}</Text>
              </View>
              <Text style={styles.topScore}>
                {formatAverage(story.topStyle[1].sum / story.topStyle[1].count)} <Ionicons name="star" size={13} color={ui.star} />
              </Text>
            </View>
          ) : null}

          {/* 5. Tous les avis */}
          <Text style={styles.sectionTitle}>Tous vos avis</Text>
          <View style={{ gap: 12 }}>
            {ratings.map((r) => (
              <View key={r.id} style={styles.card}>
                <View style={styles.reviewHead}>
                  <View style={styles.avatar}><Text style={styles.avatarText}>{initials(r.client?.full_name)}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={type.headline} numberOfLines={1}>{shortName(r.client?.full_name)}</Text>
                    <Text style={type.caption}>{relativeDate(r.created_at)}</Text>
                  </View>
                  <Stars value={r.rating} size={13} />
                </View>
                {r.booking?.hairstyle?.name ? (
                  <View style={styles.tag}><Text style={styles.tagText}>{r.booking.hairstyle.name}</Text></View>
                ) : null}
                {r.comment?.trim() ? (
                  <Text style={styles.comment}>{r.comment.trim()}</Text>
                ) : (
                  <Text style={[type.secondary, { marginTop: 8, fontStyle: 'italic' }]}>Note sans commentaire.</Text>
                )}
              </View>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ui.white },
  content: { padding: 20, paddingBottom: 40, flexGrow: 1 },

  hero: { backgroundColor: ui.primary, borderRadius: radius.lg, padding: 22 },
  heroKicker: { fontSize: 13, fontWeight: '700', color: ui.primaryOnDark, textTransform: 'uppercase', letterSpacing: 0.8 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 8 },
  heroScore: { fontSize: 60, fontWeight: '800', color: ui.white, letterSpacing: -1 },
  heroMeta: { fontSize: 14, fontWeight: '600', color: ui.primaryOnDark },
  heroTitle: { fontSize: 22, fontWeight: '800', color: ui.white, marginTop: 12 },
  heroText: { fontSize: 15, lineHeight: 21, color: ui.white, opacity: 0.9, marginTop: 6 },

  quote: { marginTop: 16, backgroundColor: ui.primarySoft, borderRadius: radius.lg, padding: 20, gap: 10 },
  quoteText: { fontSize: 18, lineHeight: 26, fontWeight: '600', color: ui.ink, fontStyle: 'italic' },
  quoteFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },

  sectionTitle: { ...type.section, marginTop: 28, marginBottom: 12 },
  card: { backgroundColor: ui.white, borderRadius: radius.lg, borderWidth: 1, borderColor: ui.border, padding: 16 },

  barRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 5 },
  barLabel: { width: 12, fontSize: 14, fontWeight: '700', color: ui.ink, textAlign: 'right' },
  barTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: ui.surface, overflow: 'hidden', marginHorizontal: 6 },
  barFill: { height: 8, borderRadius: 4, backgroundColor: ui.star },
  barCount: { width: 28, fontSize: 13, fontWeight: '600', color: ui.muted, textAlign: 'right' },

  highlights: { flexDirection: 'row', gap: 12, marginTop: 16 },
  highlight: { flex: 1, backgroundColor: ui.surface, borderRadius: radius.lg, padding: 16, gap: 4 },
  highlightValue: { fontSize: 26, fontWeight: '800', color: ui.ink, marginTop: 4 },

  topStyle: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  topIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: ui.primarySoft, alignItems: 'center', justifyContent: 'center' },
  topScore: { fontSize: 16, fontWeight: '800', color: ui.ink },

  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: ui.primarySoft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: ui.primary, fontWeight: '800', fontSize: 14 },
  tag: { alignSelf: 'flex-start', marginTop: 10, backgroundColor: ui.surface, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  tagText: { fontSize: 12, fontWeight: '700', color: ui.inkSoft },
  comment: { fontSize: 15, lineHeight: 22, color: ui.ink, marginTop: 10 },
});
