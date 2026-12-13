import { useRef, useState } from 'react';
import type { FormEvent, RefObject } from 'react';
import { Sparkles } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Proposal } from './proposal';
import { describeAiError, formatAiResetTime } from './ai-errors';
import { useAiStatus, useParseText } from './hooks';


type Props = {
  onProposal: (result: {
    proposal: Proposal;
    warnings: string[];
    proposalToken: string;
    expiresAt: string;
    text: string;
  }) => void;
  onAddManually: (text: string) => void;
  text?: string;
  onTextChange?: (text: string) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
};

export function QuickAdd({ onProposal, onAddManually, text: controlledText, onTextChange, inputRef }: Props) {
  const status = useAiStatus();
  const parse = useParseText();
  const [internalText, setInternalText] = useState('');
  const [validation, setValidation] = useState('');
  const [error, setError] = useState<{ message: string; offerManual: boolean } | null>(null);
  const localRef = useRef<HTMLInputElement>(null);
  const resolvedRef = inputRef ?? localRef;
  const text = controlledText ?? internalText;

  function setText(value: string) {
    if (onTextChange) onTextChange(value);
    else setInternalText(value);
  }

  if (status.isPending) return null;
  if (status.isError) return null;
  if (!status.data?.enabled) return null;

  const remaining = status.data.remainingToday;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (parse.isPending) return;
    const trimmed = text.trim();
    if (!trimmed) {
      setValidation('Describe the transaction first.');
      setError(null);
      return;
    }
    setValidation('');
    setError(null);
    try {
      const result = await parse.mutateAsync({ text: trimmed });
      onProposal({ ...result, text: trimmed });
    } catch (caught) {
      setError(describeAiError(caught));
    }
  }

  if (remaining === 0) {
    return (
      <div className="space-y-3">
        <div className="space-y-2">
          <label htmlFor="quick-add-description" className="text-sm font-medium">Describe a transaction</label>
          <Input
            ref={resolvedRef}
            id="quick-add-description"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={500}
            autoComplete="off"
            placeholder={'e.g. "coffee 2.50 yesterday"'}
            disabled
          />
        </div>
        <Button type="button" disabled><Sparkles aria-hidden="true" className="size-4" />Suggest</Button>
        <p role="alert">
          You've used today's AI suggestions. They reset at {formatAiResetTime(status.data.resetsAt)}. You can still add transactions manually.
        </p>
        <Button type="button" variant="outline" onClick={() => onAddManually(text)}>
          Add manually
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <form className="space-y-3" onSubmit={(event) => void submit(event)}>
        <div className="space-y-2">
          <label htmlFor="quick-add-description" className="text-sm font-medium">
            Describe a transaction
          </label>
          <Input
            ref={resolvedRef}
            id="quick-add-description"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={500}
            autoComplete="off"
            placeholder={'e.g. "coffee 2.50 yesterday"'}
            disabled={parse.isPending}
          />
        </div>
        <Button type="submit" disabled={parse.isPending}>
          <Sparkles aria-hidden="true" className="size-4" />
          {parse.isPending ? 'Thinking…' : 'Suggest'}
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">
        AI suggests the details. You review them before anything is saved.
      </p>
      <p className="text-xs text-muted-foreground">
        Your text is sent to an AI provider to generate the suggestion.
      </p>
      <p className="text-xs text-muted-foreground">
        {remaining} AI {remaining === 1 ? 'suggestion' : 'suggestions'} left today
      </p>
      {parse.isPending && <p role="status">Thinking…</p>}
      {validation && <Alert variant="destructive">{validation}</Alert>}
      {error && (
        <Alert variant="destructive">
          <p>{error.message}</p>
          {error.offerManual && (
            <Button type="button" variant="outline" onClick={() => onAddManually(text)}>
              Add manually
            </Button>
          )}
        </Alert>
      )}
    </div>
  );
}
