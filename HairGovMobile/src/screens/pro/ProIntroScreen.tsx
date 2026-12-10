import { useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList, Dimensions, StatusBar,
  NativeSyntheticEvent, NativeScrollEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { ui } from '../../theme/ui';

const { width } = Dimensions.get('window');

type Slide = {
  key: string;
  title: string;
  text: string;
  icons: { name: keyof typeof Ionicons.glyphMap; size: number; style: object; color?: string }[];
};

// Présentation de l'espace pro, avant l'inscription d'un coiffeur
const SLIDES: Slide[] = [
  {
    key: 'requests',
    title: 'Vos rendez-vous\nen un instant',
    text: 'Recevez les demandes des clients autour de vous et acceptez-les en un geste. Votre agenda se remplit avec les demandes acceptées.',
    icons: [
      { name: 'location', size: 64, style: { top: 30, left: 40 } },
      { name: 'cut', size: 52, style: { bottom: 34, right: 44 }, color: ui.secondary },
      { name: 'ellipsis-horizontal', size: 44, style: { top: 98, left: 118 }, color: ui.primaryOnDark },
    ],
  },
  {
    key: 'clients',
    title: 'Développez\nvotre clientèle',
    text: 'Votre page coiffeur présente vos prestations et vos avis clients. Les clients vous trouvent sur la carte et dans la recherche.',
    icons: [
      { name: 'star', size: 70, style: { top: 46, left: 86 } },
      { name: 'star', size: 34, style: { top: 34, right: 40 }, color: ui.secondary },
      { name: 'people', size: 48, style: { bottom: 30, left: 40 }, color: ui.primaryOnDark },
    ],
  },
  {
    key: 'rhythm',
    title: 'Travaillez\nà votre rythme',
    text: 'Passez en ligne quand vous êtes disponible et hors ligne quand vous ne l’êtes pas. En salon ou à domicile, c’est vous qui choisissez.',
    icons: [
      { name: 'toggle', size: 76, style: { top: 56, left: 70 } },
      { name: 'home', size: 40, style: { bottom: 34, right: 46 }, color: ui.secondary },
      { name: 'time', size: 40, style: { top: 26, right: 52 }, color: ui.primaryOnDark },
    ],
  },
];

export default function ProIntroScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [index, setIndex] = useState(0);
  const listRef = useRef<FlatList<Slide>>(null);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== index) setIndex(i);
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" />
      <TouchableOpacity style={styles.back} onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] }))} hitSlop={12}>
        <Ionicons name="arrow-back" size={28} color={ui.ink} />
      </TouchableOpacity>

      <FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(s) => s.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        renderItem={({ item }) => (
          <View style={styles.slide}>
            <View style={styles.illustration}>
              {item.icons.map((ic, i) => (
                <Ionicons key={i} name={ic.name} size={ic.size} color={ic.color ?? ui.primary} style={[styles.icon, ic.style]} />
              ))}
            </View>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.text}>{item.text}</Text>
          </View>
        )}
      />

      <View style={styles.dots}>
        {SLIDES.map((s, i) => (
          <View key={s.key} style={[styles.dot, i === index && styles.dotActive]} />
        ))}
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.button}
          activeOpacity={0.85}
          onPress={() => navigation.navigate('ProRegister')}
        >
          <Text style={styles.buttonText}>Créer un compte pro</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.loginRow} onPress={() => navigation.navigate('Login', { userType: 'coiffeur' })}>
          <Text style={styles.loginText}>Vous avez déjà un compte ? </Text>
          <View style={styles.highlight}>
            <Text style={styles.loginLink}>Connectez-vous ici</Text>
          </View>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ui.white },
  back: { paddingHorizontal: 20, paddingVertical: 8, alignSelf: 'flex-start' },
  slide: { width, paddingHorizontal: 28, justifyContent: 'center' },
  illustration: {
    alignSelf: 'center', width: width - 80, height: width - 80, maxHeight: 300, maxWidth: 300,
    borderRadius: 28, backgroundColor: ui.primarySoft, marginBottom: 40,
  },
  icon: { position: 'absolute' },
  title: { fontSize: 36, lineHeight: 42, fontWeight: '800', color: ui.ink, letterSpacing: -0.5 },
  text: { marginTop: 16, fontSize: 17, lineHeight: 25, color: ui.muted },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginVertical: 18 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: ui.track },
  dotActive: { backgroundColor: ui.ink },
  actions: { paddingHorizontal: 20, paddingBottom: 10 },
  button: { height: 58, borderRadius: 29, backgroundColor: ui.primary, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: ui.white, fontSize: 17, fontWeight: '700' },
  loginRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  loginText: { fontSize: 15, color: ui.muted },
  highlight: { backgroundColor: ui.primarySoft, paddingHorizontal: 6, paddingVertical: 2, transform: [{ rotate: '-1deg' }] },
  loginLink: { fontSize: 15, fontWeight: '700', color: ui.primary },
});
