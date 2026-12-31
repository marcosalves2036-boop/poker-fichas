// Acesso ao Supabase. A beta usa tabelas e funções com sufixo _beta, isoladas da produção.
import { createClient, type RealtimeChannel } from '@supabase/supabase-js';
import type { State } from '../engine/types';

const URL = 'https://yfcdrgwlntsjjnctczdy.supabase.co';
const KEY = 'sb_publishable_7WpL1F9lgE04b64glHgHkA_TT1ZrLFo';
const T = 'mesas_beta';
const fn = (name: string) => `${name}_beta`;

export const supabase = createClient(URL, KEY, { auth: { persistSession: false } });

export interface TableRow { estado: State; rev: number; aberta: boolean; tem_senha: boolean }
export interface LobbyRow {
  id: string; nome: string; tem_senha: boolean; atualizada_em: string;
  info: { tipo?: string; jog?: number; max?: number; buyin?: number; sb?: number; bb?: number; mao?: number; com_fichas?: number };
}

export async function listOpenTables(): Promise<LobbyRow[]> {
  const since = new Date(Date.now() - 60 * 60000).toISOString();
  const { data, error } = await supabase.from(T).select('id,nome,tem_senha,info,atualizada_em')
    .eq('aberta', true).gt('atualizada_em', since).order('atualizada_em', { ascending: false }).limit(50);
  if (error) throw error;
  return (data || []) as LobbyRow[];
}

export async function loadTable(id: string): Promise<TableRow | null> {
  const { data, error } = await supabase.from(T).select('estado,rev,aberta,tem_senha').eq('id', id).maybeSingle();
  if (error) throw error;
  return data as TableRow | null;
}

export async function createTable(id: string, title: string, password: string | null, token: string, state: State, info: object) {
  const { data, error } = await supabase.rpc(fn('criar_mesa'), { p_id: id, p_nome: title, p_senha: password, p_token: token, p_estado: state, p_info: info });
  return !error && data === true;
}

export async function saveTable(id: string, rev: number, state: State, info: object, open: boolean, token: string | null) {
  const { data, error } = await supabase.rpc(fn('salvar_mesa'), { p_id: id, p_rev: rev, p_estado: state, p_info: info, p_aberta: open, p_token: token });
  return !error && data === true;
}

export async function checkPassword(id: string, password: string): Promise<boolean | null> {
  const { data, error } = await supabase.rpc(fn('entrar_mesa'), { p_id: id, p_senha: password });
  if (error) return null;
  return data === true;
}

export function subscribeTable(id: string, onRow: (row: TableRow) => void, onStatus: (s: string) => void): RealtimeChannel {
  return supabase.channel(`mesa-${id}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: T, filter: `id=eq.${id}` }, (p: any) => p.new && onRow(p.new))
    .subscribe(onStatus);
}
