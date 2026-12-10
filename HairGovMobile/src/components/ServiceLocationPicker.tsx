// Choix « En salon / À domicile » d'une réservation, avec l'adresse du client pour le domicile.
// Partagé par les écrans de réservation (fiche coiffeur et formulaire salon).
import { useState } from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import * as Location from 'expo-location';
import { Button, Chip, TextField } from './kit';
import { type } from '../theme/ui';

export type ServiceType = 'salon' | 'home';
export type Coords = { latitude: number; longitude: number };

export interface HomeService {
  offered: boolean;
  /** Frais de déplacement en FCFA */
  fee: number;
}

export const NO_HOME_SERVICE: HomeService = { offered: false, fee: 0 };

/** Réglage « domicile » renvoyé par GET /hairdressers/:id/services */
export const parseHomeService = (raw: any): HomeService =>
  raw?.offered ? { offered: true, fee: Number(raw.fee) || 0 } : NO_HOME_SERVICE;

export const formatFcfa = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

/** Adresse lisible à partir du géocodage inverse */
const formatPlace = (p: Location.LocationGeocodedAddress) =>
  [p.name && p.name !== p.street ? p.name : null, p.street, p.district, p.city]
    .filter((x, i, all): x is string => !!x && all.indexOf(x) === i)
    .join(', ');

/** Position de l'adresse à domicile : GPS si utilisé, sinon géocodage de l'adresse saisie */
export const resolveHomeCoords = async (address: string, coords: Coords | null): Promise<Coords | null> => {
  if (coords) return coords;
  try {
    const [hit] = await Location.geocodeAsync(`${address}, Côte d'Ivoire`);
    return hit ? { latitude: hit.latitude, longitude: hit.longitude } : null;
  } catch {
    return null;
  }
};

interface Props {
  value: ServiceType;
  onChange: (value: ServiceType) => void;
  homeService: HomeService;
  hairdresserName?: string;
  address: string;
  coords: Coords | null;
  onAddressChange: (address: string, coords: Coords | null) => void;
}

export default function ServiceLocationPicker({
  value, onChange, homeService, hairdresserName, address, coords, onAddressChange,
}: Props) {
  const [locating, setLocating] = useState(false);

  const chooseHome = () => {
    if (homeService.offered) {
      onChange('home');
      return;
    }
    Alert.alert(
      'Pas de déplacement',
      `${hairdresserName || 'Ce coiffeur'} ne se déplace pas à domicile pour le moment. Vous pouvez réserver en salon.`,
    );
  };

  const useMyPosition = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Localisation refusée', 'Autorisez la localisation dans les réglages, ou saisissez votre adresse.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const point = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      const [place] = await Location.reverseGeocodeAsync(point).catch(() => []);
      const label = place ? formatPlace(place) : '';
      onAddressChange(label || `Position GPS (${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)})`, point);
    } catch {
      Alert.alert('Position introuvable', 'Impossible d’obtenir votre position. Saisissez votre adresse.');
    } finally {
      setLocating(false);
    }
  };

  return (
    <View>
      <View style={styles.row}>
        <Chip label="En salon" icon="business-outline" active={value === 'salon'} onPress={() => onChange('salon')} />
        <Chip label="À domicile" icon="home-outline" active={value === 'home'} onPress={chooseHome} />
      </View>
      {!homeService.offered && (
        <Text style={[type.caption, { marginTop: 8 }]}>Ce coiffeur ne se déplace pas à domicile pour le moment.</Text>
      )}

      {value === 'home' && (
        <View style={{ marginTop: 16 }}>
          <TextField
            label="Adresse où le coiffeur doit venir"
            icon="location-outline"
            value={address}
            onChangeText={(t) => onAddressChange(t, null)}
            placeholder="Ex. : Cocody Angré, 8e tranche, villa 12"
          />
          <Button
            label={coords ? 'Position utilisée' : 'Utiliser ma position'}
            icon={coords ? 'checkmark-circle' : 'navigate-outline'}
            variant="soft"
            small
            loading={locating}
            onPress={useMyPosition}
            style={{ alignSelf: 'flex-start', marginTop: 10 }}
          />
          <Text style={[type.caption, { marginTop: 8 }]}>
            {homeService.fee > 0 ? `Frais de déplacement : ${formatFcfa(homeService.fee)}.` : 'Déplacement offert par ce coiffeur.'}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
});
