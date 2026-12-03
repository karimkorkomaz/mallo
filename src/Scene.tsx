import { Suspense, useEffect, useLayoutEffect, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { AdaptiveDpr, Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { Headphones } from './Headphones'
import { svh } from './viewport'
import { loadModel } from './model'

// Phones/tablets: cap pixel density and skip real-time soft shadows (the baked AO in the model
// already grounds every part). Desktop keeps the full studio.
const OG = new URLSearchParams(location.search).has('og')
const LITE = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768

// The canvas is as tall as the largest viewport (so it never resizes when mobile toolbars move),
// which means part of it sits behind the bottom toolbar. Frame the shot on the always-visible
// area instead: same field of view, centred on the top 100svh, extended downward to fill the rest.
function VisibleAreaFraming() {
  const { camera, size } = useThree()
  useLayoutEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    const visible = Math.min(svh(), size.height)
    cam.aspect = size.width / visible
    cam.setViewOffset(size.width, visible, 0, 0, size.width, size.height)
    cam.updateProjectionMatrix()
  }, [camera, size])
  return null
}

export default function Scene({ colourway }: { colourway: number }) {
  // The model was already being downloaded by the page (see model.ts); wait for that file
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => void loadModel().then(setUrl), [])
  return (
    <div className="canvas-wrap">
      <Canvas
        dpr={LITE ? [1, 1.5] : [1, 2]}
        shadows={LITE ? false : 'soft'}
        camera={{ position: [0, 0, 0.95], fov: 30, near: 0.01, far: 10, manual: true }}
        // ?og keeps the last frame readable, so the share image can be captured from the real render
        gl={{ antialias: true, alpha: true, preserveDrawingBuffer: OG }}
        // Canvas ignores the pointer (so the page scrolls and stays clickable);
        // R3F listens on #root instead, so the product can still be hovered and dragged.
        eventSource={document.getElementById('root')!}
        eventPrefix="client"
        onCreated={({ gl }) => {
          // Khronos PBR Neutral: keeps marshmallow white and brand colours true (AgX greyed them)
          gl.toneMapping = THREE.NeutralToneMapping
          gl.toneMappingExposure = 1.0
        }}
      >
        <VisibleAreaFraming />
        <Suspense fallback={null}>
          {/* Key light: crisp highlights on the lacquer and self-shadowing (rails onto strap, housings onto cups) */}
          <directionalLight
            position={[0.5, 1.1, 0.9]}
            intensity={1.6}
            castShadow={!LITE}
            shadow-mapSize={[2048, 2048]}
            shadow-bias={-0.0002}
            shadow-normalBias={0.0015}
            shadow-radius={6}
            shadow-camera-left={-0.3}
            shadow-camera-right={0.3}
            shadow-camera-top={0.3}
            shadow-camera-bottom={-0.3}
            shadow-camera-near={0.2}
            shadow-camera-far={3}
          />
          {url && <Headphones url={url} colourway={colourway} lite={LITE} />}
          {/* Product-photo studio: a dim room with distinct softboxes. The dark gaps are what
              give chrome its contrast and the lacquer its sharp highlight streaks. */}
          <Environment resolution={LITE ? 256 : 512}>
            <color attach="background" args={['#2a2236']} />
            <Lightformer form="rect" intensity={3.2} position={[0, 3, 0.6]} scale={[4, 1.6, 1]} />
            <Lightformer form="rect" intensity={9} position={[-2.2, 0.8, 1.6]} scale={[0.3, 4, 1]} />
            <Lightformer form="rect" intensity={6} position={[2.4, 0.5, 1.2]} scale={[0.22, 4, 1]} />
            <Lightformer form="rect" intensity={1.6} position={[0, 0.2, 3]} scale={[2.2, 1.4, 1]} />
            <Lightformer form="rect" intensity={2.2} color="#FFB8DA" position={[-3, 0, -1.5]} scale={[2, 3, 1]} />
            <Lightformer form="rect" intensity={2.2} color="#CDBBFF" position={[3, 0, -2]} scale={[2, 3, 1]} />
            <Lightformer form="rect" intensity={1.2} color="#FFE3EF" position={[0, -2.5, 0.5]} scale={[4, 4, 1]} />
          </Environment>
        </Suspense>
        <AdaptiveDpr pixelated={false} />
      </Canvas>
    </div>
  )
}
