import { useCallback, useEffect, useRef, useState } from 'react';
import { TurbineViewport, type CalloutScreenFrame } from './scene/TurbineViewport';
import { HudOverlay, type HudCalloutController } from './components/HudOverlay';

export default function App() {
  const [isExploded, setIsExploded] = useState(false);
  const [isWireframe, setIsWireframe] = useState(false);
  const [isDockCollapsed, setIsDockCollapsed] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);

  const hudRef = useRef<HudCalloutController | null>(null);

  const handleFrameProject = useCallback((frame: CalloutScreenFrame) => {
    hudRef.current?.updateCallouts(frame);
  }, []);

  const handleToggleExplode = useCallback(() => {
    setIsExploded((prev) => !prev);
  }, []);

  const handleToggleWireframe = useCallback(() => {
    setIsWireframe((prev) => !prev);
  }, []);

  const handleResetCamera = useCallback(() => {
    setResetSignal((n) => n + 1);
  }, []);

  const handleToggleDock = useCallback(() => {
    setIsDockCollapsed((prev) => !prev);
  }, []);

  // Optional keyboard shortcuts (E = Explode, W = Wireframe, R = Reset Camera, H = Toggle HUD Dock)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'e') {
        setIsExploded((prev) => !prev);
      } else if (key === 'w') {
        setIsWireframe((prev) => !prev);
      } else if (key === 'r') {
        setResetSignal((n) => n + 1);
      } else if (key === 'h') {
        setIsDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0B111A]">
      <TurbineViewport
        isExploded={isExploded}
        isWireframe={isWireframe}
        resetSignal={resetSignal}
        onFrameProject={handleFrameProject}
      />
      <HudOverlay
        ref={hudRef}
        isExploded={isExploded}
        isWireframe={isWireframe}
        isDockCollapsed={isDockCollapsed}
        onToggleExplode={handleToggleExplode}
        onToggleWireframe={handleToggleWireframe}
        onResetCamera={handleResetCamera}
        onToggleDock={handleToggleDock}
      />
    </main>
  );
}
