import { createClient } from '@supabase/supabase-js';

// Variables de entorno con valores de respaldo (la anon key es pública por diseño).
// Si cambias de proyecto Supabase, actualiza VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
// en Vercel → Settings → Environment Variables, o edita estos valores.
const SUPABASE_URL  = import.meta.env.VITE_SUPABASE_URL
  || 'https://hpuwockpgsluhavsuywo.supabase.co';
const SUPABASE_ANON = import.meta.env.VITE_SUPABASE_ANON_KEY
  || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhwdXdvY2twZ3NsdWhhdnN1eXdvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMyNTUwMjgsImV4cCI6MjEwODgzMTAyOH0.gErS6XMFuxTOvtriaiFfaGIbg3I3oWGI2O1qaSPi7uo';

if (!SUPABASE_URL || !SUPABASE_ANON) {
  console.error('⚠️ Faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY en .env');
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON);

