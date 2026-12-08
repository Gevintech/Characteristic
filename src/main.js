import '@fontsource-variable/montserrat/wght.css';
import './styles/base.css';
import './styles/board.css';
import './styles/themes.css';
import './styles/screens.css';
import './styles/dashboard.css';
import './styles/cc.css';

import { route, startRouter, navigate } from './router.js';
import { initNative } from './services/native.js';
import { mountHome, mountGames } from './screens/home-screen.js';
import { mountPlay } from './screens/play-screen.js';
import { mountSetup } from './screens/setup-screen.js';
import { mountGame } from './screens/game-screen.js';
import { mountAnalysis } from './screens/analysis-screen.js';
import { mountSettings } from './screens/settings-screen.js';
import { mountPuzzleHub, mountPuzzle } from './screens/puzzles-screen.js';
import { mountLearn, mountLesson } from './screens/learn-screen.js';
import { unlockAudio } from './services/sound.js';

route('', mountHome);
route('games', mountGames);
route('play', mountPlay);
route('setup/:mode', mountSetup);
route('game', mountGame);
route('analysis/:id', mountAnalysis);
route('settings', mountSettings);
route('puzzles', mountPuzzleHub);
route('puzzles/train', (r) => mountPuzzle(r, { mode: 'train' }));
route('puzzles/train/:theme', (r, p) => mountPuzzle(r, { mode: 'train', theme: p.theme }));
route('puzzles/daily', (r) => mountPuzzle(r, { mode: 'daily' }));
route('puzzle/:id', (r, p) => mountPuzzle(r, { mode: 'single', id: p.id }));
route('learn', mountLearn);
route('lesson/:id', mountLesson);

// Audio can only start after a user gesture.
window.addEventListener('pointerdown', unlockAudio, { once: true, capture: true });

startRouter(document.getElementById('app'));
initNative({ navigate });
