import { useState, useEffect } from 'react';
import { getMenu, createPedido, updatePedido, getPedidosActivos } from '../api';
import { useToast, ToastContainer } from '../components/Toast';
import PageHeader from '../components/PageHeader';
import InstallPWA from '../components/InstallPWA';

const CATEGORIAS_ORDER = ['Ejecutivo', 'Ceviches', 'Espaguetis', 'Cazuelas', 'Patacones', 'Bandeja', 'Arroces', 'Bebidas', 'Adicionales'];

const MESEROS_DEFAULT = ['Ana Maria', 'Julian Alejandro', 'Carolina'];

// Opciones de proteína por ejecutivo
const EJECUTIVO_OPCIONES = {
  'Ejecutivo Mojarra / Trucha / Bagre / Sierra Frito o Sudado': {
    label: 'Tipo de pescado',
    opciones: ['Mojarra', 'Trucha', 'Bagre', 'Sierra'],
    preparacion: ['Frito', 'Sudado'],
    caldos: ['Pescado', 'Otro'],
  },
  'Ejecutivo Carne de Res / Cerdo / Pollo / Chicharrón': {
    label: 'Tipo de carne',
    opciones: ['Carne de Res', 'Cerdo', 'Pollo', 'Chicharrón', 'Especial'],
    preparacion: null,
    principios: ['Frijol', 'Otro'],
    caldos: ['Pescado', 'Otro'],
  },
};

// Platos de bandeja que necesitan personalización
const BANDEJA_OPCIONES = {
  'Pescado en Salsa': {
    label: 'Tipo de pescado',
    opciones: ['Mojarra', 'Trucha', 'Bagre', 'Sierra'],
    preparacion: ['Salsa de Camarones', 'Al Ajillo', 'Champiñón', 'En Champiñones', 'Gratinado'],
  },
  'Bandeja Caribeña': {
    label: null,
    opciones: null,
    preparacion: null,
  },
};

// Platos que solo necesitan selección de arroz
const SOLO_ARROZ = new Set(['Bandeja Caribeña', 'Cazuela de Mariscos', 'Cazuela de Camarón']);

const TIPOS_ARROZ = [
  { id: 'AB', label: 'AB', desc: 'Arroz Blanco' },
  { id: 'AC', label: 'AC', desc: 'Arroz Coco' },
];

function getMeseros() {
  try { return JSON.parse(localStorage.getItem('rinconcito_meseros')) || MESEROS_DEFAULT; }
  catch { return MESEROS_DEFAULT; }
}

function formatPrice(n) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n);
}

// Genera una clave única para un ítem del carrito (ejecutivos personalizados son entradas distintas)
function carritoKey(item) {
  return item.carrito_key || String(item.menu_id);
}

// ─── Modal personalización Ejecutivo / Bandeja ───────────────────────────────
function ModalPersonalizar({ item, config, conArroz, soloArroz, onAgregar, onClose }) {
  const [proteina, setProteina] = useState('');
  const [prep, setPrep] = useState(config?.preparacion?.[0] || '');
  const [arroz, setArroz] = useState('AB');
  const [principio, setPrincipio] = useState('');
  const [caldo, setCaldo] = useState('');

  function confirmar() {
    if (config?.opciones && !proteina) return;
    if (config?.principios && !principio) return;
    if (config?.caldos && !caldo) return;
    let partes = [];
    if (proteina) partes.push(proteina);
    if (caldo) partes.push(`Caldo: ${caldo}`);
    if (config?.preparacion && prep) partes.push(prep);
    if (principio) partes.push(`Principio: ${principio}`);
    if (conArroz) partes.push(arroz);
    onAgregar(item, partes.join(' · '));
    onClose();
  }

  const listo = soloArroz || (!!proteina && (!config?.principios || !!principio) && (!config?.caldos || !!caldo));

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span>🍽️ {item.nombre}</span>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

          {/* Precio */}
          <div style={{ background: 'var(--gray-light)', borderRadius: '10px', padding: '10px 14px', display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--gray)', fontSize: '0.85rem' }}>{item.nombre}</span>
            <span style={{ fontWeight: '700', color: 'var(--ocean)' }}>{formatPrice(item.precio)}</span>
          </div>

          {/* Proteína */}
          {config?.opciones && (
            <div>
              <label className="form-label">{config.label}</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
                {config.opciones.map(op => (
                  <button key={op} type="button" onClick={() => setProteina(op)}
                    style={{
                      padding: '12px', borderRadius: '10px', border: '2px solid',
                      borderColor: proteina === op ? 'var(--ocean)' : 'var(--border)',
                      background: proteina === op ? 'var(--ocean)' : 'white',
                      color: proteina === op ? 'white' : '#374151',
                      fontWeight: '600', fontSize: '0.9rem', cursor: 'pointer',
                      fontFamily: 'inherit', transition: 'all 0.15s',
                    }}>
                    {op}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Caldo */}
          {config?.caldos && (
            <div>
              <label className="form-label">Caldo</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
                {config.caldos.map(c => (
                  <button key={c} type="button" onClick={() => setCaldo(c)}
                    style={{
                      padding: '12px', borderRadius: '10px', border: '2px solid',
                      borderColor: caldo === c ? 'var(--ocean)' : 'var(--border)',
                      background: caldo === c ? 'var(--ocean)' : 'white',
                      color: caldo === c ? 'white' : '#374151',
                      fontWeight: '600', fontSize: '0.9rem', cursor: 'pointer',
                      fontFamily: 'inherit', transition: 'all 0.15s',
                    }}>
                    {c === 'Pescado' ? '🐟 Pescado' : '🍲 Otro'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Principio (ejecutivo de carne) */}
          {config?.principios && (
            <div>
              <label className="form-label">Principio</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
                {config.principios.map(p => (
                  <button key={p} type="button" onClick={() => setPrincipio(p)}
                    style={{
                      padding: '12px', borderRadius: '10px', border: '2px solid',
                      borderColor: principio === p ? 'var(--ocean)' : 'var(--border)',
                      background: principio === p ? 'var(--ocean)' : 'white',
                      color: principio === p ? 'white' : '#374151',
                      fontWeight: '600', fontSize: '0.9rem', cursor: 'pointer',
                      fontFamily: 'inherit', transition: 'all 0.15s',
                    }}>
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Preparación */}
          {config?.preparacion && (
            <div>
              <label className="form-label">Preparación</label>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {config.preparacion.map(p => (
                  <button key={p} type="button" onClick={() => setPrep(p)}
                    style={{
                      flex: 1, minWidth: '80px', padding: '10px', borderRadius: '10px', border: '2px solid',
                      borderColor: prep === p ? 'var(--ocean)' : 'var(--border)',
                      background: prep === p ? 'var(--ocean)' : 'white',
                      color: prep === p ? 'white' : '#374151',
                      fontWeight: '600', fontSize: '0.85rem', cursor: 'pointer',
                      fontFamily: 'inherit', transition: 'all 0.15s',
                    }}>
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Arroz */}
          {conArroz && (
            <div>
              <label className="form-label">Tipo de Arroz</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                {TIPOS_ARROZ.map(t => (
                  <button key={t.id} type="button" onClick={() => setArroz(t.id)}
                    style={{
                      flex: 1, padding: '10px', borderRadius: '10px', border: '2px solid',
                      borderColor: arroz === t.id ? 'var(--ocean)' : 'var(--border)',
                      background: arroz === t.id ? 'var(--ocean)' : 'white',
                      color: arroz === t.id ? 'white' : '#374151',
                      fontFamily: 'inherit', transition: 'all 0.15s', cursor: 'pointer',
                      textAlign: 'center',
                    }}>
                    <div style={{ fontWeight: '800', fontSize: '1rem' }}>{t.id}</div>
                    <div style={{ fontSize: '0.72rem', marginTop: '2px', opacity: arroz === t.id ? 0.9 : 0.6 }}>{t.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary" onClick={confirmar} disabled={!listo}>
            ➕ Agregar al pedido
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Modal pedidos activos (editar / cambiar mesa) ────────────────────────────
const ESTADOS_LABEL = {
  pendiente: '⏳ Pendiente',
  en_preparacion: '🔥 En preparación',
  listo: '✅ Listo',
  entregado: '🏁 Entregado',
  cancelado: '🚫 Cancelado',
};

function PedidoActivoCard({ pedido, onEditar, onCambiarMesa }) {
  const [editandoMesa, setEditandoMesa] = useState(false);
  const [nuevaMesa, setNuevaMesa] = useState(String(pedido.mesa));

  function confirmarMesa() {
    const n = parseInt(nuevaMesa, 10);
    if (!n || n < 1) return;
    onCambiarMesa(pedido, n);
    setEditandoMesa(false);
  }

  return (
    <div style={{ background: 'white', borderRadius: '12px', border: '1px solid var(--border)', padding: '12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
        <div>
          <strong style={{ fontSize: '1rem', color: 'var(--ocean-dark)' }}>Mesa {pedido.mesa}</strong>
          <span style={{ fontSize: '0.78rem', color: 'var(--gray)', marginLeft: '8px' }}>👤 {pedido.mesero}</span>
        </div>
        <span style={{
          fontSize: '0.72rem', fontWeight: '600', padding: '2px 8px', borderRadius: '12px',
          background: pedido.estado === 'pendiente' ? '#fef3c7' : '#dbeafe',
          color: '#374151',
        }}>
          {ESTADOS_LABEL[pedido.estado] || pedido.estado}
        </span>
      </div>

      <div style={{ fontSize: '0.78rem', color: 'var(--gray)', margin: '6px 0' }}>
        {pedido.items.map((it, i) => (
          <div key={i}>
            {it.cantidad}× {it.nombre}
            {it.notas && <span style={{ color: 'var(--sand)', fontStyle: 'italic' }}> · {it.notas}</span>}
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
        <strong style={{ color: 'var(--ocean)' }}>{formatPrice(pedido.total)}</strong>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button type="button" className="btn btn-secondary btn-sm"
            onClick={() => setEditandoMesa(v => !v)}>
            🔄 Mesa
          </button>
          <button type="button" className="btn btn-primary btn-sm"
            onClick={() => onEditar(pedido)}>
            ✏️ Editar
          </button>
        </div>
      </div>

      {editandoMesa && (
        <div style={{ display: 'flex', gap: '6px', marginTop: '8px', alignItems: 'center' }}>
          <input className="form-control" type="number" min="1" max="50" placeholder="Nueva mesa"
            value={nuevaMesa} onChange={e => setNuevaMesa(e.target.value)}
            style={{ width: '110px' }} autoFocus />
          <button type="button" className="btn btn-primary btn-sm" onClick={confirmarMesa}>✅</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditandoMesa(false)}>Cancelar</button>
        </div>
      )}
    </div>
  );
}

function ModalPedidosActivos({ pedidos, cargando, onEditar, onCambiarMesa, onClose }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '560px' }}>
        <div className="modal-header">
          <span>📋 Pedidos activos</span>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '70vh', overflowY: 'auto' }}>
          {cargando ? (
            <div className="spinner"><div className="spin" /><p>Cargando pedidos...</p></div>
          ) : pedidos.length === 0 ? (
            <p style={{ textAlign: 'center', color: 'var(--gray)', padding: '20px' }}>No hay pedidos activos</p>
          ) : pedidos.map(p => (
            <PedidoActivoCard key={p.id} pedido={p} onEditar={onEditar} onCambiarMesa={onCambiarMesa} />
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────
export default function TomaPedido() {
  const [menu, setMenu] = useState([]);
  const [categoriaActiva, setCategoriaActiva] = useState('Todas');
  const [carrito, setCarrito] = useState([]);
  const [mesa, setMesa] = useState('');
  const [mesero, setMesero] = useState(() => localStorage.getItem('mesero_activo') || '');
  const [meseros] = useState(getMeseros);
  const [loading, setLoading] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [personalizar, setPersonalizar] = useState(null); // { item, config, conArroz, nombreCorto }
  const [modalPedidos, setModalPedidos] = useState(false);
  const [pedidosActivos, setPedidosActivos] = useState([]);
  const [cargandoPedidos, setCargandoPedidos] = useState(false);
  const [editando, setEditando] = useState(null); // pedido en edición (o null = pedido nuevo)
  const { toasts, addToast } = useToast();

  useEffect(() => {
    getMenu().then(data => { setMenu(data); setLoading(false); });
  }, []);

  function handleMesero(nombre) {
    setMesero(nombre);
    localStorage.setItem('mesero_activo', nombre);
  }

  // Abre el modal de pedidos activos
  async function abrirPedidosActivos() {
    setModalPedidos(true);
    setCargandoPedidos(true);
    try {
      const data = await getPedidosActivos();
      setPedidosActivos(data);
    } catch {
      addToast('Error al cargar pedidos activos', 'error');
      setModalPedidos(false);
    }
    setCargandoPedidos(false);
  }

  // Carga un pedido en el carrito para editarlo
  function editarPedido(pedido) {
    setEditando(pedido);
    setMesa(String(pedido.mesa));
    if (pedido.mesero) handleMesero(pedido.mesero);
    setCarrito(pedido.items.map((i, idx) => ({
      menu_id: i.menu_id,
      carrito_key: `edit${idx}__${i.menu_id}`,
      nombre: i.nombre,
      precio: i.precio,
      cantidad: i.cantidad,
      notas: i.notas || '',
    })));
    setModalPedidos(false);
    if (window.innerWidth < 768) setDrawerOpen(true); // en móvil muestra el carrito
  }

  // Cancela la edición y vuelve a pedido nuevo
  function cancelarEdicion() {
    setEditando(null);
    setCarrito([]);
  }

  // Cambia solo la mesa de un pedido activo
  async function cambiarMesaPedido(pedido, nuevaMesa) {
    try {
      await updatePedido(pedido.id, {
        mesa: nuevaMesa,
        mesero: pedido.mesero,
        items: pedido.items.map(i => ({
          menu_id: i.menu_id, nombre: i.nombre, precio: i.precio, cantidad: i.cantidad, notas: i.notas || '',
        })),
      });
      addToast(`✅ Pedido pasado a Mesa ${nuevaMesa}`, 'success');
      setPedidosActivos(prev => prev.map(p => p.id === pedido.id ? { ...p, mesa: nuevaMesa } : p));
    } catch {
      addToast('Error al cambiar la mesa', 'error');
    }
  }

  const categorias = ['Todas', ...CATEGORIAS_ORDER.filter(c => menu.some(m => m.categoria === c))];

  const menuFiltrado = categoriaActiva === 'Todas'
    ? menu
    : menu.filter(m => m.categoria === categoriaActiva);

  const porCategoria = {};
  menuFiltrado.forEach(item => {
    if (!porCategoria[item.categoria]) porCategoria[item.categoria] = [];
    porCategoria[item.categoria].push(item);
  });

  const porCategoriaOrdenado = CATEGORIAS_ORDER
    .filter(cat => porCategoria[cat])
    .map(cat => [cat, porCategoria[cat]]);

  // Click en una card del menú
  function handleCardClick(item) {
    const cfgEjec = EJECUTIVO_OPCIONES[item.nombre];
    const cfgBand = BANDEJA_OPCIONES[item.nombre];
    const esSoloArroz = SOLO_ARROZ.has(item.nombre);

    if (cfgEjec) {
      setPersonalizar({ item, config: cfgEjec, conArroz: true, soloArroz: false,
        nombreCorto: item.nombre.includes('Mojarra') ? 'Ejecutivo Pescado' : 'Ejecutivo Carne' });
    } else if (cfgBand) {
      setPersonalizar({ item, config: cfgBand, conArroz: true, soloArroz: false,
        nombreCorto: 'Pescado en Salsa' });
    } else if (esSoloArroz) {
      setPersonalizar({ item, config: null, conArroz: true, soloArroz: true,
        nombreCorto: item.nombre });
    } else {
      agregarAlCarrito(item);
    }
  }

  // Agregar ítem normal
  function agregarAlCarrito(item) {
    setCarrito(prev => {
      const idx = prev.findIndex(c => carritoKey(c) === String(item.id));
      if (idx >= 0) {
        const nuevo = [...prev];
        nuevo[idx] = { ...nuevo[idx], cantidad: nuevo[idx].cantidad + 1 };
        return nuevo;
      }
      return [...prev, {
        menu_id: item.id,
        carrito_key: String(item.id),
        nombre: item.nombre,
        precio: item.precio,
        cantidad: 1,
        notas: '',
      }];
    });
  }

  // Agregar ítem personalizado (ejecutivo o bandeja con selección)
  function agregarPersonalizado(item, detalle, nombreCorto) {
    const key = `${item.id}__${detalle}`;
    setCarrito(prev => {
      const idx = prev.findIndex(c => carritoKey(c) === key);
      if (idx >= 0) {
        const nuevo = [...prev];
        nuevo[idx] = { ...nuevo[idx], cantidad: nuevo[idx].cantidad + 1 };
        return nuevo;
      }
      return [...prev, {
        menu_id: item.id,
        carrito_key: key,
        nombre: nombreCorto || item.nombre,
        precio: item.precio,
        cantidad: 1,
        notas: detalle,
      }];
    });
  }

  function cambiarCantidad(key, delta) {
    setCarrito(prev =>
      prev.map(c => carritoKey(c) === key ? { ...c, cantidad: c.cantidad + delta } : c)
        .filter(c => c.cantidad > 0)
    );
  }

  function abrirNota(item) {
    setNota(item.notas || '');
    setNotaModal(item);
  }

  function guardarNota() {
    setCarrito(prev => prev.map(c => carritoKey(c) === carritoKey(notaModal) ? { ...c, notas: nota } : c));
    setNotaModal(null);
  }

  const [swipedKey, setSwipedKey] = useState(null);

  function handleTouchStart(e, key) {
    e._swipeStartX = e.touches[0].clientX;
    e._swipeKey = key;
  }

  function handleTouchEnd(e, key) {
    const dx = e.changedTouches[0].clientX - (e._swipeStartX ?? e.changedTouches[0].clientX);
    if (dx < -50) setSwipedKey(key);       // deslizó a la izquierda
    else if (dx > 10) setSwipedKey(null);  // deslizó a la derecha → cierra
  }

  // Cierra el swipe si toca otro ítem
  function handleItemClick(key) {
    if (swipedKey === key) { setSwipedKey(null); return true; }
    if (swipedKey) { setSwipedKey(null); return true; }
    return false;
  }

  const total     = carrito.reduce((s, c) => s + c.precio * c.cantidad, 0);
  const cantItems = carrito.reduce((s, c) => s + c.cantidad, 0);

  async function enviarPedido() {
    if (!mesa) { addToast('Ingresa el número de mesa', 'error'); return; }
    if (!mesero) { addToast('Selecciona el mesero', 'error'); return; }
    if (carrito.length === 0) { addToast('El carrito está vacío', 'error'); return; }

    setEnviando(true);
    try {
      // Combinar notas de personalización con nota libre del mesero
      const itemsConNota = carrito.map(c => ({
        ...c,
        notas: [c.notas, c._nota].filter(Boolean).join(' · '),
      }));
      if (editando) {
        await updatePedido(editando.id, { mesa: parseInt(mesa), mesero, items: itemsConNota });
        addToast(`✅ Pedido de Mesa ${mesa} actualizado!`, 'success');
      } else {
        await createPedido({ mesa: parseInt(mesa), mesero, items: itemsConNota });
        addToast(`✅ Pedido Mesa ${mesa} enviado a cocina!`, 'success');
      }
      setCarrito([]);
      setMesa('');
      setEditando(null);
    } catch (e) {
      addToast('Error al enviar pedido', 'error');
    }
    setEnviando(false);
  }

  if (loading) return (
    <>
      <PageHeader icon="📋" title="Tomar Pedido" subtitle="Rincóncito de la Costeña" />
      <div className="spinner"><div className="spin"/><p>Cargando menú...</p></div>
    </>
  );

  // ─── JSX del carrito (reutilizado en desktop y drawer) ───────────────────
  function renderCarrito(onEnviar) {
    return (
      <>
        {editando && (
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            background: '#fef3c7', borderRadius: '10px', padding: '8px 12px',
            fontSize: '0.85rem', color: '#92400e', fontWeight: '600',
          }}>
            <span>✏️ Editando pedido de Mesa {editando.mesa}</span>
            <button type="button" className="btn btn-secondary btn-sm"
              onClick={() => { cancelarEdicion(); setMesa(''); }}>
              Nueva
            </button>
          </div>
        )}

        <div className="carrito-form">
          <div>
            <label className="form-label">🍽️ Mesa N°</label>
            <input className="form-control" type="number" min="1" max="50"
              placeholder="Ej: 5" value={mesa} onChange={e => setMesa(e.target.value)} />
          </div>
          <div>
            <label className="form-label">👤 Mesero</label>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {meseros.map(nombre => (
                <button key={nombre} type="button" onClick={() => handleMesero(nombre)}
                  style={{
                    padding: '8px 14px', borderRadius: '20px', border: '2px solid',
                    borderColor: mesero === nombre ? 'var(--ocean)' : 'var(--border)',
                    background: mesero === nombre ? 'var(--ocean)' : 'white',
                    color: mesero === nombre ? 'white' : '#374151',
                    fontWeight: '600', fontSize: '0.82rem', cursor: 'pointer',
                    fontFamily: 'inherit', transition: 'all 0.15s',
                  }}>
                  {nombre}
                </button>
              ))}
            </div>
            {mesero && (
              <div style={{ fontSize: '0.78rem', color: 'var(--ocean)', marginTop: '6px', fontWeight: '500' }}>
                ✓ Atendiendo: {mesero}
              </div>
            )}
          </div>
        </div>

        <div className="carrito-items">
          {carrito.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '30px', color: 'var(--gray)' }}>
              <div style={{ fontSize: '2rem' }}>🍽️</div>
              <p style={{ fontSize: '0.85rem', marginTop: '8px' }}>Selecciona platos del menú</p>
            </div>
          ) : carrito.map(item => {
            const key = carritoKey(item);
            const swiped = swipedKey === key;
            return (
              <div key={key} className="carrito-item-outer">
                {/* Fondo rojo que aparece al deslizar */}
                <div className="carrito-swipe-bg">
                  <button className="carrito-swipe-del"
                    onClick={() => { cambiarCantidad(key, -item.cantidad); setSwipedKey(null); }}>
                    🗑️
                  </button>
                </div>
                {/* Contenido del ítem, se desplaza con el swipe */}
                <div
                  className={`carrito-item-wrap${swiped ? ' swiped' : ''}`}
                  onTouchStart={e => { e.currentTarget._startX = e.touches[0].clientX; }}
                  onTouchEnd={e => {
                    const dx = e.changedTouches[0].clientX - (e.currentTarget._startX ?? 0);
                    if (dx < -50) setSwipedKey(key);
                    else if (dx > 10) setSwipedKey(null);
                  }}
                  onClick={() => { if (swiped) setSwipedKey(null); }}
                >
                  <div className="carrito-item">
                    <div className="carrito-item-nombre">
                      {item.nombre}
                      {item.notas && item.carrito_key?.includes('__') && (
                        <div style={{ fontSize: '0.72rem', color: 'var(--sand)', fontStyle: 'italic' }}>
                          {item.notas}
                        </div>
                      )}
                    </div>
                    <div className="qty-control">
                      <button className="qty-btn" onClick={e => { e.stopPropagation(); cambiarCantidad(key, -1); }}>−</button>
                      <span className="qty-num">{item.cantidad}</span>
                      <button className="qty-btn" onClick={e => { e.stopPropagation(); cambiarCantidad(key, 1); }}>+</button>
                    </div>
                    <div className="carrito-item-precio">{formatPrice(item.precio * item.cantidad)}</div>
                  </div>
                  <input
                    className="carrito-nota-inline"
                    type="text"
                    placeholder="nota (ej: sin sopa, extra patacón...)"
                    value={item._nota || ''}
                    onClick={e => e.stopPropagation()}
                    onChange={e => {
                      const val = e.target.value;
                      setCarrito(prev => prev.map(c =>
                        carritoKey(c) === key ? { ...c, _nota: val } : c
                      ));
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {carrito.length > 0 && (
          <div className="carrito-total">
            <span>Total</span>
            <span style={{ color: 'var(--ocean)' }}>{formatPrice(total)}</span>
          </div>
        )}

        <div className="carrito-actions">
          <button className="btn btn-secondary btn-sm" onClick={() => setCarrito([])} disabled={carrito.length === 0}>
            🗑️ Limpiar
          </button>
          <button className="btn btn-primary w-full" onClick={onEnviar} disabled={enviando || carrito.length === 0}>
            {enviando ? '⏳ Enviando...' : editando ? '💾 Actualizar Pedido' : '🚀 Enviar a Cocina'}
          </button>
        </div>
      </>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <PageHeader icon="📋" title="Tomar Pedido" subtitle={mesero ? `Rincóncito — ${mesero}` : 'Rincóncito de la Costeña'} />
      <div className="page">
        <div className="pedido-layout">

          {/* ─── MENÚ ─── */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={abrirPedidosActivos}>
                📋 Pedidos activos
              </button>
            </div>
            <div className="menu-categorias">
              {categorias.map(cat => (
                <button key={cat} className={`cat-btn ${categoriaActiva === cat ? 'active' : ''}`}
                  onClick={() => setCategoriaActiva(cat)}>
                  {cat}
                </button>
              ))}
            </div>

            {porCategoriaOrdenado.map(([cat, items]) => (
              <div key={cat} className="mb-12">
                <h3 style={{ color: 'var(--ocean-dark)', marginBottom: '8px', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '4px', height: '16px', background: 'var(--ocean)', display: 'inline-block', borderRadius: '2px' }}/>
                  {cat}
                </h3>
                <div className="menu-grid">
                  {items.map(item => {
                    const esEjecutivo = item.categoria === 'Ejecutivo' && EJECUTIVO_OPCIONES[item.nombre];
                    const esBandeja   = BANDEJA_OPCIONES[item.nombre];
                    const esSoloArroz = SOLO_ARROZ.has(item.nombre);
                    const esPersonalizable = esEjecutivo || esBandeja || esSoloArroz;
                    const enCarrito = esPersonalizable
                      ? carrito.filter(c => c.menu_id === item.id).reduce((s, c) => s + c.cantidad, 0)
                      : carrito.find(c => carritoKey(c) === String(item.id))?.cantidad || 0;

                    const nombreMostrado = esEjecutivo
                      ? (item.nombre.includes('Mojarra') ? '🐟 Pescado' : '🥩 Carne')
                      : esBandeja
                        ? '🐟 Pescado en Salsa'
                        : item.nombre;

                    return (
                      <div key={item.id} className="menu-item-card"
                        onClick={() => handleCardClick(item)}
                        style={{ borderColor: enCarrito ? 'var(--ocean)' : '', position: 'relative' }}>
                        {esPersonalizable && (
                          <div style={{ fontSize: '0.65rem', background: '#fef3c7', color: '#92400e', borderRadius: '4px', padding: '1px 6px', marginBottom: '4px', fontWeight: '600', display: 'inline-block' }}>
                            Personalizable
                          </div>
                        )}
                        <div className="menu-item-cat">{item.categoria}</div>
                        <div className="menu-item-nombre">{nombreMostrado}</div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
                          <div className="menu-item-precio">{formatPrice(item.precio)}</div>
                          {enCarrito > 0 && (
                            <span style={{
                              background: 'var(--ocean)', color: 'white', borderRadius: '20px',
                              padding: '2px 8px', fontSize: '0.72rem', fontWeight: '700'
                            }}>×{enCarrito}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* ─── CARRITO desktop ─── */}
          <div className="carrito carrito-desktop">
            <div className="carrito-header">
              <span>🛒 Pedido Actual</span>
              {cantItems > 0 && (
                <span style={{ background: 'rgba(255,255,255,0.25)', borderRadius: '20px', padding: '2px 10px', fontSize: '0.85rem' }}>
                  {cantItems} ítem{cantItems !== 1 ? 's' : ''}
                </span>
              )}
            </div>
            {renderCarrito(enviarPedido)}
          </div>
        </div>
      </div>

      {/* ─── FAB móvil ─── */}
      <button className="carrito-fab" onClick={() => setDrawerOpen(true)}>
        🛒
        {cantItems > 0 && <span className="carrito-fab-badge">{cantItems}</span>}
        <span style={{ marginLeft: '6px', fontSize: '0.85rem' }}>
          {cantItems > 0 ? formatPrice(total) : 'Ver pedido'}
        </span>
      </button>

      {/* ─── Drawer móvil ─── */}
      {drawerOpen && (
        <div className="drawer-overlay" onClick={() => setDrawerOpen(false)}>
          <div className="drawer" onClick={e => e.stopPropagation()}>
            <div className="carrito-header" style={{ borderRadius: '20px 20px 0 0' }}>
              <span>🛒 Pedido Actual</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                {cantItems > 0 && (
                  <span style={{ background: 'rgba(255,255,255,0.25)', borderRadius: '20px', padding: '2px 10px', fontSize: '0.85rem' }}>
                    {cantItems} ítem{cantItems !== 1 ? 's' : ''}
                  </span>
                )}
                <button onClick={() => setDrawerOpen(false)}
                  style={{ background: 'rgba(255,255,255,0.2)', border: 'none', color: 'white', borderRadius: '50%', width: '30px', height: '30px', cursor: 'pointer', fontSize: '1.1rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  ×
                </button>
              </div>
            </div>
            <div style={{ overflowY: 'auto', flex: 1 }}>
              {renderCarrito(() => { enviarPedido(); setDrawerOpen(false); })}
            </div>
          </div>
        </div>
      )}

      {/* ─── Modal pedidos activos ─── */}
      {modalPedidos && (
        <ModalPedidosActivos
          pedidos={pedidosActivos}
          cargando={cargandoPedidos}
          onEditar={editarPedido}
          onCambiarMesa={cambiarMesaPedido}
          onClose={() => setModalPedidos(false)}
        />
      )}

      {/* ─── Modal personalizar ─── */}
      {personalizar && (
        <ModalPersonalizar
          item={personalizar.item}
          config={personalizar.config}
          conArroz={personalizar.conArroz}
          soloArroz={personalizar.soloArroz}
          onAgregar={(item, detalle) => agregarPersonalizado(item, detalle, personalizar.nombreCorto)}
          onClose={() => setPersonalizar(null)}
        />
      )}

      <ToastContainer toasts={toasts} />
      <InstallPWA appName="Mesero" color="#0077b6" />
    </div>
  );
}
