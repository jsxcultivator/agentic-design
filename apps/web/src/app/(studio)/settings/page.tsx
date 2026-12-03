'use client';

import { useState, type ReactNode } from 'react';
import { LogOut } from 'lucide-react';
import { useConnection, useMe } from '@/lib/connection';
import { ConnectForm } from '@/components/connect-screen';
import { useToast } from '@/components/toast';
import { Badge, Button, ConfirmDialog, Page, PageHeader } from '@/components/ui';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[150px_1fr] gap-4 py-2.5 text-[13px]">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

export default function SettingsPage() {
  const me = useMe();
  const { conn, disconnect } = useConnection();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [changing, setChanging] = useState(false);

  return (
    <Page>
      <PageHeader title="Settings" description="The API server and key this browser is using." />

      <section className="max-w-[640px] rounded-xl border border-line bg-panel px-5 py-2">
        <dl className="divide-y divide-line/70">
          <Row label="API URL">
            <code className="font-mono text-[12.5px]">{conn?.baseUrl}</code>
          </Row>
          <Row label="Key">
            {me.key.name} <span className="font-mono text-[12px] text-muted">({me.key.id})</span>
          </Row>
          <Row label="Role">
            <Badge tone={me.key.role === 'admin' ? 'warn' : 'neutral'}>{me.key.role === 'admin' ? 'Admin' : 'Project'}</Badge>
            <span className="ml-2 text-muted">{me.key.role === 'admin' ? 'Can manage every project, key and provider.' : 'Limited to one project.'}</span>
          </Row>
          <Row label="Current project">
            {me.project.name} <span className="font-mono text-[12px] text-muted">({me.project.id})</span>
          </Row>
          <Row label="Stored in">This browser&apos;s local storage. The key is only ever sent to the API URL above, in the Authorization header.</Row>
        </dl>
      </section>

      <div className="mt-5 flex max-w-[640px] items-center gap-2">
        <Button onClick={() => setChanging((c) => !c)}>{changing ? 'Keep current connection' : 'Use a different server or key'}</Button>
        <Button variant="danger" icon={<LogOut className="size-3.5" />} onClick={() => setConfirming(true)}>
          Disconnect
        </Button>
      </div>

      {changing ? (
        <section className="mt-5 max-w-[640px] rounded-xl border border-line bg-panel px-5 py-4">
          <h2 className="mb-3 font-display text-[15px] font-semibold">Connect with other details</h2>
          <ConnectForm
            submitLabel="Validate and switch"
            onConnected={() => {
              setChanging(false);
              toast.ok('Connection updated');
            }}
          />
        </section>
      ) : null}

      <ConfirmDialog
        open={confirming}
        title="Disconnect this browser?"
        confirmLabel="Disconnect"
        onClose={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          disconnect();
        }}
      >
        The API URL and key are removed from this browser. The key itself stays valid, so you can connect again with it later.
      </ConfirmDialog>
    </Page>
  );
}
