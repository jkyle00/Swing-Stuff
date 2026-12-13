import logoOnDarkImg from '../assets/brand/swing-haven-logo-on-dark.png';
import heroSwingImg from '../assets/brand/hero-swing.jpg';
import coopCoverImg from '../assets/brand/event-cover-coop.jpg';

export type RoutePath =
  | '/'
  | '/events'
  | '/learn'
  | '/lessons'
  | '/hire'
  | '/volunteers'
  | '/contact'
  | '/join'
  | '/admin';

export interface SwingEvent {
  id: string;
  monthAbbr: string;
  dayNum: string;
  weekdayAbbr: string;
  title: string;
  fullDate: string;
  timeRange: string;
  venue: string;
  address: string;
  subtitle: string;
  description: string;
  coverImage: string;
  facebookUrl: string;
}

export const DEFAULT_EVENT_COVER = coopCoverImg;

export const SITE_INFO = {
  name: 'Swing Haven',
  location: 'Anderson, Indiana',
  tagline: 'Swing dancing in Anderson, Indiana',
  email: 'kyle@swinghavendanceclub.com',
  facebookUrl: 'https://www.facebook.com/share/1JU6Pizcqt/?mibextid=wwXIfr',
  instagramUrl: 'https://www.instagram.com/swinghaven2024',
  logoOnDark: logoOnDarkImg,
  heroImage: heroSwingImg,
};

export const INITIAL_EVENTS: SwingEvent[] = [
  {
    id: 'coop-dec-15',
    monthAbbr: 'Dec',
    dayNum: '15',
    weekdayAbbr: 'Tue',
    title: 'Swing Night at the Coop',
    fullDate: 'Tuesday, December 15, 2026',
    timeRange: '7:00 PM – 9:00 PM',
    venue: 'The Crystal Coop',
    address: '3400 W 53rd St, Anderson, IN 46011-9455, United States',
    subtitle: 'Swing Haven First and Third Tuesdays — Lesson & Social Dance',
    description:
      'Join us at the Crystal Coop for an evening of swing dancing, learning, and community! $10 entry at the door.',
    coverImage: coopCoverImg,
    facebookUrl:
      'https://www.facebook.com/events/the-crystal-coop/swing-night-at-the-coop/1128115863375311/',
  },
];

export const SWING_STYLES = [
  {
    era: '1940s · 6-count',
    name: 'East Coast Swing',
    description:
      'The friendliest place to start. Built on a simple rock step and two triple steps, it fits almost any swing song and is what most beginner lessons teach first.',
  },
  {
    era: 'Late 1920s · 8-count',
    name: 'Lindy Hop',
    description:
      'The original swing dance, born in the ballrooms of Harlem. Its signature move, the swingout, sends partners stretching away and snapping back together.',
  },
  {
    era: '1920s · kicks',
    name: 'Charleston',
    description:
      'Bouncy, playful kicks and swivels. Danced solo, side by side or with a partner, and a natural fit for faster songs.',
  },
  {
    era: '1920s–30s · close embrace',
    name: 'Balboa',
    description:
      'From the crowded ballrooms of Southern California. Small, shuffling footwork danced close together, which makes very fast music feel easy.',
  },
];

export const BASIC_STEPS = [
  {
    counts: '1 – 2',
    name: 'Rock step',
    detail: 'Step back, then replace your weight forward.',
  },
  {
    counts: '3 & 4',
    name: 'Triple step',
    detail: 'Three small quick steps to one side.',
  },
  {
    counts: '5 & 6',
    name: 'Triple step',
    detail: 'Three small quick steps back the other way.',
  },
];

export const LEARN_FAQS = [
  {
    q: 'Do I need a partner?',
    a: 'No. People usually switch partners throughout a lesson and ask different people to dance during the night, so coming alone is completely normal.',
  },
  {
    q: 'Do I need any experience?',
    a: 'No. Everyone on the floor was a beginner once. If you can walk to a beat, you can learn a basic swing step in a few minutes.',
  },
  {
    q: 'What should I wear?',
    a: 'Comfortable clothes you can move in and shoes that stay on your feet and slide a little — smooth-soled flats or sneakers work well. Vintage outfits are fun but never required.',
  },
  {
    q: 'What do “lead” and “follow” mean?',
    a: 'They are the two roles in a partner dance. The lead suggests the next move and the follow responds and adds their own style. Anyone can dance either role.',
  },
  {
    q: 'How do I ask someone to dance?',
    a: 'Just ask: “Would you like to dance?” It’s fine to ask anyone, and it’s always fine to say “no, thank you.” Thank your partner when the song ends.',
  },
];

export const FLOOR_ETIQUETTE = [
  'Ask anyone to dance — and take a “no, thank you” gracefully.',
  'Dance to your partner’s comfort level, not your own.',
  'Watch the space around you and apologize if you bump someone.',
  'Keep lifts and aerials for performances, not the social floor.',
  'Bring water, and a spare shirt if you tend to get warm.',
];

export const LESSON_TYPES = [
  {
    title: 'Private lessons',
    description:
      'One-on-one time with an instructor, for yourself or with a partner, at your own pace.',
  },
  {
    title: 'Group lessons',
    description:
      'Bring your friends, family, coworkers or club and learn to swing together.',
  },
  {
    title: 'Wedding dance lessons',
    description:
      'Getting married? We’ll help you and your partner get ready for your first dance.',
  },
  {
    title: 'Date night',
    description:
      'Looking for something special? Book a lesson for two and make an evening of it.',
  },
];

export const HIRE_EVENT_TYPES = [
  {
    title: 'Corporate events',
    description: 'Company parties, client nights, galas and team outings.',
  },
  {
    title: 'Private parties',
    description: 'Birthdays, anniversaries, receptions and themed nights.',
  },
  {
    title: 'Community events',
    description: 'Festivals, fundraisers, school and civic celebrations.',
  },
];

export const HIRE_OFFERINGS = [
  {
    title: 'A swing dance performance',
    description: 'Dancers who put on a show for your guests.',
  },
  {
    title: 'A lesson for your guests',
    description: 'A short, friendly beginner lesson that gets everyone moving.',
  },
  {
    title: 'Dancers on the floor',
    description: 'Social dancers who mingle and help fill the dance floor.',
  },
];

export const VOLUNTEER_ROLES = [
  'Greeting & check-in',
  'Setup & teardown',
  'DJ / music',
  'Teaching or helping with lessons',
  'Photos & social media',
  'Snacks & hospitality',
];
