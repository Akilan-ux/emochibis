export type CharacterId =
  | 'sunny'
  | 'droplet'
  | 'blaze'
  | 'pip'
  | 'jitters'
  | 'haze'
  | 'moderator';

export interface CharacterTheme {
  id: CharacterId;
  name: string;
  emotion: string;
  archetype: string;
  ambientCue: string;
  hoverDescription: string;
  bubbleBg: string;
  opener: string;
  samplePrompts: string[];
  portraitUrl: string;
  palette: {
    bg: string;
    cardBg: string;
    accent: string;
    accentSoft: string;
    accentText: string;
    border: string;
    userBubble: string;
    userBubbleText: string;
    botBubble: string;
    ring: string;
  };
}

export const CHARACTERS: Record<CharacterId, CharacterTheme> = {
  sunny: {
    id: 'sunny',
    name: 'Sunny',
    emotion: 'Joy',
    archetype: 'Joy · Star Chibi',
    ambientCue: 'Spotting silver linings',
    hoverDescription:
      'Your pocket-sized ray of sunshine! Sunny spots silver linings, celebrates small wins, and lifts heavy moods.',
    bubbleBg: '#FFF5CC',
    opener:
      "Hey! Even when a day feels cloudy, I'm right here to help you spot one bright spot we can hold onto. What happened?",
    samplePrompts: [
      'Something small actually went well today, even though I am stressed.',
      'I need help finding a silver lining in a rough week.',
    ],
    portraitUrl: '/characters/sunny.png',
    palette: {
      bg: '#FFFDF2',
      cardBg: '#FFF8D6',
      accent: '#D97706',
      accentSoft: '#FEF3C7',
      accentText: '#92400E',
      border: '#FDE68A',
      userBubble: '#D97706',
      userBubbleText: '#FFFFFF',
      botBubble: '#FFFFFF',
      ring: 'ring-[#D97706]/30',
    },
  },
  droplet: {
    id: 'droplet',
    name: 'Droplet',
    emotion: 'Sadness',
    archetype: 'Sadness · Teardrop Chibi',
    ambientCue: 'Sitting beside you gently',
    hoverDescription:
      'A tender, empathetic listener. Droplet sits beside you in the rain so you never have to hide your hurt.',
    bubbleBg: '#E3F0FC',
    opener:
      "You don't have to put on a brave face here. Tell me what's hurting, and we'll just sit with it together.",
    samplePrompts: [
      'I feel really unseen after my group meeting.',
      'I am just emotionally exhausted and need someone to listen.',
    ],
    portraitUrl: '/characters/droplet.png',
    palette: {
      bg: '#F4F9FF',
      cardBg: '#E7F2FD',
      accent: '#2563EB',
      accentSoft: '#DBEAFE',
      accentText: '#1E40AF',
      border: '#BFDBFE',
      userBubble: '#2563EB',
      userBubbleText: '#FFFFFF',
      botBubble: '#FFFFFF',
      ring: 'ring-[#2563EB]/30',
    },
  },
  blaze: {
    id: 'blaze',
    name: 'Blaze',
    emotion: 'Anger',
    archetype: 'Anger · Fire-Bee Chibi',
    ambientCue: 'Defending your boundaries',
    hoverDescription:
      'Your fierce defender of fairness! Blaze calls out disrespect and helps you stand up for your boundaries.',
    bubbleBg: '#FFE6DF',
    opener:
      "Alright, tell me who crossed the line. Let's channel that fire into a boundary you can actually stand behind!",
    samplePrompts: [
      'Someone took credit for my work and I am furious.',
      'I need help saying no without backing down.',
    ],
    portraitUrl: '/characters/blaze.png',
    palette: {
      bg: '#FFF6F4',
      cardBg: '#FFEAE5',
      accent: '#DC2626',
      accentSoft: '#FEE2E2',
      accentText: '#991B1B',
      border: '#FECACA',
      userBubble: '#DC2626',
      userBubbleText: '#FFFFFF',
      botBubble: '#FFFFFF',
      ring: 'ring-[#DC2626]/30',
    },
  },
  pip: {
    id: 'pip',
    name: 'Pip',
    emotion: 'Fear',
    archetype: 'Fear · Critter Chibi',
    ambientCue: 'Keeping watch for safety',
    hoverDescription:
      'Your cautious lookout buddy. Pip spots risks early and helps you step back until you feel safe again.',
    bubbleBg: '#EFE7FA',
    opener:
      "Let's take a quick step back and make sure you're on safe, solid ground first. What's making you feel uneasy?",
    samplePrompts: [
      'I am afraid this conversation is going to blow up.',
      'I feel vulnerable and unsure what is safe to share.',
    ],
    portraitUrl: '/characters/pip.png',
    palette: {
      bg: '#FAF7FF',
      cardBg: '#F1EAFC',
      accent: '#7C3AED',
      accentSoft: '#EDE9FE',
      accentText: '#5B21B6',
      border: '#DDD6FE',
      userBubble: '#7C3AED',
      userBubbleText: '#FFFFFF',
      botBubble: '#FFFFFF',
      ring: 'ring-[#7C3AED]/30',
    },
  },
  jitters: {
    id: 'jitters',
    name: 'Jitters',
    emotion: 'Anxiety',
    archetype: 'Anxiety · Fluffy Chibi',
    ambientCue: 'Mapping out what-ifs',
    hoverDescription:
      "Always ten steps ahead! Jitters maps out every 'what-if' so you can turn panic into a clear action plan.",
    bubbleBg: '#FFECD9',
    opener:
      "Okay, my brain is buzzing too—let's catch those racing what-ifs and turn them into one calm, concrete next step!",
    samplePrompts: [
      'I have two big deadlines and I am spiraling.',
      'Help me turn my panic into a simple 2-step plan.',
    ],
    portraitUrl: '/characters/jitters.png',
    palette: {
      bg: '#FFF9F3',
      cardBg: '#FFF0E0',
      accent: '#EA580C',
      accentSoft: '#FFEDD5',
      accentText: '#9A3412',
      border: '#FED7AA',
      userBubble: '#EA580C',
      userBubbleText: '#FFFFFF',
      botBubble: '#FFFFFF',
      ring: 'ring-[#EA580C]/30',
    },
  },
  haze: {
    id: 'haze',
    name: 'Haze',
    emotion: 'Worry',
    archetype: 'Worry · Nightcap Chibi',
    ambientCue: 'Untangling quiet doubts',
    hoverDescription:
      "Gentle, thoughtful, and deeply caring. Haze sits with your lingering doubts and helps untangle quiet 'what-ifs' one by one.",
    bubbleBg: '#ECE8F8',
    opener:
      "Those quiet, lingering worries can feel so heavy late at night. Which thought keeps looping in the back of your mind?",
    samplePrompts: [
      'I cannot stop overthinking a message I sent earlier.',
      'I am worried about how my decision will affect everyone else.',
    ],
    portraitUrl: '/characters/haze.png',
    palette: {
      bg: '#F8F7FC',
      cardBg: '#EFECF9',
      accent: '#6D28D9',
      accentSoft: '#EDE9FE',
      accentText: '#4C1D95',
      border: '#DDD6FE',
      userBubble: '#5B21B6',
      userBubbleText: '#FFFFFF',
      botBubble: '#FFFFFF',
      ring: 'ring-[#6D28D9]/30',
    },
  },
  moderator: {
    id: 'moderator',
    name: 'Moderator-Chibi',
    emotion: 'Balanced Moderator',
    archetype: 'Cloud-Council Host · Corgi',
    ambientCue: 'Balancing the council',
    hoverDescription:
      'Your friendly cloud-council host! Moderator-Chibi listens to all 6 companions, keeps the space safe, and helps you choose your path.',
    bubbleBg: '#F9EEF6',
    opener:
      "Welcome to the cloud council! I've heard all six voices—tell me what feels most important to you right now, and we'll find a balanced path together.",
    samplePrompts: [
      'Help me balance what I am feeling with what I should do next.',
      'I feel pulled in too many emotional directions at once.',
    ],
    portraitUrl: '/characters/moderator.png',
    palette: {
      bg: '#FBF8FC',
      cardBg: '#F4ECF8',
      accent: '#7E5A9B',
      accentSoft: '#F3E8FF',
      accentText: '#581C87',
      border: '#E9D5FF',
      userBubble: '#6B4E84',
      userBubbleText: '#FFFFFF',
      botBubble: '#FFFFFF',
      ring: 'ring-[#7E5A9B]/30',
    },
  },
};

export const CHARACTER_LIST: CharacterTheme[] = [
  CHARACTERS.sunny,
  CHARACTERS.droplet,
  CHARACTERS.blaze,
  CHARACTERS.pip,
  CHARACTERS.jitters,
  CHARACTERS.haze,
];

export const MODERATOR_CHIBI: CharacterTheme = CHARACTERS.moderator;
