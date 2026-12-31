'use client';

import { use, useMemo } from 'react';
import Link from 'next/link';

import { ProtectedRoute, UserMenu } from '../../../components/auth';
import { ErrorBanner } from '../../../components/common/ErrorBanner';
import { LoadingScreen } from '../../../components/common/LoadingScreen';
import { PageTitle } from '../../../components/common/PageTitle';
import { DocumentEditor } from '../../../components/document-editor';
import type { ProjectStore } from '../../../hooks/project-store';
import { useProjectSync } from '../../../hooks/useProjectSync';

interface ProjectPageProps {
  params: Promise<{ id: string }>;
}

function ProjectWorkspace({ projectId }: { projectId: string }) {
  const sync = useProjectSync({ projectId });
  const { project, documentStates, isSaving, error, clearError } = sync;

  const store = useMemo(
    (): ProjectStore | undefined =>
      project
        ? {
            project,
            documentStates,
            isSaving,
            setFieldValue: sync.handleFieldValueChangeWithSync,
            addDocument: sync.handleAddDocumentWithSync,
            deleteDocument: sync.handleDeleteDocumentWithSync,
            renameDocument: sync.handleDocumentTitleChangeWithSync,
            renameProject: sync.handleProjectTitleChangeWithSync,
            importDocuments: sync.handleImportDocumentsWithSync,
            reorderDocuments: sync.handleReorderDocumentsWithSync,
          }
        : undefined,
    [
      project,
      documentStates,
      isSaving,
      sync.handleFieldValueChangeWithSync,
      sync.handleAddDocumentWithSync,
      sync.handleDeleteDocumentWithSync,
      sync.handleDocumentTitleChangeWithSync,
      sync.handleProjectTitleChangeWithSync,
      sync.handleImportDocumentsWithSync,
      sync.handleReorderDocumentsWithSync,
    ]
  );

  if (sync.isLoading) return <LoadingScreen />;

  if (!store) {
    return (
      <main style={{ maxWidth: '560px', padding: '48px 20px', margin: '0 auto' }}>
        <PageTitle />
        <ErrorBanner message={error} onDismiss={clearError} />
        <Link href="/projects" className="btn">
          プロジェクト一覧に戻る
        </Link>
      </main>
    );
  }

  return (
    <>
      {error && <ErrorBanner message={error} onDismiss={clearError} />}
      <DocumentEditor
        store={store}
        headerEnd={
          <>
            <Link href="/projects" className="btn btn-quiet">
              一覧
            </Link>
            <UserMenu />
          </>
        }
      />
    </>
  );
}

export default function ProjectPage({ params }: ProjectPageProps) {
  const { id } = use(params);
  return (
    <ProtectedRoute>
      <ProjectWorkspace projectId={id} />
    </ProtectedRoute>
  );
}
