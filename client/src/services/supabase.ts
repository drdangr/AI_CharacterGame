import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error(
    "❌ Отсутствуют VITE_SUPABASE_URL или VITE_SUPABASE_ANON_KEY\n" +
      "Скопируй client/.env.example → client/.env и заполни значения"
  );
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
