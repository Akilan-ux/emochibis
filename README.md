# Emochibis

**Live App:** [https://emochibis-187770010212.asia-southeast1.run.app](https://emochibis-187770010212.asia-southeast1.run.app)

> *Talk to your companions* — A text-based multi-agent emotional support web application built in **Google Antigravity** and powered by **Google Gemini**.

---

## Overview

Instead of talking to a single generic chatbot, **Emochibis** gives you a council of six distinct Inside-Out-inspired cloud companions plus a Corgi moderator (**Moderator-Chibi**) whose live agent-to-agent thinking you can watch in real time.

When you share an everyday emotional friction or conflict:
1. **Parallel Multi-Agent Council (`/api/chorus`):** Six specialized Gemini AI agents collaborate via a shared context, react to each other's perspectives, and stream structured logs into the built-in **Agent Terminal** (`emochi-agent-terminal`).
2. **Moderator-Chibi Review:** A seventh agent audits all six outputs for emotional safety and balance, then synthesizes a clear takeaway banner and recommends the best-fit companion.
3. **1-on-1 Focus Room:** Click any companion whose perspective resonates most to enter a dedicated 1-on-1 room backed by silent emotional telemetry inference—no forms or mood sliders required.

---

## The Companions

| Companion | Emotion | Role |
| :--- | :--- | :--- |
| **Sunny** | Joy | Spots silver linings, celebrates small wins, and lifts heavy moods |
| **Droplet** | Sadness | Validates hurt and sits gently with heavy feelings |
| **Blaze** | Anger | Channels frustration into healthy boundaries and self-advocacy |
| **Pip** | Fear | Flags social or practical risks and advises careful timing |
| **Jitters** | Anxiety | Maps out "what-if" scenarios into calm, concrete next steps |
| **Haze** | Worry | Untangles quiet, looping doubts with gentle reassurance |
| **Moderator-Chibi** | Balanced Moderator | Audits safety & balance across all 6 agents and summarizes takeaways |

---

## Environment Setup (`GEMINI_API_KEY`)

To enable live multi-agent collaboration, configure your Google Gemini API key in **one of two ways**:

1. **Server Environment (`.env` / Cloud Run):**
   Copy `.env.example` to `.env` and set your key:
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_CHAT_MODEL=gemini-3.8-flash
   GEMINI_TELEMETRY_MODEL=gemini-3.5-flash-lite
   PORT=3001
   ```
2. **In-App Gemini Connection Modal:**
   Click **API Key Required** in the top-right header bar to paste your `GEMINI_API_KEY` directly in the **Gemini Connection** modal and switch to **Gemini Live** mode.

*(Defaults fall back to `gemini-2.5-flash` & `gemini-2.5-flash-lite` if `3.8` / `3.5` are unavailable.)*

---

## Tech Stack

- **AI & Orchestration:** Google Antigravity, Google GenAI SDK (`@google/genai`), `gemini-3.8-flash` (council & chat), `gemini-3.5-flash-lite` (silent emotional telemetry)
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React
- **Backend:** Node.js, Express
- **Deployment:** Docker & Google Cloud Run

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
# Add your GEMINI_API_KEY in .env

# 3. Start both the Express API server and Vite dev server
npm run dev
```

For production builds:

```bash
npm run build
npm start
```
