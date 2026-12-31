import { ClipboardList, Dumbbell, ListPlus, SlidersHorizontal, TrendingUp, UserPlus } from 'lucide-react';

// Starter prompts of the empty iArnold chat; the copy lives in iArnold.create.<group>.<card>.
export const STARTER_GROUPS = [
  {
    key: 'create',
    cards: [
      { key: 'routine', Icon: ClipboardList },
      { key: 'workout', Icon: Dumbbell },
      { key: 'exercise', Icon: ListPlus },
    ],
  },
  {
    key: 'track',
    cards: [
      { key: 'apply', Icon: UserPlus },
      { key: 'adjust', Icon: SlidersHorizontal },
      { key: 'analyze', Icon: TrendingUp },
    ],
  },
];
