'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';

import { PageTitle } from '../../../components/common/PageTitle';
import { AuthApiError, requestPasswordReset } from '../../../lib/auth';
import styles from '../auth.module.css';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string>();
  const [error, setError] = useState<string>();
  const [isSending, setIsSending] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    setIsSending(true);
    try {
      await requestPasswordReset(email);
      setSentTo(email);
    } catch (err) {
      setError(
        err instanceof AuthApiError
          ? err.message
          : '申し込めませんでした。サーバーにつながらない可能性があります'
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <>
      <PageTitle title="パスワードを忘れたとき" />
      <h1>パスワードを忘れたとき</h1>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {sentTo ? (
        <div className={styles.message} role="status">
          <p>
            <strong>{sentTo}</strong>
            が登録されていれば、再設定のリンクをメールで送ります。1時間以内に開いてください。
          </p>
          <p>
            届かないときは、迷惑メールのフォルダと、登録したアドレスかどうかを確かめてください。続けて申し込めるのは1時間に3回までです。
          </p>
          <button type="button" className="btn" onClick={() => setSentTo(undefined)}>
            別のアドレスで申し込む
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          <p className={styles.lead}>
            登録したメールアドレスに、新しいパスワードを決めるためのリンクを送ります。
          </p>
          <label>
            メールアドレス
            <input
              className="input"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <button type="submit" className="btn btn-primary" disabled={isSending}>
            {isSending ? '送信中…' : 'リンクを送る'}
          </button>
        </form>
      )}
      <p className={styles.alternative}>
        <Link href="/login">ログインに戻る</Link>
      </p>
    </>
  );
}
