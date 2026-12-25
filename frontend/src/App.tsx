import { useReducer } from 'react';
import { Route, Switch } from 'wouter';
import { AgentPanel } from './components/AgentPanel';
import { AppLayout } from './components/AppLayout';
import { EmptyState } from './components/EmptyState';
import { ToastProvider, useToast } from './components/Toast';
import { createHistory, historyReducer } from './lib/history';
import { MOCK_BLOCKS, MOCK_SUGGESTIONS } from './mocks';
import { AlternativesScreen } from './screens/AlternativesScreen';
import { CalendarScreen } from './screens/CalendarScreen';
import { ImportScreen } from './screens/ImportScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { UiGalleryScreen } from './screens/UiGalleryScreen';
import type { CalendarBlock, Suggestion } from './types/calendar';

interface ScheduleState {
  blocks: ReadonlyArray<CalendarBlock>;
  suggestions: ReadonlyArray<Suggestion>;
}

const INITIAL_SCHEDULE: ScheduleState = {
  blocks: MOCK_BLOCKS,
  suggestions: MOCK_SUGGESTIONS,
};

function AppShell() {
  const [history, dispatch] = useReducer(
    historyReducer<ScheduleState>,
    INITIAL_SCHEDULE,
    createHistory,
  );
  const { showToast } = useToast();
  const { present } = history;

  function handleAccept(id: string) {
    const suggestion = present.suggestions.find(
      (item) => item.id === id && item.status === 'pending',
    );
    if (!suggestion) return;

    dispatch({
      type: 'push',
      next: {
        blocks: [...present.blocks, suggestion.block],
        suggestions: present.suggestions.map((item) =>
          item.id === id ? { ...item, status: 'accepted' } : item,
        ),
      },
    });
    showToast({
      message: 'Agendado',
      action: {
        label: 'Deshacer',
        onAction: () => dispatch({ type: 'undo' }),
      },
    });
  }

  function handleDismiss(id: string) {
    const suggestion = present.suggestions.find(
      (item) => item.id === id && item.status === 'pending',
    );
    if (!suggestion) return;

    dispatch({
      type: 'push',
      next: {
        blocks: present.blocks,
        suggestions: present.suggestions.map((item) =>
          item.id === id ? { ...item, status: 'dismissed' } : item,
        ),
      },
    });
    showToast({
      message: 'Descartado',
      action: {
        label: 'Deshacer',
        onAction: () => dispatch({ type: 'undo' }),
      },
    });
  }

  return (
    <AppLayout
      agentPanel={
        <AgentPanel
          suggestions={present.suggestions}
          onAccept={handleAccept}
          onDismiss={handleDismiss}
        />
      }
    >
      <Switch>
        <Route path="/">
          {() => (
            <CalendarScreen
              blocks={present.blocks}
              suggestions={present.suggestions}
            />
          )}
        </Route>
        <Route path="/importar" component={ImportScreen} />
        <Route path="/perfil" component={ProfileScreen} />
        <Route path="/alternativas" component={AlternativesScreen} />
        {import.meta.env.DEV ? (
          <Route path="/ui" component={UiGalleryScreen} />
        ) : null}
        <Route>
          {() => (
            <EmptyState
              title="Página no encontrada"
              description="La ruta no existe. Usa la navegación superior para volver al calendario."
            />
          )}
        </Route>
      </Switch>
    </AppLayout>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  );
}
