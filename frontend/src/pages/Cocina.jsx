import { useState, useEffect } from 'react';
import { getPedidosActivos, updateEstado, getPedidos } from '../api';
import { suscribirPedidos, desuscribir } from '../realtime';
import InstallPWA from '../components/InstallPWA';

function tiempoTranscurrido(created_at) {
  const diff = Math.floor((Date.now() - new Date(created_at).getTime()) / 1000);
  if (diff < 60) return `${diff}s`;
  return `${Math.floor(diff / 60)}m ${diff % 60}s`;
}

function formatPrice(n) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n);
}
function formatFecha(iso) {
  return new Date(iso).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// AudioContext requiere un gesto del usuario para iniciarse en móviles.
// Guardamos una referencia al contexto que se crea en el primer toque real.
let _audioCtx = null;

function getAudioCtx() {
  if (!_audioCtx) {
    try {
      _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (_) {}
  }
  if (_audioCtx?.state === 'suspended') {
    _audioCtx.resume().catch(() => {});
  }
  return _audioCtx;
}

// Llama a esto en cualquier toque del usuario para "desbloquear" el contexto
function unlockAudio() {
  getAudioCtx();
  document.removeEventListener('touchstart', unlockAudio);
  document.removeEventListener('click', unlockAudio);
}
document.addEventListener('touchstart', unlockAudio, { once: true });
document.addEventListener('click',      unlockAudio, { once: true });

function beep() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.4, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch (_) {}
  // Vibración como respaldo en dispositivos que no reproducen audio
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}

function BadgeEstado({ estado }) {
  const labels = {
    pendiente: '⏳ Pendiente', en_preparacion: '🔥 En Preparación',
    listo: '✅ Listo', entregado: '🏁 Entregado', cancelado: '❌ Cancelado',
  };
  return <span className={`badge badge-${estado}`}>{labels[estado] || estado}</span>;
}

function TarjetaCocina({ pedido, onCambiarEstado }) {
  const [timer, setTimer] = useState(() => tiempoTranscurrido(pedido.created_at));

  useEffect(() => {
    const iv = setInterval(() => setTimer(tiempoTranscurrido(pedido.created_at)), 1000);
    return () => clearInterval(iv);
  }, [pedido.created_at]);

  const siguiente = {
    pendiente:     { estado: 'en_preparacion', label: '🔥 Iniciar Preparación', cls: 'btn-primary' },
    en_preparacion:{ estado: 'entregado',      label: '🏁 Marcar Entregado',    cls: 'btn-success' },
  }[pedido.estado];

  const urgente = pedido.estado === 'pendiente' &&
    (Date.now() - new Date(pedido.created_at).getTime()) > 600_000;

  return (
    <div className={`cocina-card ${pedido.estado}`}
      style={urgente ? { borderLeftColor: '#ef4444', animation: 'pulse 1s infinite' } : {}}>
      <div className="cocina-card-header">
        <div>
          <div className="cocina-mesa">Mesa {pedido.mesa}</div>
          <div style={{ fontSize: '0.8rem', color: 'var(--gray)', marginTop: '2px' }}>
            Mesero: {pedido.mesero}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <BadgeEstado estado={pedido.estado} />
          <div className="cocina-timer" style={{ justifyContent: 'flex-end', marginTop: '4px' }}>
            ⏱️ {timer}
          </div>
        </div>
      </div>

      <div className="cocina-card-body">
        {pedido.items.map((item, i) => (
          <div key={i} className="cocina-item">
            <div className="cocina-qty">{item.cantidad}</div>
            <div>
              <div className="cocina-item-nombre">{item.nombre}</div>
              {item.notas && <div className="cocina-item-nota">📝 {item.notas}</div>}
            </div>
          </div>
        ))}
      </div>

      {siguiente && (
        <div className="cocina-actions">
          <button className={`btn ${siguiente.cls} w-full`}
            onClick={() => onCambiarEstado(pedido.id, siguiente.estado)}>
            {siguiente.label}
          </button>
        </div>
      )}
    </div>
  );
}

export default function Cocina() {
  const [pedidos, setPedidos]       = useState([]);
  const [loading, setLoading]       = useState(true);
  const [nuevos, setNuevos]         = useState(0);
  const [historial, setHistorial]   = useState([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detalle, setDetalle]       = useState(null); // pedido seleccionado en el drawer

  useEffect(() => {
    getPedidosActivos().then(data => { setPedidos(data); setLoading(false); });
    // Cargar últimos 30 entregados del día
    getPedidos({ pagina: 0, porPagina: 30 }).then(data => {
      setHistorial(data.filter(p => p.estado === 'entregado'));
    });

    const canal = suscribirPedidos({
      onNuevo: (pedido) => {
        setPedidos(prev => [pedido, ...prev]);
        setNuevos(n => n + 1);
        beep();
      },
      onActualizado: (pedido) => {
        if (['listo', 'entregado', 'cancelado'].includes(pedido.estado)) {
          setPedidos(prev => prev.filter(p => p.id !== pedido.id));
          if (pedido.estado === 'entregado') {
            setHistorial(prev => [pedido, ...prev].slice(0, 30));
          }
        } else {
          setPedidos(prev => prev.map(p => p.id === pedido.id ? pedido : p));
        }
      },
      onCancelado: (id) => setPedidos(prev => prev.filter(p => p.id !== id)),
    });

    return () => desuscribir(canal);
  }, []);

  async function cambiarEstado(id, estado) {
    await updateEstado(id, estado);
    // El Realtime actualizará automáticamente — optimistic también:
    if (estado === 'entregado') {
      setPedidos(prev => prev.filter(p => p.id !== id));
    } else {
      setPedidos(prev => prev.map(p => p.id === id ? { ...p, estado } : p));
    }
  }

  const pendientes = pedidos.filter(p => p.estado === 'pendiente');
  const enPrep     = pedidos.filter(p => p.estado === 'en_preparacion');

  return (
    <div className="cocina-page">
      <div className="cocina-header">
        <div className="cocina-header-title">
          🔥 Pantalla de Cocina — Rincóncito de la Costeña
        </div>
        <div className="cocina-header-stats">
          {[['Pendientes', pendientes.length], ['En Cocina', enPrep.length]]
            .map(([label, n]) => (
              <div key={label} className="cocina-stat">
                <div className="cocina-stat-num">{n}</div>
                <div className="cocina-stat-label">{label}</div>
              </div>
            ))}
        </div>
      </div>

      {nuevos > 0 && (
        <div className="notification-badge" onClick={() => setNuevos(0)}>
          🆕 {nuevos} nuevo{nuevos !== 1 ? 's' : ''} pedido{nuevos !== 1 ? 's' : ''} — clic para cerrar
        </div>
      )}

      <div className="cocina-body">
        {loading ? (
          <div className="spinner" style={{ color: 'rgba(255,255,255,0.7)' }}>
            <div className="spin" style={{ borderColor: 'rgba(255,255,255,0.3)', borderTopColor: 'var(--ocean-light)' }} />
            <p>Cargando pedidos...</p>
          </div>
        ) : pedidos.length === 0 ? (
          <div className="empty" style={{ color: 'rgba(255,255,255,0.6)' }}>
            <div className="empty-icon">🏖️</div>
            <h3 style={{ color: 'rgba(255,255,255,0.9)' }}>Sin pedidos activos</h3>
            <p>Los nuevos pedidos aparecerán aquí automáticamente</p>
          </div>
        ) : (
          <>
            {pendientes.length > 0 && (
              <div className="mb-16">
                <h2 style={{ color: '#fbbf24', marginBottom: '16px', fontSize: '1.1rem' }}>
                  ⏳ Pendientes ({pendientes.length})
                </h2>
                <div className="cocina-grid">
                  {pendientes.map(p => <TarjetaCocina key={p.id} pedido={p} onCambiarEstado={cambiarEstado} />)}
                </div>
              </div>
            )}
            {enPrep.length > 0 && (
              <div>
                <h2 style={{ color: '#60a5fa', marginBottom: '16px', fontSize: '1.1rem' }}>
                  🔥 En Preparación ({enPrep.length})
                </h2>
                <div className="cocina-grid">
                  {enPrep.map(p => <TarjetaCocina key={p.id} pedido={p} onCambiarEstado={cambiarEstado} />)}
                </div>
              </div>
            )}
          </>
        )}
      </div>
      <InstallPWA appName="Cocina" color="#1d4ed8" />

      {/* ─── Botón historial entregados ─── */}
      <button
        onClick={() => setDrawerOpen(true)}
        style={{
          position: 'fixed', bottom: '20px', right: '20px',
          background: '#059669', color: 'white', border: 'none',
          borderRadius: '50px', padding: '10px 18px',
          fontFamily: 'inherit', fontWeight: '700', fontSize: '0.85rem',
          cursor: 'pointer', boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
          display: 'flex', alignItems: 'center', gap: '8px', zIndex: 300,
        }}>
        🏁 <span>{historial.length}</span>
      </button>

      {/* ─── Drawer historial ─── */}
      {drawerOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 400, display: 'flex', alignItems: 'flex-end' }}
          onClick={() => { setDrawerOpen(false); setDetalle(null); }}>
          <div style={{ background: '#0f1f3d', width: '100%', maxHeight: '80vh', borderRadius: '20px 20px 0 0', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
            onClick={e => e.stopPropagation()}>

            {/* Header */}
            <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: 'white', fontWeight: '700', fontSize: '1rem' }}>🏁 Entregados hoy — {historial.length}</span>
              <button onClick={() => { setDrawerOpen(false); setDetalle(null); }}
                style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: 'white', borderRadius: '50%', width: '30px', height: '30px', cursor: 'pointer', fontSize: '1.1rem' }}>×</button>
            </div>

            {/* Lista o detalle */}
            <div style={{ overflowY: 'auto', flex: 1, padding: '12px 16px' }}>
              {detalle ? (
                /* ─── Detalle de un pedido ─── */
                <div>
                  <button onClick={() => setDetalle(null)}
                    style={{ background: 'none', border: 'none', color: 'var(--ocean-light)', cursor: 'pointer', marginBottom: '12px', fontFamily: 'inherit', fontSize: '0.85rem' }}>
                    ← Volver
                  </button>
                  <div style={{ color: 'white' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
                      <div>
                        <div style={{ fontSize: '1.2rem', fontWeight: '800' }}>Mesa {detalle.mesa}</div>
                        <div style={{ fontSize: '0.8rem', opacity: 0.7 }}>{detalle.mesero} · {formatFecha(detalle.updated_at)}</div>
                      </div>
                      <div style={{ fontWeight: '800', color: '#34d399', fontSize: '1.1rem' }}>{formatPrice(detalle.total)}</div>
                    </div>
                    {detalle.items?.map((item, i) => (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                        <div>
                          <span style={{ fontWeight: '500' }}>{item.cantidad}× {item.nombre}</span>
                          {item.notas && <div style={{ fontSize: '0.75rem', color: '#fbbf24', fontStyle: 'italic' }}>📝 {item.notas}</div>}
                        </div>
                        <span style={{ color: '#60a5fa' }}>{formatPrice(item.precio * item.cantidad)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : historial.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'rgba(255,255,255,0.4)' }}>
                  <div style={{ fontSize: '2.5rem' }}>🏖️</div>
                  <p style={{ marginTop: '8px' }}>Aún no hay pedidos entregados</p>
                </div>
              ) : (
                /* ─── Lista de entregados ─── */
                historial.map(p => (
                  <div key={p.id}
                    onClick={() => setDetalle(p)}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 8px', borderBottom: '1px solid rgba(255,255,255,0.08)', cursor: 'pointer' }}>
                    <div>
                      <div style={{ color: 'white', fontWeight: '700' }}>Mesa {p.mesa}</div>
                      <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.5)' }}>
                        {p.mesero} · {p.items?.length} ítems · {formatFecha(p.updated_at)}
                      </div>
                    </div>
                    <div style={{ color: '#34d399', fontWeight: '700' }}>{formatPrice(p.total)}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
