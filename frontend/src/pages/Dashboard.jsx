import { useState, useEffect } from 'react';
import { getDashboard, getPedidos, updateEstado, cancelarPedido } from '../api';
import { suscribirPedidos, desuscribir } from '../realtime';
import PageHeader from '../components/PageHeader';
import { useToast, ToastContainer } from '../components/Toast';
import InstallPWA from '../components/InstallPWA';

// ─── Constantes ───────────────────────────────────────────────────────────────

const PIN_CORRECTO = '1234';

const ESTADOS = [
  { valor: 'pendiente',      label: '⏳ Pendiente',      cls: 'badge-pendiente' },
  { valor: 'en_preparacion', label: '🔥 En Preparación', cls: 'badge-en_preparacion' },
  { valor: 'listo',          label: '✅ Listo',           cls: 'badge-listo' },
  { valor: 'entregado',      label: '🏁 Entregado',      cls: 'badge-entregado' },
  { valor: 'cancelado',      label: '❌ Cancelado',      cls: 'badge-cancelado' },
];

const POR_PAGINA = 60;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatPrice(n) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency', currency: 'COP', maximumFractionDigits: 0,
  }).format(n || 0);
}

function formatFecha(iso) {
  return new Date(iso).toLocaleString('es-CO', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

// ─── Pantalla de PIN ──────────────────────────────────────────────────────────

function PantallaPin({ onOk }) {
  const [pin, setPin]     = useState('');
  const [error, setError] = useState(false);

  function verificar(e) {
    e.preventDefault();
    if (pin === PIN_CORRECTO) {
      sessionStorage.setItem('admin_dash_ok', '1');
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
                style={{
                  fontSize: '1.4rem', letterSpacing: '8px', textAlign: 'center',
                  borderColor: error ? 'var(--red)' : undefined,
                }}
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

// ─── Componentes auxiliares ───────────────────────────────────────────────────

function StatCard({ icon, label, value, color }) {
  return (
    <div className="stat-card">
      <div className="stat-icon" style={{ background: color + '22', fontSize: '1.8rem' }}>{icon}</div>
      <div className="stat-info">
        <h3 style={{ color }}>{value}</h3>
        <p>{label}</p>
      </div>
    </div>
  );
}

function BadgeEstado({ estado }) {
  const e = ESTADOS.find(x => x.valor === estado) || { label: estado, cls: '' };
  return <span className={`badge ${e.cls}`}>{e.label}</span>;
}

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
            {[
              ['Mesa',               pedido.mesa],
              ['Mesero',             pedido.mesero],
              ['Hora del pedido',    formatFecha(pedido.created_at)],
              ['Última actualización', formatFecha(pedido.updated_at)],
            ].map(([k, v]) => (
              <div key={k}>
                <p className="text-sm text-gray">{k}</p>
                <p className="font-bold">{v}</p>
              </div>
            ))}
          </div>

          {/* Timeline */}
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

          {/* Items */}
          <div>
            <p className="text-sm text-gray" style={{ marginBottom: '10px', fontWeight: '600' }}>ITEMS</p>
            {pedido.items.map((item, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px dashed var(--border)' }}>
                <div>
                  <span style={{ fontWeight: '500' }}>{item.cantidad}× {item.nombre}</span>
                  {item.notas && (
                    <div style={{ fontSize: '0.8rem', color: 'var(--sand)', fontStyle: 'italic' }}>📝 {item.notas}</div>
                  )}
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

// ─── Pestaña Dashboard ────────────────────────────────────────────────────────

function TabDashboard({ dashData, loadingDash, onRecargar }) {
  if (loadingDash) {
    return <div className="spinner"><div className="spin" /><p>Cargando dashboard...</p></div>;
  }

  const { total_pedidos, ventas_totales, por_estado = [], top_platos = [], pedidos = [] } = dashData;

  const enProceso  = por_estado.filter(e => ['pendiente', 'en_preparacion', 'listo'].includes(e.estado))
    .reduce((s, e) => s + e.cantidad, 0);
  const cancelados = por_estado.find(e => e.estado === 'cancelado')?.cantidad || 0;
  const maxVenta   = top_platos.length > 0 ? top_platos[0].total_vendido : 1;

  return (
    <div>
      {/* Stats principales */}
      <div className="stats-grid">
        <StatCard icon="💰" label="Ventas del día (entregados)" value={formatPrice(ventas_totales)} color="var(--green)" />
        <StatCard icon="📋" label="Total pedidos"               value={total_pedidos}               color="var(--ocean)" />
        <StatCard icon="⏳" label="En proceso ahora"            value={enProceso}                   color="var(--sand)" />
        <StatCard icon="❌" label="Cancelados"                  value={cancelados}                  color="var(--red)" />
      </div>

      <div className="grid-2" style={{ gap: '20px' }}>
        {/* Top platos */}
        <div className="card">
          <div className="card-header">🏆 Platos Más Pedidos</div>
          <div className="card-body">
            {top_platos.length === 0 ? (
              <div className="empty" style={{ padding: '30px' }}><p>Sin datos aún</p></div>
            ) : top_platos.map((plato, i) => (
              <div key={i} className="chart-bar">
                <div className="chart-bar-label">
                  <span style={{ color: i < 3 ? 'var(--sand)' : 'inherit', fontWeight: i < 3 ? '700' : '500' }}>
                    {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`} {plato.nombre}
                  </span>
                </div>
                <div className="chart-bar-track">
                  <div className="chart-bar-fill" style={{ width: `${(plato.total_vendido / maxVenta) * 100}%` }} />
                </div>
                <div className="chart-bar-val">{plato.total_vendido} uds</div>
              </div>
            ))}
          </div>
        </div>

        {/* Estado de pedidos */}
        <div className="card">
          <div className="card-header">📈 Pedidos por Estado</div>
          <div className="card-body">
            {por_estado.length === 0 ? (
              <div className="empty" style={{ padding: '30px' }}><p>Sin pedidos hoy</p></div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {por_estado.map(e => {
                  const colores = {
                    pendiente:      '#f59e0b',
                    en_preparacion: '#3b82f6',
                    listo:          '#10b981',
                    entregado:      '#059669',
                    cancelado:      '#ef4444',
                  };
                  const labels = {
                    pendiente:      '⏳ Pendiente',
                    en_preparacion: '🔥 En Preparación',
                    listo:          '✅ Listo',
                    entregado:      '🏁 Entregado',
                    cancelado:      '❌ Cancelado',
                  };
                  const totalHoy = por_estado.reduce((s, x) => s + x.cantidad, 0);
                  const pct      = Math.round((e.cantidad / totalHoy) * 100);
                  return (
                    <div key={e.estado} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ width: '130px', fontSize: '0.85rem', fontWeight: '500' }}>
                        {labels[e.estado] || e.estado}
                      </div>
                      <div style={{ flex: 1, height: '22px', background: 'var(--gray-light)', borderRadius: '11px', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${pct}%`, background: colores[e.estado] || '#999', borderRadius: '11px', transition: 'width 0.5s' }} />
                      </div>
                      <div style={{ minWidth: '40px', textAlign: 'right', fontWeight: '700', color: colores[e.estado] }}>
                        {e.cantidad}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Ingresos por plato */}
        {top_platos.length > 0 && (
          <div className="card">
            <div className="card-header">💵 Ingresos por Plato</div>
            <div className="card-body">
              {top_platos.slice(0, 8).map((p, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px dashed var(--border)' }}>
                  <span style={{ fontSize: '0.875rem' }}>{p.nombre}</span>
                  <span style={{ fontWeight: '600', color: 'var(--green)' }}>{formatPrice(p.ingresos)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Últimos pedidos del día */}
        <div className="card">
          <div className="card-header">🕐 Últimos Pedidos del Día</div>
          <div className="card-body" style={{ padding: 0 }}>
            {pedidos.length === 0 ? (
              <div className="empty" style={{ padding: '30px' }}><p>Sin pedidos hoy</p></div>
            ) : (
              <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                {pedidos.slice(0, 15).map(p => (
                  <div key={p.id} style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <span style={{ fontWeight: '700', color: 'var(--ocean-dark)' }}>Mesa {p.mesa}</span>
                      <span style={{ color: 'var(--gray)', fontSize: '0.8rem', marginLeft: '8px' }}>{p.mesero}</span>
                      <div style={{ fontSize: '0.75rem', color: 'var(--gray)', marginTop: '2px' }}>
                        {p.items?.length} item{p.items?.length !== 1 ? 's' : ''}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: '600', color: 'var(--ocean)' }}>{formatPrice(p.total)}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--gray)' }}>{formatFecha(p.created_at)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Pestaña Historial ────────────────────────────────────────────────────────

function TabHistorial({ pedidos, loading, cargandoMas, hayMas, onCargarMas, onCambiarEstado, onCancelar }) {
  const [filtroEstado, setFiltroEstado] = useState('todos');
  const [busqueda, setBusqueda]         = useState('');
  const [pedidoSel, setPedidoSel]       = useState(null);

  // Cuando el realtime actualiza un pedido abierto en el modal, sincronizamos
  useEffect(() => {
    if (!pedidoSel) return;
    const actualizado = pedidos.find(p => p.id === pedidoSel.id);
    if (actualizado) setPedidoSel(actualizado);
  }, [pedidos]);

  const filtrados = pedidos.filter(p => {
    const ok1 = filtroEstado === 'todos' || p.estado === filtroEstado;
    const ok2 = !busqueda
      || p.mesero.toLowerCase().includes(busqueda.toLowerCase())
      || String(p.mesa).includes(busqueda);
    return ok1 && ok2;
  });

  async function handleCambiarEstado(id, estado) {
    await onCambiarEstado(id, estado);
    setPedidoSel(prev => prev?.id === id ? { ...prev, estado } : prev);
  }

  async function handleCancelar(id) {
    await onCancelar(id);
    setPedidoSel(null);
  }

  return (
    <div>
      {/* Filtros */}
      <div className="card mb-16" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            className="form-control"
            style={{ maxWidth: '240px' }}
            placeholder="🔍 Buscar mesa o mesero..."
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
          />
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button
              className={`cat-btn ${filtroEstado === 'todos' ? 'active' : ''}`}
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
        <div className="empty">
          <div className="empty-icon">📭</div>
          <h3>Sin resultados</h3>
        </div>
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
                  <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => setPedidoSel(p)}>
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
                        onClick={e => { e.stopPropagation(); setPedidoSel(p); }}>Ver</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ModalPedido
        pedido={pedidoSel}
        onClose={() => setPedidoSel(null)}
        onCambiarEstado={handleCambiarEstado}
        onCancelar={handleCancelar}
      />

      {!loading && hayMas && (
        <div style={{ textAlign: 'center', marginTop: '24px' }}>
          <button className="btn btn-secondary" onClick={onCargarMas} disabled={cargandoMas}>
            {cargandoMas ? '⏳ Cargando...' : '⬇️ Cargar más pedidos'}
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────

export default function AdminPanel() {
  const [desbloqueado, setDesbloqueado] = useState(() => sessionStorage.getItem('admin_dash_ok') === '1');
  const [pestana, setPestana]           = useState('dashboard');

  // — Dashboard state —
  const [dashData, setDashData]       = useState(null);
  const [loadingDash, setLoadingDash] = useState(true);

  // — Historial state —
  const [pedidos, setPedidos]         = useState([]);
  const [loadingHist, setLoadingHist] = useState(true);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [pagina, setPagina]           = useState(0);
  const [hayMas, setHayMas]           = useState(true);

  const { toasts, addToast } = useToast();

  // — Único useEffect que carga todo y suscribe realtime una sola vez —
  useEffect(() => {
    if (!desbloqueado) return;

    // Carga inicial del dashboard
    getDashboard().then(d => { setDashData(d); setLoadingDash(false); });

    // Carga inicial del historial
    getPedidos({ pagina: 0, porPagina: POR_PAGINA }).then(data => {
      setPedidos(data);
      setHayMas(data.length === POR_PAGINA);
      setLoadingHist(false);
    });

    const canal = suscribirPedidos({
      onNuevo: (p) => {
        // Dashboard: recarga stats
        getDashboard().then(d => setDashData(d));
        // Historial: antepone el nuevo pedido
        setPedidos(prev => [p, ...prev]);
      },
      onActualizado: (p) => {
        getDashboard().then(d => setDashData(d));
        setPedidos(prev => prev.map(x => x.id === p.id ? p : x));
      },
      onCancelado: (id) => {
        getDashboard().then(d => setDashData(d));
        setPedidos(prev => prev.map(x => x.id === id ? { ...x, estado: 'cancelado' } : x));
      },
    });

    // Refresco automático del dashboard cada 5 minutos
    const intervalo = setInterval(() => {
      getDashboard().then(d => setDashData(d));
    }, 5 * 60 * 1000);

    return () => {
      desuscribir(canal);
      clearInterval(intervalo);
    };
  }, [desbloqueado]);

  if (!desbloqueado) {
    return <PantallaPin onOk={() => setDesbloqueado(true)} />;
  }

  const hoy = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: '2-digit', month: 'long' });
  const hoyStr = hoy.charAt(0).toUpperCase() + hoy.slice(1);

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
  }

  async function cancelar(id) {
    if (!window.confirm('¿Cancelar este pedido?')) return;
    await cancelarPedido(id);
    addToast('Pedido cancelado', 'error');
    setPedidos(prev => prev.map(p => p.id === id ? { ...p, estado: 'cancelado' } : p));
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <PageHeader
        icon={pestana === 'dashboard' ? '📊' : '📜'}
        title={pestana === 'dashboard' ? 'Dashboard' : 'Historial de Pedidos'}
        subtitle={`Rincóncito de la Costeña — ${pestana === 'dashboard' ? hoyStr : `${pedidos.length} pedidos`}`}
        color="#7c3aed"
      >
        {pestana === 'dashboard' && (
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => getDashboard().then(d => setDashData(d))}>
            🔄 Actualizar
          </button>
        )}
      </PageHeader>

      <div className="page">
        {/* Pestañas */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '24px' }}>
          {[
            { id: 'dashboard', label: '📊 Dashboard' },
            { id: 'historial', label: '📜 Historial' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setPestana(tab.id)}
              style={{
                padding: '8px 20px',
                borderRadius: '999px',
                border: 'none',
                cursor: 'pointer',
                fontWeight: '600',
                fontSize: '0.9rem',
                transition: 'all 0.2s',
                background: pestana === tab.id ? '#7c3aed' : 'var(--card)',
                color:      pestana === tab.id ? '#fff'     : 'var(--gray)',
                boxShadow:  pestana === tab.id ? '0 2px 8px #7c3aed44' : 'none',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Contenido de la pestaña activa */}
        {pestana === 'dashboard' ? (
          <TabDashboard
            dashData={dashData}
            loadingDash={loadingDash}
            onRecargar={() => getDashboard().then(d => setDashData(d))}
          />
        ) : (
          <TabHistorial
            pedidos={pedidos}
            loading={loadingHist}
            cargandoMas={cargandoMas}
            hayMas={hayMas}
            onCargarMas={cargarMas}
            onCambiarEstado={cambiarEstado}
            onCancelar={cancelar}
          />
        )}

        <ToastContainer toasts={toasts} />
      </div>

      <InstallPWA appName="Admin Dashboard" color="#7c3aed" />
    </div>
  );
}
