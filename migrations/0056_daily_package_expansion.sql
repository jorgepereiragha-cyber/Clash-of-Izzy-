-- Ampliação de ofertas diárias; nenhuma concessão de diamantes nesta migração.
-- Preserva IDs, preços e pedidos existentes. Reexecução não duplica ofertas.
INSERT OR IGNORE INTO vip_packages(name,price_brl,gems) VALUES
 ('Pacote Reforço Diário de Eldoria',6.99,65),
 ('Pacote Real Diário de Eldoria',150.00,1950),
 ('Pacote Imperial Diário de Eldoria',200.00,2700),
 ('Pacote Soberano Diário de Eldoria',300.00,4200),
 ('Pacote Lendário Diário de Eldoria',350.00,5000);
