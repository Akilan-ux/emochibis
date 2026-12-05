import React, { useEffect, useRef, useState } from 'react';
import {
  CHARACTER_LIST,
  CHARACTERS,
  CharacterId,
  CharacterTheme,
  MODERATOR_CHIBI,
} from '../data/characters';
import { AuthUser } from '../types';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Key,
  Loader2,
  LogOut,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';

interface CharacterGalleryProps {
  user: AuthUser;
  onLogout: () => void;
  onSelectCharacter: (id: CharacterId, initialPrompt?: string) => void;
  onOpenSettings: () => void;
  isLiveMode: boolean;
  apiKey: string;
}

interface AgentComm {
  from: CharacterId;
  to: CharacterId;
  message: string;
}

interface TerminalLogEntry {
  timestamp: string;
  level: 'system' | 'agent' | 'comms' | 'decision';
  actor: string;
  message: string;
}

interface CouncilState {
  userPrompt: string;
  recommendedAgent: CharacterId;
  reactions: Record<string, string>;
  agentComms: AgentComm[];
  moderatorSummary: string;
  crisisDetected: boolean;
  terminalLogs: TerminalLogEntry[];
}

const SKY_LAYOUT: Record<
  string,
  {
    staggerClass: string;
    bubbleSide: 'left' | 'right';
    floatClass: string;
  }
> = {
  sunny: {
    staggerClass: 'lg:-translate-y-4',
    bubbleSide: 'right',
    floatClass: 'animate-cloud-float',
  },
  droplet: {
    staggerClass: 'lg:translate-y-4',
    bubbleSide: 'right',
    floatClass: 'animate-cloud-float-slow',
  },
  blaze: {
    staggerClass: 'lg:-translate-y-3',
    bubbleSide: 'left',
    floatClass: 'animate-cloud-float',
  },
  pip: {
    staggerClass: 'lg:translate-y-2',
    bubbleSide: 'right',
    floatClass: 'animate-cloud-float-slow',
  },
  jitters: {
    staggerClass: 'lg:translate-y-5',
    bubbleSide: 'right',
    floatClass: 'animate-cloud-float',
  },
  haze: {
    staggerClass: 'lg:translate-y-1',
    bubbleSide: 'left',
    floatClass: 'animate-cloud-float-slow',
  },
};

export const CharacterGallery: React.FC<CharacterGalleryProps> = ({
  onLogout,
  onSelectCharacter,
  onOpenSettings,
  isLiveMode,
  apiKey,
  user,
}) => {
  const [draftInput, setDraftInput] = useState('');
  const [isLoadingCouncil, setIsLoadingCouncil] = useState(false);
  const [council, setCouncil] = useState<CouncilState | null>(null);
  const [hoveredId, setHoveredId] = useState<CharacterId | null>(null);
  const [animatingAgentId, setAnimatingAgentId] = useState<CharacterId | null>(null);
  const [commsOpen, setCommsOpen] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [terminalLogs, setTerminalLogs] = useState<TerminalLogEntry[]>([]);
  const [councilError, setCouncilError] = useState('');
  const zoomTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (zoomTimerRef.current) {
        window.clearTimeout(zoomTimerRef.current);
      }
    };
  }, []);

  const openCharacterRoom = (id: CharacterId, prompt?: string) => {
    if (zoomTimerRef.current) {
      window.clearTimeout(zoomTimerRef.current);
      zoomTimerRef.current = null;
    }
    if (council?.recommendedAgent === id) {
      setAnimatingAgentId(id);
      zoomTimerRef.current = window.setTimeout(() => {
        onSelectCharacter(id, prompt);
      }, 1100);
      return;
    }
    onSelectCharacter(id, prompt);
  };

  const handleSubmitPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftInput.trim();
    if (!trimmed || isLoadingCouncil) return;

    setCouncilError('');
    setIsLoadingCouncil(true);
    const nowTime = new Date().toISOString().slice(11, 19);
    setTerminalLogs([
      {
        timestamp: nowTime,
        level: 'system',
        actor: 'USER-PROMPT',
        message: `"${trimmed}"`,
      },
      {
        timestamp: nowTime,
        level: 'system',
        actor: 'COUNCIL-ROUTER',
        message: 'Invoking 6 specialised Gemini AI agents in parallel...',
      },
    ]);

    try {
      const res = await fetch('/api/chorus', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { 'x-gemini-api-key': apiKey } : {}),
        },
        body: JSON.stringify({ userMessage: trimmed }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.chorus) {
        const bestId = data.chorus.recommended_agent as CharacterId;
        const logs: TerminalLogEntry[] = Array.isArray(data.chorus.terminal_logs)
          ? data.chorus.terminal_logs
          : [];
        setAnimatingAgentId(null);
        if (zoomTimerRef.current) {
          window.clearTimeout(zoomTimerRef.current);
          zoomTimerRef.current = null;
        }
        setTerminalLogs(logs);
        setCouncil({
          userPrompt: trimmed,
          recommendedAgent: bestId,
          reactions: data.chorus.reactions || {},
          agentComms: Array.isArray(data.chorus.agent_comms) ? data.chorus.agent_comms : [],
          moderatorSummary: data.chorus.moderator_summary || '',
          crisisDetected: Boolean(data.chorus.crisis_detected),
          terminalLogs: logs,
        });
      } else {
        const errMsg =
          data?.error || 'Could not reach the Emochibis council server. Make sure the backend is running.';
        setCouncilError(errMsg);
        setTerminalLogs((prev) => [
          ...prev,
          {
            timestamp: new Date().toISOString().slice(11, 19),
            level: 'decision',
            actor: 'ERROR',
            message: errMsg,
          },
        ]);
      }
    } catch {
      const errMsg = 'Could not connect to the Emochibis server. Please make sure the server is running.';
      setCouncilError(errMsg);
      setTerminalLogs((prev) => [
        ...prev,
        {
          timestamp: new Date().toISOString().slice(11, 19),
          level: 'decision',
          actor: 'ERROR',
          message: errMsg,
        },
      ]);
    } finally {
      setIsLoadingCouncil(false);
    }
  };

  const renderHoverTooltip = (char: CharacterTheme, position: 'top' | 'bottom' = 'top') => {
    if (hoveredId !== char.id) return null;
    return (
      <div
        className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-40 w-64 rounded-2xl bg-white/85 backdrop-blur-md border border-white/80 shadow-xl px-4 py-3 text-left text-stone-800 transition-all duration-200 ${
          position === 'top' ? 'bottom-full mb-3' : 'top-full mt-3'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="font-semibold text-sm text-stone-900">{char.name}</span>
          <span
            style={{
              backgroundColor: char.palette.accentSoft,
              color: char.palette.accentText,
            }}
            className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
          >
            {char.emotion}
          </span>
        </div>
        <p className="text-xs leading-relaxed text-stone-700">{char.hoverDescription}</p>
      </div>
    );
  };

  return (
    <div
      style={{
        backgroundImage:
          "linear-gradient(180deg, rgba(22, 30, 74, 0.25) 0%, rgba(28, 38, 86, 0.12) 60%, rgba(42, 26, 72, 0.35) 100%), url('/bg-twilight-moon.png')",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
      className="min-h-screen flex flex-col text-white relative overflow-hidden"
    >
      {/* Subtle Animated Shooting Stars */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="animate-shooting-star absolute top-16 right-[18%] w-24 h-[2px] bg-gradient-to-r from-white via-white/70 to-transparent rounded-full" />
        <div className="animate-shooting-star-delayed absolute top-36 right-[32%] w-16 h-[1.5px] bg-gradient-to-r from-white via-sky-100/60 to-transparent rounded-full" />
      </div>

      {/* Twinkling Four-Point Sparkles */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-75">
        <span className="absolute top-14 left-[9%] text-amber-100 text-lg">✦</span>
        <span className="absolute top-28 right-[13%] text-white text-sm">✦</span>
        <span className="absolute top-[42%] left-[5%] text-sky-100 text-xl">✦</span>
        <span className="absolute bottom-40 left-[11%] text-amber-100 text-2xl">✦</span>
        <span className="absolute bottom-32 right-[10%] text-white text-lg">✦</span>
      </div>

      {/* Top Welcome & Settings Bar */}
      <header className="relative z-10 w-full max-w-7xl mx-auto px-6 pt-5 flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/15 backdrop-blur-md border border-white/25 px-4 py-1.5 text-xs sm:text-sm font-medium text-white">
          <span>
            Welcome back, <strong>{user.name}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onOpenSettings}
            className="inline-flex items-center gap-2 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 px-3.5 py-1.5 text-xs font-medium text-white transition cursor-pointer"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isLiveMode ? 'bg-emerald-300' : 'bg-amber-300'
              }`}
            />
            <Key className="w-3.5 h-3.5 opacity-85" />
            <span className="hidden sm:inline">{isLiveMode ? 'Gemini Live' : 'API Key Required'}</span>
          </button>

          <button
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 px-3 py-1.5 text-xs font-medium text-white transition cursor-pointer"
            title="Sign out"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Centered Hero Title */}
      <div className="relative z-10 text-center px-4 pt-1 pb-5 sm:pb-7">
        <h1 className="font-chibi text-5xl sm:text-6xl font-bold tracking-tight text-white drop-shadow-sm">
          Emochibis
        </h1>
        <p className="text-white/90 text-base sm:text-xl font-medium mt-1">
          Talk to your companions
        </p>
      </div>

      {/* Crisis Banner if triggered */}
      {council?.crisisDetected && (
        <div className="relative z-20 max-w-2xl mx-auto mb-4 px-4">
          <div className="rounded-2xl bg-rose-950/95 border border-rose-400/40 p-4 text-xs sm:text-sm text-rose-50 shadow-xl">
            <p className="font-semibold text-white mb-1">
              You don&apos;t have to carry this alone — immediate human support is available:
            </p>
            <p className="text-rose-200">
              Call or text <strong>988</strong> (US &amp; Canada), text <strong>HOME to 741741</strong>, or visit{' '}
              <a
                href="https://findahelpline.com/"
                target="_blank"
                rel="noreferrer"
                className="underline font-semibold"
              >
                findahelpline.com
              </a>
              .
            </p>
          </div>
        </div>
      )}

      {/* 6 Borderless Floating Cloud Companions (Zero speech bubbles until user submits!) */}
      <main className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-6 sm:px-10 pb-4 flex flex-col justify-center">
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10 lg:gap-y-12 items-center">
          {CHARACTER_LIST.map((char: CharacterTheme) => {
            const layout = SKY_LAYOUT[char.id];
            const bubbleText = council?.reactions?.[char.id];
            const isRecommended = council?.recommendedAgent === char.id;
            const bubbleLeft = layout.bubbleSide === 'left';

            return (
              <div
                key={char.id}
                onClick={() => openCharacterRoom(char.id, council?.userPrompt)}
                onMouseEnter={() => setHoveredId(char.id)}
                onMouseLeave={() => setHoveredId(null)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openCharacterRoom(char.id, council?.userPrompt);
                  }
                }}
                className={`relative group flex items-center justify-center gap-3.5 cursor-pointer transition-transform duration-300 hover:scale-[1.04] focus:outline-none ${
                  bubbleLeft ? 'flex-row-reverse' : 'flex-row'
                } ${layout.staggerClass}`}
              >
                {/* Hover Description Card */}
                {renderHoverTooltip(char, 'top')}

                {/* Borderless Floating Chibi on Cloud + Name & Emotion Below Cloud */}
                <div
                  style={{ background: 'transparent', border: 'none', boxShadow: 'none' }}
                  className={`relative shrink-0 flex flex-col items-center ${
                    animatingAgentId === char.id
                      ? `animate-emotion-${char.id}`
                      : layout.floatClass
                  }`}
                >
                  <img
                    src={char.portraitUrl}
                    alt={`${char.name} — ${char.emotion}`}
                    className={`w-28 h-28 sm:w-32 sm:h-32 object-contain select-none [mask-image:radial-gradient(closest-side,black_76%,transparent_100%)] transition-all ${
                      animatingAgentId === char.id
                        ? 'scale-110 drop-shadow-[0_0_22px_rgba(253,224,71,0.95)]'
                        : ''
                    }`}
                  />
                  {isRecommended && (
                    <span className="absolute -top-1 -right-1 inline-flex items-center gap-1 rounded-full bg-amber-300 text-stone-900 px-2 py-0.5 text-[10px] font-bold shadow-md">
                      <Sparkles className="w-2.5 h-2.5" /> Best Fit
                    </span>
                  )}
                  <div className="mt-1 text-center leading-tight">
                    <span className="block text-xs font-bold tracking-wide text-white drop-shadow-xs">
                      {char.name}
                    </span>
                    <span className="block text-[10px] text-white/85 font-medium">
                      {char.emotion} · AI Agent
                    </span>
                  </div>
                </div>

                {/* Speech Bubble — ONLY rendered after user submits a situation */}
                {bubbleText && (
                  <div className="flex-1 min-w-0 max-w-[235px]">
                    <div
                      style={{ backgroundColor: char.bubbleBg }}
                      className={`relative rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-snug text-stone-800 shadow-lg border transition-all ${
                        isRecommended
                          ? 'border-amber-300 ring-2 ring-amber-200/80'
                          : 'border-white/75'
                      }`}
                    >
                      <p>{bubbleText}</p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Moderator-Chibi Subtle Perch (always visible) + Synthesis Banner (after submission) */}
        <div className="mt-6 flex flex-col items-center justify-center">
          <div
            onClick={() => openCharacterRoom('moderator', council?.userPrompt)}
            onMouseEnter={() => setHoveredId('moderator')}
            onMouseLeave={() => setHoveredId(null)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openCharacterRoom('moderator', council?.userPrompt);
              }
            }}
            className="relative flex flex-col items-center cursor-pointer transition-transform duration-300 hover:scale-105 focus:outline-none"
          >
            {renderHoverTooltip(MODERATOR_CHIBI, 'top')}
            <img
              src={MODERATOR_CHIBI.portraitUrl}
              alt="Moderator-Chibi"
              className="w-20 h-20 sm:w-24 sm:h-24 object-contain animate-cloud-float-slow select-none [mask-image:radial-gradient(closest-side,black_76%,transparent_100%)] transition-all"
            />
            <div className="text-center leading-tight">
              <span className="block text-xs font-bold text-white drop-shadow-xs">
                {MODERATOR_CHIBI.name}
              </span>
              <span className="block text-[10px] text-white/85 font-medium">
                {MODERATOR_CHIBI.emotion} · AI Agent
              </span>
            </div>
          </div>

          {council?.moderatorSummary && (
            <div className="mt-3 max-w-2xl w-full rounded-2xl bg-white/85 backdrop-blur-md border border-white/80 px-4 py-3 text-center text-stone-800 shadow-lg">
              <div className="flex flex-wrap items-center justify-center gap-2 mb-1.5">
                {council.recommendedAgent && CHARACTERS[council.recommendedAgent] && (
                  <button
                    type="button"
                    onClick={() => openCharacterRoom(council.recommendedAgent, council.userPrompt)}
                    className="inline-flex items-center gap-1 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Talk to {CHARACTERS[council.recommendedAgent].name}</span>
                  </button>
                )}
                {council.agentComms && council.agentComms.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCommsOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-2.5 py-0.5 text-[11px] font-medium transition cursor-pointer"
                  >
                    <MessageSquare className="w-3 h-3" />
                    <span>Agent Comms ({council.agentComms.length})</span>
                    {commsOpen ? (
                      <ChevronUp className="w-3 h-3" />
                    ) : (
                      <ChevronDown className="w-3 h-3" />
                    )}
                  </button>
                )}
              </div>
              <p className="text-xs sm:text-sm leading-relaxed font-medium">
                {council.moderatorSummary}
              </p>

              {commsOpen && council.agentComms && council.agentComms.length > 0 && (
                <div className="mt-2.5 pt-2.5 border-t border-stone-200/80 text-left">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {council.agentComms.map((comm, idx) => {
                      const fromChar = CHARACTERS[comm.from];
                      const toChar = CHARACTERS[comm.to];
                      if (!fromChar || !toChar) return null;
                      return (
                        <div
                          key={`${comm.from}-${comm.to}-${idx}`}
                          className="rounded-xl bg-white/90 border border-stone-200/70 px-2.5 py-1.5 text-xs text-stone-700 shadow-xs"
                        >
                          <div className="flex items-center gap-1 font-semibold text-stone-900 mb-0.5">
                            <span style={{ color: fromChar.palette.accentText }}>
                              {fromChar.name}
                            </span>
                            <ArrowRight className="w-3 h-3 text-stone-400 shrink-0" />
                            <span style={{ color: toChar.palette.accentText }}>
                              {toChar.name}
                            </span>
                          </div>
                          <p className="text-[11px] leading-snug text-stone-600">{comm.message}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Bottom Empty Pill Input Bar */}
      <section className="relative z-10 w-full max-w-3xl mx-auto px-4 pb-5 pt-2">
        {councilError && (
          <p className="text-center text-xs text-rose-100 mb-1.5">{councilError}</p>
        )}

        <form
          onSubmit={handleSubmitPrompt}
          className="flex items-center gap-2 rounded-full bg-white p-2 pl-5 shadow-2xl border border-white/60"
        >
          <input
            type="text"
            value={draftInput}
            onChange={(e) => setDraftInput(e.target.value)}
            placeholder="Share what's on your mind..."
            className="flex-1 bg-transparent text-sm sm:text-base text-stone-800 placeholder:text-stone-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draftInput.trim() || isLoadingCouncil}
            className="w-10 h-10 rounded-full bg-[#E8CFC4] hover:bg-[#DFBEB0] text-[#5C4B45] disabled:opacity-50 flex items-center justify-center transition shrink-0 cursor-pointer"
            aria-label="Ask all Emochibis"
          >
            {isLoadingCouncil ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </form>

        <footer className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-white/80 text-center">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>
            Non-clinical AI companions for everyday emotional friction — not licensed therapists.
          </span>
        </footer>
      </section>

      {/* Bottom-Right Agent Terminal Button & Live Communication Drawer */}
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2">
        {terminalOpen && (
          <div className="w-[92vw] sm:w-[490px] max-h-[58vh] flex flex-col rounded-2xl bg-stone-950/95 backdrop-blur-xl border border-emerald-500/35 shadow-2xl overflow-hidden font-mono text-xs text-stone-200">
            <div className="flex items-center justify-between px-3.5 py-2.5 bg-stone-900/90 border-b border-stone-800">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isLoadingCouncil
                      ? 'bg-amber-400 animate-ping'
                      : terminalLogs.length > 0
                      ? 'bg-emerald-400'
                      : 'bg-stone-500'
                  }`}
                />
                <span className="font-semibold text-emerald-300 tracking-wide">
                  emochi-agent-terminal
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTerminalOpen(false)}
                className="p-1 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition cursor-pointer"
                aria-label="Close terminal"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2 leading-relaxed">
              {terminalLogs.length === 0 ? (
                <p className="text-stone-400">
                  $ Waiting for prompt… Submit a situation to watch all 6 real Gemini emotion agents discuss and reach a decision.
                </p>
              ) : (
                terminalLogs.map((entry, idx) => {
                  const badgeColor =
                    entry.level === 'decision'
                      ? 'text-amber-300'
                      : entry.level === 'comms'
                      ? 'text-sky-300'
                      : entry.level === 'agent'
                      ? 'text-emerald-300'
                      : 'text-stone-400';

                  return (
                    <div key={idx} className="break-words">
                      <span className="text-stone-500">[{entry.timestamp}]</span>{' '}
                      <span className={`font-semibold ${badgeColor}`}>[{entry.actor}]</span>{' '}
                      <span className="text-stone-100">{entry.message}</span>
                    </div>
                  );
                })
              )}
              {isLoadingCouncil && (
                <div className="flex items-center gap-2 text-amber-300 pt-1">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Executing parallel Gemini agent calls &amp; Moderator synthesis...</span>
                </div>
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setTerminalOpen((v) => !v)}
          className="inline-flex items-center gap-2 rounded-full bg-stone-950/90 hover:bg-stone-900 text-emerald-300 border border-emerald-500/40 px-4 py-2.5 text-xs font-mono font-semibold shadow-2xl backdrop-blur-md transition cursor-pointer"
        >
          <Terminal className="w-4 h-4" />
          <span>Agent Terminal</span>
          {terminalLogs.length > 0 && (
            <span className="rounded-full bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 text-[10px]">
              {terminalLogs.length}
            </span>
          )}
        </button>
      </div>
    </div>
  );
};
