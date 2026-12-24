import { BallMotion } from "./BallMotion";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from "react";

import { Canvas } from "@react-three/fiber";
import * as THREE from "three";

const rows = [
  -0.16,
  -0.106,
  -0.052,
  0.052,
  0.106,
  0.16
];

const count = 96;

// Procedural leather texture

function leather() {
  const size = 512;

  const pixels = new Uint8Array(size * size * 4);

  let seed = 71;

  for (let i = 0; i < pixels.length; i += 4) {
    seed = (seed * 16807) % 2147483647;

    const shade = 202 + 53 * seed / 2147483647;

    pixels[i] = shade;
    pixels[i + 1] = shade;
    pixels[i + 2] = shade;
    pixels[i + 3] = 255;
  }

  const map = new THREE.DataTexture(
    pixels,
    size,
    size
  );

  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  map.repeat.set(2, 1);

  map.magFilter = THREE.LinearFilter;

  map.minFilter = THREE.LinearMipmapLinearFilter;

  map.generateMipmaps = true;
  map.needsUpdate = true;

  return map;
}

// Individual cricket ball stitches

function Stitches() {
  const thread = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = thread.current;

    if (!mesh) return;

    const stitch = new THREE.Object3D();

    rows.forEach((z, row) => {
      const r = Math.sqrt(1 - z * z);

      for (let i = 0; i < count; i++) {
        const angle =
          (i + (row % 2) * 0.5) *
          2 *
          Math.PI /
          count;

        const tilt = Math.sign(z) * 0.21;

        stitch.position.set(
          r * Math.cos(angle),
          r * Math.sin(angle),
          z
        );

        stitch.rotation.set(
          tilt,
          -Math.asin(z),
          angle,
          "ZYX"
        );

        stitch.updateMatrix();

        mesh.setMatrixAt(
          row * count + i,
          stitch.matrix
        );
      }
    });

    mesh.instanceMatrix.needsUpdate = true;

    mesh.computeBoundingSphere();
  }, []);

  return (
    <instancedMesh
      ref={thread}
      args={[
        undefined,
        undefined,
        rows.length * count
      ]}
    >
      <capsuleGeometry
        args={[0.011, 0.04, 3, 8]}
      />

      <meshStandardMaterial
        color="#ebcea2"
        roughness={0.72}
      />
    </instancedMesh>
  );
}

// Cricket ball construction

function CricketBall() {
  const [grain] = useState(leather);

  useEffect(() => {
    return () => grain.dispose();
  }, [grain]);

  return (
    <group rotation={[0, 0.94, 0.12, "ZXY"]}>
      {/* Leather body */}

      <mesh>
        <sphereGeometry args={[1, 96, 64]} />

        <meshStandardMaterial
          color="#b21915"
          map={grain}
          bumpMap={grain}
          bumpScale={0.49}
          roughness={0.32}
        />
      </mesh>

      {/* Leather grooves beneath stitches */}

      {rows.map(z => (
        <mesh
          key={z}
          position={[0, 0, z]}
        >
          <torusGeometry
            args={[
              Math.sqrt(1 - z * z) - 0.014,
              0.02,
              8,
              128
            ]}
          />

          <meshStandardMaterial
            color="#500711"
            roughness={0.6}
          />
        </mesh>
      ))}

      {/* Raised central seam */}

      <mesh>
        <torusGeometry
          args={[1, 0.025, 12, 160]}
        />

        <meshStandardMaterial
          color="#560810"
          roughness={0.42}
        />
      </mesh>

      {/* Six rows of stitching */}

      <Stitches />
    </group>
  );
}

// 3D rendering environment

export default function BallScene({
  onReady
}: {
  onReady: () => void;
}) {
  return (
    <Canvas
  frameloop="demand"
  resize={{ offsetSize: true }}
  dpr={[1, 1.5]}
      camera={{
        position: [0, 0, 4],
        fov: 31
      }}
      gl={{
        alpha: true,
        antialias: true
      }}
      onCreated={({ scene }) => {
  const previous = scene.onAfterRender;

  scene.onAfterRender = function (...args) {
    scene.onAfterRender = previous;

    previous.apply(this, args);

    onReady();
  };
}}
    >
      <ambientLight intensity={0.26} />

      {/* Front reflection */}

      <directionalLight
        position={[-2.8, 1.6, 4]}
        intensity={2.2}
      />

      {/* Upper-right reflection */}

      <directionalLight
        position={[3.2, 3.8, -1]}
        intensity={4.6}
      />

      {/* Warm edge lighting */}

      <directionalLight
        position={[-4, 2, -4]}
        color="#ff9685"
        intensity={2}
      />

      <BallMotion>

  <CricketBall />
</BallMotion>
    </Canvas>
  );
}