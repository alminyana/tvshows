import { useState } from 'react';
import type { CSSProperties } from 'react';
import { Button, Input } from '@/components/ui';
import { MESSAGES } from '@/constants';
import { categoricalColor } from '@/utils';
import { CheckIcon, CloseIcon, PlusIcon, TrashIcon } from './icons';
import styles from './GenrePicker.module.scss';

interface GenrePickerProps {
  /** Géneros asignados a la serie. */
  value: string[];
  onChange: (genres: string[]) => void;
  /** Catálogo completo de géneros. */
  catalog: string[];
  /** Da de alta un género en el catálogo; devuelve su nombre canónico o `null`. */
  onCreate: (name: string) => Promise<string | null>;
  /** Pide borrar un género de la base de datos. Sin él no se muestra la papelera. */
  onRequestDelete?: (name: string) => void;
  /** Id de la ayuda que describe el catálogo. */
  describedBy?: string;
}

const PICKER_ID = 'genre-picker';

function sameGenre(a: string, b: string) {
  return a.toLowerCase() === b.toLowerCase();
}

export function GenrePicker({ value, onChange, catalog, onCreate, onRequestDelete, describedBy }: GenrePickerProps) {
  const [draft, setDraft] = useState('');
  const copy = MESSAGES.series.genrePicker;

  const isSelected = (name: string) => value.some((g) => sameGenre(g, name));

  // The colour follows the genre's catalogue position, so a chip keeps its hue in both lists.
  const colorStyle = (name: string, fallbackIndex: number) => {
    const index = catalog.findIndex((g) => sameGenre(g, name));
    return { '--genre-c': `var(--cat-${categoricalColor(index >= 0 ? index : fallbackIndex)})` } as CSSProperties;
  };

  const toggle = (name: string) => {
    onChange(isSelected(name) ? value.filter((g) => !sameGenre(g, name)) : [...value, name]);
  };

  const create = async () => {
    const canonical = await onCreate(draft);
    if (!canonical) return;
    if (!isSelected(canonical)) onChange([...value, canonical]);
    setDraft('');
  };

  return (
    <div className={styles.picker}>
      <div className={styles.zone}>
        <p id={`${PICKER_ID}-selected`} className={styles.zoneTitle}>
          {copy.selected} <span className={styles.count}>· {value.length}</span>
        </p>
        {value.length > 0 ? (
          <ul className={styles.list} aria-labelledby={`${PICKER_ID}-selected`}>
            {value.map((name, i) => (
              <li key={name} className={styles.chip} style={colorStyle(name, i)}>
                <span className={styles.dot} aria-hidden="true" />
                {name}
                <button
                  type="button"
                  className={styles.chipRemove}
                  aria-label={copy.removeFromSeries(name)}
                  onClick={() => onChange(value.filter((g) => !sameGenre(g, name)))}
                >
                  <CloseIcon />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>{copy.selectedEmpty}</p>
        )}
      </div>

      <div className={`${styles.zone} ${styles.catalogZone}`}>
        <div className={styles.zoneHeader}>
          <p id={`${PICKER_ID}-catalog`} className={styles.zoneTitle}>
            {copy.catalog} <span className={styles.count}>· {copy.catalogCount(catalog.length)}</span>
          </p>
          <p className={styles.hint}>{copy.catalogHint}</p>
        </div>
        <ul className={styles.list} aria-labelledby={`${PICKER_ID}-catalog`} aria-describedby={describedBy}>
          {catalog.map((name, i) => {
            const selected = isSelected(name);
            return (
              <li key={name} className={styles.pill} data-selected={selected} style={colorStyle(name, i)}>
                <button
                  type="button"
                  className={styles.pick}
                  aria-pressed={selected}
                  onClick={() => toggle(name)}
                >
                  {selected ? <CheckIcon className={styles.check} /> : <PlusIcon className={styles.plus} />}
                  {name}
                </button>
                {onRequestDelete && (
                  <button
                    type="button"
                    className={styles.delete}
                    aria-label={copy.deleteFromCatalog(name)}
                    onClick={() => onRequestDelete(name)}
                  >
                    <TrashIcon />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <div className={styles.create}>
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void create();
              }
            }}
            placeholder={MESSAGES.series.genreNewPlaceholder}
            aria-label={MESSAGES.series.genreNewLabel}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label={MESSAGES.series.genreAddLabel}
            onClick={() => void create()}
          >
            {MESSAGES.actions.add}
          </Button>
        </div>
      </div>
    </div>
  );
}
