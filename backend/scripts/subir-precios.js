// Sube $INCREMETO (default 1000) al precio de todos los productos activos del menú.
// Uso: node scripts/subir-precios.js [incremento]
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const supabase = require('../db');

const incremento = parseInt(process.argv[2] || '1000', 10);

async function main() {
  const { data: menu, error } = await supabase
    .from('menu')
    .select('id, nombre, categoria, precio')
    .eq('activo', true)
    .order('categoria')
    .order('nombre');
  if (error) throw error;

  console.log(`Subiendo $${incremento} a ${menu.length} productos:\n`);

  for (const item of menu) {
    const nuevo = item.precio + incremento;
    const { error: e } = await supabase
      .from('menu')
      .update({ precio: nuevo })
      .eq('id', item.id);
    if (e) {
      console.error(`❌ ${item.nombre}: ${e.message}`);
    } else {
      console.log(`✅ ${item.nombre} (${item.categoria}): ${item.precio} → ${nuevo}`);
    }
  }
  console.log('\nListo.');
}

main().catch(e => { console.error(e); process.exit(1); });
