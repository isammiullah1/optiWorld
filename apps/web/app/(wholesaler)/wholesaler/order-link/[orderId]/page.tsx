'use client';

import { RetailerOrderDetailSchema, WholesalerOrderDetailSchema } from '@optiworld/shared';
import { useSession } from 'next-auth/react';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { z } from 'zod';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

const EnvelopeSchema = z.object({
  success: z.literal(true),
  data: z.unknown(),
});

export default function WholesalerOrderLinkPage(): React.ReactElement {
  const params = useParams<{ orderId: string }>();
  const router = useRouter();
  const { data: session, status } = useSession();
  const [error, setError] = useState('');

  useEffect(() => {
    const token = session?.accessToken;
    const orderId = params.orderId;
    if (status === 'loading' || !token || !orderId) {
      return;
    }
    let active = true;
    void fetch(`${API_BASE}/api/v1/orders/${orderId}`, {
      headers: { authorization: `Bearer ${token}` },
    })
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);
        const envelope = EnvelopeSchema.safeParse(payload);
        if (!response.ok || !envelope.success) {
          throw new Error('This order could not be opened');
        }
        if (WholesalerOrderDetailSchema.safeParse(envelope.data.data).success) {
          router.replace(`/wholesaler/orders/${orderId}`);
          return;
        }
        if (RetailerOrderDetailSchema.safeParse(envelope.data.data).success) {
          router.replace(`/wholesaler/purchases/${orderId}`);
          return;
        }
        throw new Error('This order could not be opened');
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(caught instanceof Error ? caught.message : 'This order could not be opened');
        }
      });
    return () => {
      active = false;
    };
  }, [params.orderId, router, session?.accessToken, status]);

  if (error) {
    return (
      <p role="alert" className="text-sm text-danger">
        {error}
      </p>
    );
  }
  return <div className="h-40 animate-pulse rounded-xl bg-white" />;
}
