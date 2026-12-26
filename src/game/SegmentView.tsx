import { memo } from "react";
import "@react-three/fiber";
import type { Mesh } from "three";
import { HALF_W, RAIL_H, RAIL_W, SEG_LEN } from "./constants";
import { blockMat, FLOOR_H, floorMat, gemGeo, gemMat, railGeo, railMat, unitBox, wallMat } from "./assets";
import type { Segment } from "./level";

function FloorPiece({ x0, x1, z0, z1 }: { x0: number; x1: number; z0: number; z1: number }) {
  const w = x1 - x0;
  const d = z1 - z0;
  if (w <= 0.001 || d <= 0.001) return null;
  return (
    <mesh
      geometry={unitBox}
      material={floorMat}
      position={[(x0 + x1) / 2, -FLOOR_H / 2, -(z0 + z1) / 2]}
      scale={[w, FLOOR_H, d]}
      receiveShadow
      castShadow
    />
  );
}

export const SegmentView = memo(function SegmentView({ seg }: { seg: Segment }) {
  const h = seg.hole;
  return (
    <group position={[0, 0, seg.zFront]} dispose={null}>
      {h ? (
        <>
          <FloorPiece x0={-HALF_W} x1={HALF_W} z0={0} z1={h.z0} />
          <FloorPiece x0={-HALF_W} x1={HALF_W} z0={h.z1} z1={SEG_LEN} />
          <FloorPiece x0={-HALF_W} x1={h.x0} z0={h.z0} z1={h.z1} />
          <FloorPiece x0={h.x1} x1={HALF_W} z0={h.z0} z1={h.z1} />
        </>
      ) : (
        <FloorPiece x0={-HALF_W} x1={HALF_W} z0={0} z1={SEG_LEN} />
      )}

      {/* pink side rails */}
      <mesh geometry={railGeo} material={railMat} position={[-(HALF_W + RAIL_W / 2), RAIL_H / 2, -SEG_LEN / 2]} castShadow receiveShadow />
      <mesh geometry={railGeo} material={railMat} position={[HALF_W + RAIL_W / 2, RAIL_H / 2, -SEG_LEN / 2]} castShadow receiveShadow />

      {/* obstacles */}
      {seg.blocks.map((b, i) => (
        <mesh
          key={i}
          geometry={unitBox}
          material={b.wall ? wallMat : blockMat}
          position={[b.x, b.h / 2, -b.zl]}
          scale={[b.w, b.h, b.d]}
          castShadow
          receiveShadow
        />
      ))}

      {/* gems */}
      {seg.gems.map((g, i) => (
        <mesh
          key={i}
          ref={(m: Mesh | null) => {
            g.mesh = m;
          }}
          geometry={gemGeo}
          material={gemMat}
          position={[g.x, g.y, -g.zl]}
          visible={!g.taken}
          castShadow
        />
      ))}
    </group>
  );
});
