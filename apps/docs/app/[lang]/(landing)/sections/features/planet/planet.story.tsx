import { defineStory } from '@/lib/story';
import { Planet, type PlanetProps } from './planet';

const initial: PlanetProps = { name: 'Saturn', type: 'gas_giant', rings: true };
const fixed = { name: initial.name };

export const story = defineStory({
  Component: Planet,
  args: { initial, fixed },
});

/** the story before `rings` was added: the prop held off, which removes its control */
export const before = defineStory({
  Component: Planet,
  args: { initial, fixed: { ...fixed, rings: false } },
});
