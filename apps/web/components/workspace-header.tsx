import type { ReactNode } from 'react';

import { EditableTitle } from './common/EditableTitle';
import styles from './workspace.module.css';

export type View = 'edit' | 'cases' | 'run' | 'map' | 'health';

const VIEWS: { id: View; label: string }[] = [
  { id: 'edit', label: '設計書' },
  { id: 'cases', label: 'ユースケース' },
  { id: 'run', label: '試運転' },
  { id: 'map', label: '路線図' },
  { id: 'health', label: '点検' },
];

interface WorkspaceHeaderProps {
  title: string;
  onRename: (title: string) => void;
  view: View;
  onViewChange: (view: View) => void;
  /** Number of paths that do not reach the end. */
  blocked: number;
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
  blocked,
  isSaving,
  onImport,
  onExport,
  end,
}: WorkspaceHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.identity}>
        <span className={styles.brand}>SpecForge</span>
        <EditableTitle as="h1" label="プロジェクト名" value={title} onChange={onRename} />
      </div>

      <nav className={styles.views} aria-label="画面の切り替え">
        {VIEWS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-current={view === id ? 'page' : undefined}
            onClick={() => onViewChange(id)}
          >
            {label}
            {id === 'map' && blocked > 0 && (
              <span className={styles.badge}>
                {blocked}
                <span className="visually-hidden">本が途中で止まる</span>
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
