'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import { ProtectedRoute, UserMenu } from '../../components/auth';
import { Dialog } from '../../components/common/Dialog';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { PageTitle } from '../../components/common/PageTitle';
import {
  ApiError,
  createApiKey,
  deleteApiKey,
  listApiKeys,
  type ApiKey,
  type CreatedApiKey,
} from '../../lib/api';
import { connectionGuides } from '../../lib/mcp/connection-guides';
import shared from '../projects/projects.module.css';
import styles from './connect.module.css';

const messageOf = (error: unknown, fallback: string) =>
  error instanceof ApiError ? error.message : fallback;

const formatDate = (value: string) =>
  new Date(value).toLocaleString('ja-JP', { dateStyle: 'medium', timeStyle: 'short' });

function ConnectContent() {
  const [keys, setKeys] = useState<ApiKey[]>();
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [canWrite, setCanWrite] = useState(true);
  const [isIssuing, setIsIssuing] = useState(false);
  const [issued, setIssued] = useState<CreatedApiKey>();
  const [revoking, setRevoking] = useState<ApiKey>();

  useEffect(() => {
    listApiKeys()
      .then(setKeys)
      .catch((err) => setError(messageOf(err, '接続キーを読み込めませんでした')));
  }, []);

  const issue = async () => {
    setIsIssuing(true);
    setError(null);
    try {
      const created = await createApiKey(name.trim(), canWrite);
      setIssued(created);
      setKeys((current) => [created, ...(current ?? [])]);
      setName('');
    } catch (err) {
      setError(messageOf(err, '接続キーを発行できませんでした'));
    } finally {
      setIsIssuing(false);
    }
  };

  const revoke = async (key: ApiKey) => {
    setRevoking(undefined);
    setError(null);
    try {
      await deleteApiKey(key.id);
      setKeys((current) => current?.filter((item) => item.id !== key.id));
      setIssued((current) => (current?.id === key.id ? undefined : current));
    } catch (err) {
      setError(messageOf(err, '接続キーを取り消せませんでした'));
    }
  };

  return (
    <>
      <PageTitle title="AIツールとつなぐ" />
      <header className={shared.header}>
        <Link href="/projects" className="btn btn-quiet">
          プロジェクト一覧
        </Link>
        <UserMenu />
      </header>
      <main className={shared.main}>
        <div className={shared.head}>
          <h1>AIツールとつなぐ</h1>
        </div>
        <p className={styles.lead}>
          Claude
          CodeなどのAIツールから、設計書を読み書きし、試運転できます（MCP接続）。ツールごとに接続キーを発行してください。キーを持つツールは、あなたが開けるプロジェクトをすべて開けます。
        </p>

        <ErrorBanner message={error} onDismiss={() => setError(null)} />

        {issued ? (
          <IssuedKey issued={issued} onClose={() => setIssued(undefined)} />
        ) : (
          <form
            className={`${shared.form} ${styles.panel}`}
            onSubmit={(event) => {
              event.preventDefault();
              void issue();
            }}
          >
            <label>
              どのツールで使うか
              <input
                className="input"
                required
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="例: 自宅のClaude Code"
              />
            </label>
            <fieldset className={styles.choices}>
              <legend>できること</legend>
              <label>
                <input
                  type="radio"
                  name="access"
                  checked={canWrite}
                  onChange={() => setCanWrite(true)}
                />
                読み書き
                <span>設計書を作り、書き換え、問いに答えられます。削除はできません</span>
              </label>
              <label>
                <input
                  type="radio"
                  name="access"
                  checked={!canWrite}
                  onChange={() => setCanWrite(false)}
                />
                読むだけ
                <span>設計書を読み、試運転と点検の結果を見られます</span>
              </label>
            </fieldset>
            <div className={shared.buttons}>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!name.trim() || isIssuing}
              >
                {isIssuing ? '発行中…' : '接続キーを発行'}
              </button>
            </div>
          </form>
        )}

        <h2 className={styles.heading}>発行した接続キー</h2>
        {!keys ? (
          <p className={shared.quiet} role="status">
            {error ? '読み込めませんでした' : '読み込み中…'}
          </p>
        ) : keys.length === 0 ? (
          <p className={shared.quiet}>まだありません。</p>
        ) : (
          <ul className={`${shared.list} ${styles.keys}`}>
            {keys.map((key) => (
              <li key={key.id}>
                <div>
                  <strong>{key.name}</strong>
                  <span>
                    <code>{key.prefix}…</code> · {key.can_write ? '読み書き' : '読むだけ'} ·{' '}
                    {key.last_used_at
                      ? `最後に使った日時 ${formatDate(key.last_used_at)}`
                      : 'まだ使われていません'}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-quiet"
                  aria-label={`「${key.name}」を取り消す`}
                  onClick={() => setRevoking(key)}
                >
                  取り消す
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>

      {revoking && (
        <Dialog
          title={`「${revoking.name}」を取り消しますか？`}
          onClose={() => setRevoking(undefined)}
        >
          <p>このキーを使っているツールは、すぐにつながらなくなります。</p>
          <div className={shared.buttons}>
            <button type="button" className="btn" onClick={() => setRevoking(undefined)}>
              やめる
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void revoke(revoking)}>
              取り消す
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function IssuedKey({ issued, onClose }: { issued: CreatedApiKey; onClose: () => void }) {
  const guides = connectionGuides(window.location.origin, issued.key);
  const [guideId, setGuideId] = useState(guides[0]!.id);
  const [copied, setCopied] = useState(false);
  const guide = guides.find((item) => item.id === guideId)!;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(guide.text);
      setCopied(true);
    } catch {
      // Not allowed here. The text can still be selected by hand.
      setCopied(false);
    }
  };

  return (
    <section className={styles.panel} aria-label="発行した接続キーの使い方">
      <h2>「{issued.name}」の接続キーを発行しました</h2>
      <p className={styles.once}>
        キーが見られるのは今だけです。この画面を閉じる前にツールへ設定してください。
      </p>
      <div className={styles.tabs} role="group" aria-label="つなぐツール">
        {guides.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className="btn"
            aria-pressed={id === guideId}
            onClick={() => {
              setGuideId(id);
              setCopied(false);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <p>{guide.instruction}</p>
      <pre className={styles.code} tabIndex={0}>
        {guide.text}
      </pre>
      <div className={shared.buttons}>
        <button type="button" className="btn" onClick={onClose}>
          設定したので閉じる
        </button>
        <button type="button" className="btn btn-primary" onClick={() => void copy()}>
          {copied ? 'コピーしました' : 'コピー'}
        </button>
      </div>
    </section>
  );
}

export default function ConnectPage() {
  return (
    <ProtectedRoute>
      <ConnectContent />
    </ProtectedRoute>
  );
}
