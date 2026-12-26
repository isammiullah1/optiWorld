import { WholesalerCatalogView } from '@/components/retailer/WholesalerCatalog';

export default function WholesalerBuyCatalogPage({
  params,
}: {
  params: { id: string };
}): React.ReactElement {
  return <WholesalerCatalogView wholesalerId={params.id} />;
}
