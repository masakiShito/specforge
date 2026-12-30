'use client';

import { useState } from 'react';

import styles from './EditableTitle.module.css';

interface EditableTitleProps {
  as?: 'h1' | 'h2';
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export function EditableTitle({ as: Heading = 'h2', label, value, onChange }: EditableTitleProps) {
  const [draft, setDraft] = useState<string | null>(null);

  if (draft === null) {
    return (
      <Heading className={styles.heading}>
        <button type="button" title={`${label}を編集`} onClick={() => setDraft(value)}>
          {value}
        </button>
      </Heading>
    );
  }

  const commit = () => {
    const next = draft.trim();
    if (next && next !== value) onChange(next);
    setDraft(null);
  };

  return (
    <input
      autoFocus
      className={styles.input}
      aria-label={label}
      maxLength={100}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        // Enter also confirms kana conversion; only a plain Enter ends editing
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) commit();
        if (event.key === 'Escape') setDraft(null);
      }}
    />
  );
}
