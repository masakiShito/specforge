'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';

import { PageTitle } from '../../../components/common/PageTitle';
import { AuthApiError, confirmPasswordReset } from '../../../lib/auth';
import styles from '../auth.module.css';

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);
  const [isDone, setIsDone] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    if (password !== confirmPassword) {
      setError('パスワードが一致しません');
      return;
    }

    setIsSaving(true);
    try {
      // The mailed link carries the token after '#', which is never sent to a server.
      await confirmPasswordReset(window.location.hash.slice(1), password);
      setIsDone(true);
    } catch (err) {
      setError(
        err instanceof AuthApiError
          ? err.message
          : '変更できませんでした。サーバーにつながらない可能性があります'
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (isDone) {
    return (
      <>
        <PageTitle title="新しいパスワード" />
        <h1>パスワードを変えました</h1>
        <div className={styles.message} role="status">
          <p>ほかの端末やブラウザも含めて、いったんログアウトしました。</p>
          <Link href="/login" className="btn btn-primary">
            ログインする
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <PageTitle title="新しいパスワード" />
      <h1>新しいパスワードを決める</h1>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <form onSubmit={handleSubmit}>
        <label>
          新しいパスワード（8文字以上）
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <label>
          新しいパスワード（確認）
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={isSaving}>
          {isSaving ? '変更中…' : 'パスワードを変える'}
        </button>
      </form>
      <p className={styles.alternative}>
        リンクが使えないときは
        <Link href="/forgot-password">もう一度申し込む</Link>
      </p>
    </>
  );
}
