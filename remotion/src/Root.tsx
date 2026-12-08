import React from "react";
import { Composition } from "remotion";
import { SkylabShort, SKYLAB_FRAMES } from "./videos/skylab/Bridge";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="SkylabShort" component={SkylabShort} durationInFrames={SKYLAB_FRAMES} fps={30} width={1080} height={1920} />
  </>
);
