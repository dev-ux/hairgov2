import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { ui, radius, type } from '../theme/ui';
import { Screen, ScreenHeader, Button, Card, Badge } from '../components/kit';

type RootStackParamList = {
  Notifications: undefined;
};

type NotificationType = {
  id: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
  content?: string;
  date?: string;
  type?: 'promotion' | 'appointment' | 'system';
};

const NotificationDetailScreen = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute();
  
  // Récupérer les paramètres de navigation
  const { notification } = route.params as { notification: NotificationType };

  // Formater la date pour un affichage plus lisible
  const formatDate = (dateString?: string) => {
    if (!dateString) return 'Date inconnue';
    if (isNaN(new Date(dateString).getTime())) return dateString;
    const date = new Date(dateString);
    return date.toLocaleDateString('fr-FR', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Déterminer l'icône en fonction du type de notification
  const getNotificationIcon = (): keyof typeof Ionicons.glyphMap => {
    switch (notification.type) {
      case 'promotion':
        return 'pricetag-outline';
      case 'appointment':
        return 'calendar-outline';
      case 'system':
        return 'information-circle-outline';
      default:
        return 'notifications-outline';
    }
  };

  return (
    <Screen>
      <ScreenHeader title="Notification" onBack={() => navigation.goBack()} />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.notificationHeader}>
          <View style={styles.iconContainer}>
            <Ionicons name={getNotificationIcon()} size={32} color={ui.primary} />
          </View>
          <Text style={styles.notificationTitle}>{notification.title}</Text>
          <Text style={styles.notificationTime}>{formatDate(notification.date || notification.time)}</Text>
          {!notification.read && <Badge label="Nouvelle" tone="primary" />}
        </View>

        <Card>
          <Text style={type.body}>{notification.message}</Text>

          {notification.content && (
            <View style={styles.contentContainer}>
              <Text style={styles.contentText}>{notification.content}</Text>
            </View>
          )}
        </Card>

        {notification.type === 'promotion' && (
          <Button label="Voir l’offre" style={styles.action} />
        )}

        {notification.type === 'appointment' && (
          <View style={styles.appointmentActions}>
            <Button label="Confirmer" />
            <Button label="Annuler" variant="danger" />
          </View>
        )}
      </ScrollView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 40 },
  notificationHeader: { alignItems: 'center', marginBottom: 24, gap: 8 },
  iconContainer: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: ui.primarySoft,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  notificationTitle: { ...type.title, textAlign: 'center' },
  notificationTime: { ...type.secondary, textAlign: 'center' },
  contentContainer: {
    backgroundColor: ui.surface,
    borderRadius: radius.md,
    padding: 16,
    marginTop: 16,
  },
  contentText: { ...type.secondary, color: ui.ink, lineHeight: 22 },
  action: { marginTop: 24 },
  appointmentActions: { marginTop: 24, gap: 12 },
});

export default NotificationDetailScreen;
