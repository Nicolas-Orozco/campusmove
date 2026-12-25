import { Route, Switch } from 'wouter';
import styles from './App.module.css';
import { AppLayout } from './components/AppLayout';
import { EmptyState } from './components/EmptyState';
import { ToastProvider } from './components/Toast';
import { AlternativesScreen } from './screens/AlternativesScreen';
import { CalendarScreen } from './screens/CalendarScreen';
import { ImportScreen } from './screens/ImportScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { UiGalleryScreen } from './screens/UiGalleryScreen';

function AgentPlaceholder() {
  return (
    <div className={styles.agentPlaceholder}>
      <h2 className={styles.agentTitle}>Agente</h2>
      <p className={styles.agentCopy}>
        Aún no hay sugerencias. Importa un horario para ver propuestas.
      </p>
    </div>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AppLayout agentPanel={<AgentPlaceholder />}>
        <Switch>
          <Route path="/" component={CalendarScreen} />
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
    </ToastProvider>
  );
}
