import { useCallback, type ReactElement } from 'react';

import { ShopIdentity } from '../../components/shared';
import { DirectoryScreen } from '../shared/DirectoryScreen';
import { loadMobileLabInventory } from '../../services/mobile-directory';

export function InventoryScreen({ onOpen }: { onOpen: (itemId: string) => void }): ReactElement {
  const load = useCallback(async () => {
    const items = await loadMobileLabInventory();
    return items.map((item) => ({
      id: item.id,
      title: item.name,
      detail: `${item.category} · ${item.quantity} ${item.unit}${item.unitCost ? ` · ₨ ${item.unitCost}` : ''}`,
      status: item.lowStock ? 'LOW_STOCK' : 'AVAILABLE',
    }));
  }, []);

  return (
    <DirectoryScreen
      emptyDescription="Lens blanks and materials you stock show up here."
      emptyTitle="No lab inventory"
      header={<ShopIdentity />}
      load={load}
      onOpen={onOpen}
      title="Inventory"
    />
  );
}
