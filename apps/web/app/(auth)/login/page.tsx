'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { PageTitle } from '../../../components/common/PageTitle';

import { useAuth } from '../../../lib/auth';
import styles from '../auth.module.css';

export default function LoginPage() {
  const router = useRouter();
  const { login, isLoading, error, clearError } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const validateEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();
    setValidationError(null);

    if (!validateEmail(email)) {
      setValidationError('有効なメールアドレスを入力してください');
      return;
    }

    try {
      await login({ email, password });
      router.push('/');
    } catch {
      // Error is handled by auth context
    }
  };

  const displayError = validationError || error;

  return (
    <>
      <PageTitle title="ログイン" />
      <h1>ログイン</h1>
      {displayError && (
        <p className={styles.error} role="alert">
          {displayError}
        </p>
      )}
      <form onSubmit={handleSubmit}>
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
        <label>
          パスワード
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={isLoading}>
          {isLoading ? 'ログイン中…' : 'ログイン'}
        </button>
      </form>
      <p className={styles.alternative}>
        <Link href="/forgot-password">パスワードを忘れたとき</Link>
      </p>
      <p className={styles.alternative}>
        はじめての方は<Link href="/register">新規登録</Link>
      </p>
    </>
  );
}
