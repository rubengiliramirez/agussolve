import { redirect } from 'next/navigation';

/** El catálogo ahora vive en Ventas → Productos (fase 3). Se conserva la ruta para enlaces antiguos. */
export default function CatalogoPage() {
  redirect('/ventas/productos');
}
