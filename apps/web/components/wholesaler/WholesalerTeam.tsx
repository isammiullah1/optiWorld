'use client';

import {
  WHOLESALER_FEATURES,
  WHOLESALER_FEATURE_LABELS,
  type WholesalerFeature,
  type WholesalerStaffMember,
} from '@optiworld/shared';
import { Trash2 } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { useEffect, useState } from 'react';

import {
  createWholesalerStaffAccount,
  deleteWholesalerStaffAccount,
  loadWholesalerStaff,
  saveWholesalerStaffAccount,
} from './wholesaler-account-api';

const fieldClass =
  'min-h-11 rounded-lg border border-line px-3 text-sm text-ink outline-none focus:border-action';

type Draft = {
  id: string | null;
  name: string;
  email: string;
  phone: string;
  password: string;
  role: 'ADMIN' | 'ORDER_HANDLER';
  isActive: boolean;
  features: WholesalerFeature[];
};

const EMPTY: Draft = {
  id: null,
  name: '',
  email: '',
  phone: '',
  password: '',
  role: 'ORDER_HANDLER',
  isActive: true,
  features: ['orders', 'notifications'],
};

export function WholesalerTeam(): React.ReactElement {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const [staff, setStaff] = useState<WholesalerStaffMember[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<WholesalerStaffMember | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const currentUserId = session?.user.userId;

  useEffect(() => {
    if (!token) {
      return;
    }
    void loadWholesalerStaff(token)
      .then((rows) => {
        setStaff(rows);
        setError(null);
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'Accounts could not be loaded'),
      );
  }, [token]);

  return (
    <section className="grid gap-3 rounded-xl border border-amber bg-amber-soft p-4 lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-md font-semibold text-ink">Team</h3>
          <p className="text-sm text-ink2">
            Create admin or staff accounts. Staff can be limited to selected sections.
          </p>
        </div>
        <button
          type="button"
          className="min-h-11 rounded-lg bg-action px-4 text-sm font-medium text-white"
          onClick={() => setDraft(EMPTY)}
        >
          Add account
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {staff === null && !error ? (
        <div className="h-16 animate-pulse rounded-lg bg-canvas" />
      ) : null}
      <ul className="grid gap-2">
        {staff?.map((member) => (
          <li
            key={member.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-white px-3 py-2"
          >
            <div>
              <p className="text-sm font-medium text-ink">
                {member.name}{' '}
                <span className="text-xs font-normal text-ink3">
                  {member.role === 'ADMIN' ? 'Admin' : 'Staff'}
                </span>
              </p>
              <p className="text-xs text-ink2">{member.email}</p>
              <p className="text-xs text-ink3">
                {member.isActive ? 'Active' : 'Inactive'}
                {member.role === 'ORDER_HANDLER'
                  ? ` · ${member.features.map((feature) => WHOLESALER_FEATURE_LABELS[feature]).join(', ') || 'No sections'}`
                  : ' · Full access'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="min-h-11 rounded-lg border border-line px-3 text-sm text-ink2"
                onClick={() =>
                  setDraft({
                    id: member.id,
                    name: member.name,
                    email: member.email,
                    phone: member.phone ?? '',
                    password: '',
                    role: member.role,
                    isActive: member.isActive,
                    features: member.features,
                  })
                }
              >
                Edit
              </button>
              {member.id === currentUserId ? null : (
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-danger bg-danger-soft px-3 text-xs font-semibold text-danger"
                  onClick={() => {
                    setRemoveError(null);
                    setRemoving(member);
                  }}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Delete
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {draft ? (
        <StaffForm
          draft={draft}
          saving={saving}
          onChange={setDraft}
          onClose={() => setDraft(null)}
          onSubmit={() => {
            if (!token) {
              return;
            }
            setSaving(true);
            setError(null);
            const request = draft.id
              ? saveWholesalerStaffAccount(token, draft.id, {
                  name: draft.name,
                  phone: draft.phone,
                  password: draft.password,
                  role: draft.role,
                  isActive: draft.isActive,
                  features: draft.features,
                })
              : createWholesalerStaffAccount(token, {
                  name: draft.name,
                  email: draft.email,
                  phone: draft.phone,
                  password: draft.password,
                  role: draft.role,
                  features: draft.features,
                });
            void request
              .then(() => loadWholesalerStaff(token))
              .then((rows) => {
                setStaff(rows);
                setDraft(null);
              })
              .catch((caught: unknown) =>
                setError(
                  caught instanceof Error ? caught.message : 'The account could not be saved',
                ),
              )
              .finally(() => setSaving(false));
          }}
        />
      ) : null}
      {removing ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center"
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            className="grid w-full max-w-md gap-3 rounded-t-xl border border-danger bg-danger-soft p-2 sm:rounded-xl"
          >
            <div className="rounded-lg bg-white p-4">
              <h2 className="text-lg font-semibold text-navy">Delete {removing.name}?</h2>
              <p className="mt-1 text-sm text-ink2">
                This account will no longer be able to sign in.
              </p>
              {removeError ? (
                <p role="alert" className="mt-2 text-sm text-danger">
                  {removeError}
                </p>
              ) : null}
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  className="min-h-11 rounded-lg border border-line px-3 text-sm text-ink2"
                  onClick={() => setRemoving(null)}
                >
                  Keep account
                </button>
                <button
                  type="button"
                  disabled={saving}
                  className="min-h-11 rounded-lg bg-danger px-4 text-sm font-medium text-white disabled:opacity-60"
                  onClick={() => {
                    if (!token) {
                      return;
                    }
                    setSaving(true);
                    setRemoveError(null);
                    void deleteWholesalerStaffAccount(token, removing.id)
                      .then(() => loadWholesalerStaff(token))
                      .then((rows) => {
                        setStaff(rows);
                        setRemoving(null);
                      })
                      .catch((caught: unknown) =>
                        setRemoveError(
                          caught instanceof Error
                            ? caught.message
                            : 'This account could not be deleted',
                        ),
                      )
                      .finally(() => setSaving(false));
                  }}
                >
                  {saving ? 'Deleting' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function StaffForm({
  draft,
  saving,
  onChange,
  onClose,
  onSubmit,
}: {
  draft: Draft;
  saving: boolean;
  onChange: (draft: Draft) => void;
  onClose: () => void;
  onSubmit: () => void;
}): React.ReactElement {
  return (
    <form
      className="grid gap-3 rounded-lg border border-line bg-white p-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <h4 className="text-sm font-semibold text-ink">
        {draft.id ? 'Edit account' : 'New account'}
      </h4>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-xs text-ink2">
          Name
          <input
            value={draft.name}
            onChange={(event) => onChange({ ...draft, name: event.target.value })}
            className={fieldClass}
            required
          />
        </label>
        <label className="grid gap-1 text-xs text-ink2">
          Email
          <input
            type="email"
            value={draft.email}
            disabled={draft.id !== null}
            onChange={(event) => onChange({ ...draft, email: event.target.value })}
            className={`${fieldClass} disabled:bg-canvas`}
            required
          />
        </label>
        <label className="grid gap-1 text-xs text-ink2">
          Phone
          <input
            value={draft.phone}
            onChange={(event) => onChange({ ...draft, phone: event.target.value })}
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1 text-xs text-ink2">
          {draft.id ? 'New password' : 'Password'}
          <input
            type="password"
            value={draft.password}
            onChange={(event) => onChange({ ...draft, password: event.target.value })}
            className={fieldClass}
            required={draft.id === null}
            minLength={draft.id ? undefined : 8}
          />
        </label>
        <label className="grid gap-1 text-xs text-ink2">
          Role
          <select
            value={draft.role}
            onChange={(event) =>
              onChange({
                ...draft,
                role: event.target.value === 'ADMIN' ? 'ADMIN' : 'ORDER_HANDLER',
              })
            }
            className={fieldClass}
          >
            <option value="ORDER_HANDLER">Staff</option>
            <option value="ADMIN">Admin</option>
          </select>
        </label>
        {draft.id ? (
          <label className="flex min-h-11 items-center gap-2 self-end text-sm text-ink">
            <input
              type="checkbox"
              checked={draft.isActive}
              onChange={(event) => onChange({ ...draft, isActive: event.target.checked })}
            />
            Account is active
          </label>
        ) : null}
      </div>
      {draft.role === 'ORDER_HANDLER' ? (
        <fieldset className="grid gap-2">
          <legend className="text-xs text-ink2">Sections this staff account can use</legend>
          <div className="flex flex-wrap gap-2">
            {WHOLESALER_FEATURES.map((feature) => {
              const checked = draft.features.includes(feature);
              return (
                <label
                  key={feature}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      onChange({
                        ...draft,
                        features: checked
                          ? draft.features.filter((item) => item !== feature)
                          : [...draft.features, feature],
                      })
                    }
                  />
                  {WHOLESALER_FEATURE_LABELS[feature]}
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : (
        <p className="text-sm text-ink2">Admins can use every section and manage accounts.</p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving}
          className="min-h-11 rounded-lg bg-action px-4 text-sm font-medium text-white disabled:opacity-60"
        >
          {saving ? 'Saving' : 'Save account'}
        </button>
        <button
          type="button"
          className="min-h-11 rounded-lg border border-line bg-white px-4 text-sm text-ink2"
          onClick={onClose}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
