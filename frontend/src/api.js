import { supabase } from './supabase';
import { v4 as uuidv4 } from 'uuid';

// ─── helpers ────────────────────────────────────────────────────────────────
function check(error, msg) {
  if (error) { console.error(msg, error.message); throw new Error(error.message); }
}

// Enriquece pedidos con sus items en una sola query
async function conItems(pedidos) {
  if (!pedidos?.length) return [];
  const ids = pedidos.map(p => p.id);
  const { data: items, error } = await supabase
    .from('pedido_items')
    .select('*')
    .in('pedido_id', ids);
  check(error, 'conItems');
  const mapa = {};
  (items || []).forEach(i => {
    if (!mapa[i.pedido_id]) mapa[i.pedido_id] = [];
    mapa[i.pedido_id].push(i);
  });
  return pedidos.map(p => ({ ...p, items: mapa[p.id] || [] }));
}

// ─── MENÚ ────────────────────────────────────────────────────────────────────
export async function getMenu() {
  const { data, error } = await supabase
    .from('menu')
    .select('*')
    .eq('activo', true)
    .order('categoria')
    .order('nombre');
  check(error, 'getMenu');
  return data;
}

export async function createMenuItem({ nombre, categoria, precio }) {
  const { data, error } = await supabase
    .from('menu')
    .insert({ nombre, categoria, precio, activo: true })
    .select().single();
  check(error, 'createMenuItem');
  return data;
}

export async function updateMenuItem(id, { nombre, categoria, precio, activo }) {
  const { data, error } = await supabase
    .from('menu')
    .update({ nombre, categoria, precio, activo: activo !== undefined ? activo : true })
    .eq('id', id)
    .select().single();
  check(error, 'updateMenuItem');
  return data;
}

export async function deleteMenuItem(id) {
  const { error } = await supabase
    .from('menu')
    .update({ activo: false })
    .eq('id', id);
  check(error, 'deleteMenuItem');
  return { ok: true };
}

// ─── PEDIDOS ─────────────────────────────────────────────────────────────────
export async function getPedidos({ pagina = 0, porPagina = 60 } = {}) {
  const { data, error } = await supabase
    .from('pedidos')
    .select('*')
    .order('created_at', { ascending: false })
    .range(pagina * porPagina, (pagina + 1) * porPagina - 1);
  check(error, 'getPedidos');
  return conItems(data);
}

export async function getPedidosActivos() {
  const { data, error } = await supabase
    .from('pedidos')
    .select('*')
    .neq('estado', 'entregado')
    .neq('estado', 'cancelado')
    .order('created_at', { ascending: true });
  check(error, 'getPedidosActivos');
  return conItems(data);
}

export async function createPedido({ mesa, mesero, items }) {
  const id    = uuidv4();
  const now   = new Date().toISOString();
  const total = items.reduce((s, i) => s + i.precio * i.cantidad, 0);

  const { error: e1 } = await supabase
    .from('pedidos')
    .insert({ id, mesa, mesero, estado: 'pendiente', total, created_at: now, updated_at: now });
  check(e1, 'createPedido:insert');

  const rows = items.map(i => ({
    pedido_id: id,
    menu_id:   i.menu_id,
    nombre:    i.nombre,
    precio:    i.precio,
    cantidad:  i.cantidad,
    notas:     i.notas || '',
  }));
  const { error: e2 } = await supabase.from('pedido_items').insert(rows);
  check(e2, 'createPedido:items');

  const { data: itemsGuardados } = await supabase
    .from('pedido_items').select('*').eq('pedido_id', id);

  return { id, mesa, mesero, estado: 'pendiente', total, created_at: now, updated_at: now, items: itemsGuardados || [] };
}

export async function updatePedido(id, { mesa, mesero, items }) {
  const now   = new Date().toISOString();
  const total = items.reduce((s, i) => s + i.precio * i.cantidad, 0);

  const { error: e1 } = await supabase
    .from('pedidos')
    .update({ mesa, mesero, total, updated_at: now })
    .eq('id', id);
  check(e1, 'updatePedido:pedido');

  // Reemplaza los items del pedido
  const { error: e2 } = await supabase.from('pedido_items').delete().eq('pedido_id', id);
  check(e2, 'updatePedido:delete');

  const rows = items.map(i => ({
    pedido_id: id,
    menu_id:   i.menu_id,
    nombre:    i.nombre,
    precio:    i.precio,
    cantidad:  i.cantidad,
    notas:     i.notas || '',
  }));
  if (rows.length > 0) {
    const { error: e3 } = await supabase.from('pedido_items').insert(rows);
    check(e3, 'updatePedido:items');
  }

  const { data: itemsGuardados } = await supabase
    .from('pedido_items').select('*').eq('pedido_id', id);

  return { id, mesa, mesero, total, created_at: now, updated_at: now, items: itemsGuardados || [] };
}

export async function updateEstado(id, estado) {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('pedidos')
    .update({ estado, updated_at: now })
    .eq('id', id)
    .select().single();
  check(error, 'updateEstado');
  const { data: items } = await supabase.from('pedido_items').select('*').eq('pedido_id', id);
  return { ...data, items: items || [] };
}

export async function cancelarPedido(id) {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('pedidos')
    .update({ estado: 'cancelado', updated_at: now })
    .eq('id', id);
  check(error, 'cancelarPedido');
  return { ok: true };
}

// ─── GASTOS ──────────────────────────────────────────────────────────────────
export async function getGastos({ mes } = {}) {
  let q = supabase.from('gastos').select('*').order('fecha', { ascending: false }).order('id', { ascending: false });
  if (mes) {
    // mes = "2026-12"
    const [anio, numMes] = mes.split('-').map(Number);
    const inicio = `${anio}-${String(numMes).padStart(2, '0')}-01`;
    const finDate = new Date(anio, numMes, 0); // último día del mes
    const fin = `${anio}-${String(numMes).padStart(2, '0')}-${String(finDate.getDate()).padStart(2, '0')}`;
    q = q.gte('fecha', inicio).lte('fecha', fin);
  }
  const { data, error } = await q;
  check(error, 'getGastos');
  return data || [];
}

export async function createGasto({ descripcion, monto, categoria, fecha }) {
  const { data, error } = await supabase
    .from('gastos')
    .insert({ descripcion, monto, categoria, fecha })
    .select().single();
  check(error, 'createGasto');
  return data;
}

export async function deleteGasto(id) {
  const { error } = await supabase.from('gastos').delete().eq('id', id);
  check(error, 'deleteGasto');
  return { ok: true };
}

// ─── HISTORIAL POR DÍA / MES ─────────────────────────────────────────────────
// Devuelve todos los pedidos (no cancelados) de un mes dado, agrupados por día.
// mes: "2026-12" (YYYY-MM)
export async function getResumenMes(mes) {
  // Construye rango UTC cubriendo todo el mes en hora Colombia (UTC-5)
  const [anio, numMes] = mes.split('-').map(Number);
  // Inicio: primer día del mes 00:00 col = 05:00 UTC
  const inicio = new Date(Date.UTC(anio, numMes - 1, 1, 5, 0, 0)).toISOString();
  // Fin: primer día del mes siguiente 05:00 UTC (cubre hasta medianoche Colombia)
  const finDate = new Date(Date.UTC(anio, numMes, 1, 4, 59, 59, 999));
  const fin = finDate.toISOString();

  const { data: pedidos, error } = await supabase
    .from('pedidos')
    .select('id, mesa, mesero, estado, total, created_at')
    .gte('created_at', inicio)
    .lte('created_at', fin)
    .neq('estado', 'cancelado')
    .order('created_at', { ascending: true });
  check(error, 'getResumenMes:pedidos');

  if (!pedidos?.length) return { mes, dias: [], totales: { pedidos: 0, ventas: 0 } };

  // Cargar items solo de los pedidos entregados para top platos
  const entregados = pedidos.filter(p => p.estado === 'entregado');
  let itemsEntregados = [];
  if (entregados.length > 0) {
    const { data: items } = await supabase
      .from('pedido_items').select('pedido_id, nombre, precio, cantidad')
      .in('pedido_id', entregados.map(p => p.id));
    itemsEntregados = items || [];
  }

  // Agrupar por día (hora Colombia = UTC - 5h)
  const diasMap = {};
  pedidos.forEach(p => {
    const colDate = new Date(new Date(p.created_at).getTime() - 5 * 60 * 60 * 1000);
    const dia = colDate.toISOString().slice(0, 10);
    if (!diasMap[dia]) diasMap[dia] = { fecha: dia, pedidos: 0, ventas: 0, gaseosas: 0, pedidosList: [] };
    diasMap[dia].pedidos++;
    diasMap[dia].ventas += Number(p.total);
    diasMap[dia].pedidosList.push(p);
  });

  // Contar gaseosas por día
  const pedidoGaseosasIds = new Set(itemsEntregados.filter(i => i.nombre === 'Gaseosa').map(i => i.pedido_id));
  itemsEntregados.filter(i => i.nombre === 'Gaseosa').forEach(i => {
    const p = pedidos.find(p => p.id === i.pedido_id);
    if (p) {
      const colDate = new Date(new Date(p.created_at).getTime() - 5 * 60 * 60 * 1000);
      const dia = colDate.toISOString().slice(0, 10);
      if (diasMap[dia]) diasMap[dia].gaseosas += i.cantidad;
    }
  });

  const dias = Object.values(diasMap).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const totales = {
    pedidos: dias.reduce((s, d) => s + d.pedidos, 0),
    ventas:  dias.reduce((s, d) => s + d.ventas, 0),
    gaseosas: dias.reduce((s, d) => s + d.gaseosas, 0),
  };

  return { mes, dias, totales };
}

// ─── GASEOSAS VENDIDAS ───────────────────────────────────────────────────────
// Devuelve cuántas gaseosas se vendieron hoy (con detalle) y el total histórico
export async function getGaseosasVendidas() {
  // Rango de "hoy" en hora local de Colombia
  const ahora  = new Date();
  const offset = ahora.getTimezoneOffset();
  const local = new Date(ahora.getTime() - offset * 60 * 1000);
  const hoy   = local.toISOString().slice(0, 10);
  const offsetMs = offset * 60 * 1000;
  const inicio = new Date(new Date(`${hoy}T00:00:00.000`).getTime() + offsetMs).toISOString();
  const fin    = new Date(new Date(`${hoy}T23:59:59.999`).getTime() + offsetMs).toISOString();

  // Pedidos de hoy (no cancelados)
  const { data: pedidosHoy, error: e1 } = await supabase
    .from('pedidos').select('id, mesa, mesero, estado, created_at')
    .gte('created_at', inicio).lte('created_at', fin)
    .neq('estado', 'cancelado');
  check(e1, 'gaseosas:pedidos');

  const idsHoy = (pedidosHoy || []).map(p => p.id);

  let hoy_detalle = [];
  if (idsHoy.length > 0) {
    const { data: itemsHoy, error: e2 } = await supabase
      .from('pedido_items').select('pedido_id, cantidad, precio')
      .in('pedido_id', idsHoy)
      .eq('nombre', 'Gaseosa');
    check(e2, 'gaseosas:itemsHoy');
    const pedidosMap = {};
    (pedidosHoy || []).forEach(p => { pedidosMap[p.id] = p; });
    hoy_detalle = (itemsHoy || []).map(i => ({
      mesa: pedidosMap[i.pedido_id]?.mesa,
      mesero: pedidosMap[i.pedido_id]?.mesero,
      hora: pedidosMap[i.pedido_id]?.created_at,
      cantidad: i.cantidad,
      valor: i.cantidad * i.precio,
    }));
  }

  // Total histórico (todas las gaseosas vendidas)
  const { data: itemsTodas, error: e3 } = await supabase
    .from('pedido_items').select('cantidad, precio')
    .eq('nombre', 'Gaseosa');
  check(e3, 'gaseosas:total');

  const total_historico  = (itemsTodas || []).reduce((s, i) => s + i.cantidad, 0);
  const valor_historico = (itemsTodas || []).reduce((s, i) => s + i.cantidad * i.precio, 0);

  return {
    hoy: {
      cantidad: hoy_detalle.reduce((s, d) => s + d.cantidad, 0),
      valor:    hoy_detalle.reduce((s, d) => s + d.valor, 0),
      detalle:  hoy_detalle,
    },
    total: { cantidad: total_historico, valor: valor_historico },
  };
}

// ─── DASHBOARD ───────────────────────────────────────────────────────────────
export async function getDashboard() {
  // Usamos la fecha local del dispositivo para no perder pedidos
  // de las últimas horas del día por diferencia de zona horaria UTC vs Colombia (UTC-5)
  const ahora  = new Date();
  const offset = ahora.getTimezoneOffset(); // minutos detrás de UTC (positivo = atrás)
  const local  = new Date(ahora.getTime() - offset * 60 * 1000);
  const hoy    = local.toISOString().slice(0, 10); // 'YYYY-MM-DD' en hora local

  // Construimos inicio/fin en UTC ajustando el offset
  const offsetMs = offset * 60 * 1000;
  const inicio   = new Date(new Date(`${hoy}T00:00:00.000`).getTime() + offsetMs).toISOString();
  const fin      = new Date(new Date(`${hoy}T23:59:59.999`).getTime() + offsetMs).toISOString();

  const { data: pedidosHoy, error: e1 } = await supabase
    .from('pedidos').select('*')
    .gte('created_at', inicio).lte('created_at', fin)
    .order('created_at', { ascending: false });
  check(e1, 'dashboard:pedidos');

  const entregados    = pedidosHoy.filter(p => p.estado === 'entregado');
  const ventas_totales = entregados.reduce((s, p) => s + Number(p.total), 0);
  const total_pedidos  = pedidosHoy.length;

  // Por estado
  const estadoMap = {};
  pedidosHoy.forEach(p => { estadoMap[p.estado] = (estadoMap[p.estado] || 0) + 1; });
  const por_estado = Object.entries(estadoMap).map(([estado, cantidad]) => ({ estado, cantidad }));

  // Top platos
  let top_platos = [];
  if (entregados.length > 0) {
    const { data: itemsE } = await supabase
      .from('pedido_items').select('nombre, precio, cantidad')
      .in('pedido_id', entregados.map(p => p.id));
    const pmap = {};
    (itemsE || []).forEach(i => {
      if (!pmap[i.nombre]) pmap[i.nombre] = { nombre: i.nombre, total_vendido: 0, ingresos: 0 };
      pmap[i.nombre].total_vendido += i.cantidad;
      pmap[i.nombre].ingresos     += i.cantidad * i.precio;
    });
    top_platos = Object.values(pmap).sort((a, b) => b.total_vendido - a.total_vendido).slice(0, 10);
  }

  const pedidos = await conItems(pedidosHoy);
  return { fecha: hoy, total_pedidos, ventas_totales, por_estado, top_platos, pedidos };
}
