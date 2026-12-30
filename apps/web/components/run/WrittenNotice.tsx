import type { Fix } from '@specforge/spec-runtime';

import styles from './RunView.module.css';

/** An answer that has just been written, and how to take it back. */
export interface Written {
  text: string;
  run: () => void;
}

export function describeWritten(fix: Fix): string {
  return fix.write
    ? `「${fix.documentTitle}」に書き込みました。`
    : `「${fix.documentTitle}」の設計書を作りました。`;
}

export function WrittenNotice({
  written,
  onUndone,
}: {
  written: Written | undefined;
  onUndone: () => void;
}) {
  if (!written) return null;
  return (
    <p className={styles.written} role="status">
      {written.text}
      <button
        type="button"
        className="link"
        onClick={() => {
          written.run();
          onUndone();
        }}
      >
        元に戻す
      </button>
    </p>
  );
}
