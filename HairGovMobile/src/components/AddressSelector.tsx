import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ui, radius, type } from '../theme/ui';
import { EmptyState } from './kit';
import { searchCities } from '../data/ivoryCoastCities';

interface City {
  id: number;
  name: string;
  alternateNames: string[];
  latitude: number;
  longitude: number;
  featureClass: string;
  featureCode: string;
  country: string;
  adminCodes: string[];
  population: number;
  elevation: number;
  timezone: string;
  modificationDate: string;
}

interface AddressSelectorProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (city: City) => void;
  placeholder?: string;
}

const AddressSelector: React.FC<AddressSelectorProps> = ({
  visible,
  onClose,
  onSelect,
  placeholder = 'Rechercher une ville…',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState<City | null>(null);

  const filteredCities = useMemo(() => {
    return searchCities(searchQuery).slice(0, 50); // Limiter à 50 résultats
  }, [searchQuery]);

  const handleCitySelect = (city: City) => {
    setSelectedCity(city);
    onSelect(city);
    onClose();
    setSearchQuery('');
  };

  const renderCityItem = ({ item }: { item: City }) => (
    <TouchableOpacity
      style={styles.cityItem}
      onPress={() => handleCitySelect(item)}
      activeOpacity={0.7}
    >
      <View style={styles.cityIcon}>
        <Ionicons name="location-outline" size={20} color={ui.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.cityName}>{item.name}</Text>
        <Text style={styles.cityMeta}>
          {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
          {item.population > 0 ? ` · ${item.population.toLocaleString('fr-FR')} habitants` : ''}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={ui.placeholder} />
    </TouchableOpacity>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        {/* En-tête */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} hitSlop={12} style={styles.headerBtn}>
            <Ionicons name="close" size={26} color={ui.ink} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Choisir une ville</Text>
          <View style={styles.headerBtn} />
        </View>

        {/* Barre de recherche */}
        <View style={styles.searchContainer}>
          <View style={styles.searchInput}>
            <Ionicons name="search" size={20} color={ui.muted} />
            <TextInput
              style={styles.searchText}
              placeholder={placeholder}
              placeholderTextColor={ui.placeholder}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoFocus
              clearButtonMode="while-editing"
            />
          </View>
        </View>

        {/* Liste des villes */}
        <FlatList
          data={filteredCities}
          renderItem={renderCityItem}
          keyExtractor={(item) => item.id.toString()}
          style={styles.cityList}
          contentContainerStyle={{ paddingBottom: 30 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <EmptyState
                icon={searchQuery ? 'location-outline' : 'search'}
                title={searchQuery ? 'Aucune ville trouvée' : 'Saisissez le nom d’une ville'}
              />
            </View>
          }
        />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ui.white },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 6,
    minHeight: 56,
  },
  headerBtn: { minWidth: 40, justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: ui.ink },
  searchContainer: { paddingHorizontal: 20, paddingVertical: 10 },
  searchInput: {
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: ui.surface,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchText: { flex: 1, fontSize: 16, color: ui.ink, height: '100%' },
  cityList: { flex: 1 },
  cityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  cityIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: ui.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cityName: { ...type.headline, marginBottom: 2 },
  cityMeta: { ...type.secondary },
  separator: { height: 1, backgroundColor: ui.border, marginLeft: 74, marginRight: 20 },
  emptyContainer: { paddingHorizontal: 20, paddingTop: 40 },
});

export default AddressSelector;
