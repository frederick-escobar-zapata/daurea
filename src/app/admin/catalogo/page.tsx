'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { CategoryOption, MaterialOption } from '@/lib/product-types';

type CatalogEntry = CategoryOption | MaterialOption;

async function readError(response: Response, fallback: string) {
  const result = await response.json() as { error?: string };
  if (!response.ok) throw new Error(result.error || fallback);
  return result;
}

function CatalogManager({
  title,
  description,
  endpoint,
  entries,
  onChanged,
}: {
  title: string;
  description: string;
  endpoint: string;
  entries: CatalogEntry[];
  onChanged: () => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<CatalogEntry | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const cancelEdit = () => {
    setEditing(null);
    setName('');
    setError(null);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(editing ? `${endpoint}/${editing.id}` : endpoint, {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      await readError(response, 'No se pudo guardar el registro.');
      setSuccess(editing ? 'Registro actualizado correctamente.' : 'Registro creado correctamente.');
      cancelEdit();
      await onChanged();
    } catch (saveError) {
      console.error(`Error al guardar ${title.toLowerCase()}:`, saveError);
      setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar el registro.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entry: CatalogEntry) => {
    if (!window.confirm(`¿Eliminar "${entry.name}"?`)) return;
    setDeletingId(entry.id);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`${endpoint}/${entry.id}`, { method: 'DELETE' });
      await readError(response, 'No se pudo eliminar el registro.');
      setSuccess('Registro eliminado correctamente.');
      if (editing?.id === entry.id) cancelEdit();
      await onChanged();
    } catch (deleteError) {
      console.error(`Error al eliminar ${title.toLowerCase()}:`, deleteError);
      setError(deleteError instanceof Error ? deleteError.message : 'No se pudo eliminar el registro.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="admin-data-panel card border-0 shadow-sm rounded-4 overflow-hidden h-100">
      <header className="p-3 p-lg-4 border-bottom">
        <h2 className="h5 fw-bold text-daurea-espresso mb-1">{title}</h2>
        <p className="small text-muted mb-0">{description}</p>
      </header>

      <div className="p-3 p-lg-4">
        {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
        {success && <div className="alert alert-success py-2" role="status">{success}</div>}

        <form className="d-flex gap-2 mb-4" onSubmit={handleSubmit}>
          <label className="visually-hidden" htmlFor={`${endpoint.replace(/[^a-z0-9]/gi, '')}-name`}>Nombre</label>
          <input
            id={`${endpoint.replace(/[^a-z0-9]/gi, '')}-name`}
            className="form-control"
            type="text"
            minLength={2}
            maxLength={80}
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={editing ? 'Editar nombre' : 'Nombre nuevo'}
          />
          <button type="submit" className="btn btn-daurea-gold text-white text-nowrap" disabled={saving}>
            {saving ? 'Guardando…' : editing ? 'Guardar' : 'Agregar'}
          </button>
          {editing && (
            <button type="button" className="btn btn-outline-secondary" onClick={cancelEdit} disabled={saving}>
              Cancelar
            </button>
          )}
        </form>

        {entries.length === 0 ? (
          <p className="text-muted text-center py-4 mb-0">Aún no hay registros.</p>
        ) : (
          <ul className="admin-catalog-list list-unstyled mb-0">
            {entries.map((entry) => (
              <li key={entry.id} className="d-flex justify-content-between align-items-center gap-2">
                <div className="min-w-0">
                  <span className="fw-semibold text-daurea-espresso">{entry.name}</span>
                  {'slug' in entry && <small className="d-block text-muted">{entry.slug}</small>}
                </div>
                <div className="d-flex gap-1">
                  <button
                    type="button"
                    className="btn btn-sm btn-light inventory-action-button"
                    aria-label={`Editar ${entry.name}`}
                    title={`Editar ${entry.name}`}
                    disabled={saving || deletingId !== null}
                    onClick={() => {
                      setEditing(entry);
                      setName(entry.name);
                      setError(null);
                      setSuccess(null);
                    }}
                  >
                    <i className="bi bi-pencil" aria-hidden="true"></i>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-light inventory-action-button text-danger"
                    aria-label={`Eliminar ${entry.name}`}
                    title={`Eliminar ${entry.name}`}
                    disabled={saving || deletingId !== null}
                    onClick={() => void handleDelete(entry)}
                  >
                    {deletingId === entry.id
                      ? <span className="spinner-border spinner-border-sm" role="status" aria-label="Eliminando" />
                      : <i className="bi bi-trash" aria-hidden="true"></i>}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export default function AdminCatalogoPage() {
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [materials, setMaterials] = useState<MaterialOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    try {
      const [categoryResponse, materialResponse] = await Promise.all([
        fetch('/api/categories?admin=true'),
        fetch('/api/materials'),
      ]);
      if (categoryResponse.status === 401 || materialResponse.status === 401) {
        window.location.replace('/login?next=%2Fadmin%2Fcatalogo');
        return;
      }
      setLoadError(null);
      const [categoryResult, materialResult] = await Promise.all([
        categoryResponse.json() as Promise<CategoryOption[] | { error?: string }>,
        materialResponse.json() as Promise<MaterialOption[] | { error?: string }>,
      ]);
      if (!categoryResponse.ok || !Array.isArray(categoryResult)) {
        throw new Error('No se pudieron cargar las categorías.');
      }
      if (!materialResponse.ok || !Array.isArray(materialResult)) {
        throw new Error('No se pudieron cargar los materiales.');
      }
      setCategories(categoryResult);
      setMaterials(materialResult);
    } catch (error) {
      console.error('Error al cargar categorías y materiales:', error);
      setLoadError(error instanceof Error ? error.message : 'No se pudieron cargar los datos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadInitialCatalog() {
      try {
        const [categoryResponse, materialResponse] = await Promise.all([
          fetch('/api/categories?admin=true'),
          fetch('/api/materials'),
        ]);
        if (categoryResponse.status === 401 || materialResponse.status === 401) {
          window.location.replace('/login?next=%2Fadmin%2Fcatalogo');
          return;
        }
        const [categoryResult, materialResult] = await Promise.all([
          categoryResponse.json() as Promise<CategoryOption[] | { error?: string }>,
          materialResponse.json() as Promise<MaterialOption[] | { error?: string }>,
        ]);
        if (!categoryResponse.ok || !Array.isArray(categoryResult)) {
          throw new Error('No se pudieron cargar las categorías.');
        }
        if (!materialResponse.ok || !Array.isArray(materialResult)) {
          throw new Error('No se pudieron cargar los materiales.');
        }
        if (!isMounted) return;
        setLoadError(null);
        setCategories(categoryResult);
        setMaterials(materialResult);
      } catch (error) {
        console.error('Error al cargar categorías y materiales:', error);
        if (isMounted) {
          setLoadError(error instanceof Error ? error.message : 'No se pudieron cargar los datos.');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    void loadInitialCatalog();
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <main className="container py-5 admin-data-page">
      <header className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4">
        <div>
          <span className="inventory-eyebrow">D&apos;ÁUREA · ADMINISTRACIÓN</span>
          <h1 className="font-serif fw-bold text-daurea-espresso mb-1">Categorías y materiales</h1>
          <p className="text-muted mb-0">Organiza las opciones que aparecen en tus productos.</p>
        </div>
        <button type="button" className="btn btn-outline-secondary rounded-3" onClick={() => void loadCatalog()} disabled={loading}>
          Actualizar
        </button>
      </header>

      {loadError && <div className="alert alert-danger" role="alert">{loadError}</div>}
      {loading ? (
        <div className="text-center text-muted py-5">Cargando catálogo…</div>
      ) : (
        <div className="row g-4">
          <div className="col-12 col-lg-6">
            <CatalogManager
              title="Categorías"
              description="Las categorías ayudan a navegar y filtrar los productos."
              endpoint="/api/categories"
              entries={categories}
              onChanged={loadCatalog}
            />
          </div>
          <div className="col-12 col-lg-6">
            <CatalogManager
              title="Materiales"
              description="Materiales disponibles al crear o editar un producto."
              endpoint="/api/materials"
              entries={materials}
              onChanged={loadCatalog}
            />
          </div>
        </div>
      )}
    </main>
  );
}
