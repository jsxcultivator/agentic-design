import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="font-display text-[28px] font-semibold">This page does not exist</h1>
      <p className="text-[14px] text-muted">The address may be mistyped, or the page has moved.</p>
      <Link href="/" className="mt-2 rounded-md bg-ink px-4 py-2 text-[13px] font-medium text-white hover:bg-ink-2">
        Back to the overview
      </Link>
    </main>
  );
}
