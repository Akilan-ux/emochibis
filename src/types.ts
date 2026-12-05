import { CharacterId } from './data/characters';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  isDemo: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  characterId: CharacterId;
  timestamp: number;
}

export interface EmotionalTelemetry {
  primary_emotion: string;
  conflict_domain: string;
  unmet_need: string;
  ready_for_peer_handoff: boolean;
  recommended_peer: CharacterId;
  crisis_detected: boolean;
  signal_note: string;
}

export interface SessionSummary {
  headline: string;
  patternObserved: string;
  takeaway: string;
  mostHelpfulCharacter: CharacterId;
}
