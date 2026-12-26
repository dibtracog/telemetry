'use client';

import { Pill, pillWidth, Scene, Words } from './components/scene/Scene.tsx';

/** Something in the app itself went wrong. */
export default function Broken() {
  return (
    <Scene label="Something went wrong">
      {({ W, H, small }) => (
        <>
          <line x1={0} y1={H - 196} x2={W} y2={H - 196} stroke="#000" strokeWidth={8} />
          <Words x={W / 2} y={H * 0.4} size={130} anchor="middle" width={W - 200}>
            That broke
          </Words>
          <Pill x={W / 2 - pillWidth('Try again', small) / 2} y={H * 0.4 + 90} onTap={() => window.location.reload()}>
            Try again
          </Pill>
        </>
      )}
    </Scene>
  );
}
