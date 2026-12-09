-- QR do equipamento: quadro da ficha, por setor (quais partes cada setor enxerga). Só o admin grava (política empresa_alterar).
alter table public.empresa add column if not exists qr_ver jsonb;
