import type { SupportedLanguage } from '../shared/types.ts';

export interface Translations {
  nav: {
    home: string;
    lodge: string;
    restaurant: string;
    about: string;
    contact: string;
    bookStay: string;
  };
  actions: {
    exploreRestaurant: string;
    discoverLodge: string;
    contactUs: string;
    callNow: string;
    whatsapp: string;
    getDirections: string;
    viewReviews: string;
    digitalMenu: string;
    bookRoom: string;
    checkAvailability: string;
  };
  lodge: {
    availableRooms: string;
    unavailableRooms: string;
    selectDatesPrompt: string;
    trackReservation: string;
  };
}

export const TRANSLATIONS: Record<SupportedLanguage, Translations> = {
  en: {
    nav: {
      home: 'Home',
      lodge: 'Grand Lodge',
      restaurant: 'Restaurant',
      about: 'About Us',
      contact: 'Visit Us',
      bookStay: 'Book a Stay',
    },
    actions: {
      exploreRestaurant: 'Explore Restaurant',
      discoverLodge: 'Discover Grand Lodge',
      contactUs: 'Contact Us',
      callNow: 'Call Now',
      whatsapp: 'WhatsApp',
      getDirections: 'Get Directions',
      viewReviews: 'View Google Reviews',
      digitalMenu: 'Open Digital Menu',
      bookRoom: 'Reserve Your Stay',
      checkAvailability: 'Check Availability',
    },
    lodge: {
      availableRooms: 'Available Rooms',
      unavailableRooms: 'Unavailable Rooms',
      selectDatesPrompt: 'Select check-in and check-out dates to view live availability across all 15 rooms.',
      trackReservation: 'Track Reservation Status',
    },
  },
  kn: {
    nav: {
      home: 'ಮುಖಪುಟ',
      lodge: 'ಗ್ರ್ಯಾಂಡ್ ಲಾಡ್ಜ್',
      restaurant: 'ರೆಸ್ಟೋರೆಂಟ್',
      about: 'ನಮ್ಮ ಬಗ್ಗೆ',
      contact: 'ಭೇಟಿ ನೀಡಿ',
      bookStay: 'ರೂಮ್ ಬುಕ್ ಮಾಡಿ',
    },
    actions: {
      exploreRestaurant: 'ರೆಸ್ಟೋರೆಂಟ್ ನೋಡಿ',
      discoverLodge: 'ಗ್ರ್ಯಾಂಡ್ ಲಾಡ್ಜ್',
      contactUs: 'ಸಂಪರ್ಕಿಸಿ',
      callNow: 'ಈಗ ಕರೆ ಮಾಡಿ',
      whatsapp: 'ವಾಟ್ಸಾಪ್',
      getDirections: 'ದಾರಿ ನೋಡಿ',
      viewReviews: 'ಗೂಗಲ್ ವಿಮರ್ಶೆಗಳು',
      digitalMenu: 'ಡಿಜಿಟಲ್ ಮೆನು',
      bookRoom: 'ತಂಗುವಿಕೆಯನ್ನು ಕಾಯ್ದಿರಿಸಿ',
      checkAvailability: 'ಲಭ್ಯತೆ ಪರಿಶೀಲಿಸಿ',
    },
    lodge: {
      availableRooms: 'ಲಭ್ಯವಿರುವ ಕೊಠಡಿಗಳು',
      unavailableRooms: 'ಲಭ್ಯವಿಲ್ಲದ ಕೊಠಡಿಗಳು',
      selectDatesPrompt: 'ಎಲ್ಲಾ 15 ಕೊಠಡಿಗಳ ನೈಜ ಲಭ್ಯತೆಯನ್ನು ನೋಡಲು ಚೆಕ್-ಇನ್ ಮತ್ತು ಚೆಕ್-ಔಟ್ ದಿನಾಂಕಗಳನ್ನು ಆಯ್ಕೆಮಾಡಿ.',
      trackReservation: 'ಬುಕಿಂಗ್ ಸ್ಥಿತಿ ಪರಿಶೀಲಿಸಿ',
    },
  },
  hi: {
    nav: {
      home: 'होम',
      lodge: 'ग्रैंड लॉज',
      restaurant: 'रेस्टोरेंट',
      about: 'हमारे बारे में',
      contact: 'संपर्क करें',
      bookStay: 'कमरा बुक करें',
    },
    actions: {
      exploreRestaurant: 'रेस्टोरेंट देखें',
      discoverLodge: 'ग्रैंड लॉज देखें',
      contactUs: 'संपर्क करें',
      callNow: 'अभी कॉल करें',
      whatsapp: 'व्हाट्सएप',
      getDirections: 'दिशा-निर्देश',
      viewReviews: 'गूगल समीक्षाएँ',
      digitalMenu: 'डिजिटल मेन्यू',
      bookRoom: 'अपना प्रवास बुक करें',
      checkAvailability: 'उपलब्धता देखें',
    },
    lodge: {
      availableRooms: 'उपलब्ध कमरे',
      unavailableRooms: 'अनुपलब्ध कमरे',
      selectDatesPrompt: 'सभी 15 कमरों की वास्तविक उपलब्धता देखने के लिए चेक-इन और चेक-आउट तिथियाँ चुनें।',
      trackReservation: 'बुकिंग स्थिति देखें',
    },
  },
};

export function getTranslations(lang: SupportedLanguage): Translations {
  return TRANSLATIONS[lang] ?? TRANSLATIONS.en;
}
