'use client';

import type { ShopLabService } from '@optiworld/shared';
import { useSession } from 'next-auth/react';
import { useEffect, useState } from 'react';

import { isShopOwnerRole } from '@/lib/shop-scope';
import { Scissors } from 'lucide-react';
import { PageHeading } from '@/components/PageHeading';
import { labServiceLook } from '../laboratory/service-look';
import { loadShopExpenseServices, saveShopExpenseService } from './pos-api';

export function ShopLabServices(): React.ReactElement {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const canEdit = isShopOwnerRole(session?.user.role);
  const [rows, setRows] = useState<ShopLabService[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');

  function reload(): void {
    if (!token) {
      return;
    }
    void loadShopExpenseServices(token)
      .then((next) => {
        setRows(next);
        setError(null);
      })
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : 'Lab services could not be loaded.');
      });
  }

  useEffect(() => {
    reload();
  }, [token]);

  return (
    <section className="grid gap-4">
      <PageHeading
        icon={Scissors}
        title="Lab services"
        subtitle="Jobs such as cutting, edging, and fitting. The price is filled in on the bill and can still be changed there. It is kept as lab expense and is not added to the customer total."
      />
      {error ? (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
      {rows === null ? (
        <div className="h-40 animate-pulse rounded-xl border border-line bg-white" />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-navy text-left">
                {['Job', 'Price', 'On the bill'].map((heading) => (
                  <th
                    key={heading}
                    className="border border-navy px-3 py-2 text-xs font-medium uppercase tracking-wide text-white"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <ServiceRow
                  key={row.id}
                  row={row}
                  editable={canEdit}
                  onSave={async (next) => {
                    if (!token) {
                      return;
                    }
                    await saveShopExpenseService(token, row.id, next);
                    reload();
                  }}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {canEdit ? (
        <form
          className="flex flex-wrap items-end gap-3 rounded-xl border-2 border-action bg-action-soft p-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (
              !token ||
              name.trim().length === 0 ||
              !/^\d{1,10}(\.\d{1,2})?$/.test(price.trim())
            ) {
              setError('Enter a job name and a price.');
              return;
            }
            void saveShopExpenseService(token, null, {
              name: name.trim(),
              price: price.trim(),
              isActive: true,
            })
              .then(() => {
                setName('');
                setPrice('');
                reload();
              })
              .catch((caught: unknown) => {
                setError(
                  caught instanceof Error ? caught.message : 'The lab job could not be added.',
                );
              });
          }}
        >
          <label className="grid gap-1 text-xs text-ink2">
            New job
            <span className="flex items-center gap-2">
              <ServiceGlyph name={name || 'Job'} />
              <input
                aria-label="New lab job"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="min-h-11 rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-action"
              />
            </span>
          </label>
          <label className="grid gap-1 text-xs text-ink2">
            Price
            <input
              aria-label="New lab job price"
              value={price}
              inputMode="decimal"
              onChange={(event) => setPrice(event.target.value)}
              className="min-h-11 w-32 rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-action"
            />
          </label>
          <button
            type="submit"
            className="min-h-11 rounded-lg bg-action px-4 text-sm font-medium text-white"
          >
            Add job
          </button>
        </form>
      ) : (
        <p className="text-sm text-ink2">The shop owner edits these prices.</p>
      )}
    </section>
  );
}

function ServiceGlyph({ name }: { name: string }): React.ReactElement {
  const look = labServiceLook(name);
  const Icon = look.icon;
  return (
    <span
      title={name}
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-white ${look.tone}`}
    >
      <Icon size={16} aria-hidden="true" />
    </span>
  );
}

function ServiceRow({
  row,
  editable,
  onSave,
}: {
  row: ShopLabService;
  editable: boolean;
  onSave: (input: { name: string; price: string; isActive: boolean }) => Promise<void>;
}): React.ReactElement {
  const [price, setPrice] = useState(row.price);
  const [active, setActive] = useState(row.isActive);
  return (
    <tr>
      <td className="border border-line px-3 py-2 text-sm text-ink">
        <span className="flex items-center gap-2">
          <ServiceGlyph name={row.name} />
          {row.name}
        </span>
      </td>
      <td className="border border-line px-3 py-2">
        <input
          aria-label={`${row.name} price`}
          value={price}
          disabled={!editable}
          inputMode="decimal"
          onChange={(event) => setPrice(event.target.value)}
          onBlur={() => {
            if (price !== row.price && /^\d{1,10}(\.\d{1,2})?$/.test(price)) {
              void onSave({ name: row.name, price, isActive: active }).catch(() =>
                setPrice(row.price),
              );
            }
          }}
          className="h-11 w-28 rounded-lg border border-line px-2 text-sm text-ink outline-none focus:border-action disabled:bg-canvas"
        />
      </td>
      <td className="border border-line px-3 py-2">
        <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={active}
            disabled={!editable}
            onChange={(event) => {
              const next = event.target.checked;
              setActive(next);
              void onSave({ name: row.name, price, isActive: next }).catch(() =>
                setActive(row.isActive),
              );
            }}
            className="h-4 w-4 accent-action"
          />
          Shown on the bill
        </label>
      </td>
    </tr>
  );
}
