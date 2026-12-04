import { useState, useEffect } from 'react';
import { getPedidos, updateEstado, cancelarPedido, getResumenMes } from '../api';
import { suscribirPedidos, desuscribir } from '../realtime';
import { useToast, ToastContainer } from '../components/Toast';
import PageHeader from '../components/PageHeader';

function formatPrice(n) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n);
}
function formatFecha(iso) {
  return new Date(iso).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function formatDia(iso) {
  return new Date(iso + 'T12:00:00').toLocaleDateString('es-CO', { weekday: 'short', day: '2-digit', month: 'short' });
}
function mesActual() {
  const ahora = new Date();
  const offset = ahora.getTimezoneOffset();
  const local = new Date(ahora.getTime() - offset * 60 * 1000);
  return local.toISOString().slice(0, 7);
}

const ESTADOS = [
  { valor: 'pendiente',      label: '⏳ Pendiente',      cls: 'badge-pendiente' },
  { valor: 'en_preparacion', label: '🔥 En Preparación', cls: 'badge-en_preparacion' },
  { valor: 'listo',          label: '✅ Listo',           cls: 'badge-listo' },
  { valor: 'entregado',      label: '🏁 Entregado',      cls: 'badge-entregado' },
  { valor: 'cancelado',      label: '❌ Cancelado',      cls: 'badge-cancelado' },
];

function BadgeEstado({ estado }) {
  const e = ESTADOS.find(e => e.valor === estado) || { label: estado, cls: '' };
  return <span className={`badge ${e.cls}`}>{e.label}</span>;
}

// ─── Modal detalle de pedido ──────────────────────────────────────────────────
function ModalPedido({ pedido, onClose, onCambiarEstado, onCancelar }) {
  if (!pedido) return null;
  const timeline   = ESTADOS.filter(e => !['listo', 'cancelado'].includes(e.valor)).map(e => e.valor);
  const currentIdx = timeline.indexOf(pedido.estado);
  const canChange  = !['entregado', 'cancelado'].includes(pedido.estado);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '640px' }}>
        <div className="modal-header">
          <span>📋 Pedido — Mesa {pedido.mesa}</span>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '20px' }}>
            {[['Mesa', pedido.mesa], ['Mesero', pedido.mesero],
              ['Hora del pedido', formatFecha(pedido.created_at)],
              ['Última actualización', formatFecha(pedido.updated_at)]].map(([k, v]) => (
              <div key={k}>
                <p className="text-sm text-gray">{k}</p>
                <p className="font-bold">{v}</p>
              </div>
            ))}
          </div>

          {pedido.estado !== 'cancelado' && (
            <div style={{ marginBottom: '20px' }}>
              <p className="text-sm text-gray" style={{ marginBottom: '10px', fontWeight: '600' }}>TRAZABILIDAD</p>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                {timeline.map((est, i) => {
                  const done   = i <= currentIdx;
                  const active = i === currentIdx;
                  return (
                    <div key={est} style={{ flex: 1, display: 'flex', alignItems: 'center' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1 }}>
                        <div style={{
                          width: '32px', height: '32px', borderRadius: '50%',
                          background: active ? 'var(--ocean)' : done ? 'var(--green)' : 'var(--border)',
                          color: (done || active) ? 'white' : 'var(--gray)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: '0.8rem', fontWeight: '700',
                          border: active ? '3px solid var(--ocean-dark)' : 'none',
                        }}>
                          {done ? (active ? i + 1 : '✓') : i + 1}
                        </div>
                        <div style={{ fontSize: '0.65rem', textAlign: 'center', marginTop: '4px', color: done ? '#1f2937' : 'var(--gray)' }}>
                          {ESTADOS.find(e => e.valor === est)?.label.split(' ').slice(1).join(' ')}
                        </div>
                      </div>
                      {i < timeline.length - 1 && (
                        <div style={{ height: '2px', flex: 2, background: i < currentIdx ? 'var(--green)' : 'var(--border)', margin: '0 4px', marginBottom: '24px' }} />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <p className="text-sm text-gray" style={{ marginBottom: '10px', fontWeight: '600' }}>ITEMS</p>
            {pedido.items.map((item, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px dashed var(--border)' }}>
                <div>
                  <span style={{ fontWeight: '500' }}>{item.cantidad}× {item.nombre}</span>
                  {item.notas && <div style={{ fontSize: '0.8rem', color: 'var(--sand)', fontStyle: 'italic' }}>📝 {item.notas}</div>}
                </div>
                <span style={{ color: 'var(--ocean)', fontWeight: '600' }}>{formatPrice(item.precio * item.cantidad)}</span>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 0 0', fontWeight: '700', fontSize: '1.1rem' }}>
              <span>Total</span>
              <span style={{ color: 'var(--ocean)' }}>{formatPrice(pedido.total)}</span>
            </div>
          </div>
        </div>

        {canChange && (
          <div className="modal-footer" style={{ flexWrap: 'wrap' }}>
            <button className="btn btn-danger btn-sm" onClick={() => onCancelar(pedido.id)}>❌ Cancelar</button>
            <div style={{ flex: 1 }} />
            {currentIdx > 0 && (
              <button className="btn btn-secondary btn-sm"
                onClick={() => onCambiarEstado(pedido.id, timeline[currentIdx - 1])}>← Retroceder</button>
            )}
            {currentIdx < timeline.length - 1 && (
              <button className="btn btn-primary btn-sm"
                onClick={() => onCambiarEstado(pedido.id, timeline[currentIdx + 1])}>Avanzar →</button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Pestaña: Resumen por día / mes ──────────────────────────────────────────
function TabResumen() {
  const [mes, setMes] = useState(mesActual);
  const [resumen, setResumen] = useState(null);
  const [loading, setLoading] = useState(false);
  const [diaExpandido, setDiaExpandido] = useState(null);

  useEffect(() => {
    setLoading(true);
    setResumen(null);
    getResumenMes(mes)
      .then(setResumen)
      .finally(() => setLoading(false));
  }, [mes]);

  // Genera lista de meses disponibles: desde 6 meses atrás hasta el mes actual
  function mesesDisponibles() {
    const lista = [];
    const now = new Date();
    for (let i = 0; i <= 11; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
      lista.push({ val, label });
    }
    return lista;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Selector de mes */}
      <div className="card" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <label className="form-label" style={{ margin: 0 }}>📅 Mes:</label>
          <select className="form-control" style={{ maxWidth: '220px' }}
            value={mes} onChange={e => setMes(e.target.value)}>
            {mesesDisponibles().map(m => (
              <option key={m.val} value={m.val}>{m.label}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="spinner"><div className="spin" /><p>Cargando resumen...</p></div>
      ) : resumen ? (
        <>
          {/* Totales del mes */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px' }}>
            {[
              { icon: '📦', label: 'Pedidos en el mes', valor: resumen.totales.pedidos, color: 'var(--ocean-dark)', prefix: false },
              { icon: '💰', label: 'Ventas del mes',    valor: formatPrice(resumen.totales.ventas), color: 'var(--ocean)', prefix: false },
              { icon: '🥤', label: 'Gaseosas vendidas', valor: resumen.totales.gaseosas, color: '#6d28d9', prefix: false },
              { icon: '📊', label: 'Días con ventas',   valor: resumen.dias.length, color: '#059669', prefix: false },
            ].map(c => (
              <div key={c.label} style={{ background: 'white', borderRadius: '12px', padding: '14px 16px', border: '1px solid var(--border)', textAlign: 'center', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
                <div style={{ fontSize: '1.6rem' }}>{c.icon}</div>
                <div style={{ fontSize: '1.4rem', fontWeight: '800', color: c.color, marginTop: '4px' }}>{c.valor}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--gray)', marginTop: '2px' }}>{c.label}</div>
              </div>
            ))}
          </div>

          {/* Tabla día a día */}
          {resumen.dias.length === 0 ? (
            <div className="empty"><div className="empty-icon">📭</div><h3>Sin ventas este mes</h3></div>
          ) : (
            <div className="card">
              <div className="card-header">
                <span style={{ color: 'var(--ocean-dark)' }}>📋 Detalle por día</span>
                <span style={{ color: 'var(--gray)', fontSize: '0.85rem' }}>{resumen.dias.length} días</span>
              </div>
              <div className="table-container">
                <table>
                  <thead>
                    <tr>
                      <th>Día</th>
                      <th style={{ textAlign: 'right' }}>Pedidos</th>
                      <th style={{ textAlign: 'right' }}>🥤 Gaseosas</th>
                      <th style={{ textAlign: 'right' }}>Ventas</th>
                      <th style={{ textAlign: 'right' }}>Promedio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resumen.dias.map(d => (
                      <>
                        <tr key={d.fecha}
                          style={{ cursor: 'pointer', background: diaExpandido === d.fecha ? '#eff6ff' : undefined }}
                          onClick={() => setDiaExpandido(diaExpandido === d.fecha ? null : d.fecha)}>
                          <td style={{ fontWeight: '600' }}>
                            <span style={{ marginRight: '6px', fontSize: '0.75rem', color: 'var(--gray)' }}>
                              {diaExpandido === d.fecha ? '▼' : '▶'}
                            </span>
                            {formatDia(d.fecha)}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: '600' }}>{d.pedidos}</td>
                          <td style={{ textAlign: 'right', color: '#6d28d9', fontWeight: d.gaseosas > 0 ? '700' : '400' }}>
                            {d.gaseosas > 0 ? d.gaseosas : '—'}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: '700', color: 'var(--ocean)' }}>{formatPrice(d.ventas)}</td>
                          <td style={{ textAlign: 'right', fontSize: '0.85rem', color: 'var(--gray)' }}>
                            {d.pedidos > 0 ? formatPrice(d.ventas / d.pedidos) : '—'}
                          </td>
                        </tr>
                        {diaExpandido === d.fecha && (
                          <tr key={`${d.fecha}-det`}>
                            <td colSpan={5} style={{ padding: '0 16px 12px', background: '#f8faff' }}>
                              <div style={{ fontSize: '0.8rem', color: 'var(--gray)', marginTop: '8px' }}>
                                <strong>Pedidos del día:</strong>
                                <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  {d.pedidosList.map(p => (
                                    <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', background: 'white', borderRadius: '6px', padding: '6px 10px', border: '1px solid var(--border)' }}>
                                      <span>Mesa {p.mesa} · {p.mesero}</span>
                                      <span style={{ color: 'var(--ocean)', fontWeight: '600' }}>{formatPrice(p.total)}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
                    ))}
                    {/* Fila de totales */}
                    <tr style={{ background: 'var(--gray-light)', fontWeight: '700' }}>
                      <td>Total mes</td>
                      <td style={{ textAlign: 'right' }}>{resumen.totales.pedidos}</td>
                      <td style={{ textAlign: 'right', color: '#6d28d9' }}>{resumen.totales.gaseosas || '—'}</td>
                      <td style={{ textAlign: 'right', color: 'var(--ocean)' }}>{formatPrice(resumen.totales.ventas)}</td>
                      <td style={{ textAlign: 'right', color: 'var(--gray)' }}>
                        {resumen.totales.pedidos > 0 ? formatPrice(resumen.totales.ventas / resumen.totales.pedidos) : '—'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}

// ─── Pestaña: Historial de pedidos ───────────────────────────────────────────
function TabPedidos() {
  const [pedidos, setPedidos]           = useState([]);
  const [loading, setLoading]           = useState(true);
  const [cargandoMas, setCargandoMas]   = useState(false);
  const [pagina, setPagina]             = useState(0);
  const [hayMas, setHayMas]             = useState(true);
  const [filtroEstado, setFiltroEstado] = useState('todos');
  const [busqueda, setBusqueda]         = useState('');
  const [pedidoSeleccionado, setPedSel] = useState(null);
  const { toasts, addToast }            = useToast();
  const POR_PAGINA = 60;

  useEffect(() => {
    getPedidos({ pagina: 0, porPagina: POR_PAGINA }).then(data => {
      setPedidos(data);
      setHayMas(data.length === POR_PAGINA);
      setLoading(false);
    });

    const canal = suscribirPedidos({
      onNuevo:       (p) => setPedidos(prev => [p, ...prev]),
      onActualizado: (p) => {
        setPedidos(prev => prev.map(x => x.id === p.id ? p : x));
        setPedSel(prev  => prev?.id === p.id ? p : prev);
      },
      onCancelado: (id) => {
        setPedidos(prev => prev.map(x => x.id === id ? { ...x, estado: 'cancelado' } : x));
        setPedSel(prev  => prev?.id === id ? { ...prev, estado: 'cancelado' } : prev);
      },
    });
    return () => desuscribir(canal);
  }, []);

  async function cargarMas() {
    const sig = pagina + 1;
    setCargandoMas(true);
    const data = await getPedidos({ pagina: sig, porPagina: POR_PAGINA });
    setPedidos(prev => [...prev, ...data]);
    setHayMas(data.length === POR_PAGINA);
    setPagina(sig);
    setCargandoMas(false);
  }

  async function cambiarEstado(id, estado) {
    await updateEstado(id, estado);
    addToast(`Estado: ${estado}`, 'success');
    setPedidos(prev => prev.map(p => p.id === id ? { ...p, estado } : p));
    setPedSel(prev  => prev?.id === id ? { ...prev, estado } : prev);
  }

  async function cancelar(id) {
    if (!window.confirm('¿Cancelar este pedido?')) return;
    await cancelarPedido(id);
    addToast('Pedido cancelado', 'error');
    setPedidos(prev => prev.map(p => p.id === id ? { ...p, estado: 'cancelado' } : p));
    setPedSel(null);
  }

  const filtrados = pedidos.filter(p => {
    const ok1 = filtroEstado === 'todos' || p.estado === filtroEstado;
    const ok2 = !busqueda || p.mesero.toLowerCase().includes(busqueda.toLowerCase()) || String(p.mesa).includes(busqueda);
    return ok1 && ok2;
  });

  return (
    <>
      <div className="card mb-16" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <input className="form-control" style={{ maxWidth: '240px' }}
            placeholder="🔍 Buscar mesa o mesero..."
            value={busqueda} onChange={e => setBusqueda(e.target.value)} />
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button className={`cat-btn ${filtroEstado === 'todos' ? 'active' : ''}`}
              onClick={() => setFiltroEstado('todos')}>Todos</button>
            {ESTADOS.map(e => (
              <button key={e.valor}
                className={`cat-btn ${filtroEstado === e.valor ? 'active' : ''}`}
                onClick={() => setFiltroEstado(e.valor)}>{e.label}</button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="spinner"><div className="spin" /><p>Cargando...</p></div>
      ) : filtrados.length === 0 ? (
        <div className="empty"><div className="empty-icon">📭</div><h3>Sin resultados</h3></div>
      ) : (
        <div className="card">
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Mesa</th><th>Mesero</th><th>Items</th>
                  <th>Total</th><th>Estado</th><th>Hora</th><th></th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map(p => (
                  <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => setPedSel(p)}>
                    <td style={{ fontWeight: '700', color: 'var(--ocean-dark)', fontSize: '1.1rem' }}>Mesa {p.mesa}</td>
                    <td>{p.mesero}</td>
                    <td style={{ maxWidth: '200px' }}>
                      <div style={{ fontSize: '0.8rem', color: 'var(--gray)' }}>
                        {p.items?.slice(0, 2).map(i => `${i.cantidad}× ${i.nombre}`).join(', ')}
                        {p.items?.length > 2 ? ` +${p.items.length - 2} más` : ''}
                      </div>
                    </td>
                    <td style={{ fontWeight: '600', color: 'var(--ocean)' }}>{formatPrice(p.total)}</td>
                    <td><BadgeEstado estado={p.estado} /></td>
                    <td style={{ fontSize: '0.85rem', color: 'var(--gray)' }}>{formatFecha(p.created_at)}</td>
                    <td>
                      <button className="btn btn-secondary btn-sm"
                        onClick={e => { e.stopPropagation(); setPedSel(p); }}>Ver</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ModalPedido pedido={pedidoSeleccionado} onClose={() => setPedSel(null)}
        onCambiarEstado={cambiarEstado} onCancelar={cancelar} />

      {!loading && hayMas && (
        <div style={{ textAlign: 'center', marginTop: '24px' }}>
          <button className="btn btn-secondary" onClick={cargarMas} disabled={cargandoMas}>
            {cargandoMas ? '⏳ Cargando...' : '⬇️ Cargar más pedidos'}
          </button>
        </div>
      )}

      <ToastContainer toasts={toasts} />
    </>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────
export default function Historial() {
  const [pestaña, setPestaña] = useState('resumen');

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <PageHeader icon="📊" title="Historial & Ventas" subtitle="Rincóncito de la Costeña" color="#7c3aed" />
      <div className="page">

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
          <button
            className={`cat-btn${pestaña === 'resumen' ? ' active' : ''}`}
            onClick={() => setPestaña('resumen')}
            style={{ fontSize: '0.9rem', padding: '10px 20px' }}>
            📅 Por día / Mes
          </button>
          <button
            className={`cat-btn${pestaña === 'pedidos' ? ' active' : ''}`}
            onClick={() => setPestaña('pedidos')}
            style={{ fontSize: '0.9rem', padding: '10px 20px' }}>
            📜 Pedidos
          </button>
        </div>

        {pestaña === 'resumen' ? <TabResumen /> : <TabPedidos />}
      </div>
    </div>
  );
}
