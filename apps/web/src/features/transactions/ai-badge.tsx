import { Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export function AiBadge() {
  return (
    <Badge variant="secondary" className="ml-2">
      <Sparkles aria-hidden="true" />
      AI
      <span className="sr-only"> (added with an AI suggestion)</span>
    </Badge>
  );
}
