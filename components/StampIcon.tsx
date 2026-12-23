import {
  Anchor,
  Compass,
  Eye,
  Feather,
  Flame,
  KeyRound,
  Shield,
  Star,
} from 'lucide-react';
import type { StampId } from '@/lib/storage/types';

export function StampIcon({
  stamp,
  className = 'h-6 w-6',
}: {
  stamp: string;
  className?: string;
}) {
  switch (stamp as StampId) {
    case 'feather':
      return <Feather className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'key':
      return <KeyRound className={className} />;
    case 'star':
      return <Star className={className} />;
    case 'anchor':
      return <Anchor className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'eye':
      return <Eye className={className} />;
    case 'shield':
    default:
      return <Shield className={className} />;
  }
}
