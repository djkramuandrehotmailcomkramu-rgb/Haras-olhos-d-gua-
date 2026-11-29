# Haras-olhos-d-gua-

## Pluviômetro (PWA)

App de coleta de chuva por talhão (`index.html`): painel, lançamento em teclado numérico, mapa, histórico, relatório (WhatsApp, PDF, CSV) e backup. Abra o site publicado no celular e use "Adicionar à Tela de Início". Funciona offline; os dados ficam no aparelho e são trocados entre aparelhos por backup.

## Controle de Safra (`controle-safra/`)

PWA de controle da colheita de soja da Fazenda Lagoa Formosa (pesagem, talhões e dashboard). Dados no Supabase (tabelas `cs_*`, RLS por perfil), com fila offline no aparelho. Abra `controle-safra/` publicado e use "Instalar aplicativo".

## Mapa de Colheita (`mapa-colheita/`)

PWA com o mapa dos talhões (KML) colorido por cultivar, planilha de plantio (Excel/CSV), baixa da colheita em sacas por cultivar de cada talhão, e resumos por cultivar e da safra. Funciona offline; os dados ficam no aparelho (IndexedDB) com backup em arquivo. Em `mapa-colheita/exemplo/` estão o KML da Lagoa Formosa e a planilha de plantio 2026/27 (montada a partir do PDF "Mapa de plantio").

- **Instalar:** abra a pasta `mapa-colheita/` publicada, no Chrome (Android) toque em "Instalar app"; no iPhone, Safari → Compartilhar → "Adicionar à Tela de Início".
- **Atualizar:** publique os arquivos novos. O app pega a versão nova sozinho ao abrir com internet (ou em Dados → "Atualizar o app"). Ao mudar o código, aumente `VERSION` em `sw.js`.
