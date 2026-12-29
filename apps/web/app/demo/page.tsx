'use client';

import Link from 'next/link';

import { LoadingScreen } from '../../components/common/LoadingScreen';
import { DocumentEditor } from '../../components/document-editor';
import { useLocalProject } from '../../hooks/useLocalProject';

export default function DemoPage() {
  const { store, reset } = useLocalProject();
  if (!store) return <LoadingScreen />;

  return (
    <DocumentEditor
      store={store}
      initialView="map"
      headerEnd={
        <>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => {
              if (window.confirm('お試しで変更した内容を消して、最初のサンプルに戻しますか？'))
                reset();
            }}
          >
            最初に戻す
          </button>
          <Link href="/login" className="btn">
            ログイン
          </Link>
        </>
      }
    />
  );
}
