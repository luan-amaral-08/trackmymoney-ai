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
  isDefault: boolean;
  disabled?: boolean;
  onEdit: () => void;
  onSetDefault: () => void;
  onDelete: () => void;
};

export function AccountRowActions({ name, isDefault, disabled = false, onEdit, onSetDefault, onDelete }: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" aria-label={`Actions for ${name}`} />}>
        <Ellipsis aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onEdit}>Edit</DropdownMenuItem>
        {!isDefault && <DropdownMenuItem disabled={disabled} onClick={onSetDefault}>Set as default</DropdownMenuItem>}
        {isDefault
          ? <DropdownMenuItem disabled>Delete (set another account as default first)</DropdownMenuItem>
          : <DropdownMenuItem variant="destructive" onClick={onDelete}>Delete</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
