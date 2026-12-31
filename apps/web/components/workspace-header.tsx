import type { ReactNode } from 'react';

import { Brand } from './brand/Brand';
import { EditableTitle } from './common/EditableTitle';
import styles from './workspace.module.css';

export type View = 'home' | 'edit' | 'cases' | 'run' | 'map' | 'health';

/** In the order of the work: where to start, what to write, how to try it, and the check. */
const VIEWS: { id: View; label: string; startsGroup?: boolean }[] = [
  { id: 'home', label: 'ホーム' },
  { id: 'edit', label: '設計書', startsGroup: true },
  { id: 'cases', label: 'ユースケース' },
  { id: 'run', label: '試運転', startsGroup: true },
  { id: 'map', label: '路線図' },
  { id: 'health', label: '点検', startsGroup: true },
];

interface WorkspaceHeaderProps {
  title: string;
  onRename: (title: string) => void;
  view: View;
  onViewChange: (view: View) => void;
  /** Number of questions left to answer. */
  questionCount: number;
  isSaving: boolean;
  onImport: () => void;
  onExport: () => void;
  end?: ReactNode;
}

export function WorkspaceHeader({
  title,
  onRename,
  view,
  onViewChange,
  questionCount,
  isSaving,
  onImport,
  onExport,
  end,
}: WorkspaceHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.identity}>
        <span className={styles.brand}>
          <Brand />
        </span>
        <EditableTitle as="h1" label="プロジェクト名" value={title} onChange={onRename} />
      </div>

      <nav className={styles.views} aria-label="画面の切り替え">
        {VIEWS.map(({ id, label, startsGroup }) => (
          <button
            key={id}
            type="button"
            data-starts-group={startsGroup}
            aria-current={view === id ? 'page' : undefined}
            onClick={() => onViewChange(id)}
          >
            {label}
            {id === 'home' && questionCount > 0 && (
              <span className={styles.badge}>
                {questionCount}
                <span className="visually-hidden">個の問いが残っている</span>
              </span>
            )}
          </button>
        ))}
      </nav>

      <div className={styles.actions}>
        <span role="status" className={styles.saving}>
          {isSaving ? '保存中…' : ''}
        </span>
        <button type="button" className="btn btn-quiet" onClick={onImport}>
          インポート
        </button>
        <button type="button" className="btn btn-quiet" onClick={onExport}>
          エクスポート
        </button>
        {end}
      </div>
    </header>
  );
}
