'use client';

import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import type { Suggestion } from '@specforge/spec-runtime';

import styles from './SuggestInput.module.css';

interface SuggestInputProps {
  id: string;
  value: string;
  suggestions: Suggestion[];
  placeholder?: string;
  autoFocus?: boolean;
  onChange: (value: string) => void;
}

const matches = (suggestion: Suggestion, words: string[]) => {
  const text =
    `${suggestion.label} ${suggestion.value} ${suggestion.detail ?? ''} ${suggestion.group}`.toLowerCase();
  return words.every((word) => text.includes(word));
};

/** A text input with answers to pick from. Typing narrows the list; anything may be written. */
export function SuggestInput({
  id,
  value,
  suggestions,
  placeholder,
  autoFocus,
  onChange,
}: SuggestInputProps) {
  const listId = useId();
  /** Set while typing. A picked answer must not narrow the list to itself. */
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);

  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return suggestions.filter((item) => matches(item, words));
  }, [suggestions, query]);
  const groups = useMemo(() => {
    const byName = new Map<string, { item: Suggestion; index: number }[]>();
    shown.forEach((item, index) =>
      byName.set(item.group, [...(byName.get(item.group) ?? []), { item, index }])
    );
    return [...byName];
  }, [shown]);

  const optionId = (index: number) => `${listId}-${index}`;
  const moveTo = (index: number) => {
    setActive(index);
    document.getElementById(optionId(index))?.scrollIntoView({ block: 'nearest' });
  };
  const pick = (item: Suggestion) => {
    onChange(item.value);
    setQuery('');
    setActive(-1);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    // Enter also confirms Japanese input being converted.
    if (event.nativeEvent.isComposing || shown.length === 0) return;
    if (event.key === 'ArrowDown') moveTo((active + 1) % shown.length);
    else if (event.key === 'ArrowUp') moveTo(active <= 0 ? shown.length - 1 : active - 1);
    else if (event.key === 'Enter' && shown[active]) pick(shown[active]);
    else if (event.key === 'Escape' && active >= 0) setActive(-1);
    else return;
    event.preventDefault();
  };

  return (
    <div className={styles.suggest}>
      <input
        id={id}
        className="input"
        role="combobox"
        aria-expanded={shown.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={shown[active] ? optionId(active) : undefined}
        autoFocus={autoFocus}
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setQuery(event.target.value);
          setActive(-1);
        }}
        onKeyDown={handleKeyDown}
      />
      <div id={listId} role="listbox" aria-label="候補" className={styles.list}>
        {groups.map(([group, items]) => (
          <div key={group} role="group" aria-label={group}>
            <p aria-hidden="true">{group}</p>
            {items.map(({ item, index }) => (
              <div
                key={item.value}
                id={optionId(index)}
                role="option"
                aria-selected={item.value === value}
                data-active={index === active}
                // Keep the focus in the input, so that Enter submits the picked answer.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(item)}
              >
                <span>{item.label}</span>
                {item.detail && item.detail !== item.label && <span>{item.detail}</span>}
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className={styles.hint} role="status">
        {shown.length === 0
          ? '合う候補はありません。書いた内容がそのまま答えになります。'
          : '候補から選ぶか、自由に書けます。'}
      </p>
    </div>
  );
}
