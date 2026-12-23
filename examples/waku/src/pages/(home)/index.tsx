import { Link } from 'waku';
import { appName } from '@/lib/shared';

export default function Home() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center">
      <title>{appName}</title>
      <h1 className="font-medium text-xl mb-4">Fumadocs on Waku.</h1>
      <Link
        to="/docs"
        className="px-3 py-2 rounded-lg bg-fd-primary text-fd-primary-foreground font-medium text-sm mx-auto"
      >
        Open Docs
      </Link>
    </div>
  );
}

export async function getConfig() {
  return {
    render: 'static',
  };
}
