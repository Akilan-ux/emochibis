import React, { useEffect, useRef, useState } from 'react';
import { CHARACTERS, CharacterId } from '../data/characters';
import { AuthUser, ChatMessage, EmotionalTelemetry, SessionSummary } from '../types';
import {
  CHARACTER_VOICES,
  isSpeechRecognitionSupported,
  speakAsCharacter,
  startListening,
  stopSpeaking,
} from '../utils/voice';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  BrainCircuit,
  FileHeart,
  Key,
  Loader2,
  Mic,
  MicOff,
  PhoneCall,
  Send,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface FocusRoomProps {
  initialCharacterId: CharacterId;
  initialUserMessage?: string;
  onExit: () => void;
  apiKey: string;
  authToken: string;
  user: AuthUser;
  onOpenSettings: () => void;
  isLiveMode: boolean;
}

export const FocusRoom: React.FC<FocusRoomProps> = ({
  initialCharacterId,
  initialUserMessage,
  onExit,
  apiKey,
  authToken,
  user,
  onOpenSettings,
  isLiveMode,
}) => {
  const [activeId, setActiveId] = useState<CharacterId>(initialCharacterId);
  const [visitedIds, setVisitedIds] = useState<CharacterId[]>([initialCharacterId]);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'opener-0',
      role: 'assistant',
      content: CHARACTERS[initialCharacterId].opener,
      characterId: initialCharacterId,
      timestamp: Date.now(),
    },
  ]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [insightOpen, setInsightOpen] = useState(false);
  const [telemetryHistory, setTelemetryHistory] = useState<EmotionalTelemetry[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [dismissedHandoffTurn, setDismissedHandoffTurn] = useState<number>(-1);

  const [summaryModalOpen, setSummaryModalOpen] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryData, setSummaryData] = useState<SessionSummary | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [characterVoices] = useState(CHARACTER_VOICES);
  const [isListening, setIsListening] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const autoSentRef = useRef(false);
  const stopListenRef = useRef<(() => void) | null>(null);
  const character = CHARACTERS[activeId];
  const latestTelemetry = telemetryHistory[telemetryHistory.length - 1] || null;
  const crisisDetected = telemetryHistory.some((t) => t.crisis_detected);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  // Load saved conversation history from SQLite so the room is context-aware
  useEffect(() => {
    if (!authToken) return;
    fetch(`/api/history?characterId=${initialCharacterId}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.messages && data.messages.length > 0) {
          const loaded: ChatMessage[] = data.messages.map(
            (m: { id: number; role: 'user' | 'assistant'; content: string; character_id: CharacterId; created_at: string }) => ({
              id: `db-${m.id}`,
              role: m.role,
              content: m.content,
              characterId: m.character_id,
              timestamp: new Date(m.created_at).getTime() || Date.now(),
            })
          );
          setMessages([
            ...loaded,
            {
              id: `welcome-back-${Date.now()}`,
              role: 'assistant',
              content: `Welcome back, ${user.name}. I remember what we talked about—how are you feeling right now?`,
              characterId: initialCharacterId,
              timestamp: Date.now(),
            },
          ]);
        }
      })
      .catch(() => {});
    return () => stopSpeaking();
  }, [authToken, initialCharacterId, user.name]);

  const toggleMic = () => {
    if (isListening) {
      stopListenRef.current?.();
      setIsListening(false);
      return;
    }
    setIsListening(true);
    stopListenRef.current = startListening(
      (text) => setInput(text),
      () => setIsListening(false)
    );
  };

  useEffect(() => {
    if (initialUserMessage && !autoSentRef.current) {
      autoSentRef.current = true;
      void sendMessage(initialUserMessage);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePeerHandoff = (peerId: CharacterId) => {
    const nextChar = CHARACTERS[peerId];
    setActiveId(peerId);
    setVisitedIds((prev) => (prev.includes(peerId) ? prev : [...prev, peerId]));
    setDismissedHandoffTurn(telemetryHistory.length);
    setMessages((prev) => [
      ...prev,
      {
        id: `handoff-${Date.now()}`,
        role: 'assistant',
        content: `Hi—${character.name} filled me in gently. ${nextChar.opener}`,
        characterId: peerId,
        timestamp: Date.now(),
      },
    ]);
  };

  const runBackgroundTelemetry = async (charId: CharacterId, userText: string, turnCount: number) => {
    setIsAnalyzing(true);
    try {
      const res = await fetch('/api/telemetry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          ...(apiKey ? { 'x-gemini-api-key': apiKey } : {}),
        },
        body: JSON.stringify({
          characterId: charId,
          userMessage: userText,
          historyLength: turnCount,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.telemetry) {
          setTelemetryHistory((prev) => [...prev, data.telemetry]);
        }
      }
    } catch {
      // Silent background telemetry should never disrupt the foreground conversation
    } finally {
      setIsAnalyzing(false);
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || isStreaming || crisisDetected) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      characterId: activeId,
      timestamp: Date.now(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!textOverride) setInput('');
    setIsStreaming(true);

    // Loop 2: Silent Emotional State Inference (async, non-blocking)
    const userTurnCount = nextMessages.filter((m) => m.role === 'user').length;
    void runBackgroundTelemetry(activeId, trimmed, userTurnCount);

    // Loop 1: Foreground Character Streaming
    const assistantMsgId = `assistant-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        characterId: activeId,
        timestamp: Date.now(),
      },
    ]);

    let fullReplyText = '';
    try {
      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          ...(apiKey ? { 'x-gemini-api-key': apiKey } : {}),
        },
        body: JSON.stringify({
          characterId: activeId,
          messages: nextMessages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      if (!response.body) {
        throw new Error('No response stream');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const clean = line.replace(/^data:\s*/, '').trim();
          if (!clean) continue;
          try {
            const payload = JSON.parse(clean);
            if (payload.text) {
              fullReplyText += payload.text;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId ? { ...m, content: m.content + payload.text } : m
                )
              );
            } else if (payload.error) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        content: `I ran into a connection issue (${payload.error}). Check your Gemini API key or switch to Demo Mode in settings.`,
                      }
                    : m
                )
              );
            }
          } catch {
            // ignore partial JSON chunks
          }
        }
      }
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? { ...m, content: 'Unable to reach the EmoChi server right now. Please make sure the backend is running.' }
            : m
        )
      );
    } finally {
      setIsStreaming(false);
      if (autoSpeak && fullReplyText.trim()) {
        void speakAsCharacter(activeId, fullReplyText, characterVoices);
      }
    }
  };

  const handleEndAndReflect = async () => {
    setSummaryModalOpen(true);
    setSummaryLoading(true);
    try {
      const res = await fetch('/api/summary', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { 'x-gemini-api-key': apiKey } : {}),
        },
        body: JSON.stringify({
          characterId: activeId,
          messages,
          telemetryHistory,
          visitedCharacters: visitedIds,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setSummaryData(data.summary);
      }
    } finally {
      setSummaryLoading(false);
    }
  };

  const showPeerHandoffBanner =
    !crisisDetected &&
    latestTelemetry &&
    latestTelemetry.ready_for_peer_handoff &&
    latestTelemetry.recommended_peer !== activeId &&
    CHARACTERS[latestTelemetry.recommended_peer] &&
    dismissedHandoffTurn !== telemetryHistory.length;

  const recommendedPeer =
    latestTelemetry && CHARACTERS[latestTelemetry.recommended_peer]
      ? CHARACTERS[latestTelemetry.recommended_peer]
      : null;

  return (
    <div
      style={{
        backgroundImage:
          "linear-gradient(180deg, rgba(22, 30, 74, 0.55) 0%, rgba(28, 38, 86, 0.45) 60%, rgba(42, 26, 72, 0.65) 100%), url('/bg-twilight-moon.png')",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
      className="min-h-screen flex items-center justify-center p-3 sm:p-6 backdrop-blur-sm"
    >
      {/* Zoomed-In Split-Screen Spotlight Box */}
      <div className="animate-zoom-spotlight relative w-full max-w-5xl h-[88vh] rounded-3xl overflow-hidden shadow-2xl border border-white/30 bg-white/10 backdrop-blur-md grid grid-cols-1 md:grid-cols-12">
        {/* Left Panel: Character Spotlight with Unique Emotion Animation */}
        <div
          style={{
            background: `radial-gradient(circle at 50% 45%, rgba(255,255,255,0.28) 0%, rgba(74, 98, 152, 0.72) 55%, rgba(36, 48, 92, 0.92) 100%)`,
          }}
          className="md:col-span-5 flex flex-col items-center justify-between p-5 sm:p-7 text-white relative border-b md:border-b-0 md:border-r border-white/20"
        >
          <div className="w-full flex items-center justify-between gap-2">
            <button
              onClick={onExit}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-3 py-1 text-xs font-medium text-white transition cursor-pointer"
              title="Back to all companions"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Chibis</span>
            </button>

            <span className="rounded-full bg-white/15 border border-white/25 px-2.5 py-0.5 text-[11px] font-semibold">
              {character.emotion} · AI Agent
            </span>
          </div>

          {/* Spotlighted Character Performing Unique Emotion Animation */}
          <div className="flex flex-col items-center justify-center my-2 relative">
            <div className="absolute w-52 h-52 rounded-full bg-white/20 blur-2xl pointer-events-none" />
            <img
              src={character.portraitUrl}
              alt={character.name}
              className={`relative z-10 w-40 h-40 sm:w-52 sm:h-52 object-contain select-none [mask-image:radial-gradient(closest-side,black_76%,transparent_100%)] animate-emotion-${activeId}`}
            />
            <h1 className="relative z-10 font-chibi text-2xl sm:text-3xl font-bold text-white drop-shadow-sm mt-2">
              {character.name}
            </h1>
            <p className="relative z-10 text-xs sm:text-sm text-white/85 mt-0.5 text-center">
              {isStreaming ? `${character.name} is thinking…` : character.ambientCue}
            </p>
          </div>

          {/* Spotlight Controls */}
          <div className="w-full flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={() => {
                if (autoSpeak) stopSpeaking();
                setAutoSpeak((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                autoSpeak
                  ? 'bg-amber-300 text-stone-900 border-amber-200'
                  : 'bg-white/15 text-white border-white/25 hover:bg-white/25'
              }`}
              title={autoSpeak ? 'Auto-voice replies ON' : 'Auto-voice replies OFF'}
            >
              {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>{autoSpeak ? 'Voice On' : 'Muted'}</span>
            </button>

            <button
              onClick={handleEndAndReflect}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-medium text-white transition cursor-pointer"
            >
              <FileHeart className="w-3.5 h-3.5" />
              <span>End &amp; Reflect</span>
            </button>
          </div>
        </div>

        {/* Right Panel: Chat Session */}
        <div
          style={{ backgroundColor: character.palette.bg }}
          className="md:col-span-7 flex flex-col min-h-0 relative"
        >
          {/* Compact Chat Header + Top-Right Close X */}
          <header
            style={{ borderColor: character.palette.border }}
            className="px-4 sm:px-5 h-14 shrink-0 flex items-center justify-between gap-2 bg-white/85 backdrop-blur-md border-b"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                style={{
                  backgroundColor: character.palette.accentSoft,
                  color: character.palette.accentText,
                }}
                className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold truncate"
              >
                {character.archetype}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setInsightOpen((v) => !v)}
                style={
                  insightOpen
                    ? {
                        backgroundColor: character.palette.accentSoft,
                        color: character.palette.accentText,
                        borderColor: character.palette.border,
                      }
                    : undefined
                }
                className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50 transition cursor-pointer"
              >
                <BrainCircuit className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Insights</span>
                {isAnalyzing && <Loader2 className="w-3 h-3 animate-spin" />}
              </button>

              <button
                onClick={onOpenSettings}
                className="p-1.5 rounded-full border border-stone-200 bg-white text-stone-600 hover:bg-stone-50 transition cursor-pointer"
                title={isLiveMode ? 'Gemini Live Connected' : 'Demo Mode — Add API Key'}
              >
                <Key className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={onExit}
                className="p-1.5 rounded-full bg-amber-300 hover:bg-amber-400 text-stone-900 transition cursor-pointer shadow-xs"
                title="Close chat & return to council"
                aria-label="Close chat"
              >
                <X className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>
          </header>

      {/* Crisis Override Banner */}
      {crisisDetected && (
        <div className="bg-rose-950 text-rose-50 px-4 py-4 border-b border-rose-800">
          <div className="max-w-3xl mx-auto flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" />
            <div className="space-y-1.5 text-sm">
              <p className="font-semibold text-white">
                You don&apos;t have to carry this alone — immediate human support is available right now.
              </p>
              <p className="text-rose-200 text-xs leading-relaxed">
                EmoChi is an AI companion for everyday friction and cannot provide crisis care. Please reach out to a trained, confidential supporter:
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <a
                  href="tel:988"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white text-rose-950 px-3.5 py-1.5 text-xs font-semibold hover:bg-rose-100 transition"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  Call or Text 988 (US &amp; Canada)
                </a>
                <span className="inline-flex items-center rounded-full bg-rose-900/80 border border-rose-700 px-3.5 py-1.5 text-xs text-rose-100">
                  Text HOME to 741741 (Crisis Text Line)
                </span>
                <a
                  href="https://findahelpline.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center rounded-full bg-rose-900/80 border border-rose-700 px-3.5 py-1.5 text-xs text-rose-100 hover:bg-rose-800 transition"
                >
                  International Helplines (findahelpline.com)
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area + Optional Insight Drawer */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* Chat Column */}
        <div className="flex-1 flex flex-col px-4 sm:px-5 py-4 min-w-0 min-h-0">
          <div className="flex-1 overflow-y-auto space-y-4 pb-4 pr-1">
            {messages.map((msg) => {
              const msgChar = CHARACTERS[msg.characterId] || character;
              const isUser = msg.role === 'user';

              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    <img
                      src={msgChar.portraitUrl}
                      alt={msgChar.name}
                      className="w-8 h-8 rounded-xl object-cover border border-stone-200 shrink-0 mb-1"
                    />
                  )}

                  <div
                    style={
                      isUser
                        ? {
                            backgroundColor: character.palette.userBubble,
                            color: character.palette.userBubbleText,
                          }
                        : {
                            backgroundColor: msgChar.palette.botBubble,
                            borderColor: msgChar.palette.border,
                          }
                    }
                    className={`max-w-[82%] sm:max-w-[74%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-xs ${
                      isUser ? 'rounded-br-sm' : 'rounded-bl-sm border text-stone-800'
                    }`}
                  >
                    {!isUser && msg.characterId !== activeId && (
                      <div
                        style={{ color: msgChar.palette.accentText }}
                        className="text-[11px] font-semibold mb-1"
                      >
                        {msgChar.name}
                      </div>
                    )}
                    <p className="whitespace-pre-wrap">
                      {msg.content || (isStreaming ? '…' : '')}
                    </p>
                    {!isUser && msg.content && (
                      <button
                        type="button"
                        onClick={() => void speakAsCharacter(msg.characterId, msg.content, characterVoices)}
                        className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-medium text-stone-400 hover:text-stone-700 transition cursor-pointer"
                        title={`Play ${msgChar.name}'s voice`}
                      >
                        <Volume2 className="w-3 h-3" />
                        <span>Play voice</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Starter Prompts on first turn */}
            {messages.length === 1 && !isStreaming && (
              <div className="pt-2 pl-10 flex flex-wrap gap-2">
                {character.samplePrompts.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => void sendMessage(prompt)}
                    style={{
                      borderColor: character.palette.border,
                      color: character.palette.accentText,
                    }}
                    className="text-left text-xs rounded-2xl border bg-white/80 hover:bg-white px-3.5 py-2 transition shadow-2xs cursor-pointer"
                  >
                    “{prompt}”
                  </button>
                ))}
              </div>
            )}

            {/* Organic Peer Handoff Banner */}
            {showPeerHandoffBanner && recommendedPeer && (
              <div
                style={{
                  backgroundColor: recommendedPeer.palette.cardBg,
                  borderColor: recommendedPeer.palette.border,
                }}
                className="mx-auto max-w-xl rounded-2xl border p-3.5 flex items-center justify-between gap-3 shadow-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={recommendedPeer.portraitUrl}
                    alt={recommendedPeer.name}
                    className="w-10 h-10 rounded-xl object-cover border border-white shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-stone-900">
                      Ready to shift gears with {recommendedPeer.name}?
                    </p>
                    <p className="text-[11px] text-stone-600 truncate">
                      {recommendedPeer.archetype} · {recommendedPeer.ambientCue}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => handlePeerHandoff(recommendedPeer.id)}
                    style={{ backgroundColor: recommendedPeer.palette.accent }}
                    className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 transition cursor-pointer"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    Bring in {recommendedPeer.name}
                  </button>
                  <button
                    onClick={() => setDismissedHandoffTurn(telemetryHistory.length)}
                    className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 cursor-pointer"
                    aria-label="Dismiss peer suggestion"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Message Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="sticky bottom-4 pt-2"
          >
            <div
              style={{ borderColor: character.palette.border }}
              className="flex items-end gap-2 rounded-2xl border bg-white p-2 shadow-lg"
            >
              <textarea
                rows={1}
                value={input}
                disabled={isStreaming || crisisDetected}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder={
                  crisisDetected
                    ? 'Conversation paused for safety — please use the resources above.'
                    : isListening
                    ? `Listening… speak to ${character.name}`
                    : `Share what's on your mind with ${character.name}…`
                }
                className="flex-1 resize-none bg-transparent px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none max-h-32"
              />
              {isSpeechRecognitionSupported() && (
                <button
                  type="button"
                  onClick={toggleMic}
                  disabled={isStreaming || crisisDetected}
                  className={`inline-flex items-center justify-center w-10 h-10 rounded-xl transition shrink-0 cursor-pointer ${
                    isListening
                      ? 'bg-rose-500 text-white animate-pulse'
                      : 'bg-stone-100 hover:bg-stone-200 text-stone-600'
                  }`}
                  title={isListening ? 'Stop microphone' : 'Speak with microphone'}
                  aria-label="Toggle microphone"
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              )}
              <button
                type="submit"
                disabled={!input.trim() || isStreaming || crisisDetected}
                style={{ backgroundColor: character.palette.accent }}
                className="inline-flex items-center justify-center w-10 h-10 rounded-xl text-white disabled:opacity-40 hover:opacity-90 transition shrink-0 cursor-pointer"
                aria-label="Send message"
              >
                {isStreaming ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </div>
            <p className="text-center text-[11px] text-stone-400 mt-2">
              Emochibis is a supportive companion for everyday friction, not a licensed therapist.
            </p>
          </form>
        </div>

        {/* Toggleable Silent Emotional State Insight Drawer */}
        {insightOpen && (
          <aside
            style={{ borderColor: character.palette.border }}
            className="w-80 shrink-0 border-l bg-white/85 backdrop-blur-md p-5 hidden md:flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-600" />
                <h2 className="font-serif-editorial text-base font-medium text-stone-900">
                  Silent Insight Engine
                </h2>
              </div>
              <button
                onClick={() => setInsightOpen(false)}
                className="p-1 rounded-full text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-stone-500 leading-relaxed">
              Loop 2 quietly combines your character choice (<strong>{character.name}</strong>) with dialogue cues—no forms required.
            </p>

            {!latestTelemetry ? (
              <div className="rounded-2xl bg-stone-50 border border-stone-200 p-4 text-xs text-stone-500">
                Send a message to see what EmoChi infers about your emotional state and unmet need.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-2xl bg-stone-50 border border-stone-200 p-3.5 space-y-2.5 text-xs">
                  <div>
                    <span className="text-stone-400 uppercase tracking-wider text-[10px] font-semibold">
                      Primary Emotion
                    </span>
                    <p className="font-semibold text-stone-900 capitalize mt-0.5">
                      {latestTelemetry.primary_emotion}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-stone-200/70">
                    <div>
                      <span className="text-stone-400 uppercase tracking-wider text-[10px] font-semibold">
                        Domain
                      </span>
                      <p className="font-medium text-stone-800 capitalize mt-0.5">
                        {latestTelemetry.conflict_domain}
                      </p>
                    </div>
                    <div>
                      <span className="text-stone-400 uppercase tracking-wider text-[10px] font-semibold">
                        Unmet Need
                      </span>
                      <p className="font-medium text-stone-800 capitalize mt-0.5">
                        {latestTelemetry.unmet_need}
                      </p>
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: character.palette.cardBg,
                    borderColor: character.palette.border,
                  }}
                  className="rounded-2xl border p-3.5 text-xs text-stone-700 leading-relaxed"
                >
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-stone-500 mb-1">
                    Choice-as-Signal
                  </span>
                  {latestTelemetry.signal_note}
                </div>

                {latestTelemetry.crisis_detected && (
                  <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Crisis guardrail triggered</span>
                  </div>
                )}
              </div>
            )}
          </aside>
        )}
      </div>
        </div>
      </div>

      {/* Private Reflection Summary Modal */}
      {summaryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/45 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white border border-stone-200 shadow-2xl p-6 sm:p-7">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2.5">
                <div
                  style={{
                    backgroundColor: character.palette.accentSoft,
                    color: character.palette.accentText,
                  }}
                  className="w-9 h-9 rounded-full flex items-center justify-center"
                >
                  <FileHeart className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-serif-editorial text-xl font-medium text-stone-900">
                    Private Reflection Card
                  </h3>
                  <p className="text-xs text-stone-500">
                    Stays only in your session
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSummaryModalOpen(false)}
                className="p-2 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {summaryLoading ? (
              <div className="py-10 flex flex-col items-center justify-center gap-3 text-stone-500 text-sm">
                <Loader2 className="w-6 h-6 animate-spin text-stone-400" />
                <span>Distilling your session reflection…</span>
              </div>
            ) : summaryData ? (
              <div className="space-y-4">
                <div
                  style={{
                    backgroundColor: character.palette.cardBg,
                    borderColor: character.palette.border,
                  }}
                  className="rounded-2xl border p-4"
                >
                  <h4 className="font-serif-editorial text-lg font-medium text-stone-900 mb-1.5">
                    {summaryData.headline}
                  </h4>
                  <p className="text-sm text-stone-700 leading-relaxed">
                    {summaryData.patternObserved}
                  </p>
                </div>

                <div className="rounded-2xl bg-stone-50 border border-stone-200 p-4">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                    Carry Forward
                  </span>
                  <p className="text-sm text-stone-800 leading-relaxed mt-1">
                    {summaryData.takeaway}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    onClick={() => setSummaryModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                  >
                    Keep Talking
                  </button>
                  <button
                    onClick={onExit}
                    className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-stone-900 text-white hover:bg-stone-800 cursor-pointer"
                  >
                    Return to Companions
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
