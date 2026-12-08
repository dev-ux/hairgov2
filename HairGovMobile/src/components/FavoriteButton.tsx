import React, { useState, useEffect, useRef } from 'react';
import { TouchableOpacity, Animated, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ui } from '../theme/ui';
import { favoriteService, salonFavoriteService, hairstyleFavoriteService } from '../services/favoriteService';

interface FavoriteButtonProps {
  itemId: string;
  itemType?: 'hairdresser' | 'salon' | 'hairstyle';
  size?: number;
  style?: any;
  onToggle?: (isFavorited: boolean) => void;
  /** Bouton posé sur une photo : fond blanc rond */
  onPhoto?: boolean;
}

export const FavoriteButton: React.FC<FavoriteButtonProps> = ({
  itemId,
  itemType = 'hairdresser',
  size = 24,
  style,
  onToggle,
  onPhoto = false,
}) => {
  const [isFavorited, setIsFavorited] = useState(false);
  const [loading, setLoading]         = useState(false);
  const scale = useRef(new Animated.Value(1)).current;

  // Vérifier l'état initial au montage
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      try {
        const svc = itemType === 'salon' ? salonFavoriteService : itemType === 'hairstyle' ? hairstyleFavoriteService : favoriteService;
        const result = await svc.checkFavorite(itemId);
        if (!cancelled) setIsFavorited(result);
      } catch {
        // silencieux si pas connecté
      }
    };
    check();
    return () => { cancelled = true; };
  }, [itemId, itemType]);

  const animateBounce = () =>
    Animated.sequence([
      Animated.spring(scale, { toValue: 1.35, useNativeDriver: true, speed: 40 }),
      Animated.spring(scale, { toValue: 1,    useNativeDriver: true, speed: 40 }),
    ]).start();

  const handlePress = async () => {
    if (loading) return;
    setLoading(true);

    const willFavorite = !isFavorited;

    // Mise à jour optimiste immédiate
    setIsFavorited(willFavorite);
    animateBounce();

    try {
      const svc = itemType === 'salon' ? salonFavoriteService : itemType === 'hairstyle' ? hairstyleFavoriteService : favoriteService;
      const result = willFavorite
        ? await svc.addToFavorites(itemId)
        : await svc.removeFromFavorites(itemId);

      if (result.success) {
        onToggle?.(willFavorite);
      } else {
        const code = result.error?.code;
        if (code === 'ALREADY_FAVORITE') {
          // L'item est déjà en favori → garder le cœur rouge
          setIsFavorited(true);
        } else {
          // Rollback uniquement pour les vraies erreurs
          setIsFavorited(!willFavorite);
          if (code === 'NO_TOKEN' || code === 'INVALID_TOKEN') {
            Alert.alert('Connexion requise', 'Connectez-vous pour gérer vos favoris.');
          } else {
            Alert.alert('Erreur', result.error?.message || 'Impossible de mettre à jour vos favoris.');
          }
        }
      }
    } catch {
      setIsFavorited(!willFavorite);
      Alert.alert('Erreur', 'Vérifiez votre connexion et réessayez.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      disabled={loading}
      hitSlop={6}
      style={[
        { padding: 8, justifyContent: 'center', alignItems: 'center' },
        onPhoto && {
          width: size + 18, height: size + 18, padding: 0,
          borderRadius: (size + 18) / 2, backgroundColor: ui.white,
        },
        style,
      ]}
      activeOpacity={0.7}
    >
      <Animated.View style={{ transform: [{ scale }] }}>
        <Ionicons
          name={isFavorited ? 'heart' : 'heart-outline'}
          size={size}
          color={isFavorited ? ui.secondary : onPhoto ? ui.ink : ui.muted}
        />
      </Animated.View>
    </TouchableOpacity>
  );
};
