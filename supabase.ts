
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://delfjnvqmyfiirejxhxr.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRlbGZqbnZxbXlmaWlyZWp4aHhyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAwOTQ1NjgsImV4cCI6MjA4NTY3MDU2OH0.Mo1Eyyael2k94Hr4Re3TRmczz34vDD_kcXqvtWqq4p8';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
