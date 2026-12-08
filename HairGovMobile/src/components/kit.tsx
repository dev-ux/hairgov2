// Composants communs de la charte Scizz. Tous les écrans les utilisent pour rester identiques.
import { ReactNode } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput, ActivityIndicator, StyleProp, ViewStyle, TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ui, radius, type } from '../theme/ui';

type IconName = keyof typeof Ionicons.glyphMap;

/* ---------- Écran ---------- */

export const Screen = ({ children, edges = ['top'], style }: { children: ReactNode; edges?: ('top' | 'bottom')[]; style?: StyleProp<ViewStyle> }) => (
  <SafeAreaView style={[{ flex: 1, backgroundColor: ui.white }, style]} edges={edges}>{children}</SafeAreaView>
);

/** En-tête d'écran : flèche retour, titre, action à droite (pour les écrans sans en-tête natif) */
export const ScreenHeader = ({ title, onBack, right, large }: { title?: string; onBack?: () => void; right?: ReactNode; large?: boolean }) => (
  <View style={s.header}>
    <View style={s.headerRow}>
      {onBack ? (
        <TouchableOpacity onPress={onBack} hitSlop={12} style={s.headerBtn}>
          <Ionicons name="arrow-back" size={26} color={ui.ink} />
        </TouchableOpacity>
      ) : <View style={s.headerBtn} />}
      {!large && title ? <Text style={s.headerTitle} numberOfLines={1}>{title}</Text> : <View style={{ flex: 1 }} />}
      <View style={[s.headerBtn, { alignItems: 'flex-end' }]}>{right}</View>
    </View>
    {large && title ? <Text style={[type.display, { marginTop: 8 }]}>{title}</Text> : null}
  </View>
);

/* ---------- Boutons ---------- */

type ButtonVariant = 'primary' | 'dark' | 'soft' | 'ghost' | 'danger';
const BTN: Record<ButtonVariant, { bg: string; fg: string }> = {
  primary: { bg: ui.primary, fg: ui.white },
  dark: { bg: ui.ink, fg: ui.white },
  soft: { bg: ui.primarySoft, fg: ui.primary },
  ghost: { bg: ui.surface, fg: ui.ink },
  danger: { bg: ui.dangerSoft, fg: ui.danger },
};

export const Button = ({
  label, onPress, variant = 'primary', icon, loading, disabled, small, style,
}: {
  label: string; onPress?: () => void; variant?: ButtonVariant; icon?: IconName;
  loading?: boolean; disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle>;
}) => {
  const c = BTN[variant];
  const off = disabled || loading;
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      disabled={off}
      style={[s.button, small && s.buttonSmall, { backgroundColor: disabled ? ui.disabled : c.bg }, style]}
    >
      {loading ? <ActivityIndicator color={c.fg} /> : (
        <>
          {icon && <Ionicons name={icon} size={small ? 18 : 20} color={disabled ? ui.disabledText : c.fg} />}
          <Text style={[type.button, small && { fontSize: 15 }, { color: disabled ? ui.disabledText : c.fg }]}>{label}</Text>
        </>
      )}
    </TouchableOpacity>
  );
};

/** Lien texte surligné (« Se connecter », « Connectez-vous ici ») */
export const TextLink = ({ prefix, label, onPress }: { prefix?: string; label: string; onPress: () => void }) => (
  <TouchableOpacity style={s.linkRow} onPress={onPress} hitSlop={8}>
    {prefix ? <Text style={s.linkPrefix}>{prefix} </Text> : null}
    <View style={s.linkHighlight}><Text style={s.link}>{label}</Text></View>
  </TouchableOpacity>
);

/* ---------- Champs ---------- */

export const TextField = ({
  label, hint, error, icon, right, style, ...input
}: TextInputProps & { label?: string; hint?: string; error?: string | null; icon?: IconName; right?: ReactNode }) => (
  <View style={s.field}>
    {label ? <Text style={s.label}>{label}</Text> : null}
    <View style={[s.input, !!error && { borderColor: ui.danger, borderWidth: 1 }]}>
      {icon && <Ionicons name={icon} size={20} color={ui.muted} />}
      <TextInput placeholderTextColor={ui.placeholder} style={[s.inputText, style]} {...input} />
      {right}
    </View>
    {error ? <Text style={[s.hint, { color: ui.danger }]}>{error}</Text> : hint ? <Text style={s.hint}>{hint}</Text> : null}
  </View>
);

/* ---------- Contenu ---------- */

export const Card = ({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) =>
  onPress ? (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={[s.card, style]}>{children}</TouchableOpacity>
  ) : <View style={[s.card, style]}>{children}</View>;

export const SectionTitle = ({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) => (
  <View style={s.sectionHeader}>
    <Text style={type.section}>{title}</Text>
    {action ? (
      <TouchableOpacity onPress={onAction} hitSlop={8}><Text style={s.sectionAction}>{action}</Text></TouchableOpacity>
    ) : null}
  </View>
);

export const EmptyState = ({ icon, title, text, action, onAction }: { icon: IconName; title: string; text?: string; action?: string; onAction?: () => void }) => (
  <View style={s.empty}>
    <View style={s.emptyIcon}><Ionicons name={icon} size={30} color={ui.primary} /></View>
    <Text style={s.emptyTitle}>{title}</Text>
    {text ? <Text style={s.emptyText}>{text}</Text> : null}
    {action ? <Button label={action} onPress={onAction} small style={{ marginTop: 16, paddingHorizontal: 22 }} /> : null}
  </View>
);

export const Loading = ({ full }: { full?: boolean }) => (
  <View style={full ? { flex: 1, alignItems: 'center', justifyContent: 'center' } : { paddingVertical: 40 }}>
    <ActivityIndicator color={ui.primary} />
  </View>
);

export const ErrorBox = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <TouchableOpacity style={s.error} onPress={onRetry} disabled={!onRetry} activeOpacity={0.8}>
    <Ionicons name="alert-circle-outline" size={20} color={ui.danger} />
    <Text style={s.errorText}>{message}</Text>
    {onRetry ? <Text style={s.retry}>Réessayer</Text> : null}
  </TouchableOpacity>
);

export const Chip = ({ label, active, onPress, icon }: { label: string; active?: boolean; onPress?: () => void; icon?: IconName }) => (
  <TouchableOpacity onPress={onPress} activeOpacity={0.8} style={[s.chip, active && { backgroundColor: ui.primary }]}>
    {icon && <Ionicons name={icon} size={16} color={active ? ui.white : ui.ink} />}
    <Text style={[s.chipText, active && { color: ui.white }]}>{label}</Text>
  </TouchableOpacity>
);

type Tone = 'primary' | 'success' | 'warning' | 'danger' | 'neutral';
const TONES: Record<Tone, { fg: string; bg: string }> = {
  primary: { fg: ui.primary, bg: ui.primarySoft },
  success: { fg: ui.success, bg: ui.successSoft },
  warning: { fg: ui.warning, bg: ui.warningSoft },
  danger: { fg: ui.danger, bg: ui.dangerSoft },
  neutral: { fg: ui.muted, bg: ui.surface },
};

export const Badge = ({ label, tone = 'primary', icon }: { label: string; tone?: Tone; icon?: IconName }) => (
  <View style={[s.badge, { backgroundColor: TONES[tone].bg }]}>
    {icon && <Ionicons name={icon} size={13} color={TONES[tone].fg} />}
    <Text style={[s.badgeText, { color: TONES[tone].fg }]}>{label}</Text>
  </View>
);

/** Statut d'une réservation, mêmes libellés partout */
export const BOOKING_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: 'En attente', tone: 'warning' },
  accepted: { label: 'Confirmé', tone: 'success' },
  confirmed: { label: 'Confirmé', tone: 'success' },
  in_progress: { label: 'En cours', tone: 'primary' },
  completed: { label: 'Terminé', tone: 'neutral' },
  rejected: { label: 'Refusé', tone: 'danger' },
  cancelled: { label: 'Annulé', tone: 'danger' },
};

/** Ligne de menu / réglage, groupée dans un ListGroup */
export const ListRow = ({ icon, label, value, onPress, danger, right }: { icon?: IconName; label: string; value?: string; onPress?: () => void; danger?: boolean; right?: ReactNode }) => (
  <TouchableOpacity style={s.row} onPress={onPress} disabled={!onPress} activeOpacity={0.7}>
    {icon && <Ionicons name={icon} size={22} color={danger ? ui.danger : ui.ink} />}
    <Text style={[s.rowLabel, danger && { color: ui.danger }]} numberOfLines={1}>{label}</Text>
    {value ? <Text style={s.rowValue} numberOfLines={1}>{value}</Text> : null}
    {right ?? (onPress && !danger ? <Ionicons name="chevron-forward" size={20} color={ui.chevron} /> : null)}
  </TouchableOpacity>
);

export const ListGroup = ({ title, children }: { title?: string; children: ReactNode }) => {
  const items = (Array.isArray(children) ? children : [children]).flat().filter(Boolean);
  return (
    <View style={{ marginBottom: 22 }}>
      {title ? <Text style={s.groupTitle}>{title}</Text> : null}
      <View style={s.group}>
        {items.map((c, i) => <View key={i}>{i > 0 && <View style={s.groupSep} />}{c}</View>)}
      </View>
    </View>
  );
};

export const Stars = ({ value, size = 14 }: { value: number; size?: number }) => (
  <View style={{ flexDirection: 'row', gap: 2 }}>
    {[1, 2, 3, 4, 5].map((i) => (
      <Ionicons key={i} name={i <= Math.round(value) ? 'star' : 'star-outline'} size={size} color={ui.star} />
    ))}
  </View>
);

const s = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 10 },
  headerRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  headerBtn: { minWidth: 40, justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: ui.ink },

  button: { height: 56, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 20 },
  buttonSmall: { height: 44 },

  linkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  linkPrefix: { fontSize: 15, color: ui.ink },
  linkHighlight: { backgroundColor: ui.primarySoft, paddingHorizontal: 6, paddingVertical: 2, transform: [{ rotate: '-1deg' }] },
  link: { fontSize: 15, fontWeight: '700', color: ui.primary },

  field: { marginBottom: 18 },
  label: { ...type.label, marginBottom: 8 },
  input: { height: 56, borderRadius: radius.pill, backgroundColor: ui.surface, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 10 },
  inputText: { flex: 1, fontSize: 16, color: ui.ink, height: '100%' },
  hint: { ...type.secondary, marginTop: 6, marginLeft: 4 },

  card: { backgroundColor: ui.white, borderRadius: radius.lg, borderWidth: 1, borderColor: ui.border, padding: 16 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 26, marginBottom: 12 },
  sectionAction: { fontSize: 14, fontWeight: '700', color: ui.primary },

  empty: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 20, backgroundColor: ui.surface, borderRadius: radius.lg },
  emptyIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: ui.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  emptyTitle: { ...type.headline, textAlign: 'center' },
  emptyText: { ...type.secondary, textAlign: 'center', marginTop: 6 },

  error: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: ui.dangerSoft, padding: 14, borderRadius: radius.md },
  errorText: { flex: 1, color: ui.danger, fontSize: 14 },
  retry: { color: ui.primary, fontWeight: '700', fontSize: 14 },

  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, height: 40, borderRadius: radius.pill, backgroundColor: ui.surface },
  chipText: { fontSize: 15, fontWeight: '600', color: ui.ink },

  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 5 },
  badgeText: { fontSize: 12, fontWeight: '700' },

  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, paddingHorizontal: 16 },
  rowLabel: { flex: 1, fontSize: 16, fontWeight: '600', color: ui.ink },
  rowValue: { fontSize: 15, color: ui.muted, maxWidth: '45%' },
  groupTitle: { fontSize: 14, fontWeight: '700', color: ui.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 },
  group: { backgroundColor: ui.surface, borderRadius: radius.lg, overflow: 'hidden' },
  groupSep: { height: 1, backgroundColor: ui.border, marginHorizontal: 16 },
});
