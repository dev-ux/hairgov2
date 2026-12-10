// Choix « En salon / À domicile » d'une réservation, avec l'adresse du client pour le domicile.
// Partagé par les écrans de réservation (fiche coiffeur et formulaire salon).
import { useState } from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import * as Location from 'expo-location';
import { Button, Chip, TextField } from './kit';
import { type } from '../theme/ui';

export type ServiceType = 'salon' | 'home';
export type Coords = { latitude: number; longitude: number };

export interface HomeZone {
  id: string;
  name: string;
  fee: number;
}

export interface HomeService {
  offered: boolean;
  /** Frais de déplacement en FCFA quand le coiffeur n'a pas défini de communes */
  fee: number;
  /** Communes desservies ; vide = partout, aux frais ci-dessus */
  zones: HomeZone[];
}

export const NO_HOME_SERVICE: HomeService = { offered: false, fee: 0, zones: [] };

/** Réglage « domicile » renvoyé par GET /hairdressers/:id/services */
export const parseHomeService = (raw: any): HomeService =>
  raw?.offered
    ? {
        offered: true,
        fee: Number(raw.fee) || 0,
        zones: Array.isArray(raw.zones)
          ? raw.zones.map((z: any) => ({ id: String(z.id), name: String(z.name), fee: Number(z.fee) || 0 }))
          : [],
      }
    : NO_HOME_SERVICE;

/** Frais de déplacement : ceux de la commune choisie, ou les frais uniques ; null si la commune manque */
export const travelFeeOf = (home: HomeService, zoneId: string | null): number | null => {
  if (home.zones.length === 0) return home.fee;
  const zone = home.zones.find((z) => z.id === zoneId);
  return zone ? zone.fee : null;
};

export const formatFcfa = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

/** Adresse lisible à partir du géocodage inverse */
const formatPlace = (p: Location.LocationGeocodedAddress) =>
  [p.name && p.name !== p.street ? p.name : null, p.street, p.district, p.city]
    .filter((x, i, all): x is string => !!x && all.indexOf(x) === i)
    .join(', ');

/** Position de l'adresse à domicile : GPS si utilisé, sinon géocodage de l'adresse saisie */
export const resolveHomeCoords = async (address: string, coords: Coords | null, area?: string): Promise<Coords | null> => {
  if (coords) return coords;
  try {
    const [hit] = await Location.geocodeAsync([address, area, "Côte d'Ivoire"].filter(Boolean).join(', '));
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
  /** Commune choisie parmi celles du coiffeur */
  zoneId: string | null;
  onZoneChange: (zoneId: string) => void;
}

export default function ServiceLocationPicker({
  value, onChange, homeService, hairdresserName, address, coords, onAddressChange, zoneId, onZoneChange,
}: Props) {
  const fee = travelFeeOf(homeService, zoneId);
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
          {homeService.zones.length > 0 && (
            <>
              <Text style={styles.label}>Votre commune</Text>
              <View style={styles.zones}>
                {homeService.zones.map((z) => (
                  <Chip
                    key={z.id}
                    label={`${z.name} · ${z.fee > 0 ? formatFcfa(z.fee) : 'offert'}`}
                    active={zoneId === z.id}
                    onPress={() => onZoneChange(z.id)}
                  />
                ))}
              </View>
              <Text style={[type.caption, { marginTop: 8, marginBottom: 14 }]}>
                Votre commune n’est pas dans la liste ? Ce coiffeur ne s’y déplace pas encore.
              </Text>
            </>
          )}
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
          {fee !== null && (
            <Text style={[type.caption, { marginTop: 8 }]}>
              {fee > 0 ? `Frais de déplacement : ${formatFcfa(fee)}.` : 'Déplacement offert par ce coiffeur.'}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  label: { ...type.label, marginBottom: 10 },
  zones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
