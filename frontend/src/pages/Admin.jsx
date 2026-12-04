import { useState, useEffect } from 'react';
import { getMenu, createMenuItem, updateMenuItem, deleteMenuItem, getGaseosasVendidas, getGastos, createGasto, deleteGasto } from '../api';
import { useToast, ToastContainer } from '../components/Toast';
import PageHeader from '../components/PageHeader';

const CATEGORIAS = ['Ejecutivo', 'Ceviches', 'Espaguetis', 'Cazuelas', 'Patacones', 'Bandeja', 'Arroces', 'Bebidas', 'Adicionales'];
const PIN_CORRECTO = '1234';
const FORM_INICIAL = { nombre: '', categoria: 'Ceviches', precio: '' };

function formatPrice(n) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n);
}

// ─── Pantalla de PIN ──────────────────────────────────────────────────────────
function PantallaPin({ onOk }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  function verificar(e) {
    e.preventDefault();
    if (pin === PIN_CORRECTO) {
      sessionStorage.setItem('admin_ok', '1');
      onOk();
    } else {
      setError(true);
      setPin('');
      setTimeout(() => setError(false), 2000);
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="card" style={{ maxWidth: '340px', width: '100%', margin: '0 20px' }}>
        <div className="card-header" style={{ justifyContent: 'center', fontSize: '1.1rem' }}>
          🔒 Acceso Admin
        </div>
        <div className="card-body">
          <form onSubmit={verificar} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label className="form-label">PIN de acceso</label>
              <input
                className="form-control"
                type="password"
                inputMode="numeric"
                placeholder="••••"
                value={pin}
                onChange={e => setPin(e.target.value)}
                autoFocus
                style={{ fontSize: '1.4rem', letterSpacing: '8px', textAlign: 'center',
                  borderColor: error ? 'var(--red)' : undefined }}
              />
              {error && (
                <p style={{ color: 'var(--red)', fontSize: '0.82rem', marginTop: '6px', textAlign: 'center' }}>
                  PIN incorrecto
                </p>
              )}
            </div>
            <button className="btn btn-primary" type="submit" style={{ width: '100%' }}>
              Entrar
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

// ─── Panel principal ──────────────────────────────────────────────────────────
function AdminPanel() {
  const [menu, setMenu] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(FORM_INICIAL);
  const [editId, setEditId] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const [gaseosas, setGaseosas] = useState(null);
  const [gaseosasLoading, setGaseosasLoading] = useState(true);

  // ─── Gastos ─────────────────────────────────────────────────────────────────
  const CATS_GASTO = ['General', 'Ingredientes', 'Servicios', 'Transporte', 'Personal', 'Equipos', 'Otro'];
  function mesActual() {
    const ahora = new Date();
    return `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
  }
  const [gastos, setGastos]           = useState([]);
  const [gastosLoading, setGastosLoading] = useState(true);
  const [mesGasto, setMesGasto]       = useState(mesActual);
  const [formGasto, setFormGasto]     = useState({ descripcion: '', monto: '', categoria: 'General', fecha: new Date().toISOString().slice(0, 10) });
  const [guardandoGasto, setGuardandoGasto] = useState(false);

  const MESEROS_KEY = 'rinconcito_meseros';
  const MESEROS_DEFAULT = ['Ana Maria', 'Julian Alejandro', 'Carolina'];
  const [meseros, setMeseros] = useState(() => {
    try { return JSON.parse(localStorage.getItem(MESEROS_KEY)) || MESEROS_DEFAULT; }
    catch { return MESEROS_DEFAULT; }
  });
  const [nuevoMesero, setNuevoMesero] = useState('');

  const { toasts, addToast } = useToast();

  const cargarGaseosas = () => {
    setGaseosasLoading(true);
    getGaseosasVendidas()
      .then(setGaseosas)
      .catch(() => addToast('Error al cargar gaseosas', 'error'))
      .finally(() => setGaseosasLoading(false));
  };

  const cargarMenu = () => {
    setLoading(true);
    getMenu().then(data => { setMenu(data); setLoading(false); });
  };

  const cargarGastos = (mes) => {
    setGastosLoading(true);
    getGastos({ mes })
      .then(setGastos)
      .catch(() => addToast('Error al cargar gastos', 'error'))
      .finally(() => setGastosLoading(false));
  };

  useEffect(() => { cargarMenu(); cargarGaseosas(); cargarGastos(mesGasto); }, []);
  useEffect(() => { cargarGastos(mesGasto); }, [mesGasto]);

  async function agregarGasto() {
    if (!formGasto.descripcion.trim() || !formGasto.monto) {
      addToast('Completa descripción y monto', 'error'); return;
    }
    setGuardandoGasto(true);
    try {
      const nuevo = await createGasto({
        descripcion: formGasto.descripcion.trim(),
        monto: parseFloat(formGasto.monto),
        categoria: formGasto.categoria,
        fecha: formGasto.fecha,
      });
      setGastos(prev => [nuevo, ...prev]);
      setFormGasto(f => ({ ...f, descripcion: '', monto: '' }));
      addToast('Gasto registrado', 'success');
    } catch {
      addToast('Error al guardar gasto', 'error');
    }
    setGuardandoGasto(false);
  }

  async function borrarGasto(id) {
    if (!window.confirm('¿Eliminar este gasto?')) return;
    await deleteGasto(id);
    setGastos(prev => prev.filter(g => g.id !== id));
    addToast('Gasto eliminado', 'success');
  }

  function guardarMeseros(lista) {
    setMeseros(lista);
    localStorage.setItem(MESEROS_KEY, JSON.stringify(lista));
  }

  function agregarMesero() {
    const nombre = nuevoMesero.trim();
    if (!nombre || meseros.includes(nombre)) return;
    guardarMeseros([...meseros, nombre]);
    setNuevoMesero('');
  }

  function eliminarMesero(nombre) {
    if (meseros.length <= 1) return;
    guardarMeseros(meseros.filter(m => m !== nombre));
  }

  function abrirCrear() {
    setForm(FORM_INICIAL);
    setEditId(null);
    setModal(true);
  }

  function abrirEditar(item) {
    setForm({ nombre: item.nombre, categoria: item.categoria, precio: String(item.precio) });
    setEditId(item.id);
    setModal(true);
  }

  async function guardar() {
    if (!form.nombre.trim() || !form.precio) {
      addToast('Completa todos los campos', 'error'); return;
    }
    const data = { nombre: form.nombre.trim(), categoria: form.categoria, precio: parseFloat(form.precio), activo: 1 };
    setGuardando(true);
    try {
      if (editId) {
        const updated = await updateMenuItem(editId, data);
        setMenu(prev => prev.map(m => m.id === editId ? updated : m));
        addToast('Plato actualizado', 'success');
      } else {
        const created = await createMenuItem(data);
        setMenu(prev => [...prev, created]);
        addToast('Plato agregado', 'success');
      }
      setModal(false);
    } catch {
      addToast('Error al guardar', 'error');
    }
    setGuardando(false);
  }

  async function eliminar(id, nombre) {
    if (!window.confirm(`¿Eliminar "${nombre}" del menú?`)) return;
    await deleteMenuItem(id);
    setMenu(prev => prev.filter(m => m.id !== id));
    addToast('Plato eliminado', 'success');
  }

  const porCategoria = {};
  CATEGORIAS.forEach(cat => {
    const items = menu.filter(m => m.categoria === cat);
    if (items.length > 0) porCategoria[cat] = items;
  });

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <PageHeader icon="⚙️" title="Administrar Menú" subtitle="Rincóncito de la Costeña" color="#b45309">
        <button className="btn btn-primary btn-sm" onClick={abrirCrear}>+ Agregar Plato</button>
      </PageHeader>
      <div className="page">

        {/* ─── Gaseosas vendidas ─────────────────────────────────────────── */}
        <div className="card" style={{ marginBottom: '24px' }}>
          <div className="card-header">
            <span style={{ color: 'var(--ocean-dark)' }}>🥤 Gaseosas vendidas</span>
            <button className="btn btn-secondary btn-sm" onClick={cargarGaseosas} disabled={gaseosasLoading}>
              🔄 {gaseosasLoading ? 'Cargando...' : 'Actualizar'}
            </button>
          </div>
          <div className="card-body">
            {gaseosasLoading ? (
              <div className="spinner"><div className="spin" /><p>Cargando...</p></div>
            ) : gaseosas ? (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: gaseosas.hoy.detalle.length > 0 ? '16px' : 0 }}>
                  <div style={{ background: 'var(--gray-light)', borderRadius: '12px', padding: '14px', textAlign: 'center' }}>
                    <div style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--ocean)' }}>{gaseosas.hoy.cantidad}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--gray)' }}>vendidas hoy · {formatPrice(gaseosas.hoy.valor)}</div>
                  </div>
                  <div style={{ background: 'var(--gray-light)', borderRadius: '12px', padding: '14px', textAlign: 'center' }}>
                    <div style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--ocean-dark)' }}>{gaseosas.total.cantidad}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--gray)' }}>total histórico · {formatPrice(gaseosas.total.valor)}</div>
                  </div>
                </div>

                {gaseosas.hoy.detalle.length > 0 && (
                  <div className="table-container">
                    <table>
                      <thead>
                        <tr><th>Hora</th><th>Mesa</th><th>Mesero</th><th>Cantidad</th><th>Valor</th></tr>
                      </thead>
                      <tbody>
                        {gaseosas.hoy.detalle.map((d, i) => (
                          <tr key={i}>
                            <td>{new Date(d.hora).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}</td>
                            <td>{d.mesa}</td>
                            <td>{d.mesero}</td>
                            <td style={{ fontWeight: '600', color: 'var(--ocean)' }}>{d.cantidad}</td>
                            <td>{formatPrice(d.valor)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : (
              <p style={{ color: 'var(--gray)' }}>No se pudo cargar la información</p>
            )}
          </div>
        </div>

        {/* ─── Menú por categoría ─────────────────────────────────────────── */}
        {loading ? (
          <div className="spinner"><div className="spin" /><p>Cargando menú...</p></div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {Object.entries(porCategoria).map(([cat, items]) => (
              <div key={cat} className="card">
                <div className="card-header">
                  <span style={{ color: 'var(--ocean-dark)' }}>🍽️ {cat}</span>
                  <span style={{ color: 'var(--gray)', fontSize: '0.85rem' }}>{items.length} platos</span>
                </div>
                <div className="table-container">
                  <table>
                    <thead>
                      <tr>
                        <th>Nombre</th>
                        <th>Precio</th>
                        <th style={{ width: '120px' }}>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map(item => (
                        <tr key={item.id}>
                          <td style={{ fontWeight: '500' }}>{item.nombre}</td>
                          <td style={{ color: 'var(--ocean)', fontWeight: '600' }}>{formatPrice(item.precio)}</td>
                          <td>
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button className="btn btn-secondary btn-sm" onClick={() => abrirEditar(item)}>✏️</button>
                              <button className="btn btn-danger btn-sm" onClick={() => eliminar(item.id, item.nombre)}>🗑️</button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ─── Gastos ──────────────────────────────────────────────────────── */}
        <div className="card" style={{ marginTop: '24px', marginBottom: '0' }}>
          <div className="card-header">
            <span style={{ color: 'var(--ocean-dark)' }}>💸 Gastos</span>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <select className="form-control" style={{ width: 'auto', fontSize: '0.82rem', padding: '4px 8px' }}
                value={mesGasto} onChange={e => setMesGasto(e.target.value)}>
                {Array.from({ length: 12 }, (_, i) => {
                  const d = new Date();
                  d.setDate(1);
                  d.setMonth(d.getMonth() - i);
                  const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                  const label = d.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
                  return <option key={val} value={val}>{label}</option>;
                })}
              </select>
            </div>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

            {/* Formulario nuevo gasto */}
            <div style={{ background: 'var(--gray-light)', borderRadius: '10px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ fontWeight: '600', fontSize: '0.85rem', color: 'var(--ocean-dark)' }}>➕ Registrar gasto</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '8px' }}>
                <input className="form-control" placeholder="Descripción (ej: Gas, hielo...)"
                  value={formGasto.descripcion}
                  onChange={e => setFormGasto(f => ({ ...f, descripcion: e.target.value }))}
                  onKeyDown={e => e.key === 'Enter' && agregarGasto()} />
                <input className="form-control" type="number" min="0" placeholder="Monto $"
                  value={formGasto.monto}
                  onChange={e => setFormGasto(f => ({ ...f, monto: e.target.value }))}
                  onKeyDown={e => e.key === 'Enter' && agregarGasto()} />
                <select className="form-control"
                  value={formGasto.categoria}
                  onChange={e => setFormGasto(f => ({ ...f, categoria: e.target.value }))}>
                  {CATS_GASTO.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <input className="form-control" type="date"
                  value={formGasto.fecha}
                  onChange={e => setFormGasto(f => ({ ...f, fecha: e.target.value }))} />
              </div>
              <button className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }}
                onClick={agregarGasto} disabled={guardandoGasto}>
                {guardandoGasto ? 'Guardando...' : '💾 Guardar gasto'}
              </button>
            </div>

            {/* Resumen del mes */}
            {!gastosLoading && gastos.length > 0 && (() => {
              const total = gastos.reduce((s, g) => s + Number(g.monto), 0);
              const porCat = {};
              gastos.forEach(g => { porCat[g.categoria] = (porCat[g.categoria] || 0) + Number(g.monto); });
              return (
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ background: '#fef2f2', borderRadius: '10px', padding: '10px 16px', textAlign: 'center', minWidth: '140px' }}>
                    <div style={{ fontSize: '1.4rem', fontWeight: '800', color: '#dc2626' }}>{formatPrice(total)}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--gray)' }}>total gastado en el mes</div>
                  </div>
                  {Object.entries(porCat).map(([cat, val]) => (
                    <div key={cat} style={{ background: 'white', border: '1px solid var(--border)', borderRadius: '10px', padding: '10px 14px', textAlign: 'center' }}>
                      <div style={{ fontSize: '1rem', fontWeight: '700', color: '#374151' }}>{formatPrice(val)}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--gray)' }}>{cat}</div>
                    </div>
                  ))}
                </div>
              );
            })()}

            {/* Lista de gastos */}
            {gastosLoading ? (
              <div className="spinner"><div className="spin" /><p>Cargando...</p></div>
            ) : gastos.length === 0 ? (
              <p style={{ color: 'var(--gray)', fontSize: '0.85rem', textAlign: 'center', padding: '12px' }}>
                Sin gastos registrados este mes
              </p>
            ) : (
              <div className="table-container">
                <table>
                  <thead>
                    <tr><th>Fecha</th><th>Descripción</th><th>Categoría</th><th style={{ textAlign: 'right' }}>Monto</th><th></th></tr>
                  </thead>
                  <tbody>
                    {gastos.map(g => (
                      <tr key={g.id}>
                        <td style={{ fontSize: '0.82rem', color: 'var(--gray)', whiteSpace: 'nowrap' }}>
                          {new Date(g.fecha + 'T12:00:00').toLocaleDateString('es-CO', { day: '2-digit', month: 'short' })}
                        </td>
                        <td style={{ fontWeight: '500' }}>{g.descripcion}</td>
                        <td><span style={{ background: 'var(--gray-light)', borderRadius: '8px', padding: '2px 8px', fontSize: '0.78rem' }}>{g.categoria}</span></td>
                        <td style={{ textAlign: 'right', fontWeight: '700', color: '#dc2626' }}>{formatPrice(g.monto)}</td>
                        <td>
                          <button className="btn btn-danger btn-sm" onClick={() => borrarGasto(g.id)}>🗑️</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* ─── Gestión de meseros ─────────────────────────────────────────── */}
        <div className="card" style={{ marginTop: '24px', marginBottom: '24px' }}>
          <div className="card-header">
            <span style={{ color: 'var(--ocean-dark)' }}>👤 Meseros activos</span>
            <span style={{ color: 'var(--gray)', fontSize: '0.85rem' }}>{meseros.length} meseros</span>
          </div>
          <div className="card-body">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
              {meseros.map(nombre => (
                <div key={nombre} style={{
                  display: 'flex', alignItems: 'center', gap: '6px',
                  background: 'var(--gray-light)', borderRadius: '20px', padding: '6px 14px',
                  fontSize: '0.875rem', fontWeight: '500',
                }}>
                  {nombre}
                  {meseros.length > 1 && (
                    <button onClick={() => eliminarMesero(nombre)} style={{
                      background: 'none', border: 'none', cursor: 'pointer',
                      color: 'var(--red)', fontSize: '1rem', lineHeight: 1, padding: 0,
                    }} title="Eliminar mesero">×</button>
                  )}
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                className="form-control"
                placeholder="Nombre del nuevo mesero"
                value={nuevoMesero}
                onChange={e => setNuevoMesero(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && agregarMesero()}
                style={{ maxWidth: '280px' }}
              />
              <button className="btn btn-primary btn-sm" onClick={agregarMesero}
                disabled={!nuevoMesero.trim()}>
                + Agregar
              </button>
            </div>
          </div>
        </div>

        {/* Modal crear/editar */}
        {modal && (
          <div className="modal-overlay" onClick={() => setModal(false)}>
            <div className="modal" onClick={e => e.stopPropagation()}>
              <div className="modal-header">
                <span>{editId ? '✏️ Editar Plato' : '➕ Agregar Plato'}</span>
                <button className="modal-close" onClick={() => setModal(false)}>×</button>
              </div>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Nombre del plato</label>
                  <input className="form-control" placeholder="Ej: Ceviche de Camarón"
                    value={form.nombre} onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Categoría</label>
                  <select className="form-control"
                    value={form.categoria} onChange={e => setForm(f => ({ ...f, categoria: e.target.value }))}>
                    {CATEGORIAS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Precio (COP)</label>
                  <input className="form-control" type="number" min="0" placeholder="Ej: 25000"
                    value={form.precio} onChange={e => setForm(f => ({ ...f, precio: e.target.value }))} />
                </div>
              </div>
              <div className="modal-footer">
                <button className="btn btn-secondary" onClick={() => setModal(false)}>Cancelar</button>
                <button className="btn btn-primary" onClick={guardar} disabled={guardando}>
                  {guardando ? 'Guardando...' : editId ? 'Actualizar' : 'Agregar'}
                </button>
              </div>
            </div>
          </div>
        )}

        <ToastContainer toasts={toasts} />
      </div>
    </div>
  );
}

// ─── Punto de entrada ─────────────────────────────────────────────────────────
export default function Admin() {
  const [desbloqueado, setDesbloqueado] = useState(() => sessionStorage.getItem('admin_ok') === '1');
  if (!desbloqueado) return <PantallaPin onOk={() => setDesbloqueado(true)} />;
  return <AdminPanel />;
}
