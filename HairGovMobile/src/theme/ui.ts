// Charte graphique Scizz : seule source des couleurs, rayons et styles de texte de l'app.
export const ui = {
  primary: '#6C63FF',
  primarySoft: '#ECEAFF',
  primaryOnDark: '#B9B4FF',
  secondary: '#FF6B6B',
  ink: '#1F1D2B',
  muted: '#7A7A85',
  placeholder: '#A3A3AD',
  surface: '#F4F4F6',
  border: '#ECECF0',
  disabled: '#E6E6EA',
  white: '#FFFFFF',
  inkSoft: '#3A3848',
  onDarkMuted: '#B7B6C2',
  disabledText: '#8E8E98',
  track: '#D6D6DC',
  chevron: '#B5B5BE',
  // États
  success: '#2E7D4F',
  successSoft: '#E3F5EA',
  warning: '#B26A00',
  warningSoft: '#FFF3DC',
  danger: '#C0392B',
  dangerSoft: '#FDECEC',
  star: '#F5A623',
};

export const radius = {
  sm: 12,
  md: 16,
  lg: 20,
  pill: 999,
};

export const type = {
  display: { fontSize: 30, fontWeight: '800', color: ui.ink, letterSpacing: -0.4 },
  title: { fontSize: 24, fontWeight: '800', color: ui.ink, letterSpacing: -0.3 },
  section: { fontSize: 20, fontWeight: '800', color: ui.ink },
  headline: { fontSize: 16, fontWeight: '700', color: ui.ink },
  body: { fontSize: 16, color: ui.ink, lineHeight: 23 },
  secondary: { fontSize: 14, color: ui.muted, lineHeight: 20 },
  label: { fontSize: 16, fontWeight: '700', color: ui.ink },
  caption: { fontSize: 12, fontWeight: '600', color: ui.muted },
  button: { fontSize: 17, fontWeight: '700' },
} as const;

// Options d'en-tête natif communes à tous les écrans empilés
export const headerOptions = {
  headerTintColor: ui.ink,
  headerShadowVisible: false,
  headerBackTitle: 'Retour',
  headerStyle: { backgroundColor: ui.white },
  headerTitleStyle: { fontSize: 17, fontWeight: '700' as const, color: ui.ink },
  contentStyle: { backgroundColor: ui.white },
};
