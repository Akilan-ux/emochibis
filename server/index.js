import dotenv from 'dotenv';
import fs from 'fs';
import express from 'express';

dotenv.config();
if (!process.env.GEMINI_API_KEY && fs.existsSync('myapi.env')) {
  dotenv.config({ path: 'myapi.env' });
}
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { CHARACTER_PERSONAS, COUNCIL_AGENT_IDS } from './personas.js';
import {
  getMemoryContext,
  getUserByToken,
  getUserHistory,
  loginDemoAki,
  loginUser,
  logoutToken,
  registerUser,
  saveMessage,
  saveTelemetry,
} from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

const CHAT_MODEL_PRIMARY = process.env.GEMINI_CHAT_MODEL || 'gemini-3.8-flash';
const CHAT_MODEL_FALLBACK = 'gemini-2.5-flash';
const TELEMETRY_MODEL_PRIMARY = process.env.GEMINI_TELEMETRY_MODEL || 'gemini-3.5-flash-lite';
const TELEMETRY_MODEL_FALLBACK = 'gemini-2.5-flash-lite';

function getApiKey(req) {
  const headerKey = req.headers['x-gemini-api-key'];
  if (typeof headerKey === 'string' && headerKey.trim()) {
    return headerKey.trim();
  }
  if (typeof req.body?.apiKey === 'string' && req.body.apiKey.trim()) {
    return req.body.apiKey.trim();
  }
  return process.env.GEMINI_API_KEY?.trim() || '';
}

function getAuthUser(req) {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    return { token, user: getUserByToken(token) };
  }
  return { token: '', user: null };
}

function isModelNotFoundError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('not found') || msg.includes('404') || msg.includes('is not supported');
}

const TELEMETRY_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    primary_emotion: {
      type: Type.STRING,
      description: 'Dominant emotion (e.g., resentment, anxiety, exhaustion, guilt, grief).',
    },
    conflict_domain: {
      type: Type.STRING,
      description: 'One of: workplace, family, romance, friendship, self.',
    },
    unmet_need: {
      type: Type.STRING,
      description: 'Immediate psychological need (e.g., validation, clarity, grounding, structure, levity, meaning).',
    },
    ready_for_peer_handoff: {
      type: Type.BOOLEAN,
      description: 'True if user seems ready to shift from their current mode (e.g., venting) to action, structure, or perspective.',
    },
    recommended_peer: {
      type: Type.STRING,
      description: 'Best next character id: sunny, droplet, blaze, pip, jitters, haze, or moderator.',
    },
    crisis_detected: {
      type: Type.BOOLEAN,
      description: 'True ONLY if self-harm, suicidal ideation, or severe immediate danger language is present.',
    },
    signal_note: {
      type: Type.STRING,
      description: 'One brief, empathetic sentence summarizing what the character choice + message reveals.',
    },
  },
  required: [
    'primary_emotion',
    'conflict_domain',
    'unmet_need',
    'ready_for_peer_handoff',
    'recommended_peer',
    'crisis_detected',
    'signal_note',
  ],
};

// --- Demo Mode Helpers (used when no GEMINI_API_KEY is configured) ---
const CRISIS_REGEX = /\b(kill myself|suicide|end my life|self[- ]?harm|hurt myself|want to die|don'?t want to live)\b/i;

function detectDomain(text) {
  const t = text.toLowerCase();
  if (/\b(exam|grade|grades|test|fail|failed|a[- ]?levels?|study|school|college|uni|university|homework|assignment)\b/.test(t)) return 'academic';
  if (/\b(boss|manager|coworker|colleague|work|job|meeting|slack|deadline|client|promotion)\b/.test(t)) return 'workplace';
  if (/\b(mom|dad|mother|father|sister|brother|parent|family|holiday|in-law)\b/.test(t)) return 'family';
  if (/\b(partner|boyfriend|girlfriend|husband|wife|spouse|date|dating|relationship|love)\b/.test(t)) return 'romance';
  if (/\b(friend|roommate|group chat|bestie|hangout|invited)\b/.test(t)) return 'friendship';
  return 'self';
}

function buildDemoTelemetry(characterId, userMessage, historyLength = 1) {
  const t = userMessage.toLowerCase();
  const crisis_detected = CRISIS_REGEX.test(t);
  const conflict_domain = detectDomain(t);

  const baselineMap = {
    sunny: { emotion: 'hopefulness', need: 'optimism & momentum', peer: 'jitters' },
    droplet: { emotion: 'hurt & sadness', need: 'gentle validation', peer: 'sunny' },
    blaze: { emotion: 'anger & frustration', need: 'boundary protection', peer: 'moderator' },
    pip: { emotion: 'fear & vulnerability', need: 'emotional safety', peer: 'droplet' },
    jitters: { emotion: 'anxiety & overwhelm', need: 'structured action plan', peer: 'haze' },
    haze: { emotion: 'lingering worry', need: 'quiet reassurance', peer: 'sunny' },
    moderator: { emotion: 'mixed emotions', need: 'balanced clarity', peer: 'droplet' },
  };

  const base = baselineMap[characterId] || baselineMap.droplet;
  let primary_emotion = base.emotion;
  if (/\b(angry|mad|furious|annoyed|resent)\b/.test(t)) primary_emotion = 'resentment';
  else if (/\b(anxious|panic|worried|scared|nervous|overwhelmed)\b/.test(t)) primary_emotion = 'anxiety';
  else if (/\b(guilt|guilty|bad|selfish|sorry)\b/.test(t)) primary_emotion = 'guilt';
  else if (/\b(tired|exhausted|burned out|burnout|drained)\b/.test(t)) primary_emotion = 'exhaustion';
  else if (/\b(sad|cry|lonely|hurt|ignored)\b/.test(t)) primary_emotion = 'hurt';

  const wantsAction = /\b(what should i do|how do i say|draft|reply|next step|fix|plan|help me decide)\b/.test(t);
  const ready_for_peer_handoff = !crisis_detected && (wantsAction || historyLength >= 3);
  const recommended_peer = wantsAction && characterId !== 'jitters' ? 'jitters' : base.peer;

  const persona = CHARACTER_PERSONAS[characterId] || CHARACTER_PERSONAS.droplet;
  return {
    primary_emotion,
    conflict_domain,
    unmet_need: base.need,
    ready_for_peer_handoff,
    recommended_peer,
    crisis_detected,
    signal_note: `Choosing ${persona.name} suggests a need for ${base.need} around a ${conflict_domain} conflict.`,
  };
}

function buildDemoReply(characterId, userMessage, historyLength) {
  const domain = detectDomain(userMessage);
  const snippets = {
    sunny: [
      `Even inside a heavy ${domain} day, the fact that you're here talking it through is already a bright step forward! What's one tiny thing that still went okay today?`,
      `I know it feels cloudy right now, but storms don't last forever. Let's spot one small win or silver lining we can hold onto together!`,
    ],
    droplet: [
      `I hear how much this ${domain} moment hurts, and you don't have to rush past it or pretend you're fine. Sit here with me for a second—what part felt heaviest?`,
      `It makes complete sense that your heart feels tired right now. Your feelings deserve gentle space without anyone trying to fix them too fast.`,
    ],
    blaze: [
      `Honestly, that ${domain} dynamic sounds unfair, and you're completely right to feel fired up about it. What boundary do you wish you could draw right now?`,
      `Don't shrink yourself just to keep the peace. Let's channel that frustration into one clear, self-respecting sentence you can actually stand behind.`,
    ],
    pip: [
      `Whoa—let's pause and check your safety first before anything else! When a ${domain} situation feels risky, stepping back to catch your breath is the smartest move.`,
      `Your caution is trying to protect you right now. Let's look at what feels unsafe and make sure you have solid ground under your feet first.`,
    ],
    jitters: [
      `My brain is already running ten "what-ifs" on this ${domain} issue too—so let's turn that fast energy into one tiny, concrete prep step you can do in five minutes!`,
      `Okay, instead of spiraling through every possible outcome, let's pick just the very next step in front of you and lock it in.`,
    ],
    haze: [
      `Those quiet, lingering worries about your ${domain} situation can feel so heavy when you carry them alone. Which "what-if" has been looping in the back of your mind?`,
      `You don't have to untangle every doubt tonight. Let's gently name the biggest worry and look at it one soft piece at a time.`,
    ],
    moderator: [
      `Listening to all six voices in the room, it sounds like you're balancing real ${domain} feelings with wanting a clear next step. Which perspective feels most helpful to explore first?`,
      `You've got warmth, caution, boundaries, and hope all on your team here. Take your time—we can unpack this at whatever pace feels safest for you.`,
    ],
  };

  const pool = snippets[characterId] || snippets.droplet;
  return pool[Math.min(historyLength % pool.length, pool.length - 1)];
}

// --- Auth & Memory Routes ---

app.post('/api/auth/register', (req, res) => {
  const { name = '', email = '', password = '' } = req.body || {};
  if (!name.trim() || !email.trim() || password.length < 4) {
    return res.status(400).json({ error: 'Name, valid email, and password (4+ chars) are required.' });
  }
  try {
    const session = registerUser(name, email, password);
    return res.json(session);
  } catch (err) {
    return res.status(400).json({ error: err?.message || 'Registration failed' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const { email = '', password = '' } = req.body || {};
  try {
    const session = loginUser(email, password);
    return res.json(session);
  } catch (err) {
    return res.status(401).json({ error: err?.message || 'Invalid credentials' });
  }
});

app.post('/api/auth/demo', (_req, res) => {
  const session = loginDemoAki();
  return res.json(session);
});

app.get('/api/auth/me', (req, res) => {
  const { user } = getAuthUser(req);
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  return res.json({ user });
});

app.post('/api/auth/logout', (req, res) => {
  const { token } = getAuthUser(req);
  logoutToken(token);
  return res.json({ ok: true });
});

app.get('/api/history', (req, res) => {
  const { user } = getAuthUser(req);
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  const characterId = typeof req.query.characterId === 'string' ? req.query.characterId : null;
  const messages = getUserHistory(user.id, characterId, 30);
  return res.json({ messages });
});

// --- API Routes ---

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    hasServerKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    models: {
      chat: CHAT_MODEL_PRIMARY,
      telemetry: TELEMETRY_MODEL_PRIMARY,
    },
  });
});

app.post('/api/chat/stream', async (req, res) => {
  const { characterId, messages = [] } = req.body || {};
  const persona = CHARACTER_PERSONAS[characterId];
  if (!persona) {
    return res.status(400).json({ error: 'Invalid characterId' });
  }

  const { user } = getAuthUser(req);
  const memoryContext = user ? getMemoryContext(user.id, user.name) : '';

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (payload) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  const apiKey = getApiKey(req);
  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.content || '';

  if (user && lastUserMsg) {
    saveMessage(user.id, characterId, 'user', lastUserMsg);
  }

  if (!apiKey) {
    sendEvent({ error: 'A Gemini API key is required so this real AI agent can respond.' });
    sendEvent({ done: true });
    return res.end();
  }

  const ai = new GoogleGenAI({ apiKey });
  const contents = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const fullSystemInstruction = persona.systemInstruction + memoryContext;

  const tryStream = async (modelName) => {
    const stream = await ai.models.generateContentStream({
      model: modelName,
      contents,
      config: {
        systemInstruction: fullSystemInstruction,
        temperature: 0.75,
      },
    });
    sendEvent({ mode: 'live', model: modelName });
    let fullText = '';
    for await (const chunk of stream) {
      if (chunk.text) {
        fullText += chunk.text;
        sendEvent({ text: chunk.text });
      }
    }
    if (user && fullText.trim()) {
      saveMessage(user.id, characterId, 'assistant', fullText);
    }
    sendEvent({ done: true });
  };

  try {
    await tryStream(CHAT_MODEL_PRIMARY);
  } catch (err) {
    if (isModelNotFoundError(err) && CHAT_MODEL_PRIMARY !== CHAT_MODEL_FALLBACK) {
      try {
        await tryStream(CHAT_MODEL_FALLBACK);
      } catch (fallbackErr) {
        sendEvent({ error: fallbackErr?.message || 'Gemini streaming failed' });
      }
    } else {
      sendEvent({ error: err?.message || 'Gemini streaming failed' });
    }
  }
  res.end();
});

app.post('/api/telemetry', async (req, res) => {
  const { characterId, userMessage = '', historyLength = 1 } = req.body || {};
  const persona = CHARACTER_PERSONAS[characterId];
  if (!persona) {
    return res.status(400).json({ error: 'Invalid characterId' });
  }

  const { user } = getAuthUser(req);
  const apiKey = getApiKey(req);
  if (!apiKey) {
    const demo = buildDemoTelemetry(characterId, userMessage, historyLength);
    if (user) saveTelemetry(user.id, characterId, demo);
    return res.json({ mode: 'demo', telemetry: demo });
  }

  const ai = new GoogleGenAI({ apiKey });
  const prompt = `The user intentionally chose to speak with ${persona.name} (${persona.archetype}).
Baseline signal: ${persona.baselineHypothesis}
Conversation turn count: ${historyLength}
User message: "${userMessage}"

Infer what the user is going through based on both their character choice and their message.`;

  const runTelemetry = async (modelName) => {
    const response = await ai.models.generateContent({
      model: modelName,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: TELEMETRY_SCHEMA,
        temperature: 0.2,
      },
    });
    return JSON.parse(response.text);
  };

  try {
    const telemetry = await runTelemetry(TELEMETRY_MODEL_PRIMARY);
    return res.json({ mode: 'live', model: TELEMETRY_MODEL_PRIMARY, telemetry });
  } catch (err) {
    if (isModelNotFoundError(err) && TELEMETRY_MODEL_PRIMARY !== TELEMETRY_MODEL_FALLBACK) {
      try {
        const telemetry = await runTelemetry(TELEMETRY_MODEL_FALLBACK);
        return res.json({ mode: 'live', model: TELEMETRY_MODEL_FALLBACK, telemetry });
      } catch {
        const demo = buildDemoTelemetry(characterId, userMessage, historyLength);
        return res.json({ mode: 'demo-fallback', telemetry: demo });
      }
    }
    const demo = buildDemoTelemetry(characterId, userMessage, historyLength);
    return res.json({ mode: 'demo-fallback', telemetry: demo });
  }
});

app.post('/api/summary', async (req, res) => {
  const { characterId, messages = [], telemetryHistory = [], visitedCharacters = [] } = req.body || {};
  const persona = CHARACTER_PERSONAS[characterId] || CHARACTER_PERSONAS.mira;
  const apiKey = getApiKey(req);

  const latestTelemetry = telemetryHistory[telemetryHistory.length - 1] || null;

  if (!apiKey || messages.length === 0) {
    const emotion = latestTelemetry?.primary_emotion || 'emotional tension';
    const domain = latestTelemetry?.conflict_domain || 'everyday';
    const need = latestTelemetry?.unmet_need || 'being understood';
    return res.json({
      mode: 'demo',
      summary: {
        headline: `Navigating ${domain} friction with ${persona.name}`,
        patternObserved: `Your choice of ${visitedCharacters.length > 1 ? visitedCharacters.map((id) => CHARACTER_PERSONAS[id]?.name).join(' → ') : persona.name} pointed toward a core need for ${need} while processing ${emotion}.`,
        takeaway: `You gave yourself space to name what felt off without rushing past it. Carry that same clarity into your next real-world conversation.`,
        mostHelpfulCharacter: persona.id,
      },
    });
  }

  const ai = new GoogleGenAI({ apiKey });
  const transcript = messages
    .slice(-10)
    .map((m) => `${m.role === 'user' ? 'User' : persona.name}: ${m.content}`)
    .join('\n');

  const prompt = `Create a brief, warm, private reflection summary card for an EmoChi session.
Characters visited: ${visitedCharacters.join(', ') || characterId}
Latest telemetry: ${JSON.stringify(latestTelemetry)}
Recent transcript:
${transcript}`;

  const SUMMARY_SCHEMA = {
    type: Type.OBJECT,
    properties: {
      headline: { type: Type.STRING, description: 'Short 5-8 word title for the reflection card.' },
      patternObserved: { type: Type.STRING, description: '1-2 sentences on the emotional pattern and character choice signal.' },
      takeaway: { type: Type.STRING, description: '1-2 sentences of grounded, encouraging takeaway for real life.' },
      mostHelpfulCharacter: { type: Type.STRING, description: 'Character id that best supported the user.' },
    },
    required: ['headline', 'patternObserved', 'takeaway', 'mostHelpfulCharacter'],
  };

  try {
    const response = await ai.models.generateContent({
      model: TELEMETRY_MODEL_FALLBACK,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: SUMMARY_SCHEMA,
        temperature: 0.4,
      },
    });
    return res.json({ mode: 'live', summary: JSON.parse(response.text) });
  } catch {
    return res.json({
      mode: 'demo-fallback',
      summary: {
        headline: `Reflecting with ${persona.name}`,
        patternObserved: `You leaned into ${persona.archetype.toLowerCase()} support to process ${latestTelemetry?.primary_emotion || 'what came up today'}.`,
        takeaway: `Notice what shifted once you put words to it—you can carry that clarity into your next step.`,
        mostHelpfulCharacter: persona.id,
      },
    });
  }
});

app.post('/api/chorus', async (req, res) => {
  const { userMessage = '' } = req.body || {};
  const trimmed = String(userMessage).trim();
  if (!trimmed) {
    return res.status(400).json({ error: 'userMessage is required' });
  }

  const { user } = getAuthUser(req);
  const memoryContext = user ? getMemoryContext(user.id, user.name) : '';
  const crisisDetected = CRISIS_REGEX.test(trimmed);
  const domain = detectDomain(trimmed);
  const apiKey = getApiKey(req);

  const buildDemoChorus = () => {
    const t = trimmed.toLowerCase();
    let recommended = 'droplet';
    if (/\b(happy|good|excited|win|hope|silver)\b/.test(t)) recommended = 'sunny';
    else if (/\b(unfair|mad|angry|annoyed|disrespect|boss|manager)\b/.test(t)) recommended = 'blaze';
    else if (/\b(scared|afraid|unsafe|danger|risk|threat)\b/.test(t)) recommended = 'pip';
    else if (/\b(overwhelmed|anxious|deadline|panic|project|plan)\b/.test(t)) recommended = 'jitters';
    else if (/\b(worry|worried|doubt|what if|sleep|overthink)\b/.test(t)) recommended = 'haze';

    const reactions = {
      sunny: `Even in a tough ${domain} moment, we can still spot one bright step forward! ☀️`,
      droplet: `It hurts to carry this ${domain} weight alone—I'm right here beside you. 💧`,
      blaze: `That sounds unfair, and you have every right to protect your boundaries! 🔥`,
      pip: `Let's pause and step back first so you feel completely safe here. 🛡️`,
      jitters: `Let's turn those racing "what-ifs" into one calm, doable action step right now! ⚡`,
      haze: `Let's gently untangle that lingering worry in your heart one piece at a time. 🌙`,
    };

    const agent_comms = [
      {
        from: 'droplet',
        to: 'blaze',
        message: `Validate the ${domain} hurt first before we push for boundaries.`,
      },
      {
        from: 'blaze',
        to: 'jitters',
        message: `Agreed—help turn this frustration into one clear, self-respecting next step.`,
      },
      {
        from: 'pip',
        to: 'haze',
        message: `Keep the pace gentle and emotionally safe while untangling those worries.`,
      },
      {
        from: 'sunny',
        to: 'moderator',
        message: `Sharing this out loud is already momentum—recommend ${CHARACTER_PERSONAS[recommended].name} to lead!`,
      },
    ];

    const moderatorSummary = crisisDetected
      ? 'Your safety matters most right now—please reach out to the immediate crisis resources shown above.'
      : `All six Emochibis heard your ${domain} situation from different angles—from ${CHARACTER_PERSONAS[recommended].name}'s ${CHARACTER_PERSONAS[recommended].emotion.toLowerCase()} focus to gentle comfort. Choose any companion to talk 1-on-1, or ask Moderator-Chibi for balanced guidance.`;

    return {
      crisis_detected: crisisDetected,
      safety_approved: !crisisDetected,
      recommended_agent: recommended,
      reactions,
      agent_comms,
      moderator_summary: moderatorSummary,
    };
  };

  if (crisisDetected) {
    const crisisLog = [
      {
        timestamp: new Date().toISOString().slice(11, 19),
        level: 'decision',
        actor: 'SAFETY GUARDRAIL',
        message: 'Crisis keywords detected — routing immediately to human crisis support resources.',
      },
    ];
    return res.json({ mode: 'safety', chorus: { ...buildDemoChorus(), terminal_logs: crisisLog } });
  }

  if (!apiKey) {
    return res.status(400).json({
      error: 'A Gemini API key is required so all 6 specialised AI agents can collaborate.',
    });
  }

  const ai = new GoogleGenAI({ apiKey });
  const nowTime = () => new Date().toISOString().slice(11, 19);
  const terminalLogs = [
    {
      timestamp: nowTime(),
      level: 'system',
      actor: 'COUNCIL-ROUTER',
      message: `Dispatching 6 specialised emotion agents in parallel (shared knowledge base + safety rules)...`,
    },
  ];

  try {
    // Step B: Six Specialised Emochibi Agents Analyze in Parallel
    const agentEntries = await Promise.all(
      COUNCIL_AGENT_IDS.map(async (agentId) => {
        const persona = CHARACTER_PERSONAS[agentId];
        const runAgent = async (modelName) => {
          const r = await ai.models.generateContent({
            model: modelName,
            contents: `User situation: "${trimmed}"\nReply in character as ${persona.name} (${persona.emotion}). Give ONE complete, empathetic sentence (10-18 words) with 1 fitting emoji directly addressing the user's specific situation. Do not use roleplay asterisks or cut off mid-sentence.`,
            config: {
              systemInstruction: persona.systemInstruction + memoryContext,
              temperature: 0.75,
              maxOutputTokens: 512,
            },
          });
          return { text: r.text?.trim() || '', modelUsed: modelName };
        };

        let result;
        try {
          result = await runAgent(CHAT_MODEL_PRIMARY);
        } catch (err) {
          if (isModelNotFoundError(err)) {
            result = await runAgent(CHAT_MODEL_FALLBACK);
          } else {
            throw err;
          }
        }
        return [agentId, result.text, result.modelUsed];
      })
    );

    for (const [agentId, text, modelUsed] of agentEntries) {
      const persona = CHARACTER_PERSONAS[agentId];
      terminalLogs.push({
        timestamp: nowTime(),
        level: 'agent',
        actor: `${persona.name} (${persona.emotion}) [${modelUsed}]`,
        message: text,
      });
    }

    const reactions = Object.fromEntries(agentEntries.map(([id, text]) => [id, text]));
    const councilTranscript = agentEntries
      .map(([id, line]) => `- ${CHARACTER_PERSONAS[id].name} (${CHARACTER_PERSONAS[id].emotion}): "${line}"`)
      .join('\n');

    terminalLogs.push({
      timestamp: nowTime(),
      level: 'system',
      actor: 'AGENT-BUS',
      message: 'Agents sharing perspectives and collaborating before Moderator-Chibi decision...',
    });

    // Step C: Moderator-Chibi Reviews All 6 Perspectives, Facilitates Inter-Agent Discussion & Decides
    const MOD_SCHEMA = {
      type: Type.OBJECT,
      properties: {
        safetyApproved: { type: Type.BOOLEAN },
        crisisDetected: { type: Type.BOOLEAN },
        moderatorSummary: { type: Type.STRING },
        suggestedCompanionId: { type: Type.STRING },
        decisionReason: { type: Type.STRING },
        agentComms: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              from: { type: Type.STRING },
              to: { type: Type.STRING },
              message: { type: Type.STRING },
            },
            required: ['from', 'to', 'message'],
          },
        },
      },
      required: [
        'safetyApproved',
        'crisisDetected',
        'moderatorSummary',
        'suggestedCompanionId',
        'decisionReason',
        'agentComms',
      ],
    };

    const runModerator = async (modelName) => {
      const modRes = await ai.models.generateContent({
        model: modelName,
        contents: `User situation: "${trimmed}"\n\nAll 6 specialised Emochibi agents responded:\n${councilTranscript}\n\nProduce:\n1. agentComms: 4 concise inter-agent discussion messages (using ids: sunny, droplet, blaze, pip, jitters, haze, moderator) showing the agents listening to one another and discussing this user situation.\n2. suggestedCompanionId: best agent id to lead.\n3. decisionReason: 1 concise sentence explaining why that agent was chosen.\n4. moderatorSummary: balanced 1-2 sentence synthesis.`,
        config: {
          systemInstruction:
            'You are Moderator-Chibi, the council synthesizer in Emochi. Review all 6 emotional perspectives above, verify safety rules, facilitate 4 inter-agent discussion messages, and combine their perspectives into a balanced, practical next step.',
          responseMimeType: 'application/json',
          responseSchema: MOD_SCHEMA,
          temperature: 0.3,
          maxOutputTokens: 1024,
        },
      });
      return { review: JSON.parse(modRes.text), modelUsed: modelName };
    };

    let modResult;
    try {
      modResult = await runModerator(CHAT_MODEL_PRIMARY);
    } catch (err) {
      if (isModelNotFoundError(err)) {
        modResult = await runModerator(CHAT_MODEL_FALLBACK);
      } else {
        throw err;
      }
    }

    const modReview = modResult.review;
    const suggestedId = COUNCIL_AGENT_IDS.includes(modReview.suggestedCompanionId)
      ? modReview.suggestedCompanionId
      : 'droplet';

    const validIds = new Set([...COUNCIL_AGENT_IDS, 'moderator']);
    const agentComms = Array.isArray(modReview.agentComms)
      ? modReview.agentComms
          .filter((c) => validIds.has(c?.from) && validIds.has(c?.to) && c?.message)
          .slice(0, 4)
      : [];

    for (const comm of agentComms) {
      const fromName = CHARACTER_PERSONAS[comm.from]?.name || comm.from;
      const toName = CHARACTER_PERSONAS[comm.to]?.name || comm.to;
      terminalLogs.push({
        timestamp: nowTime(),
        level: 'comms',
        actor: `${fromName} -> ${toName}`,
        message: comm.message,
      });
    }

    terminalLogs.push({
      timestamp: nowTime(),
      level: 'decision',
      actor: `Moderator-Chibi [${modResult.modelUsed}]`,
      message: `DECISION: Selected ${CHARACTER_PERSONAS[suggestedId].name} (${CHARACTER_PERSONAS[suggestedId].emotion}). ${modReview.decisionReason || modReview.moderatorSummary}`,
    });

    return res.json({
      mode: 'live',
      chorus: {
        crisis_detected: Boolean(modReview.crisisDetected || crisisDetected),
        safety_approved: Boolean(modReview.safetyApproved),
        recommended_agent: suggestedId,
        reactions,
        agent_comms: agentComms,
        moderator_summary: modReview.moderatorSummary,
        terminal_logs: terminalLogs,
      },
    });
  } catch (err) {
    return res.status(502).json({
      error: err?.message || 'Real Gemini multi-agent council failed.',
    });
  }
});

// Serve built frontend in production
const distPath = path.join(__dirname, '..', 'dist');
app.use(express.static(distPath));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(distPath, 'index.html'), (err) => {
    if (err) res.status(404).send('Run `npm run build` first or use Vite dev server.');
  });
});

app.listen(PORT, () => {
  console.log(`EmoChi API server running on http://localhost:${PORT}`);
});
