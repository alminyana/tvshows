import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SeriesForm } from './SeriesForm';
import type { SeriesFormValues } from '@/utils/seriesSchema';
import type { User } from '@/types/user';

vi.mock('@/services', () => ({
  imageService: { getSrc: vi.fn().mockResolvedValue(undefined) },
}));

const mockUseAuth = vi.fn<() => { user: User | null; loading: boolean; login: () => void; logout: () => void }>(
  () => ({ user: null, loading: false, login: vi.fn(), logout: vi.fn() }),
);

// useGenres con estado real para cubrir el alta/baja de géneros en el form.
vi.mock('@/hooks', async () => {
  const React = await vi.importActual<typeof import('react')>('react');
  const SEED = [
    'Drama',
    'Comedia',
    'Thriller',
    'Ciencia ficción',
    'Fantasía',
    'Documental',
    'Animación',
    'Acción',
    'Romance',
    'Terror',
  ];
  return {
    useGenres: () => {
      const [genres, setGenres] = React.useState<string[]>(SEED);
      const add = async (name: string) => {
        const trimmed = name.trim();
        if (!trimmed) return null;
        const existing = genres.find((g) => g.toLowerCase() === trimmed.toLowerCase());
        if (existing) return existing;
        setGenres((prev) => [...prev, trimmed]);
        return trimmed;
      };
      const remove = async (name: string) => {
        setGenres((prev) => prev.filter((g) => g.toLowerCase() !== name.toLowerCase()));
      };
      return { genres, loading: false, error: null, add, remove };
    },
    useAuth: () => mockUseAuth(),
  };
});

const validValues = {
  title: 'Breaking Bad',
  synopsis: 'Un profesor de química.',
  seasons: '5 temporadas',
  year: '2008',
  rating: 5,
  genres: ['Drama', 'Thriller'],
  cast: ['Bryan Cranston'],
  opinion: 'Magistral.',
} satisfies SeriesFormValues;

function renderForm(props: Partial<React.ComponentProps<typeof SeriesForm>> = {}) {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  render(<SeriesForm onSubmit={onSubmit} {...props} />);
  return { onSubmit };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockUseAuth.mockReturnValue({ user: null, loading: false, login: vi.fn(), logout: vi.fn() });
  URL.createObjectURL = vi.fn(() => 'blob:mock');
  URL.revokeObjectURL = vi.fn();
});

// Construye un clipboardData falso con los items indicados para fireEvent.paste
function clipboardWith(items: Array<{ type: string; file: File | null }>) {
  return {
    items: items.map(({ type, file }) => ({ type, getAsFile: () => file })),
  };
}

describe('SeriesForm', () => {
  it('renderiza todos los campos', () => {
    renderForm();
    expect(screen.getByLabelText(/título/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/sinopsis/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/año/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^temporadas$/i)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: /catálogo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /guardar/i })).toBeInTheDocument();
  });

  it('precarga datos en modo edición', () => {
    renderForm({ initialValues: validValues });
    expect(screen.getByLabelText<HTMLInputElement>(/título/i).value).toBe('Breaking Bad');
    expect(screen.getByLabelText<HTMLTextAreaElement>(/sinopsis/i).value).toBe('Un profesor de química.');
  });

  it('muestra chip del reparto precargado en edición', () => {
    renderForm({ initialValues: validValues });
    expect(screen.getByText('Bryan Cranston')).toBeInTheDocument();
  });

  it('añade miembro del reparto con Enter', async () => {
    const user = userEvent.setup();
    renderForm();
    const input = screen.getByLabelText(/añadir miembro del reparto/i);
    await user.type(input, 'Aaron Paul');
    await user.keyboard('{Enter}');
    expect(screen.getByText('Aaron Paul')).toBeInTheDocument();
    expect((input as HTMLInputElement).value).toBe('');
  });

  it('añade miembro del reparto con el botón Añadir', async () => {
    const user = userEvent.setup();
    renderForm();
    const input = screen.getByLabelText(/añadir miembro del reparto/i);
    await user.type(input, 'Anna Gunn');
    await user.click(screen.getByRole('button', { name: /añadir reparto/i }));
    expect(screen.getByText('Anna Gunn')).toBeInTheDocument();
  });

  it('permite crear un género nuevo y lo selecciona', async () => {
    const user = userEvent.setup();
    localStorage.clear();
    renderForm();
    const input = screen.getByLabelText(/añadir nuevo género/i);
    await user.type(input, 'Western');
    await user.click(screen.getByRole('button', { name: /añadir género/i }));
    // El género nuevo entra en el catálogo ya asignado a la serie.
    const catalog = screen.getByRole('list', { name: /catálogo/i });
    expect(within(catalog).getByRole('button', { name: 'Western' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('muestra los géneros asignados en «En esta serie» y marcados en el catálogo', () => {
    renderForm({ initialValues: validValues });
    const selected = screen.getByRole('list', { name: /en esta serie/i });
    expect(within(selected).getByText('Drama')).toBeInTheDocument();
    expect(within(selected).getByText('Thriller')).toBeInTheDocument();
    const catalog = screen.getByRole('list', { name: /catálogo/i });
    expect(within(catalog).getByRole('button', { name: 'Drama' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(catalog).getByRole('button', { name: 'Comedia' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('la × de un género asignado lo quita de la serie sin pedir confirmación', async () => {
    const user = userEvent.setup();
    renderForm({ initialValues: validValues });
    await user.click(screen.getByRole('button', { name: 'Quitar «Drama» de esta serie' }));
    expect(within(screen.getByRole('list', { name: /en esta serie/i })).queryByText('Drama')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // Sigue en el catálogo.
    expect(within(screen.getByRole('list', { name: /catálogo/i })).getByRole('button', { name: 'Drama' })).toBeInTheDocument();
  });

  it('no muestra la papelera del catálogo sin sesión', () => {
    renderForm({ initialValues: validValues });
    expect(screen.queryByRole('button', { name: /de la base de datos/i })).not.toBeInTheDocument();
  });

  it('permite a un admin borrar un género de la base de datos, quitándolo del catálogo y de la serie', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'admin-1', email: 'a@local', password: 'h', role: 'admin', createdAt: '' },
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
    });
    const user = userEvent.setup();
    renderForm({ initialValues: validValues });

    await user.click(screen.getByRole('button', { name: 'Borrar «Drama» de la base de datos' }));
    expect(screen.getByText(/¿borrar «Drama» de la base de datos\?/i)).toBeInTheDocument();
    expect(screen.getByText(/todas las series que lo tengan asignado/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /borrar género/i }));

    await waitFor(() => {
      expect(screen.queryByText('Drama')).not.toBeInTheDocument();
    });
  });

  it('quita un chip del reparto', async () => {
    const user = userEvent.setup();
    renderForm({ initialValues: validValues });
    expect(screen.getByText('Bryan Cranston')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /quitar Bryan Cranston/i }));
    expect(screen.queryByText('Bryan Cranston')).not.toBeInTheDocument();
  });

  it('muestra errores de validación al enviar vacío', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: /guardar/i }));
    await waitFor(() => {
      expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    });
  });

  it('llama a onSubmit con datos válidos', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm();

    await user.type(screen.getByLabelText(/título/i), validValues.title);
    await user.type(screen.getByLabelText(/sinopsis/i), validValues.synopsis);
    await user.clear(screen.getByLabelText(/año/i));
    await user.type(screen.getByLabelText(/año/i), String(validValues.year));
    await user.clear(screen.getByLabelText(/^temporadas$/i));
    await user.type(screen.getByLabelText(/^temporadas$/i), String(validValues.seasons));

    // valoración: click en estrella 5
    const stars = screen.getAllByRole('radio');
    await user.click(stars[4]);

    // géneros: seleccionar Drama
    const catalog = screen.getByRole('list', { name: /catálogo/i });
    await user.click(within(catalog).getByRole('button', { name: 'Drama' }));

    await user.click(screen.getByRole('button', { name: /guardar/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledOnce();
    });

    const [calledData] = onSubmit.mock.calls[0];
    expect(calledData.title).toBe(validValues.title);
  });

  it('rechaza imagen con tipo no válido', async () => {
    renderForm();
    const file = new File(['img'], 'foto.gif', { type: 'image/gif' });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => {
      expect(screen.getByText(/solo se aceptan imágenes/i)).toBeInTheDocument();
    });
  });

  it('rechaza imagen que supera 2 MB', async () => {
    renderForm();
    const largeBuffer = new ArrayBuffer(3 * 1024 * 1024);
    const file = new File([largeBuffer], 'foto.jpg', { type: 'image/jpeg' });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => {
      expect(screen.getByText(/no puede superar 2 mb/i)).toBeInTheDocument();
    });
  });

  it('pega una imagen válida del portapapeles y muestra el preview', async () => {
    renderForm();
    const zone = screen.getByRole('button', { name: /pega aquí una imagen/i });
    const file = new File(['img'], 'pegada.png', { type: 'image/png' });
    fireEvent.paste(zone, { clipboardData: clipboardWith([{ type: 'image/png', file }]) });
    await waitFor(() => {
      expect(screen.getByAltText(/previsualización de portada/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/no contiene ninguna imagen/i)).not.toBeInTheDocument();
  });

  it('muestra error al pegar contenido sin imagen', async () => {
    renderForm();
    const zone = screen.getByRole('button', { name: /pega aquí una imagen/i });
    fireEvent.paste(zone, { clipboardData: clipboardWith([{ type: 'text/plain', file: null }]) });
    await waitFor(() => {
      expect(screen.getByText(/no contiene ninguna imagen/i)).toBeInTheDocument();
    });
    expect(screen.queryByAltText(/previsualización de portada/i)).not.toBeInTheDocument();
  });

  it('rechaza imagen pegada con tipo no válido', async () => {
    renderForm();
    const zone = screen.getByRole('button', { name: /pega aquí una imagen/i });
    const file = new File(['img'], 'foto.gif', { type: 'image/gif' });
    fireEvent.paste(zone, { clipboardData: clipboardWith([{ type: 'image/gif', file }]) });
    await waitFor(() => {
      expect(screen.getByText(/solo se aceptan imágenes/i)).toBeInTheDocument();
    });
  });

  it('agrupa el formulario en cinco secciones', () => {
    renderForm();
    const legends = ['Portada', 'Datos básicos', 'Géneros', 'Reparto', 'Valoración y opinión'];
    legends.forEach((name) => {
      expect(screen.getByRole('group', { name })).toBeInTheDocument();
    });
  });

  it('la ayuda de géneros avisa de que la papelera borra de la base de datos', async () => {
    renderForm();
    await userEvent.click(screen.getByRole('button', { name: /ayuda sobre géneros/i }));
    expect(screen.getByText(/desaparece también de todas las demás series/i)).toBeInTheDocument();
  });

  it('cierra la ayuda con Escape', async () => {
    renderForm();
    await userEvent.click(screen.getByRole('button', { name: /ayuda sobre géneros/i }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByText(/desaparece también de todas las demás series/i)).not.toBeInTheDocument();
  });

  it('la ayuda de temporadas explica que es texto libre', async () => {
    renderForm();
    await userEvent.click(screen.getByRole('button', { name: /ayuda sobre temporadas/i }));
    expect(screen.getByText(/campo de texto libre/i)).toBeInTheDocument();
  });

  it('asocia cada ayuda a su control con aria-describedby', () => {
    renderForm();
    expect(screen.getByLabelText(/^temporadas$/i)).toHaveAttribute('aria-describedby', 'seasons-help');
    expect(screen.getByRole('list', { name: /catálogo/i })).toHaveAttribute('aria-describedby', 'genres-help');
    expect(screen.getByLabelText(/añadir miembro del reparto/i)).toHaveAttribute('aria-describedby', 'cast-help');
    expect(screen.getByRole('button', { name: /pega aquí una imagen/i }))
      .toHaveAttribute('aria-describedby', 'cover-help');
  });
});
