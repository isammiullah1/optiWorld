'use client';

import {
  JOB_STATUS_LABEL,
  type LabBill,
  type LabClientRow,
  type LabFeature,
  type LabKanbanCard,
  type RetailerAlert,
} from '@optiworld/shared';
import { LayoutDashboard, Plus } from 'lucide-react';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { formatRelativeTime } from '@/components/retailer/dashboard-format';

import { AddLabJobDialog } from './AddLabJobDialog';
import { JOB_STAGE_LOOK } from './job-stage-look';
import { loadLabProfile } from './lab-account-api';
import { loadLabBoard, loadLabClients } from './lab-api';
import { loadLabNotifications } from './lab-notifications-api';
import { WalkInInvoice } from './WalkInInvoice';

export function LabDashboard(): React.ReactElement {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const [labName, setLabName] = useState('');
  const [features, setFeatures] = useState<LabFeature[] | null>(null);
  const [jobs, setJobs] = useState<LabKanbanCard[] | null>(null);
  const [notices, setNotices] = useState<RetailerAlert[] | null>(null);
  const [clients, setClients] = useState<LabClientRow[]>([]);
  const [adding, setAdding] = useState(false);
  const [invoice, setInvoice] = useState<LabBill | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token || !adding) {
      return;
    }
    void loadLabClients(token)
      .then(setClients)
      .catch(() => undefined);
  }, [adding, token]);

  useEffect(() => {
    if (!token) {
      return;
    }
    let active = true;
    void loadLabProfile(token)
      .then(async (profile) => {
        if (!active) {
          return;
        }
        setLabName(profile.laboratory.name);
        setFeatures(profile.features);
        const canJobs = profile.features.includes('jobs');
        const [board, notes, nextClients] = await Promise.all([
          canJobs ? loadLabBoard(token, {}) : Promise.resolve(null),
          profile.features.includes('notifications')
            ? loadLabNotifications(token)
            : Promise.resolve(null),
          canJobs ? loadLabClients(token) : Promise.resolve([]),
        ]);
        if (!active) {
          return;
        }
        setJobs(board?.jobs ?? null);
        setNotices(notes);
        setClients(nextClients);
        setError(null);
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(caught instanceof Error ? caught.message : 'The dashboard could not be loaded');
        }
      });
    return () => {
      active = false;
    };
  }, [token, refreshKey]);

  const activeJobs = (jobs ?? []).filter(
    (job) =>
      job.status !== 'DISPATCHED' &&
      job.status !== 'CANCELLED' &&
      job.status !== 'REJECTED' &&
      job.status !== 'OUTSOURCED',
  );
  const unread = notices?.filter((notice) => !notice.isRead).length ?? 0;
  const canAdd = Boolean(token) && features?.includes('jobs') === true;

  return (
    <section className="grid gap-4">
      <div className="ow-glass-card-strong flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="relative">
          <div className="flex min-w-0 items-center gap-2">
            <LayoutDashboard size={22} className="shrink-0 text-navy" aria-hidden="true" />
            <h2 className="text-xl font-semibold text-ink">{labName || 'Laboratory'}</h2>
          </div>
          <p className="text-sm text-ink2">Jobs in progress and notices from connected shops.</p>
        </div>
        {canAdd && token ? (
          <button
            type="button"
            className="relative inline-flex min-h-11 items-center justify-center gap-2 rounded-[18px] bg-action px-4 text-sm font-semibold text-white"
            onClick={() => setAdding(true)}
          >
            <Plus size={16} aria-hidden="true" />
            Add New Job
          </button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {features === null && !error ? <div className="ow-glass-card h-40 animate-pulse" /> : null}
      {features ? (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="grid gap-3">
            {features.includes('jobs') && jobs ? (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {JOB_STAGE_LOOK.map((stage) => {
                    const count = jobs.filter((job) => stage.match(job.status)).length;
                    const Icon = stage.icon;
                    return (
                      <Link
                        key={stage.id}
                        href="/laboratory/jobs"
                        className="ow-glass-card-strong flex items-center gap-3 px-3 py-3"
                      >
                        <span
                          className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${stage.tone}`}
                        >
                          <Icon className="h-6 w-6" aria-hidden />
                        </span>
                        <span className="relative">
                          <p className="text-xs font-medium uppercase tracking-wide text-ink2">
                            {stage.label}
                          </p>
                          <p className="mt-1 text-2xl font-semibold text-ink">{count}</p>
                        </span>
                      </Link>
                    );
                  })}
                </div>
                <article className="ow-glass-card">
                  <header className="relative flex items-center justify-between gap-3 border-b border-[var(--ow-glass-edge-soft)] px-4 py-3">
                    <h3 className="text-md font-semibold text-ink">Active jobs</h3>
                    <Link href="/laboratory/jobs" className="text-sm font-medium text-action">
                      Open board
                    </Link>
                  </header>
                  {activeJobs.length === 0 ? (
                    <p className="relative px-4 py-6 text-sm text-ink2">No jobs are in progress.</p>
                  ) : (
                    <ul className="relative grid max-h-[538px] content-start gap-3 overflow-y-auto overscroll-contain p-3 sm:grid-cols-2">
                      {activeJobs.map((job) => {
                        const stage = JOB_STAGE_LOOK.find((item) => item.match(job.status));
                        const Icon = stage?.icon;
                        const tone = stage?.tone ?? 'border-line bg-canvas text-ink2';
                        return (
                          <li key={job.id}>
                            <Link
                              href={`/laboratory/jobs?job=${job.id}`}
                              className="ow-glass-chip flex h-full min-h-11 items-start gap-3 p-3"
                            >
                              <span
                                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border ${tone}`}
                              >
                                {Icon ? <Icon className="h-5 w-5" aria-hidden="true" /> : null}
                              </span>
                              <span className="grid min-w-0 flex-1 gap-1">
                                <span className="flex items-start justify-between gap-2">
                                  <span className="font-mono text-sm font-semibold text-navy">
                                    {job.referenceNumber}
                                  </span>
                                  <span className="flex shrink-0 flex-wrap justify-end gap-1">
                                    <span
                                      className={`rounded-full border px-2 py-0.5 text-xs font-medium ${tone}`}
                                    >
                                      {JOB_STATUS_LABEL[job.status]}
                                    </span>
                                    {job.isUrgent ? (
                                      <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-medium text-danger">
                                        Urgent
                                      </span>
                                    ) : null}
                                  </span>
                                </span>
                                <span className="truncate text-sm font-medium text-ink">
                                  {job.patientName}
                                </span>
                                {job.retailerName ? (
                                  <span className="truncate text-sm text-ink2">
                                    {job.retailerName}
                                  </span>
                                ) : null}
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </article>
              </>
            ) : (
              <article className="ow-glass-card p-4">
                <h3 className="relative text-md font-semibold text-ink">Jobs</h3>
                <p className="relative mt-1 text-sm text-ink2">
                  This account cannot open the job board.
                </p>
              </article>
            )}
          </div>
          <aside className="ow-glass-card">
            <header className="relative flex items-center justify-between gap-3 border-b border-[var(--ow-glass-edge-soft)] px-4 py-3">
              <h3 className="text-md font-semibold text-ink">Notifications</h3>
              {features.includes('notifications') ? (
                <Link href="/laboratory/notifications" className="text-sm font-medium text-action">
                  {unread > 0 ? `${unread} unread` : 'View all'}
                </Link>
              ) : null}
            </header>
            {features.includes('notifications') && notices ? (
              notices.length === 0 ? (
                <p className="relative px-4 py-6 text-sm text-ink2">
                  No notices yet. A shop assignment will show up here.
                </p>
              ) : (
                <>
                  <div className="relative flex flex-wrap gap-2 px-3 py-3">
                    {noticeCounts(notices).map((item) => (
                      <span
                        key={item.label}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${item.row}`}
                      >
                        {item.label} {item.count}
                      </span>
                    ))}
                  </div>
                  <ul className="relative">
                    {notices.slice(0, 6).map((notice) => {
                      const tone = noticeTone(notice);
                      return (
                        <li
                          key={notice.id}
                          className="border-t border-[var(--ow-glass-edge-soft)] px-4 py-3"
                        >
                          <p
                            className={`text-xs font-medium uppercase tracking-wide ${
                              tone.row.split(' ').find((part) => part.startsWith('text-')) ??
                              'text-ink2'
                            }`}
                          >
                            {tone.label}
                          </p>
                          <p
                            className={`text-sm text-ink ${notice.isRead ? 'font-medium' : 'font-semibold'}`}
                          >
                            {notice.title}
                          </p>
                          <p className="text-sm text-ink2">{notice.body}</p>
                          <p className="mt-1 text-xs text-ink2">
                            {formatRelativeTime(notice.createdAt)}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )
            ) : (
              <p className="relative px-4 py-6 text-sm text-ink2">
                This account cannot open notifications.
              </p>
            )}
          </aside>
        </div>
      ) : null}
      {adding && token ? (
        <AddLabJobDialog
          token={token}
          clients={clients}
          initialClientId=""
          onClose={() => setAdding(false)}
          onCreated={(_reference, createdInvoice) => {
            setAdding(false);
            setInvoice(createdInvoice);
            setRefreshKey((current) => current + 1);
          }}
        />
      ) : null}
      {invoice && token ? (
        <WalkInInvoice token={token} bill={invoice} onClose={() => setInvoice(null)} />
      ) : null}
    </section>
  );
}

const NOTICE_TONES = {
  JOBS: { label: 'New jobs', row: 'border-action bg-action-soft text-action' },
  REQUESTS: { label: 'Shop requests', row: 'border-danger bg-danger-soft text-danger' },
  UPDATES: { label: 'Job updates', row: 'border-teal bg-teal-soft text-teal' },
  CONNECTIONS: { label: 'Connections', row: 'border-navy bg-[var(--ow-navy-soft)] text-navy' },
  STOCK: { label: 'Low stock', row: 'border-amber bg-amber-soft text-amber' },
} as const;

function noticeCounts(
  notices: readonly RetailerAlert[],
): Array<{ label: string; row: string; count: number }> {
  const totals = new Map<string, { label: string; row: string; count: number }>();
  for (const notice of notices) {
    const tone = noticeTone(notice);
    const current = totals.get(tone.label) ?? { label: tone.label, row: tone.row, count: 0 };
    current.count += 1;
    totals.set(tone.label, current);
  }
  return [...totals.values()];
}

function noticeTone(alert: RetailerAlert): { label: string; row: string } {
  if (alert.type === 'LOW_STOCK') {
    return NOTICE_TONES.STOCK;
  }
  if (alert.type === 'CONNECTION_REQUEST') {
    return NOTICE_TONES.CONNECTIONS;
  }
  if (alert.title === 'New job assigned') {
    return NOTICE_TONES.JOBS;
  }
  if (/request/i.test(alert.title)) {
    return NOTICE_TONES.REQUESTS;
  }
  return NOTICE_TONES.UPDATES;
}
