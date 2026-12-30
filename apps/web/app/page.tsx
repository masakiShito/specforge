'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { LoadingScreen } from '../components/common/LoadingScreen';
import { useAuth } from '../lib/auth';

export default function HomePage() {
  const router = useRouter();
  const { isLoading, isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isLoading) {
      router.replace(isAuthenticated ? '/projects' : '/login');
    }
  }, [isLoading, isAuthenticated, router]);

  return <LoadingScreen />;
}
