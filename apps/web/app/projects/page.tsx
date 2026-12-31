'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { ProtectedRoute, UserMenu } from '../../components/auth';
import { Brand } from '../../components/brand/Brand';
import { Dialog } from '../../components/common/Dialog';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { PageTitle } from '../../components/common/PageTitle';
import {
  listProjects,
  createProject,
  deleteProject,
  ApiError,
  type ApiProjectListItem,
} from '../../lib/api';
import styles from './projects.module.css';

/** Titles are often Japanese and leave nothing to build a key from, so always add a unique end. */
function createKey(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || 'project'}-${Math.random().toString(36).slice(2, 8)}`;
}

function ProjectsListContent() {
  const router = useRouter();
  const [projects, setProjects] = useState<ApiProjectListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const [newProjectTitle, setNewProjectTitle] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Load projects
  useEffect(() => {
    async function loadProjects() {
      try {
        setIsLoading(true);
        setError(null);
        const data = await listProjects();
        setProjects(data);
      } catch (err) {
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError('プロジェクトの読み込みに失敗しました');
        }
      } finally {
        setIsLoading(false);
      }
    }
    loadProjects();
  }, []);

  const handleCreateProject = useCallback(async () => {
    if (!newProjectTitle.trim()) return;

    try {
      setIsCreating(true);
      setError(null);
      const project = await createProject({
        title: newProjectTitle.trim(),
        key: createKey(newProjectTitle),
      });
      setShowCreateModal(false);
      setNewProjectTitle('');
      router.push(`/projects/${project.id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('プロジェクトの作成に失敗しました');
      }
    } finally {
      setIsCreating(false);
    }
  }, [newProjectTitle, router]);

  const handleDeleteProject = useCallback(async (projectId: string) => {
    try {
      setIsDeleting(true);
      setError(null);
      await deleteProject(projectId);
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
      setShowDeleteConfirm(null);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('プロジェクトの削除に失敗しました');
      }
    } finally {
      setIsDeleting(false);
    }
  }, []);

  return (
    <>
      <PageTitle title="プロジェクト" />
      <header className={styles.header}>
        <Brand size={24} />
        <UserMenu />
      </header>
      <main className={styles.main}>
        <div className={styles.head}>
          <h1>プロジェクト</h1>
          <div>
            <Link href="/demo" className="btn btn-quiet">
              サンプルを見る
            </Link>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowCreateModal(true)}
            >
              新規プロジェクト
            </button>
          </div>
        </div>

        <ErrorBanner message={error} onDismiss={() => setError(null)} />

        {isLoading ? (
          <p className={styles.quiet} role="status">
            読み込み中…
          </p>
        ) : projects.length === 0 ? (
          <div className={styles.empty}>
            <h2>最初のプロジェクトを作りましょう</h2>
            <p>どんなものかを先に見たいときは、サンプルの設計書を試運転できます。</p>
            <Link href="/demo" className="btn">
              サンプルを試運転する
            </Link>
          </div>
        ) : (
          <ul className={styles.list}>
            {projects.map((project) => (
              <li key={project.id}>
                <Link href={`/projects/${project.id}`}>
                  <strong>{project.title}</strong>
                  <span>
                    設計書 {project.document_count}件
                    {project.description && ` · ${project.description}`}
                  </span>
                </Link>
                <button
                  type="button"
                  className="btn btn-quiet"
                  aria-label={`「${project.title}」を削除`}
                  onClick={() => setShowDeleteConfirm(project.id)}
                >
                  削除
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>

      {showCreateModal && (
        <Dialog title="新規プロジェクト" onClose={() => setShowCreateModal(false)}>
          <form
            className={styles.form}
            onSubmit={(event) => {
              event.preventDefault();
              void handleCreateProject();
            }}
          >
            <label>
              プロジェクト名
              <input
                className="input"
                autoFocus
                required
                maxLength={100}
                value={newProjectTitle}
                onChange={(e) => setNewProjectTitle(e.target.value)}
                placeholder="例: 会員管理システム"
              />
            </label>
            <div className={styles.buttons}>
              <button type="button" className="btn" onClick={() => setShowCreateModal(false)}>
                やめる
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!newProjectTitle.trim() || isCreating}
              >
                {isCreating ? '作成中…' : '作成する'}
              </button>
            </div>
          </form>
        </Dialog>
      )}

      {showDeleteConfirm && (
        <Dialog
          title={`「${projects.find((item) => item.id === showDeleteConfirm)?.title}」を削除しますか？`}
          onClose={() => setShowDeleteConfirm(null)}
        >
          <p>中の設計書もすべて消えます。元には戻せません。</p>
          <div className={styles.buttons}>
            <button type="button" className="btn" onClick={() => setShowDeleteConfirm(null)}>
              やめる
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => handleDeleteProject(showDeleteConfirm)}
              disabled={isDeleting}
            >
              {isDeleting ? '削除中…' : '削除する'}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

export default function ProjectsPage() {
  return (
    <ProtectedRoute>
      <ProjectsListContent />
    </ProtectedRoute>
  );
}
