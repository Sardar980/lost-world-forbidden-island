import './styles/game.css';
import { Capacitor } from '@capacitor/core';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { StatusBar } from '@capacitor/status-bar';
import { GameEngine } from './GameEngine';

declare global {
  interface Window {
    __LOST_WORLD__?: GameEngine;
  }
}

async function configureMobileShell(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await ScreenOrientation.lock({ orientation: 'landscape' });
  } catch {
    // Supported on Android native shell
  }
  try {
    await StatusBar.hide();
  } catch {
    // Ignore if unavailable
  }
}

async function bootstrap(): Promise<void> {
  await configureMobileShell();

  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const uiLayer = document.getElementById('ui-layer') as HTMLElement | null;
  if (!canvas || !uiLayer) {
    throw new Error('Missing #game-canvas or #ui-layer root elements.');
  }

  const engine = new GameEngine(canvas, uiLayer);
  window.__LOST_WORLD__ = engine;
  await engine.init();
}

bootstrap().catch((err) => {
  console.error('[LOST WORLD] Fatal bootstrap error:', err);
});
