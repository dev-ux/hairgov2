import { Text, StyleSheet, ScrollView, Linking } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { type } from '../theme/ui';
import { Screen, ScreenHeader, ListGroup, ListRow } from '../components/kit';

const CGU_URL = 'https://kobinatech.com/cgu';
const PRIVACY_URL = 'https://kobinatech.com/politique-de-confidentialite';
const SUPPORT_EMAIL = 'contact@scizz.ci';
const APP_VERSION = '1.0.0';

// Uniquement des réglages qui fonctionnent réellement
export const SettingsScreen = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  return (
    <Screen>
      <ScreenHeader title="Paramètres" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ListGroup title="Compte">
          <ListRow icon="person-outline" label="Profil" onPress={() => navigation.navigate('UserProfile')} />
          <ListRow icon="language-outline" label="Langue" value="Français" />
        </ListGroup>

        <ListGroup title="Aide">
          <ListRow icon="chatbubble-ellipses-outline" label="Contacter Scizz" onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} />
          <ListRow icon="document-text-outline" label="Conditions générales d’utilisation" onPress={() => Linking.openURL(CGU_URL)} />
          <ListRow icon="shield-checkmark-outline" label="Politique de confidentialité" onPress={() => Linking.openURL(PRIVACY_URL)} />
          <ListRow icon="information-circle-outline" label="Version" value={APP_VERSION} />
        </ListGroup>

        <Text style={styles.footer}>Scizz · version {APP_VERSION}</Text>
      </ScrollView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 48 },
  footer: { ...type.caption, textAlign: 'center', marginTop: 4 },
});

export default SettingsScreen;
