import { Sidebar } from './components/sidebar';
import { useAppState } from './state';
import { Overview } from './views/overview';
import { RealtimeView } from './views/realtime';
import { VitalsView } from './views/vitals';

export function App() {
  const [state, update] = useAppState();
  return (
    <div className="min-h-dvh md:flex">
      <Sidebar state={state} update={update} />
      <main className="min-w-0 flex-1 px-4 pt-6 pb-16 md:px-8 md:pt-7">
        <div className="mx-auto flex max-w-7xl flex-col gap-5">
          {state.view === 'realtime' ? (
            <RealtimeView site={state.site} />
          ) : state.view === 'vitals' ? (
            <VitalsView state={state} update={update} />
          ) : (
            <Overview state={state} update={update} />
          )}
        </div>
      </main>
    </div>
  );
}
