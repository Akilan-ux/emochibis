import { useEffect, useState } from 'react';
import { CharacterId } from './data/characters';
import { AuthUser } from './types';
import { CharacterGallery } from './components/CharacterGallery';
import { FocusRoom } from './components/FocusRoom';
import { ApiKeyModal } from './components/ApiKeyModal';
import { LoginPage } from './components/LoginPage';

const STORAGE_KEY = 'emochi_gemini_api_key';
const AUTH_TOKEN_KEY = 'emochibis_auth_token';

export function App() {
  const [selectedCharacter, setSelectedCharacter] = useState<CharacterId | null>(null);
  const [initialPrompt, setInitialPrompt] = useState<string>('');
  const [apiKey, setApiKey] = useState<string>(() => localStorage.getItem(STORAGE_KEY) || '');
  const [authToken, setAuthToken] = useState<string>(() => localStorage.getItem(AUTH_TOKEN_KEY) || '');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [hasServerKey, setHasServerKey] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => setHasServerKey(Boolean(data?.hasServerKey)))
      .catch(() => setHasServerKey(false));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const demoParam = params.get('demo');

    const initAuth = async () => {
      if (demoParam === 'aki') {
        try {
          const res = await fetch('/api/auth/demo', { method: 'POST' });
          const data = await res.json();
          if (res.ok && data.token && data.user) {
            localStorage.setItem(AUTH_TOKEN_KEY, data.token);
            setAuthToken(data.token);
            setUser(data.user);
            window.history.replaceState({}, '', window.location.pathname);
            setAuthChecking(false);
            return;
          }
        } catch {
          // fall through
        }
      }

      if (authToken) {
        try {
          const res = await fetch('/api/auth/me', {
            headers: { Authorization: `Bearer ${authToken}` },
          });
          if (res.ok) {
            const data = await res.json();
            setUser(data.user);
            setAuthChecking(false);
            return;
          }
        } catch {
          // fall through
        }
        localStorage.removeItem(AUTH_TOKEN_KEY);
        setAuthToken('');
      }
      setAuthChecking(false);
    };

    void initAuth();
  }, [authToken]);

  const handleAuthSuccess = (token: string, loggedUser: AuthUser) => {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
    setAuthToken(token);
    setUser(loggedUser);
  };

  const handleLogout = async () => {
    if (authToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
    localStorage.removeItem(AUTH_TOKEN_KEY);
    setAuthToken('');
    setUser(null);
    setSelectedCharacter(null);
  };

  const handleSaveKey = (newKey: string) => {
    setApiKey(newKey);
    if (newKey) {
      localStorage.setItem(STORAGE_KEY, newKey);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  };

  const isLiveMode = Boolean(apiKey || hasServerKey);

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#6B90B5] text-white font-chibi text-xl">
        Waking up your Emochibis…
      </div>
    );
  }

  if (!user) {
    return <LoginPage onAuthSuccess={handleAuthSuccess} />;
  }

  return (
    <>
      {!selectedCharacter ? (
        <CharacterGallery
          user={user}
          onLogout={() => void handleLogout()}
          onSelectCharacter={(id, prompt) => {
            setInitialPrompt(prompt || '');
            setSelectedCharacter(id);
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          isLiveMode={isLiveMode}
          apiKey={apiKey}
        />
      ) : (
        <FocusRoom
          key={selectedCharacter}
          initialCharacterId={selectedCharacter}
          initialUserMessage={initialPrompt}
          onExit={() => {
            setInitialPrompt('');
            setSelectedCharacter(null);
          }}
          apiKey={apiKey}
          authToken={authToken}
          user={user}
          onOpenSettings={() => setSettingsOpen(true)}
          isLiveMode={isLiveMode}
        />
      )}

      <ApiKeyModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        apiKey={apiKey}
        onSaveKey={handleSaveKey}
        hasServerKey={hasServerKey}
      />
    </>
  );
}

export default App;
