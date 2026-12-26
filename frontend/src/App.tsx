import { Route, Switch } from 'wouter';
import { AgentPanel } from './components/AgentPanel';
import { AppLayout } from './components/AppLayout';
import { EmptyState } from './components/EmptyState';
import { ScheduleDialog } from './components/ScheduleDialog';
import { ToastProvider } from './components/Toast';
import { useSchedule } from './hooks/useSchedule';
import { MOCK_TRAVEL_MINUTES } from './mocks';
import { AlternativesScreen } from './screens/AlternativesScreen';
import { CalendarScreen } from './screens/CalendarScreen';
import { ImportScreen } from './screens/ImportScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { UiGalleryScreen } from './screens/UiGalleryScreen';

function AppShell() {
  const schedule = useSchedule();

  return (
    <AppLayout
      agentLabel={
        schedule.alerts.length > 0
          ? 'Avisos y sugerencias'
          : 'Sugerencias del agente'
      }
      agentPanel={
        <AgentPanel
          alerts={schedule.alerts}
          blocks={schedule.blocks}
          suggestions={schedule.suggestions}
          onAccept={schedule.acceptSuggestion}
          onChangeSuggestion={schedule.openModifySuggestion}
          onDismiss={schedule.dismissSuggestion}
        />
      }
    >
      <Switch>
        <Route path="/">
          {() => (
            <CalendarScreen
              blocks={schedule.blocks}
              suggestions={schedule.suggestions}
              alertBlockIds={schedule.alertBlockIds}
              travelMatrix={MOCK_TRAVEL_MINUTES}
              onAddActivity={schedule.openCreate}
              onSelectBlock={schedule.selectBlock}
              onMoveBlock={schedule.moveBlock}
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

      <ScheduleDialog
        state={schedule.dialogState}
        blocks={schedule.blocks}
        travelMatrix={MOCK_TRAVEL_MINUTES}
        onClose={schedule.closeDialog}
        onSaveCreate={schedule.createBlock}
        onSaveEdit={schedule.editBlock}
        onDelete={schedule.deleteBlock}
        onSaveSuggestion={schedule.saveModifiedSuggestion}
      />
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
