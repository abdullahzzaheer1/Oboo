/** The company asks everyone to use 2-step sign-in: this person sets it up before the apps open. */
import { MODULES } from '@oboo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { TwoFactorSetup } from '../settings/Account';
import { useSession } from '../../lib/session';
import { Underline } from '../landing/Brush';
import { StartLayout } from './StartLayout';
import { Street } from './Street';

const READY = MODULES.filter(({ status }) => status === 'available').map(({ key }) => key);

export function TwoFactorRequired() {
  const { me, logout } = useSession();
  const qc = useQueryClient();
  return (
    <StartLayout
      page="two-factor-required"
      title="Set up 2-step sign-in"
      guest={false}
      corner={
        <button type="button" className="st-link" onClick={() => logout()}>
          Sign out
        </button>
      }
      street={<Street apps={READY} sign={me?.tenant?.name ?? 'Welcome'} mood="open" />}
    >
      <div>
        <h1>
          Lock your door <Underline color="orange">twice</Underline>
        </h1>
        <p className="st-lead">
          {me?.tenant?.name} asks everyone to use 2-step sign-in. It takes a minute, with an app on your
          phone.
        </p>
        <div className="mt-4 rounded-2xl bg-white p-4 shadow-card">
          <TwoFactorSetup onDone={() => qc.invalidateQueries({ queryKey: ['me'] })} />
        </div>
      </div>
    </StartLayout>
  );
}
