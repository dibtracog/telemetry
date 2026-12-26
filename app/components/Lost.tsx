'use client';

import { useGo } from './Curtain.tsx';
import { Pill, pillWidth, Scene, Words } from './scene/Scene.tsx';

/** An address that leads nowhere. */
export function Lost() {
  const go = useGo();
  return (
    <Scene label="Nothing here">
      {({ W, H, small }) => (
        <>
          <line x1={0} y1={H - 196} x2={W} y2={H - 196} stroke="#000" strokeWidth={8} />
          <Words x={W / 2} y={H * 0.4} size={130} anchor="middle" width={W - 200}>
            Nothing here
          </Words>
          <Pill x={W / 2 - pillWidth('Go home', small) / 2} y={H * 0.4 + 90} onTap={() => go('/')}>
            Go home
          </Pill>
        </>
      )}
    </Scene>
  );
}
