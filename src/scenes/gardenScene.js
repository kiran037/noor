import {
  createTerrainMesh,
  createSteppingPath,
  createGardenPond,
} from './terrain.js';
import { createFlowerSystem } from '../components/flowerSystem.js';
import {
  createTrees,
  createGardenArch,
  createGardenBridge,
  createGardenDetails,
  createGardenBench,
} from '../components/environmentProps.js';
import { createButterflies } from '../components/butterflies.js';

/**
 * Assembles the lush European botanical garden world:
 * Zone A Pink Tulip Paradise, Zone B Rose Garden & Arches/Trellises,
 * Zone C Lavender Meadow, Zone D Cherry Blossom Path & Bench,
 * Zone E Wildflower Meadow, Reflective Pond, Wooden Bridge & Lanterns.
 */

export function buildGardenWorld({ quality, memories, glowTexture }) {
  const terrain = createTerrainMesh(quality.terrainSegments);
  const pond = createGardenPond();
  const path = createSteppingPath();
  const flowerSystem = createFlowerSystem(quality, memories, glowTexture);
  const trees = createTrees(quality);
  const arch = createGardenArch();
  const bridge = createGardenBridge();
  const details = createGardenDetails(glowTexture);
  const bench = createGardenBench(quality);
  const butterflies = createButterflies(quality.butterflyCount);

  return {
    terrain,
    pond,
    path,
    flowerSystem,
    trees,
    arch,
    bridge,
    details,
    bench,
    butterflies,
  };
}
