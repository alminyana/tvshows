import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GenrePicker } from './GenrePicker';

const CATALOG = ['Drama', 'Thriller', 'Comedia'];

interface HarnessProps {
  initial?: string[];
  onRequestDelete?: (name: string) => void;
  onCreate?: (name: string) => Promise<string | null>;
}

function Harness({ initial = [], onRequestDelete, onCreate }: HarnessProps) {
  const [value, setValue] = useState<string[]>(initial);
  const [catalog, setCatalog] = useState(CATALOG);
  const create = onCreate ?? (async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    setCatalog((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
    return trimmed;
  });
  return (
    <GenrePicker
      value={value}
      onChange={setValue}
      catalog={catalog}
      onCreate={create}
      onRequestDelete={onRequestDelete}
    />
  );
}

const selectedList = () => screen.getByRole('list', { name: /en esta serie/i });
const catalogList = () => screen.getByRole('list', { name: /catálogo/i });

describe('GenrePicker', () => {
  it('muestra todo el catálogo y marca los géneros asignados', () => {
    render(<Harness initial={['Drama']} />);
    const catalog = catalogList();
    expect(within(catalog).getAllByRole('listitem')).toHaveLength(3);
    expect(within(catalog).getByRole('button', { name: 'Drama' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(catalog).getByRole('button', { name: 'Thriller' })).toHaveAttribute('aria-pressed', 'false');
    expect(within(selectedList()).getByText('Drama')).toBeInTheDocument();
  });

  it('muestra un aviso cuando la serie no tiene géneros', () => {
    render(<Harness />);
    expect(screen.getByText(/todavía no tiene géneros/i)).toBeInTheDocument();
  });

  it('añade y quita un género al pulsarlo en el catálogo', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const thriller = within(catalogList()).getByRole('button', { name: 'Thriller' });

    await user.click(thriller);
    expect(thriller).toHaveAttribute('aria-pressed', 'true');
    expect(within(selectedList()).getByText('Thriller')).toBeInTheDocument();

    await user.click(thriller);
    expect(thriller).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('list', { name: /en esta serie/i })).not.toBeInTheDocument();
  });

  it('la × de un género asignado solo lo quita de la serie', async () => {
    const user = userEvent.setup();
    const onRequestDelete = vi.fn();
    render(<Harness initial={['Drama', 'Thriller']} onRequestDelete={onRequestDelete} />);

    await user.click(screen.getByRole('button', { name: 'Quitar «Drama» de esta serie' }));

    expect(within(selectedList()).queryByText('Drama')).not.toBeInTheDocument();
    expect(within(catalogList()).getByRole('button', { name: 'Drama' })).toHaveAttribute('aria-pressed', 'false');
    expect(onRequestDelete).not.toHaveBeenCalled();
  });

  it('la papelera del catálogo pide borrar el género de la base de datos', async () => {
    const user = userEvent.setup();
    const onRequestDelete = vi.fn();
    render(<Harness initial={['Drama']} onRequestDelete={onRequestDelete} />);

    await user.click(screen.getByRole('button', { name: 'Borrar «Comedia» de la base de datos' }));

    expect(onRequestDelete).toHaveBeenCalledWith('Comedia');
  });

  it('no muestra la papelera sin onRequestDelete', () => {
    render(<Harness initial={['Drama']} />);
    expect(screen.queryByRole('button', { name: /de la base de datos/i })).not.toBeInTheDocument();
  });

  it('crea un género nuevo con Enter y lo asigna a la serie', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.type(screen.getByLabelText(/añadir nuevo género/i), 'Western{Enter}');

    expect(within(catalogList()).getByRole('button', { name: 'Western' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(selectedList()).getByText('Western')).toBeInTheDocument();
    expect(screen.getByLabelText(/añadir nuevo género/i)).toHaveValue('');
  });

  it('no duplica un género existente al crearlo con otra capitalización', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn().mockResolvedValue('Drama');
    render(<Harness initial={['Drama']} onCreate={onCreate} />);

    await user.type(screen.getByLabelText(/añadir nuevo género/i), 'drama');
    await user.click(screen.getByRole('button', { name: /añadir género/i }));

    expect(within(selectedList()).getAllByText('Drama')).toHaveLength(1);
  });
});
