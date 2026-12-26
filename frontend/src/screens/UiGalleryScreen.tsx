import { useState } from 'react';
import { Button } from '../components/Button';
import { Chip } from '../components/Chip';
import { Dialog } from '../components/Dialog';
import { Tabs } from '../components/Tabs';
import { useToast } from '../components/Toast';
import styles from './UiGalleryScreen.module.css';

type PreviewTab = 'semana' | 'dia' | 'lista';

const PREVIEW_TABS: ReadonlyArray<{ id: PreviewTab; label: string }> = [
  { id: 'semana', label: 'Semana' },
  { id: 'dia', label: 'Día' },
  { id: 'lista', label: 'Lista' },
];

export function UiGalleryScreen() {
  const [selectedChips, setSelectedChips] = useState<string[]>(['manana']);
  const [activeTab, setActiveTab] = useState<PreviewTab>('semana');
  const [demoCount, setDemoCount] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const { showToast } = useToast();

  function toggleChip(id: string) {
    setSelectedChips((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function triggerUndoToast() {
    const previous = demoCount;
    setDemoCount(previous + 1);
    showToast({
      message: 'Agendado en el horario de prueba',
      action: {
        label: 'Deshacer',
        onAction: () => setDemoCount(previous),
      },
    });
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Componentes UI</h1>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Button</h2>
        <div className={styles.row}>
          <Button variant="primary">Primario</Button>
          <Button variant="soft">Soft</Button>
          <Button variant="secondary">Secundario</Button>
          <Button variant="tertiary">Terciario</Button>
        </div>
        <div className={styles.row}>
          <Button variant="primary" disabled>
            Primario inactivo
          </Button>
          <Button variant="soft" disabled>
            Soft inactivo
          </Button>
          <Button variant="secondary" disabled>
            Secundario inactivo
          </Button>
          <Button variant="tertiary" disabled>
            Terciario inactivo
          </Button>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Chip</h2>
        <div className={styles.row}>
          <Chip
            selected={selectedChips.includes('manana')}
            onSelectedChange={() => toggleChip('manana')}
          >
            Mañana
          </Chip>
          <Chip
            selected={selectedChips.includes('tarde')}
            onSelectedChange={() => toggleChip('tarde')}
          >
            Tarde
          </Chip>
          <Chip
            selected={selectedChips.includes('virtual')}
            onSelectedChange={() => toggleChip('virtual')}
          >
            Virtual
          </Chip>
          <Chip disabled>Inactivo</Chip>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Tabs</h2>
        <Tabs
          items={PREVIEW_TABS}
          value={activeTab}
          onChange={setActiveTab}
          ariaLabel="Vistas de prueba"
        />
        <p className={styles.note}>Vista seleccionada: {activeTab}</p>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Toast</h2>
        <div className={styles.row}>
          <Button
            variant="secondary"
            onClick={() => showToast({ message: 'Cambios guardados' })}
          >
            Mostrar toast simple
          </Button>
          <Button variant="secondary" onClick={triggerUndoToast}>
            Mostrar toast con Deshacer
          </Button>
        </div>
        <p className={styles.note}>Acciones aplicadas: {demoCount}</p>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Dialog</h2>
        <div className={styles.row}>
          <Button variant="secondary" onClick={() => setDialogOpen(true)}>
            Abrir diálogo
          </Button>
        </div>
        <Dialog
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
          title="Diálogo de prueba"
        >
          <p className={styles.note}>
            Pulsa Esc o cierra este diálogo para devolver el foco al botón.
          </p>
          <div className={styles.row}>
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>
              Cerrar
            </Button>
          </div>
        </Dialog>
      </section>
    </div>
  );
}
