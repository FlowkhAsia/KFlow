import StreamingWorkspace from '@/components/StreamingWorkspace';
import { getInitialSSRStreamingPage } from '@/lib/graphql-schema';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const initialData = await getInitialSSRStreamingPage('ALL');
  return <StreamingWorkspace initialData={initialData} />;
}
