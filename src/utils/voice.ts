import { CharacterId } from '../data/characters';

export interface CharacterVoiceConfig {
  voiceId: string;
  baseStyle: string;
  emotionStyle: string;
}

export const CHARACTER_VOICES: Record<CharacterId, CharacterVoiceConfig> = {
  sunny: {
    voiceId: 'Puck',
    baseStyle: 'bright, bubbly, cheerful, enthusiastic',
    emotionStyle: 'joyful, warm, uplifting, sparkling optimism',
  },
  droplet: {
    voiceId: 'Aoede',
    baseStyle: 'soft, gentle, empathetic, tender',
    emotionStyle: 'compassionate, soothing, unhurried sadness',
  },
  blaze: {
    voiceId: 'Fenrir',
    baseStyle: 'fierce, bold, punchy, protective',
    emotionStyle: 'fiery, assertive, boundary-defending anger',
  },
  pip: {
    voiceId: 'Leda',
    baseStyle: 'cautious, timid, wide-eyed, protective',
    emotionStyle: 'nervous, watchful, gentle fear',
  },
  jitters: {
    voiceId: 'Zephyr',
    baseStyle: 'fast-paced, energetic, earnest, wired',
    emotionStyle: 'anxious, buzzing, action-oriented urgency',
  },
  haze: {
    voiceId: 'Charon',
    baseStyle: 'quiet, thoughtful, hushed, reflective',
    emotionStyle: 'lingering worry, gentle overthinking',
  },
  moderator: {
    voiceId: 'Kore',
    baseStyle: 'warm, calm, poised, reassuring',
    emotionStyle: 'balanced, grounding, empathetic moderator',
  },
};

export interface SpeechMetadata {
  text: string;
  emotionStyle: string;
}

// 1-sample silent WAV to unlock HTMLAudioElement synchronously inside user click gestures
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

let sharedAudio: HTMLAudioElement | null = null;
let activeBlobUrl: string | null = null;
let sequenceCancelled = false;

function getSharedAudio(): HTMLAudioElement {
  if (!sharedAudio) {
    sharedAudio = new Audio();
  }
  return sharedAudio;
}

function unlockAudioElementSync() {
  try {
    const audio = getSharedAudio();
    audio.src = SILENT_WAV_DATA_URI;
    const p = audio.play();
    if (p) {
      p.then(() => audio.pause()).catch(() => {});
    }
  } catch {
    // Ignore unlock errors
  }
}

export function stopSpeaking() {
  sequenceCancelled = true;
  if (sharedAudio) {
    sharedAudio.onended = null;
    sharedAudio.onerror = null;
    sharedAudio.pause();
    sharedAudio.removeAttribute('src');
    sharedAudio.load();
  }
  if (activeBlobUrl) {
    URL.revokeObjectURL(activeBlobUrl);
    activeBlobUrl = null;
  }
}

function base64WavToBlobUrl(base64Data: string, mimeType = 'audio/wav'): string {
  const binary = atob(base64Data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

async function fetchCharacterTtsBlobUrl(
  characterId: CharacterId,
  rawText: string,
  voiceMap: Record<CharacterId, CharacterVoiceConfig> = CHARACTER_VOICES,
  onError?: (msg: string) => void
): Promise<string | null> {
  const cleanText = rawText.replace(/[\u{1F300}-\u{1FAFF}]/gu, '').trim();
  if (!cleanText) return null;

  const voice = voiceMap[characterId] || CHARACTER_VOICES.moderator;
  const speechMetadata: SpeechMetadata = {
    text: cleanText,
    emotionStyle: `${voice.baseStyle}; ${voice.emotionStyle}`,
  };

  const storedKey =
    typeof window !== 'undefined' ? window.localStorage.getItem('emochi_gemini_api_key') || '' : '';

  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(storedKey ? { 'x-gemini-api-key': storedKey } : {}),
    },
    body: JSON.stringify({
      characterId,
      voiceId: voice.voiceId,
      speechMetadata,
    }),
  });

  if (!res.ok) {
    const errPayload = await res.json().catch(() => ({}));
    const msg = errPayload?.error || `TTS failed (${res.status})`;
    console.error('[Emochi TTS]', msg);
    onError?.(msg);
    return null;
  }

  const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
  if (!data?.audioBase64) return null;
  return base64WavToBlobUrl(data.audioBase64, data.mimeType || 'audio/wav');
}

function playBlobUrl(blobUrl: string, onError?: (msg: string) => void): Promise<void> {
  return new Promise((resolve) => {
    const audio = getSharedAudio();
    if (activeBlobUrl && activeBlobUrl !== blobUrl) {
      URL.revokeObjectURL(activeBlobUrl);
    }
    activeBlobUrl = blobUrl;
    audio.src = blobUrl;

    const cleanup = () => {
      audio.onended = null;
      audio.onerror = null;
      if (activeBlobUrl === blobUrl) {
        URL.revokeObjectURL(blobUrl);
        activeBlobUrl = null;
      } else {
        URL.revokeObjectURL(blobUrl);
      }
      resolve();
    };

    audio.onended = cleanup;
    audio.onerror = () => {
      onError?.('Audio playback failed in browser.');
      cleanup();
    };
    audio.play().catch((err) => {
      console.error('[Emochi TTS play error]', err);
      onError?.(err?.message || 'Browser blocked audio playback.');
      cleanup();
    });
  });
}

export async function speakAsCharacter(
  characterId: CharacterId,
  rawText: string,
  voiceMap: Record<CharacterId, CharacterVoiceConfig> = CHARACTER_VOICES,
  onError?: (msg: string) => void
): Promise<void> {
  if (typeof window === 'undefined') return;
  stopSpeaking();
  sequenceCancelled = false;
  unlockAudioElementSync();

  try {
    const blobUrl = await fetchCharacterTtsBlobUrl(characterId, rawText, voiceMap, onError);
    if (!blobUrl || sequenceCancelled) {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      return;
    }
    await playBlobUrl(blobUrl, onError);
  } catch (err) {
    console.error('[Emochi TTS]', err);
    onError?.('Could not reach Gemini TTS service.');
  }
}

export async function speakSequence(
  items: Array<{ characterId: CharacterId; text: string }>,
  onActiveChange?: (characterId: CharacterId | null) => void,
  voiceMap: Record<CharacterId, CharacterVoiceConfig> = CHARACTER_VOICES,
  onError?: (msg: string) => void
): Promise<void> {
  if (typeof window === 'undefined' || items.length === 0) {
    onActiveChange?.(null);
    return;
  }

  stopSpeaking();
  sequenceCancelled = false;
  unlockAudioElementSync();

  let nextPromise: Promise<string | null> | null = fetchCharacterTtsBlobUrl(
    items[0].characterId,
    items[0].text,
    voiceMap,
    onError
  );

  for (let i = 0; i < items.length; i++) {
    if (sequenceCancelled) break;
    const item = items[i];
    onActiveChange?.(item.characterId);

    try {
      const blobUrl = await nextPromise;
      if (sequenceCancelled) {
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        break;
      }

      // Prefetch the next character's TTS audio while the current one plays
      if (i + 1 < items.length) {
        const nextItem = items[i + 1];
        nextPromise = fetchCharacterTtsBlobUrl(
          nextItem.characterId,
          nextItem.text,
          voiceMap,
          onError
        );
      } else {
        nextPromise = null;
      }

      if (blobUrl) {
        await playBlobUrl(blobUrl, onError);
      }
    } catch {
      // Continue to next item
    }
  }

  onActiveChange?.(null);
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function startListening(
  onTranscript: (text: string) => void,
  onEnd: () => void,
  onError?: (msg: string) => void
): () => void {
  const w = window as unknown as {
    SpeechRecognition?: new () => {
      lang: string;
      interimResults: boolean;
      continuous: boolean;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: (e: { error: string }) => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    webkitSpeechRecognition?: new () => {
      lang: string;
      interimResults: boolean;
      continuous: boolean;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: (e: { error: string }) => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
  };

  const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Rec) {
    onError?.('Speech recognition is not supported in this browser. Try Chrome or Edge.');
    onEnd();
    return () => {};
  }

  const recognition = new Rec();
  recognition.lang = 'en-US';
  recognition.interimResults = true;
  recognition.continuous = false;

  recognition.onresult = (event) => {
    let transcript = '';
    for (let i = 0; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
    }
    onTranscript(transcript.trim());
  };

  recognition.onerror = (event) => {
    if (event.error === 'not-allowed') {
      onError?.('Microphone permission denied. Please allow mic access in your browser.');
    }
    onEnd();
  };

  recognition.onend = () => onEnd();
  recognition.start();

  return () => {
    try {
      recognition.stop();
    } catch {
      // ignore
    }
  };
}
