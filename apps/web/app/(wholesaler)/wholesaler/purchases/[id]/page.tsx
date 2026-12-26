import { RetailerOrderDetailView } from '@/components/retailer/RetailerOrderDetail';

export default function WholesalerPurchasePage({
  params,
}: {
  params: { id: string };
}): React.ReactElement {
  return <RetailerOrderDetailView orderId={params.id} />;
}
