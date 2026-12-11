export default {
  expo: {
    name: "Scizz",
    slug: "HairGovMobile",
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "light",
    plugins: [
      [
        "expo-location",
        {
          locationAlwaysAndWhenInUsePermission:
            "Allow $(PRODUCT_NAME) to use your location.",
        },
      ],
      "@react-native-community/datetimepicker",
      [
        "expo-notifications",
        {
          color: "#6C63FF",
        },
      ],
      "expo-status-bar",
      "expo-font",
      [
        "expo-splash-screen",
        {
          image: "./assets/splash-icon2.png",
          resizeMode: "contain",
          imageWidth: 200,
        },
      ],
    ],
    ios: {
      supportsTablet: true,
      bundleIdentifier: "com.marvinj0r.scizz",
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    android: {
      adaptiveIcon: {
        foregroundImage: "./assets/adaptive-icon.png",
        backgroundColor: "#6C63FF",
      },
      icon: "./assets/icon.png",
      package: "com.marvinj0r.scizz",
      // Firebase Cloud Messaging (notifications push Android). Sur EAS : variable de fichier
      // GOOGLE_SERVICES_JSON ; en local : le fichier google-services.json (non versionné).
      googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json",
      permissions: [
        "android.permission.ACCESS_FINE_LOCATION",
        "android.permission.ACCESS_COARSE_LOCATION",
      ],
      config: {
        googleMaps: {
          apiKey: process.env.GOOGLE_MAPS_API_KEY,
        },
      },
    },
    web: {
      favicon: "./assets/favicon.png",
    },
    extra: {
      eas: {
        projectId: "f3849a4c-027e-4f41-a6ed-c90350025f1e",
      },
    },
  },
};
