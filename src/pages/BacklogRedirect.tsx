import { Navigate, useSearchParams } from 'react-router';

/**
 * `/backlog` (the ClickUp board) merged into `/bugs`. Kept for bookmarks and old notification
 * links: `/backlog?id=<x>` opens `/bugs` with that row's drawer open (R9).
 */
export default function BacklogRedirect() {
  const [params] = useSearchParams();
  const id = params.get('id');
  return <Navigate to={id ? `/bugs?id=${encodeURIComponent(id)}` : '/bugs'} replace />;
}
