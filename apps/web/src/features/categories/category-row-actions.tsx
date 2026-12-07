import { Ellipsis } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

type Props = {
  name: string;
  archived: boolean;
  disabled?: boolean;
  onEdit: () => void;
  onToggleArchived: () => void;
  onDelete: () => void;
};

export function CategoryRowActions({ name, archived, disabled = false, onEdit, onToggleArchived, onDelete }: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" aria-label={`Actions for ${name}`} />}>
        <Ellipsis aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem disabled={disabled} onClick={onEdit}>Edit</DropdownMenuItem>
        <DropdownMenuItem disabled={disabled} onClick={onToggleArchived}>{archived ? 'Restore' : 'Archive'}</DropdownMenuItem>
        <DropdownMenuItem disabled={disabled} variant="destructive" onClick={onDelete}>Delete</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
