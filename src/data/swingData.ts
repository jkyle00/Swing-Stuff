export type DanceEventCategory =
  | 'Social Dances'
  | 'Drop-In Classes'
  | 'Live Big Band'
  | 'Balboa & Blues';

export interface DanceEvent {
  id: string;
  title: string;
  category: DanceEventCategory;
  dateLabel: string;
  timeLabel: string;
  location: string;
  ballroom: string;
  levelNote: string;
  musicDetail: string;
  capacity: number;
  attending: number;
  image?: string;
  imageAlt?: string;
  motifStyle: 'sunburst' | 'chevron' | 'fan';
  summary: string;
  highlights: string[];
  hosts: string;
}

export interface PracticeListing {
  id: string;
  dancer: string;
  role: 'Leader' | 'Follower' | 'Switch';
  style: 'Lindy Hop' | 'Balboa' | 'Solo Jazz & Charleston';
  availability: string;
  level: string;
  note: string;
}

export interface DancePassTier {
  id: string;
  name: string;
  price: string;
  cadence: string;
  summary: string;
  perks: string[];
  featured?: boolean;
}

export const HERO_BALLROOM_IMAGE = '/src/assets/images/hero_swing_ballroom_1797031888507.jpg';

export const INITIAL_DANCE_EVENTS: DanceEvent[] = [
  {
    id: 'ev-1',
    title: 'Friday Night Sunburst Hop & Live Brass',
    category: 'Live Big Band',
    dateLabel: 'Fri, Dec 18',
    timeLabel: '7:30 PM – 11:45 PM',
    location: 'Main Ballroom',
    ballroom: 'The Sunburst Hall · 4,200 sq ft Sprung Oak',
    levelNote: '7:30 PM Beginner Drop-In Included · No Partner Needed',
    musicDetail: 'The Savoy Brass Sextet (130–175 BPM)',
    capacity: 140,
    attending: 96,
    image: '/src/assets/images/social_dance_band_1797031888540.jpg',
    imageAlt: 'Live swing jazz band with brass horns and upright bass performing in an Art Deco ballroom',
    motifStyle: 'sunburst',
    summary:
      'Our flagship Friday evening swing social! Start with a welcoming 45-minute beginner East Coast Swing & Lindy Hop lesson, then dance the night away to live six-piece brass jazz.',
    highlights: [
      '45-minute all-levels intro lesson at 7:30 PM (partner rotation optional)',
      'Three live horn sets interspersed with classic 1930s–1940s vinyl DJs',
      'Midnight birthday jam circle and Shim Sham line dance at 10:30 PM',
    ],
    hosts: 'Clara & Julian (Head Instructors)',
  },
  {
    id: 'ev-2',
    title: 'Tuesday Lindy Hop & Charleston Foundations',
    category: 'Drop-In Classes',
    dateLabel: 'Tue, Dec 22',
    timeLabel: '7:00 PM – 10:00 PM',
    location: 'Mezzanine Studio',
    ballroom: 'East Arched Studio · Full Mirrors & Sprung Maple',
    levelNote: 'All Levels · Two Progressive Tracks + 1 Hr Practice',
    musicDetail: 'Curated Swing Era DJ Sets (125–155 BPM)',
    capacity: 60,
    attending: 41,
    image: '/src/assets/images/swing_lesson_studio_1797031888607.jpg',
    imageAlt: 'Partners smiling and practicing Lindy Hop turns in an Art Deco mirrored dance hall',
    motifStyle: 'fan',
    summary:
      'Build effortless connection, swing-outs, and playful 1920s Charleston footwork in a supportive midweek class followed by an hour of open DJ practice time.',
    highlights: [
      '7:00 PM Track A: Six-Count & Eight-Count Lindy Essentials',
      '8:00 PM Track B: Tuck Turns, Swing-Outs & Tandem Charleston',
      '9:00 PM – 10:00 PM guided practice floor with instructor feedback',
    ],
    hosts: 'Maya & Devon',
  },
  {
    id: 'ev-3',
    title: 'Fast-Floor Balboa & Vintage Shoe Social',
    category: 'Balboa & Blues',
    dateLabel: 'Sat, Dec 26',
    timeLabel: '8:00 PM – 12:00 AM',
    location: 'Parquet Lounge',
    ballroom: 'The Velvet Parlor · Smooth Parquet Floor',
    levelNote: '8:00 PM Balboa Pure-Bal Intro · Intermediate Friendly',
    musicDetail: 'Classic 1940s Uptempo Swing (170–210 BPM)',
    capacity: 75,
    attending: 52,
    image: '/src/assets/images/vintage_swing_shoes_1797031888720.jpg',
    imageAlt: 'Classic two-tone leather spectator swing dance shoes on a brass-inlaid Art Deco parquet floor',
    motifStyle: 'chevron',
    summary:
      'Designed for dancers who love crisp close-embrace footwork and high-tempo big band classics. Leather or suede soles shine on our polished parquet lounge floor.',
    highlights: [
      '8:00 PM Pure-Bal & Come-Around clinic before the social opens',
      'Uptempo Count Basie, Benny Goodman, and Artie Shaw sets',
      'Complimentary sparkling cider and vintage mocktail bar',
    ],
    hosts: 'Nadia & Theo',
  },
  {
    id: 'ev-4',
    title: 'Sunday Afternoon Tea Dance & Vinyl Matinee',
    category: 'Social Dances',
    dateLabel: 'Sun, Dec 27',
    timeLabel: '2:00 PM – 5:30 PM',
    location: 'Main Ballroom',
    ballroom: 'The Sunburst Hall · Sunlit Arched Windows',
    levelNote: 'Open Social · Friendly for First-Time Visitors',
    musicDetail: 'Mid-Tempo Swing & Acoustic Jazz (115–145 BPM)',
    capacity: 90,
    attending: 63,
    motifStyle: 'sunburst',
    summary:
      'A relaxed daytime tea dance with warm sunlight streaming through arched ballroom windows, approachable tempos, and fresh-brewed tea and pastries.',
    highlights: [
      'Comfortable medium tempos ideal for newer Lindy Hoppers',
      'Mix-and-match Snowball Mixer dance at 3:30 PM',
      'Complimentary tea bar and artisanal pastries included',
    ],
    hosts: 'Elena & Marcus',
  },
  {
    id: 'ev-5',
    title: 'New Year’s Eve Gatsby Big Band Ball',
    category: 'Live Big Band',
    dateLabel: 'Thu, Dec 31',
    timeLabel: '8:30 PM – 1:30 AM',
    location: 'Grand Ballroom',
    ballroom: 'The Sunburst Hall & Balcony Mezzanine',
    levelNote: 'Vintage 1920s–1940s Dress Encouraged · All Levels',
    musicDetail: '10-Piece Art Deco Swing Orchestra',
    capacity: 220,
    attending: 184,
    motifStyle: 'chevron',
    summary:
      'Ring in 2027 in full Art Deco splendor! Ten musicians on stage, a classic Tranky Doo community performance, midnight balloon drop, and sparkling toast.',
    highlights: [
      '10-piece swing orchestra playing three full ballroom sets',
      '8:30 PM Beginner Lindy Hop & Charleston crash course',
      'Midnight countdown toast and late-night blues & slow-drag set',
    ],
    hosts: 'Swing Haven All-Stars',
  },
  {
    id: 'ev-6',
    title: 'Solo Jazz & Shim Sham Workshop Night',
    category: 'Drop-In Classes',
    dateLabel: 'Wed, Jan 6',
    timeLabel: '7:15 PM – 9:30 PM',
    location: 'Mezzanine Studio',
    ballroom: 'East Arched Studio',
    levelNote: 'Solo Footwork · Zero Partner Experience Needed',
    musicDetail: 'Classic Harlem Renaissance & Savoy Jazz',
    capacity: 50,
    attending: 34,
    motifStyle: 'fan',
    summary:
      'Master iconic solo jazz steps—Suzie Q, Boogie Backs, Shorty George, and the full Shim Sham routine—so you feel confident on any social dance floor.',
    highlights: [
      'Break down musicality, rhythm breaks, and styling',
      'Learn the complete Shim Sham choreography danced worldwide',
      'Open jam circle during the final 30 minutes',
    ],
    hosts: 'Camille R.',
  },
];

export const INITIAL_PRACTICE_BOARD: PracticeListing[] = [
  {
    id: 'pr-1',
    dancer: 'Hannah K.',
    role: 'Follower',
    style: 'Lindy Hop',
    availability: 'Tuesday & Friday Evenings',
    level: 'Intermediate (1.5 yrs)',
    note: 'Looking for a practice partner to drill 8-count swing-outs, inside turns, and musicality transitions before Friday socials.',
  },
  {
    id: 'pr-2',
    dancer: 'Marcus & Devon',
    role: 'Switch',
    style: 'Balboa',
    availability: 'Saturday Afternoons',
    level: 'Beginner-Intermediate',
    note: 'Working on Bal-Swing toss-outs and uphill basics at 180+ BPM. Happy to trade leading and following.',
  },
  {
    id: 'pr-3',
    dancer: 'Liam T.',
    role: 'Leader',
    style: 'Lindy Hop',
    availability: 'Sunday Tea Dance',
    level: '6 Months Dancing',
    note: 'Recently completed the Foundations series and hoping to meet other newer dancers to practice comfortably before the live band nights.',
  },
  {
    id: 'pr-4',
    dancer: 'Sonia V.',
    role: 'Switch',
    style: 'Solo Jazz & Charleston',
    availability: 'Wednesday Nights',
    level: 'Open Level',
    note: 'Drilling the Tranky Doo and Big Apple routines ahead of the winter exchange weekend. Always glad to share rhythms!',
  },
];

export const DANCE_PASS_TIERS: DancePassTier[] = [
  {
    id: 'dropin',
    name: 'Single Night Dance Pass',
    price: '$18',
    cadence: 'Per Social Evening',
    summary:
      'Everything you need for a great night out: includes our 45-minute beginner drop-in lesson, full evening social dancing, and live band or vinyl DJ sets.',
    perks: [
      'Includes the pre-dance beginner lesson (no partner required)',
      'Full access to the 4,200 sq ft sprung oak ballroom floor',
      'Complimentary ice water station & coat check',
      'Valid for any Friday Social, Sunday Tea Dance, or Tuesday Class',
    ],
  },
  {
    id: 'monthly',
    name: 'Monthly Haven Pass',
    price: '$65',
    cadence: 'Per Month · Cancel Anytime',
    summary:
      'Built for regular swing dancers who want unlimited weekly social dances, Tuesday progressive class tracks, and priority entry on Live Big Band nights.',
    perks: [
      'Unlimited entry to all Friday socials & Sunday tea dances',
      'Full 4-week Tuesday progressive Lindy Hop & Charleston series',
      'Priority check-in on sold-out Live Big Band & New Year’s nights',
      'Bring one first-time friend free each month',
    ],
    featured: true,
  },
];

export const FLOOR_ETIQUETTE = [
  {
    number: '01',
    title: 'No Partner Required',
    description:
      'Most dancers arrive solo. We rotate partners during classes and encourage mixing across the floor—so whether you lead, follow, or switch, you will dance all night.',
  },
  {
    number: '02',
    title: 'Safe Floorcraft & Spacing',
    description:
      'Keep steps compact when the floor is lively, protect your partner from collisions, and save aerials strictly for supervised jam circles.',
  },
  {
    number: '03',
    title: 'Ask Freely, Decline Kindly',
    description:
      'Anyone can invite anyone to dance regardless of role. A warm "no thank you" or "I’m resting this song" is always respected without explanation.',
  },
  {
    number: '04',
    title: 'Floor-Friendly Shoes',
    description:
      'Please wear clean, non-marking leather, suede, or smooth-soled sneakers to keep our sprung hardwood floor fast, smooth, and joyful for everyone.',
  },
];

export const DANCER_TESTIMONIALS = [
  {
    quote:
      'I walked into my first Friday night knowing zero swing steps and without a partner. Forty-five minutes later I was laughing through my first Lindy turn to a live horn section.',
    author: 'Rachel M.',
    meta: 'Follower · Dancing 14 Months · Friday Social Regular',
  },
  {
    quote:
      'The sprung oak floor and Art Deco acoustics make Swing Haven Social feel like stepping straight into the Savoy Ballroom—with the friendliest community in town.',
    author: 'Thomas & Priya K.',
    meta: 'Lead & Follow · Monthly Haven Pass Members',
  },
];
