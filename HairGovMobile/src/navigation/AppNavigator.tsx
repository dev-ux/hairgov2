import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { NavigationContainer } from '@react-navigation/native';
import { navigationRef } from '../services/push';
import { TouchableOpacity } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';

// Import des écrans
import ClientHomeScreen from '../screens/ClientHomeScreen';
import WelcomeScreen from '../screens/WelcomeScreen';
import { ui, headerOptions } from '../theme/ui';
import MapScreen from '../screens/MapScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import BookingScreen from '../screens/BookingScreen';
import CreateBookingScreen from '../screens/CreateBookingScreen';
import BookingFormScreen from '../screens/BookingFormScreen';
import BarberListScreen from '../screens/BarberListScreen';
import BarberDetailScreen from '../screens/BarberDetailScreen';
import ProfileScreen from '../screens/ProfileScreen';
import SalonDetailScreen from '../screens/SalonDetailScreen';
// Import des nouveaux écrans
import FavoritesScreen from '../screens/FavoritesScreen';
import LoyaltyCardsScreen from '../screens/LoyaltyCardsScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import StatisticsScreen from '../screens/StatisticsScreen';
import BookingsScreen from '../screens/BookingsScreen';
import PaymentsScreen from '../screens/PaymentsScreen';
import SettingsScreen from '../screens/SettingsScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import NotificationDetailScreen from '../screens/NotificationDetailScreen';
import AllSalonsScreen from '../screens/AllSalonsScreen';
import ProIntroScreen from '../screens/pro/ProIntroScreen';
import ProRegisterScreen from '../screens/pro/ProRegisterScreen';
import ProHomeScreen from '../screens/pro/ProHomeScreen';
import ProRequestsScreen from '../screens/pro/ProRequestsScreen';
import ProAgendaScreen from '../screens/pro/ProAgendaScreen';
import ProProfileScreen from '../screens/pro/ProProfileScreen';
import ProActivityScreen from '../screens/pro/ProActivityScreen';
import ProServicesScreen from '../screens/pro/ProServicesScreen';
import ProAccountingScreen from '../screens/pro/ProAccountingScreen';
import ProHistoryScreen from '../screens/pro/ProHistoryScreen';
import ProInfoScreen from '../screens/pro/ProInfoScreen';
import BarberSalonTab from '../components/BarberSalonTab';
import ReservationDetailScreen from '../screens/ReservationDetailScreen';
import LoginScreen from '@screens/auth/LoginScreen';
import ForgotPasswordScreen from '../screens/auth/ForgotPasswordScreen';
import UserProfileScreen from '../screens/UserProfileScreen';
import HairstylesGalleryScreen from '../screens/HairstylesGalleryScreen';
import HairstyleDetailScreen from '../screens/HairstyleDetailScreen';
import HairdresserBookingScreen from '../screens/HairdresserBookingScreen';
// Import des nouvelles pages de filtres
import SpecialOffersScreen from '../screens/SpecialOffersScreen';
import TrendingHairstylesScreen from '../screens/TrendingHairstylesScreen';
import SpecialistsScreen from '../screens/SpecialistsScreen';

// Définition des types pour la navigation
export type RootStackParamList = {
  // Authentification
  Welcome: undefined;
  Account: undefined;
  Login: { userType?: 'client' | 'coiffeur' } | undefined;
  Register: { userType?: 'client' | 'coiffeur' };
  ForgotPassword: { identifier?: string } | undefined;
  Main: undefined;
  BarberHome: undefined;
  // Espace coiffeur
  ProIntro: undefined;
  ProRegister: undefined;
  ProHome: undefined;
  ProRequests: undefined;
  ProAgenda: undefined;
  ProProfile: undefined;
  ProActivity: undefined;
  ProServices: undefined;
  ProAccounting: undefined;
  ProInfo: undefined;
  ProSalon: undefined;
  ProHistory: { kind: 'history' | 'reviews' };
  ReservationDetail: { reservation: any };
  // Principal
  Home: undefined;
  // Profil
  Profile: undefined;
  UserProfile: undefined;
  // Autres écrans
  AllSalons: undefined;
  // Nouvelles pages de filtres
  SpecialOffers: undefined;
  TrendingHairstyles: undefined;
  Specialists: undefined;
  // Réservation
  Booking: {
    hairdresserId: string;
    hairdresserName: string;
  };
  CreateBooking: undefined;
  BookingForm: { salon: { id: string; name: string; address: string; latitude: number; longitude: number } };
  // Autres écrans du profil
  Favorites: undefined;
  LoyaltyCards: undefined;
  Hairstyles: undefined;
  HairstylesGallery: undefined;
  HairstyleDetail: { hairstyleId: string };
  History: undefined;
  Statistics: undefined;
  Bookings: undefined;
  HairdresserBooking: { hairdresserId: string; hairdresserName: string; serviceType?: 'home' | 'salon' };
  Payments: undefined;
  Settings: undefined;
  // Autres écrans
  Barber: undefined;
  BarberDetail: { barberId: string };
  SalonDetail: { salonId: string };
  Map: undefined;
  Notifications: undefined;
  NotificationDetail: { notification: any };
  Notification: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<RootStackParamList>();

// Bottom Tab Navigator — interface client
const TAB_ICONS: Record<string, [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]> = {
  Home: ['home', 'home-outline'],
  Barber: ['search', 'search-outline'],
  Bookings: ['calendar', 'calendar-outline'],
  Account: ['person', 'person-outline'],
};

const MainTabs = () => {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: ui.ink,
        tabBarInactiveTintColor: '#A3A3AD',
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        tabBarStyle: { backgroundColor: '#fff', borderTopColor: ui.border },
        tabBarIcon: ({ focused, color, size }) => {
          const [active, inactive] = TAB_ICONS[route.name] ?? ['ellipse', 'ellipse-outline'];
          return <Ionicons name={focused ? active : inactive} size={size} color={focused ? ui.primary : color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={ClientHomeScreen} options={{ title: 'Accueil' }} />
      <Tab.Screen name="Barber" component={BarberListScreen} options={{ title: 'Recherche' }} />
      <Tab.Screen name="Bookings" component={BookingsScreen} options={{ title: 'Rendez-vous' }} />
      <Tab.Screen name="Account" component={ProfileScreen} options={{ title: 'Compte' }} />
    </Tab.Navigator>
  );
};

// Bottom Tab Navigator — espace coiffeur
const PRO_TAB_ICONS: Record<string, [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]> = {
  ProHome: ['home', 'home-outline'],
  ProRequests: ['mail-unread', 'mail-unread-outline'],
  ProAgenda: ['calendar', 'calendar-outline'],
  ProProfile: ['person', 'person-outline'],
};

const ProTabs = () => (
  <Tab.Navigator
    screenOptions={({ route }) => ({
      headerShown: false,
      tabBarActiveTintColor: ui.ink,
      tabBarInactiveTintColor: '#A3A3AD',
      tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
      tabBarStyle: { backgroundColor: '#fff', borderTopColor: ui.border },
      tabBarIcon: ({ focused, color, size }) => {
        const [active, inactive] = PRO_TAB_ICONS[route.name] ?? ['ellipse', 'ellipse-outline'];
        return <Ionicons name={focused ? active : inactive} size={size} color={focused ? ui.primary : color} />;
      },
    })}
  >
    <Tab.Screen name="ProHome" component={ProHomeScreen} options={{ title: 'Accueil' }} />
    <Tab.Screen name="ProRequests" component={ProRequestsScreen} options={{ title: 'Demandes' }} />
    <Tab.Screen name="ProAgenda" component={ProAgendaScreen} options={{ title: 'Agenda' }} />
    <Tab.Screen name="ProProfile" component={ProProfileScreen} options={{ title: 'Profil' }} />
  </Tab.Navigator>
);

const proHeader = (title: string) => ({
  ...headerOptions,
  headerShown: true,
  title,
  animation: 'slide_from_right' as const,
});

export const AppNavigator = () => {
  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator 
        initialRouteName="Welcome"
        screenOptions={{
          ...headerOptions,
          headerShown: false,
          animation: 'fade',
        }}
      >
        <Stack.Screen name="Welcome" component={WelcomeScreen} />
        <Stack.Screen name="Map" component={MapScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="ProIntro" component={ProIntroScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="ProRegister" component={ProRegisterScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="ProActivity" component={ProActivityScreen} options={proHeader('Mon activité')} />
        <Stack.Screen name="ProServices" component={ProServicesScreen} options={proHeader('Mes prestations')} />
        <Stack.Screen name="ProAccounting" component={ProAccountingScreen} options={proHeader('Ma comptabilité')} />
        <Stack.Screen name="LoyaltyCards" component={LoyaltyCardsScreen} options={proHeader('Mes cartes de fidélité')} />
        <Stack.Screen name="ProInfo" component={ProInfoScreen} options={proHeader('Informations personnelles')} />
        <Stack.Screen name="ProSalon" component={BarberSalonTab} options={proHeader('')} />
        <Stack.Screen
          name="ProHistory"
          component={ProHistoryScreen}
          options={({ route }) => proHeader(route.params?.kind === 'reviews' ? 'Mes avis' : 'Historique')}
        />
        <Stack.Screen
          name="Main"
          component={MainTabs}
          options={{
            headerShown: false,
            animation: 'fade'
          }}
        />
        <Stack.Screen 
          name="Login" 
          component={LoginScreen}
          options={{
            animation: 'slide_from_right',
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="ForgotPassword"
          component={ForgotPasswordScreen}
          options={{ animation: 'slide_from_right', headerShown: false }}
        />
        <Stack.Screen 
          name="Register" 
          component={RegisterScreen}
          options={{
            animation: 'slide_from_right',
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="Profile"
          component={ProfileScreen}
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen 
          name="BarberDetail" 
          component={BarberDetailScreen} 
        />
        <Stack.Screen 
          name="Booking" 
          component={BookingScreen} 
        />
        <Stack.Screen 
          name="CreateBooking" 
          component={CreateBookingScreen} 
          options={{
            title: 'Créer une réservation',
            headerShown: true,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen 
          name="BookingForm" 
          component={BookingFormScreen} 
          options={{
            title: 'Formulaire de réservation',
            headerShown: true,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen 
          name="SalonDetail" 
          component={SalonDetailScreen} 
          options={({ navigation }) => ({
            title: 'Détails du salon',
          })} 
        />
        
        {/* Nouveaux écrans */}
        <Stack.Screen 
          name="Favorites" 
          component={FavoritesScreen}
          options={({ navigation }) => ({
            title: 'Favoris',
            animation: 'slide_from_right',
          })}
        />
        <Stack.Screen 
          name="History" 
          component={HistoryScreen}
          options={({ navigation }) => ({
            title: 'Historique',
            animation: 'slide_from_right',
          })}
        />
        <Stack.Screen 
          name="Statistics" 
          component={StatisticsScreen}
          options={({ navigation }) => ({
            title: 'Statistiques',
            animation: 'slide_from_right',
          })}
        />
        <Stack.Screen 
          name="Bookings" 
          component={BookingsScreen}
          options={({ navigation }) => ({
            title: 'Réservations',
            animation: 'slide_from_right',
          })}
        />
        <Stack.Screen 
          name="Payments" 
          component={PaymentsScreen}
          options={({ navigation }) => ({
            title: 'Paiements',
            animation: 'slide_from_right',
          })}
        />
        <Stack.Screen 
          name="Settings" 
          component={SettingsScreen}
          options={({ navigation }) => ({
            title: 'Paramètres',
            animation: 'slide_from_right',
          })}
        />
        <Stack.Screen 
          name="UserProfile" 
          component={UserProfileScreen}
          options={({ navigation }) => ({
            title: 'Profil',
            animation: 'slide_from_right',
          })}
        />
        <Stack.Screen 
          name="Notifications" 
          component={NotificationsScreen}
          options={({ navigation }) => ({
            title: 'Notifications',
            animation: 'slide_from_right',
          })}
        />
        <Stack.Screen 
          name="NotificationDetail" 
          component={NotificationDetailScreen}
          options={({ navigation }) => ({
            title: 'Détails de la notification',
            animation: 'slide_from_right',
          })}
        />
        
        <Stack.Screen 
          name="BarberHome" 
          component={ProTabs}
          options={{
            headerShown: false,
            animation: 'fade'
          }} 
        />
        <Stack.Screen 
          name="ReservationDetail" 
          component={ReservationDetailScreen}
          options={{
            headerShown: false,
            animation: 'slide_from_right'
          }} 
        />
        <Stack.Screen 
          name="AllSalons" 
          component={AllSalonsScreen}
          options={({ navigation }) => ({
            title: 'Tous les salons',
            animation: 'slide_from_right',
          })}
        />
        
        <Stack.Screen
          name="HairdresserBooking"
          component={HairdresserBookingScreen}
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="HairstylesGallery"
          component={HairstylesGalleryScreen}
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen 
          name="HairstyleDetail" 
          component={HairstyleDetailScreen}
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        
        {/* Nouvelles pages de filtres */}
        <Stack.Screen 
          name="SpecialOffers" 
          component={SpecialOffersScreen}
          options={({ navigation }) => ({
            title: 'Offres Spéciales',
            animation: 'slide_from_right',
          })}
        />
        <Stack.Screen 
          name="TrendingHairstyles" 
          component={TrendingHairstylesScreen}
          options={({ navigation }) => ({
            title: 'Coiffures Tendances',
            animation: 'slide_from_right',
          })}
        />
        <Stack.Screen 
          name="Specialists" 
          component={SpecialistsScreen}
          options={({ navigation }) => ({
            title: 'Spécialistes',
            animation: 'slide_from_right',
          })}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
};
