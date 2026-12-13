import { isModuleKey, MODULE_MAP } from '@oboo/shared';
import { ArrowLeft, Check, Rocket } from 'lucide-react';
import { Link, Navigate, useParams } from 'react-router';
import { Badge, Button, Card } from '../components/ui';
import { appPath } from '../lib/apps';
import { AppTile } from './setup/WorkspaceBuilder';

/** Landing page for apps that are on the roadmap but not built yet. */
export function PlannedApp() {
  const { key = '' } = useParams();
  if (!isModuleKey(key)) return <Navigate to="/" replace />;
  const m = MODULE_MAP[key];
  if (m.status === 'available') return <Navigate to={appPath(key)} replace />;
  return (
    <div className="mx-auto max-w-2xl">
      <Link
        to="/"
        className="mb-6 inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-800"
      >
        <ArrowLeft className="size-4" /> Home
      </Link>
      <Card className="p-8">
        <div className="flex items-start gap-4">
          <AppTile moduleKey={key} size="lg" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{m.name}</h1>
            <p className="mt-1 text-neutral-500">{m.tagline}</p>
            <Badge tone="warning" className="mt-3">
              <Rocket className="size-3" /> Planned for roadmap phase {m.phase}
            </Badge>
          </div>
        </div>
        <p className="mt-6 text-sm text-neutral-600">
          This app is already part of your workspace, so your launcher and permissions are ready for it. It
          will switch on automatically once phase {m.phase} ships. Here is what it will include:
        </p>
        <ul className="mt-4 space-y-2">
          {m.features.map((f) => (
            <li key={f} className="flex items-center gap-2 text-sm text-neutral-800">
              <Check className="size-4 text-brand-600" /> {f}
            </li>
          ))}
        </ul>
        {m.depends.length > 0 && (
          <p className="mt-6 text-xs text-neutral-500">
            Works with: {m.depends.map((d) => MODULE_MAP[d].name).join(', ')}
          </p>
        )}
        <Link to="/" className="mt-8 inline-block">
          <Button variant="secondary">Back to apps</Button>
        </Link>
      </Card>
    </div>
  );
}
