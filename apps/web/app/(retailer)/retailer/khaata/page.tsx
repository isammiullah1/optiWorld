import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';

import { authOptions } from '@/auth';
import { KhaataOverview } from '@/components/retailer/KhaataOverview';

export default async function KhaataPage(): Promise<React.ReactElement> {
  const session = await getServerSession(authOptions);
  if (session?.user.role === 'STAFF') {
    redirect('/retailer/dashboard');
  }
  return <KhaataOverview />;
}
