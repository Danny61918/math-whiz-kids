import { Suspense, lazy, useEffect, useState } from 'react';
import { SetupScreen } from './components/SetupScreen';
import { MapScreen } from './components/MapScreen';
import { GamePlayScreen } from './components/GamePlayScreen';
import { AlbumScreen } from './components/AlbumScreen';
import { BlitzScreen } from './components/BlitzScreen';
import { NumberChartScreen } from './components/NumberChartScreen';
import { SpotScreen } from './components/SpotScreen';
import { ParentScreen } from './components/ParentScreen';
import { WordScreen } from './components/WordScreen';
import { OrderScreen } from './components/OrderScreen';
import { UnitScreen } from './components/UnitScreen';
import { KinderPlayScreen } from './components/KinderPlayScreen';
import { isOrderSkill, isPlaySkill, isUnitSkill, isWordSkill } from './data/skills';
import { DiagnosticScreen } from './components/DiagnosticScreen';
import { PackOpenModal } from './components/PackOpenModal';
import { useCurrentUser, useLanguage } from './store/useGameStore';
import { t } from './utils/i18n';

// three.js is only downloaded when a child opens the island.
const BlockWorldScreen = lazy(() => import('./components/BlockWorldScreen'));

type Screen = 'setup' | 'map' | 'game' | 'album' | 'chart' | 'blitz' | 'diagnostic' | 'world' | 'spot' | 'word' | 'unit' | 'play' | 'parent';

function App() {
  const [screen, setScreen] = useState<Screen>('setup');
  const [skillId, setSkillId] = useState<string | null>(null);
  const [packOpen, setPackOpen] = useState(false);
  const [shopFirst, setShopFirst] = useState(false);
  const user = useCurrentUser();
  const language = useLanguage();

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const openSkill = (id: string) => {
    setSkillId(id);
    setScreen(isWordSkill(id) ? 'word' : isUnitSkill(id) ? 'unit' : isPlaySkill(id) ? 'play' : 'game');
  };

  const openWorld = (shop: boolean) => {
    setShopFirst(shop);
    setScreen('world');
  };

  // Without a current user only the setup screen makes sense.
  const current: Screen = !user ? (screen === 'parent' ? 'parent' : 'setup') : (screen === 'game' || screen === 'word' || screen === 'unit' || screen === 'play') && !skillId ? 'map' : screen;

  const UnitPractice = skillId && isOrderSkill(skillId) ? OrderScreen : UnitScreen;

  return (
    <div className="App">
      {current === 'setup' && <SetupScreen onStart={() => setScreen('map')} onParent={() => setScreen('parent')} />}
      {current === 'parent' && <ParentScreen onBack={() => setScreen('setup')} />}
      {current === 'map' && (
        <MapScreen
          onBack={() => setScreen('setup')}
          onAlbum={() => setScreen('album')}
          onChart={() => setScreen('chart')}
          onBlitz={() => setScreen('blitz')}
          onDiagnostic={() => setScreen('diagnostic')}
          onWorld={() => openWorld(false)}
          onSpot={() => setScreen('spot')}
          onOpenPack={() => setPackOpen(true)}
          onSelect={openSkill}
        />
      )}
      {current === 'game' && skillId && (
        <GamePlayScreen
          key={skillId}
          skillId={skillId}
          onBack={() => setScreen('map')}
          onNext={openSkill}
          onBlocks={() => openWorld(true)}
          onOpenPack={() => setPackOpen(true)}
        />
      )}
      {current === 'word' && skillId && (
        <WordScreen
          key={skillId}
          skillId={skillId}
          onBack={() => setScreen('map')}
          onNext={openSkill}
          onBlocks={() => openWorld(true)}
          onOpenPack={() => setPackOpen(true)}
        />
      )}
      {current === 'unit' && skillId && (
        <UnitPractice
          key={skillId}
          skillId={skillId}
          onBack={() => setScreen('map')}
          onNext={openSkill}
          onBlocks={() => openWorld(true)}
          onOpenPack={() => setPackOpen(true)}
        />
      )}
      {current === 'play' && skillId && (
        <KinderPlayScreen
          key={skillId}
          skillId={skillId}
          onBack={() => setScreen('map')}
          onNext={openSkill}
          onBlocks={() => openWorld(true)}
          onOpenPack={() => setPackOpen(true)}
        />
      )}
      {current === 'chart' && <NumberChartScreen onBack={() => setScreen('map')} />}
      {current === 'diagnostic' && (
        <DiagnosticScreen
          onBack={() => setScreen('map')}
          onStart={openSkill}
        />
      )}
      {current === 'spot' && <SpotScreen onBack={() => setScreen('map')} onOpenPack={() => setPackOpen(true)} onBlocks={() => openWorld(true)} />}
      {current === 'blitz' && <BlitzScreen onBack={() => setScreen('map')} />}
      {current === 'album' && <AlbumScreen onBack={() => setScreen('map')} />}
      {current === 'world' && (
        <Suspense fallback={<div className="flex h-dvh items-center justify-center bg-sky-300 text-2xl font-black text-sky-950">🏝️ {t('worldLoading', language)}</div>}>
          <BlockWorldScreen key={user?.id} startInShop={shopFirst} onBack={() => setScreen('map')} />
        </Suspense>
      )}
      {packOpen && user && <PackOpenModal onClose={() => setPackOpen(false)} />}
    </div>
  );
}

export default App;
