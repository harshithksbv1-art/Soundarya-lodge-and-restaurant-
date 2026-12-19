import 'dotenv/config';
import { count } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminSecuritySettings,
  businessSettings,
  mediaAssets,
  menuCategories,
  rooms,
  websiteContent,
} from './schema.ts';

const HERO_IMG = '/src/assets/images/hero_soundarya_sanctuary_1797653837190.jpg';
const BREAKFAST_IMG = '/src/assets/images/dining_south_breakfast_1797653838284.jpg';
const LUNCH_THALI_IMG = '/src/assets/images/dining_north_thali_1797653839035.jpg';
const DINNER_PANEER_IMG = '/src/assets/images/dining_evening_paneer_1797653837880.jpg';
const LODGE_SUITE_IMG = '/src/assets/images/lodge_deluxe_suite_1797653839288.jpg';
const LODGE_LOBBY_IMG = '/src/assets/images/lodge_corridor_lobby_1797653839622.jpg';

export async function runSeed(): Promise<void> {
  // 1. Admin Security Settings singleton
  await db
    .insert(adminSecuritySettings)
    .values({
      id: 'primary',
      isOwnerClaimed: false,
      ownerAdminLabel: 'SOUNDARYA ADMIN',
      pinEnabled: false,
    })
    .onConflictDoNothing();

  // 2. Official Business Settings singleton
  await db
    .insert(businessSettings)
    .values({
      id: 'primary',
      businessName: 'SOUNDARYA RESTAURANT & GRAND LODGE',
      tagline: 'Taste Chikkamagaluru. Stay in Chikkamagaluru.',
      phone: '8262235257',
      whatsappNumber: '918262235257',
      address:
        '8QCC+QU4, Indira Gandhi Road, Opposite KSRTC Bus Stand, Jyothi Nagar, Chikkamagaluru, Karnataka, India – 577101.',
      pinCode: '577101',
      openingTime: '7:00 AM',
      closingTime: '10:00 PM',
      operatingDays: 'Monday to Sunday',
      displayedRating: '3.8',
      displayedReviewCount: 3197,
      googleMapsUrl: 'https://maps.app.goo.gl/iRK2rTgtDi8pWvwQ7?g_st=aw',
      googleReviewsUrl: 'https://maps.app.goo.gl/iRK2rTgtDi8pWvwQ7?g_st=aw',
      activeLanguage: 'en',
      enabledLanguages: ['en', 'kn', 'hi'],
      socialLinks: {},
    })
    .onConflictDoNothing();

  // 3. Exactly 15 individual rooms (ROOM 01 to ROOM 15) with NULL rates (never invented)
  const roomRows = Array.from({ length: 15 }, (_, idx) => {
    const num = idx + 1;
    const code = `ROOM ${String(num).padStart(2, '0')}`;
    return {
      roomNumber: num,
      code,
      name: `Room ${String(num).padStart(2, '0')}`,
      description:
        'Individually managed room at Soundarya Grand Lodge, opposite KSRTC Bus Stand, Chikkamagaluru. Contact the lodge directly for room tariff and current inclusions.',
      imageUrl: null,
      isPhotoIllustrative: false,
      operationalStatus: 'available',
      nightlyRate: null,
      currency: 'INR',
      maxMembers: null,
      maintenanceNotes: null,
    };
  });

  for (const room of roomRows) {
    await db.insert(rooms).values(room).onConflictDoNothing();
  }

  // 4. Menu Categories (no invented menu items or prices!)
  const categories = [
    {
      slug: 'breakfast',
      name: 'Breakfast',
      description: 'South Indian breakfast traditions served fresh each morning.',
      serviceHours: 'From 7:00 AM',
      displayOrder: 1,
    },
    {
      slug: 'lunch',
      name: 'Lunch',
      description: 'Authentic vegetarian meals and North Indian favourites.',
      serviceHours: 'Midday Service',
      displayOrder: 2,
    },
    {
      slug: 'dinner',
      name: 'Dinner',
      description: 'Evening vegetarian dining spanning South and North Indian kitchens.',
      serviceHours: 'Until 10:00 PM',
      displayOrder: 3,
    },
  ];

  for (const cat of categories) {
    await db.insert(menuCategories).values(cat).onConflictDoNothing();
  }

  // 5. Editable Website Content Sections (marked illustrative where generated imagery is used)
  const contentSections = [
    {
      sectionKey: 'home_hero',
      page: 'home',
      title: 'SOUNDARYA RESTAURANT & GRAND LODGE',
      subtitle: 'Taste Chikkamagaluru. Stay in Chikkamagaluru.',
      body: 'Authentic vegetarian flavours and comfortable stays, brought together under one destination.',
      imageUrl: HERO_IMG,
      isIllustrative: true,
    },
    {
      sectionKey: 'home_story_restaurant',
      page: 'home',
      title: 'Soundarya Restaurant',
      subtitle: 'Pure Vegetarian Dining',
      body: 'Savour authentic vegetarian dining and discover the flavours of South India and beyond.',
      imageUrl: BREAKFAST_IMG,
      isIllustrative: true,
    },
    {
      sectionKey: 'home_story_lodge',
      page: 'home',
      title: 'Soundarya Grand Lodge',
      subtitle: '15 Individually Managed Rooms',
      body: 'Discover convenient accommodation in the heart of Chikkamagaluru.',
      imageUrl: LODGE_SUITE_IMG,
      isIllustrative: true,
    },
    {
      sectionKey: 'home_lodge_preview',
      page: 'home',
      title: 'Quiet Comfort Opposite KSRTC Bus Stand',
      subtitle: 'Room 01 through Room 15',
      body: 'Every stay is managed room by room with live date availability, transparent pending confirmation, and direct desk support.',
      imageUrl: LODGE_LOBBY_IMG,
      isIllustrative: true,
    },
    {
      sectionKey: 'home_final_cta',
      page: 'home',
      title: 'Your Taste of Chikkamagaluru. Your Place to Stay.',
      subtitle: 'Open Daily, 7:00 AM to 10:00 PM',
      body: 'Visit us on Indira Gandhi Road, opposite KSRTC Bus Stand, Jyothi Nagar, Chikkamagaluru.',
      imageUrl: null,
      isIllustrative: false,
    },
    {
      sectionKey: 'lodge_hero',
      page: 'lodge',
      title: 'SOUNDARYA GRAND LODGE',
      subtitle: 'Your Comfortable Stay in the Heart of Chikkamagaluru.',
      body: 'Fifteen individually tracked rooms with real-time availability search and owner-confirmed reservations.',
      imageUrl: LODGE_SUITE_IMG,
      isIllustrative: true,
    },
    {
      sectionKey: 'restaurant_hero',
      page: 'restaurant',
      title: 'SOUNDARYA VEGETARIAN RESTAURANT',
      subtitle: 'Authentic Flavours. Memorable Dining.',
      body: 'South Indian breakfast classics and North Indian vegetarian dishes served seven days a week.',
      imageUrl: LUNCH_THALI_IMG,
      isIllustrative: true,
    },
    {
      sectionKey: 'restaurant_dining_feature',
      page: 'restaurant',
      title: 'Evening Table',
      subtitle: 'Pure Vegetarian Dinner',
      body: 'Unwind after travelling through Chikkamagaluru with comforting vegetarian preparations served until 10:00 PM.',
      imageUrl: DINNER_PANEER_IMG,
      isIllustrative: true,
    },
    {
      sectionKey: 'about_intro',
      page: 'about',
      title: 'Discover Soundarya Restaurant & Grand Lodge.',
      subtitle: 'Chikkamagaluru, Karnataka',
      body: 'Located in the heart of Chikkamagaluru, Soundarya Restaurant & Grand Lodge brings together authentic vegetarian dining and comfortable accommodation in one convenient destination. Whether you are visiting for a delicious meal or looking for a place to stay, Soundarya welcomes you with the convenience of food and accommodation under one roof.',
      imageUrl: LODGE_LOBBY_IMG,
      isIllustrative: true,
    },
    {
      sectionKey: 'about_restaurant',
      page: 'about',
      title: 'The Restaurant Experience',
      subtitle: 'Morning, Midday & Evening',
      body: 'Our kitchen is dedicated entirely to vegetarian dining, offering South Indian morning tiffin alongside satisfying North Indian dishes throughout the day.',
      imageUrl: BREAKFAST_IMG,
      isIllustrative: true,
    },
    {
      sectionKey: 'about_lodge',
      page: 'about',
      title: 'The Grand Lodge',
      subtitle: 'Central Convenience',
      body: 'With 15 individually managed rooms situated opposite the KSRTC Bus Stand on Indira Gandhi Road, Soundarya Grand Lodge makes arriving and resting effortless.',
      imageUrl: LODGE_SUITE_IMG,
      isIllustrative: true,
    },
  ];

  for (const section of contentSections) {
    await db
      .insert(websiteContent)
      .values({
        ...section,
        isPublished: true,
        version: 1,
        publishedAt: new Date(),
      })
      .onConflictDoNothing();
  }

  // 6. Seed Media Library catalog only if empty
  const [{ value: existingMediaCount }] = await db
    .select({ value: count() })
    .from(mediaAssets);

  if (existingMediaCount === 0) {
    await db.insert(mediaAssets).values([
      {
        category: 'homepage',
        title: 'Sanctuary Dusk Exterior (Illustrative)',
        altText: 'Architectural exterior twilight mood image illustrating boutique hospitality in Chikkamagaluru',
        url: HERO_IMG,
        mimeType: 'image/jpeg',
        isIllustrative: true,
        isPublished: true,
        uploadedBy: 'SYSTEM',
      },
      {
        category: 'breakfast',
        title: 'South Indian Breakfast Spread (Illustrative)',
        altText: 'Illustrative photograph of masala dosa, idli, sambar, and coconut chutney',
        url: BREAKFAST_IMG,
        mimeType: 'image/jpeg',
        isIllustrative: true,
        isPublished: true,
        uploadedBy: 'SYSTEM',
      },
      {
        category: 'lunch',
        title: 'Vegetarian Thali Presentation (Illustrative)',
        altText: 'Illustrative photograph of an Indian pure vegetarian thali meal',
        url: LUNCH_THALI_IMG,
        mimeType: 'image/jpeg',
        isIllustrative: true,
        isPublished: true,
        uploadedBy: 'SYSTEM',
      },
      {
        category: 'dinner',
        title: 'Evening Paneer Specialty (Illustrative)',
        altText: 'Illustrative photograph of paneer curry and warm butter naan',
        url: DINNER_PANEER_IMG,
        mimeType: 'image/jpeg',
        isIllustrative: true,
        isPublished: true,
        uploadedBy: 'SYSTEM',
      },
      {
        category: 'room_photography',
        title: 'Guest Suite Mood (Illustrative)',
        altText: 'Illustrative interior photograph of a refined boutique guest bedroom',
        url: LODGE_SUITE_IMG,
        mimeType: 'image/jpeg',
        isIllustrative: true,
        isPublished: true,
        uploadedBy: 'SYSTEM',
      },
      {
        category: 'lodge_exterior',
        title: 'Reception Lounge Mood (Illustrative)',
        altText: 'Illustrative interior photograph of a stone and teakwood reception desk',
        url: LODGE_LOBBY_IMG,
        mimeType: 'image/jpeg',
        isIllustrative: true,
        isPublished: true,
        uploadedBy: 'SYSTEM',
      },
    ]);
  }
}

// Allow running directly via `tsx src/db/seed.ts`
const isDirectRun = process.argv[1]?.includes('seed.ts');
if (isDirectRun) {
  runSeed()
    .then(() => {
      console.log('Seed completed cleanly.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
