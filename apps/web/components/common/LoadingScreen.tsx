import { PageTitle } from './PageTitle';

export function LoadingScreen({ label = '読み込み中…' }: { label?: string }) {
  return (
    <div
      role="status"
      style={{
        display: 'grid',
        placeContent: 'center',
        justifyItems: 'center',
        gap: '12px',
        minHeight: '100vh',
        color: 'var(--ink-3)',
        fontSize: '0.875rem',
      }}
    >
      <PageTitle />
      <span
        aria-hidden="true"
        style={{
          width: '32px',
          height: '32px',
          border: '3px solid var(--line)',
          borderTopColor: 'var(--accent)',
          borderRadius: '50%',
          animation: 'spin 1s linear infinite',
        }}
      />
      {label}
    </div>
  );
}
